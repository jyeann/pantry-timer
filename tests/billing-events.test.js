// Billing events: signature (Rule 83) and handleBillingEvent (Rule 84 with the LEAD amendment, Rules 43, 45, 65).
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { openDatabase } from '../server/db.js';
import { createClock } from '../server/clock.js';
import { signatureHeader, verifySignature, createBillingEvents, SIGNATURE_TOLERANCE_S } from '../server/billing/events.js';
import { HttpError } from '../server/http/respond.js';

const NOW = '2026-06-15T16:00:00.000Z';
const NOW_S = Date.parse(NOW) / 1000;
const SECRET = 's'.repeat(40);

// ---------- Rule 83: signature ----------

describe('verifySignature (Rule 83)', () => {
  const body = '{"id":"evt_1"}';
  const sign = (t, b = body, secret = SECRET) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${b}`).digest('hex')}`;

  test('accepts HMAC-SHA256 over "t.rawBody" inside the 300 s window', () => {
    assert.equal(SIGNATURE_TOLERANCE_S, 300);
    assert.equal(verifySignature({ secret: SECRET, header: sign(NOW_S), rawBody: body, nowMs: NOW_S * 1000 }), true);
    assert.equal(verifySignature({ secret: SECRET, header: sign(NOW_S - 300), rawBody: Buffer.from(body), nowMs: NOW_S * 1000 }), true);
    assert.equal(verifySignature({ secret: SECRET, header: sign(NOW_S + 300), rawBody: body, nowMs: NOW_S * 1000 }), true);
  });

  test('rejects a stale or future t beyond 300 s', () => {
    assert.equal(verifySignature({ secret: SECRET, header: sign(NOW_S - 301), rawBody: body, nowMs: NOW_S * 1000 }), false);
    assert.equal(verifySignature({ secret: SECRET, header: sign(NOW_S + 301), rawBody: body, nowMs: NOW_S * 1000 }), false);
  });

  test('rejects a wrong secret, a changed body and malformed headers', () => {
    const ok = { secret: SECRET, rawBody: body, nowMs: NOW_S * 1000 };
    assert.equal(verifySignature({ ...ok, header: sign(NOW_S, body, 'other-secret') }), false);
    assert.equal(verifySignature({ ...ok, header: sign(NOW_S, `${body} `) }), false);
    for (const header of [undefined, '', 'nonsense', `t=${NOW_S}`, `v1=${'a'.repeat(64)}`, `t=${NOW_S},v1=zz`, `t=${NOW_S},v1=${'a'.repeat(63)}`,
      `t=${NOW_S},v1=${'ab'.repeat(16)}`, `t=abc,v1=${'a'.repeat(64)}`, ['x', 'y']]) {
      assert.equal(verifySignature({ ...ok, header }), false, String(header));
    }
  });

  test('signatureHeader produces a header verifySignature accepts', () => {
    const header = signatureHeader(SECRET, NOW_S * 1000, body);
    assert.match(header, /^t=\d+,v1=[0-9a-f]{64}$/);
    assert.equal(verifySignature({ secret: SECRET, header, rawBody: body, nowMs: NOW_S * 1000 }), true);
  });
});

// ---------- Rule 84: handleBillingEvent ----------

function setup() {
  const clock = createClock({ fixed: NOW, allowOffset: true });
  const db = openDatabase(':memory:', { nowIso: clock.nowIso });
  const logs = [];
  const log = { warn: (m) => logs.push(m), error: () => {} };
  const events = createBillingEvents({ db, clock, secret: SECRET, log });
  const uid = Number(db.prepare('INSERT INTO users (email, password_hash, created_at, password_changed_at) VALUES (?, ?, ?, ?)').run('ana@test.local', 'h', NOW, NOW).lastInsertRowid);
  const hid = Number(db.prepare('INSERT INTO households (name, created_at) VALUES (?, ?)').run("Ana's household", NOW).lastInsertRowid);
  db.prepare("INSERT INTO memberships (user_id, household_id, role, joined_at) VALUES (?, ?, 'owner', ?)").run(uid, hid, NOW);
  db.prepare("INSERT INTO checkout_sessions (id, household_id, created_by_user_id, plan, amount_cents, currency, status, idempotency_key, created_at, expires_at) VALUES ('cs_test_a', ?, ?, 'household', 300, 'USD', 'open', 'key-0001', ?, ?)")
    .run(hid, uid, NOW, '2026-06-16T16:00:00.000Z');
  let n = 0;
  const send = (type, data, id = `evt_${(n += 1)}`) => {
    const raw = JSON.stringify({ id, type, created: Math.floor(clock.nowMs() / 1000), data });
    return events.handleBillingEvent(raw, signatureHeader(SECRET, clock.nowMs(), raw));
  };
  const sub = () => db.prepare('SELECT * FROM subscriptions WHERE household_id = ?').get(hid);
  const version = () => db.prepare('SELECT version FROM households WHERE id = ?').get(hid).version;
  const audits = () => db.prepare('SELECT action, household_id, detail FROM audit_log ORDER BY id').all();
  const stored = () => db.prepare('SELECT event_id, type, household_id, payload FROM billing_events ORDER BY received_at, event_id').all();
  return { db, clock, events, uid, hid, send, sub, version, audits, stored, logs };
}

describe('handleBillingEvent (Rule 84)', () => {
  let s;
  beforeEach(() => { s = setup(); });

  test('rejects a bad signature with 400 bad_signature, logs only "bad signature" and stores nothing', () => {
    const raw = JSON.stringify({ id: 'evt_x', type: 'invoice.paid', created: NOW_S, data: { householdId: s.hid } });
    assert.throws(() => s.events.handleBillingEvent(raw, signatureHeader('wrong'.repeat(8), s.clock.nowMs(), raw)),
      (e) => e instanceof HttpError && e.status === 400 && e.code === 'bad_signature');
    assert.throws(() => s.events.handleBillingEvent(raw, undefined), (e) => e.code === 'bad_signature');
    assert.deepEqual(s.logs, ['bad signature', 'bad signature']);
    assert.equal(s.stored().length, 0);
  });

  test('verifies the raw body before parsing: an unsigned non-JSON body is bad_signature, a signed one is bad_json', () => {
    assert.throws(() => s.events.handleBillingEvent('{not json', 't=1,v1=00'), (e) => e.code === 'bad_signature');
    const raw = '{not json';
    assert.throws(() => s.events.handleBillingEvent(raw, signatureHeader(SECRET, s.clock.nowMs(), raw)), (e) => e.status === 400 && e.code === 'bad_json');
    const noId = JSON.stringify({ type: 'invoice.paid', data: {} });
    assert.throws(() => s.events.handleBillingEvent(noId, signatureHeader(SECRET, s.clock.nowMs(), noId)), (e) => e.code === 'bad_json');
  });

  test('checkout.session.completed creates an active subscription for one month, completes the session, bumps the version and audits plan.upgraded', () => {
    const v0 = s.version();
    const r = s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    assert.deepEqual(r, { duplicate: false, applied: true });
    const sub = s.sub();
    assert.equal(sub.status, 'active');
    assert.equal(sub.plan, 'household');
    assert.equal(sub.cancel_at_period_end, 0);
    assert.equal(sub.current_period_start, NOW);
    assert.equal(sub.current_period_end, '2026-07-15T16:00:00.000Z');
    assert.equal(sub.provider, 'stub');
    assert.match(sub.provider_subscription_id, /^sub_[A-Za-z0-9_-]+$/);
    assert.equal(s.db.prepare("SELECT status FROM checkout_sessions WHERE id = 'cs_test_a'").get().status, 'completed');
    assert.equal(s.version(), v0 + 1);
    assert.deepEqual(s.audits().map((a) => a.action), ['plan.upgraded']);
    const [ev] = s.stored();
    assert.equal(ev.type, 'checkout.session.completed');
    assert.equal(ev.household_id, s.hid);
    assert.doesNotMatch(ev.payload, /@/);
  });

  test('a duplicate event id is a no-op that still succeeds (Rule 82, 84)', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' }, 'evt_same');
    const v = s.version();
    const end = s.sub().current_period_end;
    s.clock.advanceBy(1000);
    const r = s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' }, 'evt_same');
    assert.deepEqual(r, { duplicate: true, applied: false });
    assert.equal(s.version(), v);
    assert.equal(s.sub().current_period_end, end);
    assert.equal(s.stored().length, 1);
    assert.equal(s.audits().length, 1);
  });

  test('invoice.paid advances the period by one month and audits plan.renewed', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    const subId = s.sub().provider_subscription_id;
    s.send('invoice.paid', { householdId: s.hid, subscriptionId: subId });
    assert.equal(s.sub().current_period_start, '2026-07-15T16:00:00.000Z');
    assert.equal(s.sub().current_period_end, '2026-08-15T16:00:00.000Z');
    assert.equal(s.audits().at(-1).action, 'plan.renewed');
  });

  test('customer.subscription.updated sets cancel_at_period_end and audits plan.cancelled or plan.resumed', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    const subId = s.sub().provider_subscription_id;
    const v = s.version();
    s.send('customer.subscription.updated', { householdId: s.hid, subscriptionId: subId, cancelAtPeriodEnd: true });
    assert.equal(s.sub().cancel_at_period_end, 1);
    assert.equal(s.version(), v + 1);
    s.send('customer.subscription.updated', { householdId: s.hid, subscriptionId: subId, cancelAtPeriodEnd: false });
    assert.equal(s.sub().cancel_at_period_end, 0);
    assert.deepEqual(s.audits().map((a) => a.action), ['plan.upgraded', 'plan.cancelled', 'plan.resumed']);
  });

  test('customer.subscription.deleted ends the subscription and cancels live invites but not used ones (Rule 65)', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    const subId = s.sub().provider_subscription_id;
    const ins = s.db.prepare('INSERT INTO invites (household_id, kind, code, token_hash, email, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    ins.run(s.hid, 'link', 'ABCD-1234', null, null, NOW, '2026-06-22T16:00:00.000Z', null);
    ins.run(s.hid, 'email', null, Buffer.alloc(32, 1), 'sam@test.local', NOW, '2026-06-22T16:00:00.000Z', null);
    ins.run(s.hid, 'email', null, Buffer.alloc(32, 2), 'cy@test.local', NOW, '2026-06-22T16:00:00.000Z', NOW);
    s.send('customer.subscription.deleted', { householdId: s.hid, subscriptionId: subId });
    assert.equal(s.sub().status, 'ended');
    const invites = s.db.prepare('SELECT email, cancelled_at FROM invites ORDER BY id').all();
    assert.equal(invites[0].cancelled_at, NOW);
    assert.equal(invites[1].cancelled_at, NOW);
    assert.equal(invites[2].cancelled_at, null);
    assert.equal(s.audits().at(-1).action, 'plan.ended');
  });

  test('customer.subscription.deleted works when the household has no invites at all', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    s.send('customer.subscription.deleted', { householdId: s.hid, subscriptionId: s.sub().provider_subscription_id });
    assert.equal(s.sub().status, 'ended');
  });

  test('checkout.session.completed reactivates an ended subscription with the same id', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    const subId = s.sub().provider_subscription_id;
    s.send('customer.subscription.updated', { householdId: s.hid, subscriptionId: subId, cancelAtPeriodEnd: true });
    s.send('customer.subscription.deleted', { householdId: s.hid, subscriptionId: subId });
    s.db.prepare("INSERT INTO checkout_sessions (id, household_id, plan, amount_cents, currency, status, idempotency_key, created_at, expires_at) VALUES ('cs_test_b', ?, 'household', 300, 'USD', 'open', 'key-0002', ?, ?)")
      .run(s.hid, NOW, '2027-01-01T00:00:00.000Z');
    s.clock.advanceTo('2026-09-01T00:00:00.000Z');
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_b' });
    const sub = s.sub();
    assert.equal(sub.provider_subscription_id, subId);
    assert.equal(sub.status, 'active');
    assert.equal(sub.cancel_at_period_end, 0);
    assert.equal(sub.current_period_end, '2026-10-01T00:00:00.000Z');
  });

  test('an unknown type is stored and ignored (LEAD amendment)', () => {
    const v = s.version();
    const r = s.send('customer.created', { householdId: s.hid });
    assert.deepEqual(r, { duplicate: false, applied: false });
    assert.equal(s.stored()[0].type, 'customer.created');
    assert.equal(s.version(), v);
    assert.equal(s.audits().length, 0);
  });

  test('an unknown household, subscription or checkout session is stored and changes nothing (LEAD amendment)', () => {
    const v = s.version();
    assert.equal(s.send('checkout.session.completed', { householdId: 9999, sessionId: 'cs_test_a' }).applied, false);
    assert.equal(s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_nope' }).applied, false);
    assert.equal(s.send('invoice.paid', { householdId: s.hid, subscriptionId: 'sub_nope' }).applied, false);
    assert.equal(s.send('customer.subscription.deleted', { householdId: 'x', subscriptionId: 'sub_nope' }).applied, false);
    assert.equal(s.send('customer.subscription.updated', { householdId: s.hid }).applied, false);
    assert.equal(s.send('invoice.paid', null).applied, false);
    assert.equal(s.sub(), undefined);
    assert.equal(s.version(), v);
    const rows = s.stored();
    assert.equal(rows.length, 6);
    assert.equal(rows[0].household_id, null, 'an unknown household id is not stored as a foreign key');
  });

  test('an event for another household\'s subscription is ignored', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    const subId = s.sub().provider_subscription_id;
    const other = Number(s.db.prepare('INSERT INTO households (name, created_at) VALUES (?, ?)').run('Other', NOW).lastInsertRowid);
    assert.equal(s.send('customer.subscription.deleted', { householdId: other, subscriptionId: subId }).applied, false);
    assert.equal(s.sub().status, 'active');
  });

  test('invoice.paid and updated for an ended subscription change nothing', () => {
    s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' });
    const subId = s.sub().provider_subscription_id;
    s.send('customer.subscription.deleted', { householdId: s.hid, subscriptionId: subId });
    const before = s.sub();
    assert.equal(s.send('invoice.paid', { householdId: s.hid, subscriptionId: subId }).applied, false);
    assert.equal(s.send('customer.subscription.updated', { householdId: s.hid, subscriptionId: subId, cancelAtPeriodEnd: true }).applied, false);
    assert.equal(s.send('customer.subscription.deleted', { householdId: s.hid, subscriptionId: subId }).applied, false);
    assert.deepEqual(s.sub(), before);
  });

  test('the event row and its effect commit together: a failing effect leaves no billing_events row', () => {
    s.db.exec("CREATE TRIGGER fail_sub BEFORE INSERT ON subscriptions BEGIN SELECT RAISE(ABORT, 'boom'); END");
    assert.throws(() => s.send('checkout.session.completed', { householdId: s.hid, sessionId: 'cs_test_a' }, 'evt_fail'));
    assert.equal(s.stored().length, 0);
    assert.equal(s.db.prepare("SELECT status FROM checkout_sessions WHERE id = 'cs_test_a'").get().status, 'open');
  });
});
