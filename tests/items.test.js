// Unit tests for src/items.js (design.md Rules 6, 7, 8, 9, 10, 12).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseName, validateInput, sortItems, addItem, removeItem, focusAfterRemove } from '../src/items.js';

const NAME_ERROR = 'Enter a name for the item.';
const DATE_ERROR = 'Choose an expiry date.';

describe('normaliseName (Rule 7)', () => {
  test('removes control characters including tab, newline, DEL and C1 controls', () => {
    assert.equal(normaliseName('Mi\tl\nk\u0000\u007F\u0085\u009F'), 'Milk');
  });

  test('trims leading and trailing white space but keeps interior spaces', () => {
    assert.equal(normaliseName('   Oat  milk  '), 'Oat  milk');
  });

  test('keeps markup, ampersands and quotes exactly', () => {
    assert.equal(normaliseName(`<b>x</b> & "y" 'z'`), `<b>x</b> & "y" 'z'`);
  });

  test('caps at 100 code points', () => {
    assert.equal(normaliseName('a'.repeat(150)), 'a'.repeat(100));
  });

  test('never splits a surrogate pair at the 100 code point boundary', () => {
    const input = 'a'.repeat(99) + '\u{1F95B}\u{1F95B}';
    const out = normaliseName(input);
    assert.equal(Array.from(out).length, 100);
    assert.equal(out, 'a'.repeat(99) + '\u{1F95B}');
  });

  test('trims again after capping', () => {
    assert.equal(normaliseName('a'.repeat(99) + ' b'), 'a'.repeat(99));
  });

  test('strips controls before trimming so a control between spaces does not block the trim', () => {
    assert.equal(normaliseName(' \u0001 Milk \u0002 '), 'Milk');
  });

  test('returns empty for whitespace-only and control-only input', () => {
    assert.equal(normaliseName('   '), '');
    assert.equal(normaliseName('\t\n\u0000'), '');
    assert.equal(normaliseName(''), '');
  });
});

describe('validateInput (Rules 8, 9)', () => {
  test('returns ok with the normalised name and the expiry when both are valid', () => {
    assert.deepEqual(validateInput('  Milk ', '2026-06-18'), { ok: true, name: 'Milk', expiry: '2026-06-18' });
  });

  test('allows past dates', () => {
    assert.deepEqual(validateInput('Ham', '2020-01-01'), { ok: true, name: 'Ham', expiry: '2020-01-01' });
  });

  test('returns both errors when both fields are empty', () => {
    assert.deepEqual(validateInput('', ''), { ok: false, errors: { name: NAME_ERROR, date: DATE_ERROR } });
  });

  test('returns only the name error for a whitespace-only name with a valid date', () => {
    assert.deepEqual(validateInput('   ', '2026-06-18'), { ok: false, errors: { name: NAME_ERROR } });
  });

  test('returns only the date error for an invalid date', () => {
    for (const d of ['', '2026-02-29', '0099-01-01', '20260-01-01', 'tomorrow']) {
      assert.deepEqual(validateInput('Milk', d), { ok: false, errors: { date: DATE_ERROR } }, d);
    }
  });

  test('treats non-string input as empty without throwing', () => {
    assert.deepEqual(validateInput(undefined, null), { ok: false, errors: { name: NAME_ERROR, date: DATE_ERROR } });
  });
});

describe('sortItems (Rule 6)', () => {
  test('orders by expiry ascending then by id ascending', () => {
    const items = [
      { id: 3, name: 'Rice', expiry: '2026-06-25' },
      { id: 5, name: 'Jam', expiry: '2026-06-16' },
      { id: 2, name: 'Bread', expiry: '2026-06-16' },
      { id: 4, name: 'Ham', expiry: '2026-06-13' },
    ];
    assert.deepEqual(sortItems(items).map((i) => i.id), [4, 2, 5, 3]);
  });

  test('returns a new array and leaves the input untouched', () => {
    const items = [
      { id: 1, name: 'B', expiry: '2026-06-20' },
      { id: 2, name: 'A', expiry: '2026-06-10' },
    ];
    const copy = structuredClone(items);
    const out = sortItems(items);
    assert.notEqual(out, items);
    assert.deepEqual(items, copy);
  });

  test('returns an empty array for an empty list', () => {
    assert.deepEqual(sortItems([]), []);
  });

  test('sorts 10 000 items with ties in order', () => {
    const items = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, name: `n${i}`, expiry: i % 2 ? '2026-01-01' : '2025-01-01' }));
    const out = sortItems(items);
    assert.equal(out.length, 10000);
    assert.equal(out[0].id, 1);
    assert.equal(out[4999].expiry, '2025-01-01');
    assert.equal(out[5000].id, 2);
  });
});

describe('addItem (Rule 10)', () => {
  test('gives the new item id nextId and increments nextId without mutating the input', () => {
    const state = { nextId: 4, items: [{ id: 1, name: 'Rice', expiry: '2026-06-25' }] };
    const copy = structuredClone(state);
    const { state: next, item } = addItem(state, 'Milk', '2026-06-18');
    assert.deepEqual(item, { id: 4, name: 'Milk', expiry: '2026-06-18' });
    assert.deepEqual(next, { nextId: 5, items: [{ id: 1, name: 'Rice', expiry: '2026-06-25' }, item] });
    assert.deepEqual(state, copy);
    assert.notEqual(next.items, state.items);
  });

  test('allows duplicate names and dates as separate rows', () => {
    let state = { nextId: 1, items: [] };
    state = addItem(state, 'Milk', '2026-06-18').state;
    state = addItem(state, 'Milk', '2026-06-18').state;
    assert.deepEqual(state.items.map((i) => i.id), [1, 2]);
  });
});

describe('removeItem (Rules 10, 12)', () => {
  const state = {
    nextId: 3,
    items: [
      { id: 1, name: 'Rice', expiry: '2026-06-25' },
      { id: 2, name: 'Milk', expiry: '2026-06-18' },
    ],
  };

  test('removes the item, returns it and keeps nextId so ids are never reused', () => {
    const copy = structuredClone(state);
    const { state: next, removed } = removeItem(state, 1);
    assert.deepEqual(removed, { id: 1, name: 'Rice', expiry: '2026-06-25' });
    assert.deepEqual(next, { nextId: 3, items: [{ id: 2, name: 'Milk', expiry: '2026-06-18' }] });
    assert.deepEqual(state, copy);
    assert.equal(addItem(next, 'Jam', '2026-07-01').item.id, 3);
  });

  test('returns removed null and an unchanged copy when the id is absent', () => {
    const { state: next, removed } = removeItem(state, 99);
    assert.equal(removed, null);
    assert.deepEqual(next, state);
    assert.notEqual(next, state);
  });
});

describe('focusAfterRemove (Rule 12)', () => {
  test('targets the next row when a middle or first row is removed', () => {
    assert.deepEqual(focusAfterRemove([4, 2, 7], 2), { kind: 'remove', id: 7 });
    assert.deepEqual(focusAfterRemove([4, 2, 7], 4), { kind: 'remove', id: 2 });
  });

  test('targets the previous row when the last row is removed', () => {
    assert.deepEqual(focusAfterRemove([4, 2, 7], 7), { kind: 'remove', id: 2 });
  });

  test('targets the Name field when the list becomes empty', () => {
    assert.deepEqual(focusAfterRemove([4], 4), { kind: 'name' });
  });

  test('targets the Name field when the id is not in the list', () => {
    assert.deepEqual(focusAfterRemove([], 4), { kind: 'name' });
    assert.deepEqual(focusAfterRemove([1, 2], 9), { kind: 'name' });
  });
});
