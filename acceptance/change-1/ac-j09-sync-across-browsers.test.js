// ux.md AC-J9 Sync across browsers (SC9; ux.md J9; design.md Rule 76).
import { test } from 'node:test';
import { startApp, newPage, useSession, twoMemberHousehold, add, nameField, statusRegion, expect, TEST_OPTS } from './helpers.js';

// Local: the change-1 helpers have no list selector (helper request). The `ul` under h2 "What to eat first" (ux.md J6a outline).
const listItems = (page) =>
  page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]').getByRole('listitem');
const row = (page, name) => listItems(page).filter({ has: page.getByText(name, { exact: true }) });

async function openSignedIn(app, client) {
  const t = await newPage(app);
  await useSession(t, client);
  await t.page.goto('/app');
  await expect(t.page.getByRole('heading', { level: 1, name: "Ana's household" })).toBeVisible();
  return t;
}

/** Records every non-empty text written to the role=status region (ux.md AC-J9.3 "changed at most once"). */
async function recordStatusWrites(page) {
  await page.evaluate(() => {
    const el = document.querySelector('[role="status"]');
    window.__statusWrites = [];
    new MutationObserver(() => {
      const s = el.textContent.trim();
      const w = window.__statusWrites;
      if (s && s !== w[w.length - 1]) w.push(s);
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });
}
const statusWrites = (page) => page.evaluate(() => window.__statusWrites.slice());

test('a new item from member A appears in B after one poll without moving focus, and B announces sync at most once per 30 s, batched', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // Setup: two contexts in one household (ux.md AC-J9 "AC-J10"), each with its own page.clock (newPage installs it).
  const { ana, sam } = await twoMemberHousehold(app);
  const A = await openSignedIn(app, ana);
  const B = await openSignedIn(app, sam);
  await nameField(B.page).focus();
  const focusedBefore = await B.page.evaluateHandle(() => document.activeElement);
  await recordStatusWrites(B.page);

  // 1. In A, add('Soup', +2).
  await add(A.page, 'Soup', 2);
  await expect(row(A.page, 'Soup')).toHaveCount(1);

  // 2. In B, without a reload, runFor(10000): listitem "Soup" with "Added by Ana", focus unchanged (ux.md J9 "every 10 seconds", "without moving focus").
  await B.page.clock.runFor(10000);
  await expect(row(B.page, 'Soup')).toHaveCount(1);
  await expect(row(B.page, 'Soup')).toContainText('Added by Ana');
  expect(await B.page.evaluate((el) => el === document.activeElement, focusedBefore)).toBe(true);
  await expect(nameField(B.page)).toBeFocused();

  // 3. In A, add 2 more items within 5 s. In B, runFor(30000): status changed at most once, with a batched "List updated: ...".
  const before = (await statusWrites(B.page)).length;
  await add(A.page, 'Bread', 1);
  await add(A.page, 'Rice', 10);
  await expect(listItems(A.page)).toHaveCount(3);
  await B.page.clock.runFor(30000);
  await expect(row(B.page, 'Rice')).toHaveCount(1);
  await expect(row(B.page, 'Bread')).toHaveCount(1);
  // ux.md J9 example "List updated: 2 items added by Sam." (here Ana added them; 3 if Soup was held for the same window).
  await expect(statusRegion(B.page)).toHaveText(/^List updated: [23] items added by Ana\.$/);
  const writes = (await statusWrites(B.page)).slice(before);
  expect(writes.length, `status writes in the 30 s window: ${JSON.stringify(writes)}`).toBeLessThanOrEqual(1);

  await A.close();
  await B.close();
});
