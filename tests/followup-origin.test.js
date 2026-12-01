// Follow-up (design.md Rule 55 step 1 as amended in section 103a (b); reviews.md row 10): a write whose Origin is the
// other allowed host of Rule 32 (http://localhost:<port> next to http://127.0.0.1:<port>) passes the Origin step.
// Every case uses a real session and CSRF token on a harmless write (PATCH /api/me {displayName}), so a 403 can only
// come from the Origin step and a 200 proves the request went through all four steps.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-origin-'));
let app;
let port;
let user;

before(async () => {
  app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'o.jsonl'),
    now: '2026-06-15T16:00:00.000Z', scheduler: false, webhookSecret: 'w'.repeat(40), log: () => {},
  });
  port = new URL(app.origin).port;
  const r = await fetch(`${app.origin}/api/users`, {
    method: 'POST', headers: { Origin: app.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ana@test.local', password: 'password1', agreeTerms: true, timeZone: 'UTC', displayName: 'Ana' }),
  });
  assert.equal(r.status, 201);
  const cookie = r.headers.getSetCookie().find((c) => c.startsWith('pt_session=')).split(';')[0];
  const me = await (await fetch(`${app.origin}/api/me`, { headers: { Cookie: cookie } })).json();
  user = { cookie, csrf: me.csrfToken };
});
after(async () => {
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** PATCH /api/me over a raw socket to 127.0.0.1 so the Host header can be localhost:<port> (fetch cannot spoof Host). */
function write({ host = `127.0.0.1:${port}`, origin, headers = {} }) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ displayName: 'Ana' });
    const h = {
      Host: host, Cookie: user.cookie, 'X-CSRF-Token': user.csrf, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...headers,
    };
    if (origin !== undefined) h.Origin = origin;
    const req = http.request({ host: '127.0.0.1', port: Number(port), method: 'PATCH', path: '/api/me', headers: h, setHost: false }, (res) => {
      let text = '';
      res.on('data', (d) => { text += d; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { /* not json */ }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

const refused = (r, what) => {
  assert.equal(r.status, 403, `${what}: ${JSON.stringify(r.json)}`);
  assert.equal(r.json.error.code, 'csrf_failed', what);
};

test('Origin http://localhost:<port> with Host localhost:<port> passes the Origin step (Rule 55 step 1, 103a (b))', async () => {
  const r = await write({ host: `localhost:${port}`, origin: `http://localhost:${port}` });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('Origin http://localhost:<port> with Host 127.0.0.1:<port> passes: either allowed host of Rule 32, same port', async () => {
  const r = await write({ origin: `http://localhost:${port}` });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('Origin http://127.0.0.1:<port> with Host localhost:<port> still passes', async () => {
  const r = await write({ host: `localhost:${port}`, origin: `http://127.0.0.1:${port}` });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('an Origin on another port, another host or another scheme is still 403 csrf_failed', async () => {
  const other = Number(port) + 1;
  // Rule 55 step 1: "any other origin is refused".
  for (const origin of [
    `http://localhost:${other}`, `http://127.0.0.1:${other}`, `http://evil.test:${port}`, `http://localhost.evil.test:${port}`,
    'http://localhost', `https://localhost:${port}`, `https://127.0.0.1:${port}`, 'null',
  ]) {
    refused(await write({ origin }), `Origin ${origin}`);
    refused(await write({ host: `localhost:${port}`, origin }), `Origin ${origin} with Host localhost`);
  }
});

test('with no Origin, Sec-Fetch-Site must be same-origin, as before', async () => {
  const ok = await write({ headers: { 'Sec-Fetch-Site': 'same-origin' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  refused(await write({}), 'no Origin and no Sec-Fetch-Site');
  for (const site of ['cross-site', 'same-site', 'none']) refused(await write({ headers: { 'Sec-Fetch-Site': site } }), `Sec-Fetch-Site ${site}`);
});
