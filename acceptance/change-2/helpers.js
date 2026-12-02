// Shared setup for the change-2 ux.md AC-J24..AC-J38 checks and the design.md fake-device check (AC-J27b).
// Wraps ../change-1/helpers.js (TASKS.md change 2 conventions: change-2 tests import only this file).
// Human-owned (test package H0): read-only for builders.
//
// What it adds:
// - startApp(): the change-1 startApp plus the local Open Food Facts fixture (tests/fixtures/off-fixture.js), passed
//   to the server through the ADR-0013 seam exactly: PT_ENV=test (change-1 default `env: 'test'`) and
//   startServer({ lookupBaseUrl: fixture.baseUrl }) (design.md Rule 115, Testability "Hidden-test seams").
//   Option `browserArgs` launches this app's Chromium with extra flags (the fake-device check).
// - newPage(): the change-1 newPage plus a recorder of POST /api/lookup bodies (ux.md AC-J38 "the lookup request
//   to contain the digits and nothing else") and of CSP violations (design.md Testability fake-device step 4).
// - ux.md "Helpers (init scripts, no app hooks)": fakeCamera, denyCamera, busyCamera, noCameraDevice,
//   noMediaDevices, nativeDetector, toScan, allStopped; plus recordCamera (observes the REAL getUserMedia),
//   allStoppedAtLeave (AC-J37a), signUpFromEntry, and the ffmpeg fake-video tools (design.md Testability).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  startApp as baseStartApp, newPage as baseNewPage, expect, PASSWORD, signup,
} from '../change-1/helpers.js';
import { startOffFixture } from '../../tests/fixtures/off-fixture.js';
import { eanDrawSource } from './ean-draw.js';

export * from '../change-1/helpers.js';
export { eanModules, drawEan, eanDrawSource } from './ean-draw.js';
export { CODES as FIXTURE_CODES, REDIRECT_TARGET_PATH } from '../../tests/fixtures/off-fixture.js';

// The change-1 helpers set PLAYWRIGHT_BROWSERS_PATH before this import runs (base design.md Open question 1).
const { chromium } = await import('playwright');

/** design.md API: the one new route. */
export const LOOKUP_PATH = '/api/lookup';
/** design.md Rule 117 / Module layout: the vendored wasm path on our origin. */
export const WASM_PATH = '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm';
/** design.md Rule 117 / Rule 119: the vendored ponyfill path on our origin. */
export const PONYFILL_PATH = '/vendor/barcode-detector-3.2.5/ponyfill.js';
/** ux.md Screen: the scan page path. */
export const SCAN_PATH = '/app/scan';

/**
 * Change-1 startApp + the lookup fixture.
 * options: every startServer option (design.md Rule 100), plus
 *   fixture: false  -> no fixture and no lookupBaseUrl (test mode then has no upstream: Rule 115 "misses answer 503");
 *   browserArgs: string[] -> Chromium launch args for this app's browser (e.g. fakeDeviceArgs(y4m)).
 * Returns the change-1 app object plus `fixture` ({baseUrl, requests, hold, release, answer, reset, requestsFor, hits} or null).
 */
export async function startApp(options = {}) {
  const { fixture: wantFixture = true, browserArgs = null, ...serverOptions } = options;
  const fixture = wantFixture ? await startOffFixture() : null;
  let app;
  try {
    // ADR-0013 / Rule 115: PT_ENV=test comes from the change-1 default {env: 'test'}; caller options win.
    app = await baseStartApp(fixture ? { lookupBaseUrl: fixture.baseUrl, ...serverOptions } : serverOptions);
  } catch (err) {
    await fixture?.close();
    throw err;
  }
  app.fixture = fixture;
  let own = null;
  if (browserArgs) {
    // The change-1 newPage asks app.browser() for its browser, so replacing it is enough to add launch flags.
    app.browser = async () => {
      own ??= await chromium.launch({ args: browserArgs });
      return own;
    };
  }
  const baseClose = app.close;
  app.close = async () => {
    try {
      await baseClose();
    } finally {
      if (own) await own.close().catch(() => {});
      own = null;
      await fixture?.close();
    }
  };
  return app;
}

/** Init script: records securitypolicyviolation events of every document (design.md Testability fake-device step 4). */
const CSP_RECORDER = () => {
  window.__cspViolations = [];
  document.addEventListener('securitypolicyviolation', (e) => {
    window.__cspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI, source: e.sourceFile, line: e.lineNumber });
  }, true);
};

/**
 * Change-1 newPage (context, clock, own-origin guard, request recorder) plus:
 *   t.lookups: every POST /api/lookup as {method, body, contentType} (body is the raw request text);
 *   t.cspConsole: console lines that mention Content Security Policy;
 *   t.cspViolations(): the current document's recorded securitypolicyviolation events.
 * Same options as the change-1 newPage; `goto` runs after the extra init scripts are installed.
 */
export async function newPage(app, options = {}) {
  const { goto, ...rest } = options;
  const t = await baseNewPage(app, rest);
  t.lookups = [];
  t.cspConsole = [];
  t.context.on('request', (req) => {
    const u = new URL(req.url());
    if (u.origin === app.origin && u.pathname === LOOKUP_PATH) {
      t.lookups.push({ method: req.method(), body: req.postData(), contentType: req.headers()['content-type'] ?? null });
    }
  });
  t.page.on('console', (m) => { if (/content security policy/i.test(m.text())) t.cspConsole.push(m.text()); });
  await t.page.addInitScript(CSP_RECORDER);
  t.cspViolations = () => t.page.evaluate(() => window.__cspViolations ?? null);
  if (goto) await t.page.goto(goto);
  return t;
}

/** Recorded POST /api/lookup requests of a newPage() handle (ux.md AC-J25.3 "one lookup request"). */
export function lookupRequests(t) {
  return t.lookups.filter((r) => r.method === 'POST');
}

/**
 * ux.md journeys "Every journey starts at / and reaches pages by clicking": open the entry page, click "Sign up",
 * fill the change-1 sign-up form (helper signup) and land on /app (change-1 ux.md AC-J2.1).
 */
export async function signUpFromEntry(page, email, displayName = 'Ana', password = PASSWORD) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign up', exact: true }).first().click(); // change-1 ux.md AC-J1.1
  await signup(page, email, password, displayName);
  await expect(page).toHaveURL(/\/app$/); // change-1 ux.md AC-J2.1
}

/** ux.md helper toScan(): on /app click link "Scan a barcode"; expect /app/scan and h1 "Scan a barcode" focused. */
export async function toScan(page) {
  const link = page.getByRole('link', { name: 'Scan a barcode', exact: true });
  await expect(link, 'ux.md copy row 1, design.md Rule 126: link "Scan a barcode" on /app').toBeVisible();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${SCAN_PATH.replace(/\//g, '\\/')}$`)); // ux.md J24.1
  await expect(page.getByRole('heading', { level: 1, name: 'Scan a barcode', exact: true })).toBeFocused(); // ux.md copy row 2, J24.1
  return page;
}

// ---------- camera init scripts (ux.md "Helpers (init scripts, no app hooks)") ----------
// Each one counts calls in window.__gumCalls and keeps every track it hands out in window.__tracks (ux.md fakeCamera),
// and stores the tracks' readyState at `pagehide` in sessionStorage (ux.md AC-J37a "read before navigation via
// pagehide listener in the init script"). They patch MediaDevices.prototype.getUserMedia, which the page's
// navigator.mediaDevices.getUserMedia resolves to.

const TRACK_BOOKKEEPING = `
  window.__tracks = window.__tracks || [];
  window.__gumCalls = window.__gumCalls || 0;
  window.addEventListener('pagehide', () => {
    try { sessionStorage.setItem('__ptTracksAtPagehide', JSON.stringify(window.__tracks.map((t) => t.readyState))); } catch {}
  }, true);
`;

/** Make getUserMedia reject with a DOMException of this name (ux.md denyCamera / busyCamera / noCameraDevice). */
function rejectingCamera(page, name) {
  return page.addInitScript({
    content: `(() => {${TRACK_BOOKKEEPING}
      Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { configurable: true, writable: true,
        value: function getUserMedia() { window.__gumCalls += 1; return Promise.reject(new DOMException('test camera: ${name}', '${name}')); } });
    })();`,
  });
}

/**
 * ux.md fakeCamera(page, png), with digits instead of a PNG (design.md C5): getUserMedia resolves a
 * canvas.captureStream() of the barcode drawn by ean-draw.js (null digits = a blank white image, ux.md AC-J28/J37).
 * opts: {width = 640, height = 480, frameRate = 10}.
 */
export function fakeCamera(page, digits = '5449000000996', opts = {}) {
  const { width = 640, height = 480, frameRate = 10 } = opts;
  return page.addInitScript({
    content: `(() => {${TRACK_BOOKKEEPING}
      ${eanDrawSource}
      const DIGITS = ${JSON.stringify(digits)};
      Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { configurable: true, writable: true,
        value: async function getUserMedia() {
          window.__gumCalls += 1;
          const c = document.createElement('canvas');
          c.width = ${Number(width)}; c.height = ${Number(height)};
          drawEan(c, DIGITS);
          const stream = c.captureStream(${Number(frameRate)});
          // Repaint so the stream keeps producing frames; stops once every track has ended.
          const timer = setInterval(() => {
            if (stream.getTracks().every((t) => t.readyState === 'ended')) { clearInterval(timer); return; }
            drawEan(c, DIGITS);
          }, ${Math.round(1000 / Number(frameRate))});
          for (const t of stream.getTracks()) window.__tracks.push(t);
          return stream;
        } });
    })();`,
  });
}

/** ux.md denyCamera(page): getUserMedia rejects with NotAllowedError. */
export const denyCamera = (page) => rejectingCamera(page, 'NotAllowedError');
/** ux.md busyCamera(page): getUserMedia rejects with NotReadableError. */
export const busyCamera = (page) => rejectingCamera(page, 'NotReadableError');
/** ux.md noCameraDevice(page): getUserMedia rejects with NotFoundError. */
export const noCameraDevice = (page) => rejectingCamera(page, 'NotFoundError');

/** ux.md noMediaDevices(page): deletes navigator.mediaDevices. */
export function noMediaDevices(page) {
  return page.addInitScript(() => {
    window.__gumCalls = 0;
    window.__tracks = [];
    delete Navigator.prototype.mediaDevices;
    if ('mediaDevices' in navigator) Object.defineProperty(Navigator.prototype, 'mediaDevices', { configurable: true, get: () => undefined });
  });
}

/**
 * Observe the REAL getUserMedia without replacing what it returns: counts calls and keeps the real tracks in
 * window.__tracks, so allStopped() works with Chromium's fake-device flags (design.md Testability fake-device
 * steps 3-4 use the real getUserMedia; this wrapper passes the call and its result through unchanged).
 * Also gives AC-J24's "no getUserMedia call" a counter.
 */
export function recordCamera(page) {
  return page.addInitScript({
    content: `(() => {${TRACK_BOOKKEEPING}
      const real = MediaDevices.prototype.getUserMedia;
      if (typeof real !== 'function') return;
      Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { configurable: true, writable: true,
        value: async function getUserMedia(constraints) {
          window.__gumCalls += 1;
          const stream = await real.call(this, constraints);
          for (const t of stream.getTracks()) window.__tracks.push(t);
          return stream;
        } });
    })();`,
  });
}

/**
 * ux.md nativeDetector(page, value): window.BarcodeDetector with getSupportedFormats() = ['ean_13','ean_8','upc_a']
 * and detect() resolving [{rawValue: value, format: 'ean_13'}] (value null: detect() resolves []).
 * window.__detectCalls counts detect() calls.
 */
export function nativeDetector(page, value) {
  return page.addInitScript((v) => {
    window.__detectCalls = 0;
    class BarcodeDetector {
      constructor(options) { this.formats = options && options.formats; }
      static async getSupportedFormats() { return ['ean_13', 'ean_8', 'upc_a']; }
      async detect() {
        window.__detectCalls += 1;
        return v === null ? [] : [{ rawValue: v, format: 'ean_13', boundingBox: new DOMRectReadOnly(0, 0, 1, 1), cornerPoints: [] }];
      }
    }
    window.BarcodeDetector = BarcodeDetector;
  }, value ?? null);
}

/** readyState of every track handed out so far (window.__tracks), in order; [] when none. */
export function trackStates(page) {
  return page.evaluate(() => (window.__tracks ?? []).map((t) => t.readyState));
}

/** Number of getUserMedia calls seen by the camera init script in the current document. */
export function cameraCalls(page) {
  return page.evaluate(() => window.__gumCalls ?? 0);
}

/**
 * ux.md allStopped(): every track in window.__tracks has readyState 'ended'. Returns false when no track was ever
 * handed out, so a camera that never started cannot pass as "stopped".
 */
export async function allStopped(page) {
  const states = await trackStates(page);
  return states.length > 0 && states.every((s) => s === 'ended');
}

/**
 * ux.md AC-J37a: the tracks' readyState as recorded by the init script at the last `pagehide` of this tab
 * (read on the page navigated to; same origin, same tab). True only if at least one track existed and all had ended.
 */
export async function allStoppedAtLeave(page) {
  const raw = await page.evaluate(() => { try { return sessionStorage.getItem('__ptTracksAtPagehide'); } catch { return null; } });
  const states = raw ? JSON.parse(raw) : [];
  return states.length > 0 && states.every((s) => s === 'ended');
}

// ---------- fake-device video (design.md Testability "Fake-device check", Conflict C5) ----------

/** True when `ffmpeg` runs from PATH (design.md Testability: skip with a printed reason otherwise). */
export function ffmpegAvailable() {
  const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return !r.error && r.status === 0;
}

/** design.md Testability fake-device step 3: Chromium flags for a fake camera playing `y4mPath`. */
export function fakeDeviceArgs(y4mPath) {
  return ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4mPath}`];
}

/**
 * design.md Testability fake-device steps 1-2: draw `digits` with ean-draw.js on a 640x480 white canvas in a blank
 * page of a throwaway Chromium, screenshot it to <dir>/ean.png, then
 *   ffmpeg -loglevel error -loop 1 -i <dir>/ean.png -t 3 -r 10 -pix_fmt yuv420p -f yuv4mpegpipe <dir>/ean.y4m
 * Returns {y4m, png, dir} or {skip: reason} when ffmpeg is missing. Files live in a mkdtemp dir (never committed;
 * `.gitignore` has *.png). Caller removes `dir` (removeFakeVideo).
 */
export async function makeFakeVideo(digits, { width = 640, height = 480 } = {}) {
  if (!ffmpegAvailable()) return { skip: 'ffmpeg not found: fake-device camera check not run' }; // design.md Testability
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-cam-'));
  const png = path.join(dir, 'ean.png');
  const y4m = path.join(dir, 'ean.y4m');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:#fff}canvas{display:block}</style><canvas width="${width}" height="${height}"></canvas>`);
    await page.evaluate(`(() => { ${eanDrawSource}; drawEan(document.querySelector('canvas'), ${JSON.stringify(digits)}); })()`);
    await page.locator('canvas').screenshot({ path: png });
  } finally {
    await browser.close();
  }
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-loop', '1', '-i', png, '-t', '3', '-r', '10', '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', y4m], { encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(`ffmpeg failed (status ${r.status}): ${r.error?.message ?? r.stderr}`);
  }
  return { y4m, png, dir };
}

/** Remove the temp dir of makeFakeVideo (no-op for a skip result). */
export function removeFakeVideo(video) {
  if (video?.dir) fs.rmSync(video.dir, { recursive: true, force: true });
}
