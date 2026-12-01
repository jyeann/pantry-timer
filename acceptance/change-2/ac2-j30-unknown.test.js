// ux.md AC-J30 (ux.md:272) and journey J30 (ux.md:132-133): Unknown product, the name is typed. Package A1.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, nameField, addButton, statusRegion, requestsMatching,
} from './helpers.js';
import {
  openScan, backLink, checkHeading, shownText, listRow, typeNumber, fillDate, filledButtonsInMain,
} from './a1-extra.js';

/** ux.md:80, row 22. */
const unknownText = (digits) => `No product name found for ${digits}. Type the name, then enter the expiry date.`;

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

test('AC-J30: 8000000000002 (404) and 4000000000006 (empty name) show Unknown, announced, focus on the empty Name; "Beans" +4 is added and on /app', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j30');
  const { page } = t;

  await typeNumber(page, '8000000000002'); // ux.md AC-J30; ux.md:241 fixture 404
  await expect(shownText(page, unknownText('8000000000002'))).toBeVisible(); // ux.md AC-J30
  await expect(statusRegion(page)).toHaveText(unknownText('8000000000002')); // ux.md:80 "same text"
  await expect(nameField(page)).toBeFocused(); // ux.md AC-J30 "focus Name"
  await expect(nameField(page)).toHaveValue(''); // ux.md AC-J30 "(empty)"
  await expect(checkHeading(page)).toBeVisible(); // ux.md:41 shown after any outcome
  await expect(shownText(page, 'Barcode: 8000000000002')).toBeVisible(); // ux.md:42
  await expect.poll(() => filledButtonsInMain(page)).toEqual(['Add item']); // ux.md:57 Rule S1 "Unknown"

  await typeNumber(page, '4000000000006'); // ux.md AC-J30 "Same for 4000000000006"; ux.md:242 empty product_name
  await expect(shownText(page, unknownText('4000000000006'))).toBeVisible();
  await expect(statusRegion(page)).toHaveText(unknownText('4000000000006'));
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveValue('');
  await expect(shownText(page, 'Barcode: 4000000000006')).toBeVisible(); // design.md Rule 124 "replaces the Barcode line"

  await page.keyboard.type('Beans'); // ux.md AC-J30 'Type "Beans"' (focus is on Name)
  await fillDate(page, 4); // ux.md AC-J30 "+4"
  await addButton(page).click(); // ux.md AC-J30 "Add"
  await expect(statusRegion(page)).toHaveText('Added Beans, 4 days left. Press Ctrl+Z to undo.'); // ux.md:89, row 26
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 1, 'one add');

  await backLink(page).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(listRow(page, 'Beans')).toHaveCount(1); // ux.md AC-J30 listitem "Beans"
  await expect(listRow(page, 'Beans')).toContainText('4 days left');
  await t.close();
});
