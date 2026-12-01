// Multi-step writes run in BEGIN IMMEDIATE ... COMMIT, rolled back on error (design.md Rule 95).

/**
 * @template T
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {() => T} fn synchronous work
 * @returns {T}
 */
export function transaction(db, fn) {
  // Nested call (for example a stub billing event delivered inside account deletion, Rule 46): join the outer one.
  if (db.isTransaction) return fn();
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
