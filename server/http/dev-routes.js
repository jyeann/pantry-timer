// Dev and test routes (design.md API "Dev and test only", Rule 96). Registered only outside production; the
// pipeline also answers 404 for /dev/* in production. Writes keep the Origin check.

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{outbox: ReturnType<typeof import('../mail/outbox.js').createOutbox>}} deps
 */
export function registerDevRoutes(router, { outbox }) {
  router.add('GET', '/dev/api/outbox', () => ({ status: 200, body: { messages: outbox.list() } }));

  router.add('POST', '/dev/api/outbox/clear', ({ res }) => {
    outbox.clear();
    res.writeHead(204);
    res.end();
  });
}
