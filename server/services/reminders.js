// Daily reminder digest (design.md Rules 87 to 90; ux.md J16, J17).
import { createItemRepo } from '../repos/items.js';
import { reminderMessage } from '../mail/templates.js';
import { todayInZone } from '../../src/shared/zone.js';
import { effectivePlan } from '../../src/shared/plans.js';
import { statusForWindow } from '../../src/shared/eat-first.js';
import { daysBetween } from '../../src/dates.js';

// Rule 87: members with reminders on; the plan and due items are checked per user below.
const CANDIDATES = `SELECT u.id, u.email, u.time_zone, u.eat_first_days, m.household_id,
  s.status, s.cancel_at_period_end, s.current_period_end
  FROM users u JOIN memberships m ON m.user_id = u.id
  LEFT JOIN subscriptions s ON s.household_id = m.household_id
  WHERE u.reminders_on = 1 ORDER BY u.id`;
const SENT = 'SELECT 1 AS x FROM reminder_sends WHERE user_id = ? AND local_date = ?';
const INSERT_SENT = 'INSERT INTO reminder_sends (user_id, local_date, sent_at, item_count) VALUES (?, ?, ?, ?)';
const UPSERT_SENT = `INSERT INTO reminder_sends (user_id, local_date, sent_at, item_count) VALUES (?, ?, ?, ?)
  ON CONFLICT (user_id, local_date) DO UPDATE SET sent_at = excluded.sent_at, item_count = excluded.item_count`;
const DELETE_SENT = 'DELETE FROM reminder_sends WHERE user_id = ? AND local_date = ?';

/** Local hour (0 to 23) of `now` in `timeZone`. */
const hourFormats = new Map();
export function localHour(now, timeZone) {
  let fmt = hourFormats.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
    hourFormats.set(timeZone, fmt);
  }
  return Number(fmt.format(now));
}

/**
 * Rule 88: due lines "<name>, <phrase>" in sortItems order.
 * @param {Array<{name: string, expiry: string}>} items live items, already in sortItems order
 * @param {string} today IsoDate in the member's zone
 * @param {number} windowDays
 */
export function dueLines(items, today, windowDays) {
  return dueItems(items, today, windowDays).map((i) => i.line);
}

/** Like dueLines but each entry also carries the item's expiry date (listed on the line after the item line). */
export function dueItems(items, today, windowDays) {
  const out = [];
  for (const i of items) {
    const s = statusForWindow(daysBetween(today, i.expiry), windowDays);
    if (s.eatFirst) out.push({ line: `${i.name}, ${s.phrase}`, expiry: i.expiry });
  }
  return out;
}

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {now: () => Date, nowIso: () => string},
 *   tokens: {issueUnsubscribe: (userId: number) => string}, outbox: {write: (msg: object) => unknown},
 *   origin?: string | (() => string)}} deps origin: absolute origin of the app for the link in the email body
 */
export function createReminderService({ db, clock, tokens, outbox, origin = '' }) {
  const items = createItemRepo(db);
  const candidates = db.prepare(CANDIDATES);
  const sent = db.prepare(SENT);
  const insertSent = db.prepare(INSERT_SENT);
  const upsertSent = db.prepare(UPSERT_SENT);
  const deleteSent = db.prepare(DELETE_SENT);

  /**
   * Rule 89. Scheduled: 08:00 local gate and one send per local date. Forced: no gate, no dedupe, row upserted.
   * @param {{scheduled?: boolean}} [options]
   * @returns {{emailsWritten: number}}
   */
  function run({ scheduled = false } = {}) {
    const now = clock.now();
    const nowIso = clock.nowIso();
    let emailsWritten = 0;
    for (const u of candidates.all()) {
      const sub = u.status ? { status: u.status, cancelAtPeriodEnd: u.cancel_at_period_end === 1, currentPeriodEnd: u.current_period_end } : null;
      if (effectivePlan(sub, nowIso) !== 'household') continue;
      const today = todayInZone(now, u.time_zone);
      if (scheduled && (localHour(now, u.time_zone) < 8 || sent.get(u.id, today))) continue;
      const due = dueItems(items.list(u.household_id), today, u.eat_first_days);
      if (!due.length) continue;
      const lines = due.map((d) => d.line);
      if (scheduled) insertSent.run(u.id, today, nowIso, lines.length);
      else upsertSent.run(u.id, today, nowIso, lines.length);
      try {
        outbox.write(reminderMessage({
          to: u.email, lines, expiries: due.map((d) => d.expiry), token: tokens.issueUnsubscribe(u.id),
          origin: typeof origin === 'function' ? origin() : origin,
        }));
      } catch (err) {
        if (scheduled) deleteSent.run(u.id, today);
        throw err;
      }
      emailsWritten += 1;
    }
    return { emailsWritten };
  }

  return { run };
}
