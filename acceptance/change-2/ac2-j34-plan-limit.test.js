// ux.md AC-J34 Plan item limit (journey J34; states "Limit reached on open", "Limit hit on add"; Added with J13 suffix).
// change-1 ux.md J13 copy reused unchanged. design.md Rules 124, 126. Items are seeded through /__test/seed-items
// (change-1 test-notes.md "Seeding"); the person reaches every page by clicking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, seedItems, apiSignin, apiSignup, upgrade, plusDays,
  nameField, statusRegion,
} from './helpers.js';
import {
  typedFound, addOnScan, shown, alertWith, backToList, scanLink, listItems, barcodeField, startCameraButton,
  addedAnnounced, LIMIT_MSG, FAIR_USE_MSG, signInFromEntry, attribution, scanH1, undoButton, typedLookup, foundVisible,
} from './a2-extra.js';

const NAME = 'Coca-Cola Original'; // ux.md setup table 5449000000996

/** ux.md state "Limit reached on open": both scan sections hidden. */
async function expectScanSectionsHidden(page) {
  await expect(barcodeField(page)).toHaveCount(0); // ux.md AC-J34 "no Barcode number"
  await expect(startCameraButton(page)).toHaveCount(0); // ux.md AC-J34 "no Start camera"
  await expect(page.getByRole('heading', { name: 'Type the number', exact: true })).toHaveCount(0); // ux.md state table
  await expect(page.getByRole('heading', { name: 'Or use the camera', exact: true })).toHaveCount(0);
  await expect(attribution(page)).toBeVisible(); // ux.md J38 "on the scan page at all times"
}

test('at 29 items the counter and warning show, a scanned add reaches 30 with the J13 suffix, and reopening shows Limit reached on open', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const T = await newPage(app);
  const { page } = T;
  await signUpFromEntry(page, 'ana-j34@test.local');
  await seedItems(app, 'ana-j34@test.local', 29); // ux.md AC-J34 "Seed 29 items"
  await toScan(page);

  await expect(shown(page, '29 of 30 items (Free plan)')).toBeVisible(); // ux.md AC-J34; change-1 ux.md J13.1
  await expect(shown(page, '1 left on Free. Upgrade for unlimited items.')).toBeVisible(); // ux.md J34.1; change-1 J13.1 "from 25 ... counts down"

  await typedFound(page, '5449000000996', NAME);
  const res = await addOnScan(page, 3);
  assert.equal(res.status(), 201);
  // ux.md J34.4 "appends the J13 suffix before ' Press Ctrl+Z to undo.'"; change-1 ux.md J13.1 " You have reached 30 of 30."
  await expect(statusRegion(page)).toHaveText(addedAnnounced(NAME, '3 days left', ' You have reached 30 of 30.'));

  // ux.md AC-J34 "Click Back to the list, then Scan a barcode".
  await backToList(page).click();
  await expect(listItems(page)).toHaveCount(30);
  await expect(scanLink(page)).toBeVisible(); // ux.md J34.2 "Scan a barcode on /app stays visible"
  await toScan(page); // focus on the h1 (ux.md state "Limit reached on open": Focus h1)
  await expect(scanH1(page)).toBeFocused();
  await expect(shown(page, LIMIT_MSG)).toBeVisible(); // ux.md AC-J34 "the J13 message"
  await expect(page.getByRole('main').getByRole('link', { name: 'Upgrade to Household', exact: true })).toBeVisible(); // ux.md AC-J34
  await expect(shown(page, '30 of 30 items (Free plan)')).toBeVisible(); // ux.md Screen item 3 counter "as on /app"
  await expectScanSectionsHidden(page);
  await T.close();
});

test('when another request fills the list while a result is open, Add item shows the J13 message in an alert, adds nothing and focuses Name', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const T = await newPage(app);
  const { page } = T;
  await signUpFromEntry(page, 'bo-j34@test.local', 'Bo');
  await seedItems(app, 'bo-j34@test.local', 29);
  await toScan(page);
  await typedFound(page, '5449000000996', NAME); // "open a result"

  // ux.md AC-J34 "add one item through the API as another request".
  const other = await apiSignin(app, 'bo-j34@test.local');
  assert.equal((await other.post('/api/items', { name: 'Other', expiry: plusDays(5) })).status, 201);

  const res = await addOnScan(page, 3);
  assert.equal(res.status(), 403); // ux.md state "Limit hit on add: 403 limit_items"
  assert.equal((await res.json()).error.code, 'limit_items');
  await expect(alertWith(page, LIMIT_MSG)).toBeVisible(); // ux.md AC-J34 "J13 message in role=alert"
  await expect(nameField(page)).toBeFocused(); // ux.md state table Focus "Name"
  const items = await other.get('/api/items');
  assert.equal(items.body.household.itemCount, 30, 'still 30 items (ux.md AC-J34)');
  assert.equal(items.body.items.filter((i) => i.name === NAME).length, 0, 'nothing added');
  await T.close();
});

test('the 1,000 fair-use cap: Limit hit on add shows the change-1 fair-use text, and reopening shows it with the scan sections hidden', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const owner = await apiSignup(app, { email: 'cy-j34@test.local', displayName: 'Cy' });
  await upgrade(owner); // Household plan (change-1 ux.md J14)
  await seedItems(app, 'cy-j34@test.local', 999);
  const T = await newPage(app);
  const { page } = T;
  await signInFromEntry(page, 'cy-j34@test.local');
  await toScan(page);
  await expect(shown(page, '999 items (Household, up to 1,000)')).toBeVisible(); // ux.md Screen item 3; change-1 ux.md J14.3

  await typedFound(page, '5449000000996', NAME);
  assert.equal((await owner.post('/api/items', { name: 'Other', expiry: plusDays(5) })).status, 201); // fills to 1,000
  const res = await addOnScan(page, 3);
  assert.equal(res.status(), 403);
  assert.equal((await res.json()).error.code, 'limit_fair_use'); // ux.md state "Limit hit on add" 403 limit_fair_use
  await expect(alertWith(page, FAIR_USE_MSG)).toBeVisible(); // ux.md J34.3 "with its change 1 text"
  await expect(nameField(page)).toBeFocused();

  await backToList(page).click();
  await toScan(page);
  await expect(shown(page, FAIR_USE_MSG)).toBeVisible(); // ux.md state "Limit reached on open (or fair-use 1,000)"; design.md Rule 124
  await expectScanSectionsHidden(page);
  await T.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md), new checks ----------

test('F11: a 403 limit_items refusal refreshes the counter to 30 of 30', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const T = await newPage(app);
  const { page } = T;
  await signUpFromEntry(page, 'f11-j34@test.local', 'Fe');
  await seedItems(app, 'f11-j34@test.local', 29);
  await toScan(page);
  await expect(shown(page, '29 of 30 items (Free plan)')).toBeVisible();
  await typedFound(page, '5449000000996', NAME);
  const other = await apiSignin(app, 'f11-j34@test.local');
  assert.equal((await other.post('/api/items', { name: 'Other', expiry: plusDays(5) })).status, 201);
  const res = await addOnScan(page, 3);
  assert.equal(res.status(), 403);
  await expect(alertWith(page, LIMIT_MSG)).toBeVisible();
  await expect(shown(page, '30 of 30 items (Free plan)')).toBeVisible(); // review-round-1.md F11 "refreshes the counter (30 of 30 ...)"
  await expect(shown(page, '29 of 30 items (Free plan)')).toHaveCount(0);
  await T.close();
});

test('F11: a 403 limit_fair_use refusal refreshes the counter to 1,000', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const owner = await apiSignup(app, { email: 'f11b-j34@test.local', displayName: 'Fi' });
  await upgrade(owner);
  await seedItems(app, 'f11b-j34@test.local', 999);
  const T = await newPage(app);
  const { page } = T;
  await signInFromEntry(page, 'f11b-j34@test.local');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await owner.post('/api/items', { name: 'Other', expiry: plusDays(5) })).status, 201);
  assert.equal((await addOnScan(page, 3)).status(), 403);
  await expect(alertWith(page, FAIR_USE_MSG)).toBeVisible();
  // review-round-1.md F11 "(30 of 30 / 1,000)"; change-1 ux.md "N items (Household, up to 1,000)" (N's digit grouping is not fixed there).
  await expect(page.getByRole('main').getByText(/^1,?000 items \(Household, up to 1,000\)$/)).toBeVisible();
  await T.close();
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md), new checks ----------

test('G3: after a limit refusal at 30 of 30, a successful Undo clears the form alert and the counter reads 29 of 30; a new lookup also clears it', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const T = await newPage(app);
  const { page } = T;
  await signUpFromEntry(page, 'g3-j34@test.local', 'Ga');
  await seedItems(app, 'g3-j34@test.local', 29);
  await toScan(page);

  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 3)).status(), 201); // 30 of 30, Undo toast for this item
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 4)).status(), 403); // refused at the limit (change-1 Rule 68)
  await expect(alertWith(page, LIMIT_MSG)).toBeVisible();

  await undoButton(page).click(); // the 30th item is removed (review-round-1.md F3: newer form open, not refilled)
  await expect(statusRegion(page)).toHaveText(`Undone. ${NAME} is not in your list.`); // ux.md copy row 27
  await expect(shown(page, '29 of 30 items (Free plan)')).toBeVisible(); // review-round-2.md G3 "never contradicts the counter"
  await expect(alertWith(page, LIMIT_MSG)).toHaveCount(0); // review-round-2.md G3 "cleared ... when Undo succeeds"

  // review-round-2.md G3 "... and when a new lookup starts".
  assert.equal((await addOnScan(page, 4)).status(), 201); // 30 again
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 5)).status(), 403);
  await expect(alertWith(page, LIMIT_MSG)).toBeVisible();
  const res = await typedLookup(page, '96385074');
  assert.equal(res.status(), 200);
  await expect(shown(page, foundVisible('Mints'))).toBeVisible();
  await expect(alertWith(page, LIMIT_MSG)).toHaveCount(0);
  await T.close();
});
