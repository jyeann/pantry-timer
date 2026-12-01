// The in-process scheduler that runs the billing tick every 60 s (design.md Architecture "scheduler", Rules 85, 89).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createScheduler, SCHEDULER_INTERVAL_MS } from '../server/jobs/scheduler.js';
import { startServer } from '../server/main.js';

function fakeTimers() {
  const t = { intervals: new Map(), next: 1 };
  t.setInterval = (fn, ms) => { const id = t.next++; t.intervals.set(id, { fn, ms }); return id; };
  t.clearInterval = (id) => { t.intervals.delete(id); };
  t.fire = () => { for (const { fn } of [...t.intervals.values()]) fn(); };
  return t;
}

test('runs every task once per 60 s interval and stops cleanly', () => {
  assert.equal(SCHEDULER_INTERVAL_MS, 60_000);
  const timers = fakeTimers();
  const runs = [];
  const s = createScheduler({ timers, tasks: [() => runs.push('billing')], log: { error() {} } });
  s.start();
  s.start(); // starting twice keeps one interval
  assert.equal(timers.intervals.size, 1);
  assert.equal([...timers.intervals.values()][0].ms, 60_000);
  timers.fire();
  timers.fire();
  assert.deepEqual(runs, ['billing', 'billing']);
  s.stop();
  assert.equal(timers.intervals.size, 0);
  s.stop();
});

test('a failing task is logged and does not stop the other tasks', () => {
  const timers = fakeTimers();
  const errors = [];
  const runs = [];
  const s = createScheduler({ timers, tasks: [() => { throw new Error('boom'); }, () => runs.push('ok')], log: { error: (e) => errors.push(e.message) } });
  s.start();
  timers.fire();
  assert.deepEqual(errors, ['boom']);
  assert.deepEqual(runs, ['ok']);
  s.stop();
});

test('startServer with scheduler on ticks billing: a cancelled plan ends after its period without any request', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  const timers = fakeTimers();
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'o.jsonl'), now: '2026-06-15T16:00:00.000Z',
    scheduler: true, timers, webhookSecret: 'q'.repeat(40), log: () => {},
  });
  try {
    const hid = Number(app.db.prepare("INSERT INTO households (name, created_at) VALUES ('H', '2026-06-15T16:00:00.000Z')").run().lastInsertRowid);
    app.db.prepare("INSERT INTO subscriptions (household_id, plan, status, cancel_at_period_end, current_period_start, current_period_end, provider, provider_subscription_id, updated_at) VALUES (?, 'household', 'active', 1, '2026-06-01T00:00:00.000Z', '2026-06-15T00:00:00.000Z', 'stub', 'sub_t', '2026-06-01T00:00:00.000Z')").run(hid);
    assert.equal(timers.intervals.size, 1);
    timers.fire();
    assert.equal(app.db.prepare('SELECT status FROM subscriptions').get().status, 'ended');
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(timers.intervals.size, 0, 'close() stops the scheduler');
});
