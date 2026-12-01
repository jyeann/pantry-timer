// The one cookie (design.md Rule 54): pt_session, or __Host-pt_session with Secure in production.

const MAX_AGE = 30 * 24 * 60 * 60;

/** @param {{production: boolean}} o */
export function cookieName({ production }) {
  return production ? '__Host-pt_session' : 'pt_session';
}

/** Exactly `pt_session=<token>; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000` (+ `; Secure` in production). */
export function sessionCookie(token, { production }) {
  return `${cookieName({ production })}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${MAX_AGE}${production ? '; Secure' : ''}`;
}

/** Sign-out and deletion clear the cookie with Max-Age=0 (Rule 53). */
export function clearSessionCookie({ production }) {
  return `${cookieName({ production })}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${production ? '; Secure' : ''}`;
}

/**
 * Parse a Cookie header; the first of duplicate names wins. Values are kept raw (tokens are base64url).
 * @param {string | undefined} header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
  const out = Object.create(null);
  if (typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const name = part.slice(0, i).trim();
    if (name && !(name in out)) out[name] = part.slice(i + 1).trim();
  }
  return out;
}
