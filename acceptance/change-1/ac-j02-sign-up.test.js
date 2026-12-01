// ux.md AC-J2 (SC2): sign up through the form and land on an empty household list.
import { test, before, after } from 'node:test';
import { startApp, newPage, expect, TEST_OPTS, signup, statusRegion } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** Visible copy outside the role=status region (the status region may repeat the same sentence). */
const shown = (page, text) => page.getByText(text, { exact: true }).and(page.locator(':not([role="status"])')).first();

test('signing up as Ana lands on /app with "Ana\'s household", the empty message, the welcome banner, the Free counter and both h2s', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;

  // 1. signup('ana@test.local','password1','Ana'): /app and h1 "Ana's household".
  await signup(page, 'ana@test.local', 'password1', 'Ana'); // ux.md AC-J2.1
  await expect(page).toHaveURL(`${app.origin}/app`); // ux.md AC-J2.1
  const h1 = page.getByRole('heading', { level: 1, name: "Ana's household", exact: true }); // ux.md AC-J2.1
  await expect(h1).toBeVisible();
  await expect(h1).toBeFocused(); // ux.md J2.3 "Focus on the h1"

  // 2. The empty message and the welcome sentence, visible.
  await expect(shown(page, 'Nothing here yet. Add an item above with its expiry date to see what to eat first.')).toBeVisible(); // ux.md J2.3, AC-J2.2
  await expect(shown(page, 'Account created. Welcome to Pantry Timer.')).toBeVisible(); // ux.md AC-J2.2 (visible banner)
  await expect(statusRegion(page)).toContainText('Account created. Welcome to Pantry Timer.'); // ux.md J2.3 status region

  // 3. Free counter.
  await expect(shown(page, '0 of 30 items (Free plan)')).toBeVisible(); // ux.md AC-J2.3

  // 4. Page outline h2s.
  await expect(page.getByRole('heading', { level: 2, name: 'Add an item', exact: true })).toBeVisible(); // ux.md AC-J2.4
  await expect(page.getByRole('heading', { level: 2, name: 'What to eat first', exact: true })).toBeVisible(); // ux.md AC-J2.4

  await t.close(); // AC-J23
});
