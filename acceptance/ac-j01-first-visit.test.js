// ux.md AC-J1 First visit (SC1, SC12).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, openPage, expect, TEST_OPTS, COPY, nameField, dateField, addButton } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

test('first visit shows heading, empty message, add form and storage note with no login or dialog, and the first Tab lands on Name', TEST_OPTS, async () => {
  const { context, page } = await openPage(env); // 1. Go to the page.
  try {
    // 2. Heading level 1 "Pantry Timer".
    await expect(page.getByRole('heading', { level: 1, name: 'Pantry Timer', exact: true })).toBeVisible();
    // 3. Empty message.
    await expect(page.getByText(COPY.empty, { exact: true })).toBeVisible();
    // 4. Textbox "Name", field "Expiry date", button "Add item".
    await expect(nameField(page)).toBeVisible();
    await expect(dateField(page)).toBeVisible();
    await expect(addButton(page)).toBeVisible();
    // 5. No dialog, no login / sign-up / cookie text.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const visibleText = await page.locator('body').innerText();
    assert.doesNotMatch(visibleText, /log in|sign in|sign up|cookie/i);
    // 6. Storage note.
    await expect(page.getByText(COPY.storageNote, { exact: true })).toBeVisible();
    // 7. Tab once: Name focused.
    await page.keyboard.press('Tab');
    await expect(nameField(page)).toBeFocused();
  } finally {
    await context.close();
  }
});
