// Test-only routes (design.md API "Test only", Rules 34, 96). Registered only when PT_ENV=test.
import { HttpError } from './respond.js';
import { transaction } from '../repos/tx.js';
import { isValidIsoDate } from '../../src/dates.js';
import { normaliseEmail } from '../../src/shared/validate.js';

const FIND_MEMBER = 'SELECT m.user_id, m.household_id FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.email = ?';
const INSERT_ITEM = 'INSERT INTO items (household_id, name, expiry, added_by_user_id, created_at, updated_at, updated_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)';
const BUMP_VERSION = 'UPDATE households SET version = version + 1 WHERE id = ?';
const COUNT_ITEMS = 'SELECT count(*) AS n FROM items WHERE household_id = ?';

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{clock: ReturnType<import('../clock.js').createClock>, db: import('node:sqlite').DatabaseSync}} deps
 */
export function registerTestRoutes(router, { clock, db }) {
  // POST /__test/clock {iso} | {advanceMs} -> {now}
  router.add('POST', '/__test/clock', ({ body }) => {
    try {
      if (typeof body.iso === 'string') clock.advanceTo(body.iso);
      else if (typeof body.advanceMs === 'number') clock.advanceBy(body.advanceMs);
      else throw new RangeError('iso or advanceMs required');
    } catch (err) {
      if (err instanceof RangeError) throw new HttpError(400, 'bad_request');
      throw err;
    }
    return { status: 200, body: { now: clock.nowIso() } };
  });

  const findMember = db.prepare(FIND_MEMBER);
  const insertItem = db.prepare(INSERT_ITEM);
  const bump = db.prepare(BUMP_VERSION);
  const countItems = db.prepare(COUNT_ITEMS);

  // POST /__test/seed-items {email, count, expiry} -> 201 {ids}. Names are "Seed item N", counted per household.
  router.add('POST', '/__test/seed-items', ({ body }) => {
    const { count, expiry } = body;
    if (!Number.isInteger(count) || count < 1 || count > 1000 || !isValidIsoDate(expiry)) throw new HttpError(400, 'bad_request');
    const member = findMember.get(normaliseEmail(body.email));
    if (!member) throw new HttpError(404, 'not_found');
    const ids = transaction(db, () => {
      const at = clock.nowIso();
      const start = countItems.get(member.household_id).n;
      const out = [];
      for (let i = 1; i <= count; i += 1) {
        out.push(Number(insertItem.run(member.household_id, `Seed item ${start + i}`, expiry, member.user_id, at, at, member.user_id).lastInsertRowid));
      }
      bump.run(member.household_id);
      return out;
    });
    return { status: 201, body: { ids } };
  });
}
