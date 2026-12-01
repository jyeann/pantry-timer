// Pure units for run 5: import plan, sync summary, CSV export, file names, reminder mail (design.md Interfaces,
// Rules 76, 79, 88, 90, 91, 92; ux.md J8.3, J9, J16, J19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importPlan } from '../src/shared/import-plan.js';
import { syncSummary, diffLists } from '../src/shared/sync-summary.js';
import { csvCell, toCsv, exportSlug, exportFileName, exportRows } from '../server/services/export.js';
import { reminderMessage } from '../server/mail/templates.js';
import { IMPORT, SETTINGS } from '../src/shared/copy.js';

const local = (id, name, expiry) => ({ id, name, expiry });

test('importPlan takes every item when they fit, in sortItems order', () => {
  const r = importPlan({ plan: 'free', serverCount: 0, localItems: [local(1, 'Milk', '2026-06-18'), local(2, 'Ham', '2026-06-14')] });
  assert.equal(r.fit, 2);
  assert.deepEqual(r.items.map((i) => i.name), ['Ham', 'Milk']);
});

test('importPlan on Free with 29 server items fits only the first by date', () => {
  const r = importPlan({ plan: 'free', serverCount: 29, localItems: [local(1, 'Milk', '2026-06-18'), local(2, 'Ham', '2026-06-14')] });
  assert.equal(r.fit, 1);
  assert.deepEqual(r.items.map((i) => i.name), ['Ham']);
});

test('importPlan fits nothing when the server is over the limit, and the household plan allows 1000', () => {
  assert.equal(importPlan({ plan: 'free', serverCount: 31, localItems: [local(1, 'A', '2026-06-18')] }).fit, 0);
  assert.equal(importPlan({ plan: 'household', serverCount: 999, localItems: [local(1, 'A', '2026-06-18'), local(2, 'B', '2026-06-18')] }).fit, 1);
});

test('import panel copy follows the plural rule (ux.md J8.3)', () => {
  assert.equal(IMPORT.importButton(1), 'Import 1 item');
  assert.equal(IMPORT.importButton(2), 'Import 2 items');
  assert.equal(IMPORT.body(2, "Ana's household"), "This browser has 2 items from the earlier Pantry Timer. Add them to Ana's household?");
  assert.equal(IMPORT.overLimit(29, 1, 2), 'Your Free plan holds 30 items. You have 29; only 1 of these 2 fit. Import the first 1 by date, or upgrade to Household.');
  assert.equal(IMPORT.done(1), 'Imported 1 item.');
});

test('diffLists reports items added, removed and changed by others', () => {
  const before = [{ id: 1, name: 'Milk', expiry: '2026-06-18', addedBy: 'Ana' }, { id: 2, name: 'Ham', expiry: '2026-06-18', addedBy: 'Ana' }];
  const after = [{ id: 1, name: 'Milk', expiry: '2026-06-19', addedBy: 'Ana' }, { id: 3, name: 'Soup', expiry: '2026-06-17', addedBy: 'Sam' }];
  assert.deepEqual(diffLists(before, after), [
    { kind: 'added', by: 'Sam' }, { kind: 'removed' }, { kind: 'changed' },
  ]);
  assert.deepEqual(diffLists(after, after), []);
});

test('syncSummary batches changes into one sentence', () => {
  assert.equal(syncSummary([{ kind: 'added', by: 'Sam' }, { kind: 'added', by: 'Sam' }]), 'List updated: 2 items added by Sam.');
  assert.equal(syncSummary([{ kind: 'added', by: 'Sam' }, { kind: 'added', by: null }]), 'List updated: 2 items added.');
  assert.equal(syncSummary([{ kind: 'removed' }, { kind: 'changed' }, { kind: 'changed' }]), 'List updated: 1 item removed, 2 items changed.');
  assert.equal(syncSummary([]), '');
});

test('csvCell guards formulas and quotes separators (Rule 91)', () => {
  assert.equal(csvCell('Milk'), 'Milk');
  for (const c of ['=', '+', '-', '@', '\t', '\r']) assert.equal(csvCell(`${c}x`)[0] === '"' ? csvCell(`${c}x`)[1] : csvCell(`${c}x`)[0], "'");
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('line\nbreak'), '"line\nbreak"');
  assert.equal(csvCell(''), '');
});

test('toCsv joins rows with CRLF and has no BOM', () => {
  const out = toCsv([['name', 'expiry_date'], ['Milk', '2026-06-18']]);
  assert.equal(out, 'name,expiry_date\r\nMilk,2026-06-18\r\n');
  assert.notEqual(out.charCodeAt(0), 0xfeff);
});

test('exportSlug lower-cases, collapses non-alphanumerics, trims, caps at 40 and falls back to household', () => {
  assert.equal(exportSlug("Ana's household"), 'ana-s-household');
  assert.equal(exportSlug('  ¡Ünïcode!  '), 'n-code');
  assert.equal(exportSlug('🍞🍞'), 'household');
  assert.equal(exportSlug('a'.repeat(50)).length, 40);
  assert.equal(exportSlug(`${'a'.repeat(39)} b`), 'a'.repeat(39));
  assert.equal(exportFileName("Ana's household", '2026-06-15', 'csv'), 'pantry-timer-ana-s-household-2026-06-15.csv');
});

test('exportRows labels former members', () => {
  const rows = exportRows([{ name: 'Milk', expiry: '2026-06-18', addedBy: null }, { name: 'Ham', expiry: '2026-06-19', addedBy: 'Ana' }]);
  assert.deepEqual(rows, [
    { name: 'Milk', expiry_date: '2026-06-18', added_by: 'a former member' },
    { name: 'Ham', expiry_date: '2026-06-19', added_by: 'Ana' },
  ]);
});

test('reminderMessage lists due items, ends with the unsubscribe link and records List-Unsubscribe (Rule 90)', () => {
  const m = reminderMessage({ to: 'ana@test.local', lines: ['Milk, 2 days left', 'Ham, Expired'], token: 't'.repeat(43) });
  assert.equal(m.kind, 'reminder');
  assert.equal(m.subject, 'Eat first today: 2 items');
  assert.match(m.text, /^Milk, 2 days left$/m);
  assert.equal(m.links.at(-1).text, 'Turn off these reminders');
  assert.equal(m.links.at(-1).href, `/reminders/off?token=${'t'.repeat(43)}`);
  assert.equal(m.headers['List-Unsubscribe'], `</reminders/off?token=${'t'.repeat(43)}>`);
  assert.equal(reminderMessage({ to: 'a@b.c', lines: ['X, 1 day left'], token: 't'.repeat(43) }).subject, 'Eat first today: 1 item');
});

test('settings copy for the window and reminders (ux.md J17, J18)', () => {
  assert.equal(SETTINGS.windowSaved(5), 'Saved. Items with 5 days or fewer now show Eat first.');
  assert.equal(SETTINGS.sentAt('America/New_York'), 'Sent at 08:00 your time (America/New_York).');
  assert.equal(SETTINGS.remindersOffFor('sam@test.local'), 'Reminders are off for sam@test.local. You can turn them back on in Settings.');
  assert.equal(SETTINGS.jobRan(1), 'Reminder job ran: 1 email written.');
  assert.equal(SETTINGS.jobRan(0), 'Reminder job ran: 0 emails written.');
});
