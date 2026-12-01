// Decoder choice (design.md Rule 119, ADR-0015): the browser's BarcodeDetector when it reads ean_13, otherwise the
// vendored barcode-detector ponyfill and its zxing wasm, both from our own origin, loaded on the first
// "Start camera" press only. Nothing here runs on page load.
import { BARCODE_FORMATS } from '../../shared/barcode.js';

/** Fixed vendored paths and the ponyfill's SRI (Rule 117: base64 of the sha256 of ponyfill.js). */
export const VENDOR = Object.freeze({
  ponyfill: '/vendor/barcode-detector-3.2.5/ponyfill.js',
  wasm: '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm',
  none: '/vendor/none',
  integrity: 'sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw=',
});

/** Rule 119: 20 s without readiness is the Decoder failed state. */
export const LOAD_TIMEOUT_MS = 20000;

/**
 * Emscripten locateFile override: the wasm always comes from our fixed path (never the library's CDN default).
 * @param {string} file
 */
export function locateFile(file) {
  return typeof file === 'string' && file.endsWith('.wasm') ? VENDOR.wasm : VENDOR.none;
}

/**
 * Native first (Rule 119); any exception in the native check means "use the vendored one". With `timers`, the native
 * getSupportedFormats() is raced against the same load timeout (review-round-1.md F13); losing the race also means
 * "use the vendored one", which then gets its own load window.
 * @param {{win: any, loadVendored: () => Promise<any>, timers?: {setTimeout: Function, clearTimeout: Function},
 *   timeoutMs?: number}} o
 * @returns {Promise<{kind: 'native' | 'vendored', detector: any}>}
 */
export async function pickDetector({ win, loadVendored, timers, timeoutMs = LOAD_TIMEOUT_MS }) {
  try {
    const Native = win.BarcodeDetector;
    if (typeof Native === 'function') {
      const supported = await withTimeout(Promise.resolve().then(() => Native.getSupportedFormats()), timers, timeoutMs);
      if (Array.isArray(supported) && supported.includes('ean_13')) {
        return { kind: 'native', detector: new Native({ formats: BARCODE_FORMATS.filter((f) => supported.includes(f)) }) };
      }
    }
  } catch { /* fall through to the vendored decoder */ }
  return { kind: 'vendored', detector: await loadVendored() };
}

/** Reject after `ms` on the injected timers (no race without timers); the timer is always cleared. */
function withTimeout(promise, timers, ms) {
  if (!timers || typeof timers.setTimeout !== 'function') return promise;
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = timers.setTimeout(() => reject(new Error('native detector check timeout')), ms);
  });
  promise.catch(() => {});
  return Promise.race([promise, timeout]).finally(() => timers.clearTimeout(timer));
}

/** Per-document memo: the pending or settled load, and the inserted script element. */
const loads = new WeakMap();

function insertScript(doc) {
  const s = doc.createElement('script');
  s.setAttribute('src', VENDOR.ponyfill);
  s.setAttribute('integrity', VENDOR.integrity);
  (doc.head ?? doc.body).append(s);
  return s;
}

function waitForScript(script) {
  return new Promise((resolve, reject) => {
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('vendored decoder script failed to load')));
  });
}

async function prepare(win, state, doc) {
  if (!win.BarcodeDetectionAPI) {
    if (state.script) state.script.remove();
    state.script = insertScript(doc);
    try {
      await waitForScript(state.script);
    } catch (err) {
      state.script.remove();
      state.script = null;
      throw err;
    }
  }
  const api = win.BarcodeDetectionAPI;
  if (!api || typeof api.BarcodeDetector !== 'function') throw new Error('BarcodeDetectionAPI missing after load');
  // Before anything else, so the wasm is never fetched from the library's default CDN location.
  api.setZXingModuleOverrides({ locateFile });
  if (typeof api.prepareZXingModule === 'function') {
    // barcode-detector 3.2.5 (read in the vendored file): prepareZXingModule({fireImmediately: true}) instantiates
    // the wasm module with the overrides above and resolves with it; it rejects when the wasm cannot load.
    await api.prepareZXingModule({ fireImmediately: true });
    return new api.BarcodeDetector({ formats: [...BARCODE_FORMATS] });
  }
  // Fallback named in Rule 119: one detect() on a 1x1 ImageData forces the wasm to load.
  const detector = new api.BarcodeDetector({ formats: [...BARCODE_FORMATS] });
  await detector.detect(new win.ImageData(1, 1));
  return detector;
}

/**
 * Load the vendored decoder once per page (memoised); a failed load is forgotten so the next press retries.
 * @param {{doc: any, win: any, timers: {setTimeout: Function, clearTimeout: Function}, timeoutMs?: number}} o
 * @returns {Promise<any>} a BarcodeDetector-like object
 */
export function loadVendored({ doc, win, timers, timeoutMs = LOAD_TIMEOUT_MS }) {
  let state = loads.get(doc);
  if (state && state.promise) return state.promise;
  if (!state) { state = { promise: null, script: null }; loads.set(doc, state); }
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = timers.setTimeout(() => reject(new Error('vendored decoder timeout')), timeoutMs);
  });
  const work = prepare(win, state, doc);
  work.catch(() => {}); // a late failure after the timeout is already reported as the timeout
  const promise = Promise.race([work, timeout]).finally(() => timers.clearTimeout(timer));
  state.promise = promise;
  promise.catch(() => { if (state.promise === promise) state.promise = null; });
  return promise;
}
