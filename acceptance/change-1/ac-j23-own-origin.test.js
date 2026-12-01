// ux.md AC-J23 Own server only (SC23): re-runs minimal AC-J1, J2, J6, J10, J14, J16 and J19 flows under the
// own-origin guard. The A1/A2 files export no flow functions, so the flows are re-implemented here with the helpers.
// newPage() installs step 1 (route('**') aborts other origins, aborted/failed foreign requests are kept);
// t.close() runs assertOwnOrigin (steps 1 and 3). One server per flow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, signup, add, apiSignup, upgrade, useSession,
  outboxLink, twoMemberHousehold, requestsMatching,
} from './helpers.js';

async function withApp(fn) {
  const app = await startApp();
  try {
    // ux.md AC-J23.3 "127.0.0.1:<port>"; design.md Rule 32 binds 127.0.0.1 only.
    assert.equal(new URL(app.origin).hostname, '127.0.0.1');
    await fn(app);
  } finally {
    await app.close();
  }
}

/** Step 3, explicit: every recorded request origin equals the server origin; then close (which also runs the guard check). */
async function finish(t) {
  assert.ok(t.requests.length > 0, 'requests were recorded');
  const foreign = t.requests.filter((r) => r.origin !== t.app.origin && !r.url.startsWith('data:'));
  assert.deepEqual(foreign.map((r) => r.url), [], 'requests outside the server origin');
  assert.deepEqual(t.blocked, [], 'requests aborted by the own-origin guard');
  await t.close();
}

const row = (page, name) => page.getByRole('main').getByRole('listitem').filter({ hasText: name });

test('AC-J1 landing and pricing load only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const t = await newPage(app, { goto: '/' });
  await expect(t.page.getByRole('heading', { level: 1, name: 'Know what to eat first, together' })).toBeVisible();
  await expect(t.page.getByText('$3 a month (placeholder price)')).toBeVisible();
  await t.page.goto('/app');
  await expect(t.page).toHaveURL(/\/signin\?next=%2Fapp$/);
  await finish(t);
}));

test('AC-J2 sign-up loads only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const t = await newPage(app);
  await signup(t.page, 'ana@test.local', PASSWORD, 'Ana');
  await expect(t.page.getByRole('heading', { level: 1, name: "Ana's household" })).toBeVisible();
  await expect(t.page.getByText('Account created. Welcome to Pantry Timer.').first()).toBeVisible();
  await finish(t);
}));

test('AC-J6 add, remove and Undo load only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const t = await newPage(app);
  const { page } = t;
  await signup(page, 'ana@test.local', PASSWORD, 'Ana');
  await expect(page.getByRole('heading', { level: 1, name: "Ana's household" })).toBeVisible();
  await add(page, 'Milk', 3);
  await add(page, 'Bread', 1);
  await expect(row(page, 'Milk')).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove Bread', exact: true }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(row(page, 'Bread')).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove Bread', exact: true }).click();
  await page.evaluate(() => document.activeElement?.blur());
  await page.clock.runFor(20000);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0);
  assert.equal(requestsMatching(t, 'DELETE', /^\/api\/items\/\d+$/).length, 1);
  await finish(t);
}));

test('AC-J10 invite and join load only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await upgrade(ana);
  const a = await newPage(app);
  await useSession(a, ana);
  await a.page.goto('/settings/household');
  // ux.md J10.1: Email under "Invite someone"; AC-J13.4 calls the textbox "Invite someone".
  await a.page.getByRole('textbox', { name: /^(Invite someone|Email)$/ }).fill('sam@test.local');
  await a.page.getByRole('button', { name: 'Send invite', exact: true }).click();
  await expect(a.page.getByText('Invite sent to sam@test.local.', { exact: false })).toBeVisible();

  // Invite email found by kind and recipient, not subject (design.md Open question 10).
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: 'sam@test.local' });
  const s = await newPage(app);
  await s.page.goto(href);
  await expect(s.page.getByText("Ana invited you to Ana's household on Pantry Timer.", { exact: true })).toBeVisible();
  await s.page.getByRole('link', { name: 'Sign up to join' }).or(s.page.getByRole('button', { name: 'Sign up to join' })).click();
  await s.page.waitForURL((u) => u.pathname === '/signup');
  await signup(s.page, 'sam@test.local', PASSWORD, 'Sam');
  await expect(s.page.getByText("You joined Ana's household.", { exact: true }).first()).toBeVisible();
  await finish(s);
  await finish(a);
}));

test('AC-J14 upgrade through the test checkout loads only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  const t = await newPage(app);
  await useSession(t, ana);
  const { page } = t;
  await page.goto('/settings/plan');
  await page.getByRole('button', { name: 'Upgrade to Household, $3 a month' }).or(page.getByRole('link', { name: 'Upgrade to Household, $3 a month' })).click();
  await expect(page.getByRole('region', { name: 'Test mode' })).toContainText('TEST MODE. No card is taken and nothing is charged.');
  assert.equal(new URL(page.url()).origin, app.origin, 'checkout page is served by the local server');
  await page.getByRole('button', { name: 'Confirm test upgrade', exact: true }).click();
  await expect(page.getByText('Current plan: Household. Renews on 7/15/2026.', { exact: true })).toBeVisible();
  await finish(t);
}));

test('AC-J16 the reminder run on the dev outbox page loads only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const { ana, sam } = await twoMemberHousehold(app);
  assert.equal((await sam.patch('/api/me', { eatFirstDays: 5 })).status, 200);
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(2) })).status, 201);
  assert.equal((await ana.post('/api/items', { name: 'Yogurt', expiry: plusDays(5) })).status, 201);
  const t = await newPage(app, { goto: '/dev/outbox' });
  await t.page.getByRole('button', { name: 'Run reminder job now', exact: true }).click();
  await expect(t.page.getByText('Reminder job ran: 2 emails written.', { exact: true })).toBeVisible();
  assert.equal(new URL(t.page.url()).origin, app.origin, 'outbox page is served by the local server');
  await finish(t);
}));

test('AC-J19 CSV and JSON downloads load only from the own server', TEST_OPTS, () => withApp(async (app) => {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(3) })).status, 201);
  const t = await newPage(app);
  await useSession(t, ana);
  await t.page.goto('/settings/account');
  for (const name of ['Download CSV', 'Download JSON']) {
    const [dl] = await Promise.all([
      t.page.waitForEvent('download'),
      t.page.getByRole('button', { name, exact: true }).click(),
    ]);
    assert.equal(await dl.failure(), null, `${name} finished`);
    assert.equal(new URL(dl.url()).origin, app.origin, `${name} came from the own server`);
  }
  await finish(t);
}));
