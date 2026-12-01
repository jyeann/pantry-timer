// ux.md AC-J3 (SC3): sign-up errors, error summary, focus, autocomplete, paste and show/hide password.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, newPage, expect, TEST_OPTS, signup, signin, apiSignup, openDbReadOnly } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const emailField = (page) => page.getByLabel('Email', { exact: true });
const passwordField = (page) => page.getByLabel('Password', { exact: true });
const termsBox = (page) => page.getByRole('checkbox', { name: 'I agree to the draft Terms and Privacy notice' }); // ux.md J2.1
const createButton = (page) => page.getByRole('button', { name: 'Create account', exact: true });
/** Error summary (ux.md J3.5): role=alert holding an h2 "There are N problems". */
const errorSummary = (page, heading = /^There are \d+ problems$/) =>
  page.getByRole('alert').filter({ has: page.getByRole('heading', { level: 2, name: heading }) });
/** Visible copy that is not a link (error summary links may repeat a field error) and not the status region. */
const shown = (page, text) => page.getByText(text, { exact: true }).and(page.locator(':not(a):not([role="status"])')).first();

test('sign-up refuses a taken email, a short password and an invalid form with linked errors, summary and focus; nothing is created', TEST_OPTS, async () => {
  // 1. Sign up Ana, then sign out (seeded through the real API, test-notes.md "Seeding").
  const ana = await apiSignup(app, { email: 'ana@test.local', password: 'password1', displayName: 'Ana' });
  const out = await ana.del('/api/session');
  assert.equal(out.status, 204); // design.md API DELETE /api/session

  const t = await newPage(app);
  const { page } = t;

  // 2. Email already in use.
  await signup(page, 'ana@test.local', 'password2', 'A2');
  await expect(shown(page, 'An account with this email already exists. Sign in instead, or reset your password.')).toBeVisible(); // ux.md AC-J3.2
  await expect(page.getByRole('link', { name: 'Sign in instead', exact: true })).toBeVisible(); // ux.md AC-J3.2
  await expect(page.getByRole('link', { name: 'Reset your password', exact: true })).toBeVisible(); // ux.md AC-J3.2
  await expect(errorSummary(page)).toHaveCount(0); // ux.md AC-J3.2 "no error summary"
  await expect(page).toHaveURL(`${app.origin}/signup`); // ux.md AC-J3.2

  // 3. Password too short: error text, focus, and aria-describedby = hint + error.
  await signup(page, 'bo@test.local', 'short', 'Bo');
  const shortError = 'Password must be at least 8 characters. Yours has 5.'; // ux.md AC-J3.3
  await expect(shown(page, shortError)).toBeVisible();
  await expect(passwordField(page)).toBeFocused(); // ux.md AC-J3.3
  await expect(passwordField(page)).toHaveAccessibleDescription(/At least 8 characters\./); // ux.md AC-J3.3 hint
  await expect(passwordField(page)).toHaveAccessibleDescription(/Password must be at least 8 characters\. Yours has 5\./); // ux.md AC-J3.3 error

  // 4. Email "x", password "short", box unticked: summary with 3 problems and 3 links; 2nd link focuses Password.
  await emailField(page).fill('x');
  await passwordField(page).fill('short');
  if (await termsBox(page).isChecked()) await termsBox(page).uncheck();
  await createButton(page).click();
  const summary = errorSummary(page, 'There are 3 problems'); // ux.md AC-J3.4
  await expect(summary).toBeVisible();
  await expect(summary.getByRole('link')).toHaveCount(3); // ux.md AC-J3.4
  await summary.getByRole('link').nth(1).click();
  await expect(passwordField(page)).toBeFocused(); // ux.md AC-J3.4

  // 5. Sign in as bo@test.local / short: the generic error; no account exists.
  await signin(page, 'bo@test.local', 'short');
  await expect(shown(page, 'Email or password is not right. Check both, or reset your password.')).toBeVisible(); // ux.md J4.4 (generic error)
  const db = openDbReadOnly(app);
  try {
    const n = db.prepare('SELECT count(*) AS n FROM users WHERE email = ?').get('bo@test.local').n;
    assert.equal(n, 0, 'no account was created for bo@test.local'); // ux.md AC-J3.5
    const x = db.prepare('SELECT count(*) AS n FROM users WHERE email = ?').get('x').n;
    assert.equal(x, 0, 'no account was created for "x"'); // ux.md J3.1 "Nothing is created"
  } finally {
    db.close();
  }

  await t.close(); // AC-J23
});

test('sign-up fields carry the autocomplete values and Password accepts a clipboard paste', { ...TEST_OPTS }, async () => {
  const t = await newPage(app, { permissions: ['clipboard-read', 'clipboard-write'] });
  const { page } = t;

  // 6. Autocomplete on /signup, then paste into Password.
  await page.goto('/signup');
  await expect(emailField(page)).toHaveAttribute('autocomplete', 'email'); // ux.md AC-J3.6
  await expect(passwordField(page)).toHaveAttribute('autocomplete', 'new-password'); // ux.md AC-J3.6
  await expect(page.getByLabel(/^Display name/)).toHaveAttribute('autocomplete', 'nickname'); // ux.md AC-J3.6
  await page.evaluate((text) => navigator.clipboard.writeText(text), 'pasted-pass1');
  await passwordField(page).focus();
  await page.keyboard.press('Control+V'); // ux.md AC-J3.6
  await expect(passwordField(page)).toHaveValue('pasted-pass1'); // ux.md J21/Forms "No password field blocks paste"

  await t.close(); // AC-J23
});

test('the "Show password" button follows Password in tab order, is at least 44x44, and toggles aria-pressed and the input type without changing its label', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;

  // 7.
  await page.goto('/signup');
  await passwordField(page).focus();
  await page.keyboard.press('Tab');
  const toggle = page.locator(':focus');
  await expect(toggle).toHaveRole('button'); // ux.md AC-J3.7 "right after Password in tab order"
  await expect(toggle).toHaveAccessibleName('Show password'); // ux.md Copy "Show/hide button"
  const box = await toggle.boundingBox();
  assert.ok(box && box.width >= 44 && box.height >= 44, `Show password is ${box?.width}x${box?.height}, needs 44x44`); // ux.md AC-J3.7
  await toggle.click();
  const pressed = page.getByRole('button', { name: 'Show password', exact: true });
  await expect(pressed).toHaveAttribute('aria-pressed', 'true'); // ux.md AC-J3.7
  await expect(passwordField(page)).toHaveAttribute('type', 'text'); // ux.md AC-J3.7
  await expect(pressed).toHaveAccessibleName('Show password'); // ux.md AC-J3.7 "the label unchanged"

  await t.close(); // AC-J23
});
