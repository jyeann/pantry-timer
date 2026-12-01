// design.md Rules 34, 35, 36: injected server clock, pinned clock, offset only outside production.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClock, toIso } from '../server/clock.js';

const T0 = '2026-06-15T16:00:00.000Z';

test('a pinned clock returns the same instant until moved (Rule 34)', () => {
  const clock = createClock({ fixed: T0, allowOffset: true });
  assert.equal(clock.nowIso(), T0);
  assert.equal(clock.now().toISOString(), T0);
  assert.equal(clock.nowIso(), T0);
  assert.equal(clock.isFixed, true);
});

test('an unpinned clock follows the injected time source', () => {
  let t = Date.parse(T0);
  const clock = createClock({ source: () => t });
  assert.equal(clock.nowIso(), T0);
  t += 1500;
  assert.equal(clock.nowIso(), '2026-06-15T16:00:01.500Z');
  assert.equal(clock.isFixed, false);
});

test('the default source is real time', () => {
  const clock = createClock();
  const iso = clock.nowIso();
  assert.match(iso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

test('advanceTo moves the clock to an instant through an offset (Rule 35)', () => {
  let t = Date.parse(T0);
  const clock = createClock({ source: () => t, allowOffset: true });
  clock.advanceTo('2026-07-15T16:00:00.000Z');
  assert.equal(clock.nowIso(), '2026-07-15T16:00:00.000Z');
  t += 1000;
  assert.equal(clock.nowIso(), '2026-07-15T16:00:01.000Z');
});

test('advanceBy adds milliseconds; a pinned clock stays pinned afterwards', () => {
  const clock = createClock({ fixed: T0, allowOffset: true });
  clock.advanceBy(60_000);
  assert.equal(clock.nowIso(), '2026-06-15T16:01:00.000Z');
  assert.equal(clock.nowIso(), '2026-06-15T16:01:00.000Z');
});

test('production has no offset: advanceTo and advanceBy throw (Rule 35)', () => {
  const clock = createClock({ allowOffset: false });
  assert.throws(() => clock.advanceTo(T0), /offset/);
  assert.throws(() => clock.advanceBy(1), /offset/);
  assert.equal(clock.canAdvance, false);
});

test('rejects an invalid pinned instant or target', () => {
  assert.throws(() => createClock({ fixed: 'nope' }), RangeError);
  assert.throws(() => createClock({ fixed: '2026-06-15' }), RangeError);
  const clock = createClock({ fixed: T0, allowOffset: true });
  assert.throws(() => clock.advanceTo('later'), RangeError);
  assert.throws(() => clock.advanceBy(Number.NaN), RangeError);
  assert.throws(() => clock.advanceBy('5'), RangeError);
});

test('toIso formats an instant as ISO UTC with milliseconds (Rule 36)', () => {
  assert.equal(toIso(Date.parse(T0)), T0);
  assert.equal(toIso(new Date(T0)), T0);
});
