// Security headers, Host allowlist and Origin check (design.md Rules 32, 55, 93; Security notes).

export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'";

/** Sent on every response (Rule 93). */
export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cache-Control': 'no-store',
});

/** /app/scan page only (design.md Rule 118, ADR-0014): the global CSP plus 'wasm-unsafe-eval' in script-src. */
export const SCAN_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'";
/** /app/scan page only (Rule 118): the camera for this document; everything else stays off. */
export const SCAN_PERMISSIONS_POLICY = 'camera=(self), microphone=(), geolocation=(), payment=()';

const PAGE_HEADERS = Object.freeze({
  'app-scan': Object.freeze({ 'Content-Security-Policy': SCAN_CSP, 'Permissions-Policy': SCAN_PERMISSIONS_POLICY }),
});

/**
 * Header overrides for a page answered with status 200 (Rule 118); {} for every page but app-scan.
 * @param {string | undefined} page
 * @returns {Record<string, string>}
 */
export function pageHeaders(page) {
  return typeof page === 'string' && Object.hasOwn(PAGE_HEADERS, page) ? { ...PAGE_HEADERS[page] } : {};
}

/** @param {import('node:http').ServerResponse} res */
export function applySecurityHeaders(res) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
}

/** Both origins Rule 32 allows for `port`: 127.0.0.1 first. */
export function allowedOrigins(port) {
  return [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
}

/**
 * DNS-rebinding guard (Rule 32): only 127.0.0.1:<port> or localhost:<port>.
 * @param {string | undefined} host
 * @param {number} port
 */
export function isAllowedHost(host, port) {
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

/**
 * Rule 55 step 1: Origin equals the server origin; with no Origin, Sec-Fetch-Site must be same-origin.
 * @param {Record<string, string | string[] | undefined>} headers lower-case request headers
 * @param {string} origin e.g. http://127.0.0.1:4000
 * @param {string[]} [alsoAllowed] other accepted origins (the localhost twin, Rule 55 as amended in 103a (b))
 */
export function isSameOrigin(headers, origin, alsoAllowed = []) {
  const o = headers.origin;
  if (o !== undefined) return o === origin || alsoAllowed.includes(o);
  return headers['sec-fetch-site'] === 'same-origin';
}
