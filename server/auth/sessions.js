// Sessions (design.md Auth and sessions, Rules 52, 53, 55, 102). The cookie holds a random token; the database
// stores only its SHA-256. All time comes from the injected clock (Rule 34).
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { toIso } from '../clock.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_MS = 30 * DAY_MS;
export const ABSOLUTE_MS = 90 * DAY_MS;
export const REFRESH_MS = 60 * 60 * 1000;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const INSERT = 'INSERT INTO sessions (token_hash, user_id, csrf_token, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)';
const SELECT = 'SELECT user_id, csrf_token, created_at, last_seen_at, expires_at FROM sessions WHERE token_hash = ?';
const DELETE_ONE = 'DELETE FROM sessions WHERE token_hash = ?';
const DELETE_USER = 'DELETE FROM sessions WHERE user_id = ?';
const PURGE = 'DELETE FROM sessions WHERE expires_at <= ? OR created_at <= ?';
const REFRESH = 'UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?';

export const hashToken = (token) => createHash('sha256').update(token).digest();
export const newToken = () => randomBytes(32).toString('base64url');

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowMs: () => number}}} deps
 */
export function createSessionStore({ db, clock }) {
  const insert = db.prepare(INSERT);
  const select = db.prepare(SELECT);
  const deleteOne = db.prepare(DELETE_ONE);
  const deleteUser = db.prepare(DELETE_USER);
  const refresh = db.prepare(REFRESH);
  const purge = db.prepare(PURGE);

  function slide(tokenHash, nowMs) {
    refresh.run(toIso(nowMs), toIso(nowMs + SESSION_MS), tokenHash);
  }

  return {
    /** New session for a user (Rule 53). @returns {{token: string, csrfToken: string}} */
    create(userId) {
      const token = newToken();
      const csrfToken = newToken();
      const now = clock.nowMs();
      insert.run(hashToken(token), userId, csrfToken, toIso(now), toIso(now), toIso(now + SESSION_MS));
      return { token, csrfToken };
    },

    /**
     * Valid session for a cookie value, or null. Expired (Rule 52) or older than 90 days (Rule 102) rows are deleted.
     * Use slides the window when the last refresh is more than an hour old.
     * @returns {{userId: number, csrfToken: string, tokenHash: Buffer, refreshed: boolean} | null}
     */
    lookup(token) {
      if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
      const tokenHash = hashToken(token);
      const row = select.get(tokenHash);
      if (!row) return null;
      const now = clock.nowMs();
      if (Date.parse(row.expires_at) <= now || Date.parse(row.created_at) + ABSOLUTE_MS <= now) {
        deleteOne.run(tokenHash);
        return null;
      }
      const refreshed = now - Date.parse(row.last_seen_at) > REFRESH_MS;
      if (refreshed) slide(tokenHash, now);
      return { userId: row.user_id, csrfToken: row.csrf_token, tokenHash, refreshed };
    },

    /** Refresh now (design.md Rule 63 uses this after a clock jump). */
    touch(token) {
      if (typeof token === 'string' && TOKEN_RE.test(token)) slide(hashToken(token), clock.nowMs());
    },

    remove(token) {
      if (typeof token === 'string' && TOKEN_RE.test(token)) deleteOne.run(hashToken(token));
    },

    /** @returns {number} rows deleted */
    removeAllForUser(userId) {
      return Number(deleteUser.run(userId).changes);
    },

    /** Delete expired sessions (Rule 52) and those past the 90 day absolute cap (Rule 102). */
    purgeDead() {
      const now = clock.nowMs();
      purge.run(toIso(now), toIso(now - ABSOLUTE_MS));
    },

    /** Rule 55 step 4: X-CSRF-Token equals the session token, compared in constant time. */
    csrfMatches(session, header) {
      if (typeof header !== 'string') return false;
      const a = Buffer.from(header);
      const b = Buffer.from(session.csrfToken);
      return a.length === b.length && timingSafeEqual(a, b);
    },
  };
}
