// Upstream budget (design.md Rule 112, Conflict C12, ADR-0012): a token bucket, an in-flight cap and cool-downs, all on
// real elapsed time from an injected monotonic clock (clock.monotonicMs), never the injected server clock. No queue:
// a refused take() is answered 503 at once by the caller.
import { LOOKUP } from '../services/lookup.js';

/** @typedef {'ok' | 'budget' | 'inflight' | 'cooldown'} TakeResult  the non-'ok' values are Rule 116 refusal reasons */

/** Failed results in a row (any reason except mismatch) that start the short pause (Rule 112). */
export const FAILURES_IN_A_ROW = 3;

/**
 * @param {{monotonicMs: () => number, perSecond?: number, burst?: number, maxInFlight?: number,
 *   coolDownSeconds?: number, failureCoolDownSeconds?: number, maxRetryAfterSeconds?: number}} o
 */
export function createUpstreamBudget({
  monotonicMs,
  perSecond = LOOKUP.UPSTREAM.perSecond,
  burst = LOOKUP.UPSTREAM.burst,
  maxInFlight = LOOKUP.UPSTREAM.maxInFlight,
  coolDownSeconds = LOOKUP.UPSTREAM.coolDownSeconds,
  failureCoolDownSeconds = LOOKUP.UPSTREAM.failureCoolDownSeconds,
  maxRetryAfterSeconds = LOOKUP.UPSTREAM.maxRetryAfterSeconds,
} = {}) {
  if (typeof monotonicMs !== 'function') throw new TypeError('createUpstreamBudget needs monotonicMs');
  let tokens = burst;
  let refilledAt = monotonicMs();
  let inFlight = 0;
  let coolUntil = -Infinity;
  let failures = 0;

  function refill(now) {
    const elapsed = now - refilledAt;
    if (elapsed > 0) tokens = Math.min(burst, tokens + (elapsed / 1000) * perSecond);
    refilledAt = now;
  }

  const coolingMs = (now) => Math.max(0, coolUntil - now);

  /** Start or extend a pause; never shortens one. @returns {boolean} true when no pause was running before */
  function pause(seconds) {
    const now = monotonicMs();
    const wasCooling = coolingMs(now) > 0;
    const s = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, maxRetryAfterSeconds) : coolDownSeconds;
    coolUntil = Math.max(coolUntil, now + s * 1000);
    failures = 0;
    return !wasCooling;
  }

  return {
    /**
     * Ask for one upstream call. 'ok' takes a token and one in-flight slot (release it with done()).
     * @returns {TakeResult}
     */
    take() {
      const now = monotonicMs();
      if (coolingMs(now) > 0) return 'cooldown';
      if (inFlight >= maxInFlight) return 'inflight';
      refill(now);
      if (tokens < 1) return 'budget';
      tokens -= 1;
      inFlight += 1;
      return 'ok';
    },
    /** The upstream call that took a token has ended. */
    done() {
      if (inFlight > 0) inFlight -= 1;
    },
    /** Stop upstream calls for `seconds` (capped at maxRetryAfterSeconds; missing or bad: coolDownSeconds). */
    coolDown(seconds) {
      pause(seconds);
    },
    /** Whole seconds left in the current pause; 0 when not cooling down. */
    coolingFor() {
      return Math.ceil(coolingMs(monotonicMs()) / 1000);
    },
    /**
     * Feed an upstream result into the cool-down policy (Rule 112). Upstream 429 or 503: pause for its Retry-After
     * (capped) or the default. Third counted failure in a row: the short pause. found or unknown resets the count;
     * mismatch neither counts nor resets.
     * @param {{outcome: string, reason?: string, status?: number, retryAfterSeconds?: number}} result
     * @returns {number} seconds of a pause that this result started, else 0 (the caller logs one warning per start)
     */
    record(result) {
      if (!result || result.outcome !== 'failed') { failures = 0; return 0; }
      if (result.reason === 'mismatch') return 0;
      if (result.status === 429 || result.status === 503) {
        return pause(result.retryAfterSeconds) ? this.coolingFor() : 0;
      }
      failures += 1;
      if (failures < FAILURES_IN_A_ROW) return 0;
      return pause(failureCoolDownSeconds) ? this.coolingFor() : 0;
    },
    /** Upstream calls currently holding a slot (test seam). */
    inFlight: () => inFlight,
  };
}
