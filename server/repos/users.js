// users table (design.md Data model). Prepared constant statements only (Rule 95).

const BY_EMAIL = 'SELECT id, email, password_hash, display_name, time_zone, eat_first_days, reminders_on, former_household_name, former_reason FROM users WHERE email = ?';
const BY_ID = 'SELECT id, email, password_hash, display_name, time_zone, eat_first_days, reminders_on, former_household_name, former_reason FROM users WHERE id = ?';
const INSERT = 'INSERT INTO users (email, password_hash, display_name, time_zone, created_at, password_changed_at) VALUES (?, ?, ?, ?, ?, ?)';
const SET_PASSWORD = 'UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?';
const SET_ZONE = 'UPDATE users SET time_zone = ? WHERE id = ?';
const SET_FORMER = 'UPDATE users SET former_household_name = ?, former_reason = ? WHERE id = ?';

/** @param {import('node:sqlite').DatabaseSync} db */
export function createUserRepo(db) {
  const byEmail = db.prepare(BY_EMAIL);
  const byId = db.prepare(BY_ID);
  const insert = db.prepare(INSERT);
  const setPassword = db.prepare(SET_PASSWORD);
  const setZone = db.prepare(SET_ZONE);
  const setFormer = db.prepare(SET_FORMER);
  return {
    byEmail: (email) => byEmail.get(email) ?? null,
    byId: (id) => byId.get(id) ?? null,
    /** @returns {number} new user id */
    insert({ email, passwordHash, displayName, timeZone, nowIso }) {
      return Number(insert.run(email, passwordHash, displayName, timeZone, nowIso, nowIso).lastInsertRowid);
    },
    setPassword: (id, passwordHash, nowIso) => { setPassword.run(passwordHash, nowIso, id); },
    setTimeZone: (id, tz) => { setZone.run(tz, id); },
    /** The household a user was removed from or left (Rule 39 /no-household); null clears it. */
    setFormer: (id, name, reason) => { setFormer.run(name, reason, id); },
  };
}
