// Invite codes, tokens and household copy (design.md Rules 57, 64, 65; ux.md J10, J11; Open question 10).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { LINK_CODE_RE, CODE_LETTERS, spellCode, isLinkCode, isInviteToken } from '../src/shared/invites.js';
import { newLinkCode, insertWithRetry } from '../server/services/invite-codes.js';
import { errorMessage, HOUSEHOLD, JOIN, INVITE_MAIL } from '../src/shared/copy.js';
import { inviteMessage } from '../server/mail/templates.js';

describe('link codes (Rule 65)', () => {
  test('letters are A-H, J-N and P-Z: 24 letters without I and O', () => {
    assert.equal(CODE_LETTERS.length, 24);
    assert.ok(!CODE_LETTERS.includes('I'));
    assert.ok(!CODE_LETTERS.includes('O'));
  });

  test('a generated code matches [A-HJ-NP-Z]{4}-[0-9]{4}', () => {
    for (let i = 0; i < 200; i += 1) assert.match(newLinkCode(), /^[A-HJ-NP-Z]{4}-[0-9]{4}$/);
  });

  test('every character is drawn with the injected randomInt (crypto.randomInt by default)', () => {
    const calls = [];
    const code = newLinkCode((max) => { calls.push(max); return 0; });
    assert.equal(code, 'AAAA-0000');
    assert.deepEqual(calls, [24, 24, 24, 24, 10, 10, 10, 10]);
    assert.equal(newLinkCode((max) => max - 1), 'ZZZZ-9999');
  });

  test('isLinkCode and LINK_CODE_RE accept only the exact format', () => {
    assert.ok(isLinkCode('ABCD-1234'));
    for (const bad of ['abcd-1234', 'ABCI-1234', 'ABCO-1234', 'ABCD1234', 'ABCD-12345', '', null, 7]) assert.equal(isLinkCode(bad), false, String(bad));
    assert.ok(LINK_CODE_RE.test('HJKN-0099'));
  });

  test('isInviteToken accepts 43 base64url characters only', () => {
    assert.ok(isInviteToken('a'.repeat(43)));
    assert.equal(isInviteToken('a'.repeat(42)), false);
    assert.equal(isInviteToken(`${'a'.repeat(42)}=`), false);
    assert.equal(isInviteToken(undefined), false);
  });

  test('spellCode spells the characters with spaces for the accessible name', () => {
    assert.equal(spellCode('ABCD-1234'), 'A B C D - 1 2 3 4');
  });

  test('insertWithRetry retries on a UNIQUE collision and returns the code that went in', () => {
    const seen = [];
    const codes = ['AAAA-0000', 'AAAA-0000', 'BBBB-1111'];
    const code = insertWithRetry(() => codes.shift(), (c) => {
      seen.push(c);
      if (seen.length < 3) throw new Error('UNIQUE constraint failed: invites.code');
    });
    assert.equal(code, 'BBBB-1111');
    assert.equal(seen.length, 3);
  });

  test('insertWithRetry rethrows other errors and gives up after a bounded number of collisions', () => {
    assert.throws(() => insertWithRetry(() => 'AAAA-0000', () => { throw new Error('disk full'); }), /disk full/);
    let n = 0;
    assert.throws(() => insertWithRetry(() => 'AAAA-0000', () => { n += 1; throw new Error('UNIQUE constraint failed: invites.code'); }), /UNIQUE/);
    assert.ok(n > 1 && n <= 10);
  });
});

describe('household and join copy (ux.md J10, J11, J13.3; design.md API)', () => {
  test('API messages with params', () => {
    assert.equal(errorMessage('invite_invalid', { ownerLabel: 'Ana' }), 'This invite is no longer valid. Ask Ana for a new one.');
    assert.equal(errorMessage('household_full', { household: "Ana's household" }), "Ana's household already has 6 members, the most the Household plan allows.");
    assert.equal(errorMessage('household_full'), 'Household is full.');
    assert.equal(errorMessage('already_member', { email: 'sam@test.local' }), 'sam@test.local is already in this household.');
    assert.equal(errorMessage('plan_required'), 'Inviting members needs the Household plan.');
    assert.equal(errorMessage('already_in_household', { current: 'A', target: 'B' }), 'You are already in A. Joining B means leaving A. Your items stay in A.');
    assert.equal(errorMessage('confirm_mismatch', { household: "Ana's household" }), "The name you typed does not match Ana's household.");
    assert.equal(errorMessage('owner_must_transfer'), 'Make another member owner before leaving.');
    assert.equal(errorMessage('only_member'), 'Delete account to remove this household.');
  });

  test('the unknown-code fallback is NEW copy and names no owner (Open question 10)', () => {
    const text = errorMessage('invite_invalid');
    assert.ok(text.length > 0);
    assert.doesNotMatch(text, /undefined/);
  });

  test('settings strings name the person in actions (ux.md J11.1, J11.2)', () => {
    assert.equal(HOUSEHOLD.membersHeading(2, 6), 'Members (2 of 6)');
    assert.equal(HOUSEHOLD.removeLabel('Sam'), 'Remove Sam');
    assert.equal(HOUSEHOLD.makeOwnerLabel('Sam'), 'Make Sam owner');
    assert.equal(HOUSEHOLD.removeTitle('Sam', "Ana's household"), "Remove Sam from Ana's household?");
    assert.equal(HOUSEHOLD.removeText, 'They lose access straight away. Items they added stay in the list.');
    assert.equal(HOUSEHOLD.removed('Sam'), 'Sam was removed.');
    assert.equal(HOUSEHOLD.inviteSent('sam@test.local'), 'Invite sent to sam@test.local. In this test build it is in the Outbox.');
    assert.equal(HOUSEHOLD.cancelInvite('sam@test.local'), 'Cancel invite for sam@test.local');
    assert.equal(HOUSEHOLD.code('ABCD-1234'), 'Invite code: ABCD-1234');
    assert.equal(HOUSEHOLD.typeExactly("Ana's household"), "Type exactly Ana's household to continue.");
    assert.equal(HOUSEHOLD.joined('6/15/2026'), 'Joined 6/15/2026');
  });

  test('join page strings (ux.md J10.3)', () => {
    assert.equal(JOIN.invited('Ana', "Ana's household"), "Ana invited you to Ana's household on Pantry Timer.");
    assert.equal(JOIN.signUp, 'Sign up to join');
    assert.equal(JOIN.signIn, 'Sign in to join');
  });

  test('the invite email is plain text with one /join/<token> link and kind invite (Rule 90)', () => {
    const token = 'b'.repeat(43);
    const m = inviteMessage({ to: 'sam@test.local', token, ownerLabel: 'Ana', householdName: "Ana's household" });
    assert.equal(m.kind, 'invite');
    assert.equal(m.to, 'sam@test.local');
    assert.equal(m.subject, INVITE_MAIL.subject("Ana's household"));
    assert.deepEqual(m.links, [{ text: INVITE_MAIL.link, href: `/join/${token}` }]);
    assert.match(m.text, /Ana/);
  });
});
