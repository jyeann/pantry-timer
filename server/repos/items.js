// items table (design.md Data model items, Rules 41, 42, 43). Every query is filtered by household_id in SQL
// (Rule 41) and is a constant prepared statement (Rule 95).

const COLUMNS = `i.id, i.name, i.expiry, i.deleted_at, u.id AS adder_id, u.display_name AS adder_name, u.email AS adder_email
  FROM items i LEFT JOIN users u ON u.id = i.added_by_user_id`;
const LIST = `SELECT ${COLUMNS} WHERE i.household_id = ? AND i.deleted_at IS NULL ORDER BY i.expiry, i.id`;
const FIND = `SELECT ${COLUMNS} WHERE i.household_id = ? AND i.id = ?`;
const COUNT = 'SELECT count(*) AS n FROM items WHERE household_id = ? AND deleted_at IS NULL';
const INSERT = 'INSERT INTO items (household_id, name, expiry, added_by_user_id, created_at, updated_at, updated_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)';
const UPDATE = 'UPDATE items SET name = ?, expiry = ?, updated_at = ?, updated_by_user_id = ? WHERE household_id = ? AND id = ? AND deleted_at IS NULL';
const SOFT_DELETE = 'UPDATE items SET deleted_at = ?, deleted_by_user_id = ? WHERE household_id = ? AND id = ? AND deleted_at IS NULL';
const VERSION = 'SELECT version FROM households WHERE id = ?';

/**
 * @typedef {{id: number, name: string, expiry: string, deletedAt: string | null,
 *   adder: {displayName: string, email: string} | null}} ItemRow
 */

/** @returns {ItemRow} */
function toRow(r) {
  return {
    id: r.id,
    name: r.name,
    expiry: r.expiry,
    deletedAt: r.deleted_at,
    adder: r.adder_id === null ? null : { displayName: r.adder_name, email: r.adder_email },
  };
}

/** @param {import('node:sqlite').DatabaseSync} db */
export function createItemRepo(db) {
  const list = db.prepare(LIST);
  const find = db.prepare(FIND);
  const count = db.prepare(COUNT);
  const insert = db.prepare(INSERT);
  const update = db.prepare(UPDATE);
  const softDelete = db.prepare(SOFT_DELETE);
  const version = db.prepare(VERSION);
  return {
    /** Live items in sortItems order (expiry, then id). @returns {ItemRow[]} */
    list: (householdId) => list.all(householdId).map(toRow),
    /** One item of this household, live or soft-deleted, or null (foreign and unknown ids look the same). */
    find(householdId, id) {
      const r = find.get(householdId, id);
      return r ? toRow(r) : null;
    },
    count: (householdId) => count.get(householdId).n,
    /** @returns {number} new id */
    insert({ householdId, name, expiry, userId, nowIso }) {
      return Number(insert.run(householdId, name, expiry, userId, nowIso, nowIso, userId).lastInsertRowid);
    },
    update({ householdId, id, name, expiry, userId, nowIso }) {
      return update.run(name, expiry, nowIso, userId, householdId, id).changes === 1;
    },
    softDelete({ householdId, id, userId, nowIso }) {
      return softDelete.run(nowIso, userId, householdId, id).changes === 1;
    },
    version: (householdId) => version.get(householdId).version,
  };
}
