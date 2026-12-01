// Scan loop (design.md Rule 121): every 200 ms, one detect at a time, while the video has a frame. The first
// result that passes the Rule 104 checks wins; invalid reads are ignored; 10 detector errors in a row give up.
import { stripBarcode, barcodeProblem } from '../../shared/barcode.js';

export const INTERVAL_MS = 200;
export const HINT_MS = 30000;
export const MAX_ERRORS = 10;
/** HTMLMediaElement.HAVE_CURRENT_DATA */
const HAVE_CURRENT_DATA = 2;

/**
 * @param {{detector: {detect: (v: any) => Promise<Array<{rawValue?: unknown}>>}, video: {readyState: number},
 *   timers: {setInterval: Function, clearInterval: Function, setTimeout: Function, clearTimeout: Function},
 *   intervalMs?: number, hintMs?: number, maxErrors?: number,
 *   onCode: (digits: string) => void, onHint?: () => void, onFail?: () => void}} o
 * onCode and onFail run after the loop has stopped; the caller stops the camera first thing in them.
 */
export function createScanLoop({
  detector, video, timers, intervalMs = INTERVAL_MS, hintMs = HINT_MS, maxErrors = MAX_ERRORS,
  onCode, onHint = () => {}, onFail = () => {},
}) {
  let interval = null;
  let hint = null;
  let busy = false;
  let errors = 0;
  /** Bumped on stop so a detect that resolves later is ignored. */
  let run = 0;

  function stop() {
    run += 1;
    if (interval !== null) timers.clearInterval(interval);
    if (hint !== null) timers.clearTimeout(hint);
    interval = null;
    hint = null;
    busy = false;
  }

  function firstValid(results) {
    if (!Array.isArray(results)) return null;
    for (const r of results) {
      const digits = stripBarcode(r && r.rawValue);
      if (barcodeProblem(digits) === null) return digits;
    }
    return null;
  }

  async function tick(mine) {
    if (busy || mine !== run || !(video.readyState >= HAVE_CURRENT_DATA)) return;
    busy = true;
    let results;
    try {
      results = await detector.detect(video);
    } catch {
      if (mine !== run) return;
      busy = false;
      errors += 1;
      if (errors >= maxErrors) { stop(); onFail(); }
      return;
    }
    if (mine !== run) return;
    busy = false;
    errors = 0;
    const digits = firstValid(results);
    if (digits !== null) { stop(); onCode(digits); }
  }

  function start() {
    if (interval !== null) return;
    run += 1;
    errors = 0;
    const mine = run;
    interval = timers.setInterval(() => { tick(mine); }, intervalMs);
    hint = timers.setTimeout(() => { hint = null; onHint(); }, hintMs);
  }

  return { start, stop };
}
