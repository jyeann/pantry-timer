// scripts/serve.js as the production-style entry (design.md Rules 31, 96, 97, 100): guards exit 1 before listening.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVE = path.join(root, 'scripts', 'serve.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const BASE_ENV = { PATH: process.env.PATH, PT_PORT: '0', PT_DB_PATH: path.join(dir, 'db.sqlite'), PT_OUTBOX_PATH: path.join(dir, 'outbox.jsonl') };
const prodEnv = () => ({ ...BASE_ENV, PT_ENV: 'production', PT_BILLING_WEBHOOK_SECRET: randomBytes(24).toString('hex'), PT_STUBS_ACK: 'local-only' });

/** Run serve.js until it prints its URL (resolve {child, origin}) or exits (resolve {code, stderr}). */
function run(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVE], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error(`serve.js timed out: ${out} ${err}`)); }, 15000);
    child.stdout.on('data', (d) => {
      out += d;
      const m = /Serving at (http:\/\/127\.0\.0\.1:\d+)\n/.exec(out);
      if (m) { clearTimeout(timer); resolve({ child, origin: m[1], out }); }
    });
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', (code) => { clearTimeout(timer); resolve({ code, stderr: err, out }); });
  });
}

async function stop(child) {
  const done = new Promise((r) => child.once('exit', r));
  child.kill('SIGTERM');
  await done;
}

test('prints "Serving at http://127.0.0.1:<port>" and serves the landing page in development', async () => {
  const { child, origin, code, stderr } = await run({ ...BASE_ENV });
  assert.ok(child, `exited ${code}: ${stderr}`);
  try {
    const r = await fetch(origin + '/');
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Dev build: emails go to the Outbox/);
  } finally {
    await stop(child);
  }
});

test('production hides the dev bar and answers 404 on /dev/* and /__test/* (Rule 96)', async () => {
  const { child, origin, code, stderr } = await run(prodEnv());
  assert.ok(child, `exited ${code}: ${stderr}`);
  try {
    const page = await fetch(origin + '/');
    assert.doesNotMatch(await page.text(), /Dev build/);
    for (const p of ['/dev/outbox', '/dev/api/outbox']) assert.equal((await fetch(origin + p)).status, 404, p);
    const t = await fetch(origin + '/__test/clock', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{"advanceMs":1}' });
    assert.equal(t.status, 404);
  } finally {
    await stop(child);
  }
});

for (const [name, env, pattern] of [
  ['an unknown PT_ENV', { ...BASE_ENV, PT_ENV: 'staging' }, /PT_ENV/],
  ['PT_NOW outside test', { ...BASE_ENV, PT_NOW: '2026-06-15T16:00:00.000Z' }, /PT_NOW/],
  ['production without a webhook secret', { ...prodEnv(), PT_BILLING_WEBHOOK_SECRET: '' }, /PT_BILLING_WEBHOOK_SECRET/],
  ['production without PT_STUBS_ACK', { ...prodEnv(), PT_STUBS_ACK: '' }, /PT_STUBS_ACK/],
  ['NODE_ENV=production without guards', { ...BASE_ENV, NODE_ENV: 'production' }, /PT_BILLING_WEBHOOK_SECRET/],
]) {
  test(`exits with code 1 before listening on ${name} (Rules 31, 97)`, async () => {
    const r = await run(env);
    if (r.child) { await stop(r.child); assert.fail('server started'); }
    assert.equal(r.code, 1);
    assert.match(r.stderr, pattern);
    assert.doesNotMatch(r.out, /Serving at/);
  });
}

test('exits 1 when the database cannot be opened (Failure modes)', async () => {
  const blocker = path.join(dir, 'blocker');
  fs.writeFileSync(blocker, 'x');
  const r = await run({ ...BASE_ENV, PT_DB_PATH: path.join(blocker, 'db.sqlite') });
  if (r.child) { await stop(r.child); assert.fail('server started'); }
  assert.equal(r.code, 1);
});

test('start(port) keeps returning an http.Server (Module layout)', async () => {
  const { start } = await import('../scripts/serve.js');
  const prev = { ...process.env };
  process.env.PT_ENV = 'test';
  process.env.PT_DB_PATH = path.join(dir, 'start.db');
  process.env.PT_OUTBOX_PATH = path.join(dir, 'start.jsonl');
  try {
    const server = await start(0, { log: () => {} });
    assert.equal(server.address().address, '127.0.0.1');
    await new Promise((r) => server.close(r));
  } finally {
    for (const k of ['PT_ENV', 'PT_DB_PATH', 'PT_OUTBOX_PATH']) {
      if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k];
    }
  }
});
