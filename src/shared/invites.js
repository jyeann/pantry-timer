// Invite code and token formats (design.md Rule 65, ADR-0007). Pure: no DOM, no clock.

/** A-H, J-N, P-Z: no I or O, so a code read aloud is not mistaken for 1 or 0. */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const LINK_CODE_RE = /^[A-HJ-NP-Z]{4}-[0-9]{4}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** A shared-link code like ABCD-1234. */
export const isLinkCode = (v) => typeof v === 'string' && LINK_CODE_RE.test(v);

/** An emailed-invite token: 32 random bytes as base64url (43 characters). */
export const isInviteToken = (v) => typeof v === 'string' && TOKEN_RE.test(v);

/** "ABCD-1234" -> "A B C D - 1 2 3 4": the code's accessible name (Rule 65, ux.md J10.2). */
export const spellCode = (code) => String(code).split('').join(' ');
