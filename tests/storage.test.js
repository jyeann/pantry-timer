// Unit tests for src/storage.js (design.md Rules 14 to 19).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, BACKUP_KEY, PROBE_KEY, parseStored, serialise, createStore } from '../src/storage.js';

const EMPTY = { nextId: 1, items: [] };
const SAMPLE = {
  nextId: 4,
  items: [
    { id: 1, name: 'Rice', expiry: '2026-06-25' },
    { id: 2, name: 'Bread', expiry: '2026-06-16' },
    { id: 3, name: 'Eggs', expiry: '2026-06-20' },
  ],
};
const SAMPLE_JSON = '{"version":1,"nextId":4,"items":[{"id":1,"name":"Rice","expiry":"2026-06-25"},{"id":2,"name":"Bread","expiry":"2026-06-16"},{"id":3,"name":"Eggs","expiry":"2026-06-20"}]}';

/** In-memory Storage-like fake with optional failures and a write log. */
function fakeStorage(initial = {}, fail = {}) {
  const data = new Map(Object.entries(initial));
  const log = [];
  return {
    data,
    log,
    fail,
    getItem(k) {
      if (fail.getItem) throw new Error('getItem blocked');
      return data.has(k) ? data.get(k) : null;
    },
    setItem(k, v) {
      if (fail.setItem === true || (typeof fail.setItem === 'function' && fail.setItem(k))) throw new Error('QuotaExceededError');
      log.push(['set', k]);
      data.set(k, String(v));
    },
    removeItem(k) {
      if (fail.removeItem) throw new Error('removeItem blocked');
      log.push(['remove', k]);
      data.delete(k);
    },
  };
}

describe('keys', () => {
  test('uses the documented key names', () => {
    assert.equal(STORAGE_KEY, 'pantry-timer');
    assert.equal(BACKUP_KEY, 'pantry-timer.corrupt');
    assert.equal(PROBE_KEY, 'pantry-timer.probe');
  });
});

describe('serialise (Rule 14)', () => {
  test('writes version 1 JSON with items in id order', () => {
    const shuffled = { nextId: 4, items: [SAMPLE.items[2], SAMPLE.items[0], SAMPLE.items[1]] };
    assert.equal(serialise(shuffled), SAMPLE_JSON);
  });

  test('round-trips through parseStored', () => {
    assert.deepEqual(parseStored(serialise(SAMPLE)), { state: SAMPLE, unreadable: false });
  });
});

describe('parseStored (Rule 15)', () => {
  test('treats a missing key as a normal first visit', () => {
    assert.deepEqual(parseStored(null), { state: EMPTY, unreadable: false });
  });

  test('reads a valid value', () => {
    assert.deepEqual(parseStored(SAMPLE_JSON), { state: SAMPLE, unreadable: false });
  });

  test('reads an empty valid list', () => {
    assert.deepEqual(parseStored('{"version":1,"nextId":7,"items":[]}'), { state: { nextId: 7, items: [] }, unreadable: false });
  });

  const bad = {
    'corrupt JSON': '{"version":1,',
    'empty string': '',
    'JSON null': 'null',
    'an array': '[]',
    'a number': '42',
    'wrong version': '{"version":2,"nextId":1,"items":[]}',
    'missing version': '{"nextId":1,"items":[]}',
    'items not an array': '{"version":1,"nextId":1,"items":{}}',
    'nextId not an integer': '{"version":1,"nextId":1.5,"items":[]}',
    'nextId a string': '{"version":1,"nextId":"2","items":[]}',
    'nextId zero': '{"version":1,"nextId":0,"items":[]}',
    'nextId unsafe': '{"version":1,"nextId":9007199254740993,"items":[]}',
    'nextId at MAX_SAFE_INTEGER': '{"version":1,"nextId":9007199254740991,"items":[]}',
    'nextId not above every id': '{"version":1,"nextId":2,"items":[{"id":2,"name":"A","expiry":"2026-06-15"}]}',
    'duplicate ids': '{"version":1,"nextId":3,"items":[{"id":1,"name":"A","expiry":"2026-06-15"},{"id":1,"name":"B","expiry":"2026-06-15"}]}',
    'id zero': '{"version":1,"nextId":3,"items":[{"id":0,"name":"A","expiry":"2026-06-15"}]}',
    'id negative': '{"version":1,"nextId":3,"items":[{"id":-1,"name":"A","expiry":"2026-06-15"}]}',
    'id a string': '{"version":1,"nextId":3,"items":[{"id":"1","name":"A","expiry":"2026-06-15"}]}',
    'item null': '{"version":1,"nextId":3,"items":[null]}',
    'item an array': '{"version":1,"nextId":3,"items":[[1,"A","2026-06-15"]]}',
    'empty name': '{"version":1,"nextId":3,"items":[{"id":1,"name":"","expiry":"2026-06-15"}]}',
    'name not normalised': '{"version":1,"nextId":3,"items":[{"id":1,"name":" A","expiry":"2026-06-15"}]}',
    'name with a control character': '{"version":1,"nextId":3,"items":[{"id":1,"name":"A\\u0000B","expiry":"2026-06-15"}]}',
    'name not a string': '{"version":1,"nextId":3,"items":[{"id":1,"name":5,"expiry":"2026-06-15"}]}',
    'invalid expiry': '{"version":1,"nextId":3,"items":[{"id":1,"name":"A","expiry":"2026-02-29"}]}',
    'missing expiry': '{"version":1,"nextId":3,"items":[{"id":1,"name":"A"}]}',
    'extra item key': '{"version":1,"nextId":3,"items":[{"id":1,"name":"A","expiry":"2026-06-15","x":1}]}',
  };

  for (const [label, raw] of Object.entries(bad)) {
    test(`treats ${label} as unreadable and starts empty`, () => {
      assert.deepEqual(parseStored(raw), { state: EMPTY, unreadable: true });
    });
  }

  test('accepts nextId one below MAX_SAFE_INTEGER', () => {
    const nextId = Number.MAX_SAFE_INTEGER - 1;
    assert.deepEqual(parseStored(`{"version":1,"nextId":${nextId},"items":[]}`), { state: { nextId, items: [] }, unreadable: false });
  });

  test('never keeps part of a bad list', () => {
    const raw = '{"version":1,"nextId":3,"items":[{"id":1,"name":"Good","expiry":"2026-06-15"},{"id":2,"name":"","expiry":"2026-06-15"}]}';
    assert.deepEqual(parseStored(raw).state.items, []);
  });

  test('returns items in id order and a fresh object', () => {
    const raw = '{"version":1,"nextId":9,"items":[{"id":5,"name":"B","expiry":"2026-06-15"},{"id":2,"name":"A","expiry":"2026-06-15"}]}';
    assert.deepEqual(parseStored(raw).state.items.map((i) => i.id), [2, 5]);
  });
});

describe('createStore load (Rules 15, 16, 17)', () => {
  test('loads an empty ok state on a first visit and probes once', () => {
    const s = fakeStorage();
    const store = createStore(() => s);
    assert.deepEqual(store.load(), { state: EMPTY, mode: 'ok', unreadable: false });
    assert.deepEqual(s.log, [['set', PROBE_KEY], ['remove', PROBE_KEY]]);
    assert.equal(s.data.has(PROBE_KEY), false);
    assert.equal(store.mode, 'ok');
  });

  test('loads saved items', () => {
    const store = createStore(() => fakeStorage({ [STORAGE_KEY]: SAMPLE_JSON }));
    assert.deepEqual(store.load(), { state: SAMPLE, mode: 'ok', unreadable: false });
  });

  test('copies an unreadable value to the backup key before the probe and leaves the main key', () => {
    const s = fakeStorage({ [STORAGE_KEY]: 'not json' });
    const result = createStore(() => s).load();
    assert.deepEqual(result, { state: EMPTY, mode: 'ok', unreadable: true });
    assert.equal(s.data.get(BACKUP_KEY), 'not json');
    assert.equal(s.data.get(STORAGE_KEY), 'not json');
    assert.deepEqual(s.log[0], ['set', BACKUP_KEY]);
  });

  test('writes the backup only once', () => {
    const s = fakeStorage({ [STORAGE_KEY]: 'first bad', [BACKUP_KEY]: 'older bad' });
    createStore(() => s).load();
    assert.equal(s.data.get(BACKUP_KEY), 'older bad');
    assert.ok(!s.log.some(([, k]) => k === BACKUP_KEY));
  });

  test('ignores a failing backup write and then reports blocked from the probe', () => {
    const s = fakeStorage({ [STORAGE_KEY]: 'bad' }, { setItem: true });
    assert.deepEqual(createStore(() => s).load(), { state: EMPTY, mode: 'blocked', unreadable: true });
  });

  test('is blocked with an empty state when getStorage throws', () => {
    const store = createStore(() => { throw new Error('SecurityError'); });
    assert.deepEqual(store.load(), { state: EMPTY, mode: 'blocked', unreadable: false });
    assert.equal(store.mode, 'blocked');
  });

  test('is blocked with an empty state when getStorage returns nothing', () => {
    assert.deepEqual(createStore(() => null).load(), { state: EMPTY, mode: 'blocked', unreadable: false });
  });

  test('is blocked with an empty state when getItem throws', () => {
    const s = fakeStorage({ [STORAGE_KEY]: SAMPLE_JSON }, { getItem: true });
    assert.deepEqual(createStore(() => s).load(), { state: EMPTY, mode: 'blocked', unreadable: false });
  });

  test('keeps the items read when only the probe write fails', () => {
    const s = fakeStorage({ [STORAGE_KEY]: SAMPLE_JSON }, { setItem: true });
    assert.deepEqual(createStore(() => s).load(), { state: SAMPLE, mode: 'blocked', unreadable: false });
  });

  test('is blocked when the probe removal fails', () => {
    const s = fakeStorage({}, { removeItem: true });
    assert.equal(createStore(() => s).load().mode, 'blocked');
  });
});

describe('createStore save (Rules 14, 18)', () => {
  test('writes serialise(state) to the main key and returns true', () => {
    const s = fakeStorage();
    const store = createStore(() => s);
    store.load();
    assert.equal(store.save(SAMPLE), true);
    assert.equal(s.data.get(STORAGE_KEY), SAMPLE_JSON);
  });

  test('returns false and switches to blocked when setItem throws, without throwing', () => {
    const s = fakeStorage();
    const store = createStore(() => s);
    store.load();
    s.fail.setItem = true;
    assert.equal(store.save(SAMPLE), false);
    assert.equal(store.mode, 'blocked');
  });

  test('returns false in blocked mode without touching storage', () => {
    const store = createStore(() => { throw new Error('blocked'); });
    store.load();
    assert.equal(store.save(SAMPLE), false);
  });
});

describe('createStore mutate (Rules 18, 19)', () => {
  test('re-reads the key before each change so another tab is merged and ids stay unique', () => {
    const s = fakeStorage();
    const store = createStore(() => s);
    store.load();
    store.mutate((st) => ({ nextId: st.nextId + 1, items: [...st.items, { id: st.nextId, name: 'Milk', expiry: '2026-06-18' }] }));
    // Another tab adds item 2 directly.
    s.data.set(STORAGE_KEY, '{"version":1,"nextId":3,"items":[{"id":1,"name":"Milk","expiry":"2026-06-18"},{"id":2,"name":"Jam","expiry":"2026-07-01"}]}');
    const next = store.mutate((st) => ({ nextId: st.nextId + 1, items: [...st.items, { id: st.nextId, name: 'Ham', expiry: '2026-06-13' }] }));
    assert.deepEqual(next.items.map((i) => i.id), [1, 2, 3]);
    assert.equal(next.nextId, 4);
    assert.deepEqual(parseStored(s.data.get(STORAGE_KEY)).state, next);
  });

  test('applies the change to the in-memory state when the fresh value is unreadable', () => {
    const s = fakeStorage({ [STORAGE_KEY]: SAMPLE_JSON });
    const store = createStore(() => s);
    store.load();
    s.data.set(STORAGE_KEY, 'garbage');
    const next = store.mutate((st) => ({ ...st, items: st.items.filter((i) => i.id !== 1) }));
    assert.deepEqual(next.items.map((i) => i.id), [2, 3]);
    assert.deepEqual(parseStored(s.data.get(STORAGE_KEY)).state, next);
  });

  test('treats a key removed by another tab as a readable empty list (Rules 15, 19)', () => {
    const s = fakeStorage({ [STORAGE_KEY]: SAMPLE_JSON });
    const store = createStore(() => s);
    store.load();
    s.data.delete(STORAGE_KEY);
    const next = store.mutate((st) => st);
    assert.deepEqual(next, EMPTY);
  });

  test('keeps the change in memory and switches to blocked when the save fails', () => {
    const s = fakeStorage();
    const store = createStore(() => s);
    store.load();
    s.fail.setItem = true;
    const next = store.mutate((st) => ({ nextId: 2, items: [{ id: 1, name: 'Milk', expiry: '2026-06-18' }] }));
    assert.equal(next.items.length, 1);
    assert.equal(store.mode, 'blocked');
    // Later changes build on the in-memory state.
    const after = store.mutate((st) => ({ nextId: st.nextId + 1, items: [...st.items, { id: st.nextId, name: 'Jam', expiry: '2026-07-01' }] }));
    assert.deepEqual(after.items.map((i) => i.id), [1, 2]);
  });

  test('uses the in-memory state when the re-read throws', () => {
    const s = fakeStorage({ [STORAGE_KEY]: SAMPLE_JSON });
    const store = createStore(() => s);
    store.load();
    s.fail.getItem = true;
    const next = store.mutate((st) => ({ ...st, items: st.items.slice(1) }));
    assert.deepEqual(next.items.map((i) => i.id), [2, 3]);
  });

  test('works in memory only when storage is blocked from the start', () => {
    const store = createStore(() => { throw new Error('blocked'); });
    store.load();
    const next = store.mutate((st) => ({ nextId: st.nextId + 1, items: [{ id: st.nextId, name: 'Milk', expiry: '2026-06-18' }] }));
    assert.deepEqual(next, { nextId: 2, items: [{ id: 1, name: 'Milk', expiry: '2026-06-18' }] });
    assert.equal(store.mode, 'blocked');
  });
});
