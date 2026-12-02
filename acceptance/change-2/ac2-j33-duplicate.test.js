// ux.md AC-J33 Duplicate already in the list (journey J33; state "Duplicate"; Found announcement suffix).
// design.md Rule 124 (findDuplicate via normaliseName, #dup-note in Name's aria-describedby).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, add, nameField, dateField, statusRegion,
} from './helpers.js';
import {
  typedFound, typedLookup, addOnScan, shown, foundVisible, foundAnnounced, addedAnnounced, backToList, listRow,
  scanLink, filledButtons,
} from './a2-extra.js';

const NAME = 'Coca-Cola Original'; // ux.md setup table 5449000000996
// ux.md J33.2 / copy row 25, with the item added at +3 ("3 days left", change-1 base phrase).
const DUP_NOTE = `Already in your list: ${NAME}, 3 days left. Adding it again makes a second entry.`;
const DUP_SUFFIX = ' It is already in your list.'; // ux.md J33.3 / copy row 25

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

test('a found name already in the list shows the duplicate note as a hint, announces the suffix, and adding makes a second entry', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'ana-j33@test.local');
  await add(page, NAME, 3); // ux.md AC-J33 "Add Coca-Cola Original +3 on /app"
  await expect(listRow(page, NAME)).toHaveCount(1);
  await toScan(page);

  await typedFound(page, '5449000000996', NAME);
  await expect(statusRegion(page)).toHaveText(foundAnnounced(NAME) + DUP_SUFFIX); // ux.md state Found "(+ suffix when J33 applies)"
  await expect(shown(page, foundVisible(NAME))).toBeVisible(); // visible Found line has no suffix (ux.md copy row 21)
  await expect(shown(page, DUP_NOTE)).toBeVisible(); // ux.md J33.2 "under Name"
  await expect(nameField(page)).toHaveAccessibleDescription(new RegExp(DUP_NOTE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); // ux.md J33.2 "in Name's aria-describedby"
  await expect(nameField(page)).not.toHaveAttribute('aria-invalid', 'true'); // ux.md J33.2 "a hint, not an error"
  await expect(dateField(page)).toBeFocused(); // ux.md state Duplicate "as row above" (Found: Expiry date)
  assert.deepEqual(await filledButtons(page), ['Add item'], 'ux.md Rule S1: Duplicate keeps "Add item" the only filled button');

  // ux.md J33.2 "does not block Add item": add with +7.
  const res = await addOnScan(page, 7);
  assert.equal(res.status(), 201); // change-1 design.md API POST /api/items
  await expect(statusRegion(page)).toHaveText(addedAnnounced(NAME, '7 days left')); // ux.md state Added
  await backToList(page).click();
  await expect(listRow(page, NAME)).toHaveCount(2); // ux.md AC-J33 "two listitems Coca-Cola Original"
  await t.close();
});

test('the duplicate check runs on each edit of Name (trimmed, case-insensitive) and also for a typed name after Unknown', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'bo-j33@test.local', 'Bo');
  await add(page, NAME, 3);
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  await expect(shown(page, DUP_NOTE)).toBeVisible();

  // ux.md J33.1 "on each edit of Name ... compared with the list (trimmed, case-insensitive, via normaliseName)".
  await nameField(page).fill('Cola');
  await expect(shown(page, DUP_NOTE)).toHaveCount(0);
  await expect(nameField(page)).not.toHaveAccessibleDescription(/Already in your list/);
  await nameField(page).fill('  coca-cola ORIGINAL  ');
  await expect(shown(page, DUP_NOTE)).toBeVisible();
  await expect(nameField(page)).toHaveAccessibleDescription(/Already in your list: Coca-Cola Original, 3 days left\./);

  // Unknown (ux.md setup 8000000000002): Name is typed by the person; J33.1 "on each edit of Name".
  const res = await typedLookup(page, '8000000000002');
  assert.equal(res.status(), 200); // design.md C10: upstream 404 is our 200 unknown
  await expect(shown(page, 'No product name found for 8000000000002. Type the name, then enter the expiry date.')).toBeVisible(); // ux.md copy row 22
  await expect(nameField(page)).toBeFocused(); // ux.md state Unknown
  await expect(shown(page, DUP_NOTE)).toHaveCount(0); // Name is empty again (design.md Rule 124 new digits clear Name)
  await page.keyboard.type('Coca-Cola Original');
  await expect(shown(page, DUP_NOTE)).toBeVisible();
  await expect(nameField(page)).not.toHaveAttribute('aria-invalid', 'true');

  await backToList(page).click();
  await expect(scanLink(page)).toBeVisible();
  await expect(listRow(page, NAME)).toHaveCount(1); // nothing was added in this check
  await t.close();
});
