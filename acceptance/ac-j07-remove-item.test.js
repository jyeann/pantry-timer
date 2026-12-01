// ux.md AC-J7 Remove an item (SC7). Step 7 (screen reader hearing) is manual.
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, expect, TEST_OPTS, COPY, add, items, row, removeButton, nameField, statusRegion } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('removing a row deletes it at once, announces it and moves focus to the next row, the previous row, or Name when empty', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    // 1.
    await add(page, 'Milk', 3);
    await add(page, 'Bread', 1);
    // 2.
    await removeButton(page, 'Bread').click();
    await expect(row(page, 'Bread')).toHaveCount(0);
    await expect(items(page)).toHaveCount(1);
    await expect(row(page, 'Milk')).toHaveCount(1);
    await expect(statusRegion(page)).toContainText('Removed Bread.');
    // 3.
    await expect(removeButton(page, 'Milk')).toBeFocused();
    // 4.
    await removeButton(page, 'Milk').click();
    await expect(items(page)).toHaveCount(0);
    await expect(page.getByText(COPY.empty, { exact: true })).toBeVisible();
    await expect(nameField(page)).toBeFocused();
    // 5. Last row removed: focus goes to the previous row.
    await add(page, 'A', 1);
    await add(page, 'B', 2);
    await add(page, 'C', 3);
    await removeButton(page, 'C').click();
    await expect(removeButton(page, 'B')).toBeFocused();
    // 6. First row removed: focus goes to the next row.
    await removeButton(page, 'A').click();
    await expect(removeButton(page, 'B')).toBeFocused();
  } finally {
    await context.close();
  }
});
