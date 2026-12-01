// Poller, announcer and import panel logic (design.md Rules 76, 77, 79; ux.md J8, J9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPoller, updatedMinutes } from '../src/client/poll.js';
import { createAnnouncer } from '../src/client/announcer.js';
import { readLocalList, shouldOffer, describeImport, setFlag, removeLocalCopy, DISMISSED_KEY, IMPORTED_KEY } from '../src/client/import-panel.js';

function fakeTimers() {
  let t = 0;
  const jobs = [];
  return {
    now: () => t,
    setInterval: (fn, ms) => { const j = { fn, ms, at: t + ms, every: true }; jobs.push(j); return j; },
    clearInterval: (j) => { j.dead = true; },
    setTimeout: (fn, ms) => { const j = { fn, ms, at: t + ms, every: false }; jobs.push(j); return j; },
    clearTimeout: (j) => { j.dead = true; },
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        const next = jobs.filter((j) => !j.dead && j.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        t = next.at;
        if (next.every) next.at += next.ms; else next.dead = true;
        next.fn();
        await new Promise((r) => setImmediate(r));
      }
      t = end;
    },
  };
}
const fakeDoc = () => {
  const listeners = {};
  return { visibilityState: 'visible', addEventListener: (k, fn) => { listeners[k] = fn; }, fire: (k) => listeners[k]() };
};

test('the poller polls every 10 s while visible and at once on becoming visible', async () => {
  const timers = fakeTimers();
  const doc = fakeDoc();
  let calls = 0;
  const p = createPoller({ timers, doc, poll: async () => { calls += 1; return true; } });
  p.start();
  p.start();
  await timers.advance(20000);
  assert.equal(calls, 2);
  doc.visibilityState = 'hidden';
  await timers.advance(10000);
  assert.equal(calls, 2);
  doc.visibilityState = 'visible';
  doc.fire('visibilitychange');
  await new Promise((r) => setImmediate(r));
  assert.equal(calls, 3);
  p.stop();
  await timers.advance(30000);
  assert.equal(calls, 3);
});

test('after a network failure the poller retries 5 times, then gives up until Try again', async () => {
  const timers = fakeTimers();
  const events = [];
  let up = false;
  const p = createPoller({
    timers, doc: fakeDoc(), poll: async () => { if (!up) throw new Error('down'); return true; },
    onOffline: () => events.push('offline'), onOnline: () => events.push('online'), onExhausted: () => events.push('exhausted'),
  });
  p.start();
  p.reportOffline();
  assert.equal(p.offline, true);
  await timers.advance(50000);
  assert.deepEqual(events, ['offline', 'exhausted']);
  await timers.advance(30000);
  up = true;
  await p.retryNow();
  assert.deepEqual(events, ['offline', 'exhausted', 'online']);
  assert.equal(p.offline, false);
  p.reportOnline();
});

test('the announcer writes at most once per 30 s and merges changes inside the window', async () => {
  const timers = fakeTimers();
  const writes = [];
  const a = createAnnouncer({ now: timers.now, timers, write: (t) => writes.push([timers.now(), t]) });
  a.push([]);
  a.push([{ kind: 'added', by: 'Ana' }]);
  await timers.advance(10000);
  a.push([{ kind: 'added', by: 'Ana' }]);
  await timers.advance(5000);
  a.push([{ kind: 'added', by: 'Ana' }]);
  await timers.advance(20000);
  assert.deepEqual(writes, [[0, 'List updated: 1 item added by Ana.'], [30000, 'List updated: 2 items added by Ana.']]);
});

test('updatedMinutes counts whole minutes', () => {
  assert.equal(updatedMinutes(0, 59000), 0);
  assert.equal(updatedMinutes(0, 125000), 2);
  assert.equal(updatedMinutes(10, 0), 0);
});

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
const BASE = JSON.stringify({ version: 1, nextId: 3, items: [{ id: 1, name: 'Milk', expiry: '2026-06-18' }, { id: 2, name: 'Ham', expiry: '2026-06-14' }] });

test('the import panel is offered for a readable or unreadable base list unless dismissed or imported', () => {
  const s = memStorage({ 'pantry-timer': BASE });
  const local = readLocalList(s);
  assert.equal(local.items.length, 2);
  assert.equal(shouldOffer(s, local), true);
  setFlag(s, DISMISSED_KEY);
  assert.equal(shouldOffer(s, local), false);
  assert.equal(shouldOffer(s, local, true), true, 'Settings ignores both flags');
  const s2 = memStorage({ 'pantry-timer': BASE, [IMPORTED_KEY]: '1' });
  assert.equal(shouldOffer(s2, readLocalList(s2)), false);
  const empty = memStorage();
  assert.equal(shouldOffer(empty, readLocalList(empty), true), false);
  const bad = memStorage({ 'pantry-timer': '{nope' });
  assert.equal(readLocalList(bad).unreadable, true);
  assert.equal(shouldOffer(bad, readLocalList(bad)), true);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(readLocalList(blocked).items.length, 0);
  setFlag(blocked, DISMISSED_KEY);
  assert.equal(removeLocalCopy(blocked), false);
  assert.equal(removeLocalCopy(s), true);
  assert.equal(s.getItem('pantry-timer'), null);
  assert.equal(s.getItem(DISMISSED_KEY), '1', 'only pantry-timer is removed');
});

test('describeImport gives the J8 texts with the plural rule and the items that fit', () => {
  const local = readLocalList(memStorage({ 'pantry-timer': BASE }));
  const all = describeImport({ local, plan: 'free', serverCount: 0, household: "Ana's household" });
  assert.equal(all.body, "This browser has 2 items from the earlier Pantry Timer. Add them to Ana's household?");
  assert.equal(all.limit, '');
  assert.equal(all.button, 'Import 2 items');
  assert.deepEqual(all.items.map((i) => i.name), ['Ham', 'Milk']);
  const some = describeImport({ local, plan: 'free', serverCount: 29, household: 'H' });
  assert.equal(some.button, 'Import 1 item');
  assert.match(some.limit, /only 1 of these 2 fit/);
  const bad = describeImport({ local: { unreadable: true, items: [] }, plan: 'free', serverCount: 0, household: 'H' });
  assert.equal(bad.body, 'The list saved in this browser could not be read, so there is nothing to import.');
});
