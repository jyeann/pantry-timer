// Lookup route (design.md API POST /api/lookup, Rule 105, ADR-0009). S+C with a 1,024-byte body cap; the Origin, body,
// session and CSRF checks run in the pipeline (server/main.js) before the handler. Reads body.barcode only (the service).

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{lookup: ReturnType<typeof import('../services/lookup.js').createLookupService>}} deps
 */
export function registerLookupRoutes(router, { lookup }) {
  router.add('POST', '/api/lookup', async ({ body, session }) => (
    { status: 200, body: await lookup.lookup(session.userId, body) }), { auth: 'csrf', bodyLimit: 'lookup' });
}
