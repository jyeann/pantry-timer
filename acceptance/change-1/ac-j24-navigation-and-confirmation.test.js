// ux.md Navigation and confirmation (LEAD amendment): account menu to every settings page by clicks only,
// 'Back to the list', confirmation before 'Make <name> owner', and an absolute invite link.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, newPage, expect, TEST_OPTS, PASSWORD, signin, twoMemberHousehold, useSession } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

const SRC = 'ux.md Navigation and confirmation (LEAD amendment)';
const MENU = ['Plan and billing', 'Household', 'Reminders', 'Account settings', 'Sign out']; // ux.md Navigation and confirmation (LEAD amendment)
const PAGES = { // ux.md Navigation and confirmation (LEAD amendment): "Each opens its page"
  'Plan and billing': '/settings/plan',
  Household: '/settings/household',
  Reminders: '/settings/reminders',
  'Account settings': '/settings/account',
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const atPath = (p) => new RegExp(`^${escapeRe(app.origin + p)}(\\?.*)?$`);
const accountButton = (page) => page.getByRole('button', { name: 'Account: Ana', exact: true }); // ux.md J4.1
/** A visible menu entry by accessible name; the amendment does not fix its role (link, button or menuitem). */
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })
  .or(page.getByRole('link', { name, exact: true }))
  .or(page.getByRole('button', { name, exact: true }))
  .filter({ visible: true })
  .first();

/** True when `b` comes after `a` in document order. */
async function follows(a, b) {
  const other = await b.elementHandle();
  return a.evaluate((el, o) => Boolean(el.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING), other);
}

/** Accessible-ish name and path of the first link after the page's h1 in document order. */
async function firstLinkAfterH1(page) {
  return page.evaluate(() => {
    const h1 = document.querySelector('h1');
    if (!h1) return null;
    const link = [...document.querySelectorAll('a[href]')].find((a) => h1.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (!link) return null;
    return { name: (link.getAttribute('aria-label') || link.textContent).replace(/\s+/g, ' ').trim(), path: new URL(link.href).pathname };
  });
}

test('the account menu lists Plan and billing, Household, Reminders, Account settings and Sign out, opens each settings page by click, each page links "Back to the list" first after its h1, and the menu works with Enter and Escape', TEST_OPTS, async () => {
  await twoMemberHousehold(app, { ana: { email: 'ana-nav@test.local', displayName: 'Ana' }, sam: { email: 'sam-nav@test.local', displayName: 'Sam' } });
  const t = await newPage(app);
  const { page } = t;

  // Sign in through the form; from here on only clicks and keys (no page.goto).
  await signin(page, 'ana-nav@test.local', PASSWORD);
  await expect(page).toHaveURL(atPath('/app'));
  await expect(page.getByRole('heading', { level: 1, name: "Ana's household", exact: true })).toBeVisible(); // ux.md J2.3

  // Menu items, in order.
  await accountButton(page).click();
  for (const name of MENU) await expect(menuItem(page, name), `${SRC}: menu item "${name}"`).toBeVisible();
  for (let i = 1; i < MENU.length; i += 1) {
    assert.ok(await follows(menuItem(page, MENU[i - 1]), menuItem(page, MENU[i])), `${SRC}: "${MENU[i]}" comes after "${MENU[i - 1]}"`);
  }
  await page.keyboard.press('Escape');

  // Each of the four pages by click; h1, URL, 'Back to the list' first after the h1, and back to /app.
  for (const [name, path] of Object.entries(PAGES)) {
    await accountButton(page).click();
    await menuItem(page, name).click();
    await expect(page, `${SRC}: "${name}" opens ${path}`).toHaveURL(atPath(path));
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1); // ux.md Screens "main with an h1"
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect.poll(() => firstLinkAfterH1(page), { message: `${SRC}: first link after the h1 on ${path}` })
      .toEqual({ name: 'Back to the list', path: '/app' });
    await page.getByRole('link', { name: 'Back to the list', exact: true }).click();
    await expect(page).toHaveURL(atPath('/app')); // ux.md Navigation and confirmation (LEAD amendment)
    await expect(page.getByRole('heading', { level: 1, name: "Ana's household", exact: true })).toBeVisible();
  }

  // Keyboard: Enter opens, Escape closes and returns focus to the button.
  await accountButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(menuItem(page, 'Plan and billing')).toBeVisible(); // ux.md Navigation and confirmation (LEAD amendment)
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem', { name: 'Plan and billing', exact: true })
    .or(page.getByRole('link', { name: 'Plan and billing', exact: true }))
    .or(page.getByRole('button', { name: 'Plan and billing', exact: true }))
    .filter({ visible: true })).toHaveCount(0); // menu closed
  await expect(accountButton(page)).toBeFocused(); // ux.md Navigation and confirmation (LEAD amendment)

  await t.close(); // AC-J23
});

/** Roles by email from GET /api/household (design.md API). */
async function roles(client) {
  const res = await client.get('/api/household');
  assert.equal(res.status, 200);
  return Object.fromEntries(res.body.members.map((m) => [m.email, m.role]));
}

test('"Make Sam owner" asks in an alertdialog with Keep focused first; Escape keeps the roles and confirming transfers ownership', TEST_OPTS, async () => {
  const anaEmail = 'ana-owner@test.local';
  const samEmail = 'sam-owner@test.local';
  const { ana } = await twoMemberHousehold(app, { ana: { email: anaEmail, displayName: 'Ana' }, sam: { email: samEmail, displayName: 'Sam' } });
  const t = await newPage(app);
  const { page } = t;
  await useSession(t, ana);
  await page.goto('/settings/household');

  const opener = page.getByRole('button', { name: 'Make Sam owner', exact: true });
  await opener.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible(); // ux.md Navigation and confirmation (LEAD amendment): same alertdialog pattern as Remove
  await expect(dialog).toHaveAccessibleName(/Make Sam the owner\?/); // ux.md Accessibility "aria-labelledby pointing to the question"
  await expect(dialog).toContainText('Make Sam the owner?'); // ux.md Navigation and confirmation (LEAD amendment)
  await expect(dialog).toContainText('You will become a member and lose owner rights.'); // same source
  const keep = dialog.getByRole('button', { name: 'Keep', exact: true });
  const confirm = dialog.getByRole('button', { name: 'Make Sam owner', exact: true });
  await expect(keep).toBeFocused(); // safe button first
  assert.ok(await follows(keep, confirm), `${SRC}: 'Keep' comes before 'Make Sam owner'`);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0); // Esc = Keep
  assert.deepEqual(await roles(ana), { [anaEmail]: 'owner', [samEmail]: 'member' }); // nothing changed

  await opener.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Make Sam owner', exact: true }).click();
  await expect.poll(() => roles(ana)).toEqual({ [anaEmail]: 'member', [samEmail]: 'owner' }); // ownership transferred

  await t.close(); // AC-J23
});

test('the invite link field and the copied text are an absolute URL: the page origin plus /join/', TEST_OPTS, async () => {
  const { ana } = await twoMemberHousehold(app, { ana: { email: 'ana-link@test.local', displayName: 'Ana' }, sam: { email: 'sam-link@test.local', displayName: 'Sam' } });
  const t = await newPage(app, { permissions: ['clipboard-read', 'clipboard-write'] });
  const { page } = t;
  await useSession(t, ana);
  await page.goto('/settings/household');

  const prefix = `${new URL(page.url()).origin}/join/`; // ux.md Navigation and confirmation (LEAD amendment)
  const field = page.getByLabel('Invite link', { exact: true }); // ux.md J10.2
  await expect(field).toHaveValue(new RegExp(`^${escapeRe(prefix)}[^/]+$`));
  await page.getByRole('button', { name: 'Copy link', exact: true }).click(); // ux.md J10.2
  await expect(page.getByText('Link copied.', { exact: true }).and(page.locator(':not([role="status"])')).first()).toBeVisible(); // ux.md J10.2
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied.startsWith(prefix), `${SRC}: copied "${copied}" must start with ${prefix}`);
  assert.equal(copied, await field.inputValue(), 'the copied text equals the field value');

  await t.close(); // AC-J23
});
