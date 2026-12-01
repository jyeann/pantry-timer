// Time zones (design.md Interfaces). Pure; later tickets add todayInZone and localDateOfInstant.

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
