// HTTP integration for billing (design.md API "Billing (stub provider)", "Dev and test only"; Rules 35, 43, 63, 65,
// 66, 68, 81 to 86, 96, 100).
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';
import { signatureHeader } from '../server/billing/events.js';

const NOW = '2026-06-15T16:00:00.000Z';
const SECRET = 'w'.repeat(40);
const dirs = [];
const servers = [];

async function boot(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  dirs.push(dir);
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: NOW, scheduler: false, webhookSecret: SECRET, log: () => {}, ...extra,
  });
  servers.push(app);
  return app;
}

after(async () => {
  for (const s of servers) await s.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

async function call(app, method, p, { body, raw, user, headers = {}, csrf = true, origin = true } = {}) {
  const h = { ...headers };
  if (origin) h.Origin = app.origin;
  if (user) {
    h.Cookie = user.cookie;
    if (csrf && method !== 'GET') h['X-CSRF-Token'] = user.csrf;
  }
  if (body !== undefined || raw !== undefined) h['Content-Type'] ??= 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, json, text };
}

let seq = 0;
async function signUp(app, { displayName = 'Ana' } = {}) {
  seq += 1;
  const email = `billing${seq}@test.local`;
  const r = await call(app, 'POST', '/api/users', { body: { email, password: 'password1', agreeTerms: true, timeZone: 'America/New_York', displayName } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken, me: me.json, email, id: me.json.user.id, householdId: me.json.household.id };
}

/** Run 4b adds invites; until then a second member is put into the household directly. */
async function addMember(app, owner) {
  const sam = await signUp(app, { displayName: 'Sam' });
  app.db.prepare('DELETE FROM memberships WHERE user_id = ?').run(sam.id);
  app.db.prepare("INSERT INTO memberships (user_id, household_id, role, joined_at) VALUES (?, ?, 'member', ?)").run(sam.id, owner.householdId, NOW);
  return sam;
}

const key = (k = 'key-0001') => ({ 'Idempotency-Key': k });

async function upgrade(app, user, k = `key-${(seq += 1)}-abcd`) {
  const c = await call(app, 'POST', '/api/billing/checkout', { user, body: { plan: 'household' }, headers: key(k) });
  assert.equal(c.status, 201, JSON.stringify(c.json));
  const r = await call(app, 'POST', `/api/billing/checkout/${c.json.sessionId}/confirm`, { user });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json;
}

const seed = (app, email, count) => call(app, 'POST', '/__test/seed-items', { body: { email, count, expiry: '2026-06-25' } });

describe('GET /api/billing', () => {
  test('a Free owner sees status free, no dates, test mode and canManage', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const r = await call(app, 'GET', '/api/billing', { user: ana });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { plan: 'free', status: 'free', renewsOn: null, endsOn: null, testMode: true, canManage: true });
  });

  test('needs a session (401 session_ended)', async () => {
    const app = await boot();
    const r = await call(app, 'GET', '/api/billing');
    assert.equal(r.status, 401);
    assert.equal(r.json.error.code, 'session_ended');
  });

  test('a user without a household gets 403 no_household', async () => {
    const app = await boot();
    const ana = await signUp(app);
    app.db.prepare('DELETE FROM memberships WHERE user_id = ?').run(ana.id);
    assert.equal((await call(app, 'GET', '/api/billing', { user: ana })).json.error.code, 'no_household');
  });
});

describe('checkout (Rules 82, 86)', () => {
  test('needs an Idempotency-Key of 8 to 64 letters, digits or dashes (400 idempotency_key_required)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    for (const headers of [{}, key('short'), key('bad key!!'), key('x'.repeat(65))]) {
      const r = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers });
      assert.equal(r.status, 400);
      assert.equal(r.json.error.code, 'idempotency_key_required');
    }
  });

  test('refuses a plan other than household with 400 bad_request', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const r = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'gold' }, headers: key() });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'bad_request');
  });

  test('needs CSRF (403 csrf_failed)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const r = await call(app, 'POST', '/api/billing/checkout', { user: ana, csrf: false, body: { plan: 'household' }, headers: key() });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'csrf_failed');
  });

  test('creates a session, a repeated key returns the same body, and the session reads as a $3.00 test line item', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key() });
    assert.equal(a.status, 201);
    assert.match(a.json.sessionId, /^cs_test_/);
    assert.equal(a.json.url, `/checkout?session=${a.json.sessionId}`);
    const b = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key() });
    assert.equal(b.status, 201);
    assert.deepEqual(b.json, a.json);
    const g = await call(app, 'GET', `/api/billing/checkout/${a.json.sessionId}`, { user: ana });
    assert.equal(g.status, 200);
    assert.deepEqual(g.json, { lineItem: 'Household plan', amountCents: 300, currency: 'USD', status: 'open', testMode: true });
  });

  test('another household\'s or an unknown session is 404 not_found for read and confirm (Rule 41)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const cy = await signUp(app, { displayName: 'Cy' });
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key() });
    for (const id of [a.json.sessionId, 'cs_test_unknown']) {
      assert.equal((await call(app, 'GET', `/api/billing/checkout/${id}`, { user: cy })).status, 404);
      assert.equal((await call(app, 'POST', `/api/billing/checkout/${id}/confirm`, { user: cy })).status, 404);
    }
    assert.equal((await call(app, 'GET', '/api/billing', { user: ana })).json.plan, 'free');
  });

  test('confirm upgrades to Household for one month; repeating confirm returns the same state and emits nothing', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key() });
    const r = await call(app, 'POST', `/api/billing/checkout/${a.json.sessionId}/confirm`, { user: ana });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { plan: 'household', status: 'active', renewsOn: '2026-07-15T16:00:00.000Z', endsOn: null, testMode: true, canManage: true });
    const again = await call(app, 'POST', `/api/billing/checkout/${a.json.sessionId}/confirm`, { user: ana });
    assert.deepEqual(again.json, r.json);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM billing_events').get().n, 1);
    assert.equal((await call(app, 'GET', `/api/billing/checkout/${a.json.sessionId}`, { user: ana })).json.status, 'completed');
  });

  test('after upgrading, a new key gets 409 already_subscribed while the first key still returns its body', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key('first-key') });
    await call(app, 'POST', `/api/billing/checkout/${a.json.sessionId}/confirm`, { user: ana });
    const b = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key('second-key') });
    assert.equal(b.status, 409);
    assert.equal(b.json.error.code, 'already_subscribed');
    const c = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key('first-key') });
    assert.deepEqual(c.json, a.json);
  });

  test('a second open session cannot be confirmed once the household is subscribed (410 checkout_failed)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key('key-aaaa') });
    const b = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key('key-bbbb') });
    await call(app, 'POST', `/api/billing/checkout/${a.json.sessionId}/confirm`, { user: ana });
    const r = await call(app, 'POST', `/api/billing/checkout/${b.json.sessionId}/confirm`, { user: ana });
    assert.equal(r.status, 410);
    assert.equal(r.json.error.code, 'checkout_failed');
    assert.equal(r.json.error.message, 'Test checkout could not finish. Nothing was charged. Try again.');
  });

  test('a session older than 24 hours fails with 410 checkout_failed and reads as expired (Rule 82)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key() });
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 24 * 3600 * 1000 } });
    const r = await call(app, 'POST', `/api/billing/checkout/${a.json.sessionId}/confirm`, { user: { ...ana, ...(await refreshed(app, ana)) } });
    assert.equal(r.status, 410);
    assert.equal(r.json.error.code, 'checkout_failed');
  });

  test('upgrading lifts the item limit, changes /api/me and /api/items, and bumps the list version (Rules 43, 66)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await seed(app, ana.email, 30);
    const before = await call(app, 'GET', '/api/items', { user: ana });
    assert.equal((await call(app, 'POST', '/api/items', { user: ana, body: { name: 'Extra', expiry: '2026-06-18' } })).json.error.code, 'limit_items');
    await upgrade(app, ana);
    const items = await call(app, 'GET', '/api/items', { user: ana, headers: { 'If-None-Match': before.headers.get('etag') } });
    assert.equal(items.status, 200);
    assert.equal(items.json.household.plan, 'household');
    assert.equal(items.json.household.itemLimit, 1000);
    assert.equal(items.json.version, before.json.version + 1);
    assert.equal((await call(app, 'GET', '/api/me', { user: ana })).json.household.plan, 'household');
    assert.equal((await call(app, 'POST', '/api/items', { user: ana, body: { name: 'Extra', expiry: '2026-06-18' } })).status, 201);
  });
});

async function refreshed(app, user) {
  const me = await call(app, 'GET', '/api/me', { user });
  return { csrf: me.json.csrfToken };
}

describe('owner-only billing writes', () => {
  test('a member reads billing with canManage false and gets 403 owner_only "Only the owner can change the plan." on every write', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const sam = await addMember(app, ana);
    const a = await call(app, 'POST', '/api/billing/checkout', { user: ana, body: { plan: 'household' }, headers: key() });
    const g = await call(app, 'GET', '/api/billing', { user: sam });
    assert.equal(g.json.canManage, false);
    const writes = [
      ['POST', '/api/billing/checkout', { plan: 'household' }, key('key-sam1')],
      ['GET', `/api/billing/checkout/${a.json.sessionId}`],
      ['POST', `/api/billing/checkout/${a.json.sessionId}/confirm`],
      ['POST', '/api/billing/cancel'],
      ['POST', '/api/billing/resume'],
    ];
    for (const [method, p, body, headers] of writes) {
      const r = await call(app, method, p, { user: sam, body, headers });
      assert.equal(r.status, 403, `${method} ${p}`);
      assert.equal(r.json.error.code, 'owner_only');
      assert.equal(r.json.error.message, 'Only the owner can change the plan.');
    }
  });
});

describe('cancel and resume (Rules 66, 85)', () => {
  test('cancel and resume without a subscription are 409 no_subscription', async () => {
    const app = await boot();
    const ana = await signUp(app);
    for (const p of ['/api/billing/cancel', '/api/billing/resume']) {
      const r = await call(app, 'POST', p, { user: ana });
      assert.equal(r.status, 409);
      assert.equal(r.json.error.code, 'no_subscription');
    }
  });

  test('cancel keeps Household until the period end; both cancel and resume are idempotent', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const c = await call(app, 'POST', '/api/billing/cancel', { user: ana });
    assert.equal(c.status, 200);
    assert.deepEqual(c.json, { plan: 'household', status: 'cancelling', renewsOn: null, endsOn: '2026-07-15T16:00:00.000Z', testMode: true, canManage: true });
    assert.deepEqual((await call(app, 'POST', '/api/billing/cancel', { user: ana })).json, c.json);
    const r = await call(app, 'POST', '/api/billing/resume', { user: ana });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'active');
    assert.equal(r.json.renewsOn, '2026-07-15T16:00:00.000Z');
    assert.deepEqual((await call(app, 'POST', '/api/billing/resume', { user: ana })).json, r.json);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM billing_events').get().n, 3, 'idempotent repeats emit nothing');
  });

  test('a cancelled plan is Free from the period end even before the tick, and cannot be resumed then (Rule 66)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    await call(app, 'POST', '/api/billing/cancel', { user: ana });
    await call(app, 'POST', '/__test/clock', { body: { iso: '2026-07-01T16:00:00.000Z' } });
    await call(app, 'GET', '/api/me', { user: ana }); // slides the session (Rule 52) before the period end
    await call(app, 'POST', '/__test/clock', { body: { iso: '2026-07-15T16:00:00.000Z' } });
    const user = { ...ana, ...(await refreshed(app, ana)) };
    assert.equal((await call(app, 'GET', '/api/billing', { user })).json.status, 'free');
    assert.equal((await call(app, 'POST', '/api/billing/resume', { user })).json.error.code, 'no_subscription');
    assert.equal((await call(app, 'POST', '/api/billing/cancel', { user })).json.error.code, 'no_subscription');
    const c = await call(app, 'POST', '/api/billing/checkout', { user, body: { plan: 'household' }, headers: key('again-key') });
    assert.equal(c.status, 201, 'checkout is open again once the plan is effectively Free');
  });
});

describe('POST /api/billing/webhook (Rules 83, 84, 100)', () => {
  const event = (app, type, data, id = `evt_${(seq += 1)}`) => JSON.stringify({ id, type, created: Math.floor(app.clock.nowMs() / 1000), data });
  const post = (app, raw, header, extra = {}) => call(app, 'POST', '/api/billing/webhook', { raw, origin: false, headers: { 'PT-Signature': header, ...extra } });

  test('accepts a signed event without Origin, session or CSRF, and a duplicate also gets 200', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const subId = app.db.prepare('SELECT provider_subscription_id AS s FROM subscriptions').get().s;
    const raw = event(app, 'customer.subscription.updated', { householdId: ana.householdId, subscriptionId: subId, cancelAtPeriodEnd: true }, 'evt_hook_1');
    const r = await post(app, raw, signatureHeader(SECRET, app.clock.nowMs(), raw));
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { received: true });
    assert.equal((await call(app, 'GET', '/api/billing', { user: ana })).json.status, 'cancelling');
    const again = await post(app, raw, signatureHeader(SECRET, app.clock.nowMs(), raw));
    assert.equal(again.status, 200);
    assert.deepEqual(again.json, { received: true });
  });

  test('a wrong secret, a stale t or no header is 400 bad_signature', async () => {
    const app = await boot();
    const raw = event(app, 'invoice.paid', { householdId: 1 });
    for (const header of [signatureHeader('x'.repeat(40), app.clock.nowMs(), raw), signatureHeader(SECRET, app.clock.nowMs() - 301_000, raw), undefined]) {
      const r = await post(app, raw, header);
      assert.equal(r.status, 400);
      assert.equal(r.json.error.code, 'bad_signature');
    }
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM billing_events').get().n, 0);
  });

  test('an unknown event type is stored and acknowledged with 200', async () => {
    const app = await boot();
    const raw = event(app, 'charge.refunded', { householdId: 77 });
    const r = await post(app, raw, signatureHeader(SECRET, app.clock.nowMs(), raw));
    assert.equal(r.status, 200);
    assert.equal(app.db.prepare('SELECT type FROM billing_events').get().type, 'charge.refunded');
  });

  test('a body over 64 KiB is refused with 413 before verification', async () => {
    const app = await boot();
    const raw = JSON.stringify({ id: 'evt_big', type: 'x', pad: 'a'.repeat(70 * 1024) });
    const r = await post(app, raw, signatureHeader(SECRET, app.clock.nowMs(), raw));
    assert.equal(r.status, 413);
  });

  test('a body up to 64 KiB is accepted even though the default limit is 16 KiB', async () => {
    const app = await boot();
    const raw = JSON.stringify({ id: 'evt_mid', type: 'x', created: 1, data: {}, pad: 'a'.repeat(30 * 1024) });
    const r = await post(app, raw, signatureHeader(SECRET, app.clock.nowMs(), raw));
    assert.equal(r.status, 200);
  });

  test('startServer uses PT_BILLING_WEBHOOK_SECRET when no option is given (Rule 100 LEAD amendment)', async () => {
    const previous = process.env.PT_BILLING_WEBHOOK_SECRET;
    process.env.PT_BILLING_WEBHOOK_SECRET = 'e'.repeat(40);
    let app;
    try {
      app = await boot({ webhookSecret: undefined });
    } finally {
      if (previous === undefined) delete process.env.PT_BILLING_WEBHOOK_SECRET;
      else process.env.PT_BILLING_WEBHOOK_SECRET = previous;
    }
    const raw = event(app, 'x.y', {});
    assert.equal((await post(app, raw, signatureHeader('e'.repeat(40), app.clock.nowMs(), raw))).status, 200);
    assert.equal((await post(app, raw, signatureHeader(SECRET, app.clock.nowMs(), raw))).status, 400);
  });
});

describe('POST /dev/api/clock/advance-to-plan-end (Rules 35, 63, 85, 96)', () => {
  test('needs a session (401) and CSRF (403), and answers 409 no_subscription with no plan', async () => {
    const app = await boot();
    const ana = await signUp(app);
    assert.equal((await call(app, 'POST', '/dev/api/clock/advance-to-plan-end')).status, 401);
    assert.equal((await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana, csrf: false })).status, 403);
    const r = await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'no_subscription');
    assert.equal(r.json.error.message, 'No plan end to advance to.');
  });

  test('a cancelled plan ends: the clock moves to the period end, the tick downgrades, items stay, invites go, the session is refreshed', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const sam = await addMember(app, ana);
    await upgrade(app, ana);
    await seed(app, ana.email, 31);
    app.db.prepare("INSERT INTO invites (household_id, kind, code, created_at, expires_at) VALUES (?, 'link', 'ABCD-1234', ?, ?)").run(ana.householdId, NOW, '2026-06-22T16:00:00.000Z');
    await call(app, 'POST', '/api/billing/cancel', { user: ana });
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 2 * 24 * 3600 * 1000 } });
    await call(app, 'GET', '/api/me', { user: sam }); // Sam's session slides so it outlives the jump (Rule 52)
    const r = await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { now: '2026-07-15T16:00:00.000Z' });
    assert.equal(app.clock.nowIso(), '2026-07-15T16:00:00.000Z');
    assert.match(r.headers.getSetCookie().join(';'), /pt_session=.*Max-Age=2592000/);
    const row = app.db.prepare('SELECT expires_at FROM sessions WHERE user_id = ?').get(ana.id);
    assert.equal(row.expires_at, '2026-08-14T16:00:00.000Z');
    assert.equal(app.db.prepare('SELECT status FROM subscriptions').get().status, 'ended');
    assert.notEqual(app.db.prepare('SELECT cancelled_at FROM invites').get().cancelled_at, null);
    const billing = await call(app, 'GET', '/api/billing', { user: ana });
    assert.equal(billing.json.plan, 'free');
    const items = await call(app, 'GET', '/api/items', { user: ana });
    assert.equal(items.json.items.length, 31, 'downgrade deletes no items (Rule 85)');
    assert.equal(items.json.household.readOnly, false);
    const add = await call(app, 'POST', '/api/items', { user: ana, body: { name: 'New', expiry: '2026-07-17' } });
    assert.equal(add.status, 403);
    assert.equal(add.json.error.code, 'limit_items');
    // Rule 68: extra members are read-only on Free.
    const samUser = { ...sam, ...(await refreshed(app, sam)) };
    const samItems = await call(app, 'GET', '/api/items', { user: samUser });
    assert.equal(samItems.json.household.readOnly, true);
    const samAdd = await call(app, 'POST', '/api/items', { user: samUser, body: { name: 'Sam', expiry: '2026-07-17' } });
    assert.equal(samAdd.json.error.code, 'read_only');
    const id = items.json.items[0].id;
    assert.equal((await call(app, 'DELETE', `/api/items/${id}`, { user: samUser })).json.error.code, 'read_only');
    assert.equal((await call(app, 'DELETE', `/api/items/${id}`, { user: ana })).status, 204, 'the owner may still remove (Rule 68)');
    assert.equal((await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana })).status, 409, 'an ended plan has no end to advance to');
  });

  test('a renewing plan is renewed by the tick for another month', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const r = await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana });
    assert.equal(r.status, 200);
    const b = await call(app, 'GET', '/api/billing', { user: ana });
    assert.equal(b.json.status, 'active');
    assert.equal(b.json.renewsOn, '2026-08-15T16:00:00.000Z');
  });

  test('any member of the household may use the dev control, and the clock never moves backwards (Rule 63 "the caller\'s household")', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const sam = await addMember(app, ana);
    await upgrade(app, ana);
    await call(app, 'POST', '/api/billing/cancel', { user: ana });
    await call(app, 'POST', '/__test/clock', { body: { iso: '2026-07-01T16:00:00.000Z' } });
    await call(app, 'GET', '/api/me', { user: sam });
    await call(app, 'POST', '/__test/clock', { body: { iso: '2026-07-15T17:00:00.000Z' } });
    const r = await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: { ...sam, ...(await refreshed(app, sam)) } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { now: '2026-07-15T17:00:00.000Z' });
    assert.equal(app.db.prepare('SELECT status FROM subscriptions').get().status, 'ended');
  });
});
