// product_names cache (design.md Data model, Rule 110, ADR-0011). Shared by every household; holds only the lookup key,
// the cleaned name (NULL = unknown) and two instants from the injected clock. Constant statements only (Rule 95).
import { parseInstant, toIso } from '../clock.js';
import { LOOKUP } from '../services/lookup.js';

const DAY_MS = 86_400_000;

const GET = 'SELECT name FROM product_names WHERE code = ? AND expires_at > ?';
const PUT = `INSERT INTO product_names (code, name, fetched_at, expires_at) VALUES (?, ?, ?, ?)
  ON CONFLICT (code) DO UPDATE SET name = excluded.name, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at`;
const DELETE_EXPIRED = 'DELETE FROM product_names WHERE expires_at <= ?';
const COUNT = 'SELECT count(*) AS n FROM product_names';
const DELETE_OLDEST = 'DELETE FROM product_names WHERE code IN (SELECT code FROM product_names ORDER BY fetched_at, code LIMIT ?)';

/**
 * The row to cache for an upstream outcome, or null when nothing is stored (Rule 110: found 30 days, unknown 1 day as
 * name NULL, failures never).
 * @param {string} code lookup key
 * @param {{outcome: 'found', name: string} | {outcome: 'unknown'} | {outcome: 'failed'}} result
 * @param {string} nowIso injected clock
 * @returns {{code: string, name: string | null, fetchedIso: string, expiresIso: string} | null}
 */
export function cacheRowFor(code, result, nowIso) {
  const now = parseInstant(nowIso);
  if (result.outcome === 'found') return { code, name: result.name, fetchedIso: nowIso, expiresIso: toIso(now + LOOKUP.FOUND_TTL_DAYS * DAY_MS) };
  if (result.outcome === 'unknown') return { code, name: null, fetchedIso: nowIso, expiresIso: toIso(now + LOOKUP.UNKNOWN_TTL_DAYS * DAY_MS) };
  return null;
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{log?: {error: (err: unknown) => void}, maxRows?: number}} [options]
 */
export function createProductNameRepo(db, { log, maxRows = LOOKUP.CACHE_MAX_ROWS } = {}) {
  const get = db.prepare(GET);
  const put = db.prepare(PUT);
  const deleteExpired = db.prepare(DELETE_EXPIRED);
  const count = db.prepare(COUNT);
  const deleteOldest = db.prepare(DELETE_OLDEST);
  const size = () => count.get().n;
  return {
    /** Live row only (expires_at > now). @returns {{name: string | null} | null} name null = cached unknown */
    get(code, nowIso) {
      const r = get.get(code, nowIso);
      return r ? { name: r.name } : null;
    },
    /**
     * Upsert. A failed write (busy database, CHECK) is reported to the logger and ignored: the lookup still answers
     * (design.md Failure modes). @returns {boolean} stored
     */
    put({ code, name, fetchedIso, expiresIso }) {
      try {
        put.run(code, name, fetchedIso, expiresIso);
        return true;
      } catch (err) {
        log?.error(err);
        return false;
      }
    },
    /** Rule 110: expired rows first, then the oldest by fetched_at, code down to the cap. @returns {number} rows deleted */
    purge(nowIso) {
      let deleted = Number(deleteExpired.run(nowIso).changes);
      const over = size() - maxRows;
      if (over > 0) deleted += Number(deleteOldest.run(over).changes);
      return deleted;
    },
    size,
  };
}
