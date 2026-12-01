// ux.md AC-J10 Invite and join (SC10; ux.md J10; design.md Rules 64, 65, 90).
import { test } from 'node:test';
import { startApp, newPage, useSession, apiSignup, upgrade, outboxLink, signup, plusDays, statusRegion, expect, TEST_OPTS, PASSWORD } from './helpers.js';

// Local: the change-1 helpers have no list selector (helper request). The `ul` under h2 "What to eat first" (ux.md J6a outline).
const listItems = (page) =>
  page.locator('xpath=//h2[normalize-space(.)="What to eat first"]/following::ul[1]').getByRole('listitem');
async function expectNames(page, names) {
  await expect(listItems(page)).toHaveCount(names.length);
  for (let i = 0; i < names.length; i += 1) {
    await expect(listItems(page).nth(i).getByText(names[i], { exact: true })).toHaveCount(1);
  }
}
// ux.md J10.1 "fills in Email under 'Invite someone'"; AC-J13.4 calls it textbox "Invite someone" (ambiguity reported).
const inviteEmailField = (page) => page.getByRole('textbox', { name: /^(Invite someone|Email)$/ });
const linkOrButton = (page, name) =>
  page.getByRole('link', { name, exact: true }).or(page.getByRole('button', { name, exact: true }));

test('an upgraded owner invites by email and link, copies the link (and sees the copy failure text), and the invitee joins through the outbox link', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // 1. Ana upgrades (AC-J14, through the stub checkout API) and has items to share.
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await upgrade(ana);
  expect((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(3) })).status).toBe(201);
  expect((await ana.post('/api/items', { name: 'Bread', expiry: plusDays(1) })).status).toBe(201);

  const A = await newPage(app, { permissions: ['clipboard-read', 'clipboard-write'] });
  await useSession(A, ana);
  const page = A.page;
  await page.goto('/settings/household');
  await inviteEmailField(page).fill('sam@test.local');
  await page.getByRole('button', { name: 'Send invite', exact: true }).click();
  await expect(page.getByText('Invite sent to sam@test.local. In this test build it is in the Outbox.')).toBeVisible(); // ux.md J10.1
  await expect(page.getByRole('button', { name: 'Cancel invite for sam@test.local', exact: true })).toBeVisible();

  // 2. Field labelled "Invite link" holding /join/<code>.
  const linkField = page.getByLabel('Invite link', { exact: true });
  await expect(linkField).toBeVisible();
  await expect(linkField).not.toBeEditable();
  await expect(linkField).toHaveValue(/\/join\/[A-HJ-NP-Z]{4}-[0-9]{4}$/); // design.md Rule 65 code format
  const code = /\/join\/([A-HJ-NP-Z]{4}-[0-9]{4})$/.exec(await linkField.inputValue())[1];

  // Copy success: visible and in the status region (ux.md J10.2).
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(page.getByText('Link copied.', { exact: true }).first()).toBeVisible();
  await expect(statusRegion(page)).toHaveText('Link copied.');

  // Copy failure: clipboard permission denied. Headless Chromium does not reliably reject writeText after
  // clearPermissions, so the denial is also made deterministic: writeText rejects NotAllowedError and execCommand('copy') fails.
  await A.context.clearPermissions();
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: () => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')),
    });
    document.execCommand = () => false;
  });
  await page.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(page.getByText('Could not copy. Select the link and copy it by hand.', { exact: true }).first()).toBeVisible();
  const sel = await linkField.evaluate((el) => ({ start: el.selectionStart, end: el.selectionEnd, len: el.value.length }));
  expect({ start: sel.start, end: sel.end }).toEqual({ start: 0, end: sel.len });

  // Code: visible "Invite code: ABCD-1234", accessible name spelled with spaces (ux.md J10.2, design.md Rule 65).
  await expect(page.getByText(`Invite code: ${code}`)).toBeVisible();
  const spaced = code.split('').join(' '); // "A B C D - 1 2 3 4": letters, digits, '-' and spaces only
  await expect(page.getByLabel(spaced).first()).toHaveAccessibleName(new RegExp(spaced));
  await A.close();

  // 3. New context: open the emailed invite link from the outbox (found by kind and recipient, design.md Open question 10).
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: 'sam@test.local' });
  const S = await newPage(app);
  await S.page.goto(href);
  await expect(S.page.getByText('Ana invited you to Ana\'s household on Pantry Timer.')).toBeVisible();
  await expect(linkOrButton(S.page, 'Sign in to join')).toBeVisible();

  // 4. "Sign up to join", sign up Sam: banner "You joined Ana's household." and the same listitems.
  await linkOrButton(S.page, 'Sign up to join').click();
  await S.page.waitForURL(/\/signup(\?|$)/);
  await signup(S.page, 'sam@test.local', PASSWORD, 'Sam');
  await S.page.waitForURL(/\/app(\?|$)/);
  await expect(S.page.getByText("You joined Ana's household.").first()).toBeVisible();
  await expectNames(S.page, ['Bread', 'Milk']);
  await S.close();
});
