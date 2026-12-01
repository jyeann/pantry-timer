// Unit tests for src/status.js (design.md Rules 3, 4, 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAT_FIRST_DAYS, statusFor } from '../src/status.js';

test('eat-first window is fixed at 3 days', () => {
  assert.equal(EAT_FIRST_DAYS, 3);
});

const cases = [
  [-2, 'expired 2 days ago', true, true],
  [-1, 'expired 1 day ago', true, true],
  [0, 'expires today', false, true],
  [1, '1 day left', false, true],
  [3, '3 days left', false, true],
  [4, '4 days left', false, false],
  [30, '30 days left', false, false],
  [-30, 'expired 30 days ago', true, true],
];

for (const [days, phrase, expired, eatFirst] of cases) {
  test(`days ${days} gives "${phrase}", expired ${expired}, eat first ${eatFirst}`, () => {
    assert.deepEqual(statusFor(days), { days, phrase, expired, eatFirst });
  });
}
