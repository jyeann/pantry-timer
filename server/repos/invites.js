// invites table (design.md Data model, Rules 41, 65). Every query is filtered by household_id except the
// lookups by code or token hash, which a holder of the code may make (Rule 59). Constant statements only (Rule 95).

const INSERT_EMAIL = "INSERT INTO invites (household_id, kind, token_hash, email, created_by_user_id, created_at, expires_at) VALUES (?, 'email', ?, ?, ?, ?, ?)";
const INSERT_LINK = "INSERT INTO invites (household_id, kind, code, created_by_user_id, created_at, expires_at) VALUES (?, 'link', ?, ?, ?, ?)";
const BY_CODE = "SELECT * FROM invites WHERE kind = 'link' AND code = ?";
const BY_TOKEN = "SELECT * FROM invites WHERE kind = 'email' AND token_hash = ?";
const LIVE_EMAIL = "SELECT id, email, expires_at FROM invites WHERE household_id = ? AND kind = 'email' AND cancelled_at IS NULL AND used_at IS NULL AND expires_at > ? ORDER BY created_at, id";
const LIVE_LINK = "SELECT code, expires_at FROM invites WHERE household_id = ? AND kind = 'link' AND cancelled_at IS NULL AND expires_at > ?";
const CANCEL_LINKS = "UPDATE invites SET cancelled_at = ? WHERE household_id = ? AND kind = 'link' AND cancelled_at IS NULL";
const CANCEL_EMAIL_TO = "UPDATE invites SET cancelled_at = ? WHERE household_id = ? AND kind = 'email' AND email = ? AND cancelled_at IS NULL AND used_at IS NULL";
const CANCEL_ONE = "UPDATE invites SET cancelled_at = ? WHERE id = ? AND household_id = ? AND kind = 'email' AND cancelled_at IS NULL AND used_at IS NULL AND expires_at > ?";
const CANCEL_ALL = 'UPDATE invites SET cancelled_at = ? WHERE household_id = ? AND cancelled_at IS NULL AND used_at IS NULL';
const MARK_USED = 'UPDATE invites SET used_at = ?, used_by_user_id = ? WHERE id = ?';

/** @param {import('node:sqlite').DatabaseSync} db */
export function createInviteRepo(db) {
  const s = {
    insertEmail: db.prepare(INSERT_EMAIL),
    insertLink: db.prepare(INSERT_LINK),
    byCode: db.prepare(BY_CODE),
    byToken: db.prepare(BY_TOKEN),
    liveEmail: db.prepare(LIVE_EMAIL),
    liveLink: db.prepare(LIVE_LINK),
    cancelLinks: db.prepare(CANCEL_LINKS),
    cancelEmailTo: db.prepare(CANCEL_EMAIL_TO),
    cancelOne: db.prepare(CANCEL_ONE),
    cancelAll: db.prepare(CANCEL_ALL),
    markUsed: db.prepare(MARK_USED),
  };
  return {
    /** @returns {number} invite id */
    insertEmail({ householdId, tokenHash, email, userId, nowIso, expiresAt }) {
      return Number(s.insertEmail.run(householdId, tokenHash, email, userId, nowIso, expiresAt).lastInsertRowid);
    },
    insertLink({ householdId, code, userId, nowIso, expiresAt }) {
      s.insertLink.run(householdId, code, userId, nowIso, expiresAt);
    },
    byCode: (code) => s.byCode.get(code) ?? null,
    byTokenHash: (hash) => s.byToken.get(hash) ?? null,
    liveEmail: (householdId, nowIso) => s.liveEmail.all(householdId, nowIso),
    liveLink: (householdId, nowIso) => s.liveLink.get(householdId, nowIso) ?? null,
    /** @returns {number} links cancelled */
    cancelLinks: (householdId, nowIso) => Number(s.cancelLinks.run(nowIso, householdId).changes),
    cancelEmailTo: (householdId, email, nowIso) => Number(s.cancelEmailTo.run(nowIso, householdId, email).changes),
    /** @returns {boolean} false when no live emailed invite with this id is in the household */
    cancelOne: (householdId, id, nowIso) => Number(s.cancelOne.run(nowIso, id, householdId, nowIso).changes) === 1,
    cancelAll: (householdId, nowIso) => Number(s.cancelAll.run(nowIso, householdId).changes),
    markUsed: (id, userId, nowIso) => { s.markUsed.run(nowIso, userId, id); },
  };
}
