// Extra helpers for test package A2 (ux.md AC-J32..AC-J38). Human-owned, read-only for builders.
// Everything here builds on acceptance/change-2/helpers.js (H0) and adds only selectors and small flows that
// helpers.js does not have. Selectors are roles and ux.md text (TASKS.md conventions, change-1 test-notes.md).
import assert from 'node:assert/strict';
import {
  expect, PASSWORD, plusDays, signin, signup, nameField, dateField, addButton, LOOKUP_PATH,
} from './helpers.js';

// ---------- selectors (ux.md "Screen: /app/scan", copy table) ----------

/** ux.md Screen item 4 / copy row 17: field "Barcode number". */
export const barcodeField = (page) => page.getByRole('textbox', { name: 'Barcode number', exact: true });
/** ux.md copy row 5. */
export const lookUpButton = (page) => page.getByRole('button', { name: 'Look up', exact: true });
/** ux.md copy row 5. */
export const startCameraButton = (page) => page.getByRole('button', { name: 'Start camera', exact: true });
/** ux.md copy row 5 ("becomes Stop camera while on"). */
export const stopCameraButton = (page) => page.getByRole('button', { name: 'Stop camera', exact: true });
/** ux.md copy row 5 (Lookup failed state only). */
export const retryLookupButton = (page) => page.getByRole('button', { name: 'Try the lookup again', exact: true });
/** ux.md Screen item 7, copy row 4. */
export const checkHeading = (page) => page.getByRole('heading', { name: 'Check and add', exact: true });
/** ux.md Screen item 7 "button Cancel" (scoped to main so header controls never match). */
export const cancelButton = (page) => page.getByRole('main').getByRole('button', { name: 'Cancel', exact: true });
/** ux.md Screen item 8 "the button Undo". */
export const undoButton = (page) => page.getByRole('button', { name: 'Undo', exact: true });
/** ux.md Screen item 1 "the link Back to the list". */
export const backToList = (page) => page.getByRole('link', { name: 'Back to the list', exact: true });
/** ux.md copy row 1 / J24.1: link on /app. */
export const scanLink = (page) => page.getByRole('link', { name: 'Scan a barcode', exact: true });
/** ux.md copy row 2: h1 of the scan page. */
export const scanH1 = (page) => page.getByRole('heading', { level: 1, name: 'Scan a barcode', exact: true });
/** ux.md copy row 30 / J38 "The attribution line is on the scan page at all times". */
export const ATTRIBUTION = 'Product data from Open Food Facts';
export const attribution = (page) => page.getByText(ATTRIBUTION, { exact: true });
/**
 * The on-page element with exactly this text, outside the role=status region. ux.md's state table often shows a text
 * AND announces the same text ("same text"), so without this filter getByText would match both.
 */
const OUTSIDE_STATUS = 'xpath=//*[not(ancestor-or-self::*[@role="status"])]';
export const shown = (page, text) => page.getByText(text, { exact: true }).and(page.locator(OUTSIDE_STATUS));
/** role=alert elements containing the text (ux.md "Form message area (role=alert)"). */
export const alertWith = (page, text) => page.getByRole('alert').filter({ hasText: text });

/** change-1 ux.md J6a outline: the `ul` under h2 "What to eat first" on /app (same xpath the change-1 tests use). */
export const listItems = (page) =>
  page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]').getByRole('listitem');
export const listRow = (page, name) => listItems(page).filter({ has: page.getByText(name, { exact: true }) });

// ---------- ux.md / change-1 copy used by several A2 files ----------

/** change-1 ux.md J13.2 (reused unchanged, ux.md "Reused unchanged: ... J13 limit ... texts"). */
export const LIMIT_MSG = 'Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.';
/** change-1 ux.md Copy "Fair-use cap" (ux.md J34.3 "the 1,000 fair-use cap with its change 1 text"). */
export const FAIR_USE_MSG = 'Your household has reached 1,000 items, the fair-use limit. Remove some to add more.';
/** change-1 ux.md Screens /app "read-only member" text (ux.md AC-J35). */
export const READ_ONLY_MSG = 'You can view this list. Only the owner can add while the household is on Free.';
/** ux.md copy row 21 (visible and announced forms). */
export const foundVisible = (name) => `Found: ${name}. Check the name, then enter the expiry date.`;
export const foundAnnounced = (name) => `Found ${name}. Check the name, then enter the expiry date.`;
/** ux.md copy row 26 (toast) and Added announcement without limit suffix. */
export const addedToast = (name) => `Added ${name}.`;
export const addedAnnounced = (name, phrase, suffix = '') => `Added ${name}, ${phrase}.${suffix} Press Ctrl+Z to undo.`;

// ---------- sign-in from the entry page (ux.md Journeys: "starts at / and reaches pages by clicking") ----------

/** Open "/", click the header link "Sign in" (change-1 ux.md J1.1), sign in, land on /app (change-1 ux.md J4). */
export async function signInFromEntry(page, email, password = PASSWORD) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in', exact: true }).first().click(); // change-1 ux.md J1.1
  await signin(page, email, password);
  await expect(page).toHaveURL(/\/app$/);
}

/** Sign up through an invite link the person was given (change-1 ux.md J10.3/J10.4): open it, "Sign up to join", sign up. */
export async function joinThroughInvite(page, href, email, displayName) {
  await page.goto(href); // ux.md Journeys: links the person was given (outbox invite) may be opened directly
  await page.getByRole('link', { name: 'Sign up to join', exact: true })
    .or(page.getByRole('button', { name: 'Sign up to join', exact: true })).click(); // change-1 ux.md J10.3
  await page.waitForURL((u) => u.pathname === '/signup');
  await signup(page, email, PASSWORD, displayName);
  await expect(page.getByText(/^You joined .+\.$/).first()).toBeVisible(); // change-1 ux.md J10.4
}

/** change-1 ux.md Navigation (LEAD amendment): the account menu entry by accessible name (role not fixed there). */
export function menuItem(page, name) {
  return page.getByRole('menuitem', { name, exact: true })
    .or(page.getByRole('link', { name, exact: true }))
    .or(page.getByRole('button', { name, exact: true }))
    .filter({ visible: true })
    .first();
}

/** Open the account menu ("Account: <name>", change-1 ux.md J4.1) and click an entry. */
export async function openMenuItem(page, displayName, entry) {
  await page.getByRole('button', { name: `Account: ${displayName}`, exact: true }).click();
  await menuItem(page, entry).click();
}

// ---------- lookups and adds on the scan page ----------

const isLookup = (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === LOOKUP_PATH;
const isAdd = (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/items';

/**
 * Type `raw` into "Barcode number" and press "Look up" (ux.md J25.1). Resolves with the POST /api/lookup response.
 * If the page sends no lookup at all, the error says so (a missing typed path, not a selector problem).
 */
export async function typedLookup(page, raw, { press = 'click' } = {}) {
  const resp = page.waitForResponse(isLookup);
  resp.catch(() => {});
  await barcodeField(page).fill(raw);
  if (press === 'Enter') await barcodeField(page).press('Enter');
  else await lookUpButton(page).click();
  try {
    return await resp;
  } catch (err) {
    throw new Error(`no POST ${LOOKUP_PATH} answered after "Look up" with "${raw}" (ux.md J25.1-J25.4: a valid number goes to the lookup): ${err.message.split('\n')[0]}`);
  }
}

/** Typed lookup that must end in Found <name> (ux.md state Found, copy row 21). */
export async function typedFound(page, digits, name) {
  const res = await typedLookup(page, digits);
  assert.equal(res.status(), 200, `POST ${LOOKUP_PATH} for ${digits} answers 200 (design.md API)`);
  await expect(shown(page, foundVisible(name))).toBeVisible();
  await expect(nameField(page)).toHaveValue(name);
  return res;
}

/** Fill Expiry date with +n and press "Add item" (ux.md J29.2). Resolves with the POST /api/items response. */
export async function addOnScan(page, n) {
  const resp = page.waitForResponse(isAdd);
  resp.catch(() => {});
  await dateField(page).fill(plusDays(n));
  await addButton(page).click();
  return resp;
}

/**
 * ux.md Rule S1: accessible names of the VISIBLE buttons inside main whose background is not transparent
 * ("Filled (primary): background --biro"; "Outline: transparent background").
 */
export function filledButtons(page) {
  return page.getByRole('main').evaluate((main) => [...main.querySelectorAll('button')].filter((b) => {
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden') return false;
    const probe = document.createElement('span');
    probe.hidden = true;
    b.parentElement.appendChild(probe);
    probe.style.setProperty('background-color', 'var(--color-text)'); // look A: filled = the near-black text token
    const filled = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return cs.backgroundColor === filled;
  }).map((b) => (b.getAttribute('aria-label') || b.textContent).replace(/\s+/g, ' ').trim()));
}

/** True when locator `b` comes after locator `a` in document order (ux.md "DOM order"). */
export async function follows(a, b) {
  const other = await b.elementHandle();
  return a.evaluate((el, o) => Boolean(el.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING), other);
}

/** Accessible-ish name of the focused element (button text, aria-label, or label of an input). */
export function focusedName(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const label = el.labels && el.labels[0] ? el.labels[0].textContent : '';
    return (el.getAttribute('aria-label') || label || el.textContent || '').replace(/\s+/g, ' ').trim();
  });
}

/**
 * The per-user lookup limit. design.md Conflict C7: "The numbers are exported constants LOOKUP.PER_USER etc. in
 * server/services/lookup.js, which acceptance helpers may import". Until that module exists, the numbers of
 * design.md ADR-0012 / Rule 111 ("20 lookups per user per 60 s") are used and `source` says so.
 */
export async function perUserLookupLimit() {
  const url = new URL('../../server/services/lookup.js', import.meta.url);
  try {
    const mod = await import(url.href);
    const p = mod.LOOKUP && mod.LOOKUP.PER_USER;
    if (p && Number.isInteger(p.limit) && Number.isInteger(p.windowMs)) {
      return { limit: p.limit, windowMs: p.windowMs, source: 'server/services/lookup.js LOOKUP.PER_USER (design.md C7)' };
    }
  } catch (err) {
    if (!(err && err.code === 'ERR_MODULE_NOT_FOUND' && String(err.message).includes(url.pathname))) throw err;
  }
  return { limit: 20, windowMs: 60000, source: 'design.md ADR-0012 / Rule 111 (LOOKUP not exported yet)' };
}

/**
 * readyState of the tracks handed out by the getUserMedia calls after the first `sinceCount` tracks
 * (window.__tracks, helpers.js fakeCamera/recordCamera): i.e. the tracks of the newest camera start.
 */
export function tracksSince(page, sinceCount) {
  return page.evaluate((n) => (window.__tracks ?? []).slice(n).map((t) => t.readyState), sinceCount);
}

/** Hide or show the page as the browser would (ux.md AC-J37b "dispatch visibilitychange with visibilityState hidden"). */
export function setVisibility(page, state) {
  return page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

// ---------- review round 1 helpers (docs/product/pantry-timer/changes/2/review-round-1.md) ----------

/** ux.md AC-J38 axe tags (as change-1 AC-J21). */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag22aa'];

/** ux.md AC-J38: axe with AXE_TAGS in light and dark; zero violations. */
export async function expectNoAxeViolations(page, label) {
  const { AxeBuilder } = await import('@axe-core/playwright');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const result = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    const summary = result.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target}`);
    assert.deepEqual(summary, [], `axe violations on /app/scan, ${label}, ${colorScheme}`);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

/**
 * Hold every request of `method` to the exact `pathname` (page.route) until release() is called.
 * Returns {release(), held: Promise resolving when the first matching request is held}.
 * Used to order a late Add answer and a lookup (review-round-1.md F3, F4).
 */
export async function holdRequests(page, method, pathname) {
  let release;
  const gate = new Promise((r) => { release = r; });
  let heldResolve;
  const held = new Promise((r) => { heldResolve = r; });
  const pending = []; // one 'done' promise per held request, settled after its route.continue()
  const matcher = (url) => new URL(url).pathname === pathname;
  await page.route(matcher, (route) => {
    if (route.request().method() !== method) return route.fallback();
    const done = (async () => {
      heldResolve();
      await gate;
      try { await route.continue(); } catch { /* the page or context closed first */ }
    })();
    pending.push(done);
    return done;
  });
  // Open the gate, wait until every held request has been continued, and only then remove the route, so no other
  // handler can take a held request first ("Route is already handled").
  return { held, release: async () => { release(); await Promise.all(pending); await page.unroute(matcher); } };
}

/** change-1 ux.md Shared states "Server down / offline" banner text (reused unchanged, ux.md state "Our server down"). */
export const OFFLINE_BANNER = "Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying.";
/** change-1 ux.md Shared states / ux.md state "Our server down". */
export const ADDING_PAUSED = 'Adding is paused until the server is back.';
