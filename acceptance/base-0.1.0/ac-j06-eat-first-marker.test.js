// ux.md AC-J6 Eat first marker (SC6).
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, expect, TEST_OPTS, add, row, badge } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('items up to three days away, including expired ones, show "Eat first" and items four or more days away do not', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    await add(page, 'Ham', -2);
    await add(page, 'Soup', 0);
    await add(page, 'Beans', 3);
    await add(page, 'Oats', 4);
    await add(page, 'Pasta', 30);
    for (const name of ['Ham', 'Soup', 'Beans']) {
      await expect(row(page, name)).toHaveCount(1);
      await expect(badge(row(page, name), 'Eat first')).toHaveCount(1);
    }
    for (const name of ['Oats', 'Pasta']) {
      await expect(row(page, name)).toHaveCount(1);
      await expect(badge(row(page, name), 'Eat first')).toHaveCount(0);
    }
  } finally {
    await context.close();
  }
});
