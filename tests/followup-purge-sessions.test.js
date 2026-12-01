// Round 2 (perf and code review LOW; design.md 103a (c) extended): the scheduler tick also purges expired sessions,
// and the purges are independent so one failing purge cannot stop the others.
// Seams: startServer({scheduler: true, timers}) (exists, see followup-purge.test.js) and the returned `db`.
// NEW, PROPOSED for the independence test: the startServer result exposes `limiters`, the array of limiter objects the
// tick purges. The test replaces `purge` on each with a function that throws; the tick must still purge tokens and sessions.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { startServer } from '../server/main.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-purge2-'));
const servers = [];
after(async () => {
  for (const s of servers) await s.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

let nextId = 0;
async function boot() {
  nextId += 1;
  let tick = null;
  const errors = [];
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, `db${nextId}.sqlite`), outboxPath: path.join(dir, `o${nextId}.jsonl`),
    now: '2026-06-15T16:00:00.000Z', scheduler: true, webhookSecret: 'w'.repeat(40), log: () => {},
    timers: { setInterval: (fn) => { tick = fn; return { unref() {} }; }, clearInterval() {} },
  });
  servers.push(app);
  const res = await fetch(`${app.origin}/api/users`, {
    method: 'POST', headers: { Origin: app.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ana@test.local', password: 'password1', agreeTerms: true, timeZone: 'UTC' }),
  });
  assert.equal(res.status, 201);
  const userId = app.db.prepare("SELECT id FROM users WHERE email = 'ana@test.local'").get().id;
  return { app, tick: () => tick(), errors, userId };
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

function seedRows(app, userId) {
  const now = app.clock.nowMs();
  const iso = (ms) => new Date(ms).toISOString();
  const insertSession = app.db.prepare('INSERT INTO sessions (token_hash, user_id, csrf_token, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)');
  const session = (createdMs, expiresMs) => { const h = randomBytes(32); insertSession.run(h, userId, 'csrf', iso(createdMs), iso(createdMs), iso(expiresMs)); return h; };
  const insertToken = app.db.prepare("INSERT INTO tokens (token_hash, purpose, user_id, created_at, expires_at, used_at) VALUES (?, 'unsubscribe', ?, ?, ?, NULL)");
  const token = (expiresMs) => { const h = randomBytes(32); insertToken.run(h, userId, iso(now - DAY), iso(expiresMs)); return h; };
  return {
    expiredSession: session(now - 40 * DAY, now - MIN), // Rule 52: expires_at in the past
    cappedSession: session(now - 91 * DAY, now + 10 * DAY), // Rule 102: older than the 90 day absolute cap
    liveSession: session(now - DAY, now + 10 * DAY),
    expiredToken: token(now - MIN),
    liveToken: token(now + 10 * DAY),
  };
}
const has = (app, table, hash) => app.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE token_hash = ?`).get(hash).n === 1;

test('the tick deletes expired sessions and sessions past the 90 day cap, and keeps live ones', async () => {
  const { app, tick, userId } = await boot();
  const rows = seedRows(app, userId);
  tick();
  assert.equal(has(app, 'sessions', rows.expiredSession), false, 'perf LOW: an expired session row is purged');
  assert.equal(has(app, 'sessions', rows.cappedSession), false, 'a session past the 90 day absolute cap is purged (Rule 102)');
  assert.equal(has(app, 'sessions', rows.liveSession), true, 'a live session stays');
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM sessions WHERE user_id = ?').get(userId).n, 2, 'the sign-up session and the live row remain');
});

test('a limiter purge that throws does not stop the token and session purges', async () => {
  const { app, tick, userId } = await boot();
  assert.ok(Array.isArray(app.limiters) && app.limiters.length > 0, 'PROPOSED SEAM: startServer() result exposes limiters');
  for (const l of app.limiters) l.purge = () => { throw new Error('boom'); };
  const rows = seedRows(app, userId);
  tick(); // the scheduler logs a failing task and carries on (server/jobs/scheduler.js)
  assert.equal(has(app, 'tokens', rows.expiredToken), false, 'code LOW: the token purge ran although the limiter purge threw');
  assert.equal(has(app, 'sessions', rows.expiredSession), false, 'the session purge ran although the limiter purge threw');
  assert.equal(has(app, 'tokens', rows.liveToken), true);
  assert.equal(has(app, 'sessions', rows.liveSession), true);
});
