// Run 6 defects: import body cap 256 KiB (design.md Security notes) and request logging from serve.js (Rule 60).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-r6-'));
const apps = [];
after(async () => {
  for (const a of apps) await a.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function signUp(origin) {
  const r = await fetch(origin + '/api/users', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ana@test.local', password: 'password1', agreeTerms: true, timeZone: 'UTC', displayName: 'Ana' }),
  });
  assert.equal(r.status, 201);
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = await (await fetch(origin + '/api/me', { headers: { Cookie: cookie } })).json();
  return { cookie, csrf: me.csrfToken };
}

function postImport(origin, user, body) {
  return fetch(origin + '/api/items/import', {
    method: 'POST',
    headers: { Origin: origin, Cookie: user.cookie, 'X-CSRF-Token': user.csrf, 'Content-Type': 'application/json', 'Idempotency-Key': `key-run6-${body.length}` },
    body,
  });
}

const importBody = (count, nameLen) => JSON.stringify({ items: Array.from({ length: count }, (_, i) => ({ name: `${i}`.padEnd(nameLen, 'x'), expiry: '2026-07-01' })) });

test('import accepts bodies up to 256 KiB and refuses larger ones with 413 body_too_large', async () => {
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'a.sqlite'), outboxPath: path.join(dir, 'a.jsonl'),
    now: '2026-06-15T16:00:00.000Z', scheduler: false, webhookSecret: 'w'.repeat(40), log: () => {},
  });
  apps.push(app);
  const user = await signUp(app.origin);
  const big = importBody(1000, 60);
  assert.ok(big.length > 64 * 1024 && big.length < 256 * 1024);
  const r = await postImport(app.origin, user, big);
  const json = await r.json();
  assert.equal(r.status, 403, JSON.stringify(json));
  assert.equal(json.error.code, 'limit_items');
  assert.equal(json.error.params.room, 30);

  const huge = importBody(1000, 300);
  assert.ok(huge.length > 256 * 1024);
  const r2 = await postImport(app.origin, user, huge);
  assert.equal(r2.status, 413);
  assert.equal((await r2.json()).error.code, 'body_too_large');
});

test('serve.js logs one redacted JSON line per request in test mode too (Rule 60)', async () => {
  const env = { PATH: process.env.PATH, PT_ENV: 'test', PT_PORT: '0', PT_DB_PATH: path.join(dir, 'b.sqlite'), PT_OUTBOX_PATH: path.join(dir, 'b.jsonl') };
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(root, 'scripts', 'serve.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  try {
    const origin = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no start: ${out}`)), 15000);
      child.stdout.on('data', () => {
        const m = /Serving at (http:\/\/127\.0\.0\.1:\d+)\n/.exec(out);
        if (m) { clearTimeout(timer); resolve(m[1]); }
      });
      child.on('exit', (code) => reject(new Error(`exited ${code}`)));
    });
    await (await fetch(origin + '/api/items?secret=abc')).text();
    let line;
    for (let i = 0; i < 50 && !line; i += 1) {
      line = out.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)).find((o) => o.route === '/api/items');
      if (!line) await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(line, out);
    assert.equal(line.method, 'GET');
    assert.equal(line.status, 401);
    assert.equal(typeof line.ms, 'number');
    assert.equal(typeof line.reqId, 'string');
    assert.equal(typeof line.t, 'string');
    assert.doesNotMatch(out, /secret=abc/);
  } finally {
    const done = new Promise((r) => child.once('exit', r));
    child.kill('SIGTERM');
    await done;
  }
});

test('a checkout confirm clicked before the session check finishes still upgrades (no lost click)', async () => {
  const { createDocument, el } = await import('./fake-dom.js');
  const { createPage } = await import('../src/client/pages/checkout.js');
  const doc = createDocument();
  const confirm = el(doc, doc.body, 'button', { id: 'confirm' });
  el(doc, doc.body, 'p', { id: 'error' });
  let releaseMe;
  const calls = [];
  const api = {
    loadMe: () => new Promise((r) => { releaseMe = () => r({ status: 200, body: { csrfToken: 't' } }); }),
    request: async (method, p) => { calls.push(`${method} ${p}`); return { status: 200, body: { status: 'open' } }; },
  };
  const went = [];
  const page = createPage({ doc, api, navigate: (p) => went.push(p), location: { search: '?session=cs_test_1' } });
  await confirm.click();
  releaseMe();
  await page;
  for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r));
  assert.ok(calls.includes('POST /api/billing/checkout/cs_test_1/confirm'), calls.join());
  assert.deepEqual(went, ['/settings/plan?notice=upgraded']);
});
