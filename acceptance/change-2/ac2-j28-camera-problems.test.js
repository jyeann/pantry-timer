// ux.md AC-J28 (ux.md:268) and journey J28 (ux.md:123-124): camera refused, missing or busy; Rule S2 (ux.md:61);
// the 30 s hint (ux.md:71). Package A1. Camera fakes from helpers.js (ux.md:246-252).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, fakeCamera, denyCamera, busyCamera, noCameraDevice, noMediaDevices, nativeDetector,
  allStopped, trackStates, cameraCalls, nameField, dateField, statusRegion,
} from './helpers.js';
import {
  openScan, barcodeField, startCameraButton, stopCameraButton, cameraPreview, shownText, statusLog, typeNumber,
  fullyInViewport, isBefore, aimingFrames, aimingFrameShadows,
} from './a1-extra.js';

// ux.md copy rows 13-15 (ux.md:197-199), CHANGED for B ("above").
const DENIED = 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.';
const NO_CAMERA = 'No camera found. Type the barcode number above.';
const BUSY = 'The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above.';
const NOTHING_READ = 'No barcode found yet. Move closer, add light, or type the number above.'; // ux.md:71, row 11
const CAMERA_OFF = 'Camera off.'; // ux.md:72, row 12
const COLA = 'Coca-Cola Original'; // ux.md:238
const FOUND_ANNOUNCED = `Found ${COLA}. Check the name, then enter the expiry date.`; // ux.md AC-J25.3, row 21
const PHONE = { width: 375, height: 812 }; // ux.md AC-J28 Rule S2

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const CASES = [
  { helper: denyCamera, name: 'denyCamera (NotAllowedError)', text: DENIED }, // ux.md:73
  { helper: noCameraDevice, name: 'noCameraDevice (NotFoundError)', text: NO_CAMERA }, // ux.md:74 "on click"
  { helper: busyCamera, name: 'busyCamera (NotReadableError)', text: BUSY }, // ux.md:75
];

for (const c of CASES) {
  test(`AC-J28 ${c.name}: exact text shown and announced, focus on "Barcode number" above the message, the typed path still finds`, TEST_OPTS, async () => {
    const t = await openScan(app, `ana-j28-${c.helper.name}`, { setup: (page) => c.helper(page) });
    const { page } = t;
    await startCameraButton(page).click(); // ux.md AC-J28
    const message = shownText(page, c.text);
    await expect(message).toBeVisible(); // ux.md AC-J28 "exact text visible"
    await expect(statusRegion(page)).toHaveText(c.text); // ux.md AC-J28 "and in role=status"
    await expect(barcodeField(page)).toBeFocused(); // ux.md AC-J28 focus "Barcode number"
    const fieldBox = await barcodeField(page).boundingBox();
    const msgBox = await message.boundingBox();
    assert.ok(fieldBox.y < msgBox.y, `ux.md AC-J28: the textbox top (${fieldBox.y}) is above the message top (${msgBox.y})`);
    assert.equal(await cameraCalls(page), 1, 'the camera was asked once');
    await expect(startCameraButton(page)).toBeVisible(); // ux.md J28 "Start camera stays available for another try"

    // ux.md AC-J28 "the typed path (AC-J25.3) still works".
    await typeNumber(page, '5 449000 000996');
    await expect(statusRegion(page)).toHaveText(FOUND_ANNOUNCED); // ux.md AC-J25.3
    await expect(nameField(page)).toHaveValue(COLA);
    await expect(dateField(page)).toBeFocused();
    await t.close();
  });
}

test('AC-J28 noMediaDevices: no "Start camera" button, "No camera found..." visible on arrival, not announced, focus stays on the h1', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-nomedia', { setup: (page) => noMediaDevices(page) }); // toScan checks the h1 focus (ux.md:74, design.md Rule 120)
  const { page } = t;
  await expect(shownText(page, NO_CAMERA)).toBeVisible(); // ux.md AC-J28 "visible on arrival"
  await expect(startCameraButton(page)).toHaveCount(0); // ux.md AC-J28 "no Start camera button"
  await expect(page.getByRole('heading', { level: 1, name: 'Scan a barcode', exact: true })).toBeFocused(); // design.md Rule 120
  assert.ok(!(await statusLog(page)).includes(NO_CAMERA), 'ux.md:74 "on click only": not announced at page load');
  await t.close();
});

test('AC-J28 Rule S2: at 375x812 the preview is fully in view once "Stop camera" shows, and focus stays on "Stop camera"', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-s2', { viewport: PHONE, setup: (page) => fakeCamera(page, null) }); // ux.md AC-J28 "with fakeCamera"
  const { page } = t;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible({ timeout: 30000 }); // Scanning (vendored decoder ready, design.md Rule 119)
  await expect(cameraPreview(page)).toBeVisible();
  await expect.poll(() => fullyInViewport(page, cameraPreview(page)), { message: 'ux.md Rule S2: "Camera preview" fully inside the viewport' }).toBe(true);
  await expect(stopCameraButton(page)).toBeFocused(); // ux.md:61 "Focus stays on Stop camera"
  await stopCameraButton(page).click();
  await expect.poll(() => allStopped(page)).toBe(true);
  await t.close();
});

test('AC-J28 30 s hint: blank image, after 30 s "No barcode found yet..." shows and is announced once, the camera stays on; "Stop camera" gives "Camera off."', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-30s', {
    setup: async (page) => {
      await nativeDetector(page, null); // a blank image reads nothing (detect() resolves []), ux.md:249
      await fakeCamera(page, null); // ux.md AC-J28 "fakeCamera on a blank image"
    },
  });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible(); // Scanning (ux.md:70): the 30 s timer runs from here (design.md Rule 121)
  await expect(shownText(page, NOTHING_READ)).toHaveCount(0);
  await page.clock.runFor(30000); // ux.md AC-J28
  await expect(shownText(page, NOTHING_READ)).toBeVisible(); // ux.md:71
  await page.clock.runFor(30000); // not repeated (ux.md:71 "once", design.md Rule 121)
  await expect.poll(() => statusLog(page)).toContain(NOTHING_READ);
  assert.equal((await statusLog(page)).filter((s) => s === NOTHING_READ).length, 1, 'ux.md AC-J28 "once"');
  assert.ok((await trackStates(page)).every((s) => s === 'live'), 'ux.md:71 "camera keeps running"');
  await expect(stopCameraButton(page)).toBeVisible();

  await stopCameraButton(page).click(); // ux.md AC-J28
  await expect.poll(() => statusLog(page)).toContain(CAMERA_OFF); // ux.md AC-J28 "Camera off."
  assert.equal(await allStopped(page), true, 'ux.md AC-J28 allStopped()');
  await expect(startCameraButton(page)).toBeFocused(); // ux.md:72
  await t.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md F7, F10) ----------

const PRIVACY = 'The camera picture stays on this device. Only the barcode number is sent to Pantry Timer.'; // ux.md:190 row 6
/** ux.md:38 the preview element (present while hidden; DOM order only). */
const previewElement = (page) => page.locator('video[aria-label="Camera preview"]');

test('F10: after Denied the camera message follows the camera button (before the privacy line and the preview); at 375x812 it is inside the viewport while focus stays on "Barcode number"', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-f10-denied', { viewport: PHONE, setup: (page) => denyCamera(page) });
  const { page } = t;
  await startCameraButton(page).click();
  const message = shownText(page, DENIED);
  await expect(message).toBeVisible(); // ux.md:73
  // review-round-1.md F10 "#camera-msg moves in the DOM to directly after the camera button (before the privacy line and the preview)".
  assert.ok(await isBefore(startCameraButton(page), message), 'F10: message after the camera button');
  assert.ok(await isBefore(message, shownText(page, PRIVACY)), 'F10: message before the privacy line');
  assert.ok(await isBefore(message, previewElement(page)), 'F10: message before the preview');
  await expect(barcodeField(page)).toBeFocused(); // ux.md:73; F10 "WITHOUT moving focus"
  await expect.poll(() => fullyInViewport(page, message), { message: 'review-round-1.md F10: the Denied message is inside the 375x812 viewport' }).toBe(true);
  await expect(barcodeField(page)).toBeFocused();
  await t.close();
});

test('F10: at 375x812 the 30 s hint is scrolled into view while scanning, focus stays on "Stop camera"', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-f10-hint', {
    viewport: PHONE,
    setup: async (page) => { await nativeDetector(page, null); await fakeCamera(page, null); }, // ux.md:249, :247 blank image
  });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible();
  await page.clock.runFor(30000); // ux.md:71
  const hint = shownText(page, NOTHING_READ);
  await expect(hint).toBeVisible();
  await expect.poll(() => fullyInViewport(page, hint), { message: 'review-round-1.md F10: the 30 s hint is inside the viewport' }).toBe(true);
  await expect(stopCameraButton(page)).toBeFocused(); // F10 "WITHOUT moving focus"; ux.md:71 "stays"
  await t.close();
});

test('F7: an aria-hidden aiming frame lies over the preview in the camera section; its moving line animates, and nothing in it animates under prefers-reduced-motion', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-f7', { setup: async (page) => { await nativeDetector(page, null); await fakeCamera(page, null); } });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible();
  await expect(cameraPreview(page)).toBeVisible();
  const normal = await aimingFrames(page);
  assert.ok(normal.frames.length >= 1, `review-round-1.md F7 / ux.md:38: an aria-hidden aiming frame over the preview (found ${JSON.stringify(normal)})`);
  assert.ok(normal.frames.some((f) => f.animations.some((a) => a !== 'none')), 'review-round-1.md F7 "moving line" (approved B mock) animates by default');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(async () => (await aimingFrames(page)).frames.every((f) => f.animations.every((a) => a === 'none')),
    { message: 'review-round-1.md F7 / ux.md:38: "moving line off under prefers-reduced-motion"' }).toBe(true);
  await t.close();
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md G7) ----------

test('G7: the aiming frame (still aria-hidden) carries a dark outline: a dark text-shadow, box-shadow or drop-shadow', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j28-g7', { setup: async (page) => { await nativeDetector(page, null); await fakeCamera(page, null); } });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible();
  await expect(cameraPreview(page)).toBeVisible();
  assert.ok((await aimingFrames(page)).frames.length >= 1, 'review-round-2.md G7 "aria-hidden stays": the frame is found as an aria-hidden element over the preview');
  const shadows = await aimingFrameShadows(page);
  assert.ok(shadows.some((s) => s.dark), `review-round-2.md G7 "thin dark outline (text-shadow or drop-shadow ring)"; found ${JSON.stringify(shadows)}`);
  await t.close();
});
