// Billing routes (design.md API "Billing (stub provider)"). GET /api/billing is S, M; writes are S+C, O; the
// webhook has no session and no CSRF, only the signature (Rules 55, 83), on the raw body up to 64 KiB.

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{billing: ReturnType<typeof import('../services/billing.js').createBillingService>,
 *   events: ReturnType<typeof import('../billing/events.js').createBillingEvents>}} deps
 */
export function registerBillingRoutes(router, { billing, events }) {
  router.add('GET', '/api/billing', ({ session }) => ({ status: 200, body: billing.state(session.userId) }), { auth: 'session' });

  router.add('POST', '/api/billing/checkout', ({ req, body, session }) => (
    { status: 201, body: billing.checkout(session.userId, body, req.headers['idempotency-key']) }
  ), { auth: 'csrf' });

  router.add('GET', '/api/billing/checkout/:id', ({ params, session }) => (
    { status: 200, body: billing.checkoutSession(session.userId, params.id) }
  ), { auth: 'session' });

  // Exists only while the provider is the stub (config refuses any other provider).
  router.add('POST', '/api/billing/checkout/:id/confirm', ({ params, session }) => (
    { status: 200, body: billing.confirm(session.userId, params.id) }
  ), { auth: 'csrf' });

  router.add('POST', '/api/billing/cancel', ({ session }) => ({ status: 200, body: billing.cancel(session.userId) }), { auth: 'csrf' });

  router.add('POST', '/api/billing/resume', ({ session }) => ({ status: 200, body: billing.resume(session.userId) }), { auth: 'csrf' });

  router.add('POST', '/api/billing/webhook', ({ req, body }) => {
    events.handleBillingEvent(body, req.headers['pt-signature']);
    return { status: 200, body: { received: true } };
  }, { rawBody: true, bodyLimit: 'webhook', skipOrigin: true });
}
