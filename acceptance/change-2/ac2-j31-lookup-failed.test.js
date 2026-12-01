// ux.md AC-J31 (ux.md:274) and journey J31 (ux.md:135-136): lookup failed, timeout, offline, "Try the lookup again".
// Package A1. One server per test: design.md Rule 112 pauses upstream for 30 s after three failures in a row, so
// failures of one test must not change the next test's outcome.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, nameField, dateField, addButton, statusRegion, requestsMatching,
} from './helpers.js';
import {
  openScan, retryLookupButton, checkHeading, shownText, typeNumber, fillDate, filledButtonsInMain,
} from './a1-extra.js';

/** ux.md:81, row 23. */
const failedText = (digits) => `Could not look up ${digits} just now. Type the name, then enter the expiry date.`;
/** ux.md:79, row 21 (visible / announced). */
const foundShown = (name) => `Found: ${name}. Check the name, then enter the expiry date.`;
const OFFLINE = "Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying."; // change-1 ux.md:250 (ux.md:83, :216 "reused unchanged")
const PAUSED = 'Adding is paused until the server is back.'; // ux.md:83, :216; change-1 ux.md:250
/** ux.md AC-J31 "within 5 s of pressing Look up" (server timeout about 3 s, ux.md:136, design.md Rule 107). */
const WITHIN_MS = 5000;

let app;
afterEach(async () => { await app?.close(); app = null; });

/** Fixture answers (design.md Testability fixture: answer(key, spec)). */
const json500 = { status: 500, headers: { 'Content-Type': 'application/json' }, body: '{"status":0}' };
const productAnswer = (code, name) => ({ status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, status: 1, product: { product_name: name } }) });

test('AC-J31: 5000000000012 (500) shows Lookup failed with "Try the lookup again", announced, focus Name, "Add item" the only filled button; a typed name can be added', TEST_OPTS, async () => {
  app = await startApp();
  const t = await openScan(app, 'ana-j31-500');
  const { page } = t;
  await typeNumber(page, '5000000000012'); // ux.md AC-J31; ux.md:243 fixture 500
  await expect(shownText(page, failedText('5000000000012'))).toBeVisible(); // ux.md AC-J31
  await expect(statusRegion(page)).toHaveText(failedText('5000000000012')); // ux.md:81 "same text"
  await expect(retryLookupButton(page)).toBeVisible(); // ux.md AC-J31
  await expect(nameField(page)).toBeFocused(); // ux.md AC-J31 "focus Name"
  await expect(checkHeading(page)).toBeVisible(); // ux.md:41
  await expect.poll(() => filledButtonsInMain(page), { message: 'ux.md AC-J31 Rule S1' }).toEqual(['Add item']);
  // ux.md:48 tab order: "Start camera", "Try the lookup again" (when shown), "Name".
  await page.keyboard.press('Shift+Tab');
  await expect(retryLookupButton(page)).toBeFocused();

  await nameField(page).fill('Soup'); // ux.md J31 "the person can type and add"
  await fillDate(page, 2);
  await addButton(page).click();
  await expect(statusRegion(page)).toHaveText('Added Soup, 2 days left. Press Ctrl+Z to undo.'); // ux.md:89, row 26
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 1);
  await t.close();
});

test('AC-J31: 5000000000029 (upstream answers after 5 s) shows the same Lookup failed text within 5 s of pressing Look up', TEST_OPTS, async () => {
  app = await startApp();
  const t = await openScan(app, 'ana-j31-slow');
  const { page } = t;
  const started = Date.now();
  await typeNumber(page, '5000000000029'); // ux.md AC-J31; ux.md:244 "answers after 5 s"
  await expect(shownText(page, failedText('5000000000029'))).toBeVisible({ timeout: WITHIN_MS }); // ux.md AC-J31
  const elapsed = Date.now() - started;
  assert.ok(elapsed < WITHIN_MS, `ux.md AC-J31 "within 5 s of pressing Look up" (took ${elapsed} ms)`);
  await expect(retryLookupButton(page)).toBeVisible();
  await expect(nameField(page)).toBeFocused();
  await t.close();
});

test('AC-J31 offline: with /api/** aborted, a Look up shows the change-1 offline banner (role=alert), the failed text and "Adding is paused..."', TEST_OPTS, async () => {
  app = await startApp();
  const t = await openScan(app, 'ana-j31-offline');
  const { page } = t;
  await page.route('/api/**', (r) => r.abort()); // ux.md AC-J31
  await typeNumber(page, '5449000000996');
  await expect(page.getByRole('alert').filter({ hasText: OFFLINE })).toBeVisible(); // ux.md AC-J31 "offline banner role=alert"
  await expect(shownText(page, failedText('5449000000996'))).toBeVisible(); // ux.md AC-J31 "and the failed text"
  await expect(shownText(page, PAUSED)).toBeVisible(); // ux.md:83 "adding paused"
  await expect(nameField(page)).toBeFocused(); // ux.md:83 focus Name
  // design.md Rule 122: "When the server is unreachable the offline banner's role=alert is the only announcement."
  await expect(statusRegion(page)).not.toHaveText(failedText('5449000000996'));
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await t.close();
});

test('J31 "Try the lookup again" with an empty Name: the same digits are looked up again and, when found, Name is filled', TEST_OPTS, async () => {
  app = await startApp();
  const code = '2000000000015'; // a valid GTIN (design.md Rule 104) not in the fixture table; answers set per step
  app.fixture.answer(code, json500); // first: upstream 500 -> Lookup failed (design.md Rule 108)
  const t = await openScan(app, 'ana-j31-retry-empty');
  const { page } = t;
  await typeNumber(page, code);
  await expect(shownText(page, failedText(code))).toBeVisible();
  app.fixture.answer(code, productAnswer(code, 'Retry soup')); // failures are not cached (design.md Rule 110)
  await retryLookupButton(page).click(); // ux.md J31
  await expect(shownText(page, foundShown('Retry soup'))).toBeVisible(); // ux.md J31 "finds a name"
  await expect(nameField(page)).toHaveValue('Retry soup'); // ux.md J31 "fills Name only if Name is still empty"
  await expect(dateField(page)).toBeFocused(); // ux.md:79 Found focus
  const bodies = t.lookups.filter((r) => r.method === 'POST').map((r) => JSON.parse(r.body));
  assert.deepEqual(bodies, [{ barcode: code }, { barcode: code }], 'ux.md J31 "repeats the lookup for the same digits"');
  await t.close();
});

test('J31 "Try the lookup again" after a name was typed: the typed name stays and the Found line shows', TEST_OPTS, async () => {
  app = await startApp();
  const code = '2000000000022'; // a valid GTIN (design.md Rule 104) not in the fixture table
  app.fixture.answer(code, json500);
  const t = await openScan(app, 'ana-j31-retry-typed');
  const { page } = t;
  await typeNumber(page, code);
  await expect(shownText(page, failedText(code))).toBeVisible();
  await nameField(page).fill('My soup');
  app.fixture.answer(code, productAnswer(code, 'Retry soup'));
  await retryLookupButton(page).click(); // ux.md J31
  await expect(shownText(page, foundShown('Retry soup'))).toBeVisible(); // ux.md J31 "shows the Found line"
  await expect(nameField(page)).toHaveValue('My soup'); // ux.md J31 "leaves the typed name"
  await t.close();
});
