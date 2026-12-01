// One-time tokens (design.md Auth and sessions "Tokens", Rule 58). Only SHA-256 is stored.
import { toIso } from '../clock.js';
import { hashToken, newToken } from './sessions.js';

export const RESET_TTL_MS = 60 * 60 * 1000;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const VOID_OLDER = "UPDATE tokens SET used_at = ? WHERE user_id = ? AND purpose = 'password_reset' AND used_at IS NULL";
const INSERT = "INSERT INTO tokens (token_hash, purpose, user_id, created_at, expires_at) VALUES (?, 'password_reset', ?, ?, ?)";
const FIND = "SELECT user_id FROM tokens WHERE token_hash = ? AND purpose = 'password_reset' AND used_at IS NULL AND expires_at > ?";
const MARK_USED = 'UPDATE tokens SET used_at = ? WHERE token_hash = ?';

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowMs: () => number}}} deps
 */
export function createTokenStore({ db, clock }) {
  const voidOlder = db.prepare(VOID_OLDER);
  const insert = db.prepare(INSERT);
  const find = db.prepare(FIND);
  const markUsed = db.prepare(MARK_USED);

  return {
    /** New reset token; older unused ones of the user are voided (Rule 58). Caller wraps in a transaction. */
    issueReset(userId) {
      const now = clock.nowMs();
      voidOlder.run(toIso(now), userId);
      const token = newToken();
      insert.run(hashToken(token), userId, toIso(now), toIso(now + RESET_TTL_MS));
      return token;
    },
    /** Valid while used_at IS NULL AND expires_at > now. @returns {{userId: number, tokenHash: Buffer} | null} */
    findReset(token) {
      if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
      const tokenHash = hashToken(token);
      const row = find.get(tokenHash, toIso(clock.nowMs()));
      return row ? { userId: row.user_id, tokenHash } : null;
    },
    markUsed(tokenHash) {
      markUsed.run(toIso(clock.nowMs()), tokenHash);
    },
  };
}
