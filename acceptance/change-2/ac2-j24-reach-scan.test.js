// ux.md AC-J24 (ux.md:255) and journey J24 (ux.md:98-102): reach /app/scan from /app by clicking, layout B order,
// keyboard order, nothing starts on arrival, Rule S1 looks in Idle. Package A1 (TASKS.md change 2).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, recordCamera, cameraCalls, lookupRequests, newPage, signUpFromEntry, toScan,
  addButton, WASM_PATH, PONYFILL_PATH,
} from './helpers.js';
import {
  barcodeField, lookUpButton, startCameraButton, backLink, shownText, isBefore, firstLinkAfter, expectFilled,
  expectOutline, recordStatus,
} from './a1-extra.js';

const PRIVACY = 'The camera picture stays on this device. Only the barcode number is sent to Pantry Timer.'; // ux.md:190 row 6
const ATTRIBUTION = 'Product data from Open Food Facts'; // ux.md:214 row 30
const INTRO = "Scan a product's barcode or type its number. We fill in the name; you add the expiry date."; // ux.md:187 row 3
const TITLE = 'Scan a barcode · Pantry Timer'; // ux.md:186 row 2

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** Sign up from "/" with recordCamera (observes real getUserMedia calls, ux.md AC-J24 "no getUserMedia call"). */
async function signedInOnApp(email) {
  const t = await newPage(app);
  await recordCamera(t.page);
  await recordStatus(t.page);
  await signUpFromEntry(t.page, email);
  return t;
}

test('AC-J24: /app shows "Scan a barcode" after "Add item"; clicking it opens /app/scan with focus on the h1 and nothing started', TEST_OPTS, async () => {
  const t = await signedInOnApp('ana-j24-1@test.local');
  const { page } = t;
  const link = page.getByRole('link', { name: 'Scan a barcode', exact: true }); // ux.md:185 row 1
  await expect(link).toBeVisible();
  assert.ok(await isBefore(addButton(page), link), 'ux.md AC-J24 / ux.md:10: link "Scan a barcode" comes after "Add item"');

  await toScan(page); // ux.md J24.1: /app/scan, h1 "Scan a barcode" focused
  await expect(page).toHaveTitle(TITLE); // ux.md:28, row 2
  const h1 = page.getByRole('heading', { level: 1, name: 'Scan a barcode', exact: true });
  assert.equal(await firstLinkAfter(h1), 'Back to the list', 'ux.md:29 / AC-J24: "Back to the list" is the first link after the h1');
  await expect(shownText(page, INTRO)).toBeVisible(); // ux.md:30
  await expect(shownText(page, ATTRIBUTION)).toBeVisible(); // ux.md:46, AC-J24
  await expect(shownText(page, PRIVACY)).toBeVisible(); // ux.md:37, AC-J24
  await expect(page.getByText('The 8, 12 or 13 digits under the stripes. Spaces are fine.', { exact: true })).toBeVisible(); // ux.md:33 hint, always visible

  // ux.md J24.3 / AC-J24: no camera prompt, no decoder download, no lookup on arrival.
  assert.equal(await cameraCalls(page), 0, 'ux.md AC-J24: no getUserMedia call on arrival');
  const decoderRequests = t.requests.filter((r) => r.path.startsWith(WASM_PATH) || r.path.startsWith(PONYFILL_PATH) || /\.wasm(\?|$)/.test(r.path));
  assert.deepEqual(decoderRequests, [], 'ux.md AC-J24: no .wasm request (and no decoder script, J24.3)');
  assert.equal(lookupRequests(t).length, 0, 'ux.md J24.3: no lookup on arrival');
  await t.close();
});

test('AC-J24 layout B: "Type the number" before "Or use the camera", the field before "Start camera", field attributes as ux.md', TEST_OPTS, async () => {
  const t = await signedInOnApp('ana-j24-2@test.local');
  const { page } = t;
  await toScan(page);
  const typeHeading = page.getByRole('heading', { level: 2, name: 'Type the number', exact: true }); // ux.md:32, row 4
  const cameraHeading = page.getByRole('heading', { level: 2, name: 'Or use the camera', exact: true }); // ux.md:35, row 4
  await expect(typeHeading).toBeVisible();
  await expect(cameraHeading).toBeVisible();
  assert.ok(await isBefore(typeHeading, cameraHeading), 'ux.md AC-J24: heading "Type the number" before "Or use the camera"');
  await expect(barcodeField(page)).toBeVisible();
  await expect(startCameraButton(page)).toBeVisible();
  assert.ok(await isBefore(barcodeField(page), startCameraButton(page)), 'ux.md AC-J24: textbox "Barcode number" before button "Start camera"');
  // ux.md:33 field attributes and hint in its description.
  await expect(barcodeField(page)).toHaveAttribute('inputmode', 'numeric');
  await expect(barcodeField(page)).toHaveAttribute('autocomplete', 'off');
  await expect(barcodeField(page)).toHaveAttribute('maxlength', '20');
  await expect(barcodeField(page)).toHaveAccessibleDescription(/The 8, 12 or 13 digits under the stripes\. Spaces are fine\./);
  // ux.md:41 "Check and add" hidden until a lookup ends (still true before the first lookup: review-round-1.md F1 "It stays hidden while idle ... and before the first lookup").
  await expect(page.getByRole('heading', { name: 'Check and add', exact: true })).toHaveCount(0);
  await t.close();
});

test('AC-J24 keyboard: from the focused h1, Tab reaches "Back to the list", "Barcode number", "Look up", "Start camera"', TEST_OPTS, async () => {
  const t = await signedInOnApp('ana-j24-3@test.local');
  const { page } = t;
  await toScan(page);
  await page.keyboard.press('Tab');
  await expect(backLink(page)).toBeFocused(); // ux.md AC-J24, J24.4
  await page.keyboard.press('Tab');
  await expect(barcodeField(page)).toBeFocused(); // ux.md AC-J24, J24.4
  await page.keyboard.press('Tab');
  await expect(lookUpButton(page)).toBeFocused(); // ux.md AC-J24, J24.4
  await page.keyboard.press('Tab');
  await expect(startCameraButton(page)).toBeFocused(); // ux.md AC-J24, J24.4
  await t.close();
});

test('AC-J24 Rule S1 in Idle: "Look up" filled with --biro, "Start camera" outline (transparent, border at least 2 px)', TEST_OPTS, async () => {
  const t = await signedInOnApp('ana-j24-4@test.local');
  const { page } = t;
  await toScan(page);
  await expectFilled(lookUpButton(page), 'ux.md AC-J24 / Rule S1 (ux.md:56) "Look up" in Idle');
  await expectOutline(startCameraButton(page), 'ux.md AC-J24 / Rule S1 (ux.md:56) "Start camera" in Idle');
  await t.close();
});

test('J24.2: "Back to the list" returns to /app', TEST_OPTS, async () => {
  const t = await signedInOnApp('ana-j24-5@test.local');
  const { page } = t;
  await toScan(page);
  await backLink(page).click();
  await expect(page).toHaveURL(/\/app$/); // ux.md J24.2
  await expect(page.getByRole('link', { name: 'Scan a barcode', exact: true })).toBeVisible(); // ux.md:10
  await t.close();
});
