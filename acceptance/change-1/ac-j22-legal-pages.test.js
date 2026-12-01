// ux.md AC-J22 Draft legal pages (SC22).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  startApp, newPage, expect, TEST_OPTS, apiSignup, upgrade, useSession,
} from './helpers.js';

const BANNER = 'Draft, not approved. This text is a placeholder and is not a legal agreement.'; // ux.md J22
const LINKS = ['Terms (draft)', 'Privacy (draft)']; // ux.md J22
const TARGET = { 'Terms (draft)': '/terms', 'Privacy (draft)': '/privacy' }; // ux.md J22

let app;
const users = {};
let checkoutPath;

before(async () => {
  app = await startApp();
  users.ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await upgrade(users.ana);
  users.cy = await apiSignup(app, { email: 'cy@test.local', displayName: 'Cy' });
  const co = await users.cy.post('/api/billing/checkout', { plan: 'household' }, { 'Idempotency-Key': `k-${randomUUID()}` });
  assert.equal(co.status, 201);
  checkoutPath = co.body.url;
});
after(() => app?.close());

/** The AC-J21.1 route list (ux.md), with the account each one is opened as. */
function routes() {
  return [
    { path: '/', as: null }, { path: '/signup', as: null }, { path: '/signin', as: null },
    { path: '/forgot', as: null }, { path: '/reset', as: null }, { path: '/app', as: 'ana' },
    { path: '/settings/account', as: 'ana' }, { path: '/settings/household', as: 'ana' },
    { path: '/settings/plan', as: 'ana' }, { path: '/settings/reminders', as: 'ana' },
    { path: checkoutPath, as: 'cy' }, { path: '/dev/outbox', as: null },
    { path: '/terms', as: null }, { path: '/privacy', as: null },
  ];
}

async function open(route) {
  const t = await newPage(app);
  if (route.as) await useSession(t, users[route.as]);
  await t.page.goto(route.path);
  await expect(t.page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  return t;
}

test('/signup links to both draft legal pages', TEST_OPTS, async () => {
  const t = await open({ path: '/signup', as: null });
  for (const name of LINKS) {
    await expect(t.page.getByRole('link', { name, exact: true }).first()).toBeVisible();
  }
  // The terms checkbox label holds links to both pages (ux.md J2.1 "both are links").
  const label = t.page.getByText('I agree to the draft Terms and Privacy notice');
  await expect(label.getByRole('link')).toHaveCount(2);
  await t.close();
});

test('the footer of every AC-J21 route has "Terms (draft)" and "Privacy (draft)" pointing at the draft pages', TEST_OPTS, async () => {
  const problems = [];
  for (const route of routes()) {
    const t = await open(route);
    const footer = t.page.getByRole('contentinfo');
    for (const name of LINKS) {
      const link = footer.getByRole('link', { name, exact: true });
      if (await link.count() !== 1) { problems.push(`${route.path}: footer has ${await link.count()} "${name}" links`); continue; }
      const href = await link.getAttribute('href');
      if (new URL(href, app.origin).pathname !== TARGET[name]) problems.push(`${route.path}: "${name}" points at ${href}`);
    }
    await t.close();
  }
  assert.deepEqual(problems, []);
});

test('each draft link opens a page that starts with the "Draft, not approved" banner', TEST_OPTS, async () => {
  for (const name of LINKS) {
    const t = await open({ path: '/signup', as: null });
    await t.page.getByRole('contentinfo').getByRole('link', { name, exact: true }).click();
    await t.page.waitForURL((u) => u.pathname === TARGET[name]);
    await expect(t.page.getByText(BANNER, { exact: true })).toBeVisible();
    // "start with the banner": apart from the page h1, no text in main comes before it.
    const startsWithBanner = await t.page.evaluate((banner) => {
      const main = document.querySelector('main');
      if (!main) return false;
      const h1 = main.querySelector('h1');
      const norm = (s) => s.replace(/\s+/g, ' ').trim();
      let text = norm(main.innerText);
      if (h1 && text.startsWith(norm(h1.innerText))) text = norm(text.slice(norm(h1.innerText).length));
      return text.startsWith(banner);
    }, BANNER);
    assert.ok(startsWithBanner, `${TARGET[name]} main text starts with the draft banner`);
    await t.close();
  }
});
