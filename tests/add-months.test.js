// addMonthsUtc (design.md Interfaces: "day clamped to the month's length"; Rule 84 periods).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonthsUtc } from '../server/billing/add-months.js';

test('adds one month keeping the time of day (Rule 84 period = now to addMonthsUtc(now, 1))', () => {
  assert.equal(addMonthsUtc('2026-06-15T16:00:00.000Z', 1), '2026-07-15T16:00:00.000Z');
});

test('clamps the day to the length of the target month', () => {
  assert.equal(addMonthsUtc('2026-01-31T10:00:00.000Z', 1), '2026-02-28T10:00:00.000Z');
  assert.equal(addMonthsUtc('2028-01-31T10:00:00.000Z', 1), '2028-02-29T10:00:00.000Z');
  assert.equal(addMonthsUtc('2026-03-31T00:00:00.000Z', 1), '2026-04-30T00:00:00.000Z');
});

test('rolls over the year and supports several months and zero', () => {
  assert.equal(addMonthsUtc('2026-12-15T23:59:59.999Z', 1), '2027-01-15T23:59:59.999Z');
  assert.equal(addMonthsUtc('2026-06-15T16:00:00.000Z', 13), '2027-07-15T16:00:00.000Z');
  assert.equal(addMonthsUtc('2026-06-15T16:00:00.000Z', 0), '2026-06-15T16:00:00.000Z');
});

test('rejects a non-instant or a non-integer month count with RangeError', () => {
  assert.throws(() => addMonthsUtc('2026-06-15', 1), RangeError);
  assert.throws(() => addMonthsUtc('nope', 1), RangeError);
  assert.throws(() => addMonthsUtc('2026-06-15T16:00:00.000Z', 1.5), RangeError);
  assert.throws(() => addMonthsUtc('2026-06-15T16:00:00.000Z', -1), RangeError);
});
