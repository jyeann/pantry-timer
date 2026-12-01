// ux.md AC-J27 (ux.md:266) and journey J27 (ux.md:120-121): camera with the vendored decoder (no native
// BarcodeDetector in Chromium on Linux, ux.md:250). Package A1. design.md Rules 117 and 119 for paths and types.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, expect, TEST_OPTS, fakeCamera, allStopped, lookupRequests, nameField, statusRegion, WASM_PATH,
  cameraCalls, trackStates,
} from './helpers.js';
import {
  openScan, barcodeField, startCameraButton, stopCameraButton, cameraPreview, shownText, statusLog,
  waitVendoredDecoderReady,
} from './a1-extra.js';

const CODE = '5449000000996'; // ux.md AC-J27
const COLA = 'Coca-Cola Original'; // ux.md:238 fixture table
const FOUND_SHOWN = `Found: ${COLA}. Check the name, then enter the expiry date.`; // ux.md:79, row 21
const READY = 'Getting the scanner ready...'; // ux.md:69, row 9
const DECODER_FAILED = 'The scanner could not load. Type the barcode number above.'; // ux.md:76, row 16 (CHANGED for B)
/** About 1 MB of wasm is fetched and compiled after "Start camera" (design.md Rule 119, 20 s readiness limit). */
const DECODE_TIMEOUT = 30000;

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** Hold every request for the wasm until release() (ux.md AC-J27 "Hold the .wasm route"). */
async function holdWasm(page) {
  const held = [];
  await page.route(`**${WASM_PATH}`, (route) => { held.push(route); });
  return {
    held,
    async release() {
      for (const r of held.splice(0)) await r.continue();
      await page.unroute(`**${WASM_PATH}`);
    },
  };
}

/** Record wasm responses: origin, status, content-type (ux.md AC-J27 "from the server origin with content-type application/wasm"). */
function watchWasm(t) {
  const seen = [];
  t.context.on('response', (res) => {
    const u = new URL(res.url());
    if (u.pathname === WASM_PATH) seen.push({ origin: u.origin, status: res.status(), contentType: res.headers()['content-type'] ?? null });
  });
  return seen;
}

test('AC-J27: no native detector: "Getting the scanner ready..." while the .wasm is held; released, it comes from our origin as application/wasm, then Found and all tracks stopped', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j27-ok', { setup: (page) => fakeCamera(page, CODE) }); // ux.md AC-J27
  const { page } = t;
  assert.equal(await page.evaluate(() => typeof window.BarcodeDetector), 'undefined', 'ux.md:250 Chromium on Linux has no native detector');
  const seen = watchWasm(t);
  const gate = await holdWasm(page);

  await startCameraButton(page).click();
  await expect.poll(() => gate.held.length, { message: 'the page requested the .wasm after "Start camera" (ux.md J27)' }).toBeGreaterThan(0);
  await expect(shownText(page, READY)).toBeVisible(); // ux.md AC-J27 "expect Getting the scanner ready..."
  assert.equal(lookupRequests(t).length, 0, 'nothing is decoded while the decoder is not ready');

  await gate.release(); // ux.md AC-J27 "Release"
  // The decoder reads the code and sends the digits (ux.md J26.4, J38), then the lookup answer shows Found.
  await expect.poll(() => lookupRequests(t).length, { timeout: DECODE_TIMEOUT, message: 'the vendored decoder read the code and sent one lookup' }).toBe(1);
  assert.deepEqual(JSON.parse(lookupRequests(t)[0].body), { barcode: CODE }, 'ux.md J38: the digits only');
  await expect(shownText(page, FOUND_SHOWN)).toBeVisible(); // ux.md AC-J27 "then Found"
  await expect(nameField(page)).toHaveValue(COLA); // ux.md J29.1
  assert.ok(seen.length >= 1, 'the .wasm was answered');
  for (const w of seen) {
    assert.equal(w.origin, app.origin, 'ux.md AC-J27 / J38: the .wasm comes from the server origin');
    assert.equal(w.status, 200);
    assert.equal(w.contentType, 'application/wasm', 'ux.md AC-J27 content-type application/wasm (design.md Rule 117)');
  }
  assert.equal(await allStopped(page), true, 'ux.md AC-J27 allStopped()');
  await expect(shownText(page, READY)).toHaveCount(0); // ux.md:69 the loading text is gone once ready
  await t.close(); // change-1 AC-J23: no request left our origin (never a CDN, ux.md J27)
});

test('AC-J27: the .wasm aborted: "The scanner could not load. Type the barcode number above." announced, focus on "Barcode number", camera stopped; the next "Start camera" retries', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j27-fail', { setup: (page) => fakeCamera(page, CODE) });
  const { page } = t;
  await page.route(`**${WASM_PATH}`, (route) => route.abort()); // ux.md AC-J27 "abort the .wasm route"

  await startCameraButton(page).click();
  await expect(shownText(page, DECODER_FAILED)).toBeVisible({ timeout: DECODE_TIMEOUT }); // ux.md AC-J27, ux.md:76
  await expect(statusRegion(page)).toHaveText(DECODER_FAILED); // ux.md:76 "same text"
  await expect(barcodeField(page)).toBeFocused(); // ux.md AC-J27 / ux.md:76 focus "Barcode number"
  await expect.poll(() => allStopped(page), { message: 'ux.md:76 "camera stopped"' }).toBe(true);
  await expect(startCameraButton(page)).toBeVisible(); // ux.md J28 "Start camera stays available for another try"
  assert.equal(lookupRequests(t).length, 0, 'no lookup without a decoder');
  assert.equal((await statusLog(page)).filter((s) => s === DECODER_FAILED).length, 1, 'design.md Rule 122: at most one write per event');

  // design.md Rule 119 "a failed load is retried on the next Start camera press".
  await page.unroute(`**${WASM_PATH}`);
  await startCameraButton(page).click();
  await expect.poll(() => lookupRequests(t).length, { timeout: DECODE_TIMEOUT, message: 'design.md Rule 119: the retried decoder loads and reads the code' }).toBe(1);
  await expect(shownText(page, FOUND_SHOWN)).toBeVisible(); // ux.md:79
  await t.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md F2) ----------

test('F2: while the decoder loads with the stream on, the button reads "Stop camera"; pressing it stops every track, announces "Camera off.", and releasing the wasm later does not start scanning', TEST_OPTS, async () => {
  const t = await openScan(app, 'ana-j27-f2', { setup: (page) => fakeCamera(page, CODE) }); // a readable code: any late scan would send a lookup
  const { page } = t;
  const gate = await holdWasm(page);
  await startCameraButton(page).click();
  await expect.poll(() => gate.held.length, { message: 'the .wasm was requested' }).toBeGreaterThan(0);
  await expect.poll(() => trackStates(page), { message: 'the stream is on' }).toEqual(['live']);
  await expect(shownText(page, READY)).toBeVisible(); // ux.md:69 still loading
  await expect(stopCameraButton(page)).toBeVisible(); // review-round-1.md F2 "the button already reads Stop camera"
  await expect(stopCameraButton(page)).toBeFocused(); // ux.md:36 same element, focus stays on it
  await expect(cameraPreview(page)).toBeVisible(); // F2 "(preview shown)"

  await stopCameraButton(page).click(); // F2 "pressing it stops the camera"
  await expect.poll(() => allStopped(page), { message: 'review-round-1.md F2: every track ended' }).toBe(true);
  await expect.poll(() => statusLog(page)).toContain('Camera off.'); // F2 "("Camera off." announced)"; ux.md row 12
  await expect(startCameraButton(page)).toBeFocused(); // ux.md:72
  const logAtStop = (await statusLog(page)).length;

  const wasmDone = page.waitForResponse((r) => new URL(r.url()).pathname === WASM_PATH, { timeout: DECODE_TIMEOUT });
  await gate.release(); // F2 "does not later start scanning"
  await (await wasmDone).finished();
  await waitVendoredDecoderReady(page); // the shared zxing module is compiled, so the page's pending wait has settled
  await page.clock.runFor(2000); // ten scan-loop periods (design.md Rule 121, 200 ms) on the page clock
  assert.equal(lookupRequests(t).length, 0, 'review-round-1.md F2: no scan after the stop, so no lookup');
  assert.equal(await cameraCalls(page), 1, 'F2: the camera was not asked again');
  assert.equal(await allStopped(page), true, 'F2: tracks stay ended');
  await expect(startCameraButton(page)).toBeVisible();
  const later = (await statusLog(page)).slice(logAtStop);
  assert.ok(!later.includes('Camera on. Point it at a barcode.'), `F2: Scanning is not announced after the stop (later: ${JSON.stringify(later)})`);
  await t.close();
});
