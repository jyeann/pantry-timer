// Redacting JSON-line logger (design.md Rule 60). Logs only whitelisted fields; never bodies, query strings,
// cookies, headers, tokens or error messages (which could carry values).

/** Rule 116 value sets: a lookup line can only ever hold one of these constants. */
const LOOKUP_OUTCOMES = new Set(['found', 'unknown', 'failed']);
const UPSTREAM_REASONS = new Set(['timeout', 'network', 'status', 'redirect', 'type', 'size', 'json', 'mismatch']);
const REFUSAL_REASONS = new Set(['budget', 'inflight', 'cooldown', 'off', 'no_upstream']);

/**
 * @param {{write: ((line: string) => void) | null, production: boolean, clock: {nowIso: () => string}}} options
 *   write null = silent
 */
export function createLogger({ write, production, clock }) {
  const emit = (obj) => { if (write) write(JSON.stringify(obj)); };
  return {
    /** @param {{reqId: string, method: string, route: string, status: number, ms: number, userId?: number}} f */
    request(f) {
      const line = { t: clock.nowIso(), reqId: f.reqId, method: f.method, route: f.route, status: f.status, ms: f.ms };
      if (f.userId !== undefined) line.userId = f.userId;
      emit(line);
    },
    /**
     * Lookup line (design.md Rule 116, ADR-0017) with a fixed whitelist of keys AND values: never the barcode, the key,
     * the product name, the body, upstream headers or body, or user and household ids. Unknown keys are dropped; a
     * value outside its fixed set is dropped; a line of no known kind is not written.
     * @param {{lookup: 'upstream', outcome: 'found'|'unknown'|'failed', reason?: string, upstreamStatus?: number, ms: number}
     *   | {lookup: 'refused', reason: 'budget'|'inflight'|'cooldown'|'off'|'no_upstream'}} f
     */
    lookup(f) {
      if (f === null || typeof f !== 'object') return;
      if (f.lookup === 'upstream') {
        const line = { t: clock.nowIso(), lookup: 'upstream' };
        if (LOOKUP_OUTCOMES.has(f.outcome)) line.outcome = f.outcome;
        if (UPSTREAM_REASONS.has(f.reason)) line.reason = f.reason;
        if (Number.isInteger(f.upstreamStatus) && f.upstreamStatus >= 100 && f.upstreamStatus <= 599) line.upstreamStatus = f.upstreamStatus;
        line.ms = typeof f.ms === 'number' && Number.isFinite(f.ms) && f.ms >= 0 ? Math.round(f.ms * 10) / 10 : 0;
        emit(line);
      } else if (f.lookup === 'refused') {
        const line = { t: clock.nowIso(), lookup: 'refused' };
        if (REFUSAL_REASONS.has(f.reason)) line.reason = f.reason;
        emit(line);
      }
    },
    /** A fixed warning text chosen by the caller, never a value (e.g. Rule 83 "bad signature"). */
    warn(message) {
      emit({ t: clock.nowIso(), warn: message });
    },
    /** Errors log name, code and (outside production) the stack frames without the message line. */
    error(err, reqId) {
      const e = err instanceof Error ? err : new Error('non-error thrown');
      const error = { name: e.name };
      if (typeof e.code === 'string') error.code = e.code;
      if (!production && typeof e.stack === 'string') {
        error.stack = e.stack.split('\n').filter((l) => /^\s+at /.test(l)).join('\n');
      }
      emit({ t: clock.nowIso(), reqId, error });
    },
  };
}
