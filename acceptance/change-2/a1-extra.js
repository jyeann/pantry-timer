// Extra helpers for test package A1 (ac2-j24..ac2-j31). Owned by A1; read-only for builders.
// Imports only ./helpers.js (TASKS.md change 2 conventions). Nothing here is an app hook: init scripts only observe
// the page (status text, getUserMedia constraints, BarcodeDetector options) or gate the test fakes from helpers.js.
import {
  expect, newPage, signUpFromEntry, toScan, plusDays,
} from './helpers.js';

// ---------- selectors (roles and ux.md text; ux.md "Screen: /app/scan", copy table) ----------
/** ux.md:33 field "Barcode number" (copy row 17). */
export const barcodeField = (page) => page.getByRole('textbox', { name: 'Barcode number', exact: true });
/** ux.md:34 button "Look up" (copy row 5). */
export const lookUpButton = (page) => page.getByRole('button', { name: 'Look up', exact: true });
/** ux.md:36 button "Start camera" (copy row 5). */
export const startCameraButton = (page) => page.getByRole('button', { name: 'Start camera', exact: true });
/** ux.md:36 the same button while the camera is on: "Stop camera" (copy row 5). */
export const stopCameraButton = (page) => page.getByRole('button', { name: 'Stop camera', exact: true });
/** ux.md:81 button "Try the lookup again" (copy row 5). */
export const retryLookupButton = (page) => page.getByRole('button', { name: 'Try the lookup again', exact: true });
/** ux.md:43 button "Cancel" (copy row 5). */
export const cancelButton = (page) => page.getByRole('button', { name: 'Cancel', exact: true });
/** ux.md:29 link "Back to the list". */
export const backLink = (page) => page.getByRole('link', { name: 'Back to the list', exact: true });
/** ux.md:41 h2 "Check and add" (copy row 4). */
export const checkHeading = (page) => page.getByRole('heading', { level: 2, name: 'Check and add', exact: true });
/** ux.md:38 `<video aria-label="Camera preview">` (copy row 7). */
export const cameraPreview = (page) => page.getByLabel('Camera preview', { exact: true });

/**
 * Visible copy, excluding the live region and links (the same text is also announced in role=status, ux.md state
 * table, and change-1 error summaries repeat field errors as links). Exact match.
 */
export const shownText = (page, text) => page.getByText(text, { exact: true })
  .and(page.locator(':not(a):not([role="status"]):not([role="status"] *)'));

/** A listitem of the /app list containing `name` (change-1 ux.md J6a rows). */
export const listRow = (page, name) => page.getByRole('main').getByRole('listitem')
  .filter({ has: page.getByText(name, { exact: true }) });

// ---------- journey helpers ----------
let seq = 0;
/**
 * ux.md:96 "Every journey starts at / and reaches pages by clicking": new context, optional init scripts (`setup`
 * runs before the first navigation), sign up from "/", click "Scan a barcode" (toScan). Unique email per call.
 * Returns the newPage handle.
 */
export async function openScan(app, prefix, { setup, ...pageOpts } = {}) {
  seq += 1;
  const t = await newPage(app, pageOpts);
  await recordStatus(t.page);
  if (setup) await setup(t.page);
  await signUpFromEntry(t.page, `${prefix}-${seq}-${process.pid}@test.local`);
  await toScan(t.page);
  return t;
}

/** Type a number into "Barcode number" (keyboard only from the focused field) and press Enter (ux.md J25.1). */
export async function typeNumber(page, value) {
  const field = barcodeField(page);
  await field.focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  if (value) await page.keyboard.type(value);
  await page.keyboard.press('Enter');
}

/** Fill the expiry date with +N (change-1 helpers plusDays; ux.md "+N"). */
export async function fillDate(page, n) {
  await page.getByLabel('Expiry date', { exact: true }).fill(plusDays(n));
}

// ---------- observers (init scripts) ----------

/**
 * Records every non-empty text that any [role=status] element takes, in order, in window.__statusLog (a change to the
 * same text after a clear counts again). Lets a check see an announcement that a later one overwrote
 * (ux.md AC-J26 "status 'Camera on...' then Found") and count "once" (ux.md:71 "same text, once").
 */
export function recordStatus(page) {
  return page.addInitScript(() => {
    window.__statusLog = [];
    const last = new WeakMap();
    const scan = () => {
      for (const el of document.querySelectorAll('[role="status"]')) {
        const text = (el.textContent || '').trim();
        if (last.get(el) !== text) {
          last.set(el, text);
          if (text) window.__statusLog.push(text);
        }
      }
    };
    const start = () => {
      scan();
      new MutationObserver(scan).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['role'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  });
}
/** window.__statusLog of the current document. */
export const statusLog = (page) => page.evaluate(() => window.__statusLog ?? []);

/**
 * Wraps the (already faked) getUserMedia: records each call's constraints in window.__gumConstraints and, with
 * {hold: true}, waits until releaseCamera(page) before answering, so the "Permission asked" state stays on screen
 * (ux.md:68). Must be installed AFTER fakeCamera/denyCamera/... so it wraps them.
 */
export function observeCamera(page, { hold = false } = {}) {
  return page.addInitScript((holdIt) => {
    window.__gumConstraints = [];
    if (holdIt) {
      window.__cameraGate = new Promise((resolve) => { window.__releaseCamera = resolve; });
      // A browser whose camera prompt is open answers permissions.query({name:'camera'}) with 'prompt'
      // (design.md Rule 120). Headless Chromium answers 'denied' for an ungranted camera, which no real prompt
      // state matches, so the held camera reports 'prompt' like a real browser would while asking.
      const P = window.Permissions && Permissions.prototype;
      if (P && typeof P.query === 'function') {
        const realQuery = P.query;
        Object.defineProperty(P, 'query', {
          configurable: true, writable: true,
          value: function query(desc) {
            if (desc && desc.name === 'camera') {
              const status = new EventTarget();
              Object.defineProperties(status, { state: { value: 'prompt' }, name: { value: 'camera' }, onchange: { value: null, writable: true } });
              return Promise.resolve(status);
            }
            return realQuery.call(this, desc);
          },
        });
      }
    }
    const proto = window.MediaDevices && MediaDevices.prototype;
    if (!proto || typeof proto.getUserMedia !== 'function') return;
    const prev = proto.getUserMedia;
    Object.defineProperty(proto, 'getUserMedia', {
      configurable: true, writable: true,
      value: async function getUserMedia(constraints) {
        window.__gumConstraints.push(JSON.parse(JSON.stringify(constraints ?? null)));
        if (window.__cameraGate) await window.__cameraGate;
        return prev.call(this, constraints);
      },
    });
  }, hold);
}
export const cameraConstraints = (page) => page.evaluate(() => window.__gumConstraints ?? []);
export const releaseCamera = (page) => page.evaluate(() => { window.__cameraGate = null; window.__releaseCamera?.(); });

/** Wraps nativeDetector's BarcodeDetector to record the `formats` each instance is built with (window.__detectorFormats). Install AFTER nativeDetector. */
export function observeDetector(page) {
  return page.addInitScript(() => {
    window.__detectorFormats = [];
    const Base = window.BarcodeDetector;
    if (typeof Base !== 'function') return;
    window.BarcodeDetector = class extends Base {
      constructor(options) {
        super(options);
        window.__detectorFormats.push(options && options.formats ? [...options.formats] : null);
      }
    };
  });
}
export const detectorFormats = (page) => page.evaluate(() => window.__detectorFormats ?? []);
export const detectCalls = (page) => page.evaluate(() => window.__detectCalls ?? 0);

// ---------- layout and look ----------

/** True when `a` comes before `b` in DOM order (ux.md:28 "visual order equals DOM order"). */
export async function isBefore(a, b) {
  const ha = await a.elementHandle();
  const hb = await b.elementHandle();
  return ha.evaluate((x, y) => Boolean(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING), hb);
}

/** Text of the first `a[href]` after `locator` in DOM order (ux.md:29 "first link after the h1"). */
export async function firstLinkAfter(locator) {
  return locator.evaluate((start) => {
    const links = [...document.querySelectorAll('a[href]')];
    const next = links.find((a) => start.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
    return next ? next.textContent.trim() : null;
  });
}

/**
 * Computed look of a button for ux.md Rule S1 (ux.md:50-59): background, the resolved `--biro` token in the button's
 * own cascade context, transparency and border widths.
 */
export async function buttonLook(locator) {
  return locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const probe = document.createElement('span');
    probe.hidden = true;
    el.parentElement.appendChild(probe);
    probe.style.setProperty('background-color', 'var(--color-text)'); // look A: the filled (primary) colour is the near-black text token
    const biro = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const transparentColor = (c) => c === 'transparent' || /^rgba\(.*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    return {
      background: cs.backgroundColor,
      biro,
      biroDefined: !transparentColor(biro),
      transparent: transparentColor(cs.backgroundColor),
      borders: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map((w) => parseFloat(w)),
    };
  });
}

/** ux.md Rule S1 "filled": non-transparent background equal to --biro. Polls (a CSS transition may be running). */
export async function expectFilled(locator, why) {
  await expect.poll(async () => {
    const l = await buttonLook(locator);
    return l.biroDefined && !l.transparent && l.background === l.biro;
  }, { message: `${why}: filled (background --color-text, look A)` }).toBe(true);
}

/** ux.md Rule S1 "outline": transparent background, border at least 2 px on every side. Polls. */
export async function expectOutline(locator, why) {
  await expect.poll(async () => {
    const l = await buttonLook(locator);
    return l.background !== l.biro && l.borders.every((w) => w >= 1);
  }, { message: `${why}: outline (look A: not the filled colour, a visible border)` }).toBe(true);
}

/** Names of the visible buttons inside `main` whose background is not transparent (ux.md AC-J29 Rule S1). */
export async function filledButtonsInMain(page) {
  const buttons = page.getByRole('main').getByRole('button');
  const n = await buttons.count();
  const filled = [];
  for (let i = 0; i < n; i += 1) {
    const b = buttons.nth(i);
    if (!(await b.isVisible())) continue;
    const look = await buttonLook(b);
    if (look.background === look.biro) filled.push((await b.textContent()).trim());
  }
  return filled;
}

/** Bounding boxes: element fully inside the viewport (ux.md Rule S2, AC-J28). */
export async function fullyInViewport(page, locator) {
  const box = await locator.boundingBox();
  const vp = page.viewportSize();
  if (!box || box.height === 0) return false;
  return box.y >= 0 && box.x >= 0 && box.y + box.height <= vp.height + 0.5 && box.x + box.width <= vp.width + 0.5;
}

// ---------- review round 1 additions (docs/product/pantry-timer/changes/2/review-round-1.md F1, F2, F7, F10, F13) ----------

/**
 * Hold every request matching `pattern` (page.route glob) until release(); release continues them in order and
 * removes the route. Used to keep a lookup running (review-round-1.md F1) or the wasm loading (F2).
 */
export async function holdRoute(page, pattern) {
  const held = [];
  await page.route(pattern, (route) => { held.push(route); });
  return {
    held,
    async release() {
      for (const r of held.splice(0)) await r.continue();
      await page.unroute(pattern);
    },
  };
}

/** ux.md:40 `<p id="result">` (the result line that gets aria-busy while a lookup runs; review-round-1.md F1). */
export const resultLine = (page) => page.locator('#result');

/**
 * window.BarcodeDetector whose getSupportedFormats() never settles (review-round-1.md F13: it must be raced against
 * the 20 s load timeout). detect() resolves [] and is never expected to be reached through this detector.
 */
export function hangingNativeDetector(page) {
  return page.addInitScript(() => {
    class BarcodeDetector {
      constructor(options) { this.formats = options && options.formats; }
      static getSupportedFormats() { return new Promise(() => {}); }
      async detect() { return []; }
    }
    window.BarcodeDetector = BarcodeDetector;
  });
}

/**
 * Waits until the vendored zxing module is compiled, through the ponyfill's own global (design.md Rule 119 names
 * `BarcodeDetectionAPI`; "one detect() on a 1x1 ImageData does the same" as prepare). Same module instance as the
 * page's, so after this resolves the page's own readiness promise has resolved too. Returns false when the global
 * is missing (the ponyfill script never loaded).
 */
export function waitVendoredDecoderReady(page) {
  return page.evaluate(async () => {
    const api = window.BarcodeDetectionAPI;
    if (!api || typeof api.BarcodeDetector !== 'function') return false;
    try { await new api.BarcodeDetector({ formats: ['ean_13'] }).detect(new ImageData(1, 1)); } catch { /* readiness only */ }
    return true;
  });
}

/**
 * The decorative aiming frame (ux.md:38, review-round-1.md F7): `aria-hidden="true"` elements in main, after the h2
 * "Or use the camera", whose box overlaps the visible `<video aria-label="Camera preview">`. For each, the
 * animation-name of it and of every descendant.
 */
export function aimingFrames(page) {
  return page.evaluate(() => {
    const video = document.querySelector('video[aria-label="Camera preview"]');
    const heading = [...document.querySelectorAll('h2')].find((h) => h.textContent.trim() === 'Or use the camera');
    if (!video || !heading) return { video: Boolean(video), heading: Boolean(heading), frames: [] };
    const v = video.getBoundingClientRect();
    const overlaps = (r) => r.width > 0 && r.height > 0 && r.left < v.right && r.right > v.left && r.top < v.bottom && r.bottom > v.top;
    const frames = [...document.querySelectorAll('main [aria-hidden="true"]')]
      .filter((el) => el !== video && !el.contains(video))
      .filter((el) => heading.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      .filter((el) => overlaps(el.getBoundingClientRect()))
      .map((el) => ({ tag: el.tagName, animations: [el, ...el.querySelectorAll('*')].map((n) => getComputedStyle(n).animationName) }));
    return { video: true, heading: true, frames };
  });
}

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md G7) ----------

/**
 * Shadows on the aiming frame (review-round-2.md G7 "thin dark outline (text-shadow or drop-shadow ring)"): for every
 * frame found by the same rule as aimingFrames(), the text-shadow, box-shadow and drop-shadow filters of the frame,
 * its descendants and their ::before/::after, with whether each names a dark colour (relative luminance < 0.5).
 */
export function aimingFrameShadows(page) {
  return page.evaluate(() => {
    const video = document.querySelector('video[aria-label="Camera preview"]');
    const heading = [...document.querySelectorAll('h2')].find((h) => h.textContent.trim() === 'Or use the camera');
    if (!video || !heading) return [];
    const v = video.getBoundingClientRect();
    const overlaps = (r) => r.width > 0 && r.height > 0 && r.left < v.right && r.right > v.left && r.top < v.bottom && r.bottom > v.top;
    const frames = [...document.querySelectorAll('main [aria-hidden="true"]')]
      .filter((el) => el !== video && !el.contains(video))
      .filter((el) => heading.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      .filter((el) => overlaps(el.getBoundingClientRect()));
    const dark = (s) => {
      const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(s);
      if (!m) return /black/.test(s);
      const lin = (c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * lin(+m[1]) + 0.7152 * lin(+m[2]) + 0.0722 * lin(+m[3]) < 0.5;
    };
    const out = [];
    for (const f of frames) {
      for (const n of [f, ...f.querySelectorAll('*')]) {
        for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(n, pseudo);
          for (const [prop, val] of [['text-shadow', cs.textShadow], ['box-shadow', cs.boxShadow], ['filter', cs.filter]]) {
            if (!val || val === 'none') continue;
            if (prop === 'filter' && !/drop-shadow/.test(val)) continue;
            out.push({ prop, val, dark: dark(val) });
          }
        }
      }
    }
    return out;
  });
}
