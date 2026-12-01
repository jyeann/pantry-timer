// ux.md AC-J5 (SC5): forgot password, reset link through the dev outbox, new password, used link.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, newPage, expect, TEST_OPTS, PASSWORD, signin, apiSignup, outbox, outboxLink } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const atPath = (p) => new RegExp(`^${escapeRe(app.origin + p)}(\\?.*)?$`);
/** Visible copy outside links and the role=status region; `exact: false` matches a sentence inside a longer paragraph. */
const shown = (page, text, exact = true) => page.getByText(text, { exact }).and(page.locator(':not(a):not([role="status"])')).first();

const SUBJECT = 'Reset your Pantry Timer password'; // ux.md J5.3, AC-J5.2
const LINK_TEXT = 'Set a new password'; // ux.md J5.3, AC-J5.2
const NEW_PASSWORD = 'newpass99'; // ux.md AC-J5.3

/** Field followed in tab order by a "Show password" button (ux.md AC-J5.3, Forms). */
async function expectShowButtonAfter(page, field) {
  await field.focus();
  await page.keyboard.press('Tab');
  const next = page.locator(':focus');
  await expect(next).toHaveRole('button');
  await expect(next).toHaveAccessibleName('Show password');
}

test('forgot password sends a reset link to the outbox without the password; the link sets a new password once and then reports it is used', TEST_OPTS, async () => {
  const email = 'ana-j5@test.local';
  // 1. Sign up Ana and sign out (seeded through the API, test-notes.md "Seeding").
  const ana = await apiSignup(app, { email, password: PASSWORD, displayName: 'Ana' });
  assert.equal((await ana.del('/api/session')).status, 204); // design.md API DELETE /api/session

  const t = await newPage(app);
  const { page } = t;

  // From /forgot: fill Email, "Send reset link", the neutral confirmation.
  await page.goto('/forgot');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send reset link', exact: true }).click();
  await expect(shown(page, 'If an account exists for that email, a reset link is on its way.', false)).toBeVisible(); // ux.md AC-J5.1

  // 2. outboxLink('Reset your Pantry Timer password','Set a new password'); the outbox page has no "password1".
  // The outbox write is queued after the 202 (design.md Rule 59), so poll for it.
  await expect.poll(async () => (await outbox(app)).some((m) => m.subject === SUBJECT && m.to === email)).toBe(true);
  const href = await outboxLink(app, SUBJECT, LINK_TEXT, { to: email });
  assert.match(href, /^\/reset\?token=/); // ux.md J5.4 "/reset?token=..."
  await page.goto('/dev/outbox');
  await expect(page.getByText(SUBJECT).first()).toBeVisible(); // ux.md J5.3
  await expect(page.locator('body')).not.toContainText(PASSWORD); // ux.md AC-J5.2
  assert.ok(!JSON.stringify(await outbox(app)).includes(PASSWORD), 'no outbox message contains the password'); // ux.md J5.3

  // 3. Open the link: both fields new-password, each followed by "Show password"; save newpass99.
  await page.goto(href);
  const newField = page.getByLabel('New password', { exact: true });
  const confirmField = page.getByLabel('Confirm new password', { exact: true });
  await expect(newField).toHaveAttribute('autocomplete', 'new-password'); // ux.md AC-J5.3
  await expect(confirmField).toHaveAttribute('autocomplete', 'new-password'); // ux.md AC-J5.3
  await expectShowButtonAfter(page, newField); // ux.md AC-J5.3
  await expectShowButtonAfter(page, confirmField); // ux.md AC-J5.3
  await newField.fill(NEW_PASSWORD);
  await confirmField.fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Save new password', exact: true }).click();
  await expect(page).toHaveURL(atPath('/signin')); // ux.md J5.4
  await expect(shown(page, 'Password changed. Sign in with your new password.')).toBeVisible(); // ux.md AC-J5.3

  // 4. password1 fails with the J4 error; newpass99 succeeds.
  await signin(page, email, PASSWORD);
  await expect(shown(page, 'Email or password is not right. Check both, or reset your password.')).toBeVisible(); // ux.md J5.5, J4.4
  await signin(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(atPath('/app')); // ux.md AC-J5.4

  // 5. Open the link again: used.
  await page.goto(href);
  await expect(shown(page, 'This reset link has already been used or has expired. Ask for a new one.')).toBeVisible(); // ux.md AC-J5.5

  await t.close(); // AC-J23
});
