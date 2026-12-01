// ux.md AC-J5 Expired items (SC5).
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, expect, TEST_OPTS, add, items, row, badge } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('an expired item sits at the top with an exact "Expired" badge and unexpired items have none', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    await add(page, 'Yogurt', 6);
    await add(page, 'Cheese', 2);
    await add(page, 'Ham', -2);
    const first = items(page).first();
    await expect(first).toContainText('Ham');
    await expect(badge(first, 'Expired')).toHaveCount(1);
    await expect(row(page, 'Cheese')).toHaveCount(1);
    await expect(badge(row(page, 'Cheese'), 'Expired')).toHaveCount(0);
    await expect(row(page, 'Yogurt')).toHaveCount(1);
    await expect(badge(row(page, 'Yogurt'), 'Expired')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
