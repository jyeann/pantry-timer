// Plan page, checkout page and the alert dialog (ux.md J14, J15, Accessibility "Dialogs"; design.md Rules 61, 86).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, el } from './fake-dom.js';
import { planDate, describePlan, renderPlan, newIdempotencyKey } from '../src/client/plan-view.js';
import { sessionFromSearch, checkoutError } from '../src/client/checkout-view.js';
import { openAlertDialog } from '../src/client/dialog.js';

const NY = { timeZone: 'America/New_York', locale: 'en-US' };
const base = { testMode: true, canManage: true };
const free = { ...base, plan: 'free', status: 'free', renewsOn: null, endsOn: null };
const active = { ...base, plan: 'household', status: 'active', renewsOn: '2026-07-15T16:00:00.000Z', endsOn: null };
const cancelling = { ...base, plan: 'household', status: 'cancelling', renewsOn: null, endsOn: '2026-07-15T16:00:00.000Z' };

describe('describePlan (ux.md J14.1, J14.3, J15.2, J15.3)', () => {
  test('planDate shows an instant as the browser-zone calendar date (Rule 86)', () => {
    assert.equal(planDate('2026-07-15T16:00:00.000Z', NY), '7/15/2026');
    assert.equal(planDate('2026-07-15T02:00:00.000Z', NY), '7/14/2026');
  });

  test('Free owner: "Current plan: Free." and the upgrade action', () => {
    const v = describePlan(free, NY);
    assert.equal(v.line, 'Current plan: Free.');
    assert.equal(v.testMode, false);
    assert.deepEqual(v.actions, ['upgrade']);
    assert.equal(v.note, '');
  });

  test('active owner: renew date, "(test mode)" and the cancel action', () => {
    const v = describePlan(active, NY);
    assert.equal(v.line, 'Current plan: Household. Renews on 7/15/2026.');
    assert.equal(v.testMode, true);
    assert.deepEqual(v.actions, ['cancel']);
    assert.equal(v.endDate, '7/15/2026');
  });

  test('cancelling owner: "Household until <date>, then Free." and the resume action', () => {
    const v = describePlan(cancelling, NY);
    assert.equal(v.line, 'Household until 7/15/2026, then Free.');
    assert.deepEqual(v.actions, ['resume']);
  });

  test('a member sees the state but no actions, with the owner-only note', () => {
    const v = describePlan({ ...active, canManage: false }, NY);
    assert.deepEqual(v.actions, []);
    assert.equal(v.note, 'Only the owner can change the plan.');
  });

  test('a Free owner with extra members gets the ux.md J15.4 text', () => {
    const v = describePlan(free, { ...NY, memberCount: 2 });
    assert.equal(v.extraMembers, 'Free allows 1 member. Other members can view but not change the list until you upgrade or remove them.');
    assert.equal(describePlan(free, NY).extraMembers, '', 'unknown member count shows nothing');
    assert.equal(describePlan(free, { ...NY, memberCount: 1 }).extraMembers, '');
  });
});

describe('renderPlan', () => {
  function planDoc() {
    const doc = createDocument();
    const els = {
      current: el(doc, doc.body, 'p', { id: 'current' }),
      actions: el(doc, doc.body, 'div', { id: 'actions' }),
      note: el(doc, doc.body, 'p', { id: 'note', hidden: true }),
      extra: el(doc, doc.body, 'p', { id: 'extra', hidden: true }),
    };
    return { doc, els };
  }

  test('writes the state line with "(test mode)" in its own element and one button per action', () => {
    const { doc, els } = planDoc();
    const buttons = renderPlan(doc, els, describePlan(active, NY));
    assert.equal(els.current.textContent, 'Current plan: Household. Renews on 7/15/2026. (test mode)');
    assert.equal(els.current.children.at(-1).textContent, '(test mode)');
    assert.equal(els.current.children[0].textContent, 'Current plan: Household. Renews on 7/15/2026.', 'the line alone is its own element');
    assert.equal(els.actions.children.length, 1);
    assert.equal(buttons.cancel.textContent, 'Cancel Household plan');
    assert.equal(buttons.cancel.getAttribute('type'), 'button');
    assert.equal(els.note.hidden, true);
  });

  test('renders upgrade and resume labels, the note and the extra-members text as text only', () => {
    const { doc, els } = planDoc();
    const b1 = renderPlan(doc, els, describePlan(free, { ...NY, memberCount: 3 }));
    assert.equal(b1.upgrade.textContent, 'Upgrade to Household, $3 a month');
    assert.equal(els.current.textContent, 'Current plan: Free.');
    assert.equal(els.extra.hidden, false);
    const b2 = renderPlan(doc, els, describePlan(cancelling, NY));
    assert.equal(b2.resume.textContent, 'Resume Household');
    assert.equal(els.actions.children.length, 1, 'old buttons are replaced');
    assert.equal(els.extra.hidden, true);
    renderPlan(doc, els, describePlan({ ...free, canManage: false }, NY));
    assert.equal(els.note.hidden, false);
    assert.equal(els.note.textContent, 'Only the owner can change the plan.');
    assert.equal(els.actions.children.length, 0);
  });

  test('newIdempotencyKey uses randomUUID and fits the server pattern (8 to 64 of [A-Za-z0-9-])', () => {
    const k = newIdempotencyKey({ randomUUID: () => '123e4567-e89b-12d3-a456-426614174000' });
    assert.equal(k, '123e4567-e89b-12d3-a456-426614174000');
    assert.match(newIdempotencyKey(globalThis.crypto), /^[A-Za-z0-9-]{8,64}$/);
  });
});

describe('checkout view', () => {
  test('sessionFromSearch takes only a cs_test_ id (Rule 61 pattern), otherwise null', () => {
    assert.equal(sessionFromSearch('?session=cs_test_abc-DEF_123'), 'cs_test_abc-DEF_123');
    assert.equal(sessionFromSearch(''), null);
    assert.equal(sessionFromSearch('?session=cs_live_abc'), null);
    assert.equal(sessionFromSearch('?session=cs_test_<b>'), null);
    assert.equal(sessionFromSearch(`?session=cs_test_${'a'.repeat(33)}`), null);
  });

  test('checkoutError maps a response to the visible text (ux.md Screens "/checkout")', () => {
    assert.equal(checkoutError({ status: 410, body: { error: { code: 'checkout_failed' } } }), 'Test checkout could not finish. Nothing was charged. Try again.');
    assert.equal(checkoutError({ status: 500, body: null }), 'Test checkout could not finish. Nothing was charged. Try again.');
    assert.equal(checkoutError({ status: 0, body: null }), 'Test checkout could not finish. Nothing was charged. Try again.');
    assert.equal(checkoutError({ status: 403, body: { error: { code: 'owner_only' } } }), 'Only the owner can change the plan.');
    assert.equal(checkoutError({ status: 404, body: { error: { code: 'not_found' } } }), 'Test checkout could not finish. Nothing was charged. Try again.');
  });
});

describe('openAlertDialog (ux.md Accessibility "Dialogs", J15.1)', () => {
  function dialogDoc() {
    const doc = createDocument();
    const header = el(doc, doc.body, 'header');
    const main = el(doc, doc.body, 'main');
    const opener = el(doc, main, 'button', { text: 'Cancel Household plan' });
    return { doc, header, main, opener };
  }
  const options = (opener, extra = {}) => ({
    opener,
    title: 'Cancel your Household plan?',
    text: 'Your plan stays active until 7/15/2026. After that you move to Free: 1 member, 30 items, no reminders. No items are deleted.',
    safeLabel: 'Keep Household',
    actionLabel: 'Cancel plan',
    onAction: () => {},
    ...extra,
  });

  test('is an alertdialog labelled by the question and described by the consequence, with focus on the safe button and an inert background', () => {
    const { doc, header, main, opener } = dialogDoc();
    const d = openAlertDialog(doc, options(opener));
    assert.equal(d.element.getAttribute('role'), 'alertdialog');
    assert.equal(d.element.getAttribute('aria-modal'), 'true');
    const title = doc.getElementById(d.element.getAttribute('aria-labelledby'));
    const text = doc.getElementById(d.element.getAttribute('aria-describedby'));
    assert.equal(title.textContent, 'Cancel your Household plan?');
    assert.match(text.textContent, /^Your plan stays active until 7\/15\/2026\./);
    assert.equal(doc.activeElement, d.safe);
    assert.equal(d.safe.textContent, 'Keep Household');
    assert.equal(d.action.textContent, 'Cancel plan');
    assert.equal(header.hasAttribute('inert'), true);
    assert.equal(main.hasAttribute('inert'), true);
    assert.equal(d.element.hasAttribute('inert'), false);
  });

  test('Escape closes it, removes it, lifts inert and returns focus to the opener', () => {
    const { doc, main, opener } = dialogDoc();
    const d = openAlertDialog(doc, options(opener));
    const e = d.element.dispatch('keydown', { key: 'Escape' });
    assert.equal(e.defaultPrevented, true);
    assert.equal(doc.getElementById(d.element.getAttribute('aria-labelledby')), null);
    assert.equal(main.hasAttribute('inert'), false);
    assert.equal(doc.activeElement, opener);
  });

  test('the safe button closes it the same way', () => {
    const { doc, opener } = dialogDoc();
    const d = openAlertDialog(doc, options(opener));
    d.safe.click();
    assert.equal(d.element.parentNode, null);
    assert.equal(doc.activeElement, opener);
  });

  test('Tab wraps from the last button to the first and Shift+Tab from the first to the last', () => {
    const { doc, opener } = dialogDoc();
    const d = openAlertDialog(doc, options(opener));
    doc.activeElement = d.action;
    const e1 = d.element.dispatch('keydown', { key: 'Tab' });
    assert.equal(e1.defaultPrevented, true);
    assert.equal(doc.activeElement, d.safe);
    const e2 = d.element.dispatch('keydown', { key: 'Tab', shiftKey: true });
    assert.equal(e2.defaultPrevented, true);
    assert.equal(doc.activeElement, d.action);
    doc.activeElement = d.safe;
    const e3 = d.element.dispatch('keydown', { key: 'Tab' });
    assert.equal(e3.defaultPrevented, false, 'Tab inside the dialog moves normally');
  });

  test('the action button closes the dialog without restoring focus and then runs onAction', () => {
    const { doc, main, opener } = dialogDoc();
    const calls = [];
    const d = openAlertDialog(doc, options(opener, { onAction: () => calls.push(main.hasAttribute('inert')) }));
    d.action.click();
    assert.deepEqual(calls, [false]);
    assert.equal(d.element.parentNode, null);
    assert.notEqual(doc.activeElement, opener);
  });

  test('a background element that was already inert stays inert after closing', () => {
    const { doc, header, opener } = dialogDoc();
    header.setAttribute('inert', '');
    const d = openAlertDialog(doc, options(opener));
    d.close();
    assert.equal(header.hasAttribute('inert'), true);
    d.close(); // closing twice is harmless
  });
});
