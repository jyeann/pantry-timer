// ux.md AC-J29 (ux.md:270) and journey J29 (ux.md:126-130): Found, Rule S1, confirm and add, Cancel. Package A1.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, nameField, dateField, addButton, statusRegion, requestsMatching, plusDays,
  fakeCamera, nativeDetector, LOOKUP_PATH,
} from './helpers.js';
import {
  openScan, barcodeField, lookUpButton, startCameraButton, cancelButton, backLink, checkHeading, shownText, listRow,
  typeNumber, fillDate, filledButtonsInMain, expectFilled, expectOutline, holdRoute, resultLine,
} from './a1-extra.js';

const CODE = '5449000000996'; // ux.md AC-J29
const COLA = 'Coca-Cola Original'; // ux.md:238
const FOUND_SHOWN = `Found: ${COLA}. Check the name, then enter the expiry date.`; // ux.md:79, row 21
const DATE_ERROR = 'Choose an expiry date.'; // ux.md:7 base string, AC-J29
const NAME_ERROR = 'Enter a name for the item.'; // ux.md:7 base string, J29.2

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** Typed CODE, Found (ux.md AC-J29 "Typed 5449000000996, Found"). */
async function typedFound(page) {
  await typeNumber(page, CODE);
  await expect(shownText(page, FOUND_SHOWN)).toBeVisible();
  await expect(nameField(page)).toHaveValue(COLA); // ux.md J29.1
}

test('AC-J29 Rule S1: in Found "Add item" is the only filled button in main; "Look up" and "Start camera" outline with their names; focus on Expiry date; Shift+Tab from Name reaches "Start camera"', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-s1');
  const { page } = t;
  await typedFound(page);
  await expect(checkHeading(page)).toBeVisible(); // ux.md J29.1 "Check and add appears"
  await expect(shownText(page, `Barcode: ${CODE}`)).toBeVisible(); // ux.md J29.1
  assert.ok(await checkHeading(page).evaluate((h, r) => Boolean(r.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING),
    await page.getByText(FOUND_SHOWN, { exact: true }).first().elementHandle()), 'ux.md J29.1 "Check and add" appears below the result line');
  await expect(dateField(page)).toBeFocused(); // ux.md AC-J29
  await expect.poll(() => filledButtonsInMain(page), { message: 'ux.md AC-J29 / Rule S1 (ux.md:57): exactly one filled button, "Add item"' }).toEqual(['Add item']);
  await expectOutline(lookUpButton(page), 'ux.md AC-J29 "Look up" transparent'); // ux.md:57
  await expectOutline(startCameraButton(page), 'ux.md AC-J29 "Start camera" transparent'); // ux.md:57
  await expectFilled(addButton(page), 'ux.md:52 "Add item" filled');
  await expect(lookUpButton(page)).toBeVisible(); // ux.md AC-J29 "keep their accessible names"
  await expect(startCameraButton(page)).toBeVisible();

  await page.keyboard.press('Shift+Tab'); // Expiry date -> Name (ux.md:48 tab order)
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab'); // ux.md AC-J29 "Shift+Tab from Name reaches Start camera"
  await expect(startCameraButton(page)).toBeFocused();
  await t.close();
});

test('AC-J29: Name edited to "Cola"; Add item without a date shows "Choose an expiry date." and adds nothing; with +3 it adds and "Cola" is on /app', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-add');
  const { page } = t;
  await typedFound(page);
  await nameField(page).fill('Cola'); // ux.md AC-J29 "Change Name to Cola"
  await addButton(page).click(); // "press Add item with no date"
  await expect(shownText(page, DATE_ERROR)).toBeVisible(); // ux.md AC-J29
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 0, 'ux.md AC-J29 "nothing added" (J29.2 "nothing is added without a date")');

  await nameField(page).fill(''); // ux.md J29.2 "Empty Name ... give the base errors"
  await fillDate(page, 3);
  await addButton(page).click();
  await expect(shownText(page, NAME_ERROR)).toBeVisible();
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 0, 'ux.md J29.2 nothing added with an empty Name');

  await nameField(page).fill('Cola');
  await fillDate(page, 3); // ux.md AC-J29 "Set +3, Add"
  await addButton(page).click();
  await expect(statusRegion(page)).toHaveText('Added Cola, 3 days left. Press Ctrl+Z to undo.'); // ux.md:89, row 26
  await expect(barcodeField(page)).toBeFocused(); // ux.md:89 typed code -> "Barcode number"
  await expect(checkHeading(page)).toHaveCount(0); // ux.md:89 "Check and add hidden and cleared"
  await expectFilled(lookUpButton(page), 'ux.md:89 "Look up" filled again');
  const posts = requestsMatching(t, 'POST', /^\/api\/items$/);
  assert.equal(posts.length, 1, 'one add');

  await backLink(page).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(listRow(page, 'Cola')).toHaveCount(1); // ux.md AC-J29 listitem "Cola"
  await expect(listRow(page, 'Cola')).toContainText('3 days left'); // ux.md J29.3 "as a normal item"
  await expect(listRow(page, 'Cola')).toContainText('Added by Ana'); // ux.md J29.3 "Added by <name>" (signUpFromEntry display name Ana)
  await t.close();
});

test('AC-J29: "Cancel" hides "Check and add", focus returns to "Barcode number", "Look up" filled again', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-cancel');
  const { page } = t;
  await typedFound(page);
  await cancelButton(page).click(); // ux.md AC-J29
  await expect(checkHeading(page)).toHaveCount(0); // ux.md AC-J29 "Check and add hidden"
  await expect(barcodeField(page)).toBeFocused(); // ux.md AC-J29 / J29.4 (typed code)
  await expectFilled(lookUpButton(page), 'ux.md AC-J29 "Look up filled again"');
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 0, 'Cancel adds nothing');
  // ux.md J29.4 "hides and clears": a new lookup starts from an empty form (design.md Rule 124).
  await typeNumber(page, '8000000000002'); // ux.md:241 Unknown
  await expect(nameField(page)).toHaveValue('');
  await expect(dateField(page)).toHaveValue('');
  await t.close();
});

test('J29.4: "Cancel" after a camera read returns focus to "Start camera"', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-camcancel', {
    setup: async (page) => {
      await nativeDetector(page, CODE); // ux.md:249
      await fakeCamera(page, CODE); // ux.md:247
    },
  });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(shownText(page, FOUND_SHOWN)).toBeVisible(); // ux.md:79
  await cancelButton(page).click();
  await expect(checkHeading(page)).toHaveCount(0);
  await expect(startCameraButton(page)).toBeFocused(); // ux.md J29.4 "Start camera ... where the code came from"
  await t.close();
});

test('J29.1: a product name longer than 100 characters is cut to 100', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-long');
  const { page } = t;
  await typeNumber(page, '5000000000081'); // design.md:428 fixture "cleaned and 100 code points"
  await expect(checkHeading(page)).toBeVisible();
  // design.md Rule 109 applied to the fixture name: controls (BEL, tabs) and U+202E removed, spaces collapsed,
  // trimmed, 100 code points: "Mixed up name " + 86 "x".
  await expect(nameField(page)).toHaveValue(`Mixed up name ${'x'.repeat(86)}`); // ux.md J29.1 "cut to 100 characters"
  await expect(nameField(page)).toHaveAttribute('maxlength', '100'); // design.md Rule 124
  await t.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md F1) ----------

test('F1: a new lookup with different digits while "Check and add" is open keeps the section shown, clears Name and Expiry date at start, keeps focus on "Barcode number" and disables "Add item" until it ends', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-f1-new');
  const { page } = t;
  await typedFound(page);
  await fillDate(page, 3);
  const lookup = await holdRoute(page, `**${LOOKUP_PATH}`);
  await typeNumber(page, '8000000000002'); // ux.md:241 Unknown
  await expect.poll(() => lookup.held.length, { message: 'the new lookup was sent' }).toBe(1);
  await expect(checkHeading(page)).toBeVisible(); // review-round-1.md F1 (replaces ux.md:41 / ux.md:56 for an open section)
  await expect(barcodeField(page)).toBeFocused(); // F1 "focus stays where it is"
  await expect(nameField(page)).toHaveValue(''); // F1 "different digits still clears Name and Expiry date when it starts"
  await expect(dateField(page)).toHaveValue('');
  await expect(resultLine(page)).toHaveAttribute('aria-busy', 'true'); // F1; ux.md:40
  await expect(addButton(page)).toHaveAttribute('aria-disabled', 'true'); // F1
  await expect(addButton(page)).toBeVisible();
  await lookup.release();
  await expect(shownText(page, 'No product name found for 8000000000002. Type the name, then enter the expiry date.')).toBeVisible(); // ux.md:80
  await expect(nameField(page)).toBeFocused(); // ux.md:80
  await expect(addButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  await t.close();
});

test('F1: a field error while "Check and add" is open does not hide the section', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j29-f1-err');
  const { page } = t;
  await typedFound(page);
  await typeNumber(page, '1234567'); // ux.md AC-J25.2
  await expect(shownText(page, 'A barcode number has 8, 12 or 13 digits. Yours has 7.')).toBeVisible(); // ux.md:109
  await expect(barcodeField(page)).toBeFocused(); // ux.md:111
  await expect(checkHeading(page)).toBeVisible(); // review-round-1.md F1 "NOT hidden by ... field error"
  await expect(nameField(page)).toBeVisible();
  await expect(addButton(page)).toBeVisible();
  await t.close();
});
