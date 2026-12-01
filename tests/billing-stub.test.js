// Provider interface and stub provider: checkout sessions, test confirm, cancel/resume/immediate, tick
// (design.md Rules 81, 82, 84, 85; Billing stub summary).
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.js';
import { createClock } from '../server/clock.js';
import { createBillingEvents, verifySignature } from '../server/billing/events.js';
import { createStubProvider } from '../server/billing/stub-provider.js';
import { assertProvider, PROVIDER_METHODS, createProvider } from '../server/billing/provider.js';
import { HttpError } from '../server/http/respond.js';

const NOW = '2026-06-15T16:00:00.000Z';
const SECRET = 'k'.repeat(40);
const DAY = 24 * 60 * 60 * 1000;

function setup() {
  const clock = createClock({ fixed: NOW, allowOffset: true });
  const db = openDatabase(':memory:', { nowIso: clock.nowIso });
  const events = createBillingEvents({ db, clock, secret: SECRET, log: { warn() {}, error() {} } });
  const delivered = [];
  const deliver = (raw, header) => {
    delivered.push({ raw, header, event: JSON.parse(raw) });
    return events.handleBillingEvent(raw, header);
  };
  const stub = createStubProvider({ db, clock, secret: SECRET, deliver });
  const uid = Number(db.prepare('INSERT INTO users (email, password_hash, created_at, password_changed_at) VALUES (?, ?, ?, ?)').run('ana@test.local', 'h', NOW, NOW).lastInsertRowid);
  const hid = Number(db.prepare('INSERT INTO households (name, created_at) VALUES (?, ?)').run('Home', NOW).lastInsertRowid);
  const sub = () => db.prepare('SELECT * FROM subscriptions WHERE household_id = ?').get(hid);
  const upgrade = () => {
    const { sessionId } = stub.createCheckoutSession({ householdId: hid, plan: 'household', idempotencyKey: 'key-0001', userId: uid });
    stub.confirmTestCheckout(sessionId);
    return sub().provider_subscription_id;
  };
  return { clock, db, stub, delivered, uid, hid, sub, upgrade };
}

describe('provider interface (Rule 81)', () => {
  test('lists the interface methods and accepts the stub', () => {
    assert.deepEqual(PROVIDER_METHODS, ['createCheckoutSession', 'cancelAtPeriodEnd', 'resume', 'cancelImmediately', 'tick']);
    const s = setup();
    assert.equal(assertProvider(s.stub), s.stub);
    assert.equal(typeof s.stub.confirmTestCheckout, 'function');
  });

  test('rejects an object that misses an interface method', () => {
    assert.throws(() => assertProvider({ createCheckoutSession() {} }), /cancelAtPeriodEnd/);
    assert.throws(() => assertProvider(null), TypeError);
  });

  test('createProvider picks the stub for "stub" and refuses anything else (PT_BILLING_PROVIDER)', () => {
    const s = setup();
    const p = createProvider('stub', { db: s.db, clock: s.clock, secret: SECRET, deliver: () => ({}) });
    assert.equal(typeof p.confirmTestCheckout, 'function');
    assert.throws(() => createProvider('stripe', {}), /stub/);
  });
});

describe('stub provider', () => {
  let s;
  beforeEach(() => { s = setup(); });

  test('createCheckoutSession stores an open $3.00 USD session for 24 h and returns its checkout url', () => {
    const r = s.stub.createCheckoutSession({ householdId: s.hid, plan: 'household', idempotencyKey: 'key-0001', userId: s.uid });
    assert.match(r.sessionId, /^cs_test_[A-Za-z0-9_-]{24}$/);
    assert.equal(r.url, `/checkout?session=${r.sessionId}`);
    const row = s.db.prepare('SELECT * FROM checkout_sessions WHERE id = ?').get(r.sessionId);
    assert.equal(row.amount_cents, 300);
    assert.equal(row.currency, 'USD');
    assert.equal(row.status, 'open');
    assert.equal(row.created_by_user_id, s.uid);
    assert.equal(row.expires_at, '2026-06-16T16:00:00.000Z');
  });

  test('a repeated idempotency key returns the stored session; a new key makes a new one (Rule 82)', () => {
    const a = s.stub.createCheckoutSession({ householdId: s.hid, plan: 'household', idempotencyKey: 'key-0001', userId: s.uid });
    const b = s.stub.createCheckoutSession({ householdId: s.hid, plan: 'household', idempotencyKey: 'key-0001', userId: s.uid });
    const c = s.stub.createCheckoutSession({ householdId: s.hid, plan: 'household', idempotencyKey: 'key-0002', userId: s.uid });
    assert.deepEqual(a, b);
    assert.notEqual(a.sessionId, c.sessionId);
  });

  test('confirmTestCheckout emits one signed checkout.session.completed; confirming again emits nothing (Rule 82)', () => {
    const { sessionId } = s.stub.createCheckoutSession({ householdId: s.hid, plan: 'household', idempotencyKey: 'key-0001', userId: s.uid });
    assert.equal(s.stub.confirmTestCheckout(sessionId).emitted, true);
    assert.equal(s.delivered.length, 1);
    const { raw, header, event } = s.delivered[0];
    assert.equal(verifySignature({ secret: SECRET, header, rawBody: raw, nowMs: s.clock.nowMs() }), true);
    assert.match(event.id, /^evt_/);
    assert.equal(event.type, 'checkout.session.completed');
    assert.equal(event.created, Date.parse(NOW) / 1000);
    assert.deepEqual(event.data, { householdId: s.hid, sessionId });
    assert.equal(s.sub().status, 'active');
    assert.equal(s.stub.confirmTestCheckout(sessionId).emitted, false);
    assert.equal(s.delivered.length, 1);
  });

  test('confirming an unknown session is 404 not_found; an expired one is 410 checkout_failed and marked expired (Rule 82)', () => {
    assert.throws(() => s.stub.confirmTestCheckout('cs_test_nope'), (e) => e instanceof HttpError && e.status === 404 && e.code === 'not_found');
    const { sessionId } = s.stub.createCheckoutSession({ householdId: s.hid, plan: 'household', idempotencyKey: 'key-0001', userId: s.uid });
    s.clock.advanceBy(DAY);
    assert.throws(() => s.stub.confirmTestCheckout(sessionId), (e) => e.status === 410 && e.code === 'checkout_failed');
    assert.equal(s.db.prepare('SELECT status FROM checkout_sessions WHERE id = ?').get(sessionId).status, 'expired');
    assert.throws(() => s.stub.confirmTestCheckout(sessionId), (e) => e.code === 'checkout_failed');
    assert.equal(s.delivered.length, 0);
  });

  test('cancelAtPeriodEnd and resume emit customer.subscription.updated; cancelImmediately emits customer.subscription.deleted', () => {
    const subId = s.upgrade();
    s.stub.cancelAtPeriodEnd(subId);
    assert.equal(s.sub().cancel_at_period_end, 1);
    s.stub.resume(subId);
    assert.equal(s.sub().cancel_at_period_end, 0);
    s.stub.cancelImmediately(subId);
    assert.equal(s.sub().status, 'ended');
    assert.deepEqual(s.delivered.map((d) => d.event.type),
      ['checkout.session.completed', 'customer.subscription.updated', 'customer.subscription.updated', 'customer.subscription.deleted']);
    assert.deepEqual(s.delivered[1].event.data, { householdId: s.hid, subscriptionId: subId, cancelAtPeriodEnd: true });
  });

  test('subscription calls for an unknown subscription emit nothing', () => {
    s.stub.cancelAtPeriodEnd('sub_nope');
    s.stub.resume('sub_nope');
    s.stub.cancelImmediately('sub_nope');
    assert.equal(s.delivered.length, 0);
  });

  test('tick before the period end emits nothing', () => {
    s.upgrade();
    s.clock.advanceTo('2026-07-15T15:59:59.999Z');
    assert.equal(s.stub.tick(s.clock.now()), 0);
    assert.equal(s.delivered.length, 1);
  });

  test('tick at the period end renews with invoice.paid when not cancelling (Rule 85)', () => {
    const subId = s.upgrade();
    s.clock.advanceTo('2026-07-15T16:00:00.000Z');
    assert.equal(s.stub.tick(s.clock.now()), 1);
    const last = s.delivered.at(-1).event;
    assert.equal(last.type, 'invoice.paid');
    assert.deepEqual(last.data, { householdId: s.hid, subscriptionId: subId });
    assert.equal(s.sub().current_period_end, '2026-08-15T16:00:00.000Z');
    assert.equal(s.sub().status, 'active');
  });

  test('tick at the period end of a cancelling plan ends it with customer.subscription.deleted (Rule 85)', () => {
    const subId = s.upgrade();
    s.stub.cancelAtPeriodEnd(subId);
    s.clock.advanceTo('2026-07-15T16:00:00.000Z');
    assert.equal(s.stub.tick(s.clock.now()), 1);
    assert.equal(s.delivered.at(-1).event.type, 'customer.subscription.deleted');
    assert.equal(s.sub().status, 'ended');
    assert.equal(s.stub.tick(s.clock.now()), 0, 'an ended subscription is not ticked again');
  });

  test('tick after a long jump renews period by period until the period end is in the future', () => {
    s.upgrade();
    s.clock.advanceTo('2026-10-01T00:00:00.000Z');
    assert.equal(s.stub.tick(s.clock.now()), 3);
    assert.equal(s.sub().current_period_end, '2026-10-15T16:00:00.000Z');
  });
});
