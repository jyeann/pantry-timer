// /app/scan shell, the /app link and the slice page module (change 2 ux.md Screen /app/scan, copy rows 1 to 30;
// design.md Rules 119 to 122, 126, 127; tickets T2 and T3 step 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocument, el } from './fake-dom.js';
import { SCAN, SYNC, errorMessage } from '../src/shared/copy.js';
import { createPage } from '../src/client/pages/app-scan.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = (name) => fs.readFileSync(path.join(root, 'public', `${name}.html`), 'utf8');

test('SCAN copy is ux.md rows 1 to 30 verbatim (spot checks of every camera row)', () => {
  assert.equal(SCAN.appLink, 'Scan a barcode');
  assert.equal(SCAN.title, 'Scan a barcode · Pantry Timer');
  assert.equal(SCAN.startCamera, 'Start camera');
  assert.equal(SCAN.stopCamera, 'Stop camera');
  assert.equal(SCAN.scanning, 'Camera on. Point it at a barcode.');
  assert.equal(SCAN.stopped, 'Camera off.');
  assert.equal(SCAN.permissionAsked, 'Your browser is asking to use the camera. Choose Allow to scan.');
  assert.equal(SCAN.decoderLoading, 'Getting the scanner ready...');
  assert.equal(SCAN.decoderFailed, 'The scanner could not load. Type the barcode number above.');
  assert.equal(SCAN.cameraError.denied, 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.');
  assert.equal(SCAN.cameraError.no_camera, 'No camera found. Type the barcode number above.');
  assert.equal(SCAN.cameraError.busy, 'The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above.');
  assert.equal(SCAN.cameraError.no_camera, SCAN.noCamera);
  assert.equal(SCAN.lookingUp('5449000000996'), 'Looking up 5449000000996...');
  assert.equal(SCAN.barcodeLine('5449000000996'), 'Barcode: 5449000000996');
  assert.equal(SCAN.attribution, 'Product data from Open Food Facts');
});

test('public/app.html has the link "Scan a barcode" inside #add-form, right after .row (Rule 126)', () => {
  const html = page('app');
  const form = /<form id="add-form"[\s\S]*?<\/form>/.exec(html)[0];
  assert.match(form, /<\/button><\/div>\n<\/div>\n<p class="scan-link"><a href="\/app\/scan">Scan a barcode<\/a><\/p>/);
});

test('public/app-scan.html has the ux.md layout B order and the slice ids, with copy from SCAN', () => {
  const html = page('app-scan');
  assert.ok(html.includes(`<title>${SCAN.title}</title>`));
  assert.ok(html.includes('src="/src/client/pages/app-scan.js"'));
  const order = [
    `<h1 id="title" tabindex="-1">${SCAN.h1}</h1>`,
    '<p class="back"><a id="back-link" href="/app">Back to the list</a></p>',
    `>${SCAN.intro}<`,
    `>${SCAN.typeHeading}<`,
    '<label for="barcode">Barcode number</label>',
    `>${SCAN.fieldHint}<`,
    `<button id="lookup" class="add" type="button">${SCAN.lookUp}</button>`,
    `>${SCAN.cameraHeading}<`,
    `<button id="camera-button" class="btn-outline full" type="button">${SCAN.startCamera}</button>`,
    '<p id="camera-msg"></p>', // AMEND review-round-1.md F10: right after the camera button
    `>${SCAN.privacy}<`,
    `aria-label="${SCAN.videoLabel}"`,
    '<div class="aim" aria-hidden="true">', // review-round-1.md F7
    '<p id="result"></p>',
    `>${SCAN.checkHeading}<`,
    '<p id="barcode-line"></p>',
    `>${SCAN.attribution}<`,
  ];
  let at = -1;
  for (const s of order) {
    const i = html.indexOf(s);
    assert.ok(i > at, `${s} in order`);
    at = i;
  }
  assert.match(html, /<video id="preview" class="preview" muted playsinline aria-label="Camera preview" hidden><\/video>/);
  assert.doesNotMatch(html, /\b(autoplay|controls)\b/);
});

// ---------- page module with the fake DOM ----------

function fakeTimers() {
  let now = 0;
  let seq = 0;
  const timeouts = new Map();
  const intervals = new Map();
  return {
    setTimeout(fn, ms) { seq += 1; timeouts.set(seq, { fn, at: now + ms }); return seq; },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(fn, ms) { seq += 1; intervals.set(seq, { fn, ms, next: now + ms }); return seq; },
    clearInterval(id) { intervals.delete(id); },
    async advance(ms) {
      for (let i = 0; i < ms; i += 1) {
        now += 1;
        for (const [id, t] of [...timeouts]) if (t.at <= now) { timeouts.delete(id); t.fn(); }
        for (const t of [...intervals.values()]) if (t.next <= now) { t.next += t.ms; t.fn(); await settle(); }
      }
    },
  };
}
const settle = async () => { for (let i = 0; i < 10; i += 1) await new Promise((r) => setImmediate(r)); };

function buildDoc() {
  const doc = createDocument();
  doc.head = doc.createElement('head');
  const listeners = {};
  doc.addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  doc.fire = (type, e = {}) => { for (const fn of listeners[type] ?? []) fn(e); };
  const b = doc.body;
  el(doc, b, 'nav', { id: 'account' });
  const offline = el(doc, b, 'div', { id: 'offline', role: 'alert', hidden: true });
  el(doc, offline, 'p', { id: 'offline-text' });
  el(doc, offline, 'button', { id: 'retry', text: 'Try again' });
  el(doc, b, 'h1', { id: 'title', tabindex: '-1' });
  el(doc, b, 'a', { id: 'back-link', href: '/app', text: 'Back to the list' });
  el(doc, b, 'p', { id: 'counter' });
  el(doc, b, 'p', { id: 'limit-warning', hidden: true });
  el(doc, b, 'p', { id: 'read-only', hidden: true });
  el(doc, b, 'p', { id: 'limit-reached', hidden: true });
  const typed = el(doc, b, 'section', { id: 'typed' });
  el(doc, typed, 'input', { id: 'barcode', 'aria-describedby': 'barcode-hint' });
  el(doc, typed, 'p', { id: 'barcode-hint' });
  el(doc, typed, 'p', { id: 'barcode-error', hidden: true });
  el(doc, typed, 'button', { id: 'lookup', class: 'add', text: 'Look up' });
  const cam = el(doc, b, 'section', { id: 'camera' });
  el(doc, cam, 'button', { id: 'camera-button', class: 'btn-outline full', text: 'Start camera' });
  const video = el(doc, cam, 'video', { id: 'preview', hidden: true });
  video.readyState = 4;
  // Rule S2: a phone viewport (innerHeight 812 in the harness) with the preview starting below it.
  video.rect = { top: 900, bottom: 1140 };
  video.getBoundingClientRect = () => video.rect;
  video.scrolls = [];
  video.scrollIntoView = (o) => { video.scrolls.push(o); };
  el(doc, cam, 'p', { id: 'camera-msg' });
  el(doc, b, 'p', { id: 'result' });
  const check = el(doc, b, 'section', { id: 'check', hidden: true });
  el(doc, check, 'h2', { id: 'check-h', text: 'Check and add' });
  el(doc, check, 'p', { id: 'barcode-line' });
  el(doc, check, 'button', { id: 'retry-lookup', hidden: true, text: 'Try the lookup again' });
  const form = el(doc, check, 'form', { id: 'check-form' });
  el(doc, form, 'input', { id: 'name' });
  el(doc, form, 'p', { id: 'name-error', hidden: true });
  el(doc, form, 'p', { id: 'dup-note', hidden: true });
  el(doc, form, 'input', { id: 'date' });
  el(doc, form, 'p', { id: 'date-error', hidden: true });
  el(doc, form, 'button', { id: 'add-button', class: 'add', text: 'Add item' });
  el(doc, form, 'button', { id: 'cancel', text: 'Cancel' });
  el(doc, form, 'p', { id: 'add-paused', hidden: true });
  el(doc, form, 'div', { id: 'form-alert', role: 'alert' });
  const toast = el(doc, b, 'div', { id: 'toast', hidden: true });
  el(doc, toast, 'p', { id: 'toast-text' });
  el(doc, toast, 'button', { id: 'undo', text: 'Undo' });
  toast.contains = (n) => n === toast || toast.children.includes(n);
  el(doc, b, 'p', { id: 'undo-alert', role: 'alert' });
  el(doc, b, 'div', { id: 'status' });
  return doc;
}

function fakeStream() {
  const tracks = [{ readyState: 'live', stop() { this.readyState = 'ended'; } }];
  return { tracks, getTracks: () => tracks };
}

function harness({ gum, BarcodeDetector, mediaDevices = true, meStatus = 200, respond, now, eatFirstDays, reduced = false, permission = 'granted' } = {}) {
  const doc = buildDoc();
  const timers = fakeTimers();
  const requests = [];
  const went = [];
  const streams = [];
  let gumCalls = 0;
  const api = {
    loadMe: async () => ({ status: meStatus, body: { csrfToken: 't', user: { displayName: 'Ana', email: 'a@test.local', ...(eatFirstDays ? { effectiveEatFirstDays: eatFirstDays } : {}) }, household: { id: 1 } } }),
    request: async (method, p, body) => {
      requests.push({ method, path: p, body });
      if (respond) return respond(method, p, body);
      return { status: 404, body: { error: 'not_found' } };
    },
  };
  const nav = mediaDevices ? {
    mediaDevices: {
      getUserMedia: gum ?? (async (c) => { gumCalls += 1; const s = fakeStream(); streams.push(s); assert.equal(c.audio, false); return s; }),
    },
    permissions: { query: async () => ({ state: permission }) },
  } : {};
  const winListeners = {};
  const win = {
    BarcodeDetector,
    innerHeight: 812,
    matchMedia: (q) => ({ matches: reduced && q === '(prefers-reduced-motion: reduce)' }),
    addEventListener(type, fn) { (winListeners[type] ??= []).push(fn); },
  };
  win.fire = (type, e = {}) => { for (const fn of winListeners[type] ?? []) fn(e); };
  const done = createPage({ doc, api, navigate: (p) => went.push(p), timers, win, nav, ...(now ? { now } : {}) });
  return { doc, win, timers, requests, went, streams, done, get gumCalls() { return gumCalls; }, $: (id) => doc.getElementById(id) };
}

function nativeDetector(values) {
  const queue = [...values];
  return class BarcodeDetector {
    static async getSupportedFormats() { return ['ean_13', 'ean_8', 'upc_a']; }
    async detect() { const v = queue.shift(); return v === undefined ? [] : [{ rawValue: v, format: 'ean_13' }]; }
  };
}

test('on arrival: focus on the h1, no camera call, no decoder script', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  assert.equal(h.doc.activeElement, h.$('title'));
  assert.equal(h.gumCalls, 0);
  assert.equal(h.doc.head.children.length, 0);
  // Rule 124 (T12): the list for plan, read-only and duplicates is the only request on arrival; no lookup.
  assert.deepEqual(h.requests.map((r) => `${r.method} ${r.path}`), ['GET /api/items']);
});

test('Start camera -> Scanning -> a valid read stops every track and sends exactly the digits once', async () => {
  const h = harness({ BarcodeDetector: nativeDetector(['5449000000997', '5449000000996']) });
  await h.done;
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-button').textContent, 'Stop camera');
  assert.equal(h.$('status').textContent, 'Camera on. Point it at a barcode.');
  assert.equal(h.$('preview').hidden, false);
  await h.timers.advance(400);
  await settle();
  assert.deepEqual(h.streams[0].tracks.map((t) => t.readyState), ['ended']);
  assert.equal(h.$('preview').hidden, true);
  assert.equal(h.$('camera-button').textContent, 'Start camera');
  assert.deepEqual(h.requests.filter((r) => r.path !== '/api/items'), [{ method: 'POST', path: '/api/lookup', body: { barcode: '5449000000996' } }]);
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 5449000000996');
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('result').getAttribute('aria-busy'), null);
});

test('Stop camera ends the tracks and announces "Camera off."', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  h.$('camera-button').click();
  await settle();
  h.$('camera-button').click();
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
  assert.equal(h.$('status').textContent, 'Camera off.');
  assert.equal(h.$('camera-button').textContent, 'Start camera');
});

for (const [name, state] of [['NotAllowedError', 'denied'], ['NotFoundError', 'no_camera'], ['NotReadableError', 'busy']]) {
  test(`a ${name} shows and announces the ${state} text and focuses "Barcode number"`, async () => {
    const h = harness({ BarcodeDetector: nativeDetector([]), gum: async () => { throw Object.assign(new Error('x'), { name }); } });
    await h.done;
    h.$('camera-button').click();
    await settle();
    assert.equal(h.$('camera-msg').textContent, SCAN.cameraError[state]);
    assert.equal(h.$('status').textContent, SCAN.cameraError[state]);
    assert.equal(h.doc.activeElement, h.$('barcode'));
  });
}

test('no mediaDevices: the button is hidden and the No camera text shows on arrival, not announced', async () => {
  const h = harness({ mediaDevices: false });
  await h.done;
  assert.equal(h.$('camera-button').hidden, true);
  assert.equal(h.$('camera-msg').textContent, SCAN.noCamera);
  assert.equal(h.$('status').textContent, '');
  assert.equal(h.doc.activeElement, h.$('title'));
});

test('a link click while scanning ends every track (capture listener)', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  h.$('camera-button').click();
  await settle();
  h.doc.fire('click', { target: { closest: (sel) => (sel === 'a[href]' ? {} : null) } });
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
});

test('the tab going hidden while scanning ends every track', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  h.$('camera-button').click();
  await settle();
  h.doc.visibilityState = 'hidden';
  h.doc.fire('visibilitychange');
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
});

test('a signed-out arrival goes to sign-in with next=/app/scan and notice=session-ended (review-round-1.md F12)', async () => {
  const h = harness({ meStatus: 401, BarcodeDetector: nativeDetector([]) });
  await h.done;
  assert.deepEqual(h.went, ['/signin?next=%2Fapp%2Fscan&notice=session-ended']);
});

// ---------- ticket T11: typed path, lookup flow, result states (ux.md J25, J29 to J32; Rules 104, 106, 122 to 124) ----------

const ok = (body) => ({ status: 200, ok: true, body });
const fail = (status, code, extra = {}) => ({ status, ok: false, body: { error: { code, message: 'x', ...extra } } });
const FOUND = ok({ result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });

/** Lookup answers in order (a function per call, or a value); other requests (GET /api/items) answer 200. */
function lookups(...answers) {
  return (method, p) => {
    if (p !== '/api/lookup') return ok({ items: [] });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return typeof a === 'function' ? a() : a;
  };
}
function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}
const FOUND_ANNOUNCED_T11 = 'Found Coca-Cola Original. Check the name, then enter the expiry date.';
const lookupCalls = (h) => h.requests.filter((r) => r.path === '/api/lookup');

async function typeAndEnter(h, value) {
  h.$('barcode').value = value;
  h.$('barcode').dispatch('keydown', { key: 'Enter' });
  await settle();
}

test('typed: each invalid value shows its error under the field, aria-invalid, focus on the field, nothing sent', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups() });
  await h.done;
  for (const [value, text] of [
    ['', 'Enter the barcode number.'],
    ['54490000009a6', 'Use digits 0 to 9 only.'],
    ['1234567', 'A barcode number has 8, 12 or 13 digits. Yours has 7.'],
    ['5449000000997', 'The last digit does not match the others. Check each digit and try again.'],
  ]) {
    await typeAndEnter(h, value);
    assert.equal(h.$('barcode-error').textContent, text);
    assert.equal(h.$('barcode-error').hidden, false);
    assert.equal(h.$('barcode').getAttribute('aria-invalid'), 'true');
    assert.equal(h.$('barcode').getAttribute('aria-describedby'), 'barcode-hint barcode-error');
    assert.equal(h.doc.activeElement, h.$('barcode'));
    assert.equal(h.$('status').textContent, '');
  }
  assert.equal(lookupCalls(h).length, 0);
});

test('typed "5 449000 000996" + Enter: Looking up (aria-busy, not announced), then Found with Name filled and focus on Expiry date', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(() => d.promise) });
  await h.done;
  await typeAndEnter(h, '');
  await typeAndEnter(h, '5 449000 000996');
  assert.deepEqual(lookupCalls(h).map((r) => r.body), [{ barcode: '5449000000996' }]);
  assert.equal(h.$('result').textContent, 'Looking up 5449000000996...');
  assert.equal(h.$('result').getAttribute('aria-busy'), 'true');
  assert.equal(h.$('status').textContent, '');
  assert.equal(h.$('barcode-error').hidden, true, 'the error clears on the next successful Look up');
  assert.equal(h.$('barcode').getAttribute('aria-invalid'), null);
  assert.equal(h.$('check').hidden, true);
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('result').getAttribute('aria-busy'), null);
  assert.equal(h.$('result').textContent, 'Found: Coca-Cola Original. Check the name, then enter the expiry date.');
  assert.equal(h.$('status').textContent, 'Found Coca-Cola Original. Check the name, then enter the expiry date.');
  assert.equal(h.$('name').value, 'Coca-Cola Original');
  assert.equal(h.doc.activeElement, h.$('date'));
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 5449000000996');
  assert.equal(h.$('retry-lookup').hidden, true);
  // Rule S1: Look up outline while Check and add is open; the camera button stays outline
  assert.equal(h.$('lookup').className, 'btn-outline full');
  assert.equal(h.$('camera-button').className, 'btn-outline full');
});

test('the "Look up" button works like Enter; a 12-digit number is sent as typed and shown as typed', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(ok({ result: 'found', barcode: '0737628064502', name: 'Peanut noodles' })) });
  await h.done;
  h.$('barcode').value = '737628064502';
  h.$('lookup').click();
  await settle();
  assert.deepEqual(lookupCalls(h).map((r) => r.body), [{ barcode: '737628064502' }]);
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 737628064502');
  assert.equal(h.$('name').value, 'Peanut noodles');
});

test('Unknown: text shown and announced, Name empty and focused', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(ok({ result: 'unknown', barcode: '8000000000002' })) });
  await h.done;
  await typeAndEnter(h, '8000000000002');
  const text = 'No product name found for 8000000000002. Type the name, then enter the expiry date.';
  assert.equal(h.$('result').textContent, text);
  assert.equal(h.$('status').textContent, text);
  assert.equal(h.$('name').value, '');
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(h.$('retry-lookup').hidden, true);
  assert.equal(h.$('check').hidden, false);
});

test('HTTP 404 from /api/lookup shows Lookup failed, never Unknown (C10); 502 the same, with "Try the lookup again"', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(fail(404, 'not_found'), fail(502, 'lookup_failed')) });
  await h.done;
  await typeAndEnter(h, '8000000000002');
  assert.equal(h.$('result').textContent, 'Could not look up 8000000000002 just now. Type the name, then enter the expiry date.');
  assert.equal(h.$('status').textContent, h.$('result').textContent);
  assert.equal(h.$('retry-lookup').hidden, false);
  assert.equal(h.doc.activeElement, h.$('name'));
  await typeAndEnter(h, '5000000000012');
  assert.equal(h.$('result').textContent, 'Could not look up 5000000000012 just now. Type the name, then enter the expiry date.');
  assert.equal(h.$('lookup').className, 'btn-outline full');
});

test('"Try the lookup again" repeats the same digits; Found fills Name only when it is still empty (J31)', async () => {
  const found = ok({ result: 'found', barcode: '2000000000015', name: 'Retry soup' });
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(fail(502, 'lookup_failed'), found, fail(502, 'lookup_failed'), found) });
  await h.done;
  await typeAndEnter(h, '2000000000015');
  h.$('retry-lookup').click();
  await settle();
  assert.equal(h.$('name').value, 'Retry soup');
  assert.equal(h.doc.activeElement, h.$('date'));
  assert.equal(h.$('result').textContent, 'Found: Retry soup. Check the name, then enter the expiry date.');
  // second round: a typed name stays
  await typeAndEnter(h, '2000000000022');
  assert.equal(h.$('name').value, '', 'different digits clear Name');
  h.$('name').value = 'My soup';
  h.$('retry-lookup').click();
  await settle();
  assert.equal(h.$('name').value, 'My soup');
  assert.equal(h.$('result').textContent, 'Found: Retry soup. Check the name, then enter the expiry date.');
  assert.deepEqual(lookupCalls(h).map((r) => r.body.barcode), ['2000000000015', '2000000000015', '2000000000022', '2000000000022']);
});

test('Rate limited: exact text, announced, no retry button, focus Name; different digits cleared Name and Expiry date', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(FOUND, fail(429, 'rate_limited')) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('date').value = '2026-12-05';
  await typeAndEnter(h, '96385074');
  const text = 'Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.';
  assert.equal(h.$('result').textContent, text);
  assert.equal(h.$('status').textContent, text);
  assert.equal(h.$('retry-lookup').hidden, true);
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(h.$('name').value, '');
  assert.equal(h.$('date').value, '');
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 96385074');
});

test('the same digits looked up again keep Name and Expiry date', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(FOUND, FOUND) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('name').value = 'Cola';
  h.$('date').value = '2026-12-05';
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('name').value, 'Cola');
  assert.equal(h.$('date').value, '2026-12-05');
});

test('no network: the offline banner (role=alert) and "Adding is paused", the failed text, no status write, focus Name', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(new TypeError('Failed to fetch')) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('offline').hidden, false);
  assert.equal(h.$('offline-text').textContent, "Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying.");
  assert.equal(h.$('add-paused').hidden, false);
  // AMEND review-round-1.md F8: aria-disabled (still focusable), described by "Adding is paused...".
  assert.equal(h.$('add-button').disabled, false);
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), 'true');
  assert.equal(h.$('add-button').getAttribute('aria-describedby'), 'add-paused');
  assert.equal(h.$('result').textContent, 'Could not look up 5449000000996 just now. Type the name, then enter the expiry date.');
  assert.equal(h.$('status').textContent, '');
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(h.$('retry-lookup').hidden, false);
});

test('an answer after being offline hides the banner and resumes adding', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(new TypeError('x'), FOUND) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('retry-lookup').click();
  await settle();
  assert.equal(h.$('offline').hidden, true);
  assert.equal(h.$('add-paused').hidden, true);
  assert.equal(h.$('add-button').disabled, false);
});

test('401 goes to sign-in with next=/app/scan and the session-ended notice; 403 no_household to /no-household', async () => {
  const a = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(fail(401, 'session_ended')) });
  await a.done;
  await typeAndEnter(a, '5449000000996');
  assert.deepEqual(a.went, ['/signin?next=%2Fapp%2Fscan&notice=session-ended']);
  const b = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(fail(403, 'no_household')) });
  await b.done;
  await typeAndEnter(b, '5449000000996');
  assert.deepEqual(b.went, ['/no-household']);
});

test('403 read_only: the read-only text, typed and camera sections hidden, focus h1, nothing announced', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(fail(403, 'read_only')) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('read-only').hidden, false);
  assert.equal(h.$('typed').hidden, true);
  assert.equal(h.$('camera').hidden, true);
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.doc.activeElement, h.$('title'));
  assert.equal(h.$('status').textContent, '');
});

test('400 with a barcode field error shows that error under the field', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(fail(400, 'check_digit', { fields: { barcode: { code: 'check_digit', message: 'm' } } })) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('barcode-error').textContent, 'The last digit does not match the others. Check each digit and try again.');
  assert.equal(h.doc.activeElement, h.$('barcode'));
  assert.equal(h.$('check').hidden, true);
});

// AMEND review-round-2.md G2: a press with the SAME digits while a lookup runs is ignored; DIFFERENT digits replace it
// (see the G2 test below).
test('a Look up press with the same digits while a lookup runs is ignored (Rule 124, review-round-2.md G2)', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(() => d.promise, FOUND) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await typeAndEnter(h, '5449 000000-996');
  h.$('lookup').click();
  await settle();
  assert.equal(lookupCalls(h).length, 1);
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 5449000000996');
});

test('Rule 124 AMEND: an answer arriving after Cancel changes nothing', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(FOUND, () => d.promise, FOUND) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await typeAndEnter(h, '5449000000996'); // same digits, held
  h.$('cancel').click();
  d.resolve(ok({ result: 'found', barcode: '5449000000996', name: 'Late' }));
  await settle();
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('name').value, '');
  assert.equal(h.$('result').textContent, '');
  assert.equal(h.$('status').textContent, 'Found Coca-Cola Original. Check the name, then enter the expiry date.');
  // the next Look up is not blocked by the dropped one
  await typeAndEnter(h, '5449000000996');
  assert.equal(lookupCalls(h).length, 3);
});

test('Rule 124 AMEND: an answer arriving after leaving the page (pagehide) changes nothing', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(() => d.promise) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.win.fire('pagehide');
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('name').value, '');
  assert.equal(h.$('status').textContent, '');
});

for (const persisted of [false, true]) {
  test(`Rule 124 AMEND: after a pagehide (persisted ${persisted}, no pageshow) a NEW lookup is answered normally`, async () => {
    const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(FOUND) });
    await h.done;
    h.win.fire('pagehide', { persisted });
    await typeAndEnter(h, '5449000000996');
    assert.equal(h.$('check').hidden, false);
    assert.equal(h.$('name').value, 'Coca-Cola Original');
    assert.equal(h.$('status').textContent, FOUND_ANNOUNCED_T11);
    assert.equal(h.doc.activeElement, h.$('date'));
  });
}

test('Rule 124 AMEND: restored from the back/forward cache, an in-flight answer stays dropped and a new lookup works', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(() => d.promise, FOUND) });
  await h.done;
  await typeAndEnter(h, '8000000000002');
  h.win.fire('pagehide', { persisted: true });
  h.win.fire('pageshow', { persisted: true });
  d.resolve(fail(404, 'not_found'));
  await settle();
  assert.equal(h.$('check').hidden, true, 'the answer to the lookup issued before leaving is ignored');
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('name').value, 'Coca-Cola Original');
  assert.equal(h.$('check').hidden, false);
});

test('after a pagehide without pageshow, Add item and Undo still work on a reused page', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [(b) => created(b, 1, 77)] }) });
  await h.done;
  h.win.fire('pagehide', { persisted: false });
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  assert.equal(h.$('status').textContent, 'Added Coca-Cola Original, 3 days left. Press Ctrl+Z to undo.');
  assert.equal(h.$('toast').hidden, false);
  h.$('undo').click();
  await settle();
  assert.equal(h.$('status').textContent, 'Undone. Coca-Cola Original is not in your list.');
});

test('an Add item answer arriving after pagehide changes nothing; an Undo answer after pagehide changes nothing', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [() => d.promise] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('date').value = plus(3);
  h.$('check-form').dispatch('submit');
  h.win.fire('pagehide', { persisted: true });
  d.resolve(created({ name: 'Coca-Cola Original', expiry: plus(3) }, 1, 77));
  await settle();
  assert.equal(h.$('toast').hidden, true);
  assert.equal(h.$('status').textContent, FOUND_ANNOUNCED);
  const e = deferred();
  const k = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [(b) => created(b, 1, 77)], deletes: [() => e.promise] }) });
  await k.done;
  await typeAndEnter(k, '5449000000996');
  await submitAdd(k, plus(3));
  k.$('undo').click();
  k.win.fire('pagehide', { persisted: true });
  e.resolve({ status: 204, ok: true, body: null });
  await settle();
  assert.equal(k.$('check').hidden, true);
  assert.equal(k.$('status').textContent, 'Added Coca-Cola Original, 3 days left. Press Ctrl+Z to undo.');
});

test('Rule 124 AMEND: a camera read with different digits during a typed lookup wins; the older answer is ignored', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector(['96385074']), respond: lookups(() => d.promise, ok({ result: 'found', barcode: '96385074', name: 'Mints' })) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('camera-button').click();
  await settle();
  await h.timers.advance(250);
  await settle();
  assert.equal(h.$('name').value, 'Mints');
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('name').value, 'Mints');
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 96385074');
  assert.equal(h.doc.activeElement, h.$('date'));
});

test('Cancel hides and clears Check and add, Look up filled again, focus back to "Barcode number" (typed) or "Start camera" (camera)', async () => {
  const h = harness({ BarcodeDetector: nativeDetector(['5449000000996']), respond: lookups(FOUND, FOUND) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('date').value = '2026-12-05';
  h.$('cancel').click();
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('name').value, '');
  assert.equal(h.$('date').value, '');
  assert.equal(h.$('barcode-line').textContent, '');
  assert.equal(h.$('result').textContent, '');
  assert.equal(h.$('lookup').className, 'add');
  assert.equal(h.doc.activeElement, h.$('barcode'));
  // camera path: the same lookup flow, then Cancel returns focus to the camera button
  h.$('camera-button').click();
  await settle();
  await h.timers.advance(250);
  await settle();
  assert.equal(h.$('name').value, 'Coca-Cola Original');
  assert.equal(h.doc.activeElement, h.$('date'));
  assert.deepEqual(lookupCalls(h).map((r) => r.body), [{ barcode: '5449000000996' }, { barcode: '5449000000996' }]);
  h.$('cancel').click();
  assert.equal(h.doc.activeElement, h.$('camera-button'));
});

test('a found name longer than 100 characters is cut to 100 in Name (ux.md J29.1)', async () => {
  const long = 'x'.repeat(150);
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(ok({ result: 'found', barcode: '5449000000996', name: long })) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('name').value.length, 100);
});

test('public/app-scan.html: field error slot, "Check and add" controls in ux.md tab order, reused change-1 texts from copy', () => {
  const html = page('app-scan');
  assert.match(html, /<p id="barcode-hint" class="hint">[^<]+<\/p><p id="barcode-error" class="field-error" hidden><\/p>/);
  const order = [
    '<p id="barcode-line"></p>',
    `<button id="retry-lookup" class="btn-quiet" type="button" hidden>${SCAN.retryLookup}</button>`,
    '<label for="name">Name</label><input id="name" maxlength="100" autocomplete="off">',
    '<label for="date">Expiry date</label><input id="date" type="date">',
    '<button id="add-button" class="add" type="submit">Add item</button>',
    `<button id="cancel" class="btn-quiet" type="button">${SCAN.cancel}</button>`,
    `<p id="add-paused" class="notice" hidden>${SYNC.addingPaused}</p>`,
    '<div id="form-alert" role="alert" class="alert"></div>',
    `>${SCAN.attribution}<`,
  ];
  let at = -1;
  for (const s of order) {
    const i = html.indexOf(s);
    assert.ok(i > at, `${s} in order`);
    at = i;
  }
  assert.ok(html.includes(`<p id="read-only" class="notice" hidden>${errorMessage('read_only')}</p>`));
  assert.ok(html.indexOf('<div id="offline" class="banner" role="alert" hidden>') < html.indexOf('<h1 id="title"'));
  assert.doesNotMatch(html, /tabindex="[1-9]/, 'no positive tabindex (Rule 123)');
});

// ---------- ticket T12: Check and add (ux.md J29, J33 to J35, states Added, Limit, Read-only; design.md Rules 122 to 124) ----------

const NOW = new Date('2026-12-01T12:00:00');
const plus = (n) => { const d = new Date(2026, 11, 1 + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const LIMIT_TEXT = 'Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.';
const FAIR_TEXT = 'Your household has reached 1,000 items, the fair-use limit. Remove some to add more.';
const RO_TEXT = 'You can view this list. Only the owner can add while the household is on Free.';
const FOUND_ANNOUNCED = 'Found Coca-Cola Original. Check the name, then enter the expiry date.';

/** GET /api/items body (change-1 design.md API). */
function listBody({ items = [], plan = 'free', readOnly = false, itemCount = items.length, version = 1 } = {}) {
  return { items, version, household: { plan, readOnly, itemCount } };
}

/**
 * A small server: GET /api/items answers from `list` (a function so a test can change it), POST /api/lookup from
 * `lookupAnswers` in order, POST /api/items from `adds` in order (a function per call, a value, or an Error to reject).
 */
function server({ list = () => listBody(), lookupAnswers = [], adds = [], deletes = [] } = {}) {
  const take = (q, args) => {
    const a = q.shift();
    if (a instanceof Error) throw a;
    return typeof a === 'function' ? a(...args) : a;
  };
  return (method, p, body) => {
    if (method === 'GET' && p === '/api/items') return ok(list());
    if (p === '/api/lookup') return take(lookupAnswers, [body]);
    if (method === 'POST' && p === '/api/items') return take(adds, [body]);
    if (method === 'DELETE' && p.startsWith('/api/items/')) return deletes.length ? take(deletes, [p]) : { status: 204, ok: true, body: null };
    return fail(404, 'not_found');
  };
}
const created = (body, itemCount, id = 77) => ({ status: 201, ok: true, body: { item: { id, name: body.name, expiry: body.expiry, addedBy: 'Ana' }, itemCount, version: 2 } });
const addCalls = (h) => h.requests.filter((r) => r.method === 'POST' && r.path === '/api/items');

async function submitAdd(h, date) {
  if (date !== undefined) h.$('date').value = date;
  h.$('check-form').dispatch('submit');
  await settle();
}

test('on open: GET /api/items after /api/me; the plan counter and the J13 warning as on /app', async () => {
  const items = Array.from({ length: 29 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}`, expiry: plus(5) }));
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ items }) }) });
  await h.done;
  assert.deepEqual(h.requests.map((r) => `${r.method} ${r.path}`), ['GET /api/items']);
  assert.equal(h.$('counter').textContent, '29 of 30 items (Free plan)');
  assert.equal(h.$('limit-warning').textContent, '1 left on Free. Upgrade for unlimited items.');
  assert.equal(h.$('limit-warning').hidden, false);
  assert.equal(h.$('typed').hidden, false);
  assert.equal(h.$('camera').hidden, false);
  assert.equal(h.doc.activeElement, h.$('title'));
  const k = harness({ BarcodeDetector: nativeDetector([]), respond: server({ list: () => listBody({ plan: 'household', itemCount: 999 }) }) });
  await k.done;
  assert.equal(k.$('counter').textContent, '999 items (Household, up to 1,000)');
  assert.equal(k.$('limit-warning').hidden, true);
});

test('Limit reached on open (Free, 30): J13 message with the link "Upgrade to Household", both scan sections hidden, focus h1, nothing announced', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: server({ list: () => listBody({ itemCount: 30 }) }) });
  await h.done;
  const msg = h.$('limit-reached');
  assert.equal(msg.hidden, false);
  assert.equal(msg.textContent, `${LIMIT_TEXT} Upgrade to Household`);
  const link = msg.children.find((c) => c.tagName === 'A');
  assert.equal(link.getAttribute('href'), '/settings/plan');
  assert.equal(link.textContent, 'Upgrade to Household');
  assert.equal(h.$('typed').hidden, true);
  assert.equal(h.$('camera').hidden, true);
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('read-only').hidden, true);
  assert.equal(h.doc.activeElement, h.$('title'));
  assert.equal(h.$('status').textContent, '');
  assert.equal(h.$('counter').textContent, '30 of 30 items (Free plan)');
});

test('Limit reached on open at the 1,000 fair-use cap: the change-1 fair-use text, no link, scan sections hidden', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: server({ list: () => listBody({ plan: 'household', itemCount: 1000 }) }) });
  await h.done;
  assert.equal(h.$('limit-reached').textContent, FAIR_TEXT);
  assert.equal(h.$('limit-reached').children.filter((c) => c.tagName === 'A').length, 0);
  assert.equal(h.$('typed').hidden, true);
  assert.equal(h.$('camera').hidden, true);
});

test('Read-only on open: the read-only text; typed, camera and check sections hidden; focus h1; nothing announced', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: server({ list: () => listBody({ readOnly: true, itemCount: 3 }) }) });
  await h.done;
  assert.equal(h.$('read-only').hidden, false);
  assert.equal(h.$('typed').hidden, true);
  assert.equal(h.$('camera').hidden, true);
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('limit-reached').hidden, true);
  assert.equal(h.doc.activeElement, h.$('title'));
  assert.equal(h.$('status').textContent, '');
});

test('GET /api/items on open: 401 -> sign-in with the session-ended notice; 403 no_household -> /no-household', async () => {
  const a = harness({ BarcodeDetector: nativeDetector([]), respond: (m, p) => (p === '/api/items' ? fail(401, 'session_ended') : fail(404, 'x')) });
  await a.done;
  assert.deepEqual(a.went, ['/signin?next=%2Fapp%2Fscan&notice=session-ended']);
  const b = harness({ BarcodeDetector: nativeDetector([]), respond: (m, p) => (p === '/api/items' ? fail(403, 'no_household') : fail(404, 'x')) });
  await b.done;
  assert.deepEqual(b.went, ['/no-household']);
});

test('Duplicate (J33): note under Name with the exact text, in aria-describedby, not aria-invalid; Found announcement gets the suffix', async () => {
  const items = [{ id: 1, name: 'Coca-Cola Original', expiry: plus(3) }];
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ items }), lookupAnswers: [FOUND] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  const note = 'Already in your list: Coca-Cola Original, 3 days left. Adding it again makes a second entry.';
  assert.equal(h.$('dup-note').textContent, note);
  assert.equal(h.$('dup-note').hidden, false);
  assert.deepEqual(h.$('name').getAttribute('aria-describedby').split(' '), ['dup-note']);
  assert.equal(h.$('name').getAttribute('aria-invalid'), null);
  assert.equal(h.$('status').textContent, `${FOUND_ANNOUNCED} It is already in your list.`);
  assert.equal(h.$('result').textContent, 'Found: Coca-Cola Original. Check the name, then enter the expiry date.');
  assert.equal(h.doc.activeElement, h.$('date'));
  // each input of Name: no match hides it; trimmed, case-insensitive match shows it again with the list item's name
  h.$('name').value = 'Cola';
  h.$('name').dispatch('input');
  assert.equal(h.$('dup-note').hidden, true);
  assert.equal(h.$('dup-note').textContent, '');
  assert.equal(h.$('name').getAttribute('aria-describedby'), null);
  h.$('name').value = '  coca-cola ORIGINAL  ';
  h.$('name').dispatch('input');
  assert.equal(h.$('dup-note').textContent, note);
  assert.equal(h.$('name').getAttribute('aria-describedby'), 'dup-note');
});

test('Duplicate: the note and a field error share aria-describedby; the note never blocks Add item', async () => {
  const items = [{ id: 1, name: 'Coca-Cola Original', expiry: plus(3) }];
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ items }), lookupAnswers: [FOUND], adds: [(b) => created(b, 2)] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, '');
  assert.equal(h.$('date-error').hidden, false);
  assert.equal(h.$('name').getAttribute('aria-describedby'), 'dup-note');
  await submitAdd(h, plus(7));
  assert.deepEqual(addCalls(h).map((r) => r.body), [{ name: 'Coca-Cola Original', expiry: plus(7) }]);
  assert.equal(h.$('status').textContent, 'Added Coca-Cola Original, 7 days left. Press Ctrl+Z to undo.');
  assert.equal(h.$('dup-note').hidden, true, 'cleared with Check and add');
});

test('Duplicate list stays fresh: a poll brings in another member\'s item and a typed name then matches it', async () => {
  let items = [];
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ items }), lookupAnswers: [ok({ result: 'unknown', barcode: '8000000000002' })] }) });
  await h.done;
  items = [{ id: 5, name: 'Beans', expiry: plus(4) }];
  h.doc.visibilityState = 'visible';
  await h.timers.advance(10_000);
  await settle();
  await typeAndEnter(h, '8000000000002');
  h.$('name').value = 'beans';
  h.$('name').dispatch('input');
  assert.equal(h.$('dup-note').textContent, 'Already in your list: Beans, 4 days left. Adding it again makes a second entry.');
  assert.equal(h.$('counter').textContent, '1 of 30 items (Free plan)');
});

test('Add item without a date or a name: the change-1 field errors, focus the first invalid field, nothing sent', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('name').value = 'Cola';
  await submitAdd(h, '');
  assert.equal(h.$('date-error').textContent, 'Choose an expiry date.');
  assert.equal(h.$('date').getAttribute('aria-invalid'), 'true');
  assert.equal(h.doc.activeElement, h.$('date'));
  h.$('name').value = '';
  await submitAdd(h, plus(3));
  assert.equal(h.$('name-error').textContent, 'Enter a name for the item.');
  assert.equal(h.$('date-error').hidden, true);
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(addCalls(h).length, 0);
  assert.equal(h.$('status').textContent, FOUND_ANNOUNCED, 'field errors are not announced');
  h.$('name').value = 'C';
  h.$('name').dispatch('input');
  assert.equal(h.$('name-error').hidden, true, 'an edit clears the field error as on /app');
});

test('Added (typed): announcement exactly per ux.md, Check and add hidden and cleared, Barcode number cleared and focused, Look up filled, counter updated', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [(b) => created(b, 1)] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('name').value = 'Cola';
  await submitAdd(h, plus(3));
  assert.deepEqual(addCalls(h).map((r) => r.body), [{ name: 'Cola', expiry: plus(3) }]);
  assert.equal(h.$('status').textContent, 'Added Cola, 3 days left. Press Ctrl+Z to undo.');
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('name').value, '');
  assert.equal(h.$('date').value, '');
  assert.equal(h.$('barcode-line').textContent, '');
  assert.equal(h.$('result').textContent, '');
  assert.equal(h.$('barcode').value, '');
  assert.equal(h.doc.activeElement, h.$('barcode'));
  assert.equal(h.$('lookup').className, 'add');
  assert.equal(h.$('form-alert').textContent, '');
  assert.equal(h.$('counter').textContent, '1 of 30 items (Free plan)');
  // the next lookup of the same digits starts from an empty form
  h.requests.length = 0;
});

test('Added at 30 on Free: the J13 suffix comes before " Press Ctrl+Z to undo."; at 26 the countdown suffix', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ itemCount: 29 }), lookupAnswers: [FOUND, FOUND], adds: [(b) => created(b, 30)] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  assert.equal(h.$('status').textContent, 'Added Coca-Cola Original, 3 days left. You have reached 30 of 30. Press Ctrl+Z to undo.');
  assert.equal(h.$('counter').textContent, '30 of 30 items (Free plan)');
  const k = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [(b) => created(b, 26)] }) });
  await k.done;
  await typeAndEnter(k, '5449000000996');
  await submitAdd(k, plus(3));
  assert.equal(k.$('status').textContent, 'Added Coca-Cola Original, 3 days left. 4 left on Free. Press Ctrl+Z to undo.');
});

test('Added after a camera read: focus "Start camera"; the camera is stopped (Rule 120)', async () => {
  const h = harness({ BarcodeDetector: nativeDetector(['5449000000996']), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [(b) => created(b, 1)] }) });
  await h.done;
  h.$('camera-button').click();
  await settle();
  await h.timers.advance(250);
  await settle();
  assert.equal(h.$('name').value, 'Coca-Cola Original');
  // the person starts the camera again while Check and add is open, then adds
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-button').textContent, 'Stop camera');
  await submitAdd(h, plus(3));
  assert.equal(h.doc.activeElement, h.$('camera-button'));
  assert.equal(h.$('camera-button').textContent, 'Start camera');
  assert.ok(h.streams.every((s) => s.tracks.every((t) => t.readyState === 'ended')));
  assert.equal(h.$('check').hidden, true);
});

test('Limit hit on add (403 limit_items): J13 message with the link in the form message area, no status write, focus Name, nothing added', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ itemCount: 29 }), lookupAnswers: [FOUND], adds: [fail(403, 'limit_items')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  const alert = h.$('form-alert');
  assert.equal(alert.textContent, `${LIMIT_TEXT} Upgrade to Household`);
  assert.equal(alert.children.find((c) => c.tagName === 'A').getAttribute('href'), '/settings/plan');
  assert.equal(h.$('status').textContent, FOUND_ANNOUNCED, 'Rule 122: the alert is the only announcement');
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('name').value, 'Coca-Cola Original', 'typed values kept');
  assert.equal(h.$('typed').hidden, false);
});

test('Limit hit on add (403 limit_fair_use): the change-1 fair-use text, no link, focus Name', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [fail(403, 'limit_fair_use')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  assert.equal(h.$('form-alert').textContent, FAIR_TEXT);
  assert.equal(h.doc.activeElement, h.$('name'));
  // the next Add attempt clears the old message first
  await submitAdd(h, '');
  assert.equal(h.$('form-alert').textContent, '');
});

test('Read-only on add (403 read_only): text in the form message area, camera stopped, scan sections hidden, focus h1, no status write', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [fail(403, 'read_only')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-button').textContent, 'Stop camera');
  await submitAdd(h, plus(3));
  assert.equal(h.$('form-alert').textContent, RO_TEXT);
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
  assert.equal(h.$('typed').hidden, true);
  assert.equal(h.$('camera').hidden, true);
  assert.equal(h.$('read-only').hidden, true, 'one copy of the text, in the form message area');
  assert.equal(h.doc.activeElement, h.$('title'));
  assert.equal(h.$('status').textContent, 'Camera on. Point it at a barcode.', 'the add wrote nothing to #status');
});

test('Add outcomes: 401 -> session-ended sign-in (no drafts); 403 no_household -> /no-household', async () => {
  const a = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [fail(401, 'session_ended')] }) });
  await a.done;
  await typeAndEnter(a, '5449000000996');
  await submitAdd(a, plus(3));
  assert.deepEqual(a.went, ['/signin?next=%2Fapp%2Fscan&notice=session-ended']);
  const b = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [fail(403, 'no_household')] }) });
  await b.done;
  await typeAndEnter(b, '5449000000996');
  await submitAdd(b, plus(3));
  assert.deepEqual(b.went, ['/no-household']);
});

test('Add outcomes: server field errors, save failed text, another 403 code via the shared message table', async () => {
  const fields = { status: 400, ok: false, body: { error: { code: 'invalid', message: 'x', fields: { expiry: { code: 'invalid', message: 'Choose an expiry date.' } } } } };
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [fields, fail(500, 'server_error'), fail(403, 'csrf_failed')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  assert.equal(h.$('date-error').textContent, 'Choose an expiry date.');
  assert.equal(h.doc.activeElement, h.$('date'));
  await submitAdd(h, plus(3));
  assert.equal(h.$('form-alert').textContent, 'Coca-Cola Original was not saved. Check your connection and press Try again.');
  await submitAdd(h, plus(3));
  assert.equal(h.$('form-alert').textContent, errorMessage('csrf_failed'));
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(h.$('check').hidden, false);
});

test('Add offline (fetch rejects): offline banner and "Adding is paused", typed values kept, nothing announced', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [new TypeError('Failed to fetch')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  assert.equal(h.$('offline').hidden, false);
  assert.equal(h.$('add-paused').hidden, false);
  assert.equal(h.$('add-button').disabled, false); // AMEND review-round-1.md F8
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), 'true');
  assert.equal(h.$('name').value, 'Coca-Cola Original');
  assert.equal(h.$('date').value, plus(3));
  assert.equal(h.$('status').textContent, FOUND_ANNOUNCED);
});

test('a second Add item press while the first add runs is ignored (one POST)', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [() => d.promise] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  await submitAdd(h, plus(3));
  assert.equal(addCalls(h).length, 1);
  d.resolve(created({ name: 'Coca-Cola Original', expiry: plus(3) }, 1));
  await settle();
  assert.equal(h.$('status').textContent, 'Added Coca-Cola Original, 3 days left. Press Ctrl+Z to undo.');
});

test('public/app-scan.html: #limit-reached after the read-only text and #dup-note under Name (Rule 124)', () => {
  const html = page('app-scan');
  assert.ok(html.indexOf('<p id="read-only"') < html.indexOf('<p id="limit-reached" class="notice" hidden></p>'));
  assert.ok(html.indexOf('<p id="limit-reached"') < html.indexOf('<section id="typed"'));
  assert.ok(html.indexOf('<input id="name"') < html.indexOf('<p id="dup-note" class="hint" hidden></p>'));
  assert.ok(html.indexOf('<p id="dup-note"') < html.indexOf('<label for="date">'));
});

// ---------- ticket T13: camera states on the page (ux.md state table; design.md Rules 119 to 123, Rule S2) ----------

const RETURN_LINE = 'The camera turned off when you left this page. Press Start camera to scan again.';

async function startScanning(h) {
  h.$('camera-button').focus();
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-button').textContent, 'Stop camera');
}

test('Permission asked: shown while the browser prompt is open (permissions.query "prompt"), then cleared; never when granted', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), permission: 'prompt', gum: () => d.promise });
  await h.done;
  h.$('camera-button').focus();
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-msg').textContent, 'Your browser is asking to use the camera. Choose Allow to scan.');
  assert.equal(h.$('status').textContent, '', 'not announced');
  assert.equal(h.doc.activeElement, h.$('camera-button'));
  d.resolve(fakeStream());
  await settle();
  assert.equal(h.$('camera-msg').textContent, '', 'Scanning is announced only');
  assert.equal(h.$('status').textContent, 'Camera on. Point it at a barcode.');
  const g = harness({ BarcodeDetector: nativeDetector([]), gum: () => new Promise(() => {}) });
  await g.done;
  g.$('camera-button').click();
  await settle();
  assert.equal(g.$('camera-msg').textContent, '');
});

test('Nothing read in 30 s: row 11 shown and announced once, the camera stays on; "Stop camera" then gives "Camera off." and clears it', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  await startScanning(h);
  await h.timers.advance(30000);
  await settle();
  const HINT = 'No barcode found yet. Move closer, add light, or type the number above.';
  assert.equal(h.$('camera-msg').textContent, HINT);
  assert.equal(h.$('status').textContent, HINT);
  assert.equal(h.streams[0].tracks[0].readyState, 'live');
  assert.equal(h.$('camera-button').textContent, 'Stop camera');
  h.$('status').textContent = '';
  await h.timers.advance(30000);
  assert.equal(h.$('status').textContent, '', 'once');
  h.$('camera-button').click();
  assert.equal(h.$('status').textContent, 'Camera off.');
  assert.equal(h.$('camera-msg').textContent, '');
  assert.equal(h.doc.activeElement, h.$('camera-button'), 'focus stays on the same button');
});

test('Rule S2: the preview below the viewport is scrolled into view once (block nearest, smooth), focus stays on "Stop camera"', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  await startScanning(h);
  assert.deepEqual(h.$('preview').scrolls, [{ block: 'nearest', behavior: 'smooth' }]);
  assert.equal(h.doc.activeElement, h.$('camera-button'));
  await h.timers.advance(30000); // the hint does not scroll again
  assert.equal(h.$('preview').scrolls.length, 1, 'not repeated while scanning');
});

test('Rule S2: instant under prefers-reduced-motion; no scroll when the preview already fits', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), reduced: true });
  await h.done;
  await startScanning(h);
  assert.deepEqual(h.$('preview').scrolls, [{ block: 'nearest', behavior: 'instant' }]);
  const k = harness({ BarcodeDetector: nativeDetector([]) });
  await k.done;
  k.$('preview').rect = { top: 300, bottom: 540 };
  await startScanning(k);
  assert.deepEqual(k.$('preview').scrolls, []);
});

test('Camera stopped on leave: hidden ends the tracks; visible again shows row 29, not announced, and never restarts the camera', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  await startScanning(h);
  h.$('status').textContent = '';
  h.doc.visibilityState = 'hidden';
  h.doc.fire('visibilitychange');
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
  h.doc.visibilityState = 'visible';
  h.doc.fire('visibilitychange');
  await settle();
  assert.equal(h.$('camera-msg').textContent, RETURN_LINE);
  assert.equal(h.$('status').textContent, '');
  assert.equal(h.$('camera-button').textContent, 'Start camera');
  assert.equal(h.$('preview').hidden, true);
  assert.equal(h.gumCalls, 1);
  // pressing Start camera again works and clears the line
  await startScanning(h);
  assert.equal(h.gumCalls, 2);
  assert.equal(h.$('camera-msg').textContent, '');
});

test('Camera stopped on leave: pagehide then a pageshow from the back/forward cache shows row 29 without restarting', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  await startScanning(h);
  h.win.fire('pagehide', { persisted: true });
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
  h.win.fire('pageshow', { persisted: true });
  await settle();
  assert.equal(h.$('camera-msg').textContent, RETURN_LINE);
  assert.equal(h.gumCalls, 1);
});

test('Camera stopped on leave: no line when the camera was off when the person left', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  h.doc.visibilityState = 'hidden';
  h.doc.fire('visibilitychange');
  h.doc.visibilityState = 'visible';
  h.doc.fire('visibilitychange');
  h.win.fire('pagehide', { persisted: true });
  h.win.fire('pageshow', { persisted: true });
  assert.equal(h.$('camera-msg').textContent, '');
});

test('a camera error after a leave-stop return replaces the line with the error text', async () => {
  let calls = 0;
  const h = harness({
    BarcodeDetector: nativeDetector([]),
    gum: async () => { calls += 1; if (calls > 1) throw Object.assign(new Error('x'), { name: 'NotReadableError' }); return fakeStream(); },
  });
  await h.done;
  await startScanning(h);
  h.doc.visibilityState = 'hidden';
  h.doc.fire('visibilitychange');
  h.doc.visibilityState = 'visible';
  h.doc.fire('visibilitychange');
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-msg').textContent, SCAN.cameraError.busy);
  assert.equal(h.doc.activeElement, h.$('barcode'));
});

// ---------- ticket T14: Undo after a scanned add (ux.md J36, states Added, Undone, Undo failed; design.md Rule 125) ----------

const deleteCalls = (h) => h.requests.filter((r) => r.method === 'DELETE');
const ctrlZ = (h, extra = {}) => {
  const e = { key: 'z', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
  h.doc.fire('keydown', e);
  return e;
};

async function addedCola(opts = {}) {
  const h = harness({
    BarcodeDetector: nativeDetector([]),
    now: () => NOW,
    respond: server({ lookupAnswers: [FOUND, FOUND], adds: [(b) => created(b, 1, 77), (b) => created(b, 2, 78)], ...opts }),
  });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('name').value = 'Cola';
  await submitAdd(h, plus(3));
  return h;
}

test('Added: toast "Added <name>." with Undo, the announcement keeps " Press Ctrl+Z to undo.", nothing deleted', async () => {
  const h = await addedCola();
  assert.equal(h.$('toast').hidden, false);
  assert.equal(h.$('toast-text').textContent, 'Added Cola.');
  assert.equal(h.$('status').textContent, 'Added Cola, 3 days left. Press Ctrl+Z to undo.');
  assert.equal(deleteCalls(h).length, 0);
});

test('Ctrl+Z outside a text field: one DELETE at once; Undone refills Name and date and the Barcode line, announces row 27, focus Expiry date (S1)', async () => {
  const h = await addedCola();
  h.$('lookup').focus();
  const e = ctrlZ(h);
  assert.equal(e.defaultPrevented, true);
  assert.deepEqual(deleteCalls(h).map((r) => r.path), ['/api/items/77']);
  await settle();
  assert.equal(h.$('toast').hidden, true);
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('name').value, 'Cola');
  assert.equal(h.$('date').value, plus(3));
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 5449000000996');
  assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.');
  assert.equal(h.doc.activeElement, h.$('date'));
  assert.equal(h.$('lookup').className, 'btn-outline full');
  assert.equal(h.$('add-button').className, 'add');
  assert.equal(h.$('counter').textContent, '0 of 30 items (Free plan)');
  ctrlZ(h);
  assert.equal(deleteCalls(h).length, 1, 'a second Ctrl+Z does nothing');
  // Cancel after Undone returns focus where the code came from (typed)
  h.$('cancel').click();
  assert.equal(h.doc.activeElement, h.$('barcode'));
});

// AMEND review-round-2.md G4: Ctrl+Z in the EMPTY Barcode number field now undoes (G4 test below); a non-empty one
// stays a text edit.
test('Cmd+Z works the same; the Undo button works; Ctrl+Z while focus is in a non-empty text field does nothing', async () => {
  const h = await addedCola();
  h.$('barcode').focus();
  h.$('barcode').value = '54';
  const e = ctrlZ(h);
  assert.equal(e.defaultPrevented, false);
  assert.equal(deleteCalls(h).length, 0);
  assert.equal(h.$('toast').hidden, false);
  h.$('undo').focus();
  ctrlZ(h, { ctrlKey: false, metaKey: true });
  assert.equal(deleteCalls(h).length, 1);
  const k = await addedCola();
  k.$('undo').click();
  await settle();
  assert.deepEqual(deleteCalls(k).map((r) => r.path), ['/api/items/77']);
  assert.equal(k.$('status').textContent, 'Undone. Cola is not in your list.');
  // Ctrl+Shift+Z and Ctrl+Alt+Z are not Undo (isUndoKey)
  const m = await addedCola();
  m.$('lookup').focus();
  ctrlZ(m, { shiftKey: true });
  ctrlZ(m, { altKey: true });
  assert.equal(deleteCalls(m).length, 0);
});

test('the 20 s window: timeout hides the toast and sends nothing; keydown and pointermove restart it', async () => {
  const h = await addedCola();
  h.doc.activeElement = null;
  await h.timers.advance(15000);
  h.doc.fire('pointermove', {});
  await h.timers.advance(15000);
  assert.equal(h.$('toast').hidden, false, 'restarted by pointermove');
  h.doc.fire('keydown', { key: 'a', preventDefault() {} });
  await h.timers.advance(19000);
  assert.equal(h.$('toast').hidden, false, 'restarted by keydown');
  await h.timers.advance(1000);
  assert.equal(h.$('toast').hidden, true);
  assert.equal(h.$('toast-text').textContent, '', 'no stale toast text left in the page');
  assert.equal(deleteCalls(h).length, 0);
  ctrlZ(h);
  assert.equal(deleteCalls(h).length, 0, 'nothing to undo after the window');
  assert.equal(h.$('status').textContent, 'Added Cola, 3 days left. Press Ctrl+Z to undo.');
});

test('the window pauses while the toast has focus or hover and restarts in full when both end', async () => {
  const h = await addedCola();
  h.$('toast').dispatch('focusin');
  await h.timers.advance(30000);
  assert.equal(h.$('toast').hidden, false);
  h.$('toast').dispatch('pointerenter');
  h.$('toast').listeners.get('focusout').forEach((fn) => fn({ relatedTarget: null }));
  await h.timers.advance(30000);
  assert.equal(h.$('toast').hidden, false, 'still hovered');
  h.$('toast').dispatch('pointerleave');
  await h.timers.advance(19999);
  assert.equal(h.$('toast').hidden, false);
  await h.timers.advance(1);
  assert.equal(h.$('toast').hidden, true);
  assert.equal(deleteCalls(h).length, 0);
});

test('a second add replaces the toast and sends nothing; Undo then deletes only the newest item', async () => {
  const h = await addedCola();
  await typeAndEnter(h, '5449000000996');
  h.$('name').value = 'Cola 2';
  await submitAdd(h, plus(4));
  assert.equal(h.$('toast-text').textContent, 'Added Cola 2.');
  assert.equal(deleteCalls(h).length, 0);
  h.$('undo').click();
  await settle();
  assert.deepEqual(deleteCalls(h).map((r) => r.path), ['/api/items/78']);
  assert.equal(h.$('name').value, 'Cola 2');
  assert.equal(h.$('date').value, plus(4));
});

test('leaving the page (pagehide) hides the toast and sends nothing; Ctrl+Z afterwards does nothing', async () => {
  const h = await addedCola();
  h.win.fire('pagehide', { persisted: true });
  assert.equal(h.$('toast').hidden, true);
  assert.equal(deleteCalls(h).length, 0);
  h.win.fire('pageshow', { persisted: true });
  h.$('lookup').focus();
  ctrlZ(h);
  assert.equal(deleteCalls(h).length, 0);
});

test('Undo with a 404 answer is Undone too (already gone)', async () => {
  const h = await addedCola({ deletes: [fail(404, 'not_found')] });
  h.$('undo').click();
  await settle();
  assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.');
  assert.equal(h.$('check').hidden, false);
});

for (const [label, answer] of [['a 500', fail(500, 'server_error')], ['a rejected request', new Error('offline')]]) {
  test(`Undo failed on ${label}: row 28 in the role=alert area, focus "Back to the list", nothing announced, Check and add stays closed`, async () => {
    const h = await addedCola({ deletes: [answer] });
    h.$('undo').click();
    await settle();
    assert.equal(h.$('undo-alert').textContent, 'Could not undo. Cola is still in your list. Remove it from the list instead.');
    assert.equal(h.doc.activeElement, h.$('back-link'));
    assert.equal(h.$('status').textContent, 'Added Cola, 3 days left. Press Ctrl+Z to undo.');
    assert.equal(h.$('toast').hidden, true);
    assert.equal(h.$('check').hidden, true);
    assert.equal(h.$('counter').textContent, '1 of 30 items (Free plan)');
    // the next lookup clears the alert
    await typeAndEnter(h, '5449000000996');
    assert.equal(h.$('undo-alert').textContent, '');
  });
}

test('Undo answered 401 goes to sign-in with the session-ended notice; 403 no_household to /no-household', async () => {
  const h = await addedCola({ deletes: [fail(401, 'unauthenticated')] });
  h.$('undo').click();
  await settle();
  assert.deepEqual(h.went, ['/signin?next=%2Fapp%2Fscan&notice=session-ended']);
  const k = await addedCola({ deletes: [fail(403, 'no_household')] });
  k.$('undo').click();
  await settle();
  assert.deepEqual(k.went, ['/no-household']);
});

test('public/app-scan.html: the Undo toast right after the Check and add section, then the undo alert, then the attribution', () => {
  const html = page('app-scan');
  const order = [
    '</section>\n<div id="toast" class="toast" hidden><p id="toast-text"></p><button id="undo" class="btn-outline" type="button" aria-describedby="toast-text">Undo</button></div>', // AMEND review-round-1.md F3, F11
    '<p id="undo-alert" role="alert" class="alert"></p>',
    `>${SCAN.attribution}<`,
  ];
  let at = html.indexOf('<section id="check"');
  assert.ok(at > 0);
  for (const s of order) {
    const i = html.indexOf(s);
    assert.ok(i > at, `${s} in order`);
    at = i;
  }
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md) ----------

const UNKNOWN_96 = ok({ result: 'unknown', barcode: '96385074' });
const failedOnce = fail(502, 'lookup_failed', { params: { barcode: '5449000000996' } });

test('F1: "Try the lookup again" keeps Check and add open, the typed values and focus; #result aria-busy; Add item aria-disabled and inert until the answer', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [failedOnce, () => d.promise], adds: [(b) => created(b, 1)] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('name').value = 'My soup';
  h.$('date').value = plus(2);
  h.$('retry-lookup').focus();
  h.$('retry-lookup').click();
  await settle();
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('retry-lookup').hidden, false, 'the focused retry is never hidden');
  assert.equal(h.doc.activeElement, h.$('retry-lookup'));
  assert.equal(h.$('result').getAttribute('aria-busy'), 'true');
  assert.equal(h.$('name').value, 'My soup');
  assert.equal(h.$('date').value, plus(2));
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), 'true');
  assert.equal(h.$('add-button').disabled, false, 'still focusable');
  assert.equal(h.$('lookup').className, 'btn-outline full', 'Rule S1 while the section is open');
  await submitAdd(h);
  assert.equal(addCalls(h).length, 0, 'Add item does nothing while the lookup runs');
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), null);
  assert.equal(h.$('result').getAttribute('aria-busy'), null);
  assert.equal(h.$('name').value, 'My soup');
  await submitAdd(h);
  assert.equal(addCalls(h).length, 1);
});

// AMEND review-round-2.md G1: a field error with DIFFERENT digits now closes the section (G1 tests below); this test
// keeps only the "new lookup with different digits" part of F1.
test('F1: a new lookup with different digits keeps the section open but clears Name and Expiry date at its start', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND, () => d.promise] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  h.$('date').value = plus(3);
  h.$('barcode').focus();
  await typeAndEnter(h, '96385074');
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('name').value, '');
  assert.equal(h.$('date').value, '');
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 96385074');
  assert.equal(h.$('retry-lookup').hidden, true);
  assert.equal(h.doc.activeElement, h.$('barcode'));
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), 'true');
  d.resolve(UNKNOWN_96);
  await settle();
  assert.equal(h.doc.activeElement, h.$('name'));
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), null);
});

test('F1: before the first lookup the section stays hidden during Looking up', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), respond: lookups(() => d.promise) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('lookup').className, 'add');
  d.resolve(FOUND);
  await settle();
});

test('F2: with the stream on and the decoder still loading, the button reads "Stop camera" and stops it; the late decoder starts nothing', async () => {
  const formats = deferred();
  let detects = 0;
  class Slow {
    static getSupportedFormats() { return formats.promise; }
    async detect() { detects += 1; return [{ rawValue: '5449000000996', format: 'ean_13' }]; }
  }
  const h = harness({ BarcodeDetector: Slow, respond: lookups(FOUND) });
  await h.done;
  h.$('camera-button').focus();
  h.$('camera-button').click();
  await settle();
  assert.equal(h.$('camera-msg').textContent, 'Getting the scanner ready...');
  assert.equal(h.$('camera-button').textContent, 'Stop camera');
  assert.equal(h.$('preview').hidden, false);
  h.$('camera-button').click();
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
  assert.equal(h.$('status').textContent, 'Camera off.');
  assert.equal(h.$('camera-button').textContent, 'Start camera');
  assert.equal(h.doc.activeElement, h.$('camera-button'));
  formats.resolve(['ean_13']);
  await settle();
  await h.timers.advance(1000);
  assert.equal(detects, 0);
  assert.equal(lookupCalls(h).length, 0);
  assert.equal(h.gumCalls, 1);
  assert.equal(h.$('status').textContent, 'Camera off.');
});

test('F3: Undo (Ctrl+Z) while a newer Check and add is open sends the DELETE, announces Undone, keeps the newer form and focus', async () => {
  const h = await addedCola({ lookupAnswers: [FOUND, ok({ result: 'found', barcode: '96385074', name: 'Mints' })] });
  await typeAndEnter(h, '96385074');
  h.$('date').value = plus(5);
  h.$('lookup').focus();
  ctrlZ(h);
  await settle();
  assert.equal(deleteCalls(h).length, 1);
  assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.');
  assert.equal(h.$('name').value, 'Mints');
  assert.equal(h.$('date').value, plus(5));
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 96385074');
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.doc.activeElement, h.$('lookup'));
  assert.equal(h.$('toast').hidden, true);
  assert.equal(h.$('counter').textContent, '0 of 30 items (Free plan)');
});

test('F3: Undo clicked while a newer lookup runs keeps that lookup; focus to "Barcode number" (Expiry date when a Check and add is open)', async () => {
  const d = deferred();
  const h = await addedCola({ lookupAnswers: [FOUND, () => d.promise] });
  h.$('barcode').value = '96385074';
  h.$('lookup').click();
  await settle();
  h.$('undo').focus();
  h.$('undo').click();
  assert.equal(h.doc.activeElement, h.$('barcode'));
  await settle();
  assert.equal(deleteCalls(h).length, 1);
  assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.');
  assert.equal(h.$('result').textContent, 'Looking up 96385074...');
  d.resolve(ok({ result: 'found', barcode: '96385074', name: 'Mints' }));
  await settle();
  assert.equal(h.$('name').value, 'Mints');

  const k = await addedCola({ lookupAnswers: [FOUND, ok({ result: 'found', barcode: '96385074', name: 'Mints' })] });
  await typeAndEnter(k, '96385074');
  k.$('name').value = 'Mints extra';
  k.$('undo').focus();
  k.$('undo').click();
  assert.equal(k.doc.activeElement, k.$('date'));
  await settle();
  assert.equal(k.$('name').value, 'Mints extra');
  assert.equal(k.doc.activeElement, k.$('date'));
});

test('F3: Undo with nothing newer still refills the form (J36.3)', async () => {
  const h = await addedCola();
  h.$('lookup').focus(); // a button, so Ctrl+Z counts
  ctrlZ(h);
  await settle();
  assert.equal(h.$('name').value, 'Cola');
  assert.equal(h.doc.activeElement, h.$('date'));
});

test('F4: a late Add answer after a newer lookup started announces Added and shows the toast, but keeps that lookup and the typed number', async () => {
  const add = deferred();
  const look = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND, () => look.promise], adds: [() => add.promise] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  await typeAndEnter(h, '96385074');
  add.resolve(created({ name: 'Coca-Cola Original', expiry: plus(3) }, 1));
  await settle();
  assert.equal(h.$('status').textContent, 'Added Coca-Cola Original, 3 days left. Press Ctrl+Z to undo.');
  assert.equal(h.$('toast').hidden, false);
  assert.equal(h.$('barcode').value, '96385074');
  assert.equal(h.$('result').textContent, 'Looking up 96385074...');
  assert.equal(h.$('counter').textContent, '1 of 30 items (Free plan)');
  look.resolve(ok({ result: 'found', barcode: '96385074', name: 'Mints' }));
  await settle();
  assert.equal(h.$('name').value, 'Mints');
  assert.equal(h.$('check').hidden, false);
});

test('F5: GET /api/me rejecting does not leave the typed path on "Looking up"; the poller starts; a later retry asks /api/me again and finds', async () => {
  // loadMe rejects on the first two calls (page open, then the first lookup), then answers.
  let meCalls = 0;
  const doc = buildDoc();
  const timers = fakeTimers();
  const requests = [];
  const api = {
    loadMe: async () => { meCalls += 1; if (meCalls <= 2) throw new TypeError('Failed to fetch'); return { status: 200, body: { csrfToken: 't', user: { displayName: 'Ana' }, household: { id: 1 } } }; },
    request: async (method, p, body) => { requests.push({ method, path: p, body }); return p === '/api/lookup' ? FOUND : ok({ items: [] }); },
  };
  const win = { innerHeight: 812, matchMedia: () => ({ matches: false }), addEventListener() {} };
  await createPage({ doc, api, navigate: () => {}, timers, win, nav: {} });
  doc.getElementById('barcode').value = '5449000000996';
  doc.getElementById('barcode').dispatch('keydown', { key: 'Enter' });
  await settle();
  assert.equal(doc.getElementById('result').textContent, 'Could not look up 5449000000996 just now. Type the name, then enter the expiry date.');
  assert.equal(doc.getElementById('result').getAttribute('aria-busy'), null);
  assert.equal(doc.getElementById('retry-lookup').hidden, false);
  assert.equal(requests.filter((r) => r.path === '/api/lookup').length, 0);
  await timers.advance(10000);
  assert.ok(requests.filter((r) => r.path === '/api/items').length >= 1, 'the poller runs');
  doc.getElementById('retry-lookup').click();
  await settle();
  assert.equal(doc.getElementById('name').value, 'Coca-Cola Original');
  assert.equal(meCalls, 3);
});

test('F6: the skip link, modified or non-primary clicks and target=_blank links do not stop the camera; a plain link click does', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]) });
  await h.done;
  await startScanning(h);
  const link = (href, target = null) => ({ getAttribute: (k) => (k === 'href' ? href : k === 'target' ? target : null) });
  const click = (a, e = {}) => h.doc.fire('click', { button: 0, target: { closest: () => a }, ...e });
  click(link('#main'));
  click(link('/app'), { ctrlKey: true });
  click(link('/app'), { metaKey: true });
  click(link('/app'), { shiftKey: true });
  click(link('/app'), { altKey: true });
  click(link('/app'), { button: 1 });
  click(link('/terms', '_blank'));
  assert.equal(h.streams[0].tracks[0].readyState, 'live');
  click(link('/app'));
  assert.equal(h.streams[0].tracks[0].readyState, 'ended');
});

test('F9: Read-only on add hides the Barcode line, Name, Expiry date, Add item and Cancel; the alert stays; focus h1', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND], adds: [fail(403, 'read_only')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  for (const id of ['barcode-line', 'name', 'date', 'add-button', 'cancel', 'retry-lookup', 'check-h']) assert.equal(h.$(id).hidden, true, id);
  assert.equal(h.$('result').textContent, '', 'review-round-2.md G8: #result cleared');
  assert.equal(h.$('result').getAttribute('aria-busy'), null);
  assert.equal(h.$('check').hidden, false);
  assert.equal(h.$('form-alert').textContent, RO_TEXT);
  assert.equal(h.doc.activeElement, h.$('title'));
});

test('F11: a 403 limit refusal on add refreshes the counter to the cap', async () => {
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ itemCount: 29 }), lookupAnswers: [FOUND], adds: [fail(403, 'limit_items')] }) });
  await h.done;
  assert.equal(h.$('counter').textContent, '29 of 30 items (Free plan)');
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  assert.equal(h.$('counter').textContent, '30 of 30 items (Free plan)');
  const k = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ plan: 'household', itemCount: 999 }), lookupAnswers: [FOUND], adds: [fail(403, 'limit_fair_use')] }) });
  await k.done;
  await typeAndEnter(k, '5449000000996');
  await submitAdd(k, plus(3));
  assert.equal(k.$('counter').textContent, '1000 items (Household, up to 1,000)');
});

test('F10: a camera error scrolls #camera-msg into view when it is outside the viewport, without moving focus off "Barcode number"', async () => {
  const h = harness({ gum: async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } });
  await h.done;
  const msg = h.$('camera-msg');
  msg.getBoundingClientRect = () => ({ top: 900, bottom: 960 });
  msg.scrolls = [];
  msg.scrollIntoView = (o) => { msg.scrolls.push(o); };
  h.$('camera-button').click();
  await settle();
  assert.deepEqual(msg.scrolls, [{ block: 'nearest', behavior: 'smooth' }]);
  assert.equal(h.doc.activeElement, h.$('barcode'));
  msg.getBoundingClientRect = () => ({ top: 100, bottom: 160 });
  h.$('camera-button').click();
  await settle();
  assert.equal(msg.scrolls.length, 1, 'already in view: no scroll');
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md G1 to G6, G8) ----------

const MINTS = ok({ result: 'found', barcode: '96385074', name: 'Mints' });

test('G1: a field error with DIFFERENT digits closes and clears the open Check and add; focus on the field; Add item adds nothing', async () => {
  for (const bad of ['', 'abc', '1234567', '5449000000990']) {
    const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ items: [{ id: 9, name: 'Coca-Cola Original', expiry: plus(2) }] }), lookupAnswers: [FOUND], adds: [(b) => created(b, 1)] }) });
    await h.done;
    await typeAndEnter(h, '5449000000996');
    h.$('date').value = plus(3);
    assert.equal(h.$('dup-note').hidden, false);
    h.$('form-alert').textContent = 'old alert';
    await typeAndEnter(h, bad);
    assert.equal(h.$('barcode-error').hidden, false, bad);
    assert.equal(h.doc.activeElement, h.$('barcode'), bad);
    assert.equal(h.$('check').hidden, true, `closed for ${JSON.stringify(bad)}`);
    assert.equal(h.$('name').value, '');
    assert.equal(h.$('date').value, '');
    assert.equal(h.$('barcode-line').textContent, '');
    assert.equal(h.$('dup-note').hidden, true);
    assert.equal(h.$('form-alert').textContent, '');
    assert.equal(h.$('lookup').className, 'add', 'Rule S1: Look up filled again');
    await submitAdd(h, plus(3));
    assert.equal(addCalls(h).length, 0, 'nothing can add the old product');
  }
});

test('G1: with no Check and add open a field error changes nothing else; a field error during a lookup for the open section drops it', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND, () => d.promise] }) });
  await h.done;
  await typeAndEnter(h, '1234567');
  assert.equal(h.$('check').hidden, true);
  await typeAndEnter(h, '5449000000996');
  h.$('retry-lookup').hidden = false;
  h.$('retry-lookup').click(); // same digits again, held
  await settle();
  await typeAndEnter(h, '1234567');
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.$('add-button').getAttribute('aria-disabled'), null, 'the dropped lookup no longer counts as running');
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('check').hidden, true, 'the dropped answer changes nothing');
  assert.equal(h.$('name').value, '');
});

test('G2: Look up with DIFFERENT digits while a lookup runs replaces it; the old answer is ignored; retry while running with the same digits is ignored', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [() => d.promise, MINTS] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await typeAndEnter(h, '96385074');
  assert.deepEqual(lookupCalls(h).map((r) => r.body), [{ barcode: '5449000000996' }, { barcode: '96385074' }]);
  assert.equal(h.$('name').value, 'Mints');
  d.resolve(FOUND);
  await settle();
  assert.equal(h.$('name').value, 'Mints');
  assert.equal(h.$('barcode-line').textContent, 'Barcode: 96385074');

  const e = deferred();
  const k = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [failedOnce, () => e.promise, FOUND] }) });
  await k.done;
  await typeAndEnter(k, '5449000000996');
  k.$('retry-lookup').click();
  await settle();
  k.$('retry-lookup').click();
  await settle();
  assert.equal(lookupCalls(k).length, 2, 'retry with the same digits while running is ignored');
  e.resolve(FOUND);
  await settle();
});

test('G3: the form alert is cleared by a successful Undo, by a poll that changes the counter and by a new lookup (same digits too)', async () => {
  let count = 29;
  let version = 1;
  const h = harness({
    BarcodeDetector: nativeDetector([]), now: () => NOW,
    respond: server({ list: () => listBody({ itemCount: count, version }), lookupAnswers: [FOUND, FOUND, FOUND], adds: [(b) => created(b, 30), fail(403, 'limit_items'), fail(403, 'limit_items')] }),
  });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(4));
  assert.equal(h.$('form-alert').textContent, `${LIMIT_TEXT} Upgrade to Household`);
  h.$('undo').click();
  await settle();
  assert.equal(h.$('counter').textContent, '29 of 30 items (Free plan)');
  assert.equal(h.$('form-alert').textContent, '', 'cleared when Undo succeeds');
  // a new lookup with the same digits clears it
  h.$('form-alert').textContent = 'stale';
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('form-alert').textContent, '');
  // a poll that changes the counter clears it; one that leaves it alone does not
  await submitAdd(h, plus(4));
  assert.equal(h.$('form-alert').textContent, `${LIMIT_TEXT} Upgrade to Household`);
  h.doc.visibilityState = 'visible';
  count = 30;
  version = 10;
  await h.timers.advance(30000);
  await settle();
  assert.equal(h.$('form-alert').textContent, `${LIMIT_TEXT} Upgrade to Household`, 'counter unchanged (30): alert kept');
  count = 28;
  await h.timers.advance(30000);
  await settle();
  assert.equal(h.$('counter').textContent, '28 of 30 items (Free plan)');
  assert.equal(h.$('form-alert').textContent, '', 'counter changed: alert cleared');
});

test('G3: the Read-only on add text is not cleared by a poll', async () => {
  let count = 1;
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ list: () => listBody({ itemCount: count, version: count }), lookupAnswers: [FOUND], adds: [fail(403, 'read_only')] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  await submitAdd(h, plus(3));
  h.doc.visibilityState = 'visible';
  count = 2;
  await h.timers.advance(30000);
  await settle();
  assert.equal(h.$('counter').textContent, '2 of 30 items (Free plan)', 'the poll ran');
  assert.equal(h.$('form-alert').textContent, RO_TEXT);
});

test('G4: Ctrl+Z / Cmd+Z in the EMPTY Barcode number field undoes (preventDefault); non-empty, Name or Expiry date: a text edit', async () => {
  for (const extra of [{}, { ctrlKey: false, metaKey: true }]) {
    const h = await addedCola();
    assert.equal(h.doc.activeElement, h.$('barcode'));
    assert.equal(h.$('barcode').value, '');
    const e = ctrlZ(h, extra);
    assert.equal(e.defaultPrevented, true);
    assert.deepEqual(deleteCalls(h).map((r) => r.path), ['/api/items/77']);
    await settle();
    assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.');
  }
  const k = await addedCola();
  for (const [id, value] of [['barcode', '9'], ['name', ''], ['date', '']]) {
    k.$(id).value = value;
    k.$(id).focus();
    const e = ctrlZ(k);
    assert.equal(e.defaultPrevented, false, id);
  }
  assert.equal(deleteCalls(k).length, 0);
  assert.equal(k.$('toast').hidden, false);
  // nothing pending: Ctrl+Z in the empty field is left to the browser
  k.$('barcode').value = '';
  k.$('barcode').focus();
  k.$('undo').click();
  await settle();
  k.$('barcode').focus();
  assert.equal(ctrlZ(k).defaultPrevented, false);
});

test('G5: Undo from the toast moves focus first (Barcode number, or Expiry date with a newer Check and add), then hides the toast and sends the DELETE', async () => {
  for (const newer of [false, true]) {
    let atDelete = null;
    const srv = server({ lookupAnswers: [FOUND, MINTS], adds: [(b) => created(b, 1, 77)] });
    let h = null;
    h = harness({
      BarcodeDetector: nativeDetector([]), now: () => NOW,
      respond: (method, p, body) => {
        if (method === 'DELETE') atDelete = { focus: h.doc.activeElement.id, toastHidden: h.$('toast').hidden };
        return srv(method, p, body);
      },
    });
    await h.done;
    await typeAndEnter(h, '5449000000996');
    await submitAdd(h, plus(3));
    if (newer) await typeAndEnter(h, '96385074');
    let focusWhenHidden = null;
    const toast = h.$('toast');
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(toast), 'hidden');
    Object.defineProperty(toast, 'hidden', {
      get() { return desc.get.call(this); },
      set(v) { if (v && focusWhenHidden === null) focusWhenHidden = h.doc.activeElement.id; desc.set.call(this, v); },
      configurable: true,
    });
    h.$('undo').focus(); // keyboard: Enter or Space on the focused button fires click
    h.$('undo').click();
    const want = newer ? 'date' : 'barcode';
    assert.equal(focusWhenHidden, want, 'focus moved before the toast hid');
    assert.deepEqual(atDelete, { focus: want, toastHidden: true });
    await settle();
    assert.equal(h.$('status').textContent, 'Undone. Coca-Cola Original is not in your list.');
    assert.equal(h.doc.activeElement, h.$('date'), 'Undone (refill or newer form): Expiry date');
    assert.equal(h.$('name').value, newer ? 'Mints' : 'Coca-Cola Original');
  }
});

test('G6: a lookup start (typed, "Try the lookup again", camera) scrolls #result into view (block nearest; instant when reduced) without moving focus', async () => {
  for (const reduced of [false, true]) {
    const behavior = reduced ? 'instant' : 'smooth';
    const h = harness({ BarcodeDetector: nativeDetector(['96385074']), reduced, now: () => NOW, respond: server({ lookupAnswers: [failedOnce, FOUND, MINTS] }) });
    await h.done;
    const result = h.$('result');
    result.scrolls = [];
    result.scrollIntoView = (o) => { result.scrolls.push(o); };
    h.$('barcode').focus();
    await typeAndEnter(h, '5449000000996');
    assert.deepEqual(result.scrolls, [{ block: 'nearest', behavior }]);
    h.$('retry-lookup').focus();
    h.$('retry-lookup').click();
    await settle();
    assert.equal(result.scrolls.length, 2);
    assert.deepEqual(result.scrolls[1], { block: 'nearest', behavior });
    h.$('camera-button').click();
    await settle();
    await h.timers.advance(250);
    await settle();
    assert.equal(result.scrolls.length, 3, 'camera read');
    await typeAndEnter(h, '1234567');
    assert.equal(result.scrolls.length, 3, 'a field error starts no lookup');
  }
});

test('G8: while a lookup runs "Add item" is described by #result (with add-paused when offline); afterwards the description goes', async () => {
  const d = deferred();
  const h = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND, () => d.promise] }) });
  await h.done;
  await typeAndEnter(h, '5449000000996');
  assert.equal(h.$('add-button').getAttribute('aria-describedby'), null);
  await typeAndEnter(h, '96385074');
  assert.equal(h.$('add-button').getAttribute('aria-describedby'), 'result');
  h.$('offline').hidden = true;
  d.resolve(MINTS);
  await settle();
  assert.equal(h.$('add-button').getAttribute('aria-describedby'), null);

  const e = deferred();
  const k = harness({ BarcodeDetector: nativeDetector([]), now: () => NOW, respond: server({ lookupAnswers: [FOUND, () => e.promise], adds: [new Error('offline')] }) });
  await k.done;
  await typeAndEnter(k, '5449000000996');
  await submitAdd(k, plus(3)); // offline: adding paused
  assert.equal(k.$('add-button').getAttribute('aria-describedby'), 'add-paused');
  await typeAndEnter(k, '96385074');
  assert.equal(k.$('add-button').getAttribute('aria-describedby'), 'add-paused result');
  e.resolve(MINTS);
  await settle();
});

// ---------- G9 (review-round-2.md section "G9"): no refill or focus move when the person moved on during the DELETE ----------

test('G9: typing in Barcode number while the Undo DELETE runs: Undone announced, counter updated, no refill, focus stays (button and Ctrl+Z)', async () => {
  for (const how of ['button', 'ctrlZ']) {
    const d = deferred();
    const h = await addedCola({ deletes: [() => d.promise] });
    if (how === 'button') { h.$('undo').focus(); h.$('undo').click(); } else ctrlZ(h);
    assert.equal(h.doc.activeElement, h.$('barcode'));
    h.$('barcode').value = '40063';
    d.resolve({ status: 204, ok: true, body: null });
    await settle();
    assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.', how);
    assert.equal(h.$('counter').textContent, '0 of 30 items (Free plan)');
    assert.equal(h.$('check').hidden, true, 'not refilled');
    assert.equal(h.$('name').value, '');
    assert.equal(h.$('date').value, '');
    assert.equal(h.doc.activeElement, h.$('barcode'));
    assert.equal(h.$('barcode').value, '40063');
  }
});

test('G9: focus moved to another editable field during the DELETE counts as newer work; a button or body does not', async () => {
  const d = deferred();
  const h = await addedCola({ deletes: [() => d.promise] });
  const other = el(h.doc, h.doc.body, 'input', { id: 'search' });
  h.$('undo').focus();
  h.$('undo').click();
  other.focus();
  d.resolve({ status: 204, ok: true, body: null });
  await settle();
  assert.equal(h.$('check').hidden, true);
  assert.equal(h.doc.activeElement, other);
  assert.equal(h.$('status').textContent, 'Undone. Cola is not in your list.');

  for (const moveTo of ['body', 'lookup']) {
    const e = deferred();
    const k = await addedCola({ deletes: [() => e.promise] });
    k.$('undo').focus();
    k.$('undo').click();
    if (moveTo === 'body') k.doc.activeElement = null; else k.$('lookup').focus();
    e.resolve({ status: 204, ok: true, body: null });
    await settle();
    assert.equal(k.$('check').hidden, false, `refilled (${moveTo})`);
    assert.equal(k.$('name').value, 'Cola');
    assert.equal(k.doc.activeElement, k.$('date'));
  }
});

test('G9: Undo failed after the person started typing shows the alert but leaves focus; untouched, focus goes to "Back to the list"', async () => {
  const d = deferred();
  const h = await addedCola({ deletes: [() => d.promise] });
  h.$('undo').focus();
  h.$('undo').click();
  h.$('barcode').value = '4';
  d.resolve(fail(500, 'server_error'));
  await settle();
  assert.equal(h.$('undo-alert').textContent, 'Could not undo. Cola is still in your list. Remove it from the list instead.');
  assert.equal(h.doc.activeElement, h.$('barcode'));
  const e = deferred();
  const k = await addedCola({ deletes: [() => e.promise] });
  k.$('undo').focus();
  k.$('undo').click();
  e.resolve(fail(500, 'server_error'));
  await settle();
  assert.equal(k.doc.activeElement, k.$('back-link'));
});
