// In-memory rate limits with the injected clock, reset on restart (design.md Rules 56, 57).

/**
 * Sliding-log limiter: at most `limit` hits per `windowMs` per key. Every call to hit() counts.
 * @param {{clock: {nowMs: () => number}, limit: number, windowMs: number}} options
 */
export function createWindowLimiter({ clock, limit, windowMs }) {
  /** @type {Map<string, number[]>} */
  const hits = new Map();

  function recent(key, now) {
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  }

  return {
    /** Seconds until `key` may try again without counting a hit; 0 when it is not blocked (Rule 57 failure limits). */
    blockedFor(key) {
      const now = clock.nowMs();
      const list = recent(key, now);
      return list.length >= limit ? Math.ceil((list[0] + windowMs - now) / 1000) : 0;
    },
    /** @returns {{ok: boolean, retryAfterSeconds: number}} */
    hit(key) {
      const now = clock.nowMs();
      const list = recent(key, now);
      if (list.length >= limit) return { ok: false, retryAfterSeconds: Math.ceil((list[0] + windowMs - now) / 1000) };
      list.push(now);
      hits.set(key, list);
      return { ok: true, retryAfterSeconds: 0 };
    },
    /** Forget a key (a success clears its failures). */
    clear(key) { hits.delete(key); },
    /** Number of keys held. */
    size() { return hits.size; },
    /** Drop keys whose hits are all outside the window (design.md 103a (c)). */
    purge() {
      const now = clock.nowMs();
      for (const key of [...hits.keys()]) recent(key, now);
    },
  };
}

export const SIGNIN_FAILURES = 5;
export const SIGNIN_WINDOW_MS = 60_000;
export const SIGNIN_LOCK_MS = 60_000;

/**
 * Rule 56 per-email failures: the 5th failure inside 60 s locks the email for 60 s; success clears the counter.
 * @param {{clock: {nowMs: () => number}}} options
 */
export function createSignInLimiter({ clock }) {
  /** @type {Map<string, number[]>} */
  const failures = new Map();
  /** @type {Map<string, number>} */
  const lockedUntil = new Map();

  return {
    /** Seconds until this email may try again; 0 when it may try now. */
    blockedFor(email) {
      const until = lockedUntil.get(email);
      if (until === undefined) return 0;
      const left = until - clock.nowMs();
      if (left <= 0) { lockedUntil.delete(email); return 0; }
      return Math.ceil(left / 1000);
    },
    /** Record a failure. @returns {number} 0, or the lock in seconds when this failure is the 5th */
    fail(email) {
      const now = clock.nowMs();
      const list = (failures.get(email) ?? []).filter((t) => now - t < SIGNIN_WINDOW_MS);
      list.push(now);
      if (list.length >= SIGNIN_FAILURES) {
        failures.delete(email);
        lockedUntil.set(email, now + SIGNIN_LOCK_MS);
        return SIGNIN_LOCK_MS / 1000;
      }
      failures.set(email, list);
      return 0;
    },
    succeed(email) {
      failures.delete(email);
      lockedUntil.delete(email);
    },
    /** Number of keys held (failure lists and live locks). */
    size() { return failures.size + lockedUntil.size; },
    /** Drop failure lists with no recent failure and locks that have ended. */
    purge() {
      const now = clock.nowMs();
      for (const [email, list] of [...failures]) {
        if (!list.some((t) => now - t < SIGNIN_WINDOW_MS)) failures.delete(email);
      }
      for (const [email, until] of [...lockedUntil]) {
        if (until <= now) lockedUntil.delete(email);
      }
    },
  };
}
