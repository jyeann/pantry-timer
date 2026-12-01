// In-process scheduler (design.md Architecture: "every 60 s, injected timers"; Rules 85, 89). Off in test unless
// PT_SCHEDULER=on. Run 4a registers the billing tick; reminders and purge join in later tickets.

export const SCHEDULER_INTERVAL_MS = 60_000;

/**
 * @param {{timers?: {setInterval: Function, clearInterval: Function}, tasks: Array<() => unknown>,
 *   log: {error: (err: unknown) => void}, intervalMs?: number}} options
 */
export function createScheduler({ timers = globalThis, tasks, log, intervalMs = SCHEDULER_INTERVAL_MS }) {
  let handle = null;
  const runAll = () => {
    for (const task of tasks) {
      try { task(); } catch (err) { log.error(err); }
    }
  };
  return {
    start() {
      if (handle !== null) return;
      handle = timers.setInterval(runAll, intervalMs);
      if (handle && typeof handle.unref === 'function') handle.unref();
    },
    stop() {
      if (handle === null) return;
      timers.clearInterval(handle);
      handle = null;
    },
  };
}
