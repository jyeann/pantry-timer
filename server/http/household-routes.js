// Household, invite, join and member routes (design.md API "Household, invites, members"). Auth options are
// enforced by the pipeline in server/main.js before the handler runs (Rule 55).

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{household: ReturnType<typeof import('../services/household.js').createHouseholdService>}} deps
 */
export function registerHouseholdRoutes(router, { household }) {
  const noContent = (res) => {
    res.writeHead(204);
    res.end();
    return null;
  };

  router.add('POST', '/api/households', ({ session }) => ({ status: 201, body: household.create(session.userId) }), { auth: 'csrf' });

  router.add('GET', '/api/household', ({ session }) => ({ status: 200, body: household.get(session.userId) }), { auth: 'session' });

  router.add('POST', '/api/household/invites', ({ session, body }) => (
    { status: 201, body: household.createInvite(session.userId, body) }
  ), { auth: 'csrf' });

  router.add('DELETE', '/api/household/invites/:id', ({ session, params, res }) => {
    household.cancelInvite(session.userId, params.id);
    return noContent(res);
  }, { auth: 'csrf' });

  router.add('POST', '/api/household/link', ({ session }) => ({ status: 201, body: household.makeLink(session.userId) }), { auth: 'csrf' });

  router.add('GET', '/api/invites/:code', ({ params, ip }) => ({ status: 200, body: household.lookup(params.code, ip) }));

  router.add('POST', '/api/join', ({ session, body, ip }) => ({ status: 200, body: household.join(session.userId, body, ip) }), { auth: 'csrf' });

  router.add('DELETE', '/api/household/members/:userId', ({ session, params, res }) => {
    household.removeMember(session.userId, params.userId);
    return noContent(res);
  }, { auth: 'csrf' });

  router.add('POST', '/api/household/members/:userId/owner', ({ session, params, res }) => {
    household.transferOwnership(session.userId, params.userId);
    return noContent(res);
  }, { auth: 'csrf' });

  router.add('POST', '/api/household/leave', ({ session, body, res }) => {
    household.leave(session.userId, body);
    return noContent(res);
  }, { auth: 'csrf' });
}
