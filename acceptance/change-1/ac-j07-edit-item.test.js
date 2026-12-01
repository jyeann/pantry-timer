// ux.md AC-J7 (SC7): inline edit, re-sort on save, focus on Edit, base name error, Escape restores.
import { test, before, after } from 'node:test';
import { startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, add, apiSignup, useSession } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** The `ul` under h2 "What to eat first" (ux.md J6a outline) and its rows (helper request: not in helpers.js). */
const list = (page) => page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]');
const items = (page) => list(page).getByRole('listitem');
const row = (page, name) => items(page).filter({ has: page.getByText(name, { exact: true }) });
const editButton = (page, name) => page.getByRole('button', { name: `Edit ${name}`, exact: true }); // ux.md J7.1
/** Inline edit form fields: the row turns into a form inside the list (ux.md J7.1), so scope to the list. */
const editName = (page) => list(page).getByRole('textbox', { name: 'Name', exact: true });
const editDate = (page) => list(page).getByLabel('Expiry date', { exact: true });
const saveButton = (page) => list(page).getByRole('button', { name: 'Save', exact: true });

test('editing Rice to "Brown rice" +1 moves it first with "1 day left" and "Eat first" and focuses its Edit button; an empty name shows the base error and Escape restores Eggs', TEST_OPTS, async () => {
  const client = await apiSignup(app, { email: 'ana-j7@test.local', password: PASSWORD, displayName: 'Ana' });
  const t = await newPage(app);
  const { page } = t;
  await useSession(t, client);
  await page.goto('/app');

  // 1. add Rice +10, Eggs +5; Edit Rice -> "Brown rice", +1, Save.
  await add(page, 'Rice', 10);
  await add(page, 'Eggs', 5);
  await editButton(page, 'Rice').click();
  await expect(editName(page)).toBeFocused(); // ux.md J7.1 "Focus goes to Name"
  await expect(editName(page)).toHaveValue('Rice'); // ux.md J7.1 "filled in"
  await editName(page).fill('Brown rice');
  await editDate(page).fill(plusDays(1));
  await saveButton(page).click();

  // 2. First row: "Brown rice", "1 day left", "Eat first"; focus on "Edit Brown rice".
  const first = items(page).first();
  await expect(first).toContainText('Brown rice'); // ux.md AC-J7.2
  await expect(first).toContainText('1 day left'); // ux.md AC-J7.2
  await expect(first.getByText('Eat first', { exact: true })).toHaveCount(1); // ux.md AC-J7.2 (badge, exact text)
  await expect(editButton(page, 'Brown rice')).toBeFocused(); // ux.md AC-J7.2

  // 3. Edit Eggs, clear Name, Save: base name error; Escape: Eggs unchanged.
  await editButton(page, 'Eggs').click();
  await editName(page).clear();
  await saveButton(page).click();
  await expect(list(page).getByText('Enter a name for the item.', { exact: true })).toBeVisible(); // ux.md AC-J7.3
  await page.keyboard.press('Escape');
  await expect(editName(page)).toHaveCount(0); // ux.md J7.3 "the row is restored"
  await expect(row(page, 'Eggs')).toHaveCount(1); // ux.md AC-J7.3 "Eggs unchanged"
  await expect(row(page, 'Eggs')).toContainText('5 days left');
  await expect(items(page)).toHaveCount(2);

  await t.close(); // AC-J23
});
