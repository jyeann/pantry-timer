// Export (design.md Rules 91, 92; ux.md J19). CSV per RFC 4180 with a formula guard; JSON without the guard.
import { todayInZone } from '../../src/shared/zone.js';
import { FORMER_MEMBER } from '../../src/shared/copy.js';

const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** Rule 91: a leading ' for formula starts, then quotes around , " CR LF with " doubled. */
export function csvCell(v) {
  let s = String(v);
  if (FORMULA_START.test(s)) s = `'${s}`;
  return NEEDS_QUOTES.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Rule 91: CRLF after every line, no BOM. @param {string[][]} rows */
export function toCsv(rows) {
  return rows.map((r) => `${r.map(csvCell).join(',')}\r\n`).join('');
}

/** Rule 92: lower-case, runs of non [a-z0-9] become '-', trimmed, at most 40, 'household' if empty. */
export function exportSlug(name) {
  const s = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return s || 'household';
}

export function exportFileName(householdName, isoDate, ext) {
  return `pantry-timer-${exportSlug(householdName)}-${isoDate}.${ext}`;
}

/** Rows for both formats from ServerItems in sortItems order (Rule 44 labels; null -> a former member). */
export function exportRows(items) {
  return items.map((i) => ({ name: i.name, expiry_date: i.expiry, added_by: i.addedBy ?? FORMER_MEMBER }));
}

/**
 * @param {{items: ReturnType<typeof import('./items.js').createItemService>, users: {byId: Function},
 *   clock: {now: () => Date}}} deps
 */
export function createExportService({ items, users, clock }) {
  function prepare(userId, ext) {
    const { body } = items.list(userId);
    const user = users.byId(userId);
    const date = todayInZone(clock.now(), user.time_zone);
    return { rows: exportRows(body.items), filename: exportFileName(body.household.name, date, ext) };
  }
  return {
    csv(userId) {
      const { rows, filename } = prepare(userId, 'csv');
      const text = toCsv([['name', 'expiry_date', 'added_by'], ...rows.map((r) => [r.name, r.expiry_date, r.added_by])]);
      return { filename, text };
    },
    json(userId) {
      const { rows, filename } = prepare(userId, 'json');
      return { filename, text: JSON.stringify(rows) };
    },
  };
}
