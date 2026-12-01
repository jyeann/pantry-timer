// Lookup constants (design.md Interfaces, Conflict C7, ADR-0012). Owner-adjustable numbers live here so tests and
// acceptance helpers can import them. createLookupService (Rules 104 to 106, 110 to 114) joins this module in T8.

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
