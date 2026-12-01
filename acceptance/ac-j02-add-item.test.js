// ux.md AC-J2 Add an item (SC2).
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, expect, TEST_OPTS, COPY, add, plus, items, row, nameField, dateField, statusRegion } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('adding Milk shows one row with its phrase and locale date, clears and refocuses the fields, and announces it; Enter in the date field also adds', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    // 1. add("Milk", +3).
    await add(page, 'Milk', 3);
    // 2. One listitem with "Milk", "3 days left", "Expiry date: 6/18/2026".
    await expect(items(page)).toHaveCount(1);
    const milk = items(page).first();
    await expect(milk).toContainText('Milk');
    await expect(milk).toContainText('3 days left');
    await expect(milk).toContainText('Expiry date: 6/18/2026'); // ux.md AC-J2 step 2 example for +3 in en-US
    // 3. Name is "" and focused.
    await expect(nameField(page)).toHaveValue('');
    await expect(nameField(page)).toBeFocused();
    // 4. Expiry date is "".
    await expect(dateField(page)).toHaveValue('');
    // 5. Empty message hidden.
    await expect(page.getByText(COPY.empty, { exact: true })).toBeHidden();
    // 6. Status announces the add.
    await expect(statusRegion(page)).toContainText('Added Milk, 3 days left.');
    // 7. Enter in the date field submits.
    await nameField(page).fill('Rice');
    await dateField(page).fill(plus(10));
    await dateField(page).press('Enter');
    await expect(row(page, 'Rice')).toHaveCount(1);
  } finally {
    await context.close();
  }
});
