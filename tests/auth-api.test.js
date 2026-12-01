// HTTP integration for accounts (design.md API "Account and session", Auth and sessions, Rules 39, 48 to 60, 62, 90, 96, 102).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { startServer } from '../server/main.js';

const NOW = '2026-06-15T16:00:00.000Z';
const dirs = [];
const servers = [];

async function boot(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  dirs.push(dir);
  const logs = [];
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: NOW, scheduler: false, webhookSecret: 'w'.repeat(40), log: (l) => logs.push(l), ...extra,
  });
  servers.push(app);
  app.logs = logs;
  return app;
}

after(async () => {
  for (const s of servers) await s.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

async function call(app, method, p, { body, cookie, csrf, headers = {}, origin = true } = {}) {
  const h = { ...headers };
  if (origin) h.Origin = app.origin;
  if (cookie) h.Cookie = cookie;
  if (csrf) h['X-CSRF-Token'] = csrf;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, json, text, cookies: res.headers.getSetCookie() };
}

const tokenOf = (r) => {
  const c = r.cookies.find((x) => x.startsWith('pt_session='));
  return c ? c.slice('pt_session='.length).split(';')[0] : null;
};

async function signUp(app, email, { password = 'password1', displayName, timeZone = 'America/New_York' } = {}) {
  const body = { email, password, agreeTerms: true, timeZone };
  if (displayName !== undefined) body.displayName = displayName;
  const r = await call(app, 'POST', '/api/users', { body });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const token = tokenOf(r);
  const me = await call(app, 'GET', '/api/me', { cookie: `pt_session=${token}` });
  return { token, cookie: `pt_session=${token}`, csrf: me.json.csrfToken, me: me.json };
}

const waitFor = async (fn) => {
  for (let i = 0; i < 100; i += 1) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('condition not met');
};

describe('sign-up, session and /api/me', () => {
  let app;
  before(async () => { app = await boot(); });

  test('POST /api/users creates the user, their household and owner membership, and signs them in (Rules 39, 54, J2)', async () => {
    const r = await call(app, 'POST', '/api/users', { body: { email: '  Ana@Test.LOCAL ', password: 'password1', displayName: ' Ana ', agreeTerms: true, timeZone: 'America/New_York' } });
    assert.equal(r.status, 201);
    assert.deepEqual(r.json, { next: '/app' });
    assert.equal(r.cookies.length, 1);
    assert.match(r.cookies[0], /^pt_session=[A-Za-z0-9_-]{43}; HttpOnly; SameSite=Strict; Path=\/; Max-Age=2592000$/);
    const user = app.db.prepare('SELECT * FROM users WHERE email = ?').get('ana@test.local');
    assert.equal(user.display_name, 'Ana');
    assert.equal(user.time_zone, 'America/New_York');
    assert.match(user.password_hash, /^scrypt\$32768\$8\$1\$/);
    const m = app.db.prepare('SELECT m.role, h.name FROM memberships m JOIN households h ON h.id = m.household_id WHERE m.user_id = ?').get(user.id);
    assert.deepEqual({ ...m }, { role: 'owner', name: "Ana's household" });
    const s = app.db.prepare('SELECT token_hash FROM sessions WHERE user_id = ?').get(user.id);
    assert.deepEqual(Buffer.from(s.token_hash), createHash('sha256').update(tokenOf(r)).digest());
  });

  test('GET /api/me returns the user, household, no former household and the CSRF token (API GET /api/me)', async () => {
    const a = await signUp(app, 'me@test.local', { displayName: 'Mo' });
    assert.deepEqual(Object.keys(a.me).sort(), ['csrfToken', 'formerHousehold', 'household', 'user']);
    assert.deepEqual(Object.keys(a.me.user).sort(), ['displayName', 'eatFirstDays', 'effectiveEatFirstDays', 'email', 'id', 'remindersOn', 'timeZone']);
    assert.equal(a.me.user.email, 'me@test.local');
    assert.equal(a.me.user.displayName, 'Mo');
    assert.equal(a.me.user.eatFirstDays, 3);
    assert.equal(a.me.user.effectiveEatFirstDays, 3);
    assert.equal(a.me.user.remindersOn, true);
    assert.deepEqual({ ...a.me.household, id: 0 }, { id: 0, name: "Mo's household", role: 'owner', plan: 'free', readOnly: false });
    assert.equal(a.me.formerHousehold, null);
    assert.match(a.me.csrfToken, /^[A-Za-z0-9_-]{43}$/);
  });

  test('an invalid time zone is stored as UTC and a missing display name names the household after the email (Failure modes, Interfaces)', async () => {
    const a = await signUp(app, 'zone@test.local', { timeZone: 'Mars/Base' });
    assert.equal(a.me.user.timeZone, 'UTC');
    assert.equal(a.me.household.name, "zone@test.local's household");
  });

  test('sign-up returns field errors for every problem, first problem as the code, and creates nothing (API POST /api/users, J3)', async () => {
    const r = await call(app, 'POST', '/api/users', { body: { email: 'x', password: 'short', agreeTerms: false, timeZone: 'UTC' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'invalid');
    assert.equal(r.json.error.message, 'Enter an email address like name@example.com.');
    assert.deepEqual(r.json.error.fields, {
      email: { code: 'invalid', message: 'Enter an email address like name@example.com.' },
      password: { code: 'too_short', message: 'Password must be at least 8 characters. Yours has 5.', params: { length: 5 } },
      terms: { code: 'required', message: 'Tick the box to agree to the draft Terms and Privacy notice.' },
    });
    assert.equal(r.cookies.length, 0);
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM users WHERE email = 'x'").get().n, 0);
    const long = await call(app, 'POST', '/api/users', { body: { email: `${'a'.repeat(250)}@x.io`, password: 'password1', agreeTerms: true } });
    assert.equal(long.json.error.fields.email.message, 'Email is too long.');
    assert.equal(long.json.error.message, 'Email is too long.');
    const short = await call(app, 'POST', '/api/users', { body: { email: 'bo@test.local', password: 'short', agreeTerms: true } });
    assert.equal(short.json.error.code, 'too_short');
    assert.deepEqual(short.json.error.params, { length: 5 });
  });

  test('a taken email (after normalisation) gets 409 email_taken with the J3 text (API, Rule 59)', async () => {
    await signUp(app, 'taken@test.local');
    const r = await call(app, 'POST', '/api/users', { body: { email: 'TAKEN@test.local ', password: 'password2', agreeTerms: true, timeZone: 'UTC' } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'email_taken');
    assert.equal(r.json.error.message, 'An account with this email already exists. Sign in instead, or reset your password.');
    assert.equal(r.cookies.length, 0);
  });

  test('passwords are never trimmed: the exact string with spaces is required to sign in (Rule 49)', async () => {
    await signUp(app, 'space@test.local', { password: ' pass word ' });
    assert.equal((await call(app, 'POST', '/api/session', { body: { email: 'space@test.local', password: 'pass word' } })).status, 401);
    assert.equal((await call(app, 'POST', '/api/session', { body: { email: 'space@test.local', password: ' pass word ' } })).status, 200);
  });

  test('GET /api/me without a valid session is 401 session_ended (Rule 52)', async () => {
    for (const cookie of [undefined, 'pt_session=nope', `pt_session=${'a'.repeat(43)}`]) {
      const r = await call(app, 'GET', '/api/me', { cookie });
      assert.equal(r.status, 401);
      assert.equal(r.json.error.code, 'session_ended');
      assert.equal(r.json.error.message, 'Your session ended. Sign in again to continue.');
    }
  });

  test('CSRF order: Origin first, then 415, then session 401, then X-CSRF-Token 403 (Rule 55)', async () => {
    const a = await signUp(app, 'csrf@test.local');
    const noOrigin = await call(app, 'DELETE', '/api/session', { cookie: a.cookie, csrf: a.csrf, origin: false });
    assert.equal(noOrigin.status, 403);
    const sameSite = await call(app, 'DELETE', '/api/session', { cookie: a.cookie, origin: false, headers: { 'Sec-Fetch-Site': 'same-origin' } });
    assert.equal(sameSite.status, 403, 'Sec-Fetch-Site passes step 1, the missing token fails step 4');
    assert.equal(sameSite.json.error.code, 'csrf_failed');
    const media = await fetch(`${app.origin}/api/session`, { method: 'DELETE', headers: { Origin: app.origin, 'Content-Type': 'text/plain', Cookie: a.cookie }, body: 'x' });
    assert.equal(media.status, 415);
    const noSession = await call(app, 'DELETE', '/api/session', {});
    assert.equal(noSession.status, 401, '401 before 403');
    const wrong = await call(app, 'DELETE', '/api/session', { cookie: a.cookie, csrf: 'x'.repeat(43) });
    assert.equal(wrong.status, 403);
    assert.equal(wrong.json.error.code, 'csrf_failed');
    assert.equal((await call(app, 'GET', '/api/me', { cookie: a.cookie })).status, 200, 'session still alive');
  });

  test('sign-out deletes the session and clears the cookie with Max-Age=0 (Rule 53)', async () => {
    const a = await signUp(app, 'out@test.local');
    const r = await call(app, 'DELETE', '/api/session', { cookie: a.cookie, csrf: a.csrf });
    assert.equal(r.status, 204);
    assert.deepEqual(r.cookies, ['pt_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0']);
    assert.equal((await call(app, 'GET', '/api/me', { cookie: a.cookie })).status, 401);
  });

  test('pages: /app with a session is served; signed-out and expired sessions redirect (Rule 62)', async () => {
    const a = await signUp(app, 'page@test.local');
    const ok = await call(app, 'GET', '/app', { cookie: a.cookie });
    assert.equal(ok.status, 200);
    assert.match(ok.text, /<h1/);
    const settings = await call(app, 'GET', '/settings/account', { cookie: a.cookie });
    assert.ok([200, 404].includes(settings.status), 'shell arrives with its ticket');
    const out = await call(app, 'GET', '/app', { cookie: 'pt_session=bogus' });
    assert.equal(out.status, 303);
    assert.equal(out.headers.get('location'), '/signin?next=%2Fapp');
  });

  test('a user with no membership is sent to /no-household from member pages (Rules 39, 62)', async () => {
    const a = await signUp(app, 'lonely@test.local');
    app.db.prepare('DELETE FROM memberships WHERE user_id = ?').run(a.me.user.id);
    const r = await call(app, 'GET', '/app', { cookie: a.cookie });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/no-household');
    const me = await call(app, 'GET', '/api/me', { cookie: a.cookie });
    assert.equal(me.json.household, null);
  });

  test('the dev outbox page and API exist in test mode (Rule 96)', async () => {
    const page = await call(app, 'GET', '/dev/outbox');
    assert.equal(page.status, 200);
    assert.match(page.text, /<title>Outbox · Pantry Timer<\/title>/);
    const list = await call(app, 'GET', '/dev/api/outbox');
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.json.messages));
    const clear = await call(app, 'POST', '/dev/api/outbox/clear');
    assert.equal(clear.status, 204);
    const noOrigin = await call(app, 'POST', '/dev/api/outbox/clear', { origin: false });
    assert.equal(noOrigin.status, 403, 'dev writes keep the Origin check');
  });

  test('POST /__test/seed-items adds live items to the user household and bumps the version (Testability "Seeding")', async () => {
    const a = await signUp(app, 'seed@test.local');
    const r = await call(app, 'POST', '/__test/seed-items', { body: { email: 'seed@test.local', count: 3, expiry: '2026-06-25' } });
    assert.equal(r.status, 201);
    assert.equal(r.json.ids.length, 3);
    const rows = app.db.prepare('SELECT household_id, expiry, added_by_user_id FROM items WHERE id IN (?, ?, ?)').all(...r.json.ids);
    assert.ok(rows.every((x) => x.household_id === a.me.household.id && x.expiry === '2026-06-25' && x.added_by_user_id === a.me.user.id));
    assert.equal(app.db.prepare('SELECT version FROM households WHERE id = ?').get(a.me.household.id).version, 2);
    assert.equal((await call(app, 'POST', '/__test/seed-items', { body: { email: 'none@test.local', count: 1, expiry: '2026-06-25' } })).status, 404);
    assert.equal((await call(app, 'POST', '/__test/seed-items', { body: { email: 'seed@test.local', count: 0, expiry: '2026-06-25' } })).status, 400);
    assert.equal((await call(app, 'POST', '/__test/seed-items', { body: { email: 'seed@test.local', count: 1, expiry: 'soon' } })).status, 400);
  });
});

describe('sign-in, sliding sessions and the rate limit', () => {
  let app;
  before(async () => { app = await boot(); await signUp(app, 'ana@test.local'); });

  test('sign-in sets a new cookie, updates a valid time zone and deletes the session the request came with (Rules 53, 54)', async () => {
    const first = await call(app, 'POST', '/api/session', { body: { email: 'ana@test.local', password: 'password1', timeZone: 'Europe/Berlin' } });
    assert.equal(first.status, 200);
    const t1 = tokenOf(first);
    assert.ok(t1);
    const second = await call(app, 'POST', '/api/session', { cookie: `pt_session=${t1}`, body: { email: 'ANA@test.local', password: 'password1', timeZone: 'Nope/Nope' } });
    assert.equal(second.status, 200);
    assert.notEqual(tokenOf(second), t1);
    assert.equal((await call(app, 'GET', '/api/me', { cookie: `pt_session=${t1}` })).status, 401, 'old session gone');
    const me = await call(app, 'GET', '/api/me', { cookie: `pt_session=${tokenOf(second)}` });
    assert.equal(me.json.user.timeZone, 'Europe/Berlin');
  });

  test('wrong password and unknown email get the same 401 bad_credentials body (Rules 51, 59)', async () => {
    const wrong = await call(app, 'POST', '/api/session', { body: { email: 'ana@test.local', password: 'nope-nope' } });
    const unknown = await call(app, 'POST', '/api/session', { body: { email: 'ghost@test.local', password: 'nope-nope' } });
    const empty = await call(app, 'POST', '/api/session', { body: {} });
    for (const r of [wrong, unknown, empty]) {
      assert.equal(r.status, 401);
      assert.deepEqual(r.json, { error: { code: 'bad_credentials', message: 'Email or password is not right. Check both, or reset your password.' } });
    }
  });

  test('the 5th failure returns 429 with Retry-After 60; the lock refuses even the right password; it lifts after 60 s (Rule 56)', async () => {
    const bad = { email: 'lock@test.local', password: 'wrong-pass' };
    await signUp(app, 'lock@test.local');
    for (let i = 1; i <= 4; i += 1) assert.equal((await call(app, 'POST', '/api/session', { body: bad })).status, 401, `failure ${i}`);
    const fifth = await call(app, 'POST', '/api/session', { body: bad });
    assert.equal(fifth.status, 429);
    assert.equal(fifth.headers.get('retry-after'), '60');
    assert.deepEqual(fifth.json.error, { code: 'rate_limited', message: 'Too many sign-in attempts. Wait 1 minute and try again.', params: { retryAfterSeconds: 60 } });
    const locked = await call(app, 'POST', '/api/session', { body: { email: 'Lock@test.local', password: 'password1' } });
    assert.equal(locked.status, 429);
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 60_000 } });
    assert.equal((await call(app, 'POST', '/api/session', { body: { email: 'lock@test.local', password: 'password1' } })).status, 200);
  });

  test('a successful sign-in clears the failure counter (Rule 56)', async () => {
    await signUp(app, 'reset-counter@test.local');
    const bad = { email: 'reset-counter@test.local', password: 'wrong-pass' };
    for (let i = 0; i < 4; i += 1) await call(app, 'POST', '/api/session', { body: bad });
    assert.equal((await call(app, 'POST', '/api/session', { body: { ...bad, password: 'password1' } })).status, 200);
    for (let i = 0; i < 4; i += 1) assert.equal((await call(app, 'POST', '/api/session', { body: bad })).status, 401);
  });

  test('a session used more than an hour after its last refresh gets a fresh cookie; 30 idle days end it (Rule 52)', async () => {
    const s = await call(app, 'POST', '/api/session', { body: { email: 'ana@test.local', password: 'password1' } });
    const cookie = `pt_session=${tokenOf(s)}`;
    const quiet = await call(app, 'GET', '/api/me', { cookie });
    assert.equal(quiet.cookies.length, 0);
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 61 * 60 * 1000 } });
    const slid = await call(app, 'GET', '/api/me', { cookie });
    assert.equal(slid.status, 200);
    assert.equal(slid.cookies.length, 1);
    assert.match(slid.cookies[0], /Max-Age=2592000$/);
    const page = await call(app, 'GET', '/app', { cookie });
    assert.equal(page.status, 200);
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 30 * 86400000 } });
    assert.equal((await call(app, 'GET', '/api/me', { cookie })).status, 401);
  });
});

describe('per-IP limits (Rules 56, 57)', () => {
  test('sign-up allows 50 attempts per IP per hour, then 429', async () => {
    const app = await boot();
    for (let i = 0; i < 50; i += 1) assert.equal((await call(app, 'POST', '/api/users', { body: { email: 'x' } })).status, 400);
    const r = await call(app, 'POST', '/api/users', { body: { email: 'x' } });
    assert.equal(r.status, 429);
    assert.equal(r.json.error.code, 'rate_limited');
    assert.ok(Number(r.headers.get('retry-after')) > 0);
  });

  test('sign-in allows 100 attempts per IP per 10 minutes, then 429 for any email', async () => {
    const app = await boot();
    const bad = { email: 'flood@test.local', password: 'wrong-pass' };
    for (let i = 0; i < 100; i += 1) await call(app, 'POST', '/api/session', { body: bad });
    const other = await call(app, 'POST', '/api/session', { body: { email: 'other@test.local', password: 'wrong-pass' } });
    assert.equal(other.status, 429);
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 10 * 60 * 1000 } });
    assert.equal((await call(app, 'POST', '/api/session', { body: { email: 'other@test.local', password: 'wrong-pass' } })).status, 401);
  });

  test('forgot allows 50 per IP per hour; reset check and reset share 50 per IP per 10 minutes', async () => {
    const app = await boot();
    for (let i = 0; i < 50; i += 1) assert.equal((await call(app, 'POST', '/api/password/forgot', { body: { email: `p${i}@test.local` } })).status, 202);
    assert.equal((await call(app, 'POST', '/api/password/forgot', { body: { email: 'q@test.local' } })).status, 429);
    for (let i = 0; i < 25; i += 1) await call(app, 'POST', '/api/password/reset/check', { body: { token: 'x' } });
    for (let i = 0; i < 25; i += 1) await call(app, 'POST', '/api/password/reset', { body: { token: 'x', password: 'a', confirm: 'a' } });
    assert.equal((await call(app, 'POST', '/api/password/reset/check', { body: { token: 'x' } })).status, 429);
  });
});

describe('forgot and reset password', () => {
  let app;
  before(async () => { app = await boot(); await signUp(app, 'ana@test.local', { displayName: 'Ana' }); });

  const outbox = async () => (await call(app, 'GET', '/dev/api/outbox')).json.messages;
  const resetToken = (m) => new URL(m.links[0].href, app.origin).searchParams.get('token');

  test('forgot answers 202 {} for known and unknown emails; only the known one gets an email, written after the response (Rule 59)', async () => {
    const known = await call(app, 'POST', '/api/password/forgot', { body: { email: ' ANA@test.local' } });
    const unknown = await call(app, 'POST', '/api/password/forgot', { body: { email: 'ghost@test.local' } });
    assert.equal(known.status, 202);
    assert.equal(unknown.status, 202);
    assert.equal(known.text, unknown.text);
    assert.deepEqual(known.json, {});
    const msgs = await waitFor(async () => { const m = await outbox(); return m.length ? m : null; });
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0].to, 'ana@test.local');
    assert.equal(msgs[0].kind, 'password_reset');
    assert.equal(msgs[0].subject, 'Reset your Pantry Timer password');
    assert.equal(msgs[0].links[0].text, 'Set a new password');
    assert.match(msgs[0].links[0].href, /^\/reset\?token=[A-Za-z0-9_-]{43}$/);
    const stored = app.db.prepare('SELECT token_hash FROM tokens').all();
    assert.ok(!JSON.stringify(stored).includes(resetToken(msgs[0])), 'token hashed at rest');
  });

  test('forgot with bad syntax is 400 with the email field error (API)', async () => {
    const r = await call(app, 'POST', '/api/password/forgot', { body: { email: 'x' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.fields.email.code, 'invalid');
  });

  test('a fourth forgot request in an hour for one email is answered the same but sends nothing (Rule 57)', async () => {
    await signUp(app, 'quota@test.local');
    for (let i = 0; i < 4; i += 1) assert.equal((await call(app, 'POST', '/api/password/forgot', { body: { email: 'quota@test.local' } })).status, 202);
    await waitFor(async () => (await outbox()).filter((m) => m.to === 'quota@test.local').length === 3);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal((await outbox()).filter((m) => m.to === 'quota@test.local').length, 3);
  });

  test('reset: check, mismatch, too short, success revokes every session, single use, old password fails (Rules 53, 58)', async () => {
    const a = await call(app, 'POST', '/api/session', { body: { email: 'ana@test.local', password: 'password1' } });
    const cookie = `pt_session=${tokenOf(a)}`;
    await call(app, 'POST', '/api/password/forgot', { body: { email: 'ana@test.local' } });
    const msg = await waitFor(async () => (await outbox()).find((m) => m.to === 'ana@test.local'));
    const token = resetToken(msg);
    assert.deepEqual((await call(app, 'POST', '/api/password/reset/check', { body: { token } })).json, { valid: true });
    const bad = await call(app, 'POST', '/api/password/reset/check', { body: { token: 'x'.repeat(43) } });
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.json.error, { code: 'token_invalid', message: 'This reset link has already been used or has expired. Ask for a new one.' });
    const mismatch = await call(app, 'POST', '/api/password/reset', { body: { token, password: 'newpass99', confirm: 'newpass98' } });
    assert.equal(mismatch.status, 400);
    assert.equal(mismatch.json.error.code, 'password_mismatch');
    assert.equal(mismatch.json.error.message, 'The two passwords do not match.');
    const short = await call(app, 'POST', '/api/password/reset', { body: { token, password: 'short', confirm: 'short' } });
    assert.equal(short.json.error.code, 'too_short');
    const ok = await call(app, 'POST', '/api/password/reset', { body: { token, password: 'newpass99', confirm: 'newpass99' } });
    assert.equal(ok.status, 204);
    assert.equal((await call(app, 'GET', '/api/me', { cookie })).status, 401, 'sessions revoked');
    assert.equal((await call(app, 'POST', '/api/password/reset', { body: { token, password: 'newpass77', confirm: 'newpass77' } })).json.error.code, 'token_invalid');
    assert.equal((await call(app, 'POST', '/api/session', { body: { email: 'ana@test.local', password: 'password1' } })).status, 401);
    assert.equal((await call(app, 'POST', '/api/session', { body: { email: 'ana@test.local', password: 'newpass99' } })).status, 200);
    const actions = app.db.prepare('SELECT action FROM audit_log ORDER BY id').all().map((r) => r.action);
    assert.deepEqual(actions.slice(-2), ['password.reset', 'sessions.revoked']);
  });

  test('a newer forgot request voids the older link; a link expires after 60 minutes (Rule 58)', async () => {
    await signUp(app, 'void@test.local');
    await call(app, 'POST', '/api/password/forgot', { body: { email: 'void@test.local' } });
    const first = resetToken(await waitFor(async () => (await outbox()).find((m) => m.to === 'void@test.local')));
    await call(app, 'POST', '/api/password/forgot', { body: { email: 'void@test.local' } });
    const second = resetToken(await waitFor(async () => (await outbox()).find((m) => m.to === 'void@test.local' && resetToken(m) !== first)));
    assert.equal((await call(app, 'POST', '/api/password/reset/check', { body: { token: first } })).status, 400);
    assert.equal((await call(app, 'POST', '/api/password/reset/check', { body: { token: second } })).status, 200);
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 60 * 60 * 1000 } });
    assert.equal((await call(app, 'POST', '/api/password/reset/check', { body: { token: second } })).status, 400);
  });

  test('logs of the whole flow hold no email, password, token or cookie (Rule 60)', () => {
    const all = app.logs.join('\n');
    for (const secret of ['ana@test.local', 'password1', 'newpass99', 'pt_session', 'token=']) assert.ok(!all.includes(secret), secret);
    assert.ok(app.logs.some((l) => JSON.parse(l).route === '/api/password/reset'));
    assert.ok(app.logs.some((l) => typeof JSON.parse(l).userId === 'number'), 'userId is logged on session routes');
  });

  test('outbox messages never contain the password (ux.md J5.3)', async () => {
    assert.ok(!JSON.stringify(await outbox()).includes('password1'));
  });
});

describe('production gating (Rule 96)', () => {
  test('/dev/outbox and /dev/api/outbox answer 404 in production', async () => {
    const prev = process.env.PT_STUBS_ACK;
    process.env.PT_STUBS_ACK = 'local-only';
    try {
      const app = await boot({ env: 'production', now: undefined });
      assert.equal((await call(app, 'GET', '/dev/outbox')).status, 404);
      assert.equal((await call(app, 'GET', '/dev/api/outbox')).status, 404);
      const r = await call(app, 'POST', '/api/users', { body: { email: 'p@test.local', password: 'password1', agreeTerms: true } });
      assert.match(r.cookies[0], /^__Host-pt_session=[A-Za-z0-9_-]{43}; HttpOnly; SameSite=Strict; Path=\/; Max-Age=2592000; Secure$/);
    } finally {
      if (prev === undefined) delete process.env.PT_STUBS_ACK;
      else process.env.PT_STUBS_ACK = prev;
    }
  });
});
