// Round 2 review fixes (LEAD): members table reachable without sideways scrolling (a11y HIGH), Reminders switch on Free
// (a11y MED), status announcements for 'Saved.' and the ownership transfer (a11y MED), account menu keyboard (a11y MED),
// status region not inert behind a dialog (a11y LOW). Journeys start at /app (entry page) and reach screens by clicking.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import {
  startApp, newPage, expect, TEST_OPTS, apiSignup, upgrade, useSession, twoMemberHousehold, requestsMatching, statusRegion,
} from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

let n = 0;
const uniq = (p) => `${p}-r2-${(n += 1)}@test.local`;
const accountButton = (page, name = 'Ana') => page.getByRole('button', { name: `Account: ${name}`, exact: true }); // ux.md J4.1
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })
  .or(page.getByRole('link', { name, exact: true }))
  .or(page.getByRole('button', { name, exact: true }))
  .filter({ visible: true })
  .first();

async function openFromMenu(t, client, entry) {
  await useSession(t, client);
  await t.page.goto('/app'); // entry page of a signed-in person
  await expect(t.page.getByRole('heading', { level: 1 })).toBeVisible();
  await accountButton(t.page).click();
  await menuItem(t.page, entry).click();
}

// ---------------------------------------------------------------------------------------------------------------
// A. a11y HIGH: members table must not be cut off or need sideways scrolling at 1280, 800, 600 and 375.

for (const width of [1280, 800, 600, 375]) {
  test(`members at ${width} wide: every column header and action button is inside the viewport with no sideways scrolling`, TEST_OPTS, async () => {
    // Realistic long addresses (valid up to 254 chars, ux.md J2); the layout must hold them without cutting the table off.
    const { ana } = await twoMemberHousehold(app, {
      ana: { email: uniq('anastasia.the-household-owner'), displayName: 'Ana' },
      sam: { email: uniq('samuel.long-address-for-the-member'), displayName: 'Sam' },
    });
    const t = await newPage(app, { viewport: { width, height: 800 } });
    const { page } = t;
    await openFromMenu(t, ana, 'Household');
    await expect(page.getByRole('button', { name: 'Make Sam owner', exact: true })).toBeVisible(); // ux.md J11.1 / Navigation amendment
    await expect(page.getByRole('button', { name: 'Remove Sam', exact: true })).toBeVisible();

    // Visible column headers (the table at 600 and wider; cards below have none) plus the per-row actions.
    const targets = page.getByRole('columnheader').or(page.getByRole('button', { name: /^(Make Sam owner|Remove Sam)$/ })).filter({ visible: true });
    const count = await targets.count();
    assert.ok(count >= 2, 'at least the two action buttons are measured');
    const report = await targets.evaluateAll((els, vw) => els.map((el) => {
      const r = el.getBoundingClientRect();
      // Any ancestor that clips or scrolls sideways makes the element unreachable without scrolling a container.
      let scroller = null;
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const ox = getComputedStyle(a).overflowX;
        if (ox !== 'visible' && a.scrollWidth > a.clientWidth + 1) { scroller = a.tagName.toLowerCase() + (a.className ? `.${a.className}` : ''); break; }
      }
      return { name: (el.getAttribute('aria-label') || el.textContent).trim(), left: Math.round(r.left), right: Math.round(r.right), outside: r.left < 0 || r.right > vw + 0.5, scroller };
    }), width);
    // reviews.md row 11 (members table cut off), a11y review HIGH: nothing outside the viewport, no scrolling container.
    assert.deepEqual(report.filter((x) => x.outside), [], `outside the ${width}px viewport`);
    assert.deepEqual(report.filter((x) => x.scroller), [], 'inside a container that scrolls sideways');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `no horizontal page scroll (overflow ${overflow}px)`); // ux.md "Width" rules

    const axe = await new AxeBuilder({ page }).withRules(['scrollable-region-focusable']).analyze();
    assert.deepEqual(axe.violations.map((v) => v.id), [], 'axe scrollable-region-focusable');
    await t.close();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// B. a11y MED: on Free the Reminders switch is disabled and does nothing.

test('on Free the Reminders switch is disabled, a click sends no PATCH /api/me and the plan explanation stays; on Household it toggles', TEST_OPTS, async () => {
  const free = await apiSignup(app, { email: uniq('ana-free'), displayName: 'Ana' });
  const t = await newPage(app);
  const { page } = t;
  await openFromMenu(t, free, 'Reminders');
  const sw = page.getByRole('switch');
  await expect(sw).toBeVisible();
  await expect(page.getByText('Email reminders need the Household plan', { exact: false })).toBeVisible(); // ux.md J16, ac-j16 Free check
  // aria-disabled="true" or the disabled attribute (either is acceptable, brief of this round).
  const disabled = await sw.evaluate((el) => el.disabled === true || el.getAttribute('aria-disabled') === 'true');
  assert.ok(disabled, 'a11y MED: the switch is disabled on Free');
  await sw.click({ force: true });
  await page.waitForTimeout(300);
  assert.equal(requestsMatching(t, 'PATCH', /^\/api\/me$/).length, 0, 'no PATCH /api/me from a click on a disabled switch');
  await expect(page.getByText('Email reminders need the Household plan', { exact: false })).toBeVisible();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await t.close();

  const paid = await apiSignup(app, { email: uniq('ana-paid'), displayName: 'Ana' });
  await upgrade(paid);
  const t2 = await newPage(app);
  await openFromMenu(t2, paid, 'Reminders');
  const sw2 = t2.page.getByRole('switch');
  await expect(sw2).toHaveAttribute('aria-checked', 'true'); // ux.md J17.1
  await expect(sw2).not.toHaveAttribute('aria-disabled', 'true');
  await sw2.click();
  await expect(sw2).toHaveAttribute('aria-checked', 'false');
  assert.equal(requestsMatching(t2, 'PATCH', /^\/api\/me$/).length, 1);
  await t2.close();
});

// ---------------------------------------------------------------------------------------------------------------
// C. a11y MED: results are announced in the status region.

test('toggling Reminders announces "Saved." in the status region', TEST_OPTS, async () => {
  const paid = await apiSignup(app, { email: uniq('ana-saved'), displayName: 'Ana' });
  await upgrade(paid);
  const t = await newPage(app);
  const { page } = t;
  await openFromMenu(t, paid, 'Reminders');
  await page.getByRole('switch').click();
  await expect(page.getByText('Saved.', { exact: true }).first()).toBeVisible(); // ux.md J17.1 "Saved." appears
  await expect(statusRegion(page).filter({ hasText: 'Saved.' }), 'a11y MED: "Saved." reaches the status region').not.toHaveCount(0);
  await t.close();
});

test('confirming "Make Sam owner" writes a confirmation naming Sam to the status region', TEST_OPTS, async () => {
  // No approved copy exists for the transfer confirmation (copy.js has none; ux.md only specifies the dialog), so the
  // assertion is: the status region is non-empty and contains 'Sam'. The wording needs human approval.
  const { ana } = await twoMemberHousehold(app, { ana: { email: uniq('ana-x'), displayName: 'Ana' }, sam: { email: uniq('sam-x'), displayName: 'Sam' } });
  const t = await newPage(app);
  const { page } = t;
  await openFromMenu(t, ana, 'Household');
  await page.getByRole('button', { name: 'Make Sam owner', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Make Sam owner', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(statusRegion(page).filter({ hasText: 'Sam' }), 'a11y MED: the transfer is announced').not.toHaveCount(0);
  await t.close();
});

// ---------------------------------------------------------------------------------------------------------------
// D. a11y MED: account menu keyboard.

test('account menu: ArrowDown/ArrowUp move between entries, Home/End jump, Tab from the last entry and a click outside close it', TEST_OPTS, async () => {
  const ana = await apiSignup(app, { email: uniq('ana-menu'), displayName: 'Ana' });
  const t = await newPage(app);
  const { page } = t;
  await useSession(t, ana);
  await page.goto('/app');
  const button = accountButton(page);
  const order = ['Plan and billing', 'Household', 'Reminders', 'Account settings', 'Sign out']; // ux.md Navigation and confirmation
  await button.click();
  await expect(menuItem(page, order[0])).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menuItem(page, order[1]), 'ArrowDown moves to the next entry').toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menuItem(page, order[2])).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(menuItem(page, order[1]), 'ArrowUp moves to the previous entry').toBeFocused();
  await page.keyboard.press('End');
  await expect(menuItem(page, order[4]), 'End jumps to the last entry').toBeFocused();
  await page.keyboard.press('Home');
  await expect(menuItem(page, order[0]), 'Home jumps to the first entry').toBeFocused();

  await page.keyboard.press('End');
  await page.keyboard.press('Tab'); // leaving the last entry closes the menu
  await expect(button, 'Tab from the last entry closes the menu').toHaveAttribute('aria-expanded', 'false');

  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('heading', { level: 1 }).click({ position: { x: 2, y: 2 } }); // click outside the menu
  await expect(button, 'a click outside closes the menu').toHaveAttribute('aria-expanded', 'false');

  await button.click();
  await page.keyboard.press('Escape'); // already works (ac-j24): guard
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await t.close();
});

// ---------------------------------------------------------------------------------------------------------------
// E. a11y LOW: the status region is not made inert by an open dialog.

test('while the "Make Sam owner" dialog is open the status region is not inert or aria-hidden', TEST_OPTS, async () => {
  const { ana } = await twoMemberHousehold(app, { ana: { email: uniq('ana-e'), displayName: 'Ana' }, sam: { email: uniq('sam-e'), displayName: 'Sam' } });
  const t = await newPage(app);
  const { page } = t;
  await openFromMenu(t, ana, 'Household');
  await page.getByRole('button', { name: 'Make Sam owner', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  // The role=status element itself and every ancestor: no inert, no aria-hidden (a write during the dialog must be exposed).
  const blocked = await page.evaluate(() => {
    const el = document.querySelector('[role="status"]');
    const bad = [];
    for (let a = el; a; a = a.parentElement) {
      if (a.hasAttribute('inert') || a.getAttribute('aria-hidden') === 'true') bad.push(a.tagName.toLowerCase() + (a.id ? `#${a.id}` : ''));
    }
    return el ? bad : ['no role=status element'];
  });
  assert.deepEqual(blocked, [], 'a11y LOW: status region exposed while a dialog is open');
  await t.close();
});
