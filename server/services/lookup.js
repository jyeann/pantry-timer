// Lookup constants and the lookup service (design.md Interfaces, Conflict C7, ADR-0012). Owner-adjustable numbers live
// here so tests and acceptance helpers can import them. createLookupService: Rules 104 to 106, 110 to 114, 116.
// Imports of modules that import LOOKUP back (budget, product-names) use it only inside functions, so the cycle is safe.
import { HttpError } from '../http/respond.js';
import { fieldsError } from './account.js';
import { createWindowLimiter } from '../auth/rate-limit.js';
import { createUpstreamBudget } from '../lookup/budget.js';
import { createProductNameRepo, cacheRowFor } from '../repos/product-names.js';
import { stripBarcode, barcodeProblem, lookupKey } from '../../src/shared/barcode.js';
import { monotonicMs as realMonotonicMs } from '../clock.js';

/** The one outbound destination (design.md Security notes "SSRF", ADR-0008). Never configurable outside test (Rule 115). */
export const OFF_BASE_URL = 'https://world.openfoodfacts.org';

export const LOOKUP = Object.freeze({
  USER_AGENT: 'PantryTimer/0.3 (local prototype)',
  HOST: 'world.openfoodfacts.org',
  TIMEOUT_MS: 3000,
  MAX_BYTES: 16384,
  FOUND_TTL_DAYS: 30,
  UNKNOWN_TTL_DAYS: 1,
  CACHE_MAX_ROWS: 10000,
  PER_USER: Object.freeze({ limit: 20, windowMs: 60000 }),
  PER_HOUSEHOLD: Object.freeze({ limit: 40, windowMs: 60000 }),
  UPSTREAM: Object.freeze({
    perSecond: 1, burst: 5, maxInFlight: 4, coolDownSeconds: 60, failureCoolDownSeconds: 30, maxRetryAfterSeconds: 300,
  }),
});

// ---------------------------------------------------------------------------------------------------------------------
// createLookupService (design.md Interfaces, API POST /api/lookup, Rules 104 to 106, 110 to 114, 116; ADR-0009, 0012,
// 0017, 0018). Handler order after the HTTP pipeline (Origin, body, session, CSRF): membership 403, write permission
// 403, validation 400, per-user 429, per-household 429, PT_LOOKUP=off 503, cache, in-flight join, no upstream 503,
// budget 503, upstream (502 or 200).


/** Rule 116: the one fixed warning when a cool-down starts. */
export const COOL_DOWN_WARNING = 'lookup upstream cooling down';

const lookupFailed = (status, digits) => new HttpError(status, 'lookup_failed', { params: { barcode: digits } });
const rateLimited = (retryAfterSeconds) => new HttpError(429, 'rate_limited', {
  params: { retryAfterSeconds }, headers: { 'Retry-After': String(retryAfterSeconds) }, context: 'lookup',
});

/**
 * @typedef {{result: 'found', barcode: string, name: string} | {result: 'unknown', barcode: string}} LookupBody
 */

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string, nowMs: () => number, monotonicMs?: () => number},
 *   log: ReturnType<typeof import('../log.js').createLogger>,
 *   items: {writerOf(userId: number): {householdId: number}},
 *   upstream: {get(key: string): Promise<object>} | null, enabled: boolean,
 *   budget?: ReturnType<typeof createUpstreamBudget>, monotonicMs?: () => number,
 *   names?: ReturnType<typeof createProductNameRepo>}} d
 *   upstream null: no upstream (test mode without the fixture, Rule 115); enabled false: PT_LOOKUP=off (Rule 114);
 *   names: the product_names repo (built from db when omitted).
 */
export function createLookupService({ db, clock, log, items, upstream, enabled, budget, monotonicMs, names }) {
  const mono = monotonicMs ?? (typeof clock.monotonicMs === 'function' ? () => clock.monotonicMs() : realMonotonicMs);
  const upstreamBudget = budget ?? createUpstreamBudget({ monotonicMs: mono });
  const cache = names ?? createProductNameRepo(db, { log });
  const perUser = createWindowLimiter({ clock, limit: LOOKUP.PER_USER.limit, windowMs: LOOKUP.PER_USER.windowMs });
  const perHousehold = createWindowLimiter({ clock, limit: LOOKUP.PER_HOUSEHOLD.limit, windowMs: LOOKUP.PER_HOUSEHOLD.windowMs });
  /** Rule 113: key -> pending upstream result (settles after the cache write). @type {Map<string, Promise<object>>} */
  const inFlight = new Map();

  const refuse = (reason, digits) => {
    log.lookup({ lookup: 'refused', reason });
    return lookupFailed(503, digits);
  };

  /** One upstream call for `key`: budget slot released, one log line, cool-down policy, cache write. Never rejects. */
  async function callUpstream(key) {
    const started = mono();
    let result;
    try {
      result = await upstream.get(key);
    } catch {
      result = null;
    } finally {
      upstreamBudget.done();
    }
    if (!result || (result.outcome !== 'found' && result.outcome !== 'unknown' && result.outcome !== 'failed')
      || (result.outcome === 'found' && typeof result.name !== 'string')) {
      result = { outcome: 'failed', reason: 'network' };
    }
    const line = { lookup: 'upstream', outcome: result.outcome, ms: mono() - started };
    if (result.outcome === 'failed') {
      line.reason = result.reason;
      if (result.status !== undefined) line.upstreamStatus = result.status;
    }
    log.lookup(line);
    if (upstreamBudget.record(result) > 0) log.warn(COOL_DOWN_WARNING);
    const row = cacheRowFor(key, result, clock.nowIso());
    if (row) {
      try { cache.put(row); } catch (err) { log.error(err); } // Failure modes: a write error never fails the lookup
    }
    return result;
  }

  /** @returns {LookupBody} */
  function answer(key, digits, cached) {
    if (cached.outcome === 'found') return { result: 'found', barcode: key, name: cached.name };
    if (cached.outcome === 'unknown') return { result: 'unknown', barcode: key };
    throw lookupFailed(502, digits);
  }

  return {
    /**
     * POST /api/lookup handler logic. Reads body.barcode only. Throws HttpError for every refusal.
     * @param {number} userId
     * @param {Record<string, unknown>} body
     * @returns {Promise<LookupBody>}
     */
    async lookup(userId, body) {
      const viewer = items.writerOf(userId); // 403 no_household, 403 read_only (Rules 68, 105)
      const raw = body !== null && typeof body === 'object' && Object.hasOwn(body, 'barcode') ? body.barcode : undefined;
      const digits = stripBarcode(raw);
      const problem = barcodeProblem(digits);
      if (problem) {
        const p = { field: 'barcode', code: problem.code };
        if (problem.code === 'length') p.params = { length: problem.length };
        throw fieldsError([p]);
      }
      // Rule 111: every validated request counts, cache hits included; keys are ids only (never IP or headers).
      const u = perUser.hit(`u:${userId}`);
      if (!u.ok) throw rateLimited(u.retryAfterSeconds);
      const h = perHousehold.hit(`h:${viewer.householdId}`);
      if (!h.ok) throw rateLimited(h.retryAfterSeconds);

      if (!enabled) throw refuse('off', digits); // Rule 114: no cache read or write, no upstream

      const key = lookupKey(digits);
      const hit = cache.get(key, clock.nowIso());
      if (hit) return hit.name === null ? { result: 'unknown', barcode: key } : { result: 'found', barcode: key, name: hit.name };

      const pending = inFlight.get(key);
      if (pending) return answer(key, digits, await pending); // Rule 113: no token, same outcome

      if (upstream === null) throw refuse('no_upstream', digits);
      const taken = upstreamBudget.take();
      if (taken !== 'ok') throw refuse(taken, digits);

      const call = callUpstream(key);
      inFlight.set(key, call);
      call.finally(() => { if (inFlight.get(key) === call) inFlight.delete(key); });
      return answer(key, digits, await call);
    },
    /** Scheduler tick (Rule 110, 111): expired and over-cap cache rows, stale limiter keys. @returns {number} rows deleted */
    purge() {
      for (const l of [perUser, perHousehold]) l.purge();
      return cache.purge(clock.nowIso());
    },
    /** Per-user and per-household limiters (also purged by main's limiter task; counted by rateLimitKeyCount). */
    limiters: [perUser, perHousehold],
    /** Keys with an upstream call pending (test seam). */
    inFlightCount: () => inFlight.size,
  };
}
