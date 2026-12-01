// Test-only routes (design.md API "Test only", Rules 34, 96). Registered only when PT_ENV=test.
import { HttpError } from './respond.js';

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{clock: ReturnType<import('../clock.js').createClock>}} deps
 */
export function registerTestRoutes(router, { clock }) {
  // POST /__test/clock {iso} | {advanceMs} -> {now}
  router.add('POST', '/__test/clock', ({ body }) => {
    try {
      if (typeof body.iso === 'string') clock.advanceTo(body.iso);
      else if (typeof body.advanceMs === 'number') clock.advanceBy(body.advanceMs);
      else throw new RangeError('iso or advanceMs required');
    } catch (err) {
      if (err instanceof RangeError) throw new HttpError(400, 'bad_request');
      throw err;
    }
    return { status: 200, body: { now: clock.nowIso() } };
  });
}
