// Time zones (design.md Interfaces, Rules 2 and 88). Pure: the instant is always passed in.

/** A string of at most 64 characters that Intl.DateTimeFormat accepts as a time zone. */
export function isValidTimeZone(tz) {
  if (typeof tz !== 'string' || tz === '' || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map();

function formatterFor(timeZone) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatters.set(timeZone, f);
  }
  return f;
}

/**
 * The calendar date (IsoDate) of `now` in `timeZone`.
 * @param {Date} now
 * @param {string} timeZone
 * @returns {string}
 */
export function todayInZone(now, timeZone) {
  const parts = Object.fromEntries(formatterFor(timeZone).formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * The calendar date of an ISO instant in `timeZone`.
 * @param {string} iso
 * @param {string} timeZone
 * @returns {string}
 */
export function localDateOfInstant(iso, timeZone) {
  return todayInZone(new Date(iso), timeZone);
}
