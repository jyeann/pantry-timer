// design.md Testability "Fake-device check" (AC-J27b; TASKS.md package H0 "test 1 decode, test 2 Found"; ticket T3
// step 7). Proves what ux.md's init-script camera helpers bypass (design.md Conflicts C1, C2): the REAL getUserMedia
// under the scan page's Permissions-Policy, the scan page's CSP with 'wasm-unsafe-eval', video.srcObject under
// default-src 'none', and the vendored wasm decoding live video from Chromium's fake camera.
// Steps (design.md Testability fake-device 1-5): draw 5449000000996 with ean-draw.js, screenshot to a temp PNG,
// ffmpeg it to Y4M, launch Chromium with the fake-device flags, context permission 'camera', NO init-script camera
// fake and NO nativeDetector (recordCamera only observes the real call so allStopped() can read the real tracks).
// Without ffmpeg the camera tests skip with design.md's reason; LEAD records a skip as "not verified".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, recordCamera, cameraCalls, allStopped,
  trackStates, lookupRequests, makeFakeVideo, removeFakeVideo, fakeDeviceArgs, WASM_PATH, LOOKUP_PATH,
  nameField, dateField, statusRegion,
} from './helpers.js';

const CODE = '5449000000996'; // design.md Testability fake-device step 1 "Draw 5449000000996"
const NAME = 'Coca-Cola Original'; // design.md Testability fixture row 5449000000996; ux.md setup table
/** Generous wait for the first decode: about 1 MB of wasm is fetched and compiled after "Start camera" (design.md Rule 119, 20 s limit). */
const DECODE_TIMEOUT = 30000;

// design.md Rule 118: the /app/scan page response, and only it.
const SCAN_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'";
const SCAN_PERMISSIONS_POLICY = 'camera=(self), microphone=(), geolocation=(), payment=()'; // design.md Rule 118
const GLOBAL_PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=()'; // design.md Conflict C1 (change-1 Rule 93, server/http/security.js)

let video;
let app;
let browserArgs;

before(async () => {
  video = await makeFakeVideo(CODE);
  if (video.skip) process.stdout.write(`AC-J27b: ${video.skip}\n`);
  // With ffmpeg: the Y4M of the barcode (design.md fake-device step 3). Without: Chromium's built-in fake device,
  // enough for the /app control, which needs a camera to exist so that only the policy can refuse it.
  browserArgs = video.skip
    ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
    : fakeDeviceArgs(video.y4m);
  app = await startApp({ browserArgs });
});

after(async () => {
  await app?.close();
  removeFakeVideo(video);
});

/** Watch document and wasm responses of a page handle. */
function watchResponses(t) {
  const seen = { wasm: [], documents: [] };
  t.context.on('response', async (res) => {
    const u = new URL(res.url());
    if (u.pathname === WASM_PATH) {
      seen.wasm.push({ origin: u.origin, status: res.status(), contentType: res.headers()['content-type'] ?? null });
    }
    if (res.request().resourceType() === 'document') {
      seen.documents.push({ path: u.pathname, status: res.status(), headers: res.headers() });
    }
  });
  return seen;
}

/**
 * Shared flow of tests 1 and 2: sign up from "/", click to /app/scan, press "Start camera" and wait for the decoded
 * code to be sent. Returns {t, seen, lookupReq}.
 */
async function scanFromLiveCamera(email, onApp = app) {
  const t = await newPage(onApp, { permissions: ['camera'] }); // design.md fake-device step 3 "context permissions: ['camera']"
  const { page } = t;
  await recordCamera(page);
  const seen = watchResponses(t);
  await signUpFromEntry(page, email);
  await toScan(page); // design.md fake-device step 4 "Sign up, toScan()"

  // ux.md "Chromium on Linux has no native detector" and design.md step 3 "no nativeDetector": the vendored path runs.
  assert.equal(await page.evaluate(() => typeof window.BarcodeDetector), 'undefined', 'this Chromium has no native BarcodeDetector');
  // ux.md J24.3 / AC-J24 and design.md Rule 119 "Nothing of this runs on page load": no .wasm, no getUserMedia yet.
  assert.deepEqual(seen.wasm, [], 'no .wasm request on arrival (ux.md AC-J24)');
  assert.equal(await cameraCalls(page), 0, 'no getUserMedia call on arrival (ux.md AC-J24)');

  // design.md Rule 118: the scan page document carries the page-scoped headers (camera allowed for self, wasm allowed).
  const scanDoc = seen.documents.filter((d) => d.path === '/app/scan' && d.status === 200).at(-1);
  assert.ok(scanDoc, '/app/scan answered with the page (200)');
  assert.equal(scanDoc.headers['permissions-policy'], SCAN_PERMISSIONS_POLICY, 'design.md Rule 118 Permissions-Policy on /app/scan');
  assert.equal(scanDoc.headers['content-security-policy'], SCAN_CSP, 'design.md Rule 118 CSP on /app/scan');

  const lookupSent = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === LOOKUP_PATH, { timeout: DECODE_TIMEOUT });
  lookupSent.catch(() => {}); // awaited below; avoids an unhandled rejection if the click itself fails
  await page.getByRole('button', { name: 'Start camera', exact: true }).click(); // ux.md copy row 5
  const lookupReq = await lookupSent;
  return { t, seen, lookupReq };
}

test('decodes a live fake camera stream: wasm from our origin, one lookup with exactly the digits, no CSP violation, camera stopped', TEST_OPTS, async (tc) => {
  if (video.skip) { tc.skip(video.skip); return; } // design.md Testability "t.skip('ffmpeg not found: ...')"
  const { t, seen, lookupReq } = await scanFromLiveCamera('ana-j27b-1@test.local');
  const { page } = t;
  await lookupReq.response(); // let the lookup finish (any status: this test is about the decode, ticket T3 step 5)

  // ux.md AC-J27 / J38 and design.md Rule 117: the .wasm came from the server origin with content-type application/wasm.
  assert.ok(seen.wasm.length >= 1, `the .wasm ${WASM_PATH} was requested`);
  for (const w of seen.wasm) {
    assert.equal(w.origin, app.origin, 'the .wasm comes from our origin (ux.md J27, J38)');
    assert.equal(w.status, 200);
    assert.equal(w.contentType, 'application/wasm', 'design.md Rule 117 / ux.md AC-J27 content-type');
  }

  // ux.md J26.4 + design.md Rule 120/121: on a valid read all tracks stop (the real fake-device tracks).
  await expect.poll(() => allStopped(page), { message: 'every track of the stream ended after the read (ux.md J26.4, J37)' }).toBe(true);
  assert.ok((await trackStates(page)).length >= 1, 'the real getUserMedia gave a stream (camera=(self) allowed it)');

  // ticket T3 step 7 / ux.md AC-J25.3, AC-J38: exactly one lookup, whose body is exactly the digits.
  const lookups = lookupRequests(t);
  assert.equal(lookups.length, 1, 'exactly one POST /api/lookup');
  assert.equal(lookups[0].body, JSON.stringify({ barcode: CODE }), 'design.md API: body {"barcode":"5449000000996"} and nothing else');

  // design.md Testability fake-device step 4: no CSP violation (securitypolicyviolation listener records none).
  assert.deepEqual(await t.cspViolations(), [], 'no securitypolicyviolation events on /app/scan');
  assert.deepEqual(t.cspConsole, [], 'no Content Security Policy console errors');

  // design.md fake-device step 4 "no request to another origin" (change-1 AC-J23 guard).
  await t.close();
});

test('shows Found "Coca-Cola Original" from the live stream and asks the fixture exactly once for that code', TEST_OPTS, async (tc) => {
  if (video.skip) { tc.skip(video.skip); return; } // design.md Testability
  // Own app (fresh database), not the shared one: test 1 already looked up the same code, and the server keeps a
  // found name in product_names for 30 days (design.md Rule 110, ADR-0011), so on the shared app this lookup would be
  // a cache hit and never reach the fixture. fixture.reset() clears only the fixture's log, not that cache.
  const own = await startApp({ browserArgs });
  tc.after(() => own.close());
  const { t } = await scanFromLiveCamera('ana-j27b-2@test.local', own);
  const { page } = t;

  // ux.md copy row 21 and state "Found"; design.md Testability step 4 "then Found 'Coca-Cola Original'".
  await expect(page.getByText(`Found: ${NAME}. Check the name, then enter the expiry date.`, { exact: true })).toBeVisible({ timeout: DECODE_TIMEOUT });
  await expect(statusRegion(page)).toHaveText(`Found ${NAME}. Check the name, then enter the expiry date.`); // ux.md row 21 (announced)
  await expect(nameField(page)).toHaveValue(NAME); // ux.md J29.1 "Name filled with the product name"
  await expect(dateField(page)).toBeFocused(); // ux.md state table Found: focus "Expiry date"
  await expect(page.getByRole('button', { name: 'Start camera', exact: true })).toBeVisible(); // ux.md J26.4 "the button reads Start camera"
  assert.equal(await allStopped(page), true, 'ux.md J26.4: all tracks stopped after the read');

  // ux.md AC-J25.3 / AC-J38: one lookup request, whose only scan data is the digits.
  const lookups = lookupRequests(t);
  assert.equal(lookups.length, 1, 'exactly one POST /api/lookup');
  assert.equal(lookups[0].body, JSON.stringify({ barcode: CODE }), 'design.md API request {"barcode": string}');

  // design.md Rules 107, 113 and Security notes "What leaves the server": one upstream GET with exactly this path,
  // query, User-Agent and Accept, and no cookie.
  assert.equal(own.fixture.requests.length, 1, 'exactly one request reached the fixture');
  const [up] = own.fixture.requests;
  assert.equal(up.method, 'GET');
  assert.equal(up.path, `/api/v2/product/${CODE}.json`); // design.md Rule 107
  assert.equal(up.search, '?fields=code,product_name'); // design.md Rule 107
  assert.equal(up.headers['user-agent'], 'PantryTimer/0.3 (local prototype)'); // design.md Rule 107, LOOKUP.USER_AGENT
  assert.equal(up.headers.accept, 'application/json'); // design.md Rule 107
  assert.equal(up.headers.cookie, undefined); // design.md Security notes "No cookies"

  assert.deepEqual(await t.cspViolations(), [], 'no securitypolicyviolation events');
  await t.close();
});

test('control: /app keeps camera=() and its getUserMedia rejects with NotAllowedError', TEST_OPTS, async () => {
  const t = await newPage(app, { permissions: ['camera'] }); // same browser flags and permission as the camera tests
  const { page } = t;
  const seen = watchResponses(t);
  await signUpFromEntry(page, 'ana-j27b-control@test.local');

  // design.md Conflict C1 / Rule 118 "every other response keeps the global values".
  const appDoc = seen.documents.filter((d) => d.path === '/app' && d.status === 200).at(-1);
  assert.ok(appDoc, '/app answered with the page');
  assert.equal(appDoc.headers['permissions-policy'], GLOBAL_PERMISSIONS_POLICY);

  // design.md Testability fake-device step 5: "navigator.mediaDevices.getUserMedia rejects with NotAllowedError there".
  const outcome = await page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false })
    .then((s) => { s.getTracks().forEach((tr) => tr.stop()); return 'resolved'; }, (e) => e.name));
  assert.equal(outcome, 'NotAllowedError');
  await t.close();
});
