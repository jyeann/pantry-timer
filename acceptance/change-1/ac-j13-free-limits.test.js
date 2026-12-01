// ux.md AC-J13 Free limits reached (SC13; ux.md J13; design.md Rules 67, 68, 70, 72).
import { test } from 'node:test';
import { startApp, newPage, useSession, apiSignup, seedItems, add, nameField, statusRegion, expect, TEST_OPTS } from './helpers.js';

// Local: the change-1 helpers have no list selector (helper request). The `ul` under h2 "What to eat first" (ux.md J6a outline).
const listItems = (page) =>
  page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]').getByRole('listitem');
const LIMIT_MSG = 'Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.'; // ux.md J13.2

test('on Free the N-of-30 counter, warning and announcement suffixes count down, and the 31st add is refused with 403 limit_items', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  const A = await newPage(app);
  await useSession(A, ana);
  const page = A.page;

  // 1. Seed 24 items. add('A',+3).
  await seedItems(app, 'ana@test.local', 24);
  await page.goto('/app');
  await expect(listItems(page)).toHaveCount(24);
  await add(page, 'A', 3);
  const counter = page.getByText('25 of 30 items (Free plan)', { exact: true });
  await expect(counter).toBeVisible();
  expect(await counter.evaluate((el) => el.tagName)).toBe('P'); // ux.md J13.1 "a real <p>"
  await expect(page.getByText('5 left on Free. Upgrade for unlimited items.', { exact: true })).toBeVisible();
  await expect(statusRegion(page)).toHaveText('Added A, 3 days left. 5 left on Free.');

  // 2. Seed up to 29. add('B',+3): status ends with "You have reached 30 of 30."
  await seedItems(app, 'ana@test.local', 4);
  await page.reload();
  await expect(page.getByText('29 of 30 items (Free plan)', { exact: true })).toBeVisible();
  await add(page, 'B', 3);
  await expect(statusRegion(page)).toHaveText(/You have reached 30 of 30\.$/);
  await expect(page.getByText('30 of 30 items (Free plan)', { exact: true })).toBeVisible();

  // 3. add('Extra',+3): message, link, 30 listitems, focus on Name, form description; the server answers 403 limit_items.
  const refused = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/items');
  await add(page, 'Extra', 3);
  const resp = await refused;
  expect(resp.status()).toBe(403);
  expect((await resp.json()).error.code).toBe('limit_items');
  await expect(page.getByText(LIMIT_MSG, { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Upgrade to Household', exact: true })).toBeVisible();
  await expect(listItems(page)).toHaveCount(30);
  await expect(nameField(page)).toBeFocused();
  await expect(page.getByRole('form', { name: 'Add an item' })).toHaveAccessibleDescription(new RegExp(LIMIT_MSG.replace(/[.]/g, '\\.')));

  // 4. On /settings/household: invite area replaced.
  await page.goto('/settings/household');
  await expect(page.getByText('Inviting members needs the Household plan.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'See Household plan', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Invite someone' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Send invite', exact: true })).toHaveCount(0);
  await A.close();
});
