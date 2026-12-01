// Integration tests for startServer (design.md Rules 32, 37, 60, 62, 93, 94, 96, 98, 100) over real HTTP.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { startServer } from '../server/main.js';
import { CSP } from '../server/http/security.js';

const NOW = '2026-06-15T16:00:00.000Z';
let dir;
let app;
const logs = [];

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: NOW, scheduler: false, webhookSecret: randomBytes(24).toString('hex'), log: (line) => logs.push(line),
  });
});
after(async () => {
  await app?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Raw request so Host and the URL can be set freely. */
function raw(method, p, { headers = {}, body } = {}) {
  const u = new URL(app.origin);
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: u.port, method, path: p, headers: { Host: u.host, ...headers }, setHost: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

const json = (r) => JSON.parse(r.text);

function assertSecurityHeaders(h) {
  assert.equal(h['content-security-policy'], CSP);
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['referrer-policy'], 'no-referrer');
  assert.equal(h['x-frame-options'], 'DENY');
  assert.equal(h['cross-origin-opener-policy'], 'same-origin');
  assert.equal(h['cross-origin-resource-policy'], 'same-origin');
  assert.equal(h['permissions-policy'], 'camera=(), microphone=(), geolocation=(), payment=()');
  assert.equal(h['cache-control'], 'no-store');
}

test('startServer resolves url, origin, db, clock and close, bound to 127.0.0.1 (Rules 32, 100)', () => {
  assert.match(app.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(new URL(app.url).origin, app.origin);
  assert.equal(app.server.address().address, '127.0.0.1');
  assert.equal(typeof app.close, 'function');
  assert.equal(app.clock.nowIso(), NOW);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM users').get().n, 0);
  assert.equal(app.server.headersTimeout, 10000);
  assert.equal(app.server.requestTimeout, 30000);
});

test('the landing page is HTML with every security header (Rule 93)', async () => {
  const r = await raw('GET', '/');
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-type'], 'text/html; charset=utf-8');
  assertSecurityHeaders(r.headers);
  assert.match(r.text, /<h1>Know what to eat first, together<\/h1>/);
  assert.doesNotMatch(r.text, /Add item/);
});

test('a wrong Host gets 400 with no body (Rule 32)', async () => {
  for (const host of ['evil.test', `evil.test:${new URL(app.origin).port}`, '127.0.0.1:1']) {
    const r = await raw('GET', '/', { headers: { Host: host } });
    assert.equal(r.status, 400, host);
    assert.equal(r.text, '');
  }
});

test('localhost:<port> is an accepted Host (Rule 32)', async () => {
  const r = await raw('GET', '/', { headers: { Host: `localhost:${new URL(app.origin).port}` } });
  assert.equal(r.status, 200);
});

test('serves /app.css and modules under /src with their MIME types (Rule 37)', async () => {
  const css = await raw('GET', '/app.css');
  assert.equal(css.status, 200);
  assert.equal(css.headers['content-type'], 'text/css; charset=utf-8');
  assert.match(css.text, /@font-face|var\(--color-surface\)/);
  const tok = await raw('GET', '/tokens.css');
  assert.equal(tok.status, 200);
  assert.equal(tok.headers['content-type'], 'text/css; charset=utf-8');
  assert.match(tok.text, /--color-surface:\s*#FBFAF8/i);
  const js = await raw('GET', '/src/dates.js');
  assert.equal(js.status, 200);
  assert.equal(js.headers['content-type'], 'text/javascript; charset=utf-8');
  assertSecurityHeaders(js.headers);
});

test('never serves server, scripts, data, node_modules, package files or traversal paths (Rule 37)', async () => {
  for (const p of ['/server/main.js', '/scripts/serve.js', '/package.json', '/node_modules/playwright/package.json', '/.data/pantry-timer.db',
    '/src/../server/main.js', '/src/%2e%2e/server/main.js', '/public/index.html', '/index.html', '/src/', '/.gitignore', '/tests/safety.test.js']) {
    const r = await raw('GET', p);
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(r.text, /import |startServer/, p);
  }
});

test('unknown pages get the 404 shell as HTML (Rule 62)', async () => {
  const r = await raw('GET', '/no-such-page');
  assert.equal(r.status, 404);
  assert.equal(r.headers['content-type'], 'text/html; charset=utf-8');
  assertSecurityHeaders(r.headers);
  assert.match(r.text, /<title>Not found · Pantry Timer<\/title>/);
});

test('unknown API paths get a JSON 404 error (API error shape)', async () => {
  const r = await raw('GET', '/api/nothing');
  assert.equal(r.status, 404);
  assert.match(r.headers['content-type'], /^application\/json/);
  assertSecurityHeaders(r.headers);
  const body = json(r);
  assert.equal(body.error.code, 'not_found');
  assert.equal(typeof body.error.message, 'string');
});

test('/app without a session redirects 303 to /signin?next=%2Fapp (Rule 62, AC-J1.4)', async () => {
  const r = await raw('GET', '/app');
  assert.equal(r.status, 303);
  assert.equal(r.headers.location, '/signin?next=%2Fapp');
  assertSecurityHeaders(r.headers);
});

test('/settings redirects to /settings/account (Rule 62)', async () => {
  const r = await raw('GET', '/settings');
  assert.equal(r.status, 303);
  assert.equal(r.headers.location, '/settings/account');
});

test('the terms, privacy and sign-in shells are served (Rule 62, J22)', async () => {
  for (const p of ['/terms', '/privacy', '/signin']) {
    const r = await raw('GET', p);
    assert.equal(r.status, 200, p);
  }
});

test('HEAD returns headers without a body', async () => {
  const r = await raw('HEAD', '/');
  assert.equal(r.status, 200);
  assert.equal(r.text, '');
  assertSecurityHeaders(r.headers);
});

test('a URL over 2,048 characters gets 414 uri_too_long (Rule 94)', async () => {
  const r = await raw('GET', `/api/${'a'.repeat(2100)}`);
  assert.equal(r.status, 414);
  assert.equal(json(r).error.code, 'uri_too_long');
});

test('a write without a same-origin Origin gets 403 csrf_failed (Rule 55)', async () => {
  const r = await raw('POST', '/__test/clock', { headers: { 'Content-Type': 'application/json' }, body: '{"advanceMs":0}' });
  assert.equal(r.status, 403);
  assert.equal(json(r).error.code, 'csrf_failed');
  const cross = await raw('POST', '/__test/clock', { headers: { Origin: 'http://evil.test', 'Content-Type': 'application/json' }, body: '{"advanceMs":0}' });
  assert.equal(cross.status, 403);
});

test('a write body with the wrong content type gets 415, bad JSON 400 and a big body 413 (Rules 55, 94)', async () => {
  const origin = { Origin: app.origin };
  const t415 = await raw('POST', '/__test/clock', { headers: { ...origin, 'Content-Type': 'text/plain' }, body: '{"advanceMs":0}' });
  assert.equal(t415.status, 415);
  assert.equal(json(t415).error.code, 'unsupported_media_type');
  const t400 = await raw('POST', '/__test/clock', { headers: { ...origin, 'Content-Type': 'application/json' }, body: '[1]' });
  assert.equal(t400.status, 400);
  assert.equal(json(t400).error.code, 'bad_json');
  const t413 = await raw('POST', '/__test/clock', { headers: { ...origin, 'Content-Type': 'application/json' }, body: `{"x":"${'a'.repeat(17000)}"}` });
  assert.equal(t413.status, 413);
  assert.equal(json(t413).error.code, 'body_too_large');
});

test('POST /__test/clock moves the pinned clock by advanceMs or to an iso instant (Rule 34)', async () => {
  const h = { Origin: app.origin, 'Content-Type': 'application/json' };
  const a = await raw('POST', '/__test/clock', { headers: h, body: '{"advanceMs":60000}' });
  assert.equal(a.status, 200);
  assert.equal(json(a).now, '2026-06-15T16:01:00.000Z');
  assert.equal(app.clock.nowIso(), '2026-06-15T16:01:00.000Z');
  const b = await raw('POST', '/__test/clock', { headers: h, body: JSON.stringify({ iso: NOW }) });
  assert.equal(json(b).now, NOW);
  const bad = await raw('POST', '/__test/clock', { headers: h, body: '{"iso":"soon"}' });
  assert.equal(bad.status, 400);
  const none = await raw('POST', '/__test/clock', { headers: h, body: '{}' });
  assert.equal(none.status, 400);
});

test('Sec-Fetch-Site same-origin is accepted when Origin is absent (Rule 55)', async () => {
  const r = await raw('POST', '/__test/clock', { headers: { 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json' }, body: '{"advanceMs":0}' });
  assert.equal(r.status, 200);
});

test('a page path with a non-GET method gets 404', async () => {
  const r = await raw('POST', '/', { headers: { Origin: app.origin } });
  assert.equal(r.status, 404);
});

test('logs one JSON line per request with the route pattern and no query string (Rule 60)', async () => {
  logs.length = 0;
  await raw('GET', '/app?secret-token=abc123');
  await raw('GET', '/src/dates.js');
  const lines = logs.map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.deepEqual(Object.keys(lines[0]).sort(), ['method', 'ms', 'reqId', 'route', 'status', 't']);
  assert.equal(lines[0].route, '/app');
  assert.equal(lines[0].status, 303);
  assert.equal(lines[0].method, 'GET');
  assert.equal(lines[0].t, app.clock.nowIso());
  assert.ok(!logs.join('\n').includes('abc123'));
  assert.equal(lines[1].route, '/src/*');
});

test('an unhandled error answers 500 server_error without a stack, and the server keeps running (Rule 98)', async () => {
  app.router.add('GET', '/api/__boom', () => { throw new Error('SELECT secret FROM users'); });
  logs.length = 0;
  const r = await raw('GET', '/api/__boom');
  assert.equal(r.status, 500);
  assert.deepEqual(json(r), { error: { code: 'server_error', message: 'Something went wrong on the server. Nothing was changed. Try again.' } });
  assert.doesNotMatch(r.text, /SELECT|at /);
  assertSecurityHeaders(r.headers);
  const again = await raw('GET', '/');
  assert.equal(again.status, 200);
  const err = logs.map((l) => JSON.parse(l)).find((l) => l.error);
  assert.equal(err.error.name, 'Error');
  assert.ok(!logs.join('\n').includes('SELECT secret'), 'error messages are not logged');
});

test('a failing page handler answers the 500 HTML shell (Rule 98)', async () => {
  app.pageHooks.beforePage = (p) => { if (p === '/terms') throw new Error('boom'); };
  try {
    const r = await raw('GET', '/terms');
    assert.equal(r.status, 500);
    assert.equal(r.headers['content-type'], 'text/html; charset=utf-8');
    assert.match(r.text, /Something went wrong on the server/);
  } finally {
    app.pageHooks.beforePage = null;
  }
});

test('the dev bar is present outside production (Rule 96)', async () => {
  const r = await raw('GET', '/');
  assert.match(r.text, /Dev build: emails go to the Outbox/);
});

test('close() stops the server and closes the database', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  try {
    const s = await startServer({ env: 'test', port: 0, dbPath: path.join(d, 'x.db'), outboxPath: path.join(d, 'o.jsonl'), scheduler: false, log: () => {} });
    await s.close();
    assert.equal(s.db.isOpen, false);
    await assert.rejects(fetch(s.origin));
    await s.close();
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('startServer refuses PT_NOW outside test (Rule 31)', async () => {
  await assert.rejects(startServer({ env: 'development', now: NOW, port: 0, dbPath: ':memory:', log: () => {} }), /PT_NOW/);
});

test('/__test routes answer 404 outside test mode (Rule 96)', async () => {
  const s = await startServer({ env: 'development', port: 0, dbPath: ':memory:', log: () => {} });
  try {
    const r = await fetch(`${s.origin}/__test/clock`, { method: 'POST', headers: { Origin: s.origin, 'Content-Type': 'application/json' }, body: '{"advanceMs":1}' });
    assert.equal(r.status, 404);
  } finally {
    await s.close();
  }
});
