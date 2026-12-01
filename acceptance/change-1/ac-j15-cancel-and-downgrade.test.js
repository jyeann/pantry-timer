// ux.md AC-J15 Cancel and downgrade (SC15; ux.md J15; design.md Rules 63, 66, 70, 85).
// The server clock moves ("Advance clock to plan end"), so every test starts its own server.
import { test } from 'node:test';
import { startApp, newPage, useSession, apiSignup, upgrade, seedItems, add, expect, TEST_OPTS } from './helpers.js';

// Local: the change-1 helpers have no list selector (helper request). The `ul` under h2 "What to eat first" (ux.md J6a outline).
const listItems = (page) =>
  page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]').getByRole('listitem');
const LIMIT_MSG = 'Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.'; // ux.md J13.2

async function householdWith31Items(app) {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await upgrade(ana);
  await seedItems(app, 'ana@test.local', 31);
  const A = await newPage(app);
  await useSession(A, ana);
  await A.page.goto('/settings/plan');
  return { ana, A };
}

test('cancelling Household keeps it until the period end, and after "Advance clock to plan end" the 31-item household is Free and cannot add', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { ana, A } = await householdWith31Items(app);
  const page = A.page;
  const cancelBtn = page.getByRole('button', { name: 'Cancel Household plan', exact: true });
  const dialog = page.getByRole('alertdialog', { name: 'Cancel your Household plan?' });

  // 1. Dialog, focus on "Keep Household"; Escape closes it, focus returns to the opener, plan unchanged.
  await cancelBtn.click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(
    'Your plan stays active until 7/15/2026. After that you move to Free: 1 member, 30 items, no reminders. No items are deleted.');
  await expect(dialog.getByRole('button', { name: 'Keep Household', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(cancelBtn).toBeFocused();
  await expect(page.getByText('Current plan: Household. Renews on 7/15/2026.')).toBeVisible(); // ux.md J14.3
  const billing = await ana.get('/api/billing');
  expect(billing.body.status).toBe('active'); // design.md API GET /api/billing

  // 2. Open again, "Cancel plan".
  await cancelBtn.click();
  await dialog.getByRole('button', { name: 'Cancel plan', exact: true }).click();
  await expect(page.getByText('Household until 7/15/2026, then Free.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume Household', exact: true })).toBeVisible();

  // 3. "Advance clock to plan end" on /dev/outbox, then the plan page reads "Current plan: Free."
  await page.goto('/dev/outbox');
  const advanced = page.waitForResponse((r) => new URL(r.url()).pathname === '/dev/api/clock/advance-to-plan-end');
  await page.getByRole('button', { name: 'Advance clock to plan end', exact: true }).click();
  expect((await advanced).status()).toBe(200);
  await page.goto('/settings/plan');
  await expect(page.getByText('Current plan: Free.')).toBeVisible();

  // 4. On /app: 31 listitems, over-limit warning; add('New',+2) refused with the J13 message, still 31.
  await page.goto('/app');
  await expect(listItems(page)).toHaveCount(31);
  await expect(page.getByText('You have 31 items; Free holds 30.')).toBeVisible();
  await add(page, 'New', 2);
  await expect(page.getByText(LIMIT_MSG, { exact: true })).toBeVisible();
  await expect(listItems(page)).toHaveCount(31);
  await A.close();
});

test('"Resume Household" after cancelling returns the plan to renewing Household', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { ana, A } = await householdWith31Items(app);
  const page = A.page;
  await page.getByRole('button', { name: 'Cancel Household plan', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Cancel your Household plan?' })
    .getByRole('button', { name: 'Cancel plan', exact: true }).click();
  await expect(page.getByText('Household until 7/15/2026, then Free.')).toBeVisible();

  // ux.md J15.2 button "Resume Household"; the active state text is ux.md J14.3.
  await page.getByRole('button', { name: 'Resume Household', exact: true }).click();
  await expect(page.getByText('Current plan: Household. Renews on 7/15/2026.')).toBeVisible();
  await expect(page.getByText('Household until 7/15/2026, then Free.')).toHaveCount(0);
  expect((await ana.get('/api/billing')).body.status).toBe('active');
  await A.close();
});
