// ux.md AC-J4 (SC4): sign out, sign in, wrong credentials, session ended with drafts, autocomplete, rate limit.
import { test, before, after } from 'node:test';
import { startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, signin, add, apiSignup, useSession, advanceBoth, statusRegion } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const GENERIC = 'Email or password is not right. Check both, or reset your password.'; // ux.md J4.4

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** URL whose path is exactly `p`, with any query. */
const atPath = (p) => new RegExp(`^${escapeRe(app.origin + p)}(\\?.*)?$`);
/** Visible copy outside the role=status region. */
const shown = (page, text) => page.getByText(text, { exact: true }).and(page.locator(':not(a):not([role="status"])')).first();
/** The `ul` under h2 "What to eat first" (ux.md J6a outline) and its rows. */
const list = (page) => page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]');
const items = (page) => list(page).getByRole('listitem');
async function expectNames(page, names) {
  await expect(items(page)).toHaveCount(names.length);
  for (let i = 0; i < names.length; i += 1) {
    await expect(items(page).nth(i).getByText(names[i], { exact: true })).toHaveCount(1);
  }
}
/** Add form fields: the add form comes before the list (ux.md J6a outline); an open edit form adds a second Name inside the list. */
const addName = (page) => page.getByRole('textbox', { name: 'Name', exact: true }).first();
const addDate = (page) => page.getByLabel('Expiry date', { exact: true }).first();
const editName = (page) => list(page).getByRole('textbox', { name: 'Name', exact: true });

/** ux.md J4.1: account menu button "Account: <name>" holds "Sign out". */
async function signOut(page, name) {
  await page.getByRole('button', { name: `Account: ${name}`, exact: true }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true })
    .or(page.getByRole('menuitem', { name: 'Sign out', exact: true }))
    .or(page.getByRole('link', { name: 'Sign out', exact: true }))
    .first().click();
}

test('sign out, redirect, sign in again with the same items, wrong password error and focus, and drafts restored after the session ends', TEST_OPTS, async () => {
  const email = 'ana-j4@test.local';
  const ana = await apiSignup(app, { email, password: PASSWORD, displayName: 'Ana' });
  const t = await newPage(app);
  const { page } = t;

  // 1. Sign up Ana (seeded through the API, test-notes.md "Seeding"); add Milk +3 and Bread +1.
  await useSession(t, ana);
  await page.goto('/app');
  await add(page, 'Milk', 3);
  await add(page, 'Bread', 1);
  await expectNames(page, ['Bread', 'Milk']);

  // 2. Account menu, Sign out: notice; /app then redirects to /signin.
  await signOut(page, 'Ana');
  await expect(page).toHaveURL(atPath('/signin')); // ux.md J4.1
  await expect(shown(page, 'You are signed out.')).toBeVisible(); // ux.md AC-J4.2
  await page.goto('/app');
  await expect(page).toHaveURL(atPath('/signin')); // ux.md AC-J4.2

  // 3. Sign in: back on /app with Bread, Milk.
  await signin(page, email, PASSWORD);
  await expect(page).toHaveURL(atPath('/app')); // ux.md J4.3
  await expectNames(page, ['Bread', 'Milk']); // ux.md AC-J4.3

  // 4. Sign out; wrong password: generic error, focus on Email, described on Password.
  await signOut(page, 'Ana');
  await expect(shown(page, 'You are signed out.')).toBeVisible();
  await signin(page, email, 'wrongpass1');
  await expect(shown(page, GENERIC)).toBeVisible(); // ux.md AC-J4.4
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused(); // ux.md AC-J4.4
  await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(new RegExp(escapeRe(GENERIC))); // ux.md AC-J4.4

  // 5. (Signed in again to reach /app.) Clear cookies with an unsent add: session ended, then values restored.
  await signin(page, email, PASSWORD);
  await expect(page).toHaveURL(atPath('/app'));
  await expectNames(page, ['Bread', 'Milk']);
  await t.context.clearCookies();
  await addName(page).fill('Eggs');
  await addDate(page).fill(plusDays(3));
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(page).toHaveURL(atPath('/signin')); // ux.md AC-J4.5
  await expect(shown(page, 'Your session ended. Sign in again to continue.')).toBeVisible(); // ux.md AC-J4.5
  await signin(page, email, PASSWORD);
  await expect(page).toHaveURL(atPath('/app'));
  await expect(addName(page)).toHaveValue('Eggs'); // ux.md AC-J4.5
  await expect(addDate(page)).toHaveValue(plusDays(3)); // ux.md AC-J4.5

  // Open edit form: "Edit Milk", Name "Oat milk", clear cookies, Save, sign in: the edit form is open with "Oat milk".
  await page.getByRole('button', { name: 'Edit Milk', exact: true }).click();
  await editName(page).fill('Oat milk');
  await t.context.clearCookies();
  await list(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(atPath('/signin'));
  await expect(shown(page, 'Your session ended. Sign in again to continue.')).toBeVisible(); // ux.md J4.6
  await signin(page, email, PASSWORD);
  await expect(page).toHaveURL(atPath('/app'));
  await expect(editName(page)).toHaveValue('Oat milk'); // ux.md AC-J4.5

  await t.close(); // AC-J23
});

test('sign-in fields carry autocomplete email and current-password', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;

  // 6.
  await page.goto('/signin');
  await expect(page.getByLabel('Email', { exact: true })).toHaveAttribute('autocomplete', 'email'); // ux.md AC-J4.6
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('autocomplete', 'current-password'); // ux.md AC-J4.6

  await t.close(); // AC-J23
});

test('five failed sign-ins show the rate-limit message and disable Sign in; after 60 s the status says "You can try again."', TEST_OPTS, async () => {
  const email = 'rate-j4@test.local';
  await apiSignup(app, { email, password: PASSWORD, displayName: 'Rate' });
  const t = await newPage(app);
  const { page } = t;
  const signInButton = page.getByRole('button', { name: 'Sign in', exact: true });

  // 7. Five failures (design.md Rule 56: the 5th returns 429).
  await page.goto('/signin');
  for (let i = 1; i <= 4; i += 1) {
    await signin(page, email, `wrongpass${i}`);
    await expect(shown(page, GENERIC)).toBeVisible(); // ux.md J4.4
    await expect(signInButton).toBeEnabled();
  }
  await signin(page, email, 'wrongpass5');
  await expect(shown(page, 'Too many sign-in attempts. Wait 1 minute and try again.')).toBeVisible(); // ux.md AC-J4.7
  await expect(signInButton).toBeDisabled(); // ux.md AC-J4.7
  await advanceBoth(app, page, 60000); // ux.md AC-J4.7 runFor(60000); server window agrees (test-notes.md "Clocks")
  await expect(statusRegion(page)).toContainText('You can try again.'); // ux.md AC-J4.7, J4.5

  await t.close(); // AC-J23
});
