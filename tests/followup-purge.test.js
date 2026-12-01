// Follow-up (design.md section 103a (c); reviews.md row 9): the scheduler tick purges expired rate-limit keys and
// expired or used unsubscribe tokens; keys still inside their window and valid tokens stay.
//
// Seams used:
//  - EXISTING: startServer({scheduler: true, timers}) takes injected timers (server/main.js), so the test captures the
//    function the scheduler registers with setInterval and calls it as one tick. The `tokens` table is read through the
//    returned `db`.
//  - NEW, PROPOSED (does not exist yet, so the rate-limit test is RED with "rateLimitKeyCount is not a function"):
//    the object returned by startServer() gets `rateLimitKeyCount(): number`, the total number of keys currently held
//    by all in-memory limiters (the createWindowLimiter maps and the sign-in limiter's failure and lock maps).
//    Smallest implementation: `size()` on createWindowLimiter and createSignInLimiter, a `purge()` on each that drops
//    keys whose hits are all older than the window (sign-in: no recent failures and no live lock), and the scheduler
//    tick calling every purge(); startServer sums the sizes.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { startServer } from '../server/main.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-purge-'));
const servers = [];
after(async () => {
  for (const s of servers) await s.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

let nextId = 0;
async function boot() {
  nextId += 1;
  const captured = { tick: null, stopped: false };
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, `db${nextId}.sqlite`), outboxPath: path.join(dir, `o${nextId}.jsonl`),
    now: '2026-06-15T16:00:00.000Z', scheduler: true, webhookSecret: 'w'.repeat(40), log: () => {},
    timers: {
      setInterval: (fn) => { captured.tick = fn; return { unref() {} }; },
      clearInterval: () => { captured.stopped = true; },
    },
  });
  servers.push(app);
  assert.equal(typeof captured.tick, 'function', 'the scheduler registers its tick with the injected setInterval');
  return { app, tick: () => captured.tick() };
}

async function post(app, p, body, headers = {}) {
  const res = await fetch(app.origin + p, {
    method: 'POST', headers: { Origin: app.origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  await res.text();
  return res;
}

const MIN = 60_000;

test('the tick drops rate-limit keys older than their window and keeps keys still inside it', async () => {
  const { app, tick } = await boot();
  // t0: one sign-up (sign-up limiter, 1 hour window, Rule 57) and one wrong sign-in (sign-in limiters, 60 s and 10 min windows, Rule 56).
  assert.equal((await post(app, '/api/users', { email: 'ana@test.local', password: 'password1', agreeTerms: true, timeZone: 'UTC' })).status, 201);
  assert.equal((await post(app, '/api/session', { email: 'ana@test.local', password: 'not-the-password', timeZone: 'UTC' })).status, 401);
  assert.equal(typeof app.rateLimitKeyCount, 'function', 'PROPOSED SEAM: startServer() result has rateLimitKeyCount()');
  const before = app.rateLimitKeyCount();
  assert.ok(before >= 2, `keys are held after those requests (got ${before})`);

  tick();
  assert.equal(app.rateLimitKeyCount(), before, 'a tick inside every window removes nothing');

  app.clock.advanceBy(30 * MIN); // past the sign-in windows (60 s, 10 min), inside the sign-up window (1 hour)
  tick();
  const mid = app.rateLimitKeyCount();
  assert.ok(mid < before, `sign-in keys are purged after their window (before ${before}, now ${mid})`);
  assert.ok(mid >= 1, 'the sign-up key is still inside its 1 hour window and stays');

  app.clock.advanceBy(31 * MIN); // 61 minutes after t0: every window has passed
  tick();
  assert.equal(app.rateLimitKeyCount(), 0, 'all keys are purged once every window has passed');
});

test('the tick deletes expired and used unsubscribe tokens and keeps valid ones', async () => {
  const { app, tick } = await boot();
  assert.equal((await post(app, '/api/users', { email: 'ana@test.local', password: 'password1', agreeTerms: true, timeZone: 'UTC' })).status, 201);
  const userId = app.db.prepare("SELECT id FROM users WHERE email = 'ana@test.local'").get().id;
  const now = app.clock.nowMs();
  const iso = (ms) => new Date(ms).toISOString();
  const insert = app.db.prepare('INSERT INTO tokens (token_hash, purpose, user_id, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, ?)');
  const row = (purpose, expiresMs, usedMs = null) => {
    const hash = randomBytes(32);
    insert.run(hash, purpose, userId, iso(now - 3_600_000), iso(expiresMs), usedMs === null ? null : iso(usedMs));
    return hash;
  };
  const day = 24 * 60 * MIN;
  const valid = row('unsubscribe', now + 30 * day);
  const expired = row('unsubscribe', now - MIN);
  const used = row('unsubscribe', now + 30 * day, now - MIN);
  const validReset = row('password_reset', now + 30 * MIN); // not an unsubscribe token: untouched while valid
  const exists = (hash) => app.db.prepare('SELECT count(*) AS n FROM tokens WHERE token_hash = ?').get(hash).n === 1;

  tick();
  assert.equal(exists(expired), false, 'design.md 103a (c): an expired unsubscribe token is deleted');
  assert.equal(exists(used), false, 'design.md 103a (c): a used unsubscribe token is deleted');
  assert.equal(exists(valid), true, 'a valid unsubscribe token stays');
  assert.equal(exists(validReset), true, 'a valid reset token stays');
});
