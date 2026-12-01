// ux.md AC-J20 Delete account (SC20); design.md Rule 46, API DELETE /api/me, Testability "Database".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, signin, apiSignup, apiSignin, request,
  twoMemberHousehold, useSession, openDbReadOnly,
} from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(() => app?.close());

const GENERIC_SIGNIN_ERROR = 'Email or password is not right. Check both, or reset your password.'; // ux.md J4.4

/** The "Delete account" section: the innermost section or form that holds the "Delete account" heading. */
const dangerZone = (page) => page.locator('section, form')
  .filter({ has: page.getByRole('heading', { name: 'Delete account', exact: true }) })
  .last();

function rowCounts(userId, householdId) {
  const db = openDbReadOnly(app);
  try {
    const one = (sql, ...args) => db.prepare(sql).get(...args).n;
    return {
      users: one('SELECT COUNT(*) AS n FROM users WHERE id = ? OR email = ?', userId, 'ana@test.local'),
      sessions: one('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', userId),
      tokens: one('SELECT COUNT(*) AS n FROM tokens WHERE user_id = ?', userId),
      memberships: one('SELECT COUNT(*) AS n FROM memberships WHERE user_id = ?', userId),
      items: one('SELECT COUNT(*) AS n FROM items WHERE household_id = ? OR added_by_user_id = ?', householdId, userId),
      households: one('SELECT COUNT(*) AS n FROM households WHERE id = ?', householdId),
    };
  } finally {
    db.close();
  }
}

test('deleting an account needs the exact typed email and leaves no user, item or session rows', TEST_OPTS, async () => {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(3) })).status, 201);
  // Ana has a reset token row too (design.md Rule 58), so the tokens check below is meaningful.
  assert.equal((await request(app, 'POST', '/api/password/forgot', { body: { email: 'ana@test.local' } })).status, 202);
  const userId = ana.me.user.id;
  const householdId = ana.me.household.id;

  const t = await newPage(app);
  await useSession(t, ana);
  const { page } = t;
  await page.goto('/settings/account');
  const zone = dangerZone(page);
  await expect(zone.getByText('This deletes your account and sign-in. If you are the only member, the household and all its items are deleted too. Otherwise the longest-standing member becomes owner. This cannot be undone. Download an export first if you want a copy.', { exact: true })).toBeVisible(); // ux.md J20.1

  // 1. [autocomplete]
  const confirmField = zone.getByLabel('Type your email to confirm', { exact: true });
  const password = zone.getByLabel('Current password', { exact: true });
  await expect(confirmField).toHaveAttribute('autocomplete', 'off');
  await expect(password).toHaveAttribute('autocomplete', 'current-password');
  await expect(zone.getByRole('button', { name: 'Show password', exact: true })).toBeVisible();
  // The "Show password" button comes right after its field in tab order (ux.md Accessibility "Forms").
  await password.focus();
  await page.keyboard.press('Tab');
  await expect(zone.getByRole('button', { name: 'Show password', exact: true })).toBeFocused();

  // 2. Button aria-disabled with the typed-confirmation line; a mismatch shows the error and deletes nothing.
  const del = zone.getByRole('button', { name: 'Delete my account', exact: true });
  await expect(del).toHaveAttribute('aria-disabled', 'true');
  await expect(zone.getByText('Type exactly ana@test.local to continue.', { exact: true })).toBeVisible(); // ux.md J20.2
  await confirmField.fill('anna@test.local');
  await password.fill(PASSWORD);
  // aria-disabled keeps the button focusable and pressable (ux.md Accessibility "Typed confirmation"),
  // but Playwright treats aria-disabled as not enabled, so the click skips the actionability wait.
  await del.click({ force: true });
  await expect(page.getByText('The email you typed does not match ana@test.local.', { exact: true })).toBeVisible(); // ux.md J20.2
  assert.equal(rowCounts(userId, householdId).users, 1, 'no deletion on mismatch');

  // 3. Type "ana@test.local" and click. Expect / and "Your account was deleted."
  await confirmField.fill('ana@test.local');
  await expect(del).not.toHaveAttribute('aria-disabled', 'true');
  if (await password.inputValue() === '') await password.fill(PASSWORD);
  await del.click();
  await page.waitForURL((u) => u.pathname === '/');
  await expect(page.getByText('Your account was deleted.', { exact: true })).toBeVisible(); // ux.md J20.3

  // 4. Signing in as Ana gives the generic error.
  await signin(page, 'ana@test.local', PASSWORD);
  await expect(page.getByText(GENERIC_SIGNIN_ERROR, { exact: true })).toBeVisible();
  await t.close();
  await assert.rejects(apiSignin(app, 'ana@test.local'), /HTTP 401 bad_credentials/);

  // A DB query finds no user, item or session rows for Ana (ux.md AC-J20.4, design.md Rule 46).
  assert.deepEqual(rowCounts(userId, householdId), { users: 0, sessions: 0, tokens: 0, memberships: 0, items: 0, households: 0 });
});

test('the server refuses a mismatched email with 400 confirm_mismatch and a wrong password with 400 wrong_password', TEST_OPTS, async () => {
  const bo = await apiSignup(app, { email: 'bo@test.local', displayName: 'Bo' });
  const mismatch = await bo.del('/api/me', { confirmEmail: 'b0@test.local', password: PASSWORD });
  assert.equal(mismatch.status, 400); // design.md API DELETE /api/me
  assert.equal(mismatch.body.error.code, 'confirm_mismatch');
  const wrong = await bo.del('/api/me', { confirmEmail: 'bo@test.local', password: 'wrongpass1' });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.error.code, 'wrong_password');
  assert.equal((await bo.refresh()).me.user.email, 'bo@test.local', 'account still exists');
});

test('when the owner of a shared household deletes their account, the longest-standing member becomes owner and items stay', TEST_OPTS, async () => {
  const fresh = await startApp(); // own server: a separate Ana and Sam
  try {
    const { ana, sam } = await twoMemberHousehold(fresh);
    assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(3) })).status, 201);
    const res = await ana.del('/api/me', { confirmEmail: 'ana@test.local', password: PASSWORD });
    assert.equal(res.status, 204);
    await sam.refresh();
    assert.equal(sam.me.household.role, 'owner'); // ux.md J20.1 "the longest-standing member becomes owner"
    const t = await newPage(fresh);
    await useSession(t, sam);
    await t.page.goto('/app');
    const milk = t.page.getByRole('main').getByRole('listitem').filter({ hasText: 'Milk' });
    await expect(milk.getByText('Added by a former member', { exact: true })).toBeVisible(); // ux.md Copy "Added by", A4
    await t.close();
  } finally {
    await fresh.close();
  }
});
