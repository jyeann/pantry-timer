// households, memberships and the subscription a plan is derived from (design.md Data model, Rules 39, 66).

const INSERT_HOUSEHOLD = 'INSERT INTO households (name, created_at) VALUES (?, ?)';
const INSERT_MEMBERSHIP = 'INSERT INTO memberships (user_id, household_id, role, joined_at) VALUES (?, ?, ?, ?)';
const MEMBERSHIP = `SELECT m.household_id, m.role, h.name,
  (SELECT count(*) FROM memberships x WHERE x.household_id = m.household_id) AS member_count,
  s.status, s.cancel_at_period_end, s.current_period_end
  FROM memberships m JOIN households h ON h.id = m.household_id
  LEFT JOIN subscriptions s ON s.household_id = m.household_id
  WHERE m.user_id = ?`;
const BUMP_VERSION = 'UPDATE households SET version = version + 1 WHERE id = ?';
const MEMBERS = `SELECT m.user_id, m.role, m.joined_at, u.email, u.display_name
  FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.household_id = ? ORDER BY m.joined_at, m.user_id`;
const MEMBER_IN = 'SELECT user_id, role FROM memberships WHERE household_id = ? AND user_id = ?';
const DELETE_MEMBERSHIP = 'DELETE FROM memberships WHERE household_id = ? AND user_id = ?';
const SET_ROLE = 'UPDATE memberships SET role = ? WHERE household_id = ? AND user_id = ?';
const HOUSEHOLD = `SELECT h.id, h.name, h.orphaned_at,
  (SELECT count(*) FROM memberships x WHERE x.household_id = h.id) AS member_count,
  s.status, s.cancel_at_period_end, s.current_period_end
  FROM households h LEFT JOIN subscriptions s ON s.household_id = h.id WHERE h.id = ?`;
const OWNER = "SELECT u.id, u.email, u.display_name FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.household_id = ? AND m.role = 'owner'";
const SET_ORPHANED = 'UPDATE households SET orphaned_at = ? WHERE id = ?';

const toSub = (r) => (r.status ? { status: r.status, cancelAtPeriodEnd: r.cancel_at_period_end === 1, currentPeriodEnd: r.current_period_end } : null);

/** @param {import('node:sqlite').DatabaseSync} db */
export function createHouseholdRepo(db) {
  const insertHousehold = db.prepare(INSERT_HOUSEHOLD);
  const insertMembership = db.prepare(INSERT_MEMBERSHIP);
  const membership = db.prepare(MEMBERSHIP);
  const bump = db.prepare(BUMP_VERSION);
  const members = db.prepare(MEMBERS);
  const memberIn = db.prepare(MEMBER_IN);
  const deleteMembership = db.prepare(DELETE_MEMBERSHIP);
  const setRole = db.prepare(SET_ROLE);
  const household = db.prepare(HOUSEHOLD);
  const owner = db.prepare(OWNER);
  const setOrphaned = db.prepare(SET_ORPHANED);
  return {
    /** Members in joined order (then user id), Rule 46's "longest-standing" order. */
    members: (householdId) => members.all(householdId),
    /** The membership of `userId` in this household only, or null (Rule 41). */
    memberIn: (householdId, userId) => memberIn.get(householdId, userId) ?? null,
    removeMember: (householdId, userId) => { deleteMembership.run(householdId, userId); },
    setRole: (householdId, userId, role) => { setRole.run(role, householdId, userId); },
    setOrphaned: (householdId, nowIso) => { setOrphaned.run(nowIso, householdId); },
    /** @returns {{id: number, name: string, orphanedAt: string | null, memberCount: number, subscription: object | null} | null} */
    byId(householdId) {
      const r = household.get(householdId);
      return r ? { id: r.id, name: r.name, orphanedAt: r.orphaned_at, memberCount: r.member_count, subscription: toSub(r) } : null;
    },
    /** The owner's user row (id, email, display_name), or null for an orphaned household. */
    ownerOf: (householdId) => owner.get(householdId) ?? null,
    /** @returns {number} household id */
    insert: (name, nowIso) => Number(insertHousehold.run(name, nowIso).lastInsertRowid),
    addMember: (userId, householdId, role, nowIso) => { insertMembership.run(userId, householdId, role, nowIso); },
    bumpVersion: (householdId) => { bump.run(householdId); },
    /**
     * @returns {{householdId: number, role: 'owner' | 'member', name: string, memberCount: number,
     *   subscription: {status: string, cancelAtPeriodEnd: boolean, currentPeriodEnd: string} | null} | null}
     */
    membershipOf(userId) {
      const r = membership.get(userId);
      if (!r) return null;
      return {
        householdId: r.household_id,
        role: r.role,
        name: r.name,
        memberCount: r.member_count,
        subscription: toSub(r),
      };
    },
  };
}
