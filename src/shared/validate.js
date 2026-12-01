// Account input rules shared by the browser and the server (design.md Interfaces, Rules 48, 49). Pure.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 1024;
export const NAME_MAX = 60;

/** Length in code points, not UTF-16 units (Rule 49). */
export function codePointLength(s) {
  return [...s].length;
}

/** NFC, trim, lower-case (Rule 48). Non-strings become ''. */
export function normaliseEmail(raw) {
  return typeof raw === 'string' ? raw.normalize('NFC').trim().toLowerCase() : '';
}

/**
 * @param {unknown} raw
 * @returns {null | 'invalid' | 'too_long'}
 */
export function emailProblem(raw) {
  const email = normaliseEmail(raw);
  if (email.length > EMAIL_MAX) return 'too_long';
  return EMAIL_RE.test(email) ? null : 'invalid';
}

/**
 * Never trimmed or normalised (Rule 49).
 * @param {unknown} pw
 * @returns {null | {code: 'too_short', length: number} | {code: 'too_long'}}
 */
export function passwordProblem(pw) {
  const length = typeof pw === 'string' ? codePointLength(pw) : 0;
  if (length < PASSWORD_MIN) return { code: 'too_short', length };
  if (length > PASSWORD_MAX) return { code: 'too_long' };
  return null;
}

function capCodePoints(s, max) {
  return [...s].slice(0, max).join('');
}

/** Strip \p{Cc}, trim, cap at 60 code points, trim again (Rule 48). */
export function normaliseDisplayName(raw) {
  if (typeof raw !== 'string') return '';
  return capCodePoints(raw.replace(/\p{Cc}/gu, '').trim(), NAME_MAX).trim();
}

/** "<label>'s household", the label cut so the whole name is at most 60 code points (Interfaces). */
export function householdNameFor({ displayName, email }) {
  const suffix = "'s household";
  const label = displayName || email;
  return capCodePoints(label, NAME_MAX - codePointLength(suffix)) + suffix;
}

/**
 * Sign-up problems in form order (ux.md J3, Rule 80). The browser and the server use the same list.
 * @param {{email?: unknown, password?: unknown, agreeTerms?: unknown}} v
 * @returns {Array<{field: string, code: string, params?: object}>}
 */
export function signupProblems({ email, password, agreeTerms }) {
  const out = [];
  const e = emailProblem(email);
  if (e) out.push({ field: 'email', code: e });
  const p = passwordProblem(password);
  if (p) out.push(p.code === 'too_short' ? { field: 'password', code: p.code, params: { length: p.length } } : { field: 'password', code: p.code });
  if (agreeTerms !== true) out.push({ field: 'terms', code: 'required' });
  return out;
}

/**
 * Reset form problems (ux.md J5.6, design.md API POST /api/password/reset).
 * @param {{password?: unknown, confirm?: unknown}} v
 */
export function resetProblems({ password, confirm }) {
  const out = [];
  const p = passwordProblem(password);
  if (p) out.push(p.code === 'too_short' ? { field: 'password', code: p.code, params: { length: p.length } } : { field: 'password', code: p.code });
  if (password !== confirm) out.push({ field: 'confirm', code: 'password_mismatch' });
  return out;
}
