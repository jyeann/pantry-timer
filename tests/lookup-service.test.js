// design.md Rules 104 to 106, 110 to 114, ADR-0009, ADR-0012, ADR-0018: the lookup service (order of checks, outcomes,
// limiters on the injected clock, cache TTLs, de-duplication, kill switch, no upstream, purge and cap).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.js';
import { createClock } from '../server/clock.js';
import { createLogger } from '../server/log.js';
import { HttpError } from '../server/http/respond.js';
import { createLookupService, LOOKUP } from '../server/services/lookup.js';
import { createUpstreamBudget } from '../server/lookup/budget.js';
import { createOffClient } from '../server/lookup/off-client.js';
import { createProductNameRepo } from '../server/repos/product-names.js';
import { startOffFixture } from './fixtures/off-fixture.js';

const T0 = '2026-12-01T12:00:00.000Z';
const DAY = 86_400_000;

/** Members: 1 and 2 in household 10, 3 in household 20; 4 read-only in 10; 5 has no household. */
const MEMBERS = new Map([[1, 10], [2, 10], [3, 20], [6, 10], [7, 10]]);
const fakeItems = {
  writerOf(userId) {
    if (userId === 5) throw new HttpError(403, 'no_household', { params: { name: 'Old home' } });
    if (userId === 4) throw new HttpError(403, 'read_only');
    return { userId, householdId: MEMBERS.get(userId) };
  },
};

/** A scripted upstream: answers by key; `hold(key)` keeps the answer until `release(key)`. */
function fakeUpstream(answers = {}) {
  const calls = [];
  const holds = new Map();
  return {
    calls,
    hold(key) { let resolve; const p = new Promise((r) => { resolve = r; }); holds.set(key, { p, resolve }); },
    release(key) { holds.get(key)?.resolve(); holds.delete(key); },
    async get(key) {
      calls.push(key);
      const h = holds.get(key);
      if (h) await h.p;
      const a = answers[key];
      if (a instanceof Error) throw a;
      return a ?? { outcome: 'unknown' };
    },
  };
}

function setup({ upstream = fakeUpstream({ '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' } }), enabled = true, budget, names, items = fakeItems } = {}) {
  let mono = 0;
  const clock = createClock({ fixed: T0, allowOffset: true, monotonic: () => mono });
  const db = openDatabase(':memory:', { nowIso: clock.nowIso });
  const lines = [];
  const log = createLogger({ write: (l) => lines.push(JSON.parse(l)), production: false, clock });
  const svc = createLookupService({ db, clock, log, items, upstream, enabled, budget, names, monotonicMs: () => mono });
  return { svc, db, clock, lines, upstream, advanceMono: (ms) => { mono += ms; }, repo: createProductNameRepo(db) };
}

/** Run fn and return the HttpError it throws (or fail). */
async function refusal(fn) {
  try {
    await fn();
  } catch (err) {
    assert.ok(err instanceof HttpError, `expected HttpError, got ${err}`);
    return err;
  }
  assert.fail('expected a refusal');
}

describe('order of checks (Rule 105)', () => {
  test('no household 403 and read-only 403 come before validation; neither is counted', async () => {
    const { svc } = setup();
    let e = await refusal(() => svc.lookup(5, { barcode: 'not a barcode' }));
    assert.equal(e.status, 403);
    assert.equal(e.code, 'no_household');
    e = await refusal(() => svc.lookup(4, {}));
    assert.equal(e.status, 403);
    assert.equal(e.code, 'read_only');
    e = await refusal(() => svc.lookup(4, { barcode: '5449000000996' }));
    assert.equal(e.code, 'read_only');
  });

  test('validation: required, digits, length (params.length), check_digit, with field barcode and the ux.md texts', async () => {
    const { svc, upstream } = setup();
    const cases = [
      [{}, 'required', undefined, 'Enter the barcode number.'],
      [{ barcode: '' }, 'required', undefined, 'Enter the barcode number.'],
      [{ barcode: ' - ' }, 'required', undefined, 'Enter the barcode number.'],
      [{ barcode: 5449000000996 }, 'required', undefined, 'Enter the barcode number.'],
      [{ barcode: null }, 'required', undefined, 'Enter the barcode number.'],
      [{ barcode: '5449a00000996' }, 'digits', undefined, 'Use digits 0 to 9 only.'],
      [{ barcode: '١٢٣٤٥٦٧٨' }, 'digits', undefined, 'Use digits 0 to 9 only.'],
      [{ barcode: '12345' }, 'length', { length: 5 }, 'A barcode number has 8, 12 or 13 digits. Yours has 5.'],
      [{ barcode: '544 900 000 09961' }, 'length', { length: 14 }, 'A barcode number has 8, 12 or 13 digits. Yours has 14.'],
      [{ barcode: '5449000000997' }, 'check_digit', undefined, 'The last digit does not match the others. Check each digit and try again.'],
      [{ barcode: '8000000000003' }, 'check_digit', undefined, 'The last digit does not match the others. Check each digit and try again.'],
    ];
    for (const [body, code, params, message] of cases) {
      const e = await refusal(() => svc.lookup(1, body));
      assert.equal(e.status, 400, JSON.stringify(body));
      assert.equal(e.code, code);
      assert.equal(e.fields.barcode.code, code);
      assert.equal(e.fields.barcode.message, message);
      assert.deepEqual(e.fields.barcode.params, params);
      assert.deepEqual(Object.keys(e.fields), ['barcode']);
    }
    assert.equal(upstream.calls.length, 0);
  });

  test('validation failures are not counted by the limiters', async () => {
    const { svc } = setup();
    for (let i = 0; i < 50; i += 1) await refusal(() => svc.lookup(1, { barcode: 'x' }));
    assert.equal((await svc.lookup(1, { barcode: '5449000000996' })).result, 'found');
  });

  test('only body.barcode is read; other keys are ignored', async () => {
    const { svc } = setup();
    assert.deepEqual(await svc.lookup(1, { barcode: '5449000000996', url: 'http://evil', name: 'x', key: '1' }),
      { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });
  });
});

describe('outcomes (Rule 106) and normalisation (Rule 104)', () => {
  test('found and unknown are data; spaces and hyphens are stripped; UPC-A is answered with the 13-digit key', async () => {
    const up = fakeUpstream({
      '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' },
      '0737628064502': { outcome: 'found', name: 'Peanut noodles' },
    });
    const { svc } = setup({ upstream: up });
    assert.deepEqual(await svc.lookup(1, { barcode: ' 5449-0000\t00996 ' }), { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });
    assert.deepEqual(await svc.lookup(1, { barcode: '7376 2806 4502' }), { result: 'found', barcode: '0737628064502', name: 'Peanut noodles' });
    assert.deepEqual(await svc.lookup(1, { barcode: '8000000000002' }), { result: 'unknown', barcode: '8000000000002' });
    assert.deepEqual(await svc.lookup(1, { barcode: '96385074' }), { result: 'unknown', barcode: '96385074' });
    assert.deepEqual(up.calls, ['5449000000996', '0737628064502', '8000000000002', '96385074']);
  });

  test('upstream failure of any reason is 502 lookup_failed with params.barcode (the digits sent) and nothing else', async () => {
    const reasons = ['timeout', 'network', 'status', 'redirect', 'type', 'size', 'json', 'mismatch'];
    const answers = {};
    const keys = ['5000000000012', '5000000000029', '5000000000036', '5000000000043', '5000000000050', '5000000000067',
      '5000000000081', '5000000000104'];
    keys.forEach((k, i) => { answers[k] = { outcome: 'failed', reason: reasons[i], status: 500 }; });
    const { svc, advanceMono } = setup({ upstream: fakeUpstream(answers) });
    for (const k of keys) {
      advanceMono(60_000); // keep the 3-failure pause out of this test
      const e = await refusal(() => svc.lookup(1, { barcode: k }));
      assert.equal(e.status, 502, k);
      assert.equal(e.code, 'lookup_failed');
      assert.deepEqual(e.params, { barcode: k });
      assert.equal(e.fields, undefined);
      assert.equal(e.headers, undefined);
    }
  });

  test('lookup_failed for a 12-digit number names the 12 digits the person sent', async () => {
    const { svc } = setup({ upstream: fakeUpstream({ '0737628064502': { outcome: 'failed', reason: 'timeout' } }) });
    const e = await refusal(() => svc.lookup(1, { barcode: '7376 2806 4502' }));
    assert.deepEqual(e.params, { barcode: '737628064502' });
  });

  test('an upstream that throws is treated as failed/network (502), never a 500', async () => {
    const { svc, lines } = setup({ upstream: fakeUpstream({ '5449000000996': new Error('boom 5449000000996') }) });
    const e = await refusal(() => svc.lookup(1, { barcode: '5449000000996' }));
    assert.equal(e.status, 502);
    assert.deepEqual(lines.filter((l) => l.lookup), [{ t: T0, lookup: 'upstream', outcome: 'failed', reason: 'network', ms: 0 }]);
  });
});

describe('per-person limits (Rule 111) on the injected clock', () => {
  test('the 21st request of a user in 60 s is 429 rate_limited, context lookup, Retry-After; cache hits count', async () => {
    const { svc, clock, upstream } = setup();
    assert.equal(LOOKUP.PER_USER.limit, 20);
    for (let i = 0; i < LOOKUP.PER_USER.limit; i += 1) {
      assert.equal((await svc.lookup(1, { barcode: '5449000000996' })).result, 'found');
      clock.advanceBy(1000);
    }
    assert.equal(upstream.calls.length, 1, 'only the first was a miss');
    const e = await refusal(() => svc.lookup(1, { barcode: '5449000000996' }));
    assert.equal(e.status, 429);
    assert.equal(e.code, 'rate_limited');
    assert.equal(e.context, 'lookup');
    assert.deepEqual(e.params, { retryAfterSeconds: 40 });
    assert.deepEqual(e.headers, { 'Retry-After': '40' });
    // Another member of the same household is not limited by user 1's window.
    assert.equal((await svc.lookup(2, { barcode: '5449000000996' })).result, 'found');
    clock.advanceBy(40_000);
    assert.equal((await svc.lookup(1, { barcode: '5449000000996' })).result, 'found', 'the oldest hit left the window');
  });

  test('a 429 comes before the kill switch, the cache and upstream', async () => {
    const { svc } = setup({ enabled: false });
    for (let i = 0; i < 20; i += 1) assert.equal((await refusal(() => svc.lookup(1, { barcode: '5449000000996' }))).status, 503);
    assert.equal((await refusal(() => svc.lookup(1, { barcode: '5449000000996' }))).status, 429);
  });

  test('the 41st request of a household in 60 s is 429 even for a member under the user limit', async () => {
    const { svc, upstream } = setup();
    for (let i = 0; i < 20; i += 1) await svc.lookup(1, { barcode: '5449000000996' });
    for (let i = 0; i < 20; i += 1) await svc.lookup(2, { barcode: '5449000000996' });
    const e = await refusal(() => svc.lookup(6, { barcode: '5449000000996' }));
    assert.equal(e.status, 429);
    assert.equal(e.code, 'rate_limited');
    assert.equal(e.headers['Retry-After'], '60');
    assert.equal((await svc.lookup(3, { barcode: '5449000000996' })).result, 'found', 'another household is not affected');
    assert.equal(upstream.calls.length, 1);
  });

  test('limiter keys are user and household ids (u:<id>, h:<id>) and purge() drops stale ones', async () => {
    const { svc, clock } = setup();
    await svc.lookup(1, { barcode: '5449000000996' });
    await svc.lookup(3, { barcode: '5449000000996' });
    assert.equal(svc.limiters.length, 2);
    assert.equal(svc.limiters.reduce((n, l) => n + l.size(), 0), 4);
    clock.advanceBy(60_000);
    svc.purge();
    assert.equal(svc.limiters.reduce((n, l) => n + l.size(), 0), 0);
  });
});

describe('cache (Rule 110)', () => {
  test('found is kept 30 days, unknown 1 day, via the injected clock; a cache hit makes no upstream call', async () => {
    const up = fakeUpstream({ '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' } });
    const { svc, clock, db } = setup({ upstream: up });
    await svc.lookup(1, { barcode: '5449000000996' });
    await svc.lookup(1, { barcode: '8000000000002' });
    const rows = db.prepare('SELECT code, name, fetched_at, expires_at FROM product_names ORDER BY code').all().map((r) => ({ ...r }));
    assert.deepEqual(rows, [
      { code: '5449000000996', name: 'Coca-Cola Original', fetched_at: T0, expires_at: new Date(Date.parse(T0) + 30 * DAY).toISOString() },
      { code: '8000000000002', name: null, fetched_at: T0, expires_at: new Date(Date.parse(T0) + DAY).toISOString() },
    ]);
    clock.advanceBy(DAY - 1);
    assert.deepEqual(await svc.lookup(2, { barcode: '8000000000002' }), { result: 'unknown', barcode: '8000000000002' });
    assert.equal(up.calls.length, 2);
    clock.advanceBy(1);
    await svc.lookup(2, { barcode: '8000000000002' });
    assert.equal(up.calls.length, 3, 'unknown expired after 1 day');
    clock.advanceBy(29 * DAY - 1);
    assert.deepEqual(await svc.lookup(3, { barcode: '5449000000996' }), { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });
    assert.equal(up.calls.length, 3);
    clock.advanceBy(1);
    await svc.lookup(3, { barcode: '5449000000996' });
    assert.equal(up.calls.length, 4, 'found expired after 30 days');
  });

  test('failures are never cached', async () => {
    const up = fakeUpstream({ '5000000000012': { outcome: 'failed', reason: 'status', status: 500 }, '5000000000104': { outcome: 'failed', reason: 'mismatch' } });
    const { svc, db } = setup({ upstream: up });
    await refusal(() => svc.lookup(1, { barcode: '5000000000012' }));
    await refusal(() => svc.lookup(1, { barcode: '5000000000104' }));
    await refusal(() => svc.lookup(1, { barcode: '5000000000012' }));
    assert.equal(db.prepare('SELECT count(*) AS n FROM product_names').get().n, 0);
    assert.equal(up.calls.length, 3);
  });

  test('a cache write error is ignored: the lookup still answers', async () => {
    const names = { get: () => null, put: () => { throw new Error('SQLITE_BUSY'); }, purge: () => 0, size: () => 0 };
    const { svc } = setup({ names });
    assert.deepEqual(await svc.lookup(1, { barcode: '5449000000996' }), { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });
    assert.equal(svc.inFlightCount(), 0);
  });

  test('purge deletes expired rows and caps the table at 10,000 by fetched_at, code', async () => {
    const { svc, repo, clock } = setup();
    for (let i = 0; i < 10_005; i += 1) {
      const code = String(10_000_000 + i);
      repo.put({ code, name: 'x', fetchedIso: new Date(Date.parse(T0) + i).toISOString(), expiresIso: new Date(Date.parse(T0) + 30 * DAY).toISOString() });
    }
    repo.put({ code: '96385074', name: null, fetchedIso: T0, expiresIso: clock.nowIso() });
    assert.equal(repo.size(), 10_006);
    svc.purge();
    assert.equal(repo.size(), LOOKUP.CACHE_MAX_ROWS);
    assert.equal(repo.get('10000000', T0), null, 'oldest gone');
    assert.notEqual(repo.get('10010004', T0), null, 'newest kept');
  });
});

describe('in-flight de-duplication (Rule 113)', () => {
  test('two concurrent requests for one key make one upstream call and take one token; both get the outcome', async () => {
    const up = fakeUpstream({ '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' } });
    let takes = 0;
    const real = createUpstreamBudget({ monotonicMs: () => 0 });
    const budget = { ...real, take: () => { takes += 1; return real.take(); } };
    const { svc } = setup({ upstream: up, budget });
    up.hold('5449000000996');
    const a = svc.lookup(1, { barcode: '5449000000996' });
    const b = svc.lookup(3, { barcode: '5449 0000 00996' });
    await new Promise((r) => setImmediate(r));
    assert.equal(svc.inFlightCount(), 1);
    up.release('5449000000996');
    const found = { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' };
    assert.deepEqual(await a, found);
    assert.deepEqual(await b, found);
    assert.equal(up.calls.length, 1);
    assert.equal(takes, 1, 'the joiner takes no token');
    assert.equal(svc.inFlightCount(), 0, 'entry removed when settled');
  });

  test('a joiner of a failed call gets 502 with its own digits; a 12-digit joiner joins the 13-digit key', async () => {
    const up = fakeUpstream({ '0737628064502': { outcome: 'failed', reason: 'timeout' } });
    const { svc } = setup({ upstream: up });
    up.hold('0737628064502');
    const a = refusal(() => svc.lookup(1, { barcode: '0737628064502' }));
    const b = refusal(() => svc.lookup(3, { barcode: '737628064502' }));
    await new Promise((r) => setImmediate(r));
    up.release('0737628064502');
    assert.deepEqual((await a).params, { barcode: '0737628064502' });
    assert.deepEqual((await b).params, { barcode: '737628064502' });
    assert.equal((await b).status, 502);
    assert.equal(up.calls.length, 1);
  });

  test('against the fixture: a held key gets one fixture request and both callers get found', async () => {
    const fixture = await startOffFixture();
    try {
      const { svc } = setup({ upstream: createOffClient({ baseUrl: fixture.baseUrl }) });
      fixture.hold('96385074');
      const a = svc.lookup(1, { barcode: '96385074' });
      const b = svc.lookup(2, { barcode: '9638-5074' });
      await new Promise((r) => setTimeout(r, 50));
      fixture.release('96385074');
      const want = { result: 'found', barcode: '96385074', name: 'Mints' };
      assert.deepEqual(await a, want);
      assert.deepEqual(await b, want);
      assert.equal(fixture.requestsFor('96385074').length, 1);
    } finally {
      await fixture.close();
    }
  });
});

describe('upstream budget and cool-down (Rule 112) through the service', () => {
  test('the 6th distinct miss in a burst is 503 lookup_failed (budget) and logged as a refusal; cache hits still answer', async () => {
    const { svc, lines, advanceMono } = setup({ upstream: fakeUpstream({ '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' } }) });
    const keys = ['5449000000996', '96385074', '8000000000002', '4000000000006', '5000000000098'];
    for (const k of keys) await svc.lookup(1, { barcode: k });
    const e = await refusal(() => svc.lookup(1, { barcode: '0737628064502' }));
    assert.equal(e.status, 503);
    assert.equal(e.code, 'lookup_failed');
    assert.deepEqual(e.params, { barcode: '0737628064502' });
    assert.equal((await svc.lookup(1, { barcode: '5449000000996' })).result, 'found', 'cache hit while the bucket is empty');
    assert.deepEqual(lines.filter((l) => l.lookup === 'refused'), [{ t: T0, lookup: 'refused', reason: 'budget' }]);
    advanceMono(1000);
    assert.equal((await svc.lookup(1, { barcode: '0737628064502' })).result, 'unknown', 'refilled after 1 s');
  });

  test('more than 4 in flight is 503 (inflight)', async () => {
    const up = fakeUpstream();
    const { svc, lines } = setup({ upstream: up });
    const keys = ['5449000000996', '96385074', '8000000000002', '4000000000006'];
    for (const k of keys) up.hold(k);
    const pending = keys.map((k) => svc.lookup(1, { barcode: k }));
    await new Promise((r) => setImmediate(r));
    const e = await refusal(() => svc.lookup(1, { barcode: '5000000000098' }));
    assert.equal(e.status, 503);
    for (const k of keys) up.release(k);
    await Promise.all(pending);
    assert.deepEqual(lines.filter((l) => l.lookup === 'refused').map((l) => l.reason), ['inflight']);
  });

  test('upstream 429 starts a cool-down of Retry-After: misses 503 (cooldown), hits answer, one warning per start', async () => {
    const up = fakeUpstream({
      '5000000000074': { outcome: 'failed', reason: 'status', status: 429, retryAfterSeconds: 120 },
      '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' },
    });
    const { svc, lines, advanceMono } = setup({ upstream: up });
    await svc.lookup(1, { barcode: '5449000000996' });
    assert.equal((await refusal(() => svc.lookup(1, { barcode: '5000000000074' }))).status, 502);
    assert.equal((await refusal(() => svc.lookup(1, { barcode: '96385074' }))).status, 503);
    assert.equal((await svc.lookup(1, { barcode: '5449000000996' })).result, 'found');
    advanceMono(119_000);
    assert.equal((await refusal(() => svc.lookup(1, { barcode: '96385074' }))).status, 503);
    advanceMono(1000);
    assert.equal((await svc.lookup(1, { barcode: '96385074' })).result, 'unknown');
    assert.equal(up.calls.filter((k) => k === '96385074').length, 1);
    assert.deepEqual(lines.filter((l) => l.warn).map((l) => l.warn), ['lookup upstream cooling down']);
    assert.deepEqual(lines.filter((l) => l.lookup === 'refused').map((l) => l.reason), ['cooldown', 'cooldown']);
    assert.deepEqual(lines.filter((l) => l.lookup === 'upstream').map((l) => [l.outcome, l.reason, l.upstreamStatus]),
      [['found', undefined, undefined], ['failed', 'status', 429], ['unknown', undefined, undefined]]);
  });

  test('three failures in a row pause 30 s; mismatch does not count', async () => {
    const up = fakeUpstream({
      '5000000000012': { outcome: 'failed', reason: 'status', status: 500 },
      '5000000000104': { outcome: 'failed', reason: 'mismatch' },
    });
    const { svc, advanceMono, lines } = setup({ upstream: up });
    await refusal(() => svc.lookup(1, { barcode: '5000000000012' }));
    await refusal(() => svc.lookup(1, { barcode: '5000000000104' }));
    await refusal(() => svc.lookup(1, { barcode: '5000000000012' }));
    advanceMono(3000);
    await refusal(() => svc.lookup(1, { barcode: '5000000000104' }));
    assert.equal(lines.filter((l) => l.warn).length, 0);
    assert.equal((await refusal(() => svc.lookup(1, { barcode: '5000000000012' }))).status, 502);
    assert.equal(lines.filter((l) => l.warn).length, 1);
    assert.equal((await refusal(() => svc.lookup(1, { barcode: '96385074' }))).status, 503);
    advanceMono(30_000);
    assert.equal((await svc.lookup(1, { barcode: '96385074' })).result, 'unknown');
  });
});

describe('kill switch and no upstream (Rules 114, 115)', () => {
  test('PT_LOOKUP=off: every valid lookup is 503 lookup_failed; no cache read or write; no upstream call', async () => {
    const up = fakeUpstream({ '5449000000996': { outcome: 'found', name: 'Coca-Cola Original' } });
    let reads = 0;
    let writes = 0;
    const names = { get: () => { reads += 1; return { name: 'Cached' }; }, put: () => { writes += 1; }, purge: () => 0, size: () => 0 };
    const { svc, lines } = setup({ upstream: up, enabled: false, names });
    const e = await refusal(() => svc.lookup(1, { barcode: '5449000000996' }));
    assert.equal(e.status, 503);
    assert.equal(e.code, 'lookup_failed');
    assert.deepEqual(e.params, { barcode: '5449000000996' });
    assert.equal(reads, 0);
    assert.equal(writes, 0);
    assert.equal(up.calls.length, 0);
    assert.deepEqual(lines.filter((l) => l.lookup), [{ t: T0, lookup: 'refused', reason: 'off' }]);
    assert.equal((await refusal(() => svc.lookup(1, { barcode: 'x' }))).status, 400, 'validation still answers');
    assert.equal((await refusal(() => svc.lookup(4, { barcode: '5449000000996' }))).code, 'read_only');
  });

  test('no upstream (test mode without the fixture): misses 503 (no_upstream); cache hits still answer', async () => {
    const { svc, repo, lines } = setup({ upstream: null });
    const e = await refusal(() => svc.lookup(1, { barcode: '96385074' }));
    assert.equal(e.status, 503);
    assert.equal(e.code, 'lookup_failed');
    repo.put({ code: '96385074', name: 'Mints', fetchedIso: T0, expiresIso: new Date(Date.parse(T0) + DAY).toISOString() });
    assert.deepEqual(await svc.lookup(1, { barcode: '96385074' }), { result: 'found', barcode: '96385074', name: 'Mints' });
    assert.deepEqual(lines.filter((l) => l.lookup), [{ t: T0, lookup: 'refused', reason: 'no_upstream' }]);
  });
});

describe('defaults', () => {
  let fixture;
  before(async () => { fixture = await startOffFixture(); });
  after(async () => { await fixture.close(); });
  test('without budget, names or monotonicMs the service builds its own from LOOKUP and the clock', async () => {
    const clock = createClock({ fixed: T0, allowOffset: true });
    const db = openDatabase(':memory:', { nowIso: clock.nowIso });
    const svc = createLookupService({ db, clock, log: createLogger({ write: null, production: false, clock }), items: fakeItems,
      upstream: createOffClient({ baseUrl: fixture.baseUrl }), enabled: true });
    assert.deepEqual(await svc.lookup(1, { barcode: '5449000000996' }), { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });
    assert.equal(db.prepare('SELECT count(*) AS n FROM product_names').get().n, 1);
  });
});
