// Plan limits on the list (design.md Rules 68, 70; ux.md J13.1, J15.3, J15.4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitWarning, limitSuffix, counterText, extraMembersNotice } from '../src/shared/plans.js';

test('limitWarning is empty on Free below 25 items and on Household at any count', () => {
  assert.equal(limitWarning('free', 0), '');
  assert.equal(limitWarning('free', 24), '');
  assert.equal(limitWarning('household', 25), '');
  assert.equal(limitWarning('household', 999), '');
});

test('limitWarning counts down "N left on Free. Upgrade for unlimited items." from 25 to 30 (Rule 70)', () => {
  assert.equal(limitWarning('free', 25), '5 left on Free. Upgrade for unlimited items.');
  assert.equal(limitWarning('free', 29), '1 left on Free. Upgrade for unlimited items.');
  assert.equal(limitWarning('free', 30), '0 left on Free. Upgrade for unlimited items.');
});

test('limitWarning over 30 on Free gives the over-limit text with the count (Rule 70, ux.md J15.3)', () => {
  assert.equal(limitWarning('free', 31),
    'You have 31 items; Free holds 30. You can view, edit and remove items, but not add new ones until you are under 30.');
  assert.equal(limitWarning('free', 1000).startsWith('You have 1000 items; Free holds 30.'), true);
});

test('limitSuffix matches the announcement suffixes of ux.md Copy at the boundaries', () => {
  assert.equal(limitSuffix('free', 25), ' 5 left on Free.');
  assert.equal(limitSuffix('free', 30), ' You have reached 30 of 30.');
  assert.equal(limitSuffix('free', 31), '');
  assert.equal(limitSuffix('household', 30), '');
});

test('counterText for 25 on Free and 31 on Household (ux.md AC-J13.1, AC-J14.3)', () => {
  assert.equal(counterText('free', 25), '25 of 30 items (Free plan)');
  assert.equal(counterText('household', 31), '31 items (Household, up to 1,000)');
});

test('extraMembersNotice shows only to the owner of a Free household with more than one member (ux.md J15.4)', () => {
  const text = 'Free allows 1 member. Other members can view but not change the list until you upgrade or remove them.';
  assert.equal(extraMembersNotice({ plan: 'free', role: 'owner', memberCount: 2 }), text);
  assert.equal(extraMembersNotice({ plan: 'free', role: 'owner', memberCount: 1 }), '');
  assert.equal(extraMembersNotice({ plan: 'free', role: 'member', memberCount: 2 }), '');
  assert.equal(extraMembersNotice({ plan: 'household', role: 'owner', memberCount: 3 }), '');
  assert.equal(extraMembersNotice({ plan: 'free', role: 'owner' }), '');
});
