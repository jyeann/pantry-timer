// design.md Rule 112, Conflict C12, ADR-0012: the upstream token bucket, in-flight cap and cool-downs, all on an injected
// monotonic clock (never the server clock).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUpstreamBudget } from '../server/lookup/budget.js';
import { LOOKUP } from '../server/services/lookup.js';

function fakeMono(start = 1000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

/** Take n tokens and finish each at once (so the in-flight cap does not interfere). */
function takeAndFinish(b, n) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const r = b.take();
    out.push(r);
    if (r === 'ok') b.done();
  }
  return out;
}

test('defaults are the LOOKUP.UPSTREAM numbers: burst 5, then the 6th is refused with budget', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  assert.deepEqual(takeAndFinish(b, 6), ['ok', 'ok', 'ok', 'ok', 'ok', 'budget']);
  assert.equal(LOOKUP.UPSTREAM.burst, 5);
  assert.equal(LOOKUP.UPSTREAM.perSecond, 1);
});

test('the bucket refills 1 token per second and never above the burst', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  takeAndFinish(b, 5);
  assert.equal(b.take(), 'budget');
  m.advance(999);
  assert.equal(b.take(), 'budget', 'not yet a whole token');
  m.advance(1);
  assert.equal(b.take(), 'ok');
  b.done();
  assert.equal(b.take(), 'budget');
  m.advance(3000);
  assert.deepEqual(takeAndFinish(b, 4), ['ok', 'ok', 'ok', 'budget']);
  m.advance(3_600_000);
  assert.deepEqual(takeAndFinish(b, 6), ['ok', 'ok', 'ok', 'ok', 'ok', 'budget'], 'capped at the burst after a long idle');
});

test('at most 4 in flight: the 5th concurrent take is refused with inflight and takes no token', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  for (let i = 0; i < 4; i += 1) assert.equal(b.take(), 'ok');
  assert.equal(b.take(), 'inflight');
  b.done();
  assert.equal(b.take(), 'ok', 'the 5th token is still there');
  b.done();
  b.done();
  b.done();
  b.done();
  b.done(); // extra done() never goes below zero
  assert.equal(b.take(), 'budget');
});

test('coolDown(seconds) refuses with cooldown for that long, on the monotonic clock', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  assert.equal(b.coolingFor(), 0);
  b.coolDown(120);
  assert.equal(b.coolingFor(), 120);
  assert.equal(b.take(), 'cooldown');
  m.advance(119_001);
  assert.equal(b.coolingFor(), 1);
  assert.equal(b.take(), 'cooldown');
  m.advance(999);
  assert.equal(b.coolingFor(), 0);
  assert.equal(b.take(), 'ok', 'a take refused for cool-down spent no token');
});

test('coolDown is capped at 300 s; a missing or bad value means 60 s; a shorter one never shortens a pause', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  b.coolDown(100_000);
  assert.equal(b.coolingFor(), 300);
  b.coolDown(10);
  assert.equal(b.coolingFor(), 300);
  const c = createUpstreamBudget({ monotonicMs: m.now });
  c.coolDown(undefined);
  assert.equal(c.coolingFor(), 60);
  const d = createUpstreamBudget({ monotonicMs: m.now });
  d.coolDown(-5);
  assert.equal(d.coolingFor(), 60);
  const e = createUpstreamBudget({ monotonicMs: m.now });
  e.coolDown(Number.NaN);
  assert.equal(e.coolingFor(), 60);
});

test('record: upstream 429 or 503 cools down for Retry-After (capped 300) or 60 s, and says a pause started', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  assert.equal(b.record({ outcome: 'failed', reason: 'status', status: 429, retryAfterSeconds: 120 }), 120);
  assert.equal(b.coolingFor(), 120);
  assert.equal(b.record({ outcome: 'failed', reason: 'status', status: 503 }), 0, 'already cooling: no new start');
  const c = createUpstreamBudget({ monotonicMs: m.now });
  assert.equal(c.record({ outcome: 'failed', reason: 'status', status: 503 }), 60);
  assert.equal(c.coolingFor(), 60);
  const d = createUpstreamBudget({ monotonicMs: m.now });
  assert.equal(d.record({ outcome: 'failed', reason: 'status', status: 429, retryAfterSeconds: 9999 }), 300);
  assert.equal(d.coolingFor(), 300);
});

test('record: three failures in a row pause 30 s; found or unknown resets the count; mismatch neither counts nor resets', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  const fail = (reason, status) => b.record(status ? { outcome: 'failed', reason, status } : { outcome: 'failed', reason });
  assert.equal(fail('timeout'), 0);
  assert.equal(fail('network'), 0);
  assert.equal(b.record({ outcome: 'found', name: 'x' }), 0);
  assert.equal(fail('status', 500), 0);
  assert.equal(fail('json'), 0);
  assert.equal(b.record({ outcome: 'unknown' }), 0);
  assert.equal(fail('size'), 0);
  assert.equal(fail('type'), 0);
  assert.equal(fail('mismatch'), 0, 'mismatch does not count');
  assert.equal(b.coolingFor(), 0);
  assert.equal(fail('redirect'), 30, 'third counted failure in a row');
  assert.equal(b.coolingFor(), 30);
  assert.equal(b.take(), 'cooldown');
  m.advance(30_000);
  assert.equal(b.take(), 'ok');
  b.done();
  assert.equal(fail('timeout'), 0, 'the count restarts after a pause');
  assert.equal(fail('timeout'), 0);
  assert.equal(fail('timeout'), 30);
});

test('mismatch alone never starts a pause', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now });
  for (let i = 0; i < 10; i += 1) assert.equal(b.record({ outcome: 'failed', reason: 'mismatch' }), 0);
  assert.equal(b.coolingFor(), 0);
});

test('custom numbers are honoured and the injected monotonic clock is required', () => {
  const m = fakeMono();
  const b = createUpstreamBudget({ monotonicMs: m.now, perSecond: 2, burst: 2, maxInFlight: 1 });
  assert.equal(b.take(), 'ok');
  assert.equal(b.take(), 'inflight');
  b.done();
  assert.equal(b.take(), 'ok');
  b.done();
  assert.equal(b.take(), 'budget');
  m.advance(500);
  assert.equal(b.take(), 'ok');
  assert.throws(() => createUpstreamBudget({}), TypeError);
});
