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

/** @param {import('node:sqlite').DatabaseSync} db */
export function createHouseholdRepo(db) {
  const insertHousehold = db.prepare(INSERT_HOUSEHOLD);
  const insertMembership = db.prepare(INSERT_MEMBERSHIP);
  const membership = db.prepare(MEMBERSHIP);
  const bump = db.prepare(BUMP_VERSION);
  return {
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
        subscription: r.status ? { status: r.status, cancelAtPeriodEnd: r.cancel_at_period_end === 1, currentPeriodEnd: r.current_period_end } : null,
      };
    },
  };
}
