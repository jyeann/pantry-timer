// ux.md AC-J18 Eat-first window (SC18); design.md Rule 69, API PATCH /api/me.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, add, apiSignup, upgrade, useSession,
} from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(() => app?.close());

const WINDOW_LABEL = "Mark items 'Eat first' when this many days are left or fewer"; // ux.md J18
const row = (page, name) => page.getByRole('main').getByRole('listitem').filter({ hasText: name });
const windowField = (page) => page.getByLabel(WINDOW_LABEL);
/** The "Save" button that belongs to the window field (the account page has more than one form). */
const windowSave = (page) => windowField(page)
  .locator('xpath=ancestor::*[self::form or self::section or self::fieldset][1]')
  .getByRole('button', { name: 'Save', exact: true });

async function signedIn(client, path) {
  const t = await newPage(app);
  await useSession(t, client);
  await t.page.goto(path);
  return t;
}

test('on Household a saved window of 5 marks an item with 5 days left as Eat first, also after a reload', TEST_OPTS, async () => {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await upgrade(ana);
  const t = await signedIn(ana, '/app');
  const { page } = t;
  // 1. On Household, run add('Oats',+5). Expect no "Eat first".
  await add(page, 'Oats', 5);
  await expect(row(page, 'Oats')).toHaveCount(1);
  await expect(row(page, 'Oats').getByText('5 days left', { exact: true })).toBeVisible();
  await expect(row(page, 'Oats').getByText('Eat first', { exact: true })).toHaveCount(0);

  // 2. Set the window to 5 and click "Save".
  await page.goto('/settings/account');
  await expect(windowField(page)).toHaveValue('3'); // ux.md J18 default 3
  await windowField(page).fill('5');
  await windowSave(page).click();
  await expect(page.getByText('Saved. Items with 5 days or fewer now show Eat first.', { exact: true })).toBeVisible(); // ux.md J18

  // 3. Expect Oats to show "Eat first", and still after a reload.
  await page.goto('/app');
  await expect(row(page, 'Oats').getByText('Eat first', { exact: true })).toBeVisible();
  await page.reload();
  await expect(row(page, 'Oats').getByText('Eat first', { exact: true })).toBeVisible();

  // 4. Enter 9. Expect "Choose a number from 1 to 7."
  await page.goto('/settings/account');
  await windowField(page).fill('9');
  await windowSave(page).click();
  await expect(page.getByText('Choose a number from 1 to 7.', { exact: true })).toBeVisible(); // ux.md J18
  await t.close();
  assert.equal((await ana.refresh()).me.user.eatFirstDays, 5, 'the refused value is not stored');
});

test('the server refuses windows outside 1 to 7 with 400 window_range', TEST_OPTS, async () => {
  const bo = await apiSignup(app, { email: 'bo@test.local', displayName: 'Bo' });
  await upgrade(bo);
  for (const value of [0, 8, 2.5]) { // design.md Rule 69 "out-of-range or non-integer"
    const res = await bo.patch('/api/me', { eatFirstDays: value });
    assert.equal(res.status, 400, `eatFirstDays ${value}`);
    assert.equal(res.body.error.code, 'window_range');
  }
  for (const value of [1, 7]) {
    const res = await bo.patch('/api/me', { eatFirstDays: value });
    assert.equal(res.status, 200, `eatFirstDays ${value}`);
    assert.equal(res.body.user.eatFirstDays, value);
  }
});

test('on Free the window field is read-only at 3 and says it needs the Household plan', TEST_OPTS, async () => {
  const cy = await apiSignup(app, { email: 'cy@test.local', displayName: 'Cy' });
  const t = await signedIn(cy, '/settings/account');
  await expect(windowField(t.page)).toHaveValue('3'); // ux.md J18 "read-only at 3"
  await expect(windowField(t.page)).not.toBeEditable();
  await expect(t.page.getByText('Changing this needs the Household plan.', { exact: true })).toBeVisible(); // ux.md J18
  await t.close();
  const res = await cy.patch('/api/me', { eatFirstDays: 5 });
  assert.equal(res.status, 403); // design.md Rule 69
  assert.equal(res.body.error.code, 'plan_required');
});
