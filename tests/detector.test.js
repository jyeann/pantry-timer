// src/client/scan/detector.js (design.md Rule 119, ADR-0015; ticket T3 steps 2 and 6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument } from './fake-dom.js';
import { VENDOR, LOAD_TIMEOUT_MS, locateFile, pickDetector, loadVendored } from '../src/client/scan/detector.js';

/** Manual timers: run() fires due callbacks. */
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const pending = new Map();
  return {
    setTimeout(fn, ms) { seq += 1; pending.set(seq, { fn, at: now + ms }); return seq; },
    clearTimeout(id) { pending.delete(id); },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...pending]) if (t.at <= now) { pending.delete(id); t.fn(); }
    },
    get size() { return pending.size; },
  };
}

const tick = () => new Promise((r) => setImmediate(r));

/** A fake ponyfill global as the vendored IIFE defines it (BarcodeDetectionAPI, read from the vendored file). */
function fakeApi({ prepare = async () => ({}) } = {}) {
  const calls = [];
  class BarcodeDetector {
    constructor(opts) { this.opts = opts; calls.push(['construct', opts]); }
    async detect() { return []; }
  }
  return {
    calls,
    api: {
      BarcodeDetector,
      setZXingModuleOverrides(o) { calls.push(['overrides', o]); },
      prepareZXingModule(o) { calls.push(['prepare', o]); return prepare(o); },
    },
  };
}

function setup() {
  const doc = createDocument();
  doc.head = doc.createElement('head');
  const win = {};
  const timers = fakeTimers();
  return { doc, win, timers };
}

const scripts = (doc) => doc.head.children.filter((c) => c.tagName === 'SCRIPT');

test('VENDOR holds the fixed paths and the SRI of Rule 119', () => {
  assert.equal(VENDOR.ponyfill, '/vendor/barcode-detector-3.2.5/ponyfill.js');
  assert.equal(VENDOR.wasm, '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm');
  assert.equal(VENDOR.integrity, 'sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw=');
  assert.equal(LOAD_TIMEOUT_MS, 20000);
});

test('locateFile sends every .wasm to our fixed path and anything else to /vendor/none', () => {
  assert.equal(locateFile('zxing_reader.wasm', 'https://fastly.jsdelivr.net/x/'), '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm');
  assert.equal(locateFile('other.wasm'), '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm');
  assert.equal(locateFile('zxing_reader.js'), '/vendor/none');
});

test('pickDetector uses the native detector when it supports ean_13, with the supported formats only', async () => {
  let loaded = 0;
  class BarcodeDetector {
    constructor(o) { this.o = o; }
    static async getSupportedFormats() { return ['qr_code', 'ean_13', 'upc_a']; }
  }
  const r = await pickDetector({ win: { BarcodeDetector }, loadVendored: async () => { loaded += 1; return {}; } });
  assert.equal(r.kind, 'native');
  assert.ok(r.detector instanceof BarcodeDetector);
  assert.deepEqual(r.detector.o, { formats: ['ean_13', 'upc_a'] });
  assert.equal(loaded, 0);
});

test('pickDetector falls back to the vendored one when there is no BarcodeDetector', async () => {
  const vendored = { id: 'v' };
  const r = await pickDetector({ win: {}, loadVendored: async () => vendored });
  assert.deepEqual(r, { kind: 'vendored', detector: vendored });
});

test('pickDetector falls back when getSupportedFormats lacks ean_13', async () => {
  class BarcodeDetector { static async getSupportedFormats() { return ['qr_code']; } }
  const r = await pickDetector({ win: { BarcodeDetector }, loadVendored: async () => 'v' });
  assert.equal(r.kind, 'vendored');
});

test('pickDetector falls back when the native check throws or rejects', async () => {
  class Throws { static getSupportedFormats() { throw new Error('x'); } }
  class Rejects { static async getSupportedFormats() { throw new Error('x'); } }
  class BadCtor { static async getSupportedFormats() { return ['ean_13']; } constructor() { throw new Error('no'); } }
  for (const B of [Throws, Rejects, BadCtor]) {
    const r = await pickDetector({ win: { BarcodeDetector: B }, loadVendored: async () => 'v' });
    assert.equal(r.kind, 'vendored', B.name);
  }
});

test('pickDetector rejects when the vendored load fails', async () => {
  await assert.rejects(pickDetector({ win: {}, loadVendored: async () => { throw new Error('load'); } }), /load/);
});

test('loadVendored inserts the script once with the fixed src and integrity, sets locateFile first, then prepares', async () => {
  const { doc, win, timers } = setup();
  const { api, calls } = fakeApi();
  const p = loadVendored({ doc, win, timers });
  assert.equal(scripts(doc).length, 1);
  const s = scripts(doc)[0];
  assert.equal(s.getAttribute('src'), '/vendor/barcode-detector-3.2.5/ponyfill.js');
  assert.equal(s.getAttribute('integrity'), 'sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw=');
  win.BarcodeDetectionAPI = api;
  s.dispatch('load');
  const detector = await p;
  assert.ok(detector instanceof api.BarcodeDetector);
  assert.deepEqual(calls.map((c) => c[0]), ['overrides', 'prepare', 'construct']);
  assert.equal(calls[0][1].locateFile('zxing_reader.wasm'), '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm');
  assert.deepEqual(calls[1][1], { fireImmediately: true });
  assert.deepEqual(calls[2][1], { formats: ['ean_13', 'ean_8', 'upc_a'] });
  assert.equal(timers.size, 0, 'the timeout is cleared');
  // Memoised: a second call returns the same detector and inserts nothing.
  assert.equal(await loadVendored({ doc, win, timers }), detector);
  assert.equal(scripts(doc).length, 1);
});

test('loadVendored does nothing until it is called (nothing on page load)', () => {
  const { doc } = setup();
  assert.equal(scripts(doc).length, 0);
});

test('a script error rejects, and the next call retries with a fresh script', async () => {
  const { doc, win, timers } = setup();
  const p1 = loadVendored({ doc, win, timers });
  scripts(doc)[0].dispatch('error');
  await assert.rejects(p1);
  assert.equal(scripts(doc).length, 0, 'the failed script element is removed');
  const p2 = loadVendored({ doc, win, timers });
  assert.equal(scripts(doc).length, 1);
  const { api } = fakeApi();
  win.BarcodeDetectionAPI = api;
  scripts(doc)[0].dispatch('load');
  assert.ok((await p2) instanceof api.BarcodeDetector);
});

test('a rejected prepare rejects; the retry reuses the loaded script and prepares again', async () => {
  const { doc, win, timers } = setup();
  let fail = true;
  const { api, calls } = fakeApi({ prepare: async () => { if (fail) throw new Error('wasm'); return {}; } });
  const p1 = loadVendored({ doc, win, timers });
  win.BarcodeDetectionAPI = api;
  scripts(doc)[0].dispatch('load');
  await assert.rejects(p1, /wasm/);
  fail = false;
  const d = await loadVendored({ doc, win, timers });
  assert.ok(d instanceof api.BarcodeDetector);
  assert.equal(scripts(doc).length, 1, 'no second script when the global is already there');
  assert.equal(calls.filter((c) => c[0] === 'prepare').length, 2);
});

test('20 s without readiness rejects with a timeout', async () => {
  const { doc, win, timers } = setup();
  const p = loadVendored({ doc, win, timers });
  let settled = false;
  p.catch(() => { settled = true; });
  timers.advance(LOAD_TIMEOUT_MS - 1);
  await tick();
  assert.equal(settled, false);
  timers.advance(1);
  await assert.rejects(p, /timeout/);
});

test('a load without the expected global rejects', async () => {
  const { doc, win, timers } = setup();
  const p = loadVendored({ doc, win, timers });
  scripts(doc)[0].dispatch('load');
  await assert.rejects(p, /BarcodeDetectionAPI/);
});

test('without prepareZXingModule, one detect() on a 1x1 ImageData forces the wasm', async () => {
  const { doc, win, timers } = setup();
  const seen = [];
  class ImageData { constructor(w, h) { this.width = w; this.height = h; } }
  class BarcodeDetector { async detect(img) { seen.push(img); return []; } }
  win.ImageData = ImageData;
  const p = loadVendored({ doc, win, timers });
  win.BarcodeDetectionAPI = { BarcodeDetector, setZXingModuleOverrides() {} };
  scripts(doc)[0].dispatch('load');
  await p;
  assert.equal(seen.length, 1);
  assert.equal(seen[0].width, 1);
  assert.equal(seen[0].height, 1);
});

test('review-round-1.md F13: a native getSupportedFormats() that never settles is raced against the 20 s load timeout, then the vendored decoder is used', async () => {
  const timers = fakeTimers();
  class BarcodeDetector { static getSupportedFormats() { return new Promise(() => {}); } }
  let loaded = 0;
  let result = null;
  const p = pickDetector({ win: { BarcodeDetector }, timers, loadVendored: async () => { loaded += 1; return 'vendored'; } });
  p.then((r) => { result = r; });
  timers.advance(LOAD_TIMEOUT_MS - 1);
  await tick();
  assert.equal(loaded, 0, 'still waiting for the native answer');
  assert.equal(result, null);
  timers.advance(1);
  await tick();
  await tick();
  assert.equal(loaded, 1);
  assert.deepEqual(result, { kind: 'vendored', detector: 'vendored' });
  assert.equal(timers.size, 0, 'no timer left behind');
});

test('review-round-1.md F13: a native answer in time clears the race timer', async () => {
  const timers = fakeTimers();
  class BarcodeDetector {
    constructor(o) { this.formats = o.formats; }
    static async getSupportedFormats() { return ['ean_13']; }
  }
  const r = await pickDetector({ win: { BarcodeDetector }, timers, loadVendored: async () => 'v' });
  assert.equal(r.kind, 'native');
  assert.equal(timers.size, 0);
});
