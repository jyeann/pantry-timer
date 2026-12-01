// ux.md AC-J11 Members: remove and leave (SC11; ux.md J11, "Dialogs", "Typed confirmation"; design.md Rules 40, 64, 80).
import { test } from 'node:test';
import { startApp, newPage, useSession, twoMemberHousehold, outboxLink, statusRegion, expect, TEST_OPTS } from './helpers.js';

async function openSignedIn(app, client, path) {
  const t = await newPage(app);
  await useSession(t, client);
  await t.page.goto(path);
  return t;
}

/** Local: the textbox whose aria-describedby text contains `hint` (ux.md "hints tied to their field with aria-describedby"). */
async function fieldDescribedBy(page, hint) {
  const boxes = page.getByRole('textbox');
  const n = await boxes.count();
  for (let i = 0; i < n; i += 1) {
    const desc = await boxes.nth(i).evaluate((el) => (el.getAttribute('aria-describedby') || '')
      .split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '').join(' '));
    if (desc.includes(hint)) return boxes.nth(i);
  }
  throw new Error(`no textbox described by "${hint}"`);
}

const focusedText = (page) => page.evaluate(() => (document.activeElement?.textContent ?? '').trim());

test('the owner sees members as a table at 1280 px and cards at 390 px, removes Sam through an alertdialog, and Sam then sees /no-household', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { ana, sam } = await twoMemberHousehold(app); // "After AC-J10"
  const S = await openSignedIn(app, sam, '/app');
  await expect(S.page.getByRole('heading', { level: 1, name: "Ana's household" })).toBeVisible();
  const A = await openSignedIn(app, ana, '/settings/household');
  const page = A.page;

  // 1. At 1280 px: table with caption "Members (2 of 6)", column headers, rows Ana Owner and Sam Member.
  const table = page.getByRole('table', { name: 'Members (2 of 6)' });
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader').first()).toBeVisible();
  const anaRow = table.getByRole('row').filter({ hasText: 'ana@test.local' });
  const samRow = table.getByRole('row').filter({ hasText: 'sam@test.local' });
  await expect(anaRow.getByText('Ana', { exact: true })).toBeVisible();
  await expect(anaRow.getByText('Owner', { exact: true })).toBeVisible();
  await expect(samRow.getByText('Sam', { exact: true })).toBeVisible();
  await expect(samRow.getByText('Member', { exact: true })).toBeVisible();
  // At 390 px: no table, a list of 2 cards.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('table')).toHaveCount(0);
  const cards = page.getByRole('list').filter({ hasText: 'ana@test.local' }).filter({ hasText: 'sam@test.local' }).last()
    .getByRole('listitem').filter({ hasText: /@test\.local/ });
  await expect(cards).toHaveCount(2);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 2. "Remove Sam": alertdialog, focus on "Keep"; confirm; "Sam was removed."; focus on the Members heading.
  await page.getByRole('button', { name: 'Remove Sam', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: "Remove Sam from Ana's household?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription('They lose access straight away. Items they added stay in the list.');
  await expect(dialog.getByRole('button', { name: 'Keep', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Remove Sam', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Sam was removed.', { exact: true }).first()).toBeVisible();
  await expect(statusRegion(page)).toHaveText('Sam was removed.');
  // ux.md J11.2 "Members heading" (heading or caption, J11.1), now "Members (1 of 6)".
  await expect.poll(() => focusedText(page)).toBe('Members (1 of 6)');

  // 3. In Sam's context, reload.
  await S.page.reload();
  await expect(S.page.getByText("You are no longer a member of Ana's household.")).toBeVisible();
  await expect(S.page.getByRole('button', { name: 'Start a new household', exact: true })).toBeVisible();

  await A.close();
  await S.close();
});

test('a member leaves only after typing the exact household name; the Leave button stays aria-disabled and a mismatch is explained', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { ana, sam } = await twoMemberHousehold(app);
  // AC-J11.2 setup through the API, then 4. Re-invite Sam (emailed invite found by kind and recipient, design.md Open question 10).
  expect((await ana.del(`/api/household/members/${sam.me.user.id}`)).status).toBe(204);
  expect((await ana.post('/api/household/invites', { email: 'sam@test.local' })).status).toBe(201);
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: 'sam@test.local' });
  const code = decodeURIComponent(new URL(href, app.origin).pathname.split('/').pop());
  expect((await sam.post('/api/join', { code })).status).toBe(200);

  const S = await openSignedIn(app, sam, '/settings/household');
  const page = S.page;
  await page.getByRole('button', { name: 'Leave household', exact: true }).click();
  const hint = "Type exactly Ana's household to continue.";
  const leave = page.getByRole('button', { name: 'Leave', exact: true });
  await expect(leave).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(hint, { exact: true })).toBeVisible();
  const field = await fieldDescribedBy(page, hint);

  await field.fill('Ana');
  // aria-disabled keeps the button focusable and clickable (ux.md "Typed confirmation"); Playwright treats it as disabled, so force.
  await leave.click({ force: true });
  await expect(page.getByText("The name you typed does not match Ana's household.", { exact: true })).toBeVisible();

  await field.fill("Ana's household");
  await leave.click();
  await page.waitForURL(/\/no-household$/);
  await S.close();
});

test('the owner of a household with other members cannot leave and is told to make another member owner first', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { ana } = await twoMemberHousehold(app);
  // ux.md J11.5; design.md API POST /api/household/leave `owner_must_transfer` 409.
  const res = await ana.post('/api/household/leave', { confirmName: "Ana's household" });
  expect(res.status).toBe(409);
  expect(res.body.error.code).toBe('owner_must_transfer');
});

test('the owner makes Sam owner from the members table and the roles swap', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { ana, sam } = await twoMemberHousehold(app);
  const A = await openSignedIn(app, ana, '/settings/household');
  // ux.md J11.1 row action "Make Sam owner"; it asks first with an alertdialog (ux.md Navigation and confirmation (LEAD amendment)).
  await A.page.getByRole('button', { name: 'Make Sam owner', exact: true }).click();
  const dialog = A.page.getByRole('alertdialog', { name: /^Make Sam the owner\?/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Make Sam owner', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await sam.get('/api/household')).body.role).toBe('owner');
  await A.page.reload();
  const table = A.page.getByRole('table', { name: 'Members (2 of 6)' });
  await expect(table.getByRole('row').filter({ hasText: 'sam@test.local' }).getByText('Owner', { exact: true })).toBeVisible();
  await expect(table.getByRole('row').filter({ hasText: 'ana@test.local' }).getByText('Member', { exact: true })).toBeVisible();
  await A.close();
});
