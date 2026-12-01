// Item routes (design.md API "Items"). GET is S, M; writes are S+C, W (Rule 55 order enforced in server/main.js).

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{items: ReturnType<typeof import('../services/items.js').createItemService>}} deps
 */
function sendFile(res, type, filename, text) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${filename}"`, 'Content-Length': body.length, 'Cache-Control': 'no-store' });
  res.end(body);
  return null;
}

export function registerItemRoutes(router, { items, exporter = null }) {
  router.add('GET', '/api/items', ({ req, res, session }) => {
    const { etag, body } = items.list(session.userId);
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag });
      res.end();
      return null;
    }
    return { status: 200, body, headers: { ETag: etag } };
  }, { auth: 'session' });

  router.add('POST', '/api/items/import', ({ req, body, session }) => (
    { status: 201, body: items.importItems(session.userId, body, req.headers['idempotency-key']) }), { auth: 'csrf', bodyLimit: 'import' });

  if (exporter) {
    // Rules 91, 92: attachments with the slug and the user's local date.
    router.add('GET', '/api/export.csv', ({ res, session }) => {
      const f = exporter.csv(session.userId);
      return sendFile(res, 'text/csv; charset=utf-8', f.filename, f.text);
    }, { auth: 'session' });
    router.add('GET', '/api/export.json', ({ res, session }) => {
      const f = exporter.json(session.userId);
      return sendFile(res, 'application/json', f.filename, f.text);
    }, { auth: 'session' });
  }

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
