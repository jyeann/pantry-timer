// ux.md AC-J31 (ux.md:274) and journey J31 (ux.md:135-136): lookup failed, timeout, offline, "Try the lookup again".
// Package A1. One server per test: design.md Rule 112 pauses upstream for 30 s after three failures in a row, so
// failures of one test must not change the next test's outcome.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, nameField, dateField, addButton, statusRegion, requestsMatching, plusDays,
  newPage, signUpFromEntry, toScan, LOOKUP_PATH, denyCamera,
} from './helpers.js';
import {
  openScan, retryLookupButton, checkHeading, shownText, typeNumber, fillDate, filledButtonsInMain, holdRoute,
  resultLine, recordStatus, barcodeField, fullyInViewport, startCameraButton,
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

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md) ----------

test('F1: during "Try the lookup again" the "Check and add" section stays, the typed Name and date stay, focus stays on the retry button, #result is aria-busy, "Add item" is aria-disabled but still reachable by Tab', TEST_OPTS, async () => {
  app = await startApp();
  const code = '2000000000039'; // a valid GTIN (design.md Rule 104) not in the fixture table
  app.fixture.answer(code, json500);
  const t = await openScan(app, 'ana-j31-f1-retry');
  const { page } = t;
  await typeNumber(page, code);
  await expect(shownText(page, failedText(code))).toBeVisible(); // ux.md:81
  await nameField(page).fill('My soup');
  await fillDate(page, 2);
  app.fixture.answer(code, productAnswer(code, 'Retry soup'));
  const lookup = await holdRoute(page, `**${LOOKUP_PATH}`); // keep the retry running (browser side, no server timeout)

  await retryLookupButton(page).click();
  await expect.poll(() => lookup.held.length, { message: 'the retry sent a lookup' }).toBe(1);
  // review-round-1.md F1 (replaces ux.md:41 and ux.md:56 for an open section): not hidden, focus stays, aria-busy.
  await expect(checkHeading(page)).toBeVisible();
  await expect(retryLookupButton(page)).toBeVisible(); // F1 "Never hide the focused element"
  await expect(retryLookupButton(page)).toBeFocused(); // F1 "focus stays where it is"
  await expect(resultLine(page)).toHaveAttribute('aria-busy', 'true'); // F1 "#result gets aria-busy"; ux.md:40
  await expect(nameField(page)).toHaveValue('My soup'); // F1 + ux.md J31: same digits, typed Name kept
  await expect(dateField(page)).toHaveValue(plusDays(2)); // F1: same digits, nothing cleared
  await expect(addButton(page)).toHaveAttribute('aria-disabled', 'true'); // F1 "Add item is disabled ... (aria-disabled"
  await expect(addButton(page)).not.toHaveAttribute('disabled'); // F1 "still focusable"
  await page.keyboard.press('Tab'); // ux.md:48 tab order: "Try the lookup again", "Name", "Expiry date", "Add item"
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dateField(page)).toBeFocused();
  // A Chromium <input type=date> takes one Tab per segment (month/day/year) before focus leaves it (LEAD probe), so
  // press Tab up to 6 times; focus may only stay on Expiry date or move to "Add item" (ux.md:48 order), never to
  // "Cancel" or anything else first, so an aria-disabled "Add item" is not skipped (review-round-1.md F1).
  const focusIs = (loc) => loc.evaluate((el) => el === document.activeElement);
  let reached = false;
  for (let i = 0; i < 6 && !reached; i += 1) {
    await page.keyboard.press('Tab');
    if (await focusIs(addButton(page))) { reached = true; break; }
    const where = await page.evaluate(() => `${document.activeElement?.tagName} "${(document.activeElement?.textContent || document.activeElement?.getAttribute('aria-label') || '').trim()}"`);
    assert.ok(await focusIs(dateField(page)), `review-round-1.md F1: Tab from Expiry date must reach "Add item" before anything else (Cancel included); focus went to ${where}`);
  }
  assert.ok(reached, 'review-round-1.md F1 "still focusable": "Add item" reached by Tab within 6 presses from Expiry date');
  await expect(addButton(page)).toBeFocused(); // F1 "still focusable": not skipped
  await page.keyboard.press('Enter'); // a disabled Add item does nothing
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, 0, 'review-round-1.md F1: Add item is disabled while the lookup runs');

  await lookup.release();
  await expect(shownText(page, foundShown('Retry soup'))).toBeVisible(); // ux.md J31 "shows the Found line"
  await expect(nameField(page)).toHaveValue('My soup'); // ux.md J31 "leaves the typed name"
  await expect(addButton(page)).not.toHaveAttribute('aria-disabled', 'true'); // F1: only "while the lookup runs"
  await expect(resultLine(page)).not.toHaveAttribute('aria-busy', 'true');
  await t.close();
});

test('F5: when GET /api/me fails, a typed Look up is not stuck on "Looking up": the failed text and "Try the lookup again" show; after the route is restored the retry finds', TEST_OPTS, async () => {
  app = await startApp();
  const t = await newPage(app);
  const { page } = t;
  await recordStatus(page);
  await signUpFromEntry(page, `ana-j31-f5-${process.pid}@test.local`);
  // review-round-1.md F5 "If GET /api/me fails (network)": only the scan page's /api/me is refused, from here on.
  const meFails = (route) => (route.request().method() === 'GET' ? route.abort() : route.fallback());
  await page.route('**/api/me', meFails);
  await toScan(page);

  await typeNumber(page, '5449000000996');
  await expect(retryLookupButton(page)).toBeVisible(); // review-round-1.md F5 "Try the lookup again"
  await expect(shownText(page, failedText('5449000000996'))).toBeVisible(); // ux.md:83 offline = "the Lookup failed text"
  await expect(resultLine(page)).not.toHaveAttribute('aria-busy', 'true'); // F5 "running is reset"
  await expect(page.getByText('Looking up 5449000000996...', { exact: true })).toHaveCount(0); // F5 "never stuck"; ux.md row 19

  await page.unroute('**/api/me', meFails);
  await retryLookupButton(page).click();
  await expect(shownText(page, foundShown('Coca-Cola Original'))).toBeVisible(); // ux.md:79; ux.md:238 fixture
  await expect(nameField(page)).toHaveValue('Coca-Cola Original');
  await t.close();
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md G6, G7) ----------

const PHONE = { width: 375, height: 812 }; // review-round-2.md G6 "visible at 375x812"
const lookingUp = (digits) => `Looking up ${digits}...`; // ux.md:77-78, row 19

test('G6: at 375x812 a typed Look up scrolls #result "Looking up ..." into view while the answer is held; focus stays on the field', TEST_OPTS, async () => {
  app = await startApp();
  const t = await openScan(app, 'ana-j31-g6-typed', { viewport: PHONE });
  const { page } = t;
  const lookup = await holdRoute(page, `**${LOOKUP_PATH}`);
  await typeNumber(page, '5449000000996');
  await expect.poll(() => lookup.held.length).toBe(1);
  await expect(resultLine(page)).toHaveText(lookingUp('5449000000996')); // ux.md row 19
  await expect.poll(() => fullyInViewport(page, resultLine(page)), { message: 'review-round-2.md G6: #result inside the 375x812 viewport' }).toBe(true);
  await expect(barcodeField(page)).toBeFocused(); // G6 "WITHOUT moving focus"
  await lookup.release();
  await expect(shownText(page, foundShown('Coca-Cola Original'))).toBeVisible();
  await t.close();
});

test('G6: at 375x812 "Try the lookup again" scrolls #result "Looking up ..." into view while the answer is held; focus stays on the retry button', TEST_OPTS, async () => {
  app = await startApp();
  const code = '2000000000046'; // a valid GTIN (design.md Rule 104) not in the fixture table
  app.fixture.answer(code, json500);
  const t = await openScan(app, 'ana-j31-g6-retry', { viewport: PHONE });
  const { page } = t;
  await typeNumber(page, code);
  await expect(shownText(page, failedText(code))).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0)); // start from the top, as after reading the page
  const lookup = await holdRoute(page, `**${LOOKUP_PATH}`);
  await retryLookupButton(page).focus();
  await page.keyboard.press('Enter'); // keyboard press: no pointer scroll by the test
  await expect.poll(() => lookup.held.length).toBe(1);
  await expect(resultLine(page)).toHaveText(lookingUp(code));
  await expect.poll(() => fullyInViewport(page, resultLine(page)), { message: 'review-round-2.md G6: #result inside the viewport after "Try the lookup again"' }).toBe(true);
  await expect(retryLookupButton(page)).toBeFocused(); // G6 "WITHOUT moving focus"; review-round-1.md F1
  await lookup.release();
  await t.close();
});

test('G6: at 375x812 after a camera refusal (taller camera section), a typed Look up still brings #result into view, and the failed text after it; focus stays on the field', TEST_OPTS, async () => {
  app = await startApp();
  const t = await openScan(app, 'ana-j31-g6-denied', { viewport: PHONE, setup: (page) => denyCamera(page) });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(shownText(page, 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.')).toBeVisible(); // ux.md:73
  await expect(barcodeField(page)).toBeFocused(); // ux.md:73
  const lookup = await holdRoute(page, `**${LOOKUP_PATH}`);
  await typeNumber(page, '5000000000012'); // ux.md:243 fixture 500
  await expect.poll(() => lookup.held.length).toBe(1);
  await expect(resultLine(page)).toHaveText(lookingUp('5000000000012'));
  await expect.poll(() => fullyInViewport(page, resultLine(page)), { message: 'review-round-2.md G6: "Looking up..." visible at 375x812' }).toBe(true);
  await expect(barcodeField(page)).toBeFocused(); // G6 "WITHOUT moving focus"
  await lookup.release();
  await expect(shownText(page, failedText('5000000000012'))).toBeVisible();
  await expect.poll(() => fullyInViewport(page, resultLine(page)), { message: 'review-round-2.md G6: "the failed text" visible at 375x812' }).toBe(true);
  await t.close();
});

test('G7: visible space of at least 8 px between "Try the lookup again" and the Name label', TEST_OPTS, async () => {
  app = await startApp();
  const code = '2000000000053'; // a valid GTIN not in the fixture table
  app.fixture.answer(code, json500);
  const t = await openScan(app, 'ana-j31-g7');
  const { page } = t;
  await typeNumber(page, code);
  await expect(retryLookupButton(page)).toBeVisible();
  const label = page.locator('label').filter({ hasText: /^\s*Name\s*$/ }); // ux.md:43 field "Name"
  await expect(label).toHaveCount(1);
  const b = await retryLookupButton(page).boundingBox();
  const l = await label.boundingBox();
  const gap = l.y - (b.y + b.height);
  assert.ok(gap >= 8, `review-round-2.md G7 "visible space under it before the Name label": gap ${gap} px (threshold 8 px from the round-2 brief)`);
  await t.close();
});
