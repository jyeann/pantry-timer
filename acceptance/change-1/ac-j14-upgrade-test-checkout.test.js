// ux.md AC-J14 Upgrade, test-mode checkout (SC14; ux.md J14; design.md Rules 66, 84, 86).
import { test } from 'node:test';
import { startApp, newPage, useSession, apiSignup, seedItems, add, statusRegion, expect, TEST_OPTS } from './helpers.js';

// Local: the change-1 helpers have no list selector (helper request). The `ul` under h2 "What to eat first" (ux.md J6a outline).
const listItems = (page) =>
  page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]').getByRole('listitem');

test('the TEST MODE checkout stub upgrades a Free household with 30 items to Household, and the 31st add then succeeds', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await seedItems(app, 'ana@test.local', 30); // "With 30 items" (AC-J14.3)
  const A = await newPage(app);
  await useSession(A, ana);
  const page = A.page;

  // 1. On /settings/plan, current plan "Free"; click "Upgrade to Household, $3 a month".
  await page.goto('/settings/plan');
  await expect(page.getByRole('main').getByText('Free', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Upgrade to Household, $3 a month', exact: true })
    .or(page.getByRole('link', { name: 'Upgrade to Household, $3 a month', exact: true })).click();

  // 2. Region "Test mode", first in main, with the banner text; no card fields; Confirm described as no charge.
  await page.waitForURL(/\/checkout\?session=/);
  const main = page.getByRole('main');
  const region = main.getByRole('region', { name: 'Test mode', exact: true });
  await expect(region).toContainText('TEST MODE. No card is taken and nothing is charged.');
  const isFirst = await main.evaluate((m, r) => {
    let el = m.firstElementChild;
    while (el && el !== r && el.contains(r)) el = el.firstElementChild;
    return el === r;
  }, await region.elementHandle());
  expect(isFirst, 'the Test mode region is the first thing in main (ux.md J14.2)').toBe(true);
  await expect(page.getByText('Household plan, $3.00 / month (placeholder price)')).toBeVisible();
  await expect(page.getByLabel(/card|cvc|expiry/i)).toHaveCount(0);
  const confirm = page.getByRole('button', { name: 'Confirm test upgrade', exact: true });
  await expect(confirm).toHaveAccessibleDescription(/charge/i);
  await expect(page.getByRole('button', { name: 'Back', exact: true }).or(page.getByRole('link', { name: 'Back', exact: true }))).toBeVisible();

  // 3. Confirm: "Current plan: Household. Renews on 7/15/2026." (server 2026-06-15 + 1 month, design.md Rule 84).
  await confirm.click();
  await expect(page.getByText('Current plan: Household. Renews on 7/15/2026.')).toBeVisible();
  await expect(page.getByText('(test mode)')).toBeVisible();
  await expect(page.getByText('You are on Household.').first()).toBeVisible();

  // With 30 items, add('Extra',+3) now succeeds.
  await page.goto('/app');
  await expect(listItems(page)).toHaveCount(30);
  await add(page, 'Extra', 3);
  await expect(statusRegion(page)).toHaveText('Added Extra, 3 days left.');
  await expect(listItems(page)).toHaveCount(31);
  await expect(page.getByText('31 items (Household, up to 1,000)', { exact: true })).toBeVisible(); // ux.md J14.3
  await A.close();
});
