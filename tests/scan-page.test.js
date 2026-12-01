// /app/scan shell, the /app link and the slice page module (change 2 ux.md Screen /app/scan, copy rows 1 to 30;
// design.md Rules 119 to 122, 126, 127; tickets T2 and T3 step 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocument, el } from './fake-dom.js';
import { SCAN } from '../src/shared/copy.js';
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
    '<p class="back"><a href="/app">Back to the list</a></p>',
    `>${SCAN.intro}<`,
    `>${SCAN.typeHeading}<`,
    '<label for="barcode">Barcode number</label>',
    `>${SCAN.fieldHint}<`,
    `<button id="lookup" class="add" type="button">${SCAN.lookUp}</button>`,
    `>${SCAN.cameraHeading}<`,
    `<button id="camera-button" class="btn-outline full" type="button">${SCAN.startCamera}</button>`,
    `>${SCAN.privacy}<`,
    `aria-label="${SCAN.videoLabel}"`,
    '<p id="camera-msg"></p>',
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
  el(doc, b, 'h1', { id: 'title', tabindex: '-1' });
  el(doc, b, 'input', { id: 'barcode' });
  el(doc, b, 'button', { id: 'camera-button', text: 'Start camera' });
  const video = el(doc, b, 'video', { id: 'preview', hidden: true });
  video.readyState = 4;
  el(doc, b, 'p', { id: 'camera-msg' });
  el(doc, b, 'p', { id: 'result' });
  el(doc, b, 'section', { id: 'check', hidden: true });
  el(doc, b, 'p', { id: 'barcode-line' });
  el(doc, b, 'div', { id: 'status' });
  return doc;
}

function fakeStream() {
  const tracks = [{ readyState: 'live', stop() { this.readyState = 'ended'; } }];
  return { tracks, getTracks: () => tracks };
}

function harness({ gum, BarcodeDetector, mediaDevices = true, meStatus = 200 } = {}) {
  const doc = buildDoc();
  const timers = fakeTimers();
  const requests = [];
  const went = [];
  const streams = [];
  let gumCalls = 0;
  const api = {
    loadMe: async () => ({ status: meStatus, body: { csrfToken: 't', user: { displayName: 'Ana', email: 'a@test.local' }, household: { id: 1 } } }),
    request: async (method, p, body) => { requests.push({ method, path: p, body }); return { status: 404, body: { error: 'not_found' } }; },
  };
  const nav = mediaDevices ? {
    mediaDevices: {
      getUserMedia: gum ?? (async (c) => { gumCalls += 1; const s = fakeStream(); streams.push(s); assert.equal(c.audio, false); return s; }),
    },
    permissions: { query: async () => ({ state: 'granted' }) },
  } : {};
  const win = { BarcodeDetector, addEventListener() {} };
  const done = createPage({ doc, api, navigate: (p) => went.push(p), timers, win, nav });
  return { doc, timers, requests, went, streams, done, get gumCalls() { return gumCalls; }, $: (id) => doc.getElementById(id) };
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
  assert.deepEqual(h.requests, []);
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
  assert.deepEqual(h.requests, [{ method: 'POST', path: '/api/lookup', body: { barcode: '5449000000996' } }]);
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

test('a signed-out arrival goes to sign-in with next=/app/scan', async () => {
  const h = harness({ meStatus: 401, BarcodeDetector: nativeDetector([]) });
  await h.done;
  assert.deepEqual(h.went, ['/signin?next=%2Fapp%2Fscan']);
});
