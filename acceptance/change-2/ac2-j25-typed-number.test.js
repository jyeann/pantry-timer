// ux.md AC-J25 (ux.md:257-262) and journey J25 (ux.md:104-112): the typed number, keyboard only. Package A1.
// Expected strings: ux.md copy rows 17-21, 26 (ux.md:201-210) and design.md API / Rule 104 (design.md:226, 297-301).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, lookupRequests, nameField, dateField, statusRegion, requestsMatching, plusDays,
} from './helpers.js';
import {
  openScan, barcodeField, backLink, shownText, listRow, statusLog,
} from './a1-extra.js';

const HINT = 'The 8, 12 or 13 digits under the stripes. Spaces are fine.'; // ux.md:201 row 17
const ERR_EMPTY = 'Enter the barcode number.'; // ux.md:107, row 18
const ERR_DIGITS = 'Use digits 0 to 9 only.'; // ux.md:108, row 18
const ERR_LENGTH_7 = 'A barcode number has 8, 12 or 13 digits. Yours has 7.'; // ux.md:109, AC-J25.2
const ERR_CHECK = 'The last digit does not match the others. Check each digit and try again.'; // ux.md:110, row 18
const COLA = 'Coca-Cola Original'; // ux.md:238 fixture table; design.md:416
const FOUND_ANNOUNCED = `Found ${COLA}. Check the name, then enter the expiry date.`; // ux.md AC-J25.3, row 21
const FOUND_SHOWN = `Found: ${COLA}. Check the name, then enter the expiry date.`; // ux.md:79, row 21
const ADDED = `Added ${COLA}, 3 days left. Press Ctrl+Z to undo.`; // ux.md AC-J25.4, row 26

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** Keyboard only: select the field's text, type `value` (nothing for empty), press Enter (ux.md AC-J25 "never using the mouse"). */
async function typeAndEnter(page, value) {
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  if (value) await page.keyboard.type(value);
  await page.keyboard.press('Enter');
}

/** ux.md:111 field error: shown under the field, aria-invalid, description = hint + error, focus on the field, nothing sent. */
async function expectFieldError(t, text, sentBefore) {
  const { page } = t;
  await expect(shownText(page, text)).toBeVisible(); // ux.md:106 "shown under the field"
  await expect(barcodeField(page)).toBeFocused(); // ux.md:111
  await expect(barcodeField(page)).toHaveAttribute('aria-invalid', 'true'); // ux.md:111
  const desc = barcodeField(page);
  await expect(desc).toHaveAccessibleDescription(new RegExp(escapeRe(HINT))); // ux.md:111 "the hint plus the error"
  await expect(desc).toHaveAccessibleDescription(new RegExp(escapeRe(text)));
  assert.equal(lookupRequests(t).length, sentBefore, `ux.md:111 "nothing is sent" for: ${text}`);
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('AC-J25.1-2: keyboard only, each invalid number shows its error under the field, aria-invalid, focus on the field, no lookup', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j25-err');
  const { page } = t;
  await page.keyboard.press('Tab');
  await expect(backLink(page)).toBeFocused(); // ux.md AC-J25 "focus on Back to the list"
  await page.keyboard.press('Tab');
  await expect(barcodeField(page)).toBeFocused(); // ux.md AC-J25 "then on Barcode number"

  await typeAndEnter(page, ''); // ux.md AC-J25.1 "Press Enter empty"
  await expectFieldError(t, ERR_EMPTY, 0);
  await typeAndEnter(page, '54490000009a6'); // ux.md AC-J25.2
  await expectFieldError(t, ERR_DIGITS, 0);
  await typeAndEnter(page, '1234567'); // ux.md AC-J25.2
  await expectFieldError(t, ERR_LENGTH_7, 0);
  await typeAndEnter(page, '5449000000997'); // ux.md AC-J25.2
  await expectFieldError(t, ERR_CHECK, 0);
  await t.close();
});

test('AC-J25.3: "5 449000 000996" + Enter sends one lookup with exactly the digits, then Found with focus on Expiry date', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j25-found');
  const { page } = t;
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(barcodeField(page)).toBeFocused();
  await typeAndEnter(page, ''); // an error first, so the "clears on the next successful Look up" rule is exercised (ux.md:111)
  await expectFieldError(t, ERR_EMPTY, 0);

  await typeAndEnter(page, '5 449000 000996'); // ux.md AC-J25.3
  await expect(shownText(page, FOUND_SHOWN)).toBeVisible(); // ux.md:79
  await expect(statusRegion(page)).toHaveText(FOUND_ANNOUNCED); // ux.md AC-J25.3
  await expect(nameField(page)).toHaveValue(COLA); // ux.md AC-J25.3
  await expect(dateField(page)).toBeFocused(); // ux.md AC-J25.3
  await expect(shownText(page, `Barcode: 5449000000996`)).toBeVisible(); // ux.md:42, J25.4 "digits as typed without spaces"
  await expect(shownText(page, ERR_EMPTY)).toHaveCount(0); // ux.md:111 "The error clears on the next successful Look up"
  await expect(barcodeField(page)).not.toHaveAttribute('aria-invalid', 'true');

  const lookups = lookupRequests(t);
  assert.equal(lookups.length, 1, 'ux.md AC-J25.3: one lookup request');
  assert.deepEqual(JSON.parse(lookups[0].body), { barcode: '5449000000996' }, 'ux.md AC-J25.3 / design.md API: only scan data is the digits');
  // ux.md:222 "never the Looking up step" is announced: the log holds no "Looking up" entry.
  assert.ok(!(await statusLog(page)).some((s) => s.startsWith('Looking up')), 'design.md Rule 122: "Looking up <digits>..." is never announced');
  await t.close();
});

test('AC-J25.4: +3 and Enter adds, announces with the Undo hint, focus returns to the empty "Barcode number"; the item is on /app', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j25-add');
  const { page } = t;
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await typeAndEnter(page, '5449000000996');
  await expect(dateField(page)).toBeFocused(); // ux.md AC-J25.3
  // ux.md AC-J25.4 "Type +3": fill sets the focused date control without the mouse (a native date input's segments
  // are locale-ordered, so raw key typing of YYYY-MM-DD is not a stable way to enter it).
  await dateField(page).fill(plusDays(3));
  await expect(dateField(page)).toBeFocused();
  await page.keyboard.press('Enter'); // ux.md AC-J25.4 "press Enter"
  await expect(statusRegion(page)).toHaveText(ADDED); // ux.md AC-J25.4
  await expect(barcodeField(page)).toBeFocused(); // ux.md AC-J25.4 / ux.md:89 (typed code -> "Barcode number")
  await expect(barcodeField(page)).toHaveValue(''); // ux.md:89 "(cleared)"
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 1, 'ux.md J29.3: the add is one POST /api/items');

  await backLink(page).click(); // ux.md AC-J25.4 "Click Back to the list"
  await expect(page).toHaveURL(/\/app$/);
  const row = listRow(page, COLA);
  await expect(row).toHaveCount(1); // ux.md AC-J25.4 listitem "Coca-Cola Original"
  await expect(row).toContainText('3 days left'); // ux.md AC-J25.4
  await t.close();
});

test('AC-J25.5: a 12-digit UPC-A is looked up as 13 digits but shown as typed; an EAN-8 finds "Mints"', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j25-norm');
  const { page } = t;
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await typeAndEnter(page, '737628064502'); // ux.md AC-J25.5
  await expect(nameField(page)).toHaveValue('Peanut noodles'); // ux.md:240, AC-J25.5
  await expect(shownText(page, 'Barcode: 737628064502')).toBeVisible(); // ux.md AC-J25.5, J25.4
  assert.ok(app.fixture.requestsFor('0737628064502').length >= 1, 'ux.md AC-J25.5: fixture asked for 0737628064502');
  assert.equal(app.fixture.requestsFor('737628064502').length, 0, 'ux.md:240 the 12-digit key is never asked (design.md Rule 104 lookupKey)');
  assert.deepEqual(JSON.parse(lookupRequests(t)[0].body), { barcode: '737628064502' }, 'design.md API "The page shows the digits it sent": the browser sends the digits as typed');

  await barcodeField(page).focus(); // keyboard focus move (no mouse); ux.md AC-J25 keyboard only
  await typeAndEnter(page, '96385074'); // ux.md AC-J25.5
  await expect(nameField(page)).toHaveValue('Mints'); // ux.md:239, AC-J25.5
  await expect(shownText(page, 'Barcode: 96385074')).toBeVisible(); // ux.md:42, design.md Rule 124 "replaces the Barcode line"
  await t.close();
});
