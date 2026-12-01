// ux.md AC-J8 Missing name or date (SC8).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, openPage, expect, TEST_OPTS, COPY, plus, items, row, nameField, dateField, addButton } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

/** "Directly under its field": the error's top is at or below the field's bottom and they overlap horizontally. */
async function expectDirectlyUnder(error, field) {
  const e = await error.boundingBox();
  const f = await field.boundingBox();
  assert.ok(e && f, 'error and field must both be rendered');
  assert.ok(e.y >= f.y + f.height - 1, `error top ${e.y} must be under field bottom ${f.y + f.height}`);
  assert.ok(e.x < f.x + f.width && e.x + e.width > f.x, 'error must overlap its field horizontally');
}

/** Not inside a live region: no aria-live, role=alert or role=status on it or any ancestor. */
async function expectNotInLiveRegion(error) {
  const inLive = await error.evaluate((el) => Boolean(el.closest('[aria-live], [role="alert"], [role="status"], [role="log"], output')));
  assert.equal(inLive, false);
}

async function describedByIds(field) {
  return ((await field.getAttribute('aria-describedby')) ?? '').split(/\s+/).filter(Boolean);
}

test('submitting without a name or date adds nothing, shows each linked error under its field, focuses the first invalid field, and clears errors once fixed', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    const nameError = page.getByText(COPY.nameError, { exact: true });
    const dateError = page.getByText(COPY.dateError, { exact: true });

    // 1. Both empty.
    await addButton(page).click();
    await expect(nameError).toBeVisible();
    await expect(dateError).toBeVisible();
    await expectDirectlyUnder(nameError, nameField(page));
    await expectDirectlyUnder(dateError, dateField(page));
    await expect(items(page)).toHaveCount(0);
    await expect(nameField(page)).toBeFocused();
    await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');

    // 2. Accessible descriptions; errors not live.
    await expect(nameField(page)).toHaveAccessibleDescription(COPY.nameError);
    await expect(dateField(page)).toHaveAccessibleDescription(COPY.dateError);
    await expectNotInLiveRegion(nameError);
    await expectNotInLiveRegion(dateError);
    const nameErrorId = await nameError.getAttribute('id');
    const dateErrorId = await dateError.getAttribute('id');
    assert.ok(nameErrorId && dateErrorId, 'error elements carry ids for aria-describedby');

    // 3. Name only.
    await nameField(page).fill('Milk');
    await addButton(page).click();
    await expect(dateError).toBeVisible();
    await expect(nameError).toBeHidden();
    await expect(items(page)).toHaveCount(0);
    await expect(nameField(page)).toHaveValue('Milk');
    await expect(nameField(page)).not.toHaveAttribute('aria-invalid');
    assert.ok(!(await describedByIds(nameField(page))).includes(nameErrorId));

    // 4. Whitespace-only name with a date.
    await nameField(page).clear();
    await nameField(page).fill('   ');
    await dateField(page).fill(plus(3));
    await addButton(page).click();
    await expect(nameError).toBeVisible();
    await expect(items(page)).toHaveCount(0);

    // 5. Fixed.
    await nameField(page).fill('Milk');
    await addButton(page).click();
    await expect(nameError).toBeHidden();
    await expect(dateError).toBeHidden();
    await expect(nameField(page)).not.toHaveAttribute('aria-invalid');
    await expect(dateField(page)).not.toHaveAttribute('aria-invalid');
    const ids = [...(await describedByIds(nameField(page))), ...(await describedByIds(dateField(page)))];
    assert.ok(!ids.includes(nameErrorId) && !ids.includes(dateErrorId), `aria-describedby still references an error: ${ids}`);
    await expect(items(page)).toHaveCount(1);
    await expect(row(page, 'Milk')).toHaveCount(1);
  } finally {
    await context.close();
  }
});
