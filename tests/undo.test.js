// createUndo: the J6b timer state machine (design.md Rule 73, Rule 103; ux.md J6b). Fake timers only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUndo, UNDO_WINDOW_MS, isTextField, isUndoKey } from '../src/client/undo.js';

function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map();
  return {
    setTimeout(fn, ms) { const id = nextId++; pending.set(id, { fn, at: now + ms }); return id; },
    clearTimeout(id) { pending.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    get count() { return pending.size; },
  };
}

function setup() {
  const timers = fakeTimers();
  const commits = [];
  const undo = createUndo({ timers, onCommit: (entry, how) => commits.push({ entry, how }) });
  return { timers, commits, undo };
}

test('the window is 20 seconds (ux.md J6b.3)', () => {
  assert.equal(UNDO_WINDOW_MS, 20000);
});

test('commits 20 s after the removal, once, and then has nothing pending (Rule 73)', () => {
  const { timers, commits, undo } = setup();
  undo.start({ id: 1, name: 'Bread' });
  assert.deepEqual(undo.pending, { id: 1, name: 'Bread' });
  timers.advance(19999);
  assert.equal(commits.length, 0);
  timers.advance(1);
  assert.deepEqual(commits, [{ entry: { id: 1, name: 'Bread' }, how: 'timeout' }]);
  assert.equal(undo.pending, null);
  timers.advance(60000);
  assert.equal(commits.length, 1);
});

test('activity (keydown or pointermove) restarts the full window', () => {
  const { timers, commits, undo } = setup();
  undo.start({ id: 1 });
  timers.advance(15000);
  undo.activity();
  timers.advance(19000);
  assert.equal(commits.length, 0);
  timers.advance(1000);
  assert.equal(commits.length, 1);
});

test('activity with nothing pending does nothing', () => {
  const { timers, undo } = setup();
  undo.activity();
  assert.equal(timers.count, 0);
});

test('focus or hover on the toast pauses; leaving both restarts the full 20 s (Rule 73, AC-J6.5)', () => {
  const { timers, commits, undo } = setup();
  undo.start({ id: 1 });
  timers.advance(5000);
  undo.pause('focus');
  timers.advance(60000);
  assert.equal(commits.length, 0);
  undo.activity(); // activity while paused does not restart the timer
  undo.pause('hover');
  undo.resume('focus');
  timers.advance(60000);
  assert.equal(commits.length, 0, 'still hovered');
  undo.resume('hover');
  timers.advance(19999);
  assert.equal(commits.length, 0);
  timers.advance(1);
  assert.equal(commits.length, 1);
});

test('resume without a pause, or with nothing pending, is harmless', () => {
  const { timers, commits, undo } = setup();
  undo.resume('focus');
  undo.pause('focus');
  assert.equal(timers.count, 0);
  undo.start({ id: 2 });
  assert.equal(undo.paused, false, 'a new removal starts unpaused');
  timers.advance(20000);
  assert.equal(commits.length, 1);
});

test('undo cancels the pending removal and returns it; nothing is committed (ux.md J6b.4)', () => {
  const { timers, commits, undo } = setup();
  undo.start({ id: 3, name: 'Milk' });
  timers.advance(10000);
  assert.deepEqual(undo.undo(), { id: 3, name: 'Milk' });
  assert.equal(undo.pending, null);
  assert.equal(undo.undo(), null);
  timers.advance(60000);
  assert.equal(commits.length, 0);
});

test('a second removal commits the first at once and starts a fresh window (ux.md J6b.5)', () => {
  const { timers, commits, undo } = setup();
  undo.start({ id: 1 });
  timers.advance(10000);
  undo.start({ id: 2 });
  assert.deepEqual(commits, [{ entry: { id: 1 }, how: 'replaced' }]);
  timers.advance(19999);
  assert.equal(commits.length, 1);
  timers.advance(1);
  assert.deepEqual(commits[1], { entry: { id: 2 }, how: 'timeout' });
});

test('flush commits the pending removal now (pagehide, Rule 103) and Undo is no longer offered', () => {
  const { timers, commits, undo } = setup();
  assert.equal(undo.flush(), null);
  undo.start({ id: 4 });
  undo.pause('focus');
  assert.deepEqual(undo.flush(), { id: 4 });
  assert.deepEqual(commits, [{ entry: { id: 4 }, how: 'flush' }]);
  assert.equal(undo.pending, null);
  timers.advance(60000);
  assert.equal(commits.length, 1);
});

test('isTextField is true for input, textarea, select and contenteditable only (Rule 73)', () => {
  const el = (tagName, extra = {}) => ({ tagName, isContentEditable: false, ...extra });
  assert.equal(isTextField(el('INPUT')), true);
  assert.equal(isTextField(el('TEXTAREA')), true);
  assert.equal(isTextField(el('SELECT')), true);
  assert.equal(isTextField(el('DIV', { isContentEditable: true })), true);
  assert.equal(isTextField(el('BUTTON')), false);
  assert.equal(isTextField(el('BODY')), false);
  assert.equal(isTextField(null), false);
});

test('isUndoKey accepts Ctrl+Z and Cmd+Z, not plain z, Alt or Shift combinations', () => {
  assert.equal(isUndoKey({ key: 'z', ctrlKey: true }), true);
  assert.equal(isUndoKey({ key: 'Z', metaKey: true }), true);
  assert.equal(isUndoKey({ key: 'z' }), false);
  assert.equal(isUndoKey({ key: 'z', ctrlKey: true, altKey: true }), false);
  assert.equal(isUndoKey({ key: 'Z', ctrlKey: true, shiftKey: true }), false);
  assert.equal(isUndoKey({ key: 'y', ctrlKey: true }), false);
});
