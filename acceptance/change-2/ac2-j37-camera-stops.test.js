// ux.md AC-J37 Camera stops when leaving (journey J37; state "Camera stopped on leave"; M5).
// design.md Rule 120 (stopAll on link click, visibilitychange hidden, pagehide, Added; no restart; return line).
// fakeCamera with a blank image (ux.md AC-J37); without nativeDetector the vendored decoder is used (ux.md setup).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, fakeCamera, nativeDetector, allStopped,
  allStoppedAtLeave, cameraCalls, trackStates,
} from './helpers.js';
import {
  startCameraButton, stopCameraButton, backToList, scanLink, shown, setVisibility, typedFound, addOnScan, tracksSince,
} from './a2-extra.js';

// ux.md copy row 29 / state "Camera stopped on leave".
const TURNED_OFF = 'The camera turned off when you left this page. Press Start camera to scan again.';
/** The vendored decoder (about 1 MB of wasm) loads on the first press; design.md Rule 119 allows up to 20 s. */
const START_TIMEOUT = 30000;

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/**
 * Press "Start camera" and wait for Scanning. Asserts exactly one new getUserMedia call and that every track of THAT
 * call is live; earlier tracks (a camera already stopped on leave) are returned so callers can check they stay ended.
 */
async function startScanning(page) {
  const callsBefore = await cameraCalls(page);
  const tracksBefore = (await trackStates(page)).length;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible({ timeout: START_TIMEOUT }); // ux.md state Scanning
  assert.equal(await cameraCalls(page), callsBefore + 1, 'one new getUserMedia call per "Start camera" press');
  const fresh = await tracksSince(page, tracksBefore);
  assert.ok(fresh.length >= 1 && fresh.every((s) => s === 'live'), `camera on: newest tracks ${JSON.stringify(fresh)}`);
  return (await trackStates(page)).slice(0, tracksBefore);
}

test('(a) clicking "Back to the list" while scanning ends every track before the page is left', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await fakeCamera(page, null); // ux.md AC-J37 "fakeCamera (blank image)"
  await signUpFromEntry(page, 'ana-j37a@test.local');
  await toScan(page);
  await startScanning(page);
  await backToList(page).click();
  await expect(page).toHaveURL(/\/app$/);
  // ux.md AC-J37a "allStopped() (read before navigation via pagehide listener in the init script)".
  assert.equal(await allStoppedAtLeave(page), true, 'every track had ended at pagehide (ux.md J37 "clicking any link")');
  await t.close();
});

test('(b) hiding the tab ends every track; becoming visible again shows the "camera turned off" line and does not restart the camera', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await fakeCamera(page, null);
  await signUpFromEntry(page, 'bo-j37b@test.local', 'Bo');
  await toScan(page);
  await startScanning(page);
  assert.equal(await cameraCalls(page), 1);

  await setVisibility(page, 'hidden'); // ux.md AC-J37b "dispatch visibilitychange with document.visibilityState hidden"
  await expect.poll(() => allStopped(page), { message: 'ux.md J37: visibilitychange to hidden stops all tracks' }).toBe(true);

  await setVisibility(page, 'visible'); // "back to the scan page"
  await expect(shown(page, TURNED_OFF)).toBeVisible(); // ux.md AC-J37b
  await expect(startCameraButton(page)).toBeVisible(); // ux.md state "Camera stopped by person"/leave: button reads Start camera
  await expect(page.getByLabel('Camera preview', { exact: true })).toBeHidden(); // ux.md J37 "preview cleared"
  assert.equal(await cameraCalls(page), 1, 'no new getUserMedia call (ux.md AC-J37b, J37 "not restarted")');
  await t.close();
});

test('(c) pagehide ends every track, and a pageshow from the back/forward cache shows the line without restarting', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await fakeCamera(page, null);
  await nativeDetector(page, null); // the leave path does not depend on the decoder; keep this check fast
  await signUpFromEntry(page, 'cy-j37c@test.local', 'Cy');
  await toScan(page);
  await startScanning(page);

  // ux.md J37: "pagehide" and "pageshow from the back/forward cache" (design.md Rule 120 "pageshow with persisted").
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await expect.poll(() => allStopped(page), { message: 'ux.md J37: pagehide stops all tracks' }).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(shown(page, TURNED_OFF)).toBeVisible(); // ux.md copy row 29
  await expect(startCameraButton(page)).toBeVisible();
  assert.equal(await cameraCalls(page), 1, 'not restarted');

  // The person can start it again by pressing the button (ux.md copy row 29 "Press Start camera to scan again").
  const earlier = await startScanning(page);
  assert.equal(await cameraCalls(page), 2);
  assert.ok(earlier.length >= 1 && earlier.every((s) => s === 'ended'), `the first camera's tracks stay ended: ${JSON.stringify(earlier)}`); // ux.md row 29
  await stopCameraButton(page).click();
  await expect.poll(() => allStopped(page)).toBe(true);
  await t.close();
});

test('(d) an add while the camera is on ends every track (ux.md J37 "Added")', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await fakeCamera(page, null);
  await nativeDetector(page, null);
  await signUpFromEntry(page, 'di-j37d@test.local', 'Di');
  await toScan(page);
  await startScanning(page);
  await typedFound(page, '5449000000996', 'Coca-Cola Original'); // ux.md setup table
  const res = await addOnScan(page, 3);
  assert.equal(res.status(), 201);
  await expect.poll(() => allStopped(page), { message: 'ux.md J37 / design.md Rule 120: Added stops all tracks' }).toBe(true);
  await expect(startCameraButton(page)).toBeVisible();
  await backToList(page).click();
  await expect(scanLink(page)).toBeVisible();
  await t.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md), new checks ----------

test('F6: the skip link and a ctrl-click on "Back to the list" do not stop the camera; a plain click still does', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await fakeCamera(page, null);
  await nativeDetector(page, null);
  await signUpFromEntry(page, 'f6-j37@test.local', 'Fe');
  await toScan(page);
  await startScanning(page);
  const live = async () => (await trackStates(page)).at(-1) === 'live';

  // review-round-1.md F6 "ignores fragment-only links (#main, skip link)": activate it with the keyboard.
  const skip = page.getByRole('link', { name: 'Skip to main content', exact: true }); // change-1 ux.md J1.1 skip link
  await skip.focus();
  await page.keyboard.press('Enter');
  assert.equal(await live(), true, 'F6: the skip link does not stop the camera');
  await expect(stopCameraButton(page)).toBeVisible();

  // review-round-1.md F6 "modified clicks (ctrl/meta/shift/alt ...)": ctrl-click opens a new tab and leaves this page.
  const popup = t.context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await backToList(page).click({ modifiers: ['Control'] });
  const opened = await popup;
  assert.equal(await live(), true, 'F6: a ctrl-click on a link does not stop the camera');
  await expect(stopCameraButton(page)).toBeVisible();
  await expect(page).toHaveURL(/\/app\/scan(#main)?$/); // the skip link moved to #main earlier (change-1 skip link target)
  if (opened) await opened.close();
  assert.equal(await cameraCalls(page), 1);

  // A plain click still stops it before the page is left (ux.md J37, AC-J37a).
  await backToList(page).click();
  await expect(page).toHaveURL(/\/app$/);
  assert.equal(await allStoppedAtLeave(page), true);
  await t.close();
});
