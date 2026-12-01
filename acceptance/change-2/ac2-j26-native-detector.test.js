// ux.md AC-J26 (ux.md:264) and journey J26 (ux.md:114-118): camera with the native BarcodeDetector. Package A1.
// The init-script fakes (fakeCamera, nativeDetector) come from helpers.js (ux.md:246-252).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, fakeCamera, nativeDetector, allStopped, trackStates, lookupRequests, nameField,
  dateField, WASM_PATH, PONYFILL_PATH, cameraCalls,
} from './helpers.js';
import {
  openScan, startCameraButton, stopCameraButton, cameraPreview, shownText, statusLog, observeCamera, observeDetector,
  cameraConstraints, detectorFormats, detectCalls, releaseCamera, hangingNativeDetector,
} from './a1-extra.js';

const CODE = '5449000000996'; // ux.md AC-J26
const COLA = 'Coca-Cola Original'; // ux.md:238 fixture table
const SCANNING = 'Camera on. Point it at a barcode.'; // ux.md:70, row 10
const FOUND_ANNOUNCED = `Found ${COLA}. Check the name, then enter the expiry date.`; // ux.md:79, row 21
const FOUND_SHOWN = `Found: ${COLA}. Check the name, then enter the expiry date.`; // ux.md:79, row 21
const ASKING = 'Your browser is asking to use the camera. Choose Allow to scan.'; // ux.md:68, row 8
const PRIVACY = 'The camera picture stays on this device. Only the barcode number is sent to Pantry Timer.'; // ux.md:190 row 6
const CAMERA_OFF = 'Camera off.'; // ux.md:72, row 12

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const decoderRequests = (t) => t.requests.filter((r) => r.path.startsWith(WASM_PATH) || r.path.startsWith(PONYFILL_PATH) || /\.wasm(\?|$)/.test(r.path));

test('AC-J26: native detector + fake camera: "Camera on..." announced, then Found, all tracks stopped, button "Start camera", no .wasm', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j26-found', {
    setup: async (page) => {
      await nativeDetector(page, CODE); // ux.md AC-J26
      await fakeCamera(page, CODE); // ux.md AC-J26
      await observeDetector(page);
      await observeCamera(page);
    },
  });
  const { page } = t;
  await startCameraButton(page).click(); // ux.md AC-J26

  await expect(shownText(page, FOUND_SHOWN)).toBeVisible(); // ux.md AC-J26 "then Found", ux.md:79
  const log = await statusLog(page);
  const iScan = log.indexOf(SCANNING);
  const iFound = log.indexOf(FOUND_ANNOUNCED);
  assert.ok(iScan >= 0, `ux.md AC-J26: status "${SCANNING}" was announced (log: ${JSON.stringify(log)})`);
  assert.ok(iFound > iScan, `ux.md AC-J26: Found announced after Scanning (log: ${JSON.stringify(log)})`);
  await expect(nameField(page)).toHaveValue(COLA); // ux.md J29.1
  await expect(dateField(page)).toBeFocused(); // ux.md:79 Found focus "Expiry date"
  assert.equal(await allStopped(page), true, 'ux.md AC-J26 allStopped() / J26.4 "all tracks stop"');
  await expect(startCameraButton(page)).toBeVisible(); // ux.md AC-J26 / J26.4 button "Start camera"
  await expect(cameraPreview(page)).toBeHidden(); // ux.md J26.4 "the preview hides"
  assert.deepEqual(decoderRequests(t), [], 'ux.md AC-J26: no .wasm request with a native detector (design.md Rule 119)');

  // ux.md J26.3: rear camera preferred, video only; formats ean_13, ean_8, upc_a.
  const [constraints] = await cameraConstraints(page);
  const facing = constraints?.video?.facingMode;
  assert.ok(facing === 'environment' || facing?.ideal === 'environment' || facing?.exact === 'environment',
    `ux.md J26.3 facingMode "environment" (design.md Rule 120: { ideal: 'environment' }); got ${JSON.stringify(constraints)}`);
  assert.ok(!constraints.audio, 'design.md Rule 120 / Security notes: audio: false');
  const formats = (await detectorFormats(page)).at(-1);
  assert.deepEqual([...(formats ?? [])].sort(), ['ean_13', 'ean_8', 'upc_a'], 'ux.md J26.3 formats asked: ean_13, ean_8, upc_a');
  assert.deepEqual(JSON.parse(lookupRequests(t)[0].body), { barcode: CODE }, 'ux.md J38: the lookup carries the digits only');
  await t.close();
});

test('J26.1-2: privacy line visible before the prompt; "Permission asked" text while the browser asks; focus stays on the button', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j26-ask', {
    setup: async (page) => {
      await nativeDetector(page, null); // nothing read: stays Scanning
      await fakeCamera(page, null);
      await observeCamera(page, { hold: true }); // getUserMedia answers only after releaseCamera()
    },
  });
  const { page } = t;
  await expect(shownText(page, PRIVACY)).toBeVisible(); // ux.md J26.1 "visible before the prompt appears"
  await startCameraButton(page).click();
  await expect(shownText(page, ASKING)).toBeVisible(); // ux.md:68 Permission asked
  await expect(page.getByRole('button', { name: /^(Start|Stop) camera$/ })).toBeFocused(); // ux.md:68 "stays on button"
  assert.ok(!(await statusLog(page)).includes(ASKING), 'ux.md:68 Permission asked is not announced');
  await releaseCamera(page);
  await expect(stopCameraButton(page)).toBeVisible(); // ux.md:70 Scanning: button now "Stop camera"
  await expect(stopCameraButton(page)).toBeFocused(); // ux.md:70 "stays on Stop camera" (same element, ux.md:36)
  await expect(cameraPreview(page)).toBeVisible(); // ux.md:70 preview shown
  await expect(shownText(page, ASKING)).toHaveCount(0); // the prompt text is gone once the browser answered
  await expect.poll(() => statusLog(page)).toContain(SCANNING); // ux.md:70 announced
  await t.close();
});

test('J26.3: a read with a wrong check digit is ignored and scanning continues; "Stop camera" ends every track', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j26-bad', {
    setup: async (page) => {
      await nativeDetector(page, '5449000000997'); // design.md:322 an invalid check digit (Rule 104 / Testability)
      await fakeCamera(page, null);
    },
  });
  const { page } = t;
  await startCameraButton(page).click();
  await expect(stopCameraButton(page)).toBeVisible(); // ux.md:70 Scanning
  await expect.poll(() => detectCalls(page), { message: 'design.md Rule 121: detect() keeps being called' }).toBeGreaterThanOrEqual(3);
  assert.equal(lookupRequests(t).length, 0, 'ux.md J26.3: codes failing the check digit are ignored (no lookup)');
  assert.ok((await trackStates(page)).every((s) => s === 'live'), 'ux.md J26.3: scanning continues, camera still on');
  await expect(stopCameraButton(page)).toBeVisible();

  await stopCameraButton(page).click(); // ux.md:72 Camera stopped by person
  await expect(startCameraButton(page)).toBeVisible();
  await expect(startCameraButton(page)).toBeFocused(); // ux.md:72 "stays on Start camera"
  await expect(cameraPreview(page)).toBeHidden(); // ux.md:72 "preview hidden"
  await expect.poll(() => statusLog(page)).toContain(CAMERA_OFF); // ux.md:72 announced "Camera off."
  assert.equal(await allStopped(page), true, 'ux.md J37 "Stop camera" stops all tracks');
  await t.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md F13) ----------

test('F13: a native getSupportedFormats() that never answers is raced against the 20 s load timeout, then the vendored decoder or Decoder failed takes over', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j26-f13', {
    setup: async (page) => {
      await hangingNativeDetector(page);
      await fakeCamera(page, CODE);
    },
  });
  const { page } = t;
  await startCameraButton(page).click();
  await expect.poll(() => cameraCalls(page), { message: 'the camera was asked' }).toBe(1);
  await page.clock.runFor(20000); // review-round-1.md F13 "the same 20 s load timeout" (design.md Rule 119), page clock
  const decoderFailed = shownText(page, 'The scanner could not load. Type the barcode number above.'); // ux.md:76, row 16
  // F13 "then falls back to the vendored decoder or Decoder failed": either is accepted, never stuck.
  await expect.poll(async () => decoderRequests(t).length > 0 || (await decoderFailed.count()) > 0,
    { timeout: 30000, message: 'review-round-1.md F13: after 20 s the page used the vendored decoder or showed Decoder failed' }).toBe(true);
  await t.close();
});
