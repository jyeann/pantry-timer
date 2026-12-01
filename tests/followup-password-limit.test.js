// Follow-up (design.md Rule 57 row "Password change", section 103a (a); reviews.md row 7):
// POST /api/me/password allows 5 wrong current-password attempts per user per 10 minutes; the next attempt is 429
// rate_limited without checking the password. Separate counter from account deletion; a success clears it.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-pwlimit-'));
const servers = [];
after(async () => {
  for (const s of servers) await s.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

let nextId = 0;
async function boot() {
  nextId += 1;
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, `db${nextId}.sqlite`), outboxPath: path.join(dir, `o${nextId}.jsonl`),
    now: '2026-06-15T16:00:00.000Z', scheduler: false, webhookSecret: 'w'.repeat(40), log: () => {},
  });
  servers.push(app);
  return app;
}

async function call(app, method, p, { body, user, headers = {} } = {}) {
  const h = { Origin: app.origin, ...headers };
  if (user) { h.Cookie = user.cookie; if (method !== 'GET') h['X-CSRF-Token'] = user.csrf; }
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* no body */ }
  return { status: res.status, headers: res.headers, json, cookies: res.headers.getSetCookie() };
}

const cookieOf = (r) => r.cookies.find((c) => c.startsWith('pt_session=')).split(';')[0];

async function withMe(app, cookie) {
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken };
}

async function signUp(app, email, password = 'password1') {
  const r = await call(app, 'POST', '/api/users', { body: { email, password, agreeTerms: true, timeZone: 'UTC', displayName: 'Ana' } });
  assert.equal(r.status, 201);
  return withMe(app, cookieOf(r));
}

const change = (app, user, current, next = 'newpassword1') => call(app, 'POST', '/api/me/password', { user, body: { currentPassword: current, newPassword: next } });
const wrong = (app, user) => change(app, user, 'not-the-password');

async function failFive(app, user) {
  for (let i = 1; i <= 5; i += 1) {
    const r = await wrong(app, user);
    assert.equal(r.status, 400, `attempt ${i} is checked and refused`); // design.md Rule 57: the 5 failures are answered normally
    assert.equal(r.json.error.code, 'wrong_password');
  }
}

const signInStatus = async (app, email, password) => (await call(app, 'POST', '/api/session', { body: { email, password, timeZone: 'UTC' } })).status;

test('the 6th password change after 5 wrong current passwords is 429 rate_limited and the password is not checked', async () => {
  const app = await boot();
  const user = await signUp(app, 'ana@test.local');
  await failFive(app, user);
  // Rule 57 row "Password change": over the limit = 429 rate_limited, "without checking the password" (design.md 103a (a)).
  const sixth = await change(app, user, 'password1'); // the RIGHT current password
  assert.equal(sixth.status, 429);
  assert.equal(sixth.json.error.code, 'rate_limited');
  assert.equal(typeof sixth.json.error.params.retryAfterSeconds, 'number'); // Rule 56/57 429 shape: retryAfterSeconds param
  assert.ok(Number(sixth.headers.get('retry-after')) > 0, 'Retry-After header');
  // Not checked and not applied: the old password still signs in, the new one does not.
  assert.equal(await signInStatus(app, 'ana@test.local', 'password1'), 200);
  assert.equal(await signInStatus(app, 'ana@test.local', 'newpassword1'), 401);
});

test('a lock on password change does not lock account deletion, and 5 wrong deletions do not lock password change (separate counters)', async () => {
  const app = await boot();
  const a = await signUp(app, 'ana@test.local');
  await failFive(app, a);
  assert.equal((await change(app, a, 'password1')).status, 429);
  // Rule 57: "the same limiter family as deletion but a separate counter". A wrong deletion is still answered 400, not 429.
  const del = await call(app, 'DELETE', '/api/me', { user: a, body: { confirmEmail: 'nobody@test.local', password: 'password1' } });
  assert.equal(del.status, 400);
  assert.equal(del.json.error.code, 'confirm_mismatch');

  const b = await signUp(app, 'bob@test.local');
  for (let i = 0; i < 5; i += 1) {
    const r = await call(app, 'DELETE', '/api/me', { user: b, body: { confirmEmail: 'bob@test.local', password: 'wrong-wrong' } });
    assert.equal(r.status, 400);
  }
  assert.equal((await call(app, 'DELETE', '/api/me', { user: b, body: { confirmEmail: 'bob@test.local', password: 'wrong-wrong' } })).status, 429); // deletion is limited
  assert.equal((await change(app, b, 'password1')).status, 204, 'password change is not blocked by deletion failures');
});

test('a correct password change clears the failure counter', async () => {
  const app = await boot();
  const user = await signUp(app, 'ana@test.local');
  for (let i = 0; i < 4; i += 1) assert.equal((await wrong(app, user)).status, 400);
  const ok = await change(app, user, 'password1', 'newpassword1');
  assert.equal(ok.status, 204);
  const fresh = await withMe(app, cookieOf(ok)); // Rule 53: a new session after a password change
  // Rule 57: "a success clears it": four more wrong attempts (8 in total) are still answered 400, and a right change is 204.
  for (let i = 0; i < 4; i += 1) assert.equal((await change(app, fresh, 'not-the-password')).status, 400, `post-success failure ${i + 1}`);
  assert.equal((await change(app, fresh, 'newpassword1', 'thirdpassword1')).status, 204);
});

test('another user is not affected by someone else\'s locked password change', async () => {
  const app = await boot();
  const a = await signUp(app, 'ana@test.local');
  const b = await signUp(app, 'bob@test.local');
  await failFive(app, a);
  assert.equal((await change(app, a, 'password1')).status, 429);
  assert.equal((await wrong(app, b)).status, 400); // Rule 57: "per user", not per IP
  assert.equal((await change(app, b, 'password1')).status, 204);
});

test('the lock lasts 10 minutes from the failures and then password change works again (injected clock)', async () => {
  const app = await boot();
  const user = await signUp(app, 'ana@test.local');
  await failFive(app, user);
  assert.equal((await change(app, user, 'password1')).status, 429);
  app.clock.advanceBy(9 * 60_000 + 59_000); // 9 min 59 s after the failures: Rule 57 "per 10 minutes", still inside the window
  assert.equal((await change(app, user, 'password1')).status, 429);
  app.clock.advanceBy(2_000); // 10 min 1 s after the failures
  assert.equal((await change(app, user, 'password1')).status, 204);
});
