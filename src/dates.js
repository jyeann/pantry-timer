// Pure date helpers (design.md Rules 1, 2, 9, 24). No globals, no clock reads.

/** @typedef {string} IsoDate "YYYY-MM-DD", year 1000-9999, a real calendar date. */

const ISO_RE = /^[1-9]\d{3}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86400000;

const pad = (n, width) => String(n).padStart(width, '0');

/**
 * The local calendar date of `now` (Rule 2).
 * @param {Date} now
 * @returns {IsoDate}
 */
export function todayIso(now) {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
}

/**
 * Parse a strict ISO date into its parts, or null when it is not a real calendar date (Rule 9).
 * @param {string} s
 * @returns {{y: number, m: number, d: number} | null}
 */
export function parseIsoDate(s) {
  if (typeof s !== 'string' || !ISO_RE.test(s)) return null;
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  if (m < 1 || m > 12 || d < 1) return null;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > daysInMonth) return null;
  return { y, m, d };
}

/**
 * @param {string} s
 * @returns {boolean}
 */
export function isValidIsoDate(s) {
  return parseIsoDate(s) !== null;
}

/**
 * Whole calendar days from `today` to `expiry`, using UTC arithmetic on the Y-M-D parts (Rule 1).
 * @param {IsoDate} today
 * @param {IsoDate} expiry
 * @returns {number}
 */
export function daysBetween(today, expiry) {
  const t = parseIsoDate(today);
  const e = parseIsoDate(expiry);
  return (Date.UTC(e.y, e.m - 1, e.d) - Date.UTC(t.y, t.m - 1, t.d)) / MS_PER_DAY;
}

/**
 * The date in the given (or default) locale, built at local noon from its parts (Rule 24).
 * @param {IsoDate} expiry
 * @param {string} [locale]
 * @returns {string}
 */
export function formatDate(expiry, locale) {
  const { y, m, d } = parseIsoDate(expiry);
  const date = new Date(y, m - 1, d, 12);
  return formatterFor(locale).format(date);
}

/**
 * One formatter per locale; '' stands for the browser's default locale.
 * A formatter fixes its time zone when built, so callers reset the cache when the zone may have changed.
 */
const formatters = new Map();

/** Drop cached formatters so the next formatDate uses the current time zone. */
export function resetDateFormatters() {
  formatters.clear();
}

function formatterFor(locale) {
  const key = locale ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale);
    formatters.set(key, formatter);
  }
  return formatter;
}
