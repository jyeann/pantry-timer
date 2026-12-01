// Server clock (design.md Rules 34, 35, 36). The only server file allowed to read real time.

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Parse an ISO instant with an explicit zone. Throws RangeError otherwise.
 * @param {unknown} iso
 * @returns {number} epoch milliseconds
 */
export function parseInstant(iso) {
  if (typeof iso !== 'string' || !ISO_INSTANT.test(iso)) throw new RangeError('expected an ISO instant with a time zone');
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw new RangeError('expected an ISO instant with a time zone');
  return ms;
}

/**
 * ISO-8601 UTC with milliseconds (Rule 36).
 * @param {number | Date} instant
 */
export function toIso(instant) {
  return new Date(typeof instant === 'number' ? instant : instant.getTime()).toISOString();
}

/**
 * @param {{fixed?: string | null, allowOffset?: boolean, source?: () => number}} [options]
 *   fixed: pin the clock to this instant (PT_NOW, test only); allowOffset: development and test (Rule 35);
 *   source: real-time source, injectable for tests.
 */
export function createClock({ fixed = null, allowOffset = false, source = () => Date.now() } = {}) {
  const pinned = fixed === null || fixed === undefined ? null : parseInstant(fixed);
  let offset = 0;

  const nowMs = () => (pinned === null ? source() : pinned) + offset;

  function requireOffset() {
    if (!allowOffset) throw new Error('clock offset is not available in production');
  }

  return {
    isFixed: pinned !== null,
    canAdvance: allowOffset,
    now: () => new Date(nowMs()),
    nowMs,
    nowIso: () => toIso(nowMs()),
    /** Move the clock to an instant (Rule 35). */
    advanceTo(iso) {
      requireOffset();
      const target = parseInstant(iso);
      offset += target - nowMs();
    },
    /** Move the clock by a number of milliseconds (POST /__test/clock {advanceMs}). */
    advanceBy(ms) {
      requireOffset();
      if (typeof ms !== 'number' || !Number.isFinite(ms)) throw new RangeError('advanceBy needs a finite number of milliseconds');
      offset += ms;
    },
  };
}
