// Item routes (design.md API "Items"). GET is S, M; writes are S+C, W (Rule 55 order enforced in server/main.js).

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{items: ReturnType<typeof import('../services/items.js').createItemService>}} deps
 */
export function registerItemRoutes(router, { items }) {
  router.add('GET', '/api/items', ({ req, res, session }) => {
    const { etag, body } = items.list(session.userId);
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag });
      res.end();
      return null;
    }
    return { status: 200, body, headers: { ETag: etag } };
  }, { auth: 'session' });

  router.add('GET', '/api/items/:id', ({ params, session }) => ({ status: 200, body: items.get(session.userId, params.id) }), { auth: 'session' });

  router.add('POST', '/api/items', ({ body, session }) => ({ status: 201, body: items.create(session.userId, body) }), { auth: 'csrf' });

  router.add('PATCH', '/api/items/:id', ({ params, body, session }) => ({ status: 200, body: items.update(session.userId, params.id, body) }), { auth: 'csrf' });

  router.add('DELETE', '/api/items/:id', ({ params, session, res }) => {
    items.remove(session.userId, params.id);
    res.writeHead(204);
    res.end();
    return null;
  }, { auth: 'csrf' });
}
