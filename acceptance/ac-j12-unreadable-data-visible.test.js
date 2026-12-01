// ux.md "Saved data unreadable" row (amended): the unreadable sentence is also visible text in p#unreadable.
// design.md Rule 15 (amended). Seeds storage with addInitScript (design.md Rule 29).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, openPage, expect, TEST_OPTS, COPY, add, row, items } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

/** Seed the key before page scripts run, and record #unreadable's hidden state at DOMContentLoaded. */
function seedCorrupt(value) {
  window.localStorage.setItem('pantry-timer', value);
  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('unreadable');
    window.__unreadableHiddenAtDCL = el ? el.hidden : null;
  });
}

const unreadable = (page) => page.locator('p#unreadable');

test('unreadable saved data shows the sentence as visible text above the empty message until the next successful add', TEST_OPTS, async () => {
  const { context, page } = await openPage(env, { initScript: { fn: seedCorrupt, arg: '{not json' } });
  try {
    // Shown at start, together with the empty message.
    await expect(unreadable(page)).toBeVisible();
    await expect(unreadable(page)).toHaveText(COPY.unreadable);
    await expect(page.getByText(COPY.empty, { exact: true })).toBeVisible();
    await expect(items(page)).toHaveCount(0);
    // Shown synchronously at start, not by the 250 ms status timer.
    assert.equal(await page.evaluate(() => window.__unreadableHiddenAtDCL), false);
    // Placed above the empty message.
    const above = await page.evaluate(() => {
      const p = document.getElementById('unreadable');
      const empty = [...document.querySelectorAll('body *')].find((el) => el.textContent.trim() === 'Nothing here yet. Add an item above with its expiry date to see what to eat first.' && el.children.length === 0);
      return Boolean(p && empty && (p.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    assert.ok(above, 'p#unreadable comes before the empty message');
    // Not a live region.
    const inLive = await unreadable(page).evaluate((el) => Boolean(el.closest('[aria-live], [role="alert"], [role="status"], [role="log"], output')));
    assert.equal(inLive, false);
    // The delayed status message stays as it was.
    await expect(page.getByRole('status')).toHaveText(COPY.unreadable);
    // Hidden again after the next successful add.
    await add(page, 'Milk', 3);
    await expect(row(page, 'Milk')).toHaveCount(1);
    await expect(unreadable(page)).toBeHidden();
    await expect(unreadable(page)).toHaveAttribute('hidden', '');
  } finally {
    await context.close();
  }
});

test('a clean first visit has p#unreadable in the page but hidden', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    await expect(page.getByText(COPY.empty, { exact: true })).toBeVisible();
    await expect(unreadable(page)).toHaveCount(1);
    await expect(unreadable(page)).toHaveAttribute('hidden', '');
    await page.waitForTimeout(600); // past the 250 ms status timer
    await expect(unreadable(page)).toBeHidden();
    await expect(page.getByText(COPY.unreadable, { exact: true })).toBeHidden();
  } finally {
    await context.close();
  }
});
