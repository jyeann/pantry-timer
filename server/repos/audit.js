// audit_log (design.md Rule 45): ids, counts and dates only in `detail`; never names, emails or tokens.

const INSERT = 'INSERT INTO audit_log (at, household_id, actor_user_id, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?)';

/** @param {import('node:sqlite').DatabaseSync} db */
export function createAuditRepo(db) {
  const insert = db.prepare(INSERT);
  return {
    /**
     * @param {string} action
     * @param {{at: string, householdId?: number | null, actorUserId?: number | null, targetType?: string | null,
     *   targetId?: number | null, detail?: Record<string, number | string> | null}} f
     */
    write(action, { at, householdId = null, actorUserId = null, targetType = null, targetId = null, detail = null }) {
      insert.run(at, householdId, actorUserId, action, targetType, targetId, detail ? JSON.stringify(detail) : null);
    },
  };
}
