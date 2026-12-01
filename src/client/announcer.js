// Sync announcer (design.md Rule 76; ux.md J9).
import { syncSummary } from '../shared/sync-summary.js';

/**
 * Status-region batching (Rule 76): at most one write in any `windowMs`; changes inside the window are merged.
 * @param {{now: () => number, timers: {setTimeout: Function, clearTimeout: Function}, write: (text: string) => void,
 *   summarise?: (changes: object[]) => string, windowMs?: number}} options
 */
export function createAnnouncer({ now, timers, write, summarise = syncSummary, windowMs = 30_000 }) {
  let pending = [];
  let lastWrite = -Infinity;
  let timer = null;
  function flush() {
    timer = null;
    const text = summarise(pending);
    pending = [];
    if (!text) return;
    write(text);
    lastWrite = now();
  }
  return {
    push(changes) {
      if (!changes.length) return;
      pending.push(...changes);
      if (timer !== null) return;
      const wait = lastWrite + windowMs - now();
      if (wait <= 0) flush();
      else timer = timers.setTimeout(flush, wait);
    },
  };
}
