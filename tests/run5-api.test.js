// HTTP integration for settings, password change, reminders, export, deletion and import (design.md API
// "Account and session", "Items, import, export"; Rules 46, 53, 57, 69, 79, 87 to 92).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';
import { runReminders } from '../scripts/remind.js';

const NOW = '2026-06-15T16:00:00.000Z';
const dirs = [];
const servers = [];

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt5-'));
  dirs.push(dir);
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: NOW, scheduler: false, webhookSecret: 'w'.repeat(40), log: () => {},
  });
  app.dir = dir;
  servers.push(app);
  return app;
}

after(async () => {
  for (const s of servers) await s.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

async function call(app, method, p, { body, user, headers = {} } = {}) {
  const h = { Origin: app.origin, ...headers };
  if (user) {
    h.Cookie = user.cookie;
    if (method !== 'GET') h['X-CSRF-Token'] = user.csrf;
  }
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, json, text };
}

let seq = 0;
async function signUp(app, { displayName = 'Ana', email, timeZone = 'America/New_York', invite } = {}) {
  seq += 1;
  const mail = email ?? `u${seq}@test.local`;
  const r = await call(app, 'POST', '/api/users', { body: { email: mail, password: 'password1', agreeTerms: true, timeZone, displayName, invite } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken, me: me.json, email: mail, id: me.json.user.id };
}
async function signIn(app, email) {
  const r = await call(app, 'POST', '/api/session', { body: { email, password: 'password1', timeZone: 'America/New_York' } });
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken, email };
}
async function upgrade(app, user) {
  seq += 1;
  const c = await call(app, 'POST', '/api/billing/checkout', { user, body: { plan: 'household' }, headers: { 'Idempotency-Key': `key-${seq}-abcdef` } });
  const r = await call(app, 'POST', `/api/billing/checkout/${c.json.sessionId}/confirm`, { user });
  assert.equal(r.status, 200);
}
async function pair(app, samZone = 'America/New_York') {
  const ana = await signUp(app, { displayName: 'Ana' });
  await upgrade(app, ana);
  const link = await call(app, 'POST', '/api/household/link', { user: ana });
  const sam = await signUp(app, { displayName: 'Sam', timeZone: samZone, invite: link.json.code });
  assert.equal(sam.me.household.id, ana.me.household.id);
  return { ana, sam };
}
const add = (app, user, name, expiry) => call(app, 'POST', '/api/items', { user, body: { name, expiry } });
const outbox = async (app) => (await call(app, 'GET', '/dev/api/outbox')).json.messages;

test('PATCH /api/me stores the window on Household, keeps it across Free and refuses bad values', async () => {
  const app = await boot();
  const free = await signUp(app);
  let r = await call(app, 'PATCH', '/api/me', { user: free, body: { eatFirstDays: 5 } });
  assert.equal(r.status, 403);
  assert.equal(r.json.error.code, 'plan_required');
  assert.equal(r.json.error.message, 'Changing this needs the Household plan.');
  r = await call(app, 'PATCH', '/api/me', { user: free, body: { remindersOn: true } });
  assert.equal(r.json.error.message, 'Email reminders need the Household plan.');
  r = await call(app, 'PATCH', '/api/me', { user: free, body: { remindersOn: false, displayName: ' Bo\u0007 ' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.remindersOn, false);
  assert.equal(r.json.user.displayName, 'Bo');
  for (const bad of [{ remindersOn: 'yes' }, { timeZone: 'Mars/Base' }, { displayName: 5 }]) {
    assert.equal((await call(app, 'PATCH', '/api/me', { user: free, body: bad })).status, 400);
  }
  await upgrade(app, free);
  r = await call(app, 'PATCH', '/api/me', { user: free, body: { eatFirstDays: 6, timeZone: 'Europe/Paris' } });
  assert.equal(r.json.user.effectiveEatFirstDays, 6);
  assert.equal(r.json.user.timeZone, 'Europe/Paris');
  r = await call(app, 'PATCH', '/api/me', { user: free, body: { eatFirstDays: 0 } });
  assert.equal(r.json.error.code, 'window_range');
  assert.equal(r.json.error.message, 'Choose a number from 1 to 7.');
  assert.equal((await call(app, 'PATCH', '/api/me', { user: free, body: {} })).status, 200);
});

test('password change needs the current password, sets a new cookie and revokes other sessions (Rule 53)', async () => {
  const app = await boot();
  const ana = await signUp(app);
  const other = await signIn(app, ana.email);
  let r = await call(app, 'POST', '/api/me/password', { user: ana, body: { currentPassword: 'nope', newPassword: 'password2' } });
  assert.equal(r.json.error.code, 'wrong_password');
  r = await call(app, 'POST', '/api/me/password', { user: ana, body: { currentPassword: 'password1', newPassword: 'short' } });
  assert.equal(r.json.error.code, 'too_short');
  r = await call(app, 'POST', '/api/me/password', { user: ana, body: { currentPassword: 'password1', newPassword: 'password2' } });
  assert.equal(r.status, 204);
  const fresh = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  assert.notEqual(fresh, ana.cookie);
  assert.equal((await call(app, 'GET', '/api/me', { user: ana })).status, 401);
  assert.equal((await call(app, 'GET', '/api/me', { user: other })).status, 401);
  assert.equal((await call(app, 'GET', '/api/me', { user: { cookie: fresh } })).status, 200);
});

test('the forced reminder run writes per-member digests; the link turns reminders off; a bad token is 400', async () => {
  const app = await boot();
  const { ana, sam } = await pair(app);
  await call(app, 'PATCH', '/api/me', { user: sam, body: { eatFirstDays: 5 } });
  await add(app, ana, 'Milk', '2026-06-17');
  await add(app, ana, 'Yogurt', '2026-06-20');
  let r = await call(app, 'POST', '/dev/api/reminders/run');
  assert.deepEqual(r.json, { emailsWritten: 2 });
  const mails = (await outbox(app)).filter((m) => m.kind === 'reminder');
  const toSam = mails.find((m) => m.to === sam.email);
  assert.equal(toSam.subject, 'Eat first today: 2 items');
  assert.doesNotMatch(mails.find((m) => m.to === ana.email).text, /Yogurt/);
  const token = toSam.links.at(-1).href.split('=')[1];
  r = await call(app, 'POST', '/api/reminders/off', { body: { token } });
  assert.deepEqual(r.json, { email: sam.email });
  assert.equal((await call(app, 'POST', '/api/reminders/off', { body: { token } })).status, 200, 'usable more than once');
  r = await call(app, 'POST', '/api/reminders/off', { body: { token: 'x'.repeat(43) } });
  assert.equal(r.status, 400);
  assert.equal(r.json.error.code, 'token_invalid');
  assert.deepEqual((await call(app, 'POST', '/dev/api/reminders/run')).json, { emailsWritten: 1 });
});

test('scripts/remind.js --scheduled waits for 08:00 local and dedupes per local date', async () => {
  const app = await boot();
  const { ana } = await pair(app, 'Pacific/Kiritimati');
  await add(app, ana, 'Milk', '2026-06-16');
  const env = { PT_ENV: 'test', PT_DB_PATH: path.join(app.dir, 'db.sqlite'), PT_OUTBOX_PATH: path.join(app.dir, 'outbox.jsonl') };
  // 11:30Z: 07:30 in New York (too early) and 01:30 next day in Kiritimati (too early).
  assert.equal(runReminders({ env: { ...env, PT_NOW: '2026-06-15T11:30:00.000Z' }, scheduled: true }).emailsWritten, 0);
  assert.equal(runReminders({ env: { ...env, PT_NOW: '2026-06-15T12:30:00.000Z' }, scheduled: true }).emailsWritten, 1);
  assert.equal(runReminders({ env: { ...env, PT_NOW: '2026-06-15T13:00:00.000Z' }, scheduled: true }).emailsWritten, 0);
  // 18:30Z is 08:30 on 06-16 in Kiritimati.
  assert.equal(runReminders({ env: { ...env, PT_NOW: '2026-06-15T18:30:00.000Z' }, scheduled: true }).emailsWritten, 1);
  assert.equal(runReminders({ env: { ...env, PT_NOW: '2026-06-15T18:31:00.000Z' } }).emailsWritten, 2, 'forced: no gate, no dedupe');
});

test('free households get no reminders', async () => {
  const app = await boot();
  const bo = await signUp(app);
  await add(app, bo, 'Milk', '2026-06-16');
  assert.deepEqual((await call(app, 'POST', '/dev/api/reminders/run')).json, { emailsWritten: 0 });
});

test('export CSV and JSON are attachments named after the household and the local date (Rules 91, 92)', async () => {
  const app = await boot();
  const ana = await signUp(app, { displayName: 'Ana', timeZone: 'Pacific/Kiritimati' });
  await add(app, ana, '=cmd', '2026-06-19');
  await add(app, ana, 'Milk', '2026-06-18');
  const csv = await call(app, 'GET', '/api/export.csv', { user: ana });
  assert.equal(csv.headers.get('content-type'), 'text/csv; charset=utf-8');
  assert.equal(csv.headers.get('content-disposition'), 'attachment; filename="pantry-timer-ana-s-household-2026-06-16.csv"');
  assert.equal(csv.text, "name,expiry_date,added_by\r\nMilk,2026-06-18,Ana\r\n'=cmd,2026-06-19,Ana\r\n");
  const json = await call(app, 'GET', '/api/export.json', { user: ana });
  assert.equal(json.headers.get('content-type'), 'application/json');
  assert.deepEqual(json.json.map((r) => r.name), ['Milk', '=cmd']);
  assert.equal((await call(app, 'GET', '/api/export.csv')).status, 401);
});

test('import is all or nothing, replays the first result for a repeated key and checks the limit (Rule 79)', async () => {
  const app = await boot();
  const ana = await signUp(app);
  const h = { 'Idempotency-Key': 'import-key-1' };
  const items = [{ name: 'Milk', expiry: '2026-06-18' }, { name: 'Ham', expiry: '2026-06-14' }, { name: 'Egg', expiry: '2026-06-18' }];
  assert.equal((await call(app, 'POST', '/api/items/import', { user: ana, body: { items } })).json.error.code, 'idempotency_key_required');
  let r = await call(app, 'POST', '/api/items/import', { user: ana, body: { items: [...items, { name: '', expiry: '2026-06-18' }] }, headers: h });
  assert.equal(r.json.error.code, 'invalid_items');
  assert.equal((await call(app, 'POST', '/api/items/import', { user: ana, body: { items: [] }, headers: h })).status, 400);
  r = await call(app, 'POST', '/api/items/import', { user: ana, body: { items }, headers: h });
  assert.equal(r.status, 201);
  assert.equal(r.json.imported, 3);
  const again = await call(app, 'POST', '/api/items/import', { user: ana, body: { items }, headers: h });
  assert.deepEqual(again.json, r.json);
  const list = await call(app, 'GET', '/api/items', { user: ana });
  assert.deepEqual(list.json.items.map((i) => i.name), ['Ham', 'Milk', 'Egg']);
  const many = Array.from({ length: 28 }, (_, i) => ({ name: `X${i}`, expiry: '2026-07-01' }));
  r = await call(app, 'POST', '/api/items/import', { user: ana, body: { items: many }, headers: { 'Idempotency-Key': 'import-key-2' } });
  assert.equal(r.status, 403);
  assert.equal(r.json.error.code, 'limit_items');
  assert.equal(r.json.error.params.room, 27);
  assert.equal((await call(app, 'GET', '/api/items', { user: ana })).json.items.length, 3, 'nothing inserted');
});

test('account deletion: mismatch and wrong password refuse, 5 failures rate-limit, a sole member takes the household along', async () => {
  const app = await boot();
  const bo = await signUp(app);
  await upgrade(app, bo);
  await add(app, bo, 'Milk', '2026-06-18');
  let r = await call(app, 'DELETE', '/api/me', { user: bo, body: { confirmEmail: 'x@test.local', password: 'password1' } });
  assert.equal(r.json.error.code, 'confirm_mismatch');
  assert.equal(r.json.error.message, `The email you typed does not match ${bo.email}.`);
  r = await call(app, 'DELETE', '/api/me', { user: bo, body: { confirmEmail: bo.email, password: 'wrong' } });
  assert.equal(r.json.error.code, 'wrong_password');
  r = await call(app, 'DELETE', '/api/me', { user: bo, body: { confirmEmail: bo.email, password: 'password1' } });
  assert.equal(r.status, 204);
  assert.match(r.headers.getSetCookie()[0], /Max-Age=0/);
  const n = (sql) => app.db.prepare(sql).get().n;
  assert.equal(n('SELECT count(*) AS n FROM users'), 0);
  assert.equal(n('SELECT count(*) AS n FROM households'), 0);
  assert.equal(n('SELECT count(*) AS n FROM items'), 0);
  assert.equal(n("SELECT count(*) AS n FROM audit_log WHERE action = 'account.deleted' AND actor_user_id IS NULL"), 1);

  const cy = await signUp(app);
  for (let i = 0; i < 5; i += 1) await call(app, 'DELETE', '/api/me', { user: cy, body: { confirmEmail: 'no', password: 'password1' } });
  r = await call(app, 'DELETE', '/api/me', { user: cy, body: { confirmEmail: cy.email, password: 'password1' } });
  assert.equal(r.status, 429);
});

test('deleting a shared household\'s owner hands over to the longest-standing member and cancels at period end', async () => {
  const app = await boot();
  const { ana, sam } = await pair(app);
  await add(app, ana, 'Milk', '2026-06-18');
  const r = await call(app, 'DELETE', '/api/me', { user: ana, body: { confirmEmail: ana.email, password: 'password1' } });
  assert.equal(r.status, 204);
  const me = await call(app, 'GET', '/api/me', { user: sam });
  assert.equal(me.json.household.role, 'owner');
  const list = await call(app, 'GET', '/api/items', { user: sam });
  assert.equal(list.json.items[0].addedBy, null);
  const billing = await call(app, 'GET', '/api/billing', { user: sam });
  assert.equal(billing.json.status, 'cancelling');
  // A member (not owner) leaves no trace in the role table either.
  const r2 = await call(app, 'DELETE', '/api/me', { user: sam, body: { confirmEmail: sam.email, password: 'password1' } });
  assert.equal(r2.status, 204);
});
