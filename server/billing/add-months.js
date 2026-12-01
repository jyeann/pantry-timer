// addMonthsUtc (design.md Interfaces; Rule 84 billing periods). Pure: the instant is always passed in.
import { parseInstant, toIso } from '../clock.js';

/**
 * Add whole months in UTC, clamping the day to the target month's length (Jan 31 + 1 -> Feb 28 or 29).
 * @param {string} iso an ISO instant with a zone
 * @param {number} n a non-negative integer
 * @returns {string} ISO UTC with milliseconds
 */
export function addMonthsUtc(iso, n) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('months must be a non-negative integer');
  const d = new Date(parseInstant(iso));
  const total = d.getUTCMonth() + n;
  const year = d.getUTCFullYear() + Math.floor(total / 12);
  const month = total % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d.getUTCDate(), lastDay);
  return toIso(Date.UTC(year, month, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
}
