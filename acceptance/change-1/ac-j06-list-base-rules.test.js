// ux.md AC-J6 (SC6): base AC-J2 to AC-J8 re-run on /app (each row also shows "Added by Ana"),
// then the J6b remove-with-Undo checks (20 s window, Ctrl+Z, focus and hover pause).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, add, apiSignup, useSession, requestsMatching, nameField, dateField, addButton, statusRegion } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const EMPTY = 'Nothing here yet. Add an item above with its expiry date to see what to eat first.'; // ux.md J2.3, base copy
const NAME_ERROR = 'Enter a name for the item.'; // ux.md "Base strings kept verbatim"
const DATE_ERROR = 'Choose an expiry date.'; // ux.md "Base strings kept verbatim"

// ---- local selectors (helper requests: list/items/row/expectNames/removeButton are not in helpers.js) ----
/** The `ul` under h2 "What to eat first" (ux.md J6a outline; base ux.md setup). */
const list = (page) => page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]');
const items = (page) => list(page).getByRole('listitem');
const row = (page, name) => items(page).filter({ has: page.getByText(name, { exact: true }) });
const badge = (rowLocator, text) => rowLocator.getByText(text, { exact: true });
const removeButton = (page, name) => page.getByRole('button', { name: `Remove ${name}`, exact: true });
const undoButton = (page) => page.getByRole('button', { name: 'Undo', exact: true });
/** The innermost element holding both the toast text and its Undo button (ux.md J6b.2 "Removed <name>." with "Undo"). */
const toast = (page, name) => page.locator('*').filter({ has: undoButton(page), hasText: `Removed ${name}.` }).last();
/** Field error text, not the error-summary link that may repeat it (design.md Rule 80) and not the status region. */
const fieldError = (page, text) => page.getByText(text, { exact: true }).and(page.locator(':not(a):not([role="status"])')).first();

async function expectNames(page, names) {
  await expect(items(page)).toHaveCount(names.length);
  for (let i = 0; i < names.length; i += 1) {
    await expect(items(page).nth(i).getByText(names[i], { exact: true })).toHaveCount(1);
  }
}
/** ux.md AC-J6: "each row also contains 'Added by Ana'". */
async function expectAddedByAna(page) {
  const n = await items(page).count();
  for (let i = 0; i < n; i += 1) await expect(items(page).nth(i)).toContainText('Added by Ana');
}

let seq = 0;
/** A fresh account per check (unique email) with display name Ana, signed in on /app. */
async function openApp(options) {
  seq += 1;
  const client = await apiSignup(app, { email: `ana-j6-${seq}@test.local`, password: PASSWORD, displayName: 'Ana' });
  const t = await newPage(app, options);
  await useSession(t, client);
  await t.page.goto('/app');
  await expect(t.page.getByRole('heading', { level: 1, name: "Ana's household", exact: true })).toBeVisible(); // ux.md J2.3
  return t;
}

// ---------------- base AC-J2 to AC-J8 on /app ----------------

test('base AC-J2: adding Milk shows one row with phrase, locale date and "Added by Ana", clears and refocuses Name, announces; Enter also adds', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  await add(page, 'Milk', 3);
  await expect(items(page)).toHaveCount(1);
  const milk = items(page).first();
  await expect(milk).toContainText('Milk');
  await expect(milk).toContainText('3 days left'); // base ux.md AC-J2.2
  await expect(milk).toContainText('Expiry date: 6/18/2026'); // base ux.md AC-J2.2 (en-US date for +3)
  await expect(nameField(page)).toHaveValue('');
  await expect(nameField(page)).toBeFocused(); // base AC-J2.3, ux.md "Focus after add: Name"
  await expect(dateField(page)).toHaveValue('');
  await expect(page.getByText(EMPTY, { exact: true })).toBeHidden(); // base AC-J2.5
  await expect(statusRegion(page)).toContainText('Added Milk, 3 days left.'); // base AC-J2.6, ux.md J6a
  await nameField(page).fill('Rice');
  await dateField(page).fill(plusDays(10));
  await dateField(page).press('Enter');
  await expect(row(page, 'Rice')).toHaveCount(1); // base AC-J2.7
  await expectAddedByAna(page);
  await t.close(); // AC-J23
});

test('base AC-J3: rows are sorted soonest first', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  await add(page, 'Rice', 10);
  await add(page, 'Bread', 1);
  await add(page, 'Eggs', 5);
  await expectNames(page, ['Bread', 'Eggs', 'Rice']); // base AC-J3.2
  await expectAddedByAna(page);
  await t.close(); // AC-J23
});

test('base AC-J4: time left is shown in words', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  await add(page, 'A', 0);
  await add(page, 'B', 1);
  await add(page, 'C', 4);
  await add(page, 'D', -2);
  await expect(row(page, 'A')).toContainText('expires today'); // base AC-J4.2
  await expect(row(page, 'B')).toContainText('1 day left');
  await expect(row(page, 'C')).toContainText('4 days left');
  await expect(row(page, 'D')).toContainText('expired 2 days ago');
  await add(page, 'E', -1);
  await expect(row(page, 'E')).toContainText('expired 1 day ago'); // base AC-J4.3
  await expectAddedByAna(page);
  await t.close(); // AC-J23
});

test('base AC-J5: an expired item comes first with an exact "Expired" badge; others have none', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  await add(page, 'Yogurt', 6);
  await add(page, 'Cheese', 2);
  await add(page, 'Ham', -2);
  const first = items(page).first();
  await expect(first).toContainText('Ham'); // base AC-J5.2
  await expect(badge(first, 'Expired')).toHaveCount(1);
  await expect(badge(row(page, 'Cheese'), 'Expired')).toHaveCount(0); // base AC-J5.3
  await expect(badge(row(page, 'Yogurt'), 'Expired')).toHaveCount(0);
  await expectAddedByAna(page);
  await t.close(); // AC-J23
});

test('base AC-J6: "Eat first" marks items with 3 days or fewer (default window)', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  await add(page, 'Ham', -2);
  await add(page, 'Soup', 0);
  await add(page, 'Beans', 3);
  await add(page, 'Oats', 4);
  await add(page, 'Pasta', 30);
  for (const name of ['Ham', 'Soup', 'Beans']) await expect(badge(row(page, name), 'Eat first')).toHaveCount(1); // base AC-J6.2
  for (const name of ['Oats', 'Pasta']) await expect(badge(row(page, name), 'Eat first')).toHaveCount(0); // base AC-J6.3
  await expectAddedByAna(page);
  await t.close(); // AC-J23
});

test('base AC-J7: removing a row hides it at once, announces it and moves focus to the next row, the previous row, or Name when empty', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  await add(page, 'Milk', 3);
  await add(page, 'Bread', 1);
  await expectAddedByAna(page);
  await removeButton(page, 'Bread').click();
  await expect(row(page, 'Bread')).toHaveCount(0); // base AC-J7.2
  await expect(items(page)).toHaveCount(1);
  await expect(row(page, 'Milk')).toHaveCount(1);
  await expect(statusRegion(page)).toContainText('Removed Bread.');
  await expect(removeButton(page, 'Milk')).toBeFocused(); // base AC-J7.3
  await removeButton(page, 'Milk').click();
  await expect(items(page)).toHaveCount(0); // base AC-J7.4
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(nameField(page)).toBeFocused();
  await add(page, 'A', 1);
  await add(page, 'B', 2);
  await add(page, 'C', 3);
  await removeButton(page, 'C').click();
  await expect(removeButton(page, 'B')).toBeFocused(); // base AC-J7.5
  await removeButton(page, 'A').click();
  await expect(removeButton(page, 'B')).toBeFocused(); // base AC-J7.6
  await t.close(); // AC-J23
});

/** "Directly under its field" (base AC-J8.1): error top at or below field bottom, overlapping horizontally. */
async function expectDirectlyUnder(error, field) {
  const e = await error.boundingBox();
  const f = await field.boundingBox();
  assert.ok(e && f, 'error and field must both be rendered');
  assert.ok(e.y >= f.y + f.height - 1, `error top ${e.y} must be under field bottom ${f.y + f.height}`);
  assert.ok(e.x < f.x + f.width && e.x + e.width > f.x, 'error must overlap its field horizontally');
}
async function expectNotInLiveRegion(error) {
  const inLive = await error.evaluate((el) => Boolean(el.closest('[aria-live], [role="alert"], [role="status"], [role="log"], output')));
  assert.equal(inLive, false, 'a field error is not a live region (ux.md "Field errors ... are not a live region")');
}
async function describedByIds(field) {
  return ((await field.getAttribute('aria-describedby')) ?? '').split(/\s+/).filter(Boolean);
}

test('base AC-J8: a missing name or date adds nothing, shows each linked error under its field, focuses the first invalid field, and clears once fixed', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;
  const nameError = fieldError(page, NAME_ERROR);
  const dateError = fieldError(page, DATE_ERROR);

  // base AC-J8.1
  await addButton(page).click();
  await expect(nameError).toBeVisible();
  await expect(dateError).toBeVisible();
  await expectDirectlyUnder(nameError, nameField(page));
  await expectDirectlyUnder(dateError, dateField(page));
  await expect(items(page)).toHaveCount(0);
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
  // base AC-J8.2
  await expect(nameField(page)).toHaveAccessibleDescription(NAME_ERROR);
  await expect(dateField(page)).toHaveAccessibleDescription(DATE_ERROR);
  await expectNotInLiveRegion(nameError);
  await expectNotInLiveRegion(dateError);
  const nameErrorId = await nameError.getAttribute('id');
  const dateErrorId = await dateError.getAttribute('id');
  assert.ok(nameErrorId && dateErrorId, 'error elements carry ids for aria-describedby');
  // base AC-J8.3
  await nameField(page).fill('Milk');
  await addButton(page).click();
  await expect(dateError).toBeVisible();
  await expect(nameError).toBeHidden();
  await expect(items(page)).toHaveCount(0);
  await expect(nameField(page)).toHaveValue('Milk');
  await expect(nameField(page)).not.toHaveAttribute('aria-invalid');
  assert.ok(!(await describedByIds(nameField(page))).includes(nameErrorId));
  // base AC-J8.4
  await nameField(page).clear();
  await nameField(page).fill('   ');
  await dateField(page).fill(plusDays(3));
  await addButton(page).click();
  await expect(nameError).toBeVisible();
  await expect(items(page)).toHaveCount(0);
  // base AC-J8.5
  await nameField(page).fill('Milk');
  await addButton(page).click();
  await expect(nameError).toBeHidden();
  await expect(dateError).toBeHidden();
  await expect(nameField(page)).not.toHaveAttribute('aria-invalid');
  await expect(dateField(page)).not.toHaveAttribute('aria-invalid');
  const ids = [...(await describedByIds(nameField(page))), ...(await describedByIds(dateField(page)))];
  assert.ok(!ids.includes(nameErrorId) && !ids.includes(dateErrorId), `aria-describedby still references an error: ${ids}`);
  await expect(items(page)).toHaveCount(1);
  await expect(row(page, 'Milk')).toHaveCount(1);
  await expectAddedByAna(page);
  await t.close(); // AC-J23
});

// ---------------- AC-J6 steps 1 to 5 (J6b Remove with Undo) ----------------

test('remove shows an Undo toast after the list, Undo restores the row, the DELETE is sent only after 20 s, markup stays literal, and focus or typing keeps the window open', TEST_OPTS, async () => {
  const t = await openApp();
  const { page } = t;

  // 1. Remove Bread: toast, status, focus on Remove Milk; Tab reaches Undo.
  await add(page, 'Milk', 3);
  await add(page, 'Bread', 1);
  await removeButton(page, 'Bread').click();
  await expect(row(page, 'Bread')).toHaveCount(0); // ux.md J6b.1 "disappears at once"
  await expect(toast(page, 'Bread')).toBeVisible(); // ux.md AC-J6.1 visible "Removed Bread."
  await expect(undoButton(page)).toBeVisible(); // ux.md AC-J6.1
  await expect(statusRegion(page)).toHaveText('Removed Bread. Press Ctrl+Z to undo.'); // ux.md AC-J6.1
  await expect(removeButton(page, 'Milk')).toBeFocused(); // ux.md AC-J6.1
  await page.keyboard.press('Tab');
  await expect(undoButton(page)).toBeFocused(); // ux.md AC-J6.1 (right after the list)

  // 2. Undo: Bread, Milk; "Restored Bread."; focus on Remove Bread.
  await undoButton(page).click();
  await expectNames(page, ['Bread', 'Milk']); // ux.md AC-J6.2
  await expect(statusRegion(page)).toHaveText('Restored Bread.'); // ux.md AC-J6.2
  await expect(removeButton(page, 'Bread')).toBeFocused(); // ux.md AC-J6.2
  await expectAddedByAna(page); // ux.md J6b.4 "with its original id and Added by"

  // 3. Remove Bread, focus body, runFor(20000): no Undo, one DELETE; reload: no Bread.
  await removeButton(page, 'Bread').click();
  await expect(undoButton(page)).toBeVisible();
  await page.mouse.move(0, 0); // keep the pointer off the toast (hover pauses the timer, ux.md J6b.3)
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.clock.runFor(20000); // ux.md AC-J6.3
  await expect(undoButton(page)).toHaveCount(0); // ux.md AC-J6.3
  await expect.poll(() => requestsMatching(t, 'DELETE', /^\/api\/items\/[^/?]+$/).length).toBe(1); // ux.md AC-J6.3
  await page.reload();
  await expect(row(page, 'Milk')).toHaveCount(1);
  await expect(row(page, 'Bread')).toHaveCount(0); // ux.md AC-J6.3

  // 4. Markup in a name is shown literally.
  await add(page, '<b>x</b>', 5);
  await expect(row(page, '<b>x</b>')).toHaveCount(1); // ux.md AC-J6.4
  await expect(list(page).locator('b')).toHaveCount(0); // ux.md AC-J6.4 "no b element"

  // 5. Remove Milk; focused toast pauses; typing in Name restarts; Ctrl+Z in a text field is ignored.
  await removeButton(page, 'Milk').click();
  await undoButton(page).focus();
  await page.clock.runFor(20000);
  await expect(undoButton(page)).toBeVisible(); // ux.md AC-J6.5 (paused while focused)
  await page.keyboard.press('Shift+Tab'); // focus leaves the toast
  await nameField(page).focus();
  await page.keyboard.type('a');
  await page.keyboard.press('Control+z'); // ux.md J6b.3: ignored while focus is in a text field
  await expect(row(page, 'Milk')).toHaveCount(0); // ux.md AC-J6.5 "Milk not restored"
  await page.clock.runFor(19000);
  await expect(undoButton(page)).toBeVisible(); // ux.md AC-J6.5 (restarted on keypress)

  await t.close(); // AC-J23
});

test('Ctrl+Z with focus on a button restores the removal, and hovering the toast pauses the 20 s window until the pointer moves away', TEST_OPTS, async () => {
  // ux.md J6b.3 (Ctrl+Z when focus is not in a text field; pause while hovered; restart on pointer move), AC-J21.4.
  const t = await openApp();
  const { page } = t;
  await add(page, 'Milk', 3);
  await add(page, 'Bread', 1);

  await removeButton(page, 'Bread').click();
  await expect(removeButton(page, 'Milk')).toBeFocused();
  await page.keyboard.press('Control+z');
  await expectNames(page, ['Bread', 'Milk']); // ux.md J6b.4
  await expect(statusRegion(page)).toHaveText('Restored Bread.'); // ux.md J6b.4

  await removeButton(page, 'Bread').click();
  await toast(page, 'Bread').hover();
  await page.clock.runFor(20000);
  await expect(undoButton(page)).toBeVisible(); // ux.md J6b.3 "pauses while ... hovered"
  assert.equal(requestsMatching(t, 'DELETE', /^\/api\/items\/[^/?]+$/).length, 0, 'no DELETE while the toast is hovered');
  await page.mouse.move(0, 0); // pointer leaves the toast: the full 20 s restarts (design.md Rule 73)
  await page.clock.runFor(19000);
  await expect(undoButton(page)).toBeVisible();
  await page.clock.runFor(2000);
  await expect(undoButton(page)).toHaveCount(0); // ux.md J6b.5 "the toast goes away"
  await expect.poll(() => requestsMatching(t, 'DELETE', /^\/api\/items\/[^/?]+$/).length).toBe(1); // ux.md J6b.5

  await t.close(); // AC-J23
});

test('a pending removal is sent with the DELETE when the page is hidden (pagehide), and a reload shows the item gone', TEST_OPTS, async () => {
  // design.md Rule 103 (LEAD amendment): pagehide during the Undo window sends the pending DELETE (fetch keepalive + CSRF header).
  const t = await openApp();
  const { page } = t;
  await add(page, 'Milk', 3);
  await add(page, 'Bread', 1);
  // Bread's server id, read through the API with this context's session (design.md API GET /api/items).
  const listed = await page.request.get('/api/items');
  assert.equal(listed.status(), 200);
  const bread = (await listed.json()).items.find((i) => i.name === 'Bread');
  assert.ok(bread, 'Bread is on the server before removal');
  const breadDelete = new RegExp(`^/api/items/${bread.id}$`);

  await removeButton(page, 'Bread').click();
  await expect(row(page, 'Bread')).toHaveCount(0); // ux.md J6b.1
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // design.md Rule 103 (LEAD amendment)
  await expect.poll(() => requestsMatching(t, 'DELETE', breadDelete).length).toBe(1); // design.md Rule 103 (LEAD amendment)
  await page.reload();
  await expect(row(page, 'Milk')).toHaveCount(1);
  await expect(row(page, 'Bread')).toHaveCount(0); // design.md Rule 103 (LEAD amendment) "a reload shows the item gone"

  await t.close(); // AC-J23
});
