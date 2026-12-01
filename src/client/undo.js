// The J6b Undo timer (design.md Rule 73, Rule 103; ux.md J6b). No DOM: the page feeds it activity and
// pause reasons and sends the DELETE in onCommit.

export const UNDO_WINDOW_MS = 20000;

/**
 * @template T
 * @param {{timers?: {setTimeout: Function, clearTimeout: Function}, onCommit: (entry: T, how: 'timeout' | 'replaced' | 'flush') => void,
 *   windowMs?: number}} options
 */
export function createUndo({ timers = globalThis, onCommit, windowMs = UNDO_WINDOW_MS }) {
  /** @type {T | null} */
  let pending = null;
  let timer = null;
  const pauses = new Set();

  const stop = () => {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
  };
  const schedule = () => {
    stop();
    if (pending !== null && pauses.size === 0) timer = timers.setTimeout(() => commit('timeout'), windowMs);
  };
  function take() {
    const entry = pending;
    pending = null;
    pauses.clear();
    stop();
    return entry;
  }
  function commit(how) {
    const entry = take();
    if (entry !== null) onCommit(entry, how);
    return entry;
  }

  return {
    /** A new removal; a pending one is committed at once (ux.md J6b.5). */
    start(entry) {
      if (pending !== null) commit('replaced');
      pending = entry;
      schedule();
    },
    /** keydown or pointermove anywhere: restart the full window unless paused. */
    activity() {
      if (pending !== null && pauses.size === 0) schedule();
    },
    /** @param {'focus' | 'hover'} reason */
    pause(reason) {
      if (pending === null) return;
      pauses.add(reason);
      stop();
    },
    /** @param {'focus' | 'hover'} reason leaving the last reason restarts the full window */
    resume(reason) {
      if (!pauses.delete(reason)) return;
      schedule();
    },
    /** Cancel the pending removal and return it, or null. */
    undo: () => take(),
    /** Commit now (pagehide, Rule 103). */
    flush: () => commit('flush'),
    get pending() { return pending; },
    get paused() { return pauses.size > 0; },
  };
}

/** Rule 73: Ctrl+Z / Cmd+Z is ignored while focus is in one of these. */
export function isTextField(el) {
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true;
}

/** Ctrl+Z or Cmd+Z without Alt or Shift. */
export function isUndoKey(e) {
  return (e.key === 'z' || e.key === 'Z') && Boolean(e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
}
