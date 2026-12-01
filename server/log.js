// Redacting JSON-line logger (design.md Rule 60). Logs only whitelisted fields; never bodies, query strings,
// cookies, headers, tokens or error messages (which could carry values).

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
