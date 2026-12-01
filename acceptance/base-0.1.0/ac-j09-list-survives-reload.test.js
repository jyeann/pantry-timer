// ux.md AC-J9 List survives reload (SC9, SC12).
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, openAnotherPage, expect, TEST_OPTS, COPY, add, row, expectNames } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('the list keeps its items and order after a reload and after closing and reopening the page, with the storage note visible', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    // 1.
    await add(page, 'Rice', 10);
    await add(page, 'Bread', 1);
    await add(page, 'Eggs', 5);
    // 2.
    await page.reload();
    await expectNames(page, ['Bread', 'Eggs', 'Rice']);
    await expect(row(page, 'Bread')).toContainText('1 day left');
    await expect(row(page, 'Eggs')).toContainText('5 days left');
    await expect(row(page, 'Rice')).toContainText('10 days left');
    // 3.
    await page.close();
    const again = await openAnotherPage(env, context);
    await expectNames(again, ['Bread', 'Eggs', 'Rice']);
    // 4.
    await expect(again.getByText(COPY.storageNote, { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});
