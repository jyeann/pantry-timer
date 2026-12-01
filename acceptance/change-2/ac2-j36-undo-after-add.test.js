// ux.md AC-J36 Undo after a scanned add (journey J36; states "Added", "Undone", "Undo failed"; Rule S1).
// design.md Rule 125, ADR-0016 (POST at once; Undo sends DELETE at once; timeout, a second add and leaving send nothing),
// change-1 Rule 73 timing (20 s, Ctrl+Z only outside text fields).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, signUpFromEntry, toScan, nameField, dateField, addButton, statusRegion,
  plusDays, requestsMatching,
} from './helpers.js';
import {
  typedFound, addOnScan, shown, alertWith, backToList, listRow, undoButton, cancelButton, startCameraButton,
  barcodeField, lookUpButton, filledButtons, follows, addedToast, addedAnnounced, checkHeading, typedLookup,
  holdRequests, foundVisible, retryLookupButton,
} from './a2-extra.js';
import { LOOKUP_PATH } from './helpers.js';

const NAME = 'Coca-Cola Original'; // ux.md setup table 5449000000996
const UNDONE = `Undone. ${NAME} is not in your list.`; // ux.md copy row 27
const UNDO_FAILED = `Could not undo. ${NAME} is still in your list. Remove it from the list instead.`; // ux.md copy row 28
const deletesOf = (t, id) => requestsMatching(t, 'DELETE', new RegExp(`^/api/items/${id}$`));
const allDeletes = (t) => requestsMatching(t, 'DELETE', /^\/api\/items\//);

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

test('after a scanned add the toast offers Undo next after "Check and add"; Ctrl+Z on a button sends one DELETE and refills the form; Ctrl+Z in the field and the 20 s timeout send nothing', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'ana-j36@test.local');
  await toScan(page);

  await typedFound(page, '5449000000996', NAME);
  const first = await addOnScan(page, 3);
  assert.equal(first.status(), 201); // design.md Rule 125 "After a 201"
  const id1 = (await first.json()).item.id; // change-1 design.md API 201 {item, version, itemCount}

  // ux.md AC-J36: toast "Added Coca-Cola Original." with "Undo"; announcement; focus "Barcode number" (typed path, emptied).
  await expect(shown(page, addedToast(NAME))).toBeVisible(); // ux.md copy row 26
  await expect(undoButton(page)).toBeVisible();
  await expect(statusRegion(page)).toHaveText(addedAnnounced(NAME, '3 days left')); // ux.md state Added
  await expect(barcodeField(page)).toBeFocused(); // ux.md state Added focus "Barcode number" (cleared)
  await expect(barcodeField(page)).toHaveValue('');
  await expect(checkHeading(page)).toHaveCount(0); // ux.md state Added "Check and add hidden"
  // AMEND review-round-1.md F3: "Undo" is an outline button, so it is no longer filtered out of the filled-button count.
  assert.deepEqual(await filledButtons(page), ['Look up'], 'ux.md Rule S1 + review-round-1.md F3: "Look up" filled again after Added; Undo is outline');

  // ux.md AC-J36 "Undo next after the Check and add section in DOM order" (Screen item 8): among the page's controls in
  // DOM order, the one after "Cancel" (the last control of Check and add) is "Undo"; and by keyboard, Tab from
  // "Start camera" reaches "Undo" while Check and add is hidden (ux.md Tab order).
  const nextAfterCancel = await page.getByRole('main').evaluate((main) => {
    const controls = [...main.querySelectorAll('a[href], button, input, select, textarea')];
    const i = controls.findIndex((c) => c.textContent.trim() === 'Cancel');
    return i >= 0 && controls[i + 1] ? controls[i + 1].textContent.trim() : null;
  });
  assert.equal(nextAfterCancel, 'Undo', 'ux.md Screen item 8: Undo right after the "Check and add" section');
  await startCameraButton(page).focus();
  await page.keyboard.press('Tab');
  await expect(undoButton(page)).toBeFocused(); // ux.md J36.1 "the next Tab after it reaches Undo"

  // "Focus a button, press Control+Z": one DELETE for the new id; Undone state.
  await lookUpButton(page).focus();
  const del = page.waitForResponse((r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/api/items/${id1}`);
  await page.keyboard.press('Control+z');
  assert.equal((await del).status(), 204); // change-1 design.md API DELETE 204
  await expect(statusRegion(page)).toHaveText(UNDONE); // ux.md state Undone
  await expect(undoButton(page)).toHaveCount(0); // ux.md state Undone "toast gone"
  await expect(checkHeading(page)).toBeVisible(); // ux.md J36.3 "the form comes back filled"
  await expect(nameField(page)).toHaveValue(NAME);
  await expect(dateField(page)).toHaveValue(plusDays(3));
  await expect(dateField(page)).toBeFocused(); // ux.md state Undone focus Expiry date
  assert.deepEqual(await filledButtons(page), ['Add item'], 'ux.md Rule S1: Undone has "Add item" as the only filled button');
  assert.equal(deletesOf(t, id1).length, 1, 'exactly one DELETE for the new id');

  // "Add again; focus Barcode number; press Control+Z: nothing happens."
  const second = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/items');
  await addButton(page).click();
  assert.equal((await second).status(), 201);
  await expect(shown(page, addedToast(NAME))).toBeVisible();
  // AMEND review-round-2.md G4: Ctrl+Z in the EMPTY Barcode number field now undoes; in a NON-empty field it stays a
  // text edit, so the "nothing happens" check types digits first.
  await barcodeField(page).focus();
  await page.keyboard.type('5449');
  await page.keyboard.press('Control+z');
  await expect(undoButton(page)).toBeVisible(); // review-round-2.md G4 "In a non-empty Barcode number field ... it stays a text edit"
  await expect(statusRegion(page)).toHaveText(addedAnnounced(NAME, '3 days left'));
  assert.equal(allDeletes(t).length, 1, 'no DELETE from Ctrl+Z in a non-empty field');
  await barcodeField(page).fill('');

  // "runFor(20000) with focus on body: toast gone, no DELETE, the item is on /app."
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.clock.runFor(20000); // change-1 Rule 73: 20 s window
  await expect(undoButton(page)).toHaveCount(0);
  await expect(shown(page, addedToast(NAME))).toHaveCount(0);
  assert.equal(allDeletes(t).length, 1, 'the window ended without a DELETE (ux.md J36.4)');
  await backToList(page).click();
  await expect(listRow(page, NAME)).toHaveCount(1);
  await t.close();
});

test('pressing the Undo button removes only the newest add; a second add replaces the toast and the earlier item stays', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'bo-j36@test.local', 'Bo');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 3)).status(), 201);
  await typedFound(page, '96385074', 'Mints'); // ux.md setup table EAN-8
  const b = await addOnScan(page, 5);
  assert.equal(b.status(), 201);
  const idB = (await b.json()).item.id;

  await expect(shown(page, addedToast('Mints'))).toBeVisible(); // ux.md J36.4 "A second add replaces the toast"
  await expect(shown(page, addedToast(NAME))).toHaveCount(0);
  await expect(undoButton(page)).toHaveCount(1);
  assert.equal(allDeletes(t).length, 0, 'replacing the toast sends nothing (design.md Rule 125)');

  await undoButton(page).click();
  await expect(statusRegion(page)).toHaveText('Undone. Mints is not in your list.'); // ux.md copy row 27
  assert.equal(deletesOf(t, idB).length, 1);
  assert.equal(allDeletes(t).length, 1, 'only the newest item is deleted');
  await expect(nameField(page)).toHaveValue('Mints');
  await expect(dateField(page)).toBeFocused();

  await cancelButton(page).click(); // ux.md J29.4
  await backToList(page).click();
  await expect(listRow(page, NAME)).toHaveCount(1); // ux.md J36.4 "the earlier item stays"
  await expect(listRow(page, 'Mints')).toHaveCount(0);
  await t.close();
});

test('when the DELETE fails, "Could not undo..." shows in an alert, focus goes to "Back to the list", and the item stays', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'cy-j36@test.local', 'Cy');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 3)).status(), 201);
  await expect(undoButton(page)).toBeVisible();

  // ux.md AC-J36 "Make the DELETE fail (page.route 500)".
  await page.route('**/api/items/*', (route) => (route.request().method() === 'DELETE'
    ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"server_error"}}' })
    : route.fallback()));
  await undoButton(page).click();
  await expect(alertWith(page, UNDO_FAILED)).toBeVisible(); // ux.md state Undo failed, role=alert
  await expect(backToList(page)).toBeFocused(); // ux.md state table focus "Back to the list"
  await page.unroute('**/api/items/*');
  await backToList(page).click();
  await expect(listRow(page, NAME)).toHaveCount(1); // ux.md copy row 28 "still in your list"
  await t.close();
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md), new checks ----------

test('F3: while the Undo toast is visible, "Add item" is the only filled button in Found, Unknown and Lookup failed', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f3a-j36@test.local', 'Fe');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 3)).status(), 201);
  await expect(undoButton(page)).toBeVisible();

  // review-round-1.md F3 "Add item is the only filled button even while a toast is visible".
  await typedFound(page, '5449000000996', NAME); // Found (ux.md setup table)
  await expect(undoButton(page)).toBeVisible(); // the 20 s window is still open (page clock does not move)
  await expect.poll(() => filledButtons(page), { message: 'F3 Found + toast' }).toEqual(['Add item']);

  assert.equal((await typedLookup(page, '8000000000002')).status(), 200); // Unknown (ux.md setup table)
  await expect(shown(page, 'No product name found for 8000000000002. Type the name, then enter the expiry date.')).toBeVisible(); // ux.md copy row 22
  await expect(undoButton(page)).toBeVisible();
  await expect.poll(() => filledButtons(page), { message: 'F3 Unknown + toast' }).toEqual(['Add item']);

  await typedLookup(page, '5000000000012'); // Lookup failed (ux.md setup table)
  await expect(shown(page, 'Could not look up 5000000000012 just now. Type the name, then enter the expiry date.')).toBeVisible(); // ux.md copy row 23
  await expect(retryLookupButton(page)).toBeVisible();
  await expect(undoButton(page)).toBeVisible();
  await expect.poll(() => filledButtons(page), { message: 'F3 Lookup failed + toast' }).toEqual(['Add item']);
  await t.close();
});

test('F3: Undo while a newer result is open sends the DELETE and announces Undone, but keeps the new form and focus', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f3b-j36@test.local', 'Fi');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  const added = await addOnScan(page, 3);
  const id = (await added.json()).item.id;

  await typedFound(page, '96385074', 'Mints'); // a newer lookup, Check and add open again
  await dateField(page).fill(plusDays(5));
  await lookUpButton(page).focus(); // a button, so Ctrl+Z counts (change-1 Rule 73)
  await page.keyboard.press('Control+z');

  await expect(statusRegion(page)).toHaveText(UNDONE); // review-round-1.md F3 "Undone. <name> is not in your list. is announced"
  await expect.poll(() => deletesOf(t, id).length, { message: 'F3: the DELETE is still sent' }).toBe(1);
  await expect(nameField(page)).toHaveValue('Mints'); // F3 "the form is NOT refilled"
  await expect(dateField(page)).toHaveValue(plusDays(5));
  await expect(shown(page, 'Barcode: 96385074')).toBeVisible(); // ux.md copy row 20, the newer result stays
  await expect(lookUpButton(page)).toBeFocused(); // F3 "focus does not move"
  await expect(undoButton(page)).toHaveCount(0);

  await backToList(page).click();
  await expect(listRow(page, NAME)).toHaveCount(0);
  await t.close();
});

test('F3: Undo while a newer lookup is still running sends the DELETE but does not drop that lookup or refill the form', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f3c-j36@test.local', 'Fo');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  const added = await addOnScan(page, 3);
  const id = (await added.json()).item.id;

  const hold = await holdRequests(page, 'POST', LOOKUP_PATH);
  await barcodeField(page).fill('96385074');
  await lookUpButton(page).click();
  await hold.held;
  await expect(shown(page, 'Looking up 96385074...')).toBeVisible(); // ux.md copy row 19
  await lookUpButton(page).focus();
  await page.keyboard.press('Control+z');
  await expect(statusRegion(page)).toHaveText(UNDONE); // review-round-1.md F3
  await expect.poll(() => deletesOf(t, id).length).toBe(1);
  await expect(shown(page, 'Looking up 96385074...')).toBeVisible(); // F3 "the running lookup is NOT dropped"
  // F3 "the form is NOT refilled": Check and add was hidden after Added and stays hidden while this lookup runs
  // (review-round-1.md F1 "hidden ... before the first lookup"), so it must not reopen with the undone item.
  await expect(checkHeading(page)).toBeHidden();
  await expect(nameField(page)).toBeHidden();

  await hold.release();
  await expect(shown(page, foundVisible('Mints'))).toBeVisible(); // the lookup is answered (ux.md copy row 21)
  await expect(nameField(page)).toHaveValue('Mints');
  await t.close();
});

test('F4: a late Add answer announces Added and shows the toast but never drops a lookup typed after Add nor clears its number', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f4-j36@test.local', 'Fu');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  await dateField(page).fill(plusDays(3));

  const addHold = await holdRequests(page, 'POST', '/api/items');
  await addButton(page).click();
  await addHold.held;
  const lookupHold = await holdRequests(page, 'POST', LOOKUP_PATH);
  await barcodeField(page).fill('96385074');
  await lookUpButton(page).click();
  await lookupHold.held;

  await addHold.release();
  await expect(statusRegion(page)).toHaveText(addedAnnounced(NAME, '3 days left')); // review-round-1.md F4 "announces Added"
  await expect(shown(page, addedToast(NAME))).toBeVisible(); // F4 "shows the toast"
  await expect(barcodeField(page)).toHaveValue('96385074'); // F4 "never clears the Barcode number field they typed then"
  await expect(shown(page, 'Looking up 96385074...')).toBeVisible(); // F4 "leaves the new lookup alone" (ux.md copy row 19)

  await lookupHold.release();
  await expect(shown(page, foundVisible('Mints'))).toBeVisible(); // the new lookup is answered
  await expect(nameField(page)).toHaveValue('Mints');
  await backToList(page).click();
  await expect(listRow(page, NAME)).toHaveCount(1);
  await t.close();
});

test('F11: the Undo button is described by the toast text', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f11-j36@test.local', 'Fy');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 3)).status(), 201);
  await expect(undoButton(page)).toHaveAttribute('aria-describedby', 'toast-text'); // review-round-1.md F11
  await expect(undoButton(page)).toHaveAccessibleDescription(addedToast(NAME)); // ux.md copy row 26 toast text
  await t.close();
});

test('F3 (LEAD decision): clicking Undo while a newer Check and add is open moves focus to its Expiry date and keeps the new form', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f3d-j36@test.local', 'Fa');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  const id = (await (await addOnScan(page, 3)).json()).item.id;
  await typedFound(page, '96385074', 'Mints');
  await nameField(page).fill('Mints extra'); // the person edits the newer form
  await undoButton(page).click(); // the mouse, so the focused button disappears with the toast

  await expect(statusRegion(page)).toHaveText(UNDONE); // review-round-1.md F3
  await expect.poll(() => deletesOf(t, id).length).toBe(1);
  await expect(dateField(page)).toBeFocused(); // LEAD decision 2026-12-01 (review-round-1.md F3 amendment): focus to "Expiry date" of the open Check and add
  await expect(nameField(page)).toHaveValue('Mints extra'); // F3 "the form is NOT refilled"
  await expect(shown(page, 'Barcode: 96385074')).toBeVisible();
  await t.close();
});

test('F3 (LEAD decision): clicking Undo while a newer lookup is running moves focus to "Barcode number" and the lookup is still answered', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'f3e-j36@test.local', 'Fu');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  const id = (await (await addOnScan(page, 3)).json()).item.id;

  const hold = await holdRequests(page, 'POST', LOOKUP_PATH);
  await barcodeField(page).fill('96385074');
  await lookUpButton(page).click();
  await hold.held;
  await undoButton(page).click();

  await expect(statusRegion(page)).toHaveText(UNDONE); // review-round-1.md F3
  await expect.poll(() => deletesOf(t, id).length).toBe(1);
  await expect(barcodeField(page)).toBeFocused(); // LEAD decision 2026-12-01 (review-round-1.md F3 amendment): focus to "Barcode number" while a lookup runs
  await expect(shown(page, 'Looking up 96385074...')).toBeVisible(); // F3 "the running lookup is NOT dropped" (ux.md copy row 19)
  await hold.release();
  await expect(shown(page, foundVisible('Mints'))).toBeVisible();
  await expect(nameField(page)).toHaveValue('Mints');
  await t.close();
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md), new checks ----------

test('G4: after Added, Ctrl+Z and Meta+Z in the empty Barcode number field undo the last add; with digits typed, or in Name, they do not', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'g4-j36@test.local', 'Ga');
  await toScan(page);

  for (const key of ['Control+z', 'Meta+z']) {
    await typedFound(page, '5449000000996', NAME);
    const id = (await (await addOnScan(page, 3)).json()).item.id;
    await expect(barcodeField(page)).toBeFocused(); // ux.md state Added: focus "Barcode number" (cleared)
    await expect(barcodeField(page)).toHaveValue('');
    await page.keyboard.press(key);
    // review-round-2.md G4 "Ctrl+Z / Cmd+Z undoes the last add when focus is in the Barcode number field AND that field is EMPTY".
    await expect(statusRegion(page)).toHaveText(UNDONE, { message: `G4 with ${key}` });
    await expect.poll(() => deletesOf(t, id).length, { message: `G4: exactly one DELETE with ${key}` }).toBe(1);
    await expect(undoButton(page)).toHaveCount(0);
    await cancelButton(page).click(); // Undone refilled the form (Rule 125); close it for the next round
  }

  // review-round-2.md G4 "In a non-empty Barcode number field, in Name or in Expiry date it stays a text edit".
  await typedFound(page, '5449000000996', NAME);
  assert.equal((await addOnScan(page, 3)).status(), 201);
  const before = allDeletes(t).length;
  await barcodeField(page).focus();
  await page.keyboard.type('96385');
  await page.keyboard.press('Control+z');
  await expect(undoButton(page)).toBeVisible();
  assert.equal(allDeletes(t).length, before, 'G4: no DELETE from Ctrl+Z in a non-empty Barcode number field');
  await t.close();
});

/** Hold the DELETE of `id`, press `key` on the focused Undo button, and return the hold (review-round-2.md G5). */
async function keyboardUndoHeld(page, id, key) {
  const hold = await holdRequests(page, 'DELETE', `/api/items/${id}`);
  await undoButton(page).focus();
  await page.keyboard.press(key);
  await hold.held;
  return hold;
}

const activeIsBody = (page) => page.evaluate(() => document.activeElement === document.body || document.activeElement === null);

test('G5: keyboard Undo (Enter, Space) with no newer form moves focus to Barcode number while the DELETE runs, then Undone focuses Expiry date', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'g5a-j36@test.local', 'Ge');
  await toScan(page);
  for (const key of ['Enter', 'Space']) {
    await typedFound(page, '5449000000996', NAME);
    const id = (await (await addOnScan(page, 3)).json()).item.id;
    const hold = await keyboardUndoHeld(page, id, key);
    assert.equal(await activeIsBody(page), false, `G5 (${key}): focus is never on body while the DELETE runs`);
    await expect(barcodeField(page)).toBeFocused(); // review-round-2.md G5 "else to Barcode number"
    await hold.release();
    await expect(statusRegion(page)).toHaveText(UNDONE);
    await expect(dateField(page)).toBeFocused(); // review-round-2.md G5 "The Undone-refill behaviour of Rule 125 (focus to Expiry date) is unchanged"
    await expect(nameField(page)).toHaveValue(NAME);
    await cancelButton(page).click();
  }
  await t.close();
});

test('G5: keyboard Undo (Enter, Space) with a newer Check and add open moves focus to its Expiry date while the DELETE runs and keeps the form', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'g5b-j36@test.local', 'Gi');
  await toScan(page);
  for (const key of ['Enter', 'Space']) {
    await typedFound(page, '5449000000996', NAME);
    const id = (await (await addOnScan(page, 3)).json()).item.id;
    await typedFound(page, '96385074', 'Mints'); // a newer Check and add
    const hold = await keyboardUndoHeld(page, id, key);
    assert.equal(await activeIsBody(page), false, `G5 (${key}): focus is never on body while the DELETE runs`);
    await expect(dateField(page)).toBeFocused(); // review-round-2.md G5 "to Expiry date if a newer Check and add is open"
    await hold.release();
    await expect(statusRegion(page)).toHaveText(UNDONE);
    await expect(dateField(page)).toBeFocused();
    await expect(nameField(page)).toHaveValue('Mints'); // review-round-1.md F3: not refilled
    await cancelButton(page).click();
  }
  await t.close();
});

// ---------- G9 (docs/product/pantry-timer/changes/2/review-round-2.md, section "G9") ----------

test('G9: typing the next number while a keyboard Undo is still running: Undone is announced but the form is not refilled and focus stays in Barcode number', TEST_OPTS, async () => {
  const t = await newPage(app);
  const { page } = t;
  await signUpFromEntry(page, 'g9-j36@test.local', 'Gu');
  await toScan(page);
  await typedFound(page, '5449000000996', NAME);
  const id = (await (await addOnScan(page, 3)).json()).item.id;

  const hold = await keyboardUndoHeld(page, id, 'Enter');
  await expect(barcodeField(page)).toBeFocused(); // review-round-2.md G5 "else to Barcode number"
  await page.keyboard.type('4006381333931'); // the next barcode, typed while the DELETE is still running
  await hold.release();

  await expect(statusRegion(page)).toHaveText(UNDONE); // review-round-2.md G9 (a) "announce Undone. <name> is not in your list."
  await expect.poll(() => deletesOf(t, id).length).toBe(1);
  await expect(barcodeField(page)).toHaveValue('4006381333931'); // G9: no digit lands anywhere else
  await expect(barcodeField(page)).toBeFocused(); // G9 (a) "do NOT move focus"
  // G9 (a) "do NOT refill the form": Check and add stays closed; if it is shown, its Expiry date is not the undone +3.
  if (await checkHeading(page).isVisible()) {
    await expect(dateField(page)).not.toHaveValue(plusDays(3));
    await expect(nameField(page)).not.toHaveValue(NAME);
  } else {
    await expect(dateField(page)).toBeHidden();
  }
  await t.close();
});
