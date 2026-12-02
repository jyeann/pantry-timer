// ux.md AC-J35 Read-only member after a downgrade (journey J35; states "Read-only on add", "Read-only on open").
// design.md Rules 120 (camera stopped on Read-only on add), 124, 126 (link hidden with the form), API (lookup 403 read_only).
// Ana upgrades and invites Sam by clicking (change-1 AC-J14, AC-J10); Sam opens the invite link he was given.
//
// Test setup note (reported to LEAD): change-1 design.md Rule 63.3 refreshes only the CALLER's session on
// "Advance clock to plan end", and sessions last 30 days from last use (Rule 52). A member whose last request was at
// the upgrade instant has a session that ends exactly at the plan end, so Sam would get 401 instead of read-only
// (verified against the change-1 build: GET /api/me as the member answers 401 session_ended). Sam therefore joins
// one day after the upgrade (POST /__test/clock {advanceMs}, change-1 Rule 34), so his session outlives the plan end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, PASSWORD, signUpFromEntry, toScan, outboxLink, setClock, apiSignin, nameField,
  fakeCamera, nativeDetector, allStopped, LOOKUP_PATH, apiSignup, upgrade, dateField, addButton,
} from './helpers.js';
import {
  typedFound, addOnScan, shown, alertWith, backToList, scanLink, barcodeField, startCameraButton, stopCameraButton,
  scanH1, openMenuItem, joinThroughInvite, READ_ONLY_MSG, attribution, checkHeading, signInFromEntry, cancelButton,
  expectNoAxeViolations,
} from './a2-extra.js';

const NAME = 'Coca-Cola Original'; // ux.md setup table 5449000000996
const DAY_MS = 24 * 60 * 60 * 1000;

test('a member already on the scan page when the household drops to Free gets Read-only on add with the camera stopped, Read-only on open after reload, no link on /app, and a 403 read_only lookup', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  // Ana: sign up, upgrade through the test checkout (change-1 ux.md J14), invite Sam (J10) - all by clicking.
  const A = await newPage(app);
  const ana = A.page;
  await signUpFromEntry(ana, 'ana-j35@test.local', 'Ana');
  await openMenuItem(ana, 'Ana', 'Plan and billing'); // change-1 ux.md Navigation (LEAD amendment)
  await ana.getByRole('button', { name: 'Upgrade to Household, $3 a month', exact: true })
    .or(ana.getByRole('link', { name: 'Upgrade to Household, $3 a month', exact: true })).click(); // change-1 ux.md J14.1
  await ana.getByRole('button', { name: 'Confirm test upgrade', exact: true }).click(); // change-1 ux.md J14.2
  await expect(ana.getByText('Current plan: Household. Renews on 7/15/2026.')).toBeVisible(); // change-1 ux.md J14.3
  await openMenuItem(ana, 'Ana', 'Household');
  await ana.getByRole('textbox', { name: /^(Invite someone|Email)$/ }).fill('sam-j35@test.local'); // change-1 ux.md J10.1
  await ana.getByRole('button', { name: 'Send invite', exact: true }).click();
  await expect(ana.getByText('Invite sent to sam-j35@test.local. In this test build it is in the Outbox.')).toBeVisible();

  await setClock(app, { advanceMs: DAY_MS }); // see the setup note at the top of this file

  // Sam: opens the invite link he was given, signs up, reaches the scan page by clicking, finds a result, starts the camera.
  const S = await newPage(app);
  const sam = S.page;
  await fakeCamera(sam, null); // ux.md fakeCamera, blank image (no code is ever read)
  await nativeDetector(sam, null); // ux.md nativeDetector; detect() finds nothing
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: 'sam-j35@test.local' }); // change-1 test-notes: by kind and recipient
  await joinThroughInvite(sam, href, 'sam-j35@test.local', 'Sam');
  await toScan(sam);
  await typedFound(sam, '5449000000996', NAME); // ux.md AC-J35 "typed 5449000000996, Found"
  await startCameraButton(sam).click();
  await expect(stopCameraButton(sam)).toBeVisible(); // ux.md state Scanning
  await expect(nameField(sam)).toHaveValue(NAME); // the result is still open

  // Ana: cancel plan (change-1 ux.md J15.1-2), then "Advance clock to plan end" on /dev/outbox (J15.3).
  await openMenuItem(ana, 'Ana', 'Plan and billing');
  await ana.getByRole('button', { name: 'Cancel Household plan', exact: true }).click();
  await ana.getByRole('alertdialog', { name: 'Cancel your Household plan?' }).getByRole('button', { name: 'Cancel plan', exact: true }).click();
  await expect(ana.getByText('Household until 7/15/2026, then Free.')).toBeVisible();
  await ana.getByRole('link', { name: 'Dev build: emails go to the Outbox', exact: true }).click(); // change-1 ux.md Screens header dev bar
  const advanced = ana.waitForResponse((r) => new URL(r.url()).pathname === '/dev/api/clock/advance-to-plan-end');
  await ana.getByRole('button', { name: 'Advance clock to plan end', exact: true }).click();
  assert.equal((await advanced).status(), 200);
  await A.close();

  // Sam: +3, Add -> Read-only on add.
  const res = await addOnScan(sam, 3);
  assert.equal(res.status(), 403); // ux.md state "Read-only on add: 403 read_only"
  assert.equal((await res.json()).error.code, 'read_only');
  await expect(alertWith(sam, READ_ONLY_MSG)).toBeVisible(); // ux.md AC-J35 "in role=alert"
  await expect.poll(() => allStopped(sam), { message: 'ux.md AC-J35 allStopped(): the camera stopped' }).toBe(true);
  await expect(scanH1(sam)).toBeFocused(); // ux.md state table "Read-only on add" Focus h1
  await expect(barcodeField(sam)).toHaveCount(0); // ux.md state table "scan sections hidden"
  await expect(startCameraButton(sam)).toHaveCount(0);
  await expect(stopCameraButton(sam)).toHaveCount(0);
  await expect(attribution(sam)).toBeVisible(); // ux.md J38 "at all times"

  const samApi = await apiSignin(app, 'sam-j35@test.local', PASSWORD);
  const list = await samApi.get('/api/items');
  assert.equal(list.body.household.itemCount, 0, 'nothing added (ux.md AC-J35)');

  // ux.md J35.2 "Reloading the page gives Read-only on open".
  await sam.reload();
  await expect(scanH1(sam)).toBeFocused(); // ux.md state "Read-only on open" Focus h1
  await expect(shown(sam, READ_ONLY_MSG)).toBeVisible(); // ux.md AC-J35 "same text"
  await expect(startCameraButton(sam)).toHaveCount(0); // ux.md AC-J35 "no Start camera"
  await expect(barcodeField(sam)).toHaveCount(0); // ux.md state "typed, camera and check sections hidden"
  await expect(checkHeading(sam)).toHaveCount(0);

  // ux.md J35.1 / AC-J35: on /app the read-only text replaces the form, so no "Scan a barcode".
  await backToList(sam).click();
  await expect(sam).toHaveURL(/\/app$/);
  await expect(shown(sam, READ_ONLY_MSG)).toBeVisible();
  await expect(scanLink(sam)).toHaveCount(0);
  await S.close();

  // ux.md J35.3 / AC-J35: "A direct lookup request as Sam returns 403 read_only".
  const direct = await samApi.post(LOOKUP_PATH, { barcode: '5449000000996' });
  assert.equal(direct.status, 403); // design.md API "read_only 403"
  assert.equal(direct.body.error.code, 'read_only');
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md), new checks ----------

/** Sam on the scan page with a Found result; the household then drops to Free (API setup, see the session note above). */
async function samReadOnlyWithResult(t, prefix) {
  const app = await startApp();
  t.after(() => app.close());
  // Setup through the API (this check is about the page after the refusal, not the downgrade UI); same session note as above.
  const ana = await apiSignup(app, { email: `ana-${prefix}@test.local`, displayName: 'Ana' });
  await upgrade(ana);
  assert.equal((await ana.post('/api/household/invites', { email: `sam-${prefix}@test.local` })).status, 201);
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: `sam-${prefix}@test.local` });
  const code = decodeURIComponent(new URL(href, app.origin).pathname.split('/').pop());
  await setClock(app, { advanceMs: DAY_MS });
  await apiSignup(app, { email: `sam-${prefix}@test.local`, displayName: 'Sam', invite: code });

  const S = await newPage(app);
  const sam = S.page;
  await signInFromEntry(sam, `sam-${prefix}@test.local`);
  await toScan(sam);
  await typedFound(sam, '5449000000996', NAME);
  assert.equal((await ana.post('/api/billing/cancel')).status, 200);
  assert.equal((await ana.post('/dev/api/clock/advance-to-plan-end')).status, 200);

  return { app, S, sam };
}

test('F9: Read-only on add hides Name, Expiry date, Add item and Cancel, keeps only the alert, focuses the h1, and has no axe violations', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // Setup through the API (this check is about the page after the refusal, not the downgrade UI); same session note as above.
  const ana = await apiSignup(app, { email: 'ana-f9@test.local', displayName: 'Ana' });
  await upgrade(ana);
  assert.equal((await ana.post('/api/household/invites', { email: 'sam-f9@test.local' })).status, 201);
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: 'sam-f9@test.local' });
  const code = decodeURIComponent(new URL(href, app.origin).pathname.split('/').pop());
  await setClock(app, { advanceMs: DAY_MS });
  await apiSignup(app, { email: 'sam-f9@test.local', displayName: 'Sam', invite: code });

  const S = await newPage(app);
  const sam = S.page;
  await signInFromEntry(sam, 'sam-f9@test.local');
  await toScan(sam);
  await typedFound(sam, '5449000000996', NAME);
  assert.equal((await ana.post('/api/billing/cancel')).status, 200);
  assert.equal((await ana.post('/dev/api/clock/advance-to-plan-end')).status, 200);

  const res = await addOnScan(sam, 3);
  assert.equal(res.status(), 403);
  await expect(alertWith(sam, READ_ONLY_MSG)).toBeVisible(); // ux.md state "Read-only on add"
  await expect(scanH1(sam)).toBeFocused(); // review-round-1.md F9 "focus h1"
  // review-round-1.md F9 "Name, Expiry date, Add item and Cancel are hidden; only the alert text stays".
  await expect(nameField(sam)).toBeHidden();
  await expect(dateField(sam)).toBeHidden();
  await expect(addButton(sam)).toBeHidden();
  await expect(cancelButton(sam)).toBeHidden();
  await expect(shown(sam, 'Barcode: 5449000000996')).toBeHidden(); // LEAD decision 2026-12-01 (review-round-1.md F9): the Barcode line hides with the form
  await expectNoAxeViolations(sam, 'Read-only on add'); // review round 1: axe on the new state (ux.md AC-J38 tags)
  await S.close();
});

// ---------- review round 2 (docs/product/pantry-timer/changes/2/review-round-2.md), new checks ----------

test('G8: in Read-only on add the result line is cleared and the "Check and add" heading is hidden', TEST_OPTS, async (t) => {
  const { S, sam } = await samReadOnlyWithResult(t, 'g8');
  await expect(shown(sam, 'Found: Coca-Cola Original. Check the name, then enter the expiry date.')).toBeVisible();
  assert.equal((await addOnScan(sam, 3)).status(), 403);
  await expect(alertWith(sam, READ_ONLY_MSG)).toBeVisible();
  await expect(sam.locator('#result')).toHaveText(''); // review-round-2.md G8 "#result is cleared" (design.md Testability id)
  await expect(checkHeading(sam)).toBeHidden(); // review-round-2.md G8 "the Check and add heading is hidden with the form"
  await S.close();
});
