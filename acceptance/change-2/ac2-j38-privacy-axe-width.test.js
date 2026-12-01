// ux.md AC-J38 Privacy, own origin, attribution, axe and width (journey J38; M4; Accessibility section).
// design.md Security notes "Privacy", Rules 117 (wasm type), 128 (attribution); change-1 AC-J21/AC-J23 for axe and the
// own-origin guard (installed by newPage). Flows re-run here (condensed): AC-J25 typed, AC-J29 add, AC-J26 native,
// AC-J27 vendored.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, add, seedItems, nameField, statusRegion,
  fakeCamera, nativeDetector, denyCamera, allStopped, lookupRequests, WASM_PATH,
} from './helpers.js';
import {
  typedFound, addOnScan, shown, barcodeField, lookUpButton, startCameraButton, stopCameraButton, undoButton,
  attribution, foundVisible, LIMIT_MSG, OFFLINE_BANNER, ADDING_PAUSED, checkHeading, holdRequests,
} from './a2-extra.js';
import { LOOKUP_PATH } from './helpers.js';
import { dateField, addButton, plusDays, requestsMatching } from './helpers.js';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag22aa']; // ux.md AC-J38
const PHONE = { width: 375, height: 812 }; // ux.md AC-J38
const SMALL = { width: 320, height: 640 }; // ux.md AC-J38
const NAME = 'Coca-Cola Original'; // ux.md setup table 5449000000996
const MAX_BODY = 1024; // ux.md AC-J38 "no body larger than 1 KiB"
const BANNED_TYPES = /^(image\/|multipart\/|application\/octet-stream)/i; // ux.md AC-J38
const DECODE_TIMEOUT = 30000; // vendored wasm load after "Start camera" (design.md Rule 119: 20 s limit)

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/**
 * Record every request of the context with its body size, content type and the page it was made on
 * (ux.md AC-J38 "every request made on /app/scan").
 */
function recordBodies(t) {
  const out = [];
  t.context.on('request', (req) => {
    let on = null;
    try { on = new URL(req.frame().url()).pathname; } catch { on = null; }
    const buf = req.postDataBuffer();
    out.push({ url: req.url(), method: req.method(), on, size: buf ? buf.length : 0, type: req.headers()['content-type'] ?? null });
  });
  return out;
}

/** ux.md AC-J38 privacy assertions over one page handle. */
function assertPrivacy(t, bodies, expectedDigits) {
  const foreign = t.requests.filter((r) => r.origin !== app.origin && !r.url.startsWith('data:'));
  assert.deepEqual(foreign.map((r) => r.url), [], 'ux.md AC-J38: every request origin is the server');
  const onScan = bodies.filter((b) => b.on === '/app/scan');
  assert.ok(onScan.length > 0, 'requests were made on /app/scan');
  for (const b of onScan) {
    assert.ok(b.size <= MAX_BODY, `ux.md AC-J38: ${b.method} ${b.url} body ${b.size} bytes > 1 KiB`);
    assert.ok(!(b.type && BANNED_TYPES.test(b.type)), `ux.md AC-J38: ${b.method} ${b.url} has content type ${b.type}`);
  }
  // ux.md AC-J38 "the lookup request to contain the digits and nothing else"; design.md API body {"barcode": string}.
  const lookups = lookupRequests(t);
  assert.deepEqual(lookups.map((l) => JSON.parse(l.body)), expectedDigits.map((d) => ({ barcode: d })));
}

test('typed lookups and an add (AC-J25, AC-J29) send only the digits, small JSON bodies, and only to our server', TEST_OPTS, async () => {
  const t = await newPage(app);
  const bodies = recordBodies(t);
  const { page } = t;
  await signUpFromEntry(page, 'ana-j38a@test.local');
  await toScan(page);
  await expect(attribution(page)).toBeVisible(); // ux.md J38 "at all times"
  await typedFound(page, '5 449000 000996', NAME); // ux.md AC-J25.3 (spaces removed before sending)
  assert.equal((await addOnScan(page, 3)).status(), 201); // ux.md AC-J29
  await typedFound(page, '737628064502', 'Peanut noodles'); // ux.md AC-J25.5
  await typedFound(page, '96385074', 'Mints'); // ux.md AC-J25.5
  await expect(attribution(page)).toBeVisible();
  assertPrivacy(t, bodies, ['5449000000996', '737628064502', '96385074']); // ux.md J25.4 "server normalises 12 digits"
  await t.close();
});

test('camera scans with the native detector (AC-J26) and the vendored decoder (AC-J27) send only the digits; the wasm comes from our origin as application/wasm', TEST_OPTS, async () => {
  // AC-J26: native detector.
  const n = await newPage(app);
  const nBodies = recordBodies(n);
  await nativeDetector(n.page, '5449000000996');
  await fakeCamera(n.page, '5449000000996');
  await signUpFromEntry(n.page, 'bo-j38b@test.local', 'Bo');
  await toScan(n.page);
  await startCameraButton(n.page).click();
  await expect(shown(n.page, foundVisible(NAME))).toBeVisible({ timeout: DECODE_TIMEOUT });
  assert.equal(await allStopped(n.page), true);
  assert.equal(n.requests.filter((r) => r.path.endsWith('.wasm')).length, 0, 'ux.md AC-J26: no .wasm request');
  assertPrivacy(n, nBodies, ['5449000000996']);
  await n.close();

  // AC-J27: vendored decoder (no native detector in this Chromium).
  const v = await newPage(app);
  const vBodies = recordBodies(v);
  const wasm = [];
  v.context.on('response', (res) => {
    const u = new URL(res.url());
    if (u.pathname.endsWith('.wasm')) wasm.push({ origin: u.origin, path: u.pathname, type: res.headers()['content-type'] ?? null });
  });
  await fakeCamera(v.page, '5449000000996');
  await signUpFromEntry(v.page, 'cy-j38b@test.local', 'Cy');
  await toScan(v.page);
  await startCameraButton(v.page).click();
  await expect(shown(v.page, foundVisible(NAME))).toBeVisible({ timeout: DECODE_TIMEOUT });
  assert.ok(wasm.length >= 1, 'ux.md AC-J27: the .wasm was fetched');
  for (const w of wasm) {
    assert.deepEqual(w, { origin: app.origin, path: WASM_PATH, type: 'application/wasm' }, 'ux.md J38 / AC-J27: wasm from our origin with application/wasm');
  }
  assertPrivacy(v, vBodies, ['5449000000996']);
  await v.close();
});

async function expectNoAxeViolations(page, label) {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const result = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    const summary = result.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target}`);
    assert.deepEqual(summary, [], `axe violations on /app/scan, ${label}, ${colorScheme}`);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('axe: Idle, field error, Found with the duplicate note and the Undo toast have no violations in light and dark', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'di-j38c@test.local', 'Di');
  await add(page, NAME, 3); // for the duplicate note (ux.md AC-J33 setup)
  await toScan(page);
  await expectNoAxeViolations(page, 'Idle');

  await barcodeField(page).press('Enter'); // ux.md AC-J25.1 empty -> field error
  await expect(shown(page, 'Enter the barcode number.')).toBeVisible(); // ux.md copy row 18
  await expectNoAxeViolations(page, 'field error');

  await typedFound(page, '5449000000996', NAME);
  await expect(shown(page, `Already in your list: ${NAME}, 3 days left. Adding it again makes a second entry.`)).toBeVisible(); // ux.md J33.2
  await expectNoAxeViolations(page, 'Found with duplicate note');

  assert.equal((await addOnScan(page, 7)).status(), 201);
  await expect(undoButton(page)).toBeVisible(); // ux.md Screen item 8
  await expectNoAxeViolations(page, 'Undo toast');
  await expect(attribution(page)).toBeVisible();
  await t.close();
});

test('axe: Scanning and Denied have no violations in light and dark', TEST_OPTS, async () => {
  const s = await newPage(app);
  await fakeCamera(s.page, null);
  await nativeDetector(s.page, null);
  await signUpFromEntry(s.page, 'ed-j38d@test.local', 'Ed');
  await toScan(s.page);
  await startCameraButton(s.page).click();
  await expect(stopCameraButton(s.page)).toBeVisible(); // ux.md state Scanning
  await expect(statusRegion(s.page)).toHaveText('Camera on. Point it at a barcode.'); // ux.md copy row 10
  await expectNoAxeViolations(s.page, 'Scanning');
  await stopCameraButton(s.page).click();
  await s.close();

  const d = await newPage(app);
  await denyCamera(d.page);
  await signUpFromEntry(d.page, 'fa-j38d@test.local', 'Fa');
  await toScan(d.page);
  await startCameraButton(d.page).click();
  await expect(shown(d.page, 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.')).toBeVisible(); // ux.md copy row 13
  await expectNoAxeViolations(d.page, 'Denied');
  await d.close();
});

test('axe: Limit reached on open has no violations in light and dark', TEST_OPTS, async () => {
  const t = await newPage(app);
  await signUpFromEntry(t.page, 'gu-j38e@test.local', 'Gu');
  await seedItems(app, 'gu-j38e@test.local', 30);
  await toScan(t.page);
  await expect(shown(t.page, LIMIT_MSG)).toBeVisible(); // ux.md state "Limit reached on open"
  await expectNoAxeViolations(t.page, 'Limit reached on open');
  await expect(attribution(t.page)).toBeVisible();
  await t.close();
});

const overflow = (page) => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));

test('at 320x640 and 375x812 Idle does not scroll sideways, and at 375x812 "Start camera" is fully in the first viewport', TEST_OPTS, async () => {
  for (const viewport of [SMALL, PHONE]) {
    const t = await newPage(app, { viewport });
    const { page } = t;
    await signUpFromEntry(page, `i${viewport.width}-j38f@test.local`, 'Wi');
    await toScan(page);
    const idle = await overflow(page);
    assert.ok(idle.scrollWidth <= idle.innerWidth, `Idle at ${viewport.width}: scrollWidth ${idle.scrollWidth} > ${idle.innerWidth}`); // ux.md AC-J38
    if (viewport === PHONE) {
      // ux.md AC-J38 "fully inside the first viewport without scrolling"; Accessibility "on the first phone screen (375x812) in Idle".
      assert.equal(await page.evaluate(() => window.scrollY), 0, 'no scrolling happened');
      const box = await startCameraButton(page).boundingBox();
      assert.ok(box, '"Start camera" is rendered');
      assert.ok(box.y >= 0 && box.x >= 0 && box.y + box.height <= PHONE.height && box.x + box.width <= PHONE.width,
        `"Start camera" at ${JSON.stringify(box)} is not fully inside 375x812`);
    }
    await t.close();
  }
});

test('at 320x640 and 375x812 Found does not scroll sideways', TEST_OPTS, async () => {
  for (const viewport of [SMALL, PHONE]) {
    const t = await newPage(app, { viewport });
    const { page } = t;
    await signUpFromEntry(page, `f${viewport.width}-j38g@test.local`, 'Fo');
    await toScan(page);
    await typedFound(page, '5449000000996', NAME);
    await expect(lookUpButton(page)).toBeVisible();
    const found = await overflow(page);
    assert.ok(found.scrollWidth <= found.innerWidth, `Found at ${viewport.width}: scrollWidth ${found.scrollWidth} > ${found.innerWidth}`); // ux.md AC-J38
    await t.close();
  }
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md), new checks ----------

/** Found, Expiry date filled, then the server becomes unreachable and the 10 s poll notices (change-1 Rule 76/77, ux.md "Our server down"). */
async function offlineWithCheckOpen(t, email) {
  const { page } = t;
  await signUpFromEntry(page, email, 'Of');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  await dateField(page).fill(plusDays(3));
  await page.route('/api/**', (r) => r.abort()); // change-1 AC-J21.6 (these aborts are not counted by the guard)
  await page.clock.runFor(10000); // one poll interval (design.md Rule 124 "createPoller (10 s ...)")
  await expect(page.getByRole('alert').filter({ hasText: OFFLINE_BANNER })).toBeVisible(); // ux.md state "Our server down"
  await expect(checkHeading(page)).toBeVisible();
}

test('F8: offline, "Add item" stays focusable, is aria-disabled, is described by "Adding is paused...", and a click sends nothing', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await offlineWithCheckOpen(t, 'of-j38h@test.local');
  await expect(addButton(page)).toHaveAttribute('aria-disabled', 'true'); // review-round-1.md F8
  // F8 "keeps focusability": aria-disabled only, never the disabled attribute (Playwright's toBeEnabled counts aria-disabled as disabled).
  await expect(addButton(page)).not.toHaveAttribute('disabled');
  await addButton(page).focus();
  await expect(addButton(page)).toBeFocused();
  await expect(addButton(page)).toHaveAccessibleDescription(new RegExp(ADDING_PAUSED.replace(/\./g, '\\.'))); // F8 "in its aria-describedby"
  const before = requestsMatching(t, 'POST', /^\/api\/items$/).length;
  await addButton(page).click({ force: true }); // force: the button looks and reports disabled by design (F8)
  await page.keyboard.press('Enter');
  await expect(addButton(page)).toBeFocused();
  assert.equal(requestsMatching(t, 'POST', /^\/api\/items$/).length, before, 'F8 "click does nothing": no POST /api/items');
  await expect(statusRegion(page)).not.toContainText('Added');
  await t.close();
});

test('axe: Offline with Check and add open has no violations in light and dark', TEST_OPTS, async () => {
  const t = await newPage(app);
  await offlineWithCheckOpen(t, 'of-j38i@test.local');
  await expectNoAxeViolations(t.page, 'Offline with Check and add open'); // review round 1 new state; ux.md AC-J38 tags
  await t.close();
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md), new checks ----------

test('G8: while a lookup runs, the aria-disabled "Add item" is described by the "Looking up ..." result line', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'g8-j38@test.local', 'Ga');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME); // Check and add open (review-round-1.md F1: it stays open during a new lookup)
  const hold = await holdRequests(page, 'POST', LOOKUP_PATH);
  await barcodeField(page).fill('96385074');
  await lookUpButton(page).click();
  await hold.held;
  await expect(shown(page, 'Looking up 96385074...')).toBeVisible(); // ux.md copy row 19
  await expect(addButton(page)).toHaveAttribute('aria-disabled', 'true'); // review-round-1.md F1
  // review-round-2.md G8 "the disabled Add item points aria-describedby at #result (no new string)".
  const describedByLookingUp = await addButton(page).evaluate((b) => (b.getAttribute('aria-describedby') || '')
    .split(/\s+/).filter(Boolean).some((id) => {
      const el = document.getElementById(id);
      return el !== null && el.textContent.trim() === 'Looking up 96385074...';
    }));
  assert.equal(describedByLookingUp, true, 'G8: aria-describedby of "Add item" names the element whose text is "Looking up 96385074..."');
  await expect(addButton(page)).toHaveAccessibleDescription(/Looking up 96385074\.\.\./);
  await hold.release();
  await expect(shown(page, foundVisible('Mints'))).toBeVisible();
  await t.close();
});
