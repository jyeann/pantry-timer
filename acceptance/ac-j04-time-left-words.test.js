// ux.md AC-J4 Time left in words (SC4).
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, expect, TEST_OPTS, add, row } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('each row shows its time left in words for today, tomorrow, four days ahead and one or two days ago', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    await add(page, 'A', 0);
    await add(page, 'B', 1);
    await add(page, 'C', 4);
    await add(page, 'D', -2);
    await expect(row(page, 'A')).toContainText('expires today');
    await expect(row(page, 'B')).toContainText('1 day left');
    await expect(row(page, 'C')).toContainText('4 days left');
    await expect(row(page, 'D')).toContainText('expired 2 days ago');
    await add(page, 'E', -1);
    await expect(row(page, 'E')).toContainText('expired 1 day ago');
  } finally {
    await context.close();
  }
});
