// Auth building blocks (design.md Auth and sessions; Rules 50 to 58, 90, 96, 102).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { hashPassword, verifyPassword, parseHash, DUMMY_HASH, SCRYPT } from '../server/auth/passwords.js';
import { createSessionStore, SESSION_MS, ABSOLUTE_MS, REFRESH_MS } from '../server/auth/sessions.js';
import { createTokenStore, RESET_TTL_MS } from '../server/auth/tokens.js';
import { createWindowLimiter, createSignInLimiter } from '../server/auth/rate-limit.js';
import { parseCookies, sessionCookie, clearSessionCookie, cookieName } from '../server/http/cookies.js';
import { createOutbox, safeLink, stripControls } from '../server/mail/outbox.js';
import { passwordResetMessage } from '../server/mail/templates.js';
import { openDatabase } from '../server/db.js';
import { createClock } from '../server/clock.js';

const NOW = '2026-06-15T16:00:00.000Z';
const sha = (s) => createHash('sha256').update(s).digest();

function fixture() {
  const clock = createClock({ fixed: NOW, allowOffset: true });
  const db = openDatabase(':memory:', { nowIso: clock.nowIso });
  const user = db.prepare("INSERT INTO users (email, password_hash, created_at, password_changed_at) VALUES ('a@b.co', 'x', ?, ?)").run(NOW, NOW);
  const other = db.prepare("INSERT INTO users (email, password_hash, created_at, password_changed_at) VALUES ('c@d.co', 'x', ?, ?)").run(NOW, NOW);
  return { clock, db, userId: Number(user.lastInsertRowid), otherId: Number(other.lastInsertRowid) };
}

// ---------- passwords (Rules 50, 51) ----------

test('hashPassword stores scrypt$32768$8$1$salt$key and verifyPassword accepts only the same password (Rule 50)', async () => {
  const h = await hashPassword('password1');
  assert.match(h, /^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$/);
  assert.notEqual(await hashPassword('password1'), h, 'random salt');
  assert.equal(await verifyPassword('password1', h), true);
  assert.equal(await verifyPassword('password2', h), false);
  assert.equal(await verifyPassword(' password1', h), false, 'never trimmed');
  assert.deepEqual(SCRYPT, { N: 32768, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 });
});

test('verifyPassword reads parameters from the stored string; production refuses N below 32768 (Rule 50)', async () => {
  const low = await hashPassword('password1', { N: 1024 });
  assert.equal(parseHash(low).N, 1024);
  assert.equal(await verifyPassword('password1', low), true);
  assert.equal(await verifyPassword('password1', low, { production: true }), false);
});

test('verifyPassword rejects malformed stored strings and the dummy hash matches nothing useful (Rule 51)', async () => {
  for (const bad of ['', 'bcrypt$x', 'scrypt$1$8$1$a$b', 'scrypt$32768$8$1$$', 'scrypt$abc$8$1$AAAA$AAAA', null]) {
    assert.equal(parseHash(bad), null, String(bad));
    assert.equal(await verifyPassword('x', bad), false);
  }
  assert.ok(parseHash(DUMMY_HASH));
  assert.equal(await verifyPassword('password1', DUMMY_HASH), false);
});

// ---------- sessions (Rules 52, 53, 102) ----------

test('a session token is 43 base64url characters; only its SHA-256 is stored, with a CSRF token (Auth and sessions)', () => {
  const { db, clock, userId } = fixture();
  const store = createSessionStore({ db, clock });
  const s = store.create(userId);
  assert.match(s.token, /^[A-Za-z0-9_-]{43}$/);
  assert.match(s.csrfToken, /^[A-Za-z0-9_-]{43}$/);
  const row = db.prepare('SELECT * FROM sessions').get();
  assert.deepEqual(Buffer.from(row.token_hash), sha(s.token));
  assert.equal(row.created_at, NOW);
  assert.equal(row.expires_at, new Date(Date.parse(NOW) + SESSION_MS).toISOString());
  assert.ok(!JSON.stringify(row).includes(s.token));
  const found = store.lookup(s.token);
  assert.equal(found.userId, userId);
  assert.equal(found.csrfToken, s.csrfToken);
  assert.equal(found.refreshed, false);
});

test('lookup returns null for unknown, malformed or expired tokens (Rule 52)', () => {
  const { db, clock, userId } = fixture();
  const store = createSessionStore({ db, clock });
  assert.equal(store.lookup(undefined), null);
  assert.equal(store.lookup('short'), null);
  assert.equal(store.lookup('a'.repeat(43)), null);
  const s = store.create(userId);
  clock.advanceBy(SESSION_MS);
  assert.equal(store.lookup(s.token), null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n, 0, 'expired row removed');
});

test('use slides the 30-day window, refreshing only after an hour (Rule 52)', () => {
  const { db, clock, userId } = fixture();
  const store = createSessionStore({ db, clock });
  const s = store.create(userId);
  clock.advanceBy(REFRESH_MS);
  assert.equal(store.lookup(s.token).refreshed, false, 'exactly 1 hour is not more than 1 hour');
  clock.advanceBy(1);
  assert.equal(store.lookup(s.token).refreshed, true);
  const row = db.prepare('SELECT * FROM sessions').get();
  assert.equal(row.last_seen_at, clock.nowIso());
  assert.equal(row.expires_at, new Date(clock.nowMs() + SESSION_MS).toISOString());
  clock.advanceBy(SESSION_MS - 1);
  assert.ok(store.lookup(s.token), 'still alive inside the slid window');
});

test('a session never lives past 90 days from creation, however often it is used (Rule 102)', () => {
  const { db, clock, userId } = fixture();
  const store = createSessionStore({ db, clock });
  const s = store.create(userId);
  for (let used = 0; used < ABSOLUTE_MS - 20 * 86400000; used += 20 * 86400000) {
    clock.advanceBy(20 * 86400000);
    assert.ok(store.lookup(s.token), `alive after ${used} ms`);
  }
  clock.advanceTo(new Date(Date.parse(NOW) + ABSOLUTE_MS).toISOString());
  assert.equal(store.lookup(s.token), null);
});

test('remove deletes one session; removeAllForUser deletes every session of that user only (Rule 53)', () => {
  const { db, clock, userId, otherId } = fixture();
  const store = createSessionStore({ db, clock });
  const a = store.create(userId);
  const b = store.create(userId);
  const c = store.create(otherId);
  store.remove(a.token);
  store.remove('not-a-token');
  assert.equal(store.lookup(a.token), null);
  assert.ok(store.lookup(b.token));
  assert.equal(store.removeAllForUser(userId), 1);
  assert.equal(store.lookup(b.token), null);
  assert.ok(store.lookup(c.token));
  store.touch(c.token);
  assert.ok(store.lookup(c.token));
});

test('csrfMatches compares the header with the session token in constant time (Rule 55)', () => {
  const { db, clock, userId } = fixture();
  const store = createSessionStore({ db, clock });
  const s = store.create(userId);
  const found = store.lookup(s.token);
  assert.equal(store.csrfMatches(found, s.csrfToken), true);
  assert.equal(store.csrfMatches(found, `${s.csrfToken}x`), false);
  assert.equal(store.csrfMatches(found, undefined), false);
  assert.equal(store.csrfMatches(found, ['a', 'b']), false);
  assert.equal(store.csrfMatches(found, 'a'.repeat(43)), false);
});

// ---------- reset tokens (Rule 58) ----------

test('reset tokens are stored hashed, valid 60 minutes, single use, and a newer one voids older ones (Rule 58)', () => {
  const { db, clock, userId } = fixture();
  const tokens = createTokenStore({ db, clock });
  const first = tokens.issueReset(userId);
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  const row = db.prepare('SELECT * FROM tokens').get();
  assert.deepEqual(Buffer.from(row.token_hash), sha(first));
  assert.equal(row.purpose, 'password_reset');
  assert.equal(row.expires_at, new Date(Date.parse(NOW) + RESET_TTL_MS).toISOString());
  assert.equal(tokens.findReset(first).userId, userId);
  const second = tokens.issueReset(userId);
  assert.equal(tokens.findReset(first), null, 'older token voided');
  assert.equal(tokens.findReset(second).userId, userId);
  tokens.markUsed(tokens.findReset(second).tokenHash);
  assert.equal(tokens.findReset(second), null, 'single use');
  const third = tokens.issueReset(userId);
  clock.advanceBy(RESET_TTL_MS);
  assert.equal(tokens.findReset(third), null, 'expired at 60 minutes');
  assert.equal(tokens.findReset('nope'), null);
  assert.equal(tokens.findReset(null), null);
});

// ---------- rate limits (Rules 56, 57) ----------

test('a window limiter allows `limit` hits per window and reports when the oldest hit leaves (Rule 57)', () => {
  const clock = createClock({ fixed: NOW, allowOffset: true });
  const lim = createWindowLimiter({ clock, limit: 3, windowMs: 60_000 });
  for (let i = 0; i < 3; i += 1) assert.deepEqual(lim.hit('ip'), { ok: true, retryAfterSeconds: 0 });
  assert.deepEqual(lim.hit('ip'), { ok: false, retryAfterSeconds: 60 });
  assert.equal(lim.hit('other').ok, true, 'keys are separate');
  clock.advanceBy(59_500);
  assert.deepEqual(lim.hit('ip'), { ok: false, retryAfterSeconds: 1 });
  clock.advanceBy(500);
  assert.equal(lim.hit('ip').ok, true);
});

test('sign-in limiter: the 5th failure in 60 s locks the email for 60 s; success clears it (Rule 56)', () => {
  const clock = createClock({ fixed: NOW, allowOffset: true });
  const lim = createSignInLimiter({ clock });
  for (let i = 1; i <= 4; i += 1) {
    assert.equal(lim.blockedFor('a@b.co'), 0);
    assert.equal(lim.fail('a@b.co'), 0, `failure ${i}`);
  }
  assert.equal(lim.fail('a@b.co'), 60, '5th failure');
  assert.equal(lim.blockedFor('a@b.co'), 60);
  assert.equal(lim.blockedFor('c@d.co'), 0);
  clock.advanceBy(30_000);
  assert.equal(lim.blockedFor('a@b.co'), 30);
  clock.advanceBy(30_000);
  assert.equal(lim.blockedFor('a@b.co'), 0, 'free after 60 s');
  assert.equal(lim.fail('a@b.co'), 0, 'counting starts again');
  for (let i = 0; i < 3; i += 1) lim.fail('x@y.co');
  lim.succeed('x@y.co');
  for (let i = 0; i < 4; i += 1) assert.equal(lim.fail('x@y.co'), 0, 'counter was cleared by success');
});

test('sign-in limiter: failures older than 60 s do not count (Rule 56 sliding window)', () => {
  const clock = createClock({ fixed: NOW, allowOffset: true });
  const lim = createSignInLimiter({ clock });
  for (let i = 0; i < 4; i += 1) lim.fail('a@b.co');
  clock.advanceBy(60_001);
  assert.equal(lim.fail('a@b.co'), 0);
});

// ---------- cookies (Rule 54) ----------

test('the session cookie has exactly the Rule 54 attributes; production uses __Host- and Secure', () => {
  const t = 'a'.repeat(43);
  assert.equal(sessionCookie(t, { production: false }), `pt_session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`);
  assert.equal(sessionCookie(t, { production: true }), `__Host-pt_session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000; Secure`);
  assert.equal(clearSessionCookie({ production: false }), 'pt_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  assert.equal(cookieName({ production: true }), '__Host-pt_session');
});

test('parseCookies reads name=value pairs and keeps the first of duplicates', () => {
  assert.deepEqual({ ...parseCookies('pt_session=abc; other=1; pt_session=zzz') }, { pt_session: 'abc', other: '1' });
  assert.deepEqual({ ...parseCookies(undefined) }, {});
  assert.deepEqual({ ...parseCookies('junk; =x; a=%E0') }, { a: '%E0' });
});

// ---------- outbox (Rules 90, 96) ----------

function tmpOutbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  const clock = createClock({ fixed: NOW, allowOffset: true });
  return { dir, clock, file: path.join(dir, 'sub', 'outbox.jsonl'), done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('the outbox writes one JSON line per message and lists newest first (Rule 90)', () => {
  const t = tmpOutbox();
  try {
    const box = createOutbox({ path: t.file, clock: t.clock });
    assert.deepEqual(box.list(), []);
    const a = box.write({ kind: 'password_reset', to: 'a@b.co', subject: 'One', text: 'Body', links: [{ text: 'Set a new password', href: `/reset?token=${'x'.repeat(43)}` }] });
    t.clock.advanceBy(1000);
    box.write({ kind: 'invite', to: 'c@d.co', subject: 'Two', text: 'Hi', links: [] });
    const lines = fs.readFileSync(t.file, 'utf8').trim().split('\n');
    assert.equal(lines.length, 2);
    const first = JSON.parse(lines[0]);
    assert.deepEqual(Object.keys(first).sort(), ['createdAt', 'headers', 'id', 'kind', 'links', 'subject', 'text', 'to']);
    assert.equal(first.id, a.id);
    assert.equal(first.createdAt, NOW);
    assert.deepEqual(box.list().map((m) => m.subject), ['Two', 'One']);
    box.clear();
    assert.deepEqual(box.list(), []);
  } finally {
    t.done();
  }
});

test('the outbox strips control characters from header values and drops links outside the allowed pattern (Rule 90, Security notes)', () => {
  const t = tmpOutbox();
  try {
    const box = createOutbox({ path: t.file, clock: t.clock });
    const m = box.write({
      kind: 'reminder', to: 'a@b.co\r\nBcc: evil@x.io', subject: 'Hi\r\nX-Evil: 1', text: 'line1\nline2',
      headers: { 'List-Unsubscribe': '</reminders/off?token=abc>\r\nX: y' },
      links: [
        { text: 'ok\u0000', href: `/reminders/off?token=${'a'.repeat(30)}` },
        { text: 'bad', href: 'https://evil.test/' },
        { text: 'js', href: 'javascript:alert(1)' },
        { text: 'join', href: '/join/ABCD-1234' },
      ],
    });
    assert.equal(m.to, 'a@b.coBcc: evil@x.io');
    assert.equal(m.subject, 'HiX-Evil: 1');
    assert.equal(m.text, 'line1\nline2', 'body keeps its line breaks');
    assert.equal(m.headers['List-Unsubscribe'], '</reminders/off?token=abc>X: y');
    assert.deepEqual(m.links, [{ text: 'ok', href: `/reminders/off?token=${'a'.repeat(30)}` }, { text: 'join', href: '/join/ABCD-1234' }]);
    assert.equal(stripControls('a\u0085b\u007f'), 'ab');
    assert.equal(safeLink('/reset'), true);
    assert.equal(safeLink('/reset?token=short'), false);
    assert.equal(safeLink(5), false);
  } finally {
    t.done();
  }
});

test('a corrupt outbox line is skipped when listing', () => {
  const t = tmpOutbox();
  try {
    const box = createOutbox({ path: t.file, clock: t.clock });
    box.write({ kind: 'invite', to: 'a@b.co', subject: 'S', text: 'T', links: [] });
    fs.appendFileSync(t.file, 'not json\n');
    assert.equal(box.list().length, 1);
  } finally {
    t.done();
  }
});

test('the reset email has the ux.md subject and link and no password (Rule 90, ux.md J5.3)', () => {
  const token = 'T'.repeat(43);
  const m = passwordResetMessage({ to: 'a@b.co', token });
  assert.equal(m.kind, 'password_reset');
  assert.equal(m.subject, 'Reset your Pantry Timer password');
  assert.deepEqual(m.links, [{ text: 'Set a new password', href: `/reset?token=${token}` }]);
  assert.equal(safeLink(m.links[0].href), true);
  assert.ok(!/password1/.test(JSON.stringify(m)));
});
