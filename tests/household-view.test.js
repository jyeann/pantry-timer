// /settings/household view, copy-link and typed confirmation (ux.md J10.2, J11, J13.3, J15.4, Accessibility
// "Typed confirmation"; design.md Rules 65, 80).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, el } from './fake-dom.js';
import { describeHousehold, renderMembers, renderCode, copyLink, joinTarget } from '../src/client/household-view.js';
import { wireTypedConfirmation } from '../src/client/forms.js';

const NY = { timeZone: 'America/New_York', locale: 'en-US' };
const ana = { userId: 1, label: 'Ana', email: 'ana@test.local', role: 'owner', joinedAt: '2026-06-15T16:00:00.000Z' };
const sam = { userId: 2, label: 'Sam', email: 'sam@test.local', role: 'member', joinedAt: '2026-06-16T03:00:00.000Z' };
const owned = { name: "Ana's household", role: 'owner', plan: 'household', memberLimit: 6, members: [ana, sam], invites: [], link: null };

describe('describeHousehold', () => {
  test('heading "Members (N of 6)", roles in words, joined dates in the browser zone', () => {
    const v = describeHousehold(owned, { meId: 1, ...NY });
    assert.equal(v.heading, 'Members (2 of 6)');
    assert.deepEqual(v.members.map((m) => [m.label, m.email, m.role, m.joined]), [
      ['Ana', 'ana@test.local', 'Owner', 'Joined 6/15/2026'],
      ['Sam', 'sam@test.local', 'Member', 'Joined 6/15/2026'],
    ]);
  });

  test('the owner gets "Make Sam owner" and "Remove Sam" on other rows only (ux.md J11.1)', () => {
    const v = describeHousehold(owned, { meId: 1, ...NY });
    assert.deepEqual(v.members[0].actions, []);
    assert.deepEqual(v.members[1].actions.map((a) => [a.kind, a.label]), [['owner', 'Make Sam owner'], ['remove', 'Remove Sam']]);
  });

  test('a member sees no row actions and no invite area, and may leave', () => {
    const v = describeHousehold({ ...owned, role: 'member' }, { meId: 2, ...NY });
    assert.ok(v.members.every((m) => m.actions.length === 0));
    assert.equal(v.invite, 'none');
    assert.equal(v.leave, 'leave');
  });

  test('invite area: open on Household, the plan text on Free, "full" at 6 members (ux.md J13.3, Screens)', () => {
    assert.equal(describeHousehold(owned, { meId: 1, ...NY }).invite, 'invite');
    assert.equal(describeHousehold({ ...owned, plan: 'free' }, { meId: 1, ...NY }).invite, 'plan');
    const six = Array.from({ length: 6 }, (_, i) => ({ ...sam, userId: i + 1, role: i === 0 ? 'owner' : 'member' }));
    assert.equal(describeHousehold({ ...owned, members: six }, { meId: 1, ...NY }).invite, 'full');
  });

  test('leave: the only member gets "only"; an owner with members is blocked', () => {
    assert.equal(describeHousehold({ ...owned, members: [ana] }, { meId: 1, ...NY }).leave, 'only');
    assert.equal(describeHousehold(owned, { meId: 1, ...NY }).leave, 'owner');
  });

  test('a Free owner with extra members gets the ux.md J15.4 text', () => {
    assert.match(describeHousehold({ ...owned, plan: 'free' }, { meId: 1, ...NY }).extraMembers, /^Free allows 1 member\./);
    assert.equal(describeHousehold(owned, { meId: 1, ...NY }).extraMembers, '');
  });
});

describe('renderMembers', () => {
  test('builds a table with caption and th scope headers, and a card list, with named action buttons', () => {
    const doc = createDocument();
    const els = { table: el(doc, doc.body, 'div'), cards: el(doc, doc.body, 'ul'), heading: el(doc, doc.body, 'h2') };
    const clicks = [];
    renderMembers(doc, els, describeHousehold(owned, { meId: 1, ...NY }), (kind, member, button) => clicks.push([kind, member.userId, button.textContent]));
    assert.equal(els.heading.textContent, 'Members (2 of 6)');
    const all = [...els.table.walk()];
    const caption = all.find((e) => e.tagName === 'CAPTION');
    assert.equal(caption.textContent, 'Members (2 of 6)');
    const cols = all.filter((e) => e.tagName === 'TH' && e.getAttribute('scope') === 'col');
    assert.equal(cols.length, 5);
    assert.equal(all.filter((e) => e.tagName === 'TH' && e.getAttribute('scope') === 'row').length, 2);
    const cards = els.cards.children.filter((c) => c.tagName === 'LI');
    assert.equal(cards.length, 2);
    assert.match(cards[1].textContent, /sam@test\.local/);
    const removeButtons = [...els.table.walk(), ...els.cards.walk()].filter((e) => e.tagName === 'BUTTON' && e.textContent === 'Remove Sam');
    assert.equal(removeButtons.length, 2);
    removeButtons[0].click();
    const owner = [...els.cards.walk()].find((e) => e.tagName === 'BUTTON' && e.textContent === 'Make Sam owner');
    owner.click();
    assert.deepEqual(clicks, [['remove', 2, 'Remove Sam'], ['owner', 2, 'Make Sam owner']]);
  });

  test('member names stay text (no markup)', () => {
    const doc = createDocument();
    const els = { table: el(doc, doc.body, 'div'), cards: el(doc, doc.body, 'ul'), heading: el(doc, doc.body, 'h2') };
    const evil = { ...sam, label: '<b>x</b>' };
    renderMembers(doc, els, describeHousehold({ ...owned, members: [ana, evil] }, { meId: 1, ...NY }), () => {});
    assert.ok([...els.table.walk()].every((e) => e.tagName !== 'B'));
    assert.match(els.table.textContent, /<b>x<\/b>/);
  });
});

describe('renderCode', () => {
  test('"Invite code: ABCD-1234" with the code spelled with spaces as its accessible name (Rule 65)', () => {
    const doc = createDocument();
    const p = el(doc, doc.body, 'p');
    renderCode(doc, p, 'ABCD-1234');
    assert.equal(p.textContent, 'Invite code: ABCD-1234');
    const span = p.children.find((c) => c.tagName === 'SPAN');
    assert.equal(span.getAttribute('aria-label'), 'A B C D - 1 2 3 4');
    assert.equal(span.getAttribute('role'), 'img');
  });
});

describe('copyLink (ux.md J10.2)', () => {
  function input(value) {
    return { value, focused: false, selected: false, focus() { this.focused = true; }, select() { this.selected = true; } };
  }

  test('copies through the Clipboard API', async () => {
    const written = [];
    const field = input('/join/ABCD-1234');
    const ok = await copyLink({ input: field, clipboard: { writeText: async (t) => { written.push(t); } }, doc: { execCommand: () => false } });
    assert.equal(ok, true);
    assert.deepEqual(written, ['/join/ABCD-1234']);
  });

  test('falls back to execCommand("copy") on the selected field', async () => {
    const field = input('/join/ABCD-1234');
    const ok = await copyLink({ input: field, clipboard: { writeText: () => Promise.reject(new Error('denied')) }, doc: { execCommand: (c) => c === 'copy' } });
    assert.equal(ok, true);
    assert.equal(field.selected, true);
  });

  test('reports failure and leaves the field text selected when both fail or there is no clipboard', async () => {
    const field = input('/join/ABCD-1234');
    assert.equal(await copyLink({ input: field, clipboard: undefined, doc: { execCommand: () => { throw new Error('x'); } } }), false);
    assert.equal(field.selected, true);
    assert.equal(field.focused, true);
  });
});

describe('joinTarget', () => {
  test('the code or token from /join/<code>, or null', () => {
    assert.equal(joinTarget('/join/ABCD-1234'), 'ABCD-1234');
    assert.equal(joinTarget(`/join/${'a'.repeat(43)}`), 'a'.repeat(43));
    assert.equal(joinTarget('/join/'), null);
    assert.equal(joinTarget('/join/a/b'), null);
    assert.equal(joinTarget('/join/%3Cx%3E'), null);
  });
});

describe('wireTypedConfirmation (Rule 80)', () => {
  function setup(value) {
    const doc = createDocument();
    const field = el(doc, doc.body, 'input', { id: 'confirm' });
    el(doc, doc.body, 'p', { id: 'confirm-error', hidden: true });
    const hint = el(doc, doc.body, 'p', { id: 'confirm-hint' });
    const button = el(doc, doc.body, 'button');
    const calls = [];
    const api = wireTypedConfirmation({ doc, input: field, button, hint, value, onConfirm: () => calls.push('confirm'), mismatch: 'No match.' });
    return { doc, field, hint, button, calls, api };
  }

  test('the button keeps aria-disabled="true" and the hint stays visible until the value matches exactly', () => {
    const { field, hint, button } = setup("Ana's household");
    assert.equal(hint.textContent, "Type exactly Ana's household to continue.");
    assert.equal(button.getAttribute('aria-disabled'), 'true');
    field.value = "ana's household";
    field.dispatch('input');
    assert.equal(button.getAttribute('aria-disabled'), 'true');
    field.value = "Ana's household";
    field.dispatch('input');
    assert.equal(button.getAttribute('aria-disabled'), null);
    assert.equal(hint.hidden, false);
  });

  test('pressing it with a mismatch shows the error under the field and focuses it; a match confirms', () => {
    const { doc, field, button, calls } = setup('X');
    field.value = 'Y';
    button.click();
    assert.deepEqual(calls, []);
    assert.equal(doc.getElementById('confirm-error').textContent, 'No match.');
    assert.equal(field.getAttribute('aria-invalid'), 'true');
    assert.equal(doc.activeElement, field);
    field.value = 'X';
    field.dispatch('input');
    button.click();
    assert.deepEqual(calls, ['confirm']);
  });
});
