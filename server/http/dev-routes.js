// Dev and test routes (design.md API "Dev and test only", Rules 35, 63, 96). Registered only outside production; the
// pipeline also answers 404 for /dev/* in production. Writes keep the Origin check.
import { HttpError } from './respond.js';
import { sessionCookie } from './cookies.js';

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{outbox: ReturnType<typeof import('../mail/outbox.js').createOutbox>,
 *   billing?: ReturnType<typeof import('../services/billing.js').createBillingService>,
 *   sessions?: ReturnType<typeof import('../auth/sessions.js').createSessionStore>, production?: boolean}} deps
 */
export function registerDevRoutes(router, { outbox, billing, sessions, reminders = null, production = false }) {
  router.add('GET', '/dev/api/outbox', () => ({ status: 200, body: { messages: outbox.list() } }));

  router.add('POST', '/dev/api/outbox/clear', ({ res }) => {
    outbox.clear();
    res.writeHead(204);
    res.end();
  });

  // Rule 89 forced run: no 08:00 gate, no dedupe.
  if (reminders) router.add('POST', '/dev/api/reminders/run', () => ({ status: 200, body: reminders.run({ scheduled: false }) }));

  if (!billing || !sessions) return;

  // Rule 63: 1. clock to the caller's household period end, 2. billing tick, 3. refresh the caller's session.
  router.add('POST', '/dev/api/clock/advance-to-plan-end', ({ session, token }) => {
    let now;
    try {
      now = billing.advanceToPlanEnd(session.userId);
    } catch (err) {
      if (err instanceof HttpError && err.code === 'no_subscription') throw new HttpError(409, 'no_subscription', { context: 'dev' });
      throw err;
    }
    sessions.touch(token);
    return { status: 200, body: { now }, headers: { 'Set-Cookie': sessionCookie(token, { production }) } };
  }, { auth: 'csrf' });
}
