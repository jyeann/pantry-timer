// Shared pure modules for the list (design.md Interfaces: statusForWindow, todayInZone, localDateOfInstant,
// addCheck, limitSuffix, memberLabel; Rules 5 changed, 44, 67, 70, 71, 72, 88).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusForWindow } from '../src/shared/eat-first.js';
import { todayInZone, localDateOfInstant, isValidTimeZone } from '../src/shared/zone.js';
import { addCheck, limitSuffix, PLANS } from '../src/shared/plans.js';
import { memberLabel } from '../src/shared/people.js';
import { ITEMS, errorMessage, fieldMessage } from '../src/shared/copy.js';

// ---------- eat-first.js ----------

test('statusForWindow keeps the base phrase and expired flag and marks Eat first when days <= window', () => {
  assert.deepEqual(statusForWindow(5, 5), { days: 5, phrase: '5 days left', expired: false, eatFirst: true });
  assert.deepEqual(statusForWindow(6, 5), { days: 6, phrase: '6 days left', expired: false, eatFirst: false });
  assert.equal(statusForWindow(1, 1).eatFirst, true);
  assert.equal(statusForWindow(2, 1).eatFirst, false);
  assert.deepEqual(statusForWindow(-2, 3), { days: -2, phrase: 'expired 2 days ago', expired: true, eatFirst: true });
  assert.equal(statusForWindow(0, 7).phrase, 'expires today');
  assert.equal(statusForWindow(7, 7).eatFirst, true);
});

test('statusForWindow with window 3 agrees with the base default (Rule 5 changed)', () => {
  for (let d = -3; d <= 6; d += 1) assert.equal(statusForWindow(d, 3).eatFirst, d <= 3);
});

test('statusForWindow rejects a window outside 1 to 7 or not an integer with RangeError', () => {
  for (const w of [0, 8, 2.5, -1, '3', null, undefined, Number.NaN]) assert.throws(() => statusForWindow(1, w), RangeError, String(w));
});

// ---------- zone.js ----------

test('todayInZone gives the calendar date of an instant in that zone', () => {
  const now = new Date('2026-06-15T02:30:00.000Z');
  assert.equal(todayInZone(now, 'UTC'), '2026-06-15');
  assert.equal(todayInZone(now, 'America/New_York'), '2026-06-14');
  assert.equal(todayInZone(now, 'Asia/Tokyo'), '2026-06-15');
  assert.equal(todayInZone(new Date('2026-12-31T23:30:00.000Z'), 'Pacific/Kiritimati'), '2027-01-01');
});

test('localDateOfInstant reads an ISO instant string in a zone', () => {
  assert.equal(localDateOfInstant('2026-07-15T16:00:00.000Z', 'America/New_York'), '2026-07-15');
  assert.equal(localDateOfInstant('2026-07-15T03:00:00.000Z', 'America/Los_Angeles'), '2026-07-14');
});

test('isValidTimeZone still accepts real zones and refuses junk', () => {
  assert.equal(isValidTimeZone('Europe/Berlin'), true);
  assert.equal(isValidTimeZone('Not/AZone'), false);
  assert.equal(isValidTimeZone('x'.repeat(65)), false);
});

// ---------- plans.js ----------

test('addCheck allows adds within the plan and reports the room left otherwise (Rule 67)', () => {
  assert.deepEqual(addCheck({ plan: 'free', count: 29, adding: 1 }), { ok: true });
  assert.deepEqual(addCheck({ plan: 'free', count: 30, adding: 1 }), { ok: false, code: 'limit_items', room: 0 });
  assert.deepEqual(addCheck({ plan: 'free', count: 28, adding: 5 }), { ok: false, code: 'limit_items', room: 2 });
  assert.deepEqual(addCheck({ plan: 'free', count: 31, adding: 1 }), { ok: false, code: 'limit_items', room: 0 });
  assert.deepEqual(addCheck({ plan: 'household', count: 999, adding: 1 }), { ok: true });
  assert.deepEqual(addCheck({ plan: 'household', count: 1000, adding: 1 }), { ok: false, code: 'limit_fair_use', room: 0 });
  assert.equal(PLANS.free.items, 30);
});

test('limitSuffix gives " N left on Free." from 25 to 29, the 30 of 30 text at 30, and nothing otherwise (Rule 70)', () => {
  assert.equal(limitSuffix('free', 24), '');
  assert.equal(limitSuffix('free', 25), ' 5 left on Free.');
  assert.equal(limitSuffix('free', 29), ' 1 left on Free.');
  assert.equal(limitSuffix('free', 30), ' You have reached 30 of 30.');
  assert.equal(limitSuffix('free', 31), '');
  assert.equal(limitSuffix('household', 29), '');
});

// ---------- people.js ----------

test('memberLabel prefers the display name, falls back to the email, and names a deleted account (Rule 44)', () => {
  assert.equal(memberLabel({ displayName: 'Ana', email: 'a@x.test' }), 'Ana');
  assert.equal(memberLabel({ displayName: '', email: 'a@x.test' }), 'a@x.test');
  assert.equal(memberLabel(null), 'a former member');
});

// ---------- copy.js: list strings (ux.md J6, J7, J12, Copy) ----------

test('list copy matches ux.md verbatim', () => {
  assert.equal(ITEMS.added('Milk', '3 days left', ''), 'Added Milk, 3 days left.');
  assert.equal(ITEMS.added('A', '3 days left', ' 5 left on Free.'), 'Added A, 3 days left. 5 left on Free.');
  assert.equal(ITEMS.saved('Brown rice', '1 day left'), 'Saved Brown rice, 1 day left.');
  assert.equal(ITEMS.removedToast('Bread'), 'Removed Bread.');
  assert.equal(ITEMS.removedStatus('Bread'), 'Removed Bread. Press Ctrl+Z to undo.');
  assert.equal(ITEMS.restored('Bread'), 'Restored Bread.');
  assert.equal(ITEMS.undo, 'Undo');
  assert.equal(ITEMS.addedBy('Ana'), 'Added by Ana');
  assert.equal(ITEMS.addedBy(null), 'Added by a former member');
  assert.equal(ITEMS.expiryDate('6/18/2026'), 'Expiry date: 6/18/2026');
  assert.equal(ITEMS.edit, 'Edit');
  assert.equal(ITEMS.remove, 'Remove');
  assert.equal(ITEMS.editLabel('Milk'), 'Edit Milk');
  assert.equal(ITEMS.removeLabel('Milk'), 'Remove Milk');
  assert.equal(ITEMS.save, 'Save');
  assert.equal(ITEMS.cancel, 'Cancel');
  assert.equal(ITEMS.expired, 'Expired');
  assert.equal(ITEMS.eatFirst, 'Eat first');
  assert.equal(ITEMS.loading, 'Loading your list...');
  assert.equal(ITEMS.saveFailed('Milk'), 'Milk was not saved. Check your connection and press Try again.');
  assert.equal(ITEMS.readOnly, 'You can view this list. Only the owner can add while the household is on Free.');
  assert.equal(ITEMS.upgradeLink, 'Upgrade to Household');
  assert.equal(ITEMS.backToList, 'Back to your list');
});

test('item API messages come from copy.js (design.md API Items)', () => {
  assert.equal(errorMessage('not_found'), 'Not found. This item does not exist or is not in your household.');
  assert.equal(errorMessage('item_removed'), 'This item was removed by another member. Your changes were not saved.');
  assert.equal(errorMessage('limit_items'), 'Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.');
  assert.equal(errorMessage('limit_fair_use'), 'Your household has reached 1,000 items, the fair-use limit. Remove some to add more.');
  assert.equal(errorMessage('read_only'), 'You can view this list. Only the owner can add while the household is on Free.');
  assert.equal(errorMessage('no_household', { name: "Ana's household" }), "You are no longer a member of Ana's household.");
  assert.equal(fieldMessage('name', 'required'), 'Enter a name for the item.');
  assert.equal(fieldMessage('expiry', 'invalid'), 'Choose an expiry date.');
});
