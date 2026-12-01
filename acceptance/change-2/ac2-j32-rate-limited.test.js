// ux.md AC-J32 Rate limited (journey J32; state "Rate limited"; Rule S1). design.md Rules 106, 111, ADR-0012, Conflict C7.
// The limit is read from the server's exported constants (design.md C7), falling back to ADR-0012's numbers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, nameField, dateField, statusRegion, addButton, plusDays,
  setClock, lookupRequests,
} from './helpers.js';
import {
  typedLookup, addOnScan, retryLookupButton, filledButtons, shown, foundVisible, addedAnnounced, addedToast, backToList,
  listRow, perUserLookupLimit, checkHeading,
} from './a2-extra.js';

// ux.md copy row 24 / state "Rate limited".
const RATE_LIMITED = 'Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.';
// ux.md setup table: both Found.
const CODES = [['5449000000996', 'Coca-Cola Original'], ['96385074', 'Mints']];

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

test('after the per-user number of lookups the next one shows the Rate limited text, no retry button, focus on Name, and a typed name with a date is added', TEST_OPTS, async () => {
  const { limit, windowMs, source } = await perUserLookupLimit();
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'ana-j32@test.local');
  await toScan(page);

  // "Make lookups until the server answers 429 (limit read from server config)" (ux.md AC-J32; design.md C7).
  for (let i = 0; i < limit; i += 1) {
    const [digits, name] = CODES[i % 2];
    const res = await typedLookup(page, digits);
    assert.equal(res.status(), 200, `lookup ${i + 1} of ${limit} (${source}) answers 200 (design.md API)`);
    await expect(shown(page, foundVisible(name))).toBeVisible(); // ux.md copy row 21
  }
  const over = await typedLookup(page, '8000000000002'); // a valid code (ux.md B1); never reaches the fixture when limited
  assert.equal(over.status(), 429, `lookup ${limit + 1} answers 429 (design.md Rule 111, ${source})`);
  assert.equal((await over.json()).error.code, 'rate_limited'); // design.md API table
  assert.equal(lookupRequests(t).length, limit + 1, 'one POST per Look up press');

  // ux.md state "Rate limited": exact text, announced, no "Try the lookup again", focus Name.
  await expect(shown(page, RATE_LIMITED)).toBeVisible(); // ux.md copy row 24
  await expect(statusRegion(page)).toHaveText(RATE_LIMITED); // ux.md state table "same text"
  await expect(retryLookupButton(page)).toHaveCount(0); // ux.md state table "(Try the lookup again not shown)"
  await expect(nameField(page)).toBeFocused(); // ux.md state table Focus "Name"; J32
  await expect(nameField(page)).toHaveValue(''); // design.md Rule 124: new digits clear Name; nothing was found
  await expect(checkHeading(page)).toBeVisible(); // ux.md Screen item 7 "hidden until a lookup ends, any outcome"
  await expect(shown(page, 'Barcode: 8000000000002')).toBeVisible(); // ux.md copy row 20
  assert.deepEqual(await filledButtons(page), ['Add item'], 'ux.md Rule S1: Rate limited has "Add item" as the only filled button');

  // ux.md J32 "typing and adding still work".
  await nameField(page).fill('Beans');
  const added = await addOnScan(page, 4);
  assert.equal(added.status(), 201); // change-1 design.md API POST /api/items
  await expect(statusRegion(page)).toHaveText(addedAnnounced('Beans', '4 days left')); // ux.md state Added, copy row 26
  await expect(shown(page, addedToast('Beans'))).toBeVisible(); // ux.md copy row 26 toast

  // ux.md J32 "After 1 minute the next scan or Look up works again; there is no countdown".
  await expect(page.getByRole('main').getByText(/\b\d+ seconds?\b/)).toHaveCount(0); // no countdown text
  await setClock(app, { advanceMs: windowMs }); // design.md Rule 111 window on the injected clock (/__test/clock, Testability)
  const again = await typedLookup(page, '5449000000996');
  assert.equal(again.status(), 200, 'the window passed: lookups work again (ux.md J32)');
  await expect(shown(page, foundVisible('Coca-Cola Original'))).toBeVisible();

  await backToList(page).click();
  await expect(listRow(page, 'Beans')).toHaveCount(1); // the typed add was saved
  await t.close(); // AC-J23 / AC-J38 own origin
});

test('a 429 Rate limited lookup keeps the typed name path available when pressed with Enter in the field', TEST_OPTS, async () => {
  // Same journey with a fresh user, the keyboard path (ux.md J25.1 "Enter in the field submits") and +N date typing.
  const { limit } = await perUserLookupLimit();
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'bo-j32@test.local', 'Bo');
  await toScan(page);
  for (let i = 0; i < limit; i += 1) {
    const res = await typedLookup(page, '5449000000996', { press: 'Enter' });
    assert.equal(res.status(), 200, `lookup ${i + 1} answers 200`);
    await expect(dateField(page)).toBeFocused(); // ux.md state Found: focus Expiry date
  }
  const over = await typedLookup(page, '96385074', { press: 'Enter' });
  assert.equal(over.status(), 429);
  await expect(shown(page, RATE_LIMITED)).toBeVisible();
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveValue(''); // design.md Rule 124: different digits clear Name
  await page.keyboard.type('Mints');
  await dateField(page).fill(plusDays(2));
  await addButton(page).click();
  await expect(statusRegion(page)).toHaveText(addedAnnounced('Mints', '2 days left'));
  await t.close();
});
