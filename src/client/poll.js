// Polling and offline retries (design.md Rules 76, 77; ux.md J9, Screens "Server down / offline").
// `poll()` resolves true when the server answered (200, 304 or any HTTP status) and false when fetch rejected.

export const POLL_MS = 10_000;
export const MAX_RETRIES = 5;

/**
 * @param {{timers: {setInterval: Function, clearInterval: Function}, doc: {visibilityState: string,
 *   addEventListener: Function}, poll: () => Promise<boolean>, onOffline?: () => void, onOnline?: () => void,
 *   onExhausted?: () => void, onTick?: () => void, intervalMs?: number, maxRetries?: number}} options
 */
export function createPoller({ timers, doc, poll, onOffline = () => {}, onOnline = () => {}, onExhausted = () => {}, onTick = () => {}, intervalMs = POLL_MS, maxRetries = MAX_RETRIES }) {
  let failures = 0;
  let exhausted = false;
  let handle = null;

  function failed() {
    failures += 1;
    if (failures === 1) onOffline();
    if (failures > maxRetries && !exhausted) {
      exhausted = true;
      onExhausted();
    }
  }
  function succeeded() {
    if (failures > 0) onOnline();
    failures = 0;
    exhausted = false;
  }

  async function tick() {
    if (doc.visibilityState !== 'visible' || exhausted) return;
    let ok;
    try { ok = await poll(); } catch { ok = false; }
    if (ok) succeeded();
    else failed();
  }

  return {
    start() {
      if (handle !== null) return;
      handle = timers.setInterval(() => { onTick(); tick(); }, intervalMs);
      doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') tick(); });
    },
    stop() {
      if (handle !== null) timers.clearInterval(handle);
      handle = null;
    },
    /** A write's fetch rejected (Rule 77): same banner and retry count as a failed poll. */
    reportOffline() { if (!exhausted) failed(); },
    /** A write got an answer: the server is back. */
    reportOnline() { succeeded(); },
    /** "Try again": retry now and allow another round of automatic retries. */
    retryNow() {
      exhausted = false;
      failures = Math.min(failures, 1);
      return tick();
    },
    get offline() { return failures > 0; },
    tick,
  };
}

/** "Updated just now" / "Updated N min ago" from the last answer (Rule 76). */
export function updatedMinutes(lastOkMs, nowMs) {
  return Math.max(0, Math.floor((nowMs - lastOkMs) / 60_000));
}
