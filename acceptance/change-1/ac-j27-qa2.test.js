// Round 3 QA findings (LEAD): F1 settings column alignment, F3 members cells on one line with real-world data,
// F5 brand link target. Journeys start at /app (entry page of a signed-in person) and click through the account menu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, apiSignup, upgrade, useSession, outboxLink, request,
} from './helpers.js';

let app;
let ana;
before(async () => {
  app = await startApp();
  // Real-world household: owner without a display name (label = email, people.js memberLabel), two named members and one
  // member with a long (28 character) address. Household plan allows the members (ux.md J10, J13).
  ana = await apiSignup(app, { email: 'ana@example.com' });
  await upgrade(ana);
  for (const [email, displayName] of [['bob@example.com', 'Bob'], ['carol@example.com', 'Carol'], ['maria.fitzgerald@example.com', 'Maria']]) {
    const inv = await ana.post('/api/household/invites', { email });
    assert.equal(inv.status, 201);
    const href = await outboxLink(app, null, undefined, { kind: 'invite', to: email });
    const code = decodeURIComponent(new URL(href, app.origin).pathname.split('/').pop());
    await apiSignup(app, { email, displayName, invite: code });
  }
});
after(async () => { await app?.close(); });

const accountButton = (page) => page.getByRole('button', { name: /^Account: /, exact: false }); // ux.md J4.1
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })
  .or(page.getByRole('link', { name, exact: true }))
  .or(page.getByRole('button', { name, exact: true }))
  .filter({ visible: true })
  .first();

async function openFromMenu(t, entry) {
  await t.page.goto('/app'); // entry page, already signed in through the cookie
  await expect(t.page.getByRole('heading', { level: 1 })).toBeVisible();
  await accountButton(t.page).click();
  await menuItem(t.page, entry).click();
}
async function newSignedIn(viewport) {
  const t = await newPage(app, { viewport });
  await useSession(t, ana);
  return t;
}
const h1Left = async (page) => (await page.getByRole('heading', { level: 1 }).boundingBox()).x;

// ---------------------------------------------------------------------------------------------------------------
// F1: same left edge of the h1 on the household page and on the other settings pages.

for (const width of [1280, 1440]) {
  test(`at ${width} wide the h1 of Household has the same left edge as the h1 of Reminders (aligned with the header column)`, TEST_OPTS, async () => {
    const t = await newSignedIn({ width, height: 800 });
    const { page } = t;
    await openFromMenu(t, 'Household');
    await expect(page.getByRole('table')).toBeVisible();
    const household = await h1Left(page);
    await page.getByRole('link', { name: 'Back to the list', exact: true }).click();
    await accountButton(page).click();
    await menuItem(page, 'Reminders').click();
    await expect(page.getByRole('switch')).toBeVisible();
    const reminders = await h1Left(page);
    assert.ok(Math.abs(household - reminders) <= 2, `QA F1: Household h1 left ${household}px vs Reminders h1 left ${reminders}px at ${width}px`);
    await t.close();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// F3: emails and dates each on one line; everything inside the viewport; no scrolling container.

/** Measurements inside the page: lines per text node, tokens broken, elements outside the viewport or in a sideways scroller. */
function measure(vw) {
  const EMAIL = /\S+@\S+\.\S+/;
  const DATE = /\d{1,2}\/\d{1,2}\/\d{4}/;
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
  const lines = (range) => new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top / 4))).size;
  const out = { wrappedCells: [], brokenTokens: [], outside: [], scrollers: [] };
  const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !el.closest('table, ul') || !shown(el)) continue;
    const text = node.data.trim();
    if (!text) continue;
    const whole = document.createRange();
    whole.selectNodeContents(node);
    if ((EMAIL.test(text) || DATE.test(text)) && lines(whole) > 1) out.wrappedCells.push(text);
    for (const m of node.data.matchAll(/\S+/g)) {
      const r = document.createRange();
      r.setStart(node, m.index);
      r.setEnd(node, m.index + m[0].length);
      if (lines(r) > 1) out.brokenTokens.push(m[0]);
    }
    const box = el.getBoundingClientRect();
    if (box.left < -0.5 || box.right > vw + 0.5) out.outside.push(text);
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      if (getComputedStyle(a).overflowX !== 'visible' && a.scrollWidth > a.clientWidth + 1) { out.scrollers.push(`${text} in ${a.tagName.toLowerCase()}.${a.className}`); break; }
    }
  }
  out.pageOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  return out;
}

for (const width of [1280, 800, 600, 375]) {
  test(`members at ${width} wide with real-world data: no email, date or word wraps, all inside the viewport, no scrolling container`, TEST_OPTS, async () => {
    const t = await newSignedIn({ width, height: 800 });
    const { page } = t;
    await openFromMenu(t, 'Household');
    await expect(page.getByText('maria.fitzgerald@example.com').filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Make Bob owner', exact: true })).toBeVisible();
    const r = await page.evaluate(measure, width);
    // QA F3: at 1280 and 800 the table is shown, so a whole email cell and a whole "Joined <date>" cell must stay on one line
    // (emails up to 30 characters cannot break at word boundaries). 600 and 375 may use cards; they are held to the rest.
    if (width >= 800) assert.deepEqual(r.wrappedCells, [], `QA F3: cells that wrap onto a second line at ${width}px`);
    assert.deepEqual(r.brokenTokens, [], 'words broken across lines');
    assert.deepEqual(r.outside, [], `outside the ${width}px viewport`);
    assert.deepEqual(r.scrollers, [], 'inside a container that scrolls sideways');
    assert.ok(r.pageOverflow <= 0, `page overflow ${r.pageOverflow}px`);
    await t.close();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// F5: brand link target.

test('signed in, the "Pantry Timer" brand link on /app and on settings pages leads to the list /app', TEST_OPTS, async () => {
  const t = await newSignedIn({ width: 1280, height: 800 });
  const { page } = t;
  const brand = () => page.getByRole('banner').getByRole('link', { name: 'Pantry Timer', exact: true });
  await page.goto('/app');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(brand(), 'QA F5: brand link on /app points at the list').toHaveAttribute('href', '/app');
  await accountButton(page).click();
  await menuItem(page, 'Account settings').click();
  await expect(page).toHaveURL(/\/settings\/account/);
  await expect(brand(), 'QA F5: brand link on a settings page').toHaveAttribute('href', '/app');
  await brand().click();
  await expect(page).toHaveURL(new RegExp(`^${app.origin.replace(/[.]/g, '\\.')}/app(\\?.*)?$`));
  await t.close();
});

test('signed out, the brand link still goes to the landing page', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await page.goto('/'); // entry page
  await page.getByRole('link', { name: 'Sign in', exact: true }).first().click();
  await expect(page).toHaveURL(/\/signin/);
  const brand = page.getByRole('banner').getByRole('link', { name: 'Pantry Timer', exact: true });
  await expect(brand).toHaveAttribute('href', '/');
  await brand.click();
  await expect(page).toHaveURL(`${app.origin}/`);
  await t.close();
});
