// ux.md AC-J8 (SC8): import a base-app localStorage list on the first sign-in in a browser.
import { test, before, after } from 'node:test';
import { startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, signup, signin, apiSignup, seedItems } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

/** The `ul` under h2 "What to eat first" (ux.md J6a outline) and its rows (helper request: not in helpers.js). */
const list = (page) => page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]');
const items = (page) => list(page).getByRole('listitem');
async function expectNames(page, names) {
  await expect(items(page)).toHaveCount(names.length);
  for (let i = 0; i < names.length; i += 1) {
    await expect(items(page).nth(i).getByText(names[i], { exact: true })).toHaveCount(1);
  }
}
/** Visible copy outside links and the role=status region; `exact: false` matches a sentence inside a longer paragraph. */
const shown = (page, text, exact = true) => page.getByText(text, { exact }).and(page.locator(':not(a):not([role="status"])')).first();

/**
 * Base-app list in localStorage key 'pantry-timer' (base src/storage.js STORAGE_KEY, format {version:1,nextId,items:[{id,name,expiry}]}),
 * written by addInitScript before any page script runs, only when the key is absent (so later navigations do not re-seed it).
 */
function baseListInitScript(entries) {
  const raw = JSON.stringify({
    version: 1,
    nextId: entries.length + 1,
    items: entries.map(([name, n], i) => ({ id: i + 1, name, expiry: plusDays(n) })),
  });
  return {
    fn: (value) => {
      try {
        if (window.localStorage.getItem('pantry-timer') === null) window.localStorage.setItem('pantry-timer', value);
      } catch { /* opaque origins (about:blank) have no localStorage */ }
    },
    arg: raw,
  };
}

test('after sign-up, a browser holding Milk +3 and Ham -1 is offered "Bring your saved list?" and "Import 2 items" adds Ham, Milk', TEST_OPTS, async () => {
  // 1. Seed the base localStorage list with Milk +3 and Ham -1 through addInitScript.
  const t = await newPage(app, { initScript: baseListInitScript([['Milk', 3], ['Ham', -1]]) });
  const { page } = t;

  // 2. signup: the panel and its body.
  await signup(page, 'ana-j8@test.local', PASSWORD, 'Ana');
  await expect(page.getByRole('heading', { level: 2, name: 'Bring your saved list?', exact: true })).toBeVisible(); // ux.md AC-J8.2
  await expect(shown(page, 'This browser has 2 items from the earlier Pantry Timer.', false)).toBeVisible(); // ux.md AC-J8.2
  await expect(page.getByRole('dialog')).toHaveCount(0); // ux.md J8.1 "a region, not a modal"

  // 3. Import 2 items: "Imported 2 items." and rows Ham, Milk.
  await page.getByRole('button', { name: 'Import 2 items', exact: true }).click();
  await expect(shown(page, 'Imported 2 items.')).toBeVisible(); // ux.md AC-J8.3
  await expectNames(page, ['Ham', 'Milk']); // ux.md AC-J8.3

  await t.close(); // AC-J23
});

test('with 29 server items and 2 local items the panel says "only 1 of these 2 fit" and offers "Import 1 item"', TEST_OPTS, async () => {
  // 4. 29 items on the server (seeded, test-notes.md "Seeding"), 2 in the browser; first sign-in in this browser.
  const email = 'cy-j8@test.local';
  await apiSignup(app, { email, password: PASSWORD, displayName: 'Cy' });
  await seedItems(app, email, 29);
  const t = await newPage(app, { initScript: baseListInitScript([['Milk', 3], ['Ham', -1]]) });
  const { page } = t;
  await signin(page, email, PASSWORD);
  await expect(page.getByRole('heading', { level: 2, name: 'Bring your saved list?', exact: true })).toBeVisible(); // ux.md J8.1
  await expect(shown(page, 'only 1 of these 2 fit', false)).toBeVisible(); // ux.md AC-J8.4
  await expect(page.getByRole('button', { name: 'Import 1 item', exact: true })).toBeVisible(); // ux.md AC-J8.4 (singular)

  await t.close(); // AC-J23
});
