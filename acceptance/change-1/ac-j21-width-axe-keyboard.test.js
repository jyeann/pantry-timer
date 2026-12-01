// ux.md AC-J21 Phone width and keyboard, all pages (SC21); ux.md "Accessibility and responsive rules".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import {
  startApp, newPage, expect, TEST_OPTS, plusDays, add, nameField, dateField, addButton, statusRegion,
  apiSignup, twoMemberHousehold, useSession,
} from './helpers.js';

const PHONE = { width: 375, height: 812 }; // ux.md AC-J21.1
const SMALL = { width: 320, height: 640 }; // ux.md AC-J21.1
const DESKTOP = { width: 1280, height: 800 }; // design.md Rule 99 default; ux.md "Reflow from 320 px"
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag22aa']; // ux.md AC-J21.2
const LONG_NAME = 'Supercalifragilistic'.repeat(5); // a 100-character name, no spaces (ux.md AC-J21.1)

let app;
const users = {}; // name -> signed-in API client
let checkoutPath;

before(async () => {
  app = await startApp();
  const { ana, sam } = await twoMemberHousehold(app); // Ana: Household owner with Sam (AC-J11 setup)
  users.ana = ana;
  users.sam = sam;
  assert.equal((await ana.post('/api/items', { name: LONG_NAME, expiry: plusDays(2) })).status, 201);
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(3) })).status, 201);
  // Cy (Free) opens a test checkout so /checkout has a session to show (design.md API Billing).
  users.cy = await apiSignup(app, { email: 'cy@test.local', displayName: 'Cy' });
  const co = await users.cy.post('/api/billing/checkout', { plan: 'household' }, { 'Idempotency-Key': `k-${randomUUID()}` });
  assert.equal(co.status, 201);
  checkoutPath = co.body.url;
});
after(() => app?.close());

/** ux.md AC-J21.1 routes, with the account each one is opened as (null = signed out). */
function routes() {
  return [
    { path: '/', as: null },
    { path: '/signup', as: null },
    { path: '/signin', as: null },
    { path: '/forgot', as: null },
    { path: '/reset', as: null },
    { path: '/app', as: 'ana' },
    { path: '/settings/account', as: 'ana' },
    { path: '/settings/household', as: 'ana' },
    { path: '/settings/plan', as: 'ana' },
    { path: '/settings/reminders', as: 'ana' },
    { path: checkoutPath, as: 'cy' },
    { path: '/dev/outbox', as: null },
    { path: '/terms', as: null },
    { path: '/privacy', as: null },
  ];
}

async function openRoute(route, opts = {}) {
  const t = await newPage(app, opts);
  if (route.as) await useSession(t, users[route.as]);
  await t.page.goto(route.path);
  await expect(t.page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  if (route.path === '/app') await expect(t.page.getByText(LONG_NAME)).toBeVisible();
  return t;
}

async function signedInApp(client, opts = {}) {
  const t = await newPage(app, opts);
  await useSession(t, client);
  await t.page.goto('/app');
  await expect(t.page.getByRole('heading', { level: 1 })).toBeVisible();
  return t;
}

const row = (page, name) => page.getByRole('main').getByRole('listitem').filter({ hasText: name });
const overflow = (page) => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));

async function expectNoAxeViolations(page, label) {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const result = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    const summary = result.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target}`);
    assert.deepEqual(summary, [], `axe violations, ${label}, ${colorScheme}`);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('every route fits at 375, 320 and 1280 px without horizontal scrolling', TEST_OPTS, async () => {
  const problems = [];
  for (const viewport of [PHONE, SMALL, DESKTOP]) {
    for (const route of routes()) {
      const t = await openRoute(route, { viewport });
      const { scrollWidth, innerWidth } = await overflow(t.page);
      if (scrollWidth > innerWidth) problems.push(`${route.path} at ${viewport.width}: scrollWidth ${scrollWidth} > ${innerWidth}`);
      await t.close();
    }
  }
  assert.deepEqual(problems, []);
});

test('with WCAG text spacing applied at 320 px no route scrolls sideways or clips text', TEST_OPTS, async () => {
  const problems = [];
  for (const route of routes()) {
    const t = await openRoute(route, { viewport: SMALL });
    // Injected through the CSS object model, because the CSP blocks inline style (design.md Rule 93).
    const sheets = await t.page.evaluate(() => document.styleSheets.length);
    if (sheets === 0) { problems.push(`${route.path}: no stylesheet`); await t.close(); continue; }
    await t.page.evaluate(() => {
      const sheet = document.styleSheets[0];
      sheet.insertRule('* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }', sheet.cssRules.length);
      sheet.insertRule('p { margin-bottom: 2em !important; }', sheet.cssRules.length);
    });
    const { scrollWidth, innerWidth } = await overflow(t.page);
    if (scrollWidth > innerWidth) problems.push(`${route.path}: scrollWidth ${scrollWidth} > ${innerWidth}`);
    const clipped = await t.page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (![cs.overflow, cs.overflowX, cs.overflowY].some((v) => v === 'hidden' || v === 'clip')) continue;
        if (el.clientWidth <= 1 || el.clientHeight <= 1) continue; // visually hidden helpers
        if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) out.push(el.outerHTML.slice(0, 100));
      }
      return out;
    });
    for (const c of clipped) problems.push(`${route.path}: clipped ${c}`);
    await t.close();
  }
  assert.deepEqual(problems, []);
});

test('axe finds no wcag2a, wcag2aa or wcag22aa violations on any route in light and dark', TEST_OPTS, async () => {
  for (const route of routes()) {
    const t = await openRoute(route);
    await expectNoAxeViolations(t.page, route.path);
    await t.close();
  }
});

test('axe finds no violations with the error summary, field errors, an Expired badge, the Undo toast, an open dialog and server down', TEST_OPTS, async () => {
  // Error summary: /signup with 3 errors (ux.md AC-J3.4).
  const s = await newPage(app, { goto: '/signup' });
  await s.page.getByLabel('Email', { exact: true }).fill('x');
  await s.page.getByLabel('Password', { exact: true }).fill('short');
  await s.page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(s.page.getByRole('alert').getByRole('heading', { name: 'There are 3 problems' })).toBeVisible();
  await expectNoAxeViolations(s.page, 'error summary');
  await s.close();

  // Field error, Expired badge and Undo toast on /app (own user so Ana's list is untouched).
  const st = await apiSignup(app, { email: 'states@test.local', displayName: 'Stella' });
  const a = await signedInApp(st);
  await addButton(a.page).click();
  await expect(a.page.getByText('Enter a name for the item.', { exact: true })).toBeVisible();
  await expectNoAxeViolations(a.page, 'field errors');
  await add(a.page, 'Ham', -2);
  await expect(row(a.page, 'Ham').getByText('Expired', { exact: true })).toBeVisible();
  await expectNoAxeViolations(a.page, 'Expired badge');
  await add(a.page, 'Milk', 3);
  await a.page.getByRole('button', { name: 'Remove Milk', exact: true }).click();
  await expect(a.page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible();
  await expectNoAxeViolations(a.page, 'Undo toast');
  await a.page.getByRole('button', { name: 'Undo', exact: true }).click();

  // Server down.
  await a.page.route('/api/**', (r) => r.abort());
  await add(a.page, 'X', 1);
  await expect(a.page.getByRole('alert').filter({ hasText: "Can't reach the Pantry Timer server." })).toBeVisible();
  await expectNoAxeViolations(a.page, 'server down');
  await a.close();

  // Open dialog: "Remove Sam" on /settings/household (ux.md AC-J11.2), closed with Escape, nothing removed.
  const h = await newPage(app);
  await useSession(h, users.ana);
  await h.page.goto('/settings/household');
  await h.page.getByRole('button', { name: 'Remove Sam', exact: true }).click();
  await expect(h.page.getByRole('alertdialog')).toBeVisible();
  await expectNoAxeViolations(h.page, 'open dialog');
  await h.page.keyboard.press('Escape');
  await expect(h.page.getByRole('alertdialog')).toHaveCount(0);
  await h.close();
});

/** Tab through every control from the top; returns problems for outline, coverage and 44x44 (ux.md AC-J21.3). */
async function tabThrough(page) {
  await page.evaluate(() => { window.__a3seen = new WeakSet(); window.__a3first = undefined; window.scrollTo(0, 0); });
  const problems = [];
  let count = 0;
  for (let i = 0; i < 150; i += 1) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return { done: true };
      if (window.__a3seen.has(el)) return { repeat: true, wrapped: el === window.__a3first };
      window.__a3seen.add(el);
      window.__a3first ??= el;
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const cs = getComputedStyle(el);
      const tag = el.tagName.toLowerCase();
      const parentText = el.parentElement ? el.parentElement.textContent.trim() : '';
      // Inline links inside text are exempt from the size rule (ux.md AC-J21.3).
      const inlineLink = tag === 'a' && cs.display === 'inline' && parentText.length > el.textContent.trim().length;
      const sized = ['button', 'input', 'select', 'textarea'].includes(tag) || el.getAttribute('role') === 'button'
        || el.getAttribute('role') === 'switch' || (tag === 'a' && !inlineLink);
      return {
        key: `${tag} "${(el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || '').trim().slice(0, 40)}"`,
        uncovered: top === el || el.contains(top),
        outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
        small: sized && (box.width < 44 || box.height < 44) ? `${Math.round(box.width)}x${Math.round(box.height)}` : null,
      };
    });
    if (r.done) break;
    if (r.repeat) { if (r.wrapped) break; continue; } // date-field segments, or focus wrapped to the top
    count += 1;
    if (!r.outline) problems.push(`${r.key}: no visible outline`);
    if (!r.uncovered) problems.push(`${r.key}: covered at its centre`);
    if (r.small) problems.push(`${r.key}: ${r.small}, below 44x44`);
  }
  return { count, problems };
}

test('on every route each control reached by Tab has a visible outline, is not covered and is at least 44x44', TEST_OPTS, async () => {
  const problems = [];
  for (const route of routes()) {
    const t = await openRoute(route);
    const { count, problems: p } = await tabThrough(t.page);
    if (count === 0) problems.push(`${route.path}: Tab reached no control`);
    for (const x of p) problems.push(`${route.path}: ${x}`);
    // The skip link is the first focusable element on every page (ux.md Screens "same frame").
    await t.page.reload();
    await t.page.keyboard.press('Tab');
    const first = await t.page.evaluate(() => document.activeElement?.textContent.trim());
    if (first !== 'Skip to main content') problems.push(`${route.path}: first Tab stop is "${first}"`);
    await t.close();
  }
  assert.deepEqual(problems, []);
});

test('on /app a keyboard-only person can add, edit and cancel, remove and undo', TEST_OPTS, async () => {
  // ux.md AC-J21.4 (keyboard only). Own user so other checks keep their data.
  const kb = await apiSignup(app, { email: 'kb@test.local', displayName: 'Kim' });
  const t = await signedInApp(kb);
  const { page } = t;
  const typed = (n) => { const [yy, mm, dd] = plusDays(n).split('-'); return `${mm}${dd}${yy}`; }; // en-US segment order

  // Add Milk +3 and Bread +5 with the keyboard only.
  for (const [name, n] of [['Milk', 3], ['Bread', 5]]) {
    await nameField(page).focus();
    await page.keyboard.type(name);
    await page.keyboard.press('Tab');
    await page.keyboard.type(typed(n));
    await page.keyboard.press('Enter');
    await expect(row(page, name)).toHaveCount(1);
    await expect(nameField(page)).toBeFocused(); // ux.md "Focus after add: Name"
  }

  // Edit: Enter on "Edit Milk", then Esc.
  await tabTo(page, 'Edit Milk');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Milk').getByRole('textbox', { name: 'Name', exact: true })).toBeFocused(); // ux.md J7.1
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Edit Milk', exact: true })).toBeFocused(); // ux.md J7.3

  // Remove with Enter; Undo by Tab to it and Enter.
  await tabTo(page, 'Remove Milk');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Milk')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove Bread', exact: true })).toBeFocused(); // ux.md J6b.2 next row
  await tabTo(page, 'Undo');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Milk')).toHaveCount(1);
  await expect(statusRegion(page)).toHaveText('Restored Milk.'); // ux.md J6b.4
  await expect(page.getByRole('button', { name: 'Remove Milk', exact: true })).toBeFocused();

  // Remove again; Ctrl+Z with focus on a button undoes it.
  await page.keyboard.press('Enter');
  await expect(row(page, 'Milk')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove Bread', exact: true })).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(row(page, 'Milk')).toHaveCount(1);
  await expect(statusRegion(page)).toHaveText('Restored Milk.');
  await t.close();
});

/** Press Tab until the focused element has the given accessible name (button text or aria-label). */
async function tabTo(page, name, max = 60) {
  for (let i = 0; i < max; i += 1) {
    const here = await page.evaluate(() => {
      const el = document.activeElement;
      return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : '';
    });
    if (here === name) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached "${name}"`);
}

test('the Remove Sam dialog keeps Tab inside, Escape keeps Sam, and confirming moves focus to the Members heading', TEST_OPTS, async () => {
  const own = await startApp(); // own server: this check removes Sam
  try {
    const { ana } = await twoMemberHousehold(own);
    const t = await newPage(own);
    await useSession(t, ana);
    const { page } = t;
    await page.goto('/settings/household');
    const opener = page.getByRole('main').getByRole('button', { name: 'Remove Sam', exact: true });
    await opener.click();
    const dialog = page.getByRole('alertdialog', { name: "Remove Sam from Ana's household?" }); // ux.md AC-J11.2
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Keep', exact: true })).toBeFocused(); // ux.md AC-J21.5
    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]'));
      assert.ok(inside, `focus left the dialog after Tab ${i + 1}`);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(opener).toBeFocused();
    const still = await ana.get('/api/household');
    assert.equal(still.body.members.length, 2, 'Sam still a member');

    // Repeat with the remove confirmed: focus goes to the Members heading.
    await opener.click();
    await expect(dialog.getByRole('button', { name: 'Keep', exact: true })).toBeFocused();
    await dialog.getByRole('button', { name: 'Remove Sam', exact: true }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /^Members/ })).toBeFocused();
    const gone = await ana.get('/api/household');
    assert.equal(gone.body.members.length, 1, 'Sam removed');
    await t.close();
  } finally {
    await own.close();
  }
});

test('with the API unreachable an add shows the alert banner, keeps the typed name and gives up after 5 retries', TEST_OPTS, async () => {
  const down = await apiSignup(app, { email: 'down@test.local', displayName: 'Dee' });
  const t = await signedInApp(down);
  const { page } = t;
  // 6. Server down (ux.md AC-J21.6). Aborts by this route are not counted by the AC-J23 guard (test-notes.md).
  await page.route('/api/**', (r) => r.abort());
  await nameField(page).fill('X');
  await dateField(page).fill(plusDays(1));
  await addButton(page).click();
  const alert = page.getByRole('alert').filter({ hasText: "Can't reach the Pantry Timer server." });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying."); // ux.md Shared states
  await expect(alert.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  await expect(statusRegion(page)).not.toContainText("Can't reach the Pantry Timer server.");
  await expect(page.getByText('Adding is paused until the server is back.', { exact: true })).toBeVisible();
  await expect(nameField(page)).toHaveValue('X');
  await page.clock.runFor(50000); // 5 retries, 10 s apart
  await expect(page.getByText("Still can't reach the server. Press Try again.", { exact: true })).toBeVisible();
  await expect(nameField(page)).toHaveValue('X');
  await t.close();
});

test('the sign-up page error summary links move focus to their fields', TEST_OPTS, async () => {
  // Keyboard check of the error-summary state used by the axe check above (ux.md J3.5, Accessibility "Error summary").
  const t = await newPage(app, { goto: '/signup' });
  await t.page.getByLabel('Email', { exact: true }).fill('x');
  await t.page.getByLabel('Password', { exact: true }).fill('short');
  await t.page.getByRole('button', { name: 'Create account', exact: true }).click();
  const summary = t.page.getByRole('alert').filter({ has: t.page.getByRole('heading', { name: 'There are 3 problems' }) });
  await expect(summary.getByRole('link')).toHaveCount(3);
  await summary.getByRole('link').nth(1).focus();
  await t.page.keyboard.press('Enter');
  await expect(t.page.getByLabel('Password', { exact: true })).toBeFocused();
  await t.close();
});
