// Account and session routes (design.md API "Account and session"). Route option `auth`: 'session' (S) or
// 'csrf' (S+C); the pipeline in server/main.js enforces it before the handler runs (Rule 55).
import { HttpError } from './respond.js';
import { sessionCookie, clearSessionCookie } from './cookies.js';

/**
 * @param {ReturnType<import('./router.js').createRouter>} router
 * @param {{account: ReturnType<typeof import('../services/account.js').createAccountService>, production: boolean}} deps
 */
export function registerAccountRoutes(router, { account, settings = null, production }) {
  const withCookie = (token) => ({ 'Set-Cookie': sessionCookie(token, { production }) });

  router.add('POST', '/api/users', async ({ body, ip, token }) => {
    const s = await account.signUp(body, { ip, oldToken: token });
    return { status: 201, body: { next: '/app', ...(s.invite ?? {}) }, headers: withCookie(s.token) };
  });

  router.add('POST', '/api/session', async ({ body, ip, token }) => {
    const s = await account.signIn(body, { ip, oldToken: token });
    return { status: 200, body: { next: '/app' }, headers: withCookie(s.token) };
  });

  router.add('DELETE', '/api/session', ({ token, res }) => {
    account.signOut(token);
    res.writeHead(204, { 'Set-Cookie': clearSessionCookie({ production }) });
    res.end();
  }, { auth: 'csrf' });

  router.add('GET', '/api/me', ({ session }) => {
    const me = account.me(session);
    if (!me) throw new HttpError(401, 'session_ended');
    return { status: 200, body: me };
  }, { auth: 'session' });

  if (settings) {
    router.add('PATCH', '/api/me', ({ body, session }) => {
      settings.update(session.userId, body);
      return { status: 200, body: account.me(session) };
    }, { auth: 'csrf' });

    router.add('POST', '/api/me/password', async ({ body, session, token, res }) => {
      const s = await settings.changePassword(session.userId, body, token);
      res.writeHead(204, withCookie(s.token));
      res.end();
    }, { auth: 'csrf' });

    router.add('DELETE', '/api/me', async ({ body, session, res }) => {
      await settings.deleteAccount(session.userId, body);
      res.writeHead(204, { 'Set-Cookie': clearSessionCookie({ production }) });
      res.end();
    }, { auth: 'csrf' });

    router.add('POST', '/api/reminders/off', ({ body, ip }) => ({ status: 200, body: settings.remindersOff(body, { ip }) }));
  }

  router.add('POST', '/api/password/forgot', ({ body, ip }) => {
    account.forgot(body, { ip });
    return { status: 202, body: {} };
  });

  router.add('POST', '/api/password/reset/check', ({ body, ip }) => {
    account.resetCheck(body, { ip });
    return { status: 200, body: { valid: true } };
  });

  router.add('POST', '/api/password/reset', async ({ body, ip, res }) => {
    await account.reset(body, { ip });
    res.writeHead(204);
    res.end();
  });
}
