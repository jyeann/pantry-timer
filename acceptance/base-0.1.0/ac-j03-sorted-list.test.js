// ux.md AC-J3 Sorted list (SC3).
import { test, before, after } from 'node:test';
import { setup, teardown, openPage, TEST_OPTS, add, expectNames } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('items added as Rice, Bread, Eggs are listed soonest first as Bread, Eggs, Rice', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    await add(page, 'Rice', 10);
    await add(page, 'Bread', 1);
    await add(page, 'Eggs', 5);
    await expectNames(page, ['Bread', 'Eggs', 'Rice']);
  } finally {
    await context.close();
  }
});
