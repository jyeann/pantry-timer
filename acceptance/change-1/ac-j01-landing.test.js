// ux.md AC-J1 (SC1): first visit, landing and pricing; signed-out /app redirects to sign-in.
import { test, before, after } from 'node:test';
import { startApp, newPage, expect, TEST_OPTS } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

test('landing shows the hero, sign-in and sign-up links and both plan cards, has no add form, and /app redirects signed-out visitors to sign-in', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;

  // 1. Go to /. h1 "Know what to eat first, together" and the links "Sign in" and "Sign up".
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Know what to eat first, together', exact: true })).toBeVisible(); // ux.md AC-J1.1
  await expect(page.getByRole('link', { name: 'Sign in', exact: true }).first()).toBeVisible(); // ux.md AC-J1.1
  await expect(page.getByRole('link', { name: 'Sign up', exact: true }).first()).toBeVisible(); // ux.md AC-J1.1

  // 2. Plan card texts.
  for (const text of ['$0', 'Up to 30 items', '1 member', '$3 a month (placeholder price)', 'Up to 6 members', 'Daily email reminders']) {
    await expect(page.getByText(text, { exact: true }).first(), `plan card text "${text}"`).toBeVisible(); // ux.md AC-J1.2
  }

  // 3. No button "Add item".
  await expect(page.getByRole('button', { name: 'Add item' })).toHaveCount(0); // ux.md AC-J1.3

  // 4. /app while signed out: URL /signin?next=%2Fapp and the notice.
  await page.goto('/app');
  await expect(page).toHaveURL(`${app.origin}/signin?next=%2Fapp`); // ux.md AC-J1.4, design.md Rule 62
  await expect(page.getByText('Sign in to see your household list.', { exact: true }).first()).toBeVisible(); // ux.md AC-J1.4

  // 5. Press Tab once: the skip link is focused (on the page step 4 left us on).
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content', exact: true })).toBeFocused(); // ux.md AC-J1.5

  await t.close(); // AC-J23
});
