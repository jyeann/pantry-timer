// Unit tests for src/dates.js (design.md Rules 1, 2, 9, 24).
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { todayIso, parseIsoDate, isValidIsoDate, daysBetween, formatDate, resetDateFormatters } from '../src/dates.js';

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
  resetDateFormatters();
});

/** Switch the process time zone; cached formatters keep their zone until reset (as after a real zone change). */
function useTimeZone(tz) {
  process.env.TZ = tz;
  resetDateFormatters();
}

describe('todayIso (Rule 2)', () => {
  test('returns the local calendar date zero-padded', () => {
    assert.equal(todayIso(new Date(2026, 0, 5, 12)), '2026-01-05');
  });

  test('returns the same date at 00:00:01 and 23:59:59 local time', () => {
    assert.equal(todayIso(new Date(2026, 5, 15, 0, 0, 1)), '2026-06-15');
    assert.equal(todayIso(new Date(2026, 5, 15, 23, 59, 59)), '2026-06-15');
  });

  test('uses the local date in Europe/London, not the UTC date', () => {
    process.env.TZ = 'Europe/London';
    // 00:30 BST on 15 June is 23:30 UTC on 14 June.
    assert.equal(todayIso(new Date('2026-06-14T23:30:00Z')), '2026-06-15');
  });

  test('uses the local date in America/New_York, not the UTC date', () => {
    process.env.TZ = 'America/New_York';
    // 22:00 EDT on 14 June is 02:00 UTC on 15 June.
    assert.equal(todayIso(new Date('2026-06-15T02:00:00Z')), '2026-06-14');
  });

  test('pads years under 1000 to four digits', () => {
    const d = new Date(2026, 0, 1);
    d.setFullYear(999);
    assert.equal(todayIso(d), '0999-01-01');
  });
});

describe('parseIsoDate and isValidIsoDate (Rule 9)', () => {
  test('parses a real date into numeric parts', () => {
    assert.deepEqual(parseIsoDate('2026-06-15'), { y: 2026, m: 6, d: 15 });
  });

  test('accepts 29 February in a leap year and rejects it otherwise', () => {
    assert.equal(isValidIsoDate('2028-02-29'), true);
    assert.equal(isValidIsoDate('2026-02-29'), false);
    assert.equal(isValidIsoDate('2000-02-29'), true);
    assert.equal(isValidIsoDate('2100-02-29'), false);
  });

  test('rejects month and day out of range', () => {
    for (const s of ['2026-00-10', '2026-13-01', '2026-04-31', '2026-01-00', '2026-01-32']) {
      assert.equal(isValidIsoDate(s), false, s);
      assert.equal(parseIsoDate(s), null, s);
    }
  });

  test('accepts the last day of each month', () => {
    for (const s of ['2026-01-31', '2026-04-30', '2026-12-31', '9999-12-31', '1000-01-01']) {
      assert.equal(isValidIsoDate(s), true, s);
    }
  });

  test('rejects years under 1000, five-digit years and malformed strings', () => {
    for (const s of ['0999-01-01', '0099-01-01', '20260-01-01', '2026-1-01', '2026-01-1', '', ' 2026-01-01', '2026-01-01 ', '2026/01/01', 'abcd-ef-gh']) {
      assert.equal(isValidIsoDate(s), false, JSON.stringify(s));
    }
  });

  test('rejects non-string input without throwing', () => {
    for (const v of [null, undefined, 20260101, {}, []]) {
      assert.equal(isValidIsoDate(v), false);
      assert.equal(parseIsoDate(v), null);
    }
  });
});

describe('daysBetween (Rule 1)', () => {
  test('returns 0 for the same day', () => {
    assert.equal(daysBetween('2026-06-15', '2026-06-15'), 0);
  });

  test('counts forward and backward whole days', () => {
    assert.equal(daysBetween('2026-06-15', '2026-06-18'), 3);
    assert.equal(daysBetween('2026-06-15', '2026-06-13'), -2);
    assert.equal(daysBetween('2026-06-15', '2026-06-14'), -1);
  });

  test('is exact across the Europe/London March and October changes', () => {
    process.env.TZ = 'Europe/London';
    assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
    assert.equal(daysBetween('2026-10-24', '2026-10-26'), 2);
  });

  test('is exact across the America/New_York March and November changes', () => {
    process.env.TZ = 'America/New_York';
    assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
    assert.equal(daysBetween('2026-10-31', '2026-11-02'), 2);
  });

  test('crosses leap days and year ends', () => {
    assert.equal(daysBetween('2028-02-28', '2028-03-01'), 2);
    assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
    assert.equal(daysBetween('2026-01-01', '2027-01-01'), 365);
  });

  test('returns an integer', () => {
    assert.ok(Number.isInteger(daysBetween('2026-03-01', '2026-11-30')));
  });
});

describe('formatDate (Rule 24)', () => {
  test('formats with the given locale', () => {
    assert.equal(formatDate('2026-06-18', 'en-US'), '6/18/2026');
    assert.equal(formatDate('2026-06-18', 'en-GB'), '18/06/2026');
  });

  test('keeps the calendar date in a time zone west of UTC', () => {
    useTimeZone('America/New_York');
    assert.equal(formatDate('2026-01-01', 'en-US'), '1/1/2026');
  });

  test('keeps the calendar date in a time zone east of UTC', () => {
    useTimeZone('Pacific/Kiritimati');
    assert.equal(formatDate('2026-12-31', 'en-US'), '12/31/2026');
  });

  test('picks up a time zone change after resetDateFormatters', () => {
    useTimeZone('Pacific/Pago_Pago');
    assert.equal(formatDate('2026-12-31', 'en-US'), '12/31/2026');
    useTimeZone('Pacific/Kiritimati');
    assert.equal(formatDate('2026-12-31', 'en-US'), '12/31/2026');
  });

  test('uses the default locale when none is given', () => {
    assert.equal(formatDate('2026-06-18'), new Intl.DateTimeFormat().format(new Date(2026, 5, 18, 12)));
  });

  test('builds one formatter per locale and reuses it across calls', () => {
    const Original = Intl.DateTimeFormat;
    let constructed = 0;
    Intl.DateTimeFormat = function CountingFormat(...args) {
      constructed += 1;
      return new Original(...args);
    };
    try {
      assert.equal(formatDate('2026-06-18', 'fr-CA'), '2026-06-18');
      assert.equal(formatDate('2026-06-19', 'fr-CA'), '2026-06-19');
      assert.equal(formatDate('2026-06-20', 'fr-CA'), '2026-06-20');
      assert.equal(constructed, 1);
      formatDate('2026-06-18', 'ja-JP');
      formatDate('2026-06-19', 'ja-JP');
      assert.equal(constructed, 2);
    } finally {
      Intl.DateTimeFormat = Original;
    }
  });

  test('keeps en-US and default-locale output unchanged on repeated calls', () => {
    assert.equal(formatDate('2026-06-18', 'en-US'), '6/18/2026');
    assert.equal(formatDate('2026-06-18', 'en-US'), '6/18/2026');
    const expected = new Intl.DateTimeFormat().format(new Date(2026, 5, 18, 12));
    assert.equal(formatDate('2026-06-18'), expected);
    assert.equal(formatDate('2026-06-18', undefined), expected);
  });
});
