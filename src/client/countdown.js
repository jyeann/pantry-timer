// One-second countdown with injected timers (base Rule 26; design.md Rule 56 sign-in lock, ux.md J4.5).

/**
 * @param {{timers: {setInterval: Function, clearInterval: Function}, seconds: number,
 *   onTick: (secondsLeft: number) => void, onDone: () => void}} options
 */
export function createCountdown({ timers, seconds, onTick, onDone }) {
  let left = seconds;
  let id = null;
  const stop = () => {
    if (id !== null) timers.clearInterval(id);
    id = null;
  };
  return {
    start() {
      stop();
      left = seconds;
      onTick(left);
      id = timers.setInterval(() => {
        left -= 1;
        if (left > 0) { onTick(left); return; }
        stop();
        onDone();
      }, 1000);
    },
    stop,
  };
}
