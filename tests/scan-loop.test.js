// src/client/scan/scan-loop.js (design.md Rule 121; ticket T3 steps 4 and 6). Fake timers throughout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScanLoop, INTERVAL_MS, HINT_MS, MAX_ERRORS } from '../src/client/scan/scan-loop.js';

function fakeTimers() {
  let now = 0;
  let seq = 0;
  const timeouts = new Map();
  const intervals = new Map();
  return {
    setTimeout(fn, ms) { seq += 1; timeouts.set(seq, { fn, at: now + ms }); return seq; },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(fn, ms) { seq += 1; intervals.set(seq, { fn, ms, next: now + ms }); return seq; },
    clearInterval(id) { intervals.delete(id); },
    /** Move time forward in 1 ms steps, firing due timers; await microtasks between interval runs. */
    async advance(ms) {
      for (let i = 0; i < ms; i += 1) {
        now += 1;
        for (const [id, t] of [...timeouts]) if (t.at <= now) { timeouts.delete(id); t.fn(); }
        for (const t of [...intervals.values()]) if (t.next <= now) { t.next += t.ms; t.fn(); await flush(); }
      }
    },
    get active() { return timeouts.size + intervals.size; },
  };
}
const flush = () => new Promise((r) => setImmediate(r));

function setup({ results = [], readyState = 4, detect } = {}) {
  const timers = fakeTimers();
  const video = { readyState };
  const codes = [];
  let hints = 0;
  let fails = 0;
  let calls = 0;
  const queue = [...results];
  const detector = {
    detect: detect ?? (async (v) => { calls += 1; assert.equal(v, video); const r = queue.shift(); if (r instanceof Error) throw r; return r ?? []; }),
  };
  const loop = createScanLoop({ detector, video, timers, onCode: (d) => codes.push(d), onHint: () => { hints += 1; }, onFail: () => { fails += 1; } });
  return { timers, video, loop, codes, get hints() { return hints; }, get fails() { return fails; }, get calls() { return calls; } };
}

test('defaults: 200 ms, 30 s hint, 10 errors', () => {
  assert.equal(INTERVAL_MS, 200);
  assert.equal(HINT_MS, 30000);
  assert.equal(MAX_ERRORS, 10);
});

test('nothing happens before start', async () => {
  const s = setup({ results: [[{ rawValue: '5449000000996' }]] });
  await s.timers.advance(1000);
  assert.equal(s.calls, 0);
});

test('detects every 200 ms and the first valid read wins, stopping the loop', async () => {
  const s = setup({ results: [[], [{ rawValue: '123' }, { rawValue: '5449000000997' }], [{ rawValue: '4006381333931' }, { rawValue: '5 449000 000996' }], [{ rawValue: '96385074' }]] });
  s.loop.start();
  await s.timers.advance(199);
  assert.equal(s.calls, 0);
  await s.timers.advance(1);
  assert.equal(s.calls, 1);
  await s.timers.advance(400);
  assert.deepEqual(s.codes, ['4006381333931'], 'invalid reads ignored, first valid result wins');
  assert.equal(s.calls, 3);
  await s.timers.advance(1000);
  assert.equal(s.calls, 3, 'stopped after the read');
  assert.equal(s.timers.active, 0);
});

test('strips spaces and hyphens from rawValue before checking', async () => {
  const s = setup({ results: [[{ rawValue: '5-449000-000996' }]] });
  s.loop.start();
  await s.timers.advance(200);
  assert.deepEqual(s.codes, ['5449000000996']);
});

test('does not call detect while the video has no current frame (readyState < 2)', async () => {
  const s = setup({ readyState: 1, results: [[{ rawValue: '5449000000996' }]] });
  s.loop.start();
  await s.timers.advance(600);
  assert.equal(s.calls, 0);
  s.video.readyState = 2;
  await s.timers.advance(200);
  assert.deepEqual(s.codes, ['5449000000996']);
});

test('one detect at a time: a slow detect is not overlapped', async () => {
  let running = 0;
  let max = 0;
  let n = 0;
  const pending = [];
  const s = setup({ detect: () => { n += 1; running += 1; max = Math.max(max, running); return new Promise((r) => pending.push(() => { running -= 1; r([]); })); } });
  s.loop.start();
  await s.timers.advance(1000);
  assert.equal(n, 1);
  assert.equal(max, 1);
  pending.shift()();
  await flush();
  await s.timers.advance(200);
  assert.equal(n, 2);
  s.loop.stop();
});

test('the 30 s hint fires once and the loop keeps running', async () => {
  const s = setup();
  s.loop.start();
  await s.timers.advance(29999);
  assert.equal(s.hints, 0);
  await s.timers.advance(1);
  assert.equal(s.hints, 1);
  await s.timers.advance(31000);
  assert.equal(s.hints, 1);
  assert.ok(s.timers.active > 0, 'still scanning');
  s.loop.stop();
  assert.equal(s.timers.active, 0);
});

test('detector exceptions are ignored for a frame; 10 in a row stop with onFail', async () => {
  const err = new Error('boom');
  const s = setup({ results: [err, err, err, [], ...Array(10).fill(err), [{ rawValue: '5449000000996' }]] });
  s.loop.start();
  await s.timers.advance(200 * 4);
  assert.equal(s.fails, 0, 'a success resets the count');
  await s.timers.advance(200 * 9);
  assert.equal(s.fails, 0);
  await s.timers.advance(200);
  assert.equal(s.fails, 1);
  await s.timers.advance(1000);
  assert.deepEqual(s.codes, []);
  assert.equal(s.timers.active, 0);
});

test('stop() during a pending detect drops its result', async () => {
  let release;
  const s = setup({ detect: () => new Promise((r) => { release = () => r([{ rawValue: '5449000000996' }]); }) });
  s.loop.start();
  await s.timers.advance(200);
  s.loop.stop();
  release();
  await flush();
  assert.deepEqual(s.codes, []);
});

test('results that are not arrays or lack rawValue are ignored', async () => {
  const s = setup({ results: [null, [{}], [{ rawValue: 5449000000996 }], [{ rawValue: '96385074' }]] });
  s.loop.start();
  await s.timers.advance(800);
  assert.deepEqual(s.codes, ['96385074']);
});

test('start twice does not start two loops', async () => {
  const s = setup();
  s.loop.start();
  s.loop.start();
  await s.timers.advance(200);
  assert.equal(s.calls, 1);
  s.loop.stop();
});

test('onHint and onFail are optional', async () => {
  const timers = fakeTimers();
  const loop = createScanLoop({ detector: { detect: async () => { throw new Error('x'); } }, video: { readyState: 4 }, timers, hintMs: 100, maxErrors: 1, onCode: () => {} });
  loop.start();
  await timers.advance(200);
  assert.equal(timers.active, 0, 'stopped after one error with the default onFail');
  const loop2 = createScanLoop({ detector: { detect: async () => [] }, video: { readyState: 4 }, timers, hintMs: 100, onCode: () => {} });
  loop2.start();
  await timers.advance(100);
  loop2.stop();
});
