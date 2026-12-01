// Shared setup for the ux.md AC-J1..AC-J11 browser checks (design.md Rule 29).
// Human-owned: read-only during a harness run.
import { start } from '../../scripts/serve.js';

// Chromium is preinstalled; never run `playwright install` (design.md Open question 1).
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/opt/pw-browsers';
const { chromium } = await import('playwright');
const { expect: baseExpect } = await import('playwright/test');

/** Short waits keep a missing feature from hanging the run. */
export const TIMEOUT = 3000;
export const expect = baseExpect.configure({ timeout: TIMEOUT });
/** node:test per-test timeout for browser tests. */
export const TEST_OPTS = { timeout: 30000 };

/** ux.md "UI acceptance checks": the clock is fixed to 2026-06-15 12:00 local (Europe/London, BST = +01:00). */
export const FIXED_TIME = '2026-06-15T12:00:00+01:00';
export const TODAY = '2026-06-15';

// ux.md Copy table.
export const COPY = {
  title: 'Pantry Timer',
  formHeading: 'Add an item',
  listHeading: 'What to eat first',
  empty: 'Nothing here yet. Add an item above with its expiry date to see what to eat first.',
  storageNote: 'Your list is saved only in this browser on this device. Clearing your browser data deletes it.',
  storageBlocked: 'This browser is not letting the page save. Your list will be lost when you close this tab.',
  unreadable: 'Your saved list could not be read, so it starts empty.',
  nameError: 'Enter a name for the item.',
  dateError: 'Choose an expiry date.',
};

/** "+N" from ux.md: the fixed date plus N calendar days, as YYYY-MM-DD. */
export function plus(n) {
  const [y, m, d] = TODAY.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** The same date as en-US keyboard input for a date field: MMDDYYYY. */
export function typedDate(n) {
  const [y, m, d] = plus(n).split('-');
  return `${m}${d}${y}`;
}

/**
 * Start the static server on a free port and one Chromium for a test file.
 * Call from `before`; pass the result to `teardown` in `after`.
 */
export async function setup() {
  const server = await start(0);
  const { port } = server.address();
  const browser = await chromium.launch();
  return { server, browser, baseURL: `http://127.0.0.1:${port}/` };
}

export async function teardown(env) {
  if (!env) return;
  await env.browser?.close();
  await new Promise((resolve) => (env.server ? env.server.close(() => resolve()) : resolve()));
}

/**
 * Fresh context (empty storage), locale en-US, Europe/London, clock fixed BEFORE goto.
 * Never clock.install: Rule 21 needs real timers (design.md Rule 29).
 * options: viewport, colorScheme, initScript (fn or {fn,arg}), goto (default true), bypassCSP.
 */
export async function openPage(env, options = {}) {
  const context = await env.browser.newContext({
    locale: 'en-US',
    timezoneId: 'Europe/London',
    viewport: options.viewport ?? { width: 1280, height: 800 },
    colorScheme: options.colorScheme ?? 'light',
    bypassCSP: options.bypassCSP ?? false,
  });
  context.setDefaultTimeout(TIMEOUT);
  context.setDefaultNavigationTimeout(TIMEOUT);
  const page = await context.newPage();
  await page.clock.setFixedTime(FIXED_TIME);
  if (options.initScript) {
    const s = options.initScript;
    if (typeof s === 'function') await page.addInitScript(s);
    else await page.addInitScript(s.fn, s.arg);
  }
  if (options.goto !== false) await page.goto(env.baseURL);
  return { context, page };
}

/** A second page in the same context, clock fixed before goto. */
export async function openAnotherPage(env, context) {
  const page = await context.newPage();
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto(env.baseURL);
  return page;
}

// Selectors: roles and visible text (ux.md "UI acceptance checks").
export const nameField = (page) => page.getByRole('textbox', { name: 'Name', exact: true });
export const dateField = (page) => page.getByLabel('Expiry date', { exact: true });
export const addButton = (page) => page.getByRole('button', { name: 'Add item', exact: true });
export const removeButton = (page, name) => page.getByRole('button', { name: `Remove ${name}`, exact: true });
export const statusRegion = (page) => page.getByRole('status');

/** The `ul` under heading "What to eat first". */
export const list = (page) =>
  page.locator(`xpath=//h2[normalize-space(.)="${COPY.listHeading}"]/following::ul[1]`);

/** listitems scoped to that list (hidden ones are excluded by getByRole). */
export const items = (page) => list(page).getByRole('listitem');

/** The listitem whose name element has exactly this text. */
export const row = (page, name) => items(page).filter({ has: page.getByText(name, { exact: true }) });

/** Badge check: an element inside the row with exact, case-sensitive text (ux.md). */
export const badge = (rowLocator, text) => rowLocator.getByText(text, { exact: true });

/** Helper "add(name, +N)" from ux.md. */
export async function add(page, name, n) {
  await nameField(page).fill(name);
  await dateField(page).fill(plus(n));
  await addButton(page).click();
}

/** Expect listitems to show exactly these names in this order. */
export async function expectNames(page, names) {
  await expect(items(page)).toHaveCount(names.length);
  for (let i = 0; i < names.length; i += 1) {
    await expect(items(page).nth(i).getByText(names[i], { exact: true })).toHaveCount(1);
  }
}

/** Accessible name-ish label of the focused element, for keyboard walks. */
export async function focusedInfo(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body || el === document.documentElement) return null;
    const label = el.labels && el.labels[0] ? el.labels[0].textContent.trim() : '';
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id,
      name: el.getAttribute('aria-label') || label || el.textContent.trim(),
    };
  });
}

/** Press Tab until the predicate holds for the focused element (bounded). */
export async function tabUntil(page, predicate, max = 40) {
  for (let i = 0; i <= max; i += 1) {
    const info = await focusedInfo(page);
    if (info && predicate(info)) return info;
    await page.keyboard.press('Tab');
  }
  throw new Error('focus never reached the expected control by Tab');
}
