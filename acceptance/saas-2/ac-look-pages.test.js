// Look A on the real pages (spec #1; design-approved-page.md; design.md Testability; ADR 0002 and 0003).
// Computed styles only, so the builder is free in class names and markup.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startApp, newPage, expect, TEST_OPTS, plusDays, apiSignup, twoMemberHousehold, useSession, assertOwnOrigin } from '../change-1/helpers.js';

let app;
const users = {};
let checkoutPath;
before(async () => {
  app = await startApp();
  const { ana } = await twoMemberHousehold(app);
  users.ana = ana;
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(3) })).status, 201);
  users.cy = await apiSignup(app, { email: 'cy@test.local', displayName: 'Cy' });
  const co = await users.cy.post('/api/billing/checkout', { plan: 'household' }, { 'Idempotency-Key': `k-${randomUUID()}` });
  assert.equal(co.status, 201);
  checkoutPath = co.body.url;
});
after(() => app?.close());

const routes = () => [
  { path: '/', as: null }, { path: '/signup', as: null }, { path: '/signin', as: null }, { path: '/forgot', as: null }, { path: '/reset', as: null },
  { path: '/app', as: 'ana' }, { path: '/settings/account', as: 'ana' }, { path: '/settings/household', as: 'ana' }, { path: '/settings/plan', as: 'ana' },
  { path: '/settings/reminders', as: 'ana' }, { path: checkoutPath, as: 'cy' }, { path: '/dev/outbox', as: null }, { path: '/terms', as: null }, { path: '/privacy', as: null },
];
async function open(route, viewport, colorScheme = 'light') {
  const t = await newPage(app, { viewport });
  await t.page.emulateMedia({ colorScheme });
  if (route.as) await useSession(t, users[route.as]);
  const resp = await t.page.goto(route.path);
  await expect(t.page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  return { t, resp };
}

test('every page has the Look A page, heading and font at 600 and 768 px, without sideways scroll (approved pages)', TEST_OPTS, async () => {
  const problems = [];
  for (const viewport of [{ width: 600, height: 900 }, { width: 768, height: 900 }]) {
    for (const route of routes()) {
      const { t } = await open(route, viewport);
      const s = await t.page.evaluate(() => {
        const h1 = document.querySelector('h1');
        return { bg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(h1).color, align: getComputedStyle(h1).textAlign, fam: getComputedStyle(h1).fontFamily, sw: document.documentElement.scrollWidth, iw: innerWidth };
      });
      if (s.bg !== 'rgb(251, 250, 248)') problems.push(`${route.path}@${viewport.width} background ${s.bg}`);
      if (s.color !== 'rgb(3, 3, 3)') problems.push(`${route.path}@${viewport.width} heading colour ${s.color}`);
      if (s.align !== 'center') problems.push(`${route.path}@${viewport.width} heading align ${s.align}`);
      if (!/Inter/.test(s.fam)) problems.push(`${route.path}@${viewport.width} font ${s.fam}`);
      if (s.sw > s.iw) problems.push(`${route.path}@${viewport.width} scrolls sideways ${s.sw}>${s.iw}`);
      await t.close?.();
    }
  }
  assert.deepEqual(problems, []);
});

test('light only: a device in dark mode still gets the light page (ADR 0003)', TEST_OPTS, async () => {
  const { t } = await open({ path: '/signin', as: null }, { width: 768, height: 900 }, 'dark');
  assert.equal(await t.page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(251, 250, 248)');
});

test('sign-in: the form is the big card, the main action a black pill, the focus ring accent (approved sign-in page)', TEST_OPTS, async () => {
  const { t } = await open({ path: '/signin', as: null }, { width: 768, height: 900 });
  const card = await t.page.evaluate(() => { const f = document.querySelector('main form'); const s = getComputedStyle(f); return { bg: s.backgroundColor, r: s.borderTopLeftRadius, sh: s.boxShadow }; });
  assert.equal(card.bg, 'rgb(255, 255, 255)');
  assert.equal(card.r, '28px');
  assert.notEqual(card.sh, 'none');
  assert.match(card.sh, /48px/);
  const btn = t.page.getByRole('button', { name: 'Sign in', exact: true });
  const b = await btn.evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, fg: s.color, r: parseFloat(s.borderTopLeftRadius), h: e.getBoundingClientRect().height }; });
  assert.equal(b.bg, 'rgb(3, 3, 3)');
  assert.equal(b.fg, 'rgb(255, 255, 255)');
  assert.ok(b.r >= 1000, 'pill');
  assert.ok(b.h >= 44, 'target size');
  await t.page.getByLabel('Email', { exact: true }).focus();
  await t.page.keyboard.press('Tab');
  const ring = await t.page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { w: parseFloat(s.outlineWidth), c: s.outlineColor, st: s.outlineStyle }; });
  assert.ok(ring.w >= 3 && ring.st === 'solid' && ring.c === 'rgb(75, 115, 255)', JSON.stringify(ring));
});

test('Inter is self-hosted: the policy allows own-origin fonts, the file loads, nothing leaves the own origin (ADR 0002, SC23)', TEST_OPTS, async () => {
  const t = await newPage(app, { viewport: { width: 768, height: 900 } });
  const fonts = [];
  t.page.on('response', (r) => { if (/\/fonts\//.test(new URL(r.url()).pathname)) fonts.push({ url: r.url(), status: r.status(), type: r.headers()['content-type'] }); });
  const resp = await t.page.goto('/signin');
  assert.match(resp.headers()['content-security-policy'], /font-src 'self'/);
  await t.page.evaluate(() => document.fonts.ready);
  assert.ok(fonts.length >= 1, 'a font file was requested');
  for (const f of fonts) { assert.equal(f.status, 200); assert.match(f.type, /^font\/woff2/); }
  const loaded = await t.page.evaluate(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Inter' && f.status === 'loaded'));
  assert.ok(loaded, 'Inter face loaded');
  assertOwnOrigin(t);
});

test('household settings: members table from 600 px, card list below (approved settings page, ux.md J11)', TEST_OPTS, async () => {
  const wide = await open({ path: '/settings/household', as: 'ana' }, { width: 768, height: 900 });
  await expect(wide.t.page.locator('table').first()).toBeVisible();
  const narrow = await open({ path: '/settings/household', as: 'ana' }, { width: 375, height: 800 });
  assert.equal(await narrow.t.page.locator('table').first().isVisible(), false);
  await expect(narrow.t.page.getByRole('button', { name: /^Remove / }).first()).toBeVisible();
});
