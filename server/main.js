// Server entry (design.md Architecture, Rules 32, 37, 60, 62, 93, 94, 96, 98, 100).
// Pipeline: Host check -> security headers -> URI limit -> route -> Origin (writes) -> body limits (415) ->
// session (401) -> CSRF token (403) -> handler (Rule 55 order).
import http from 'node:http';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { createClock } from './clock.js';
import { openDatabase } from './db.js';
import { createLogger } from './log.js';
import { createRouter } from './http/router.js';
import { applySecurityHeaders, isAllowedHost, isSameOrigin, allowedOrigins, pageHeaders } from './http/security.js';
import { BODY_LIMITS, readBody, parseJsonObject } from './http/body.js';
import { HttpError, sendJson, sendError, sendBuffer, sendRedirect, errorBody } from './http/respond.js';
import { resolvePage, NOT_FOUND } from './http/pages.js';
import { buildStaticTable, loadVendorFiles, TYPES } from './http/static.js';
import { registerTestRoutes } from './http/test-routes.js';
import { registerDevRoutes } from './http/dev-routes.js';
import { registerAccountRoutes } from './http/account-routes.js';
import { parseCookies, cookieName, sessionCookie } from './http/cookies.js';
import { createSessionStore } from './auth/sessions.js';
import { createTokenStore } from './auth/tokens.js';
import { createOutbox } from './mail/outbox.js';
import { createAccountService } from './services/account.js';
import { createItemService } from './services/items.js';
import { registerItemRoutes } from './http/item-routes.js';
import { registerBillingRoutes } from './http/billing-routes.js';
import { createBillingEvents } from './billing/events.js';
import { createProvider } from './billing/provider.js';
import { createBillingService } from './services/billing.js';
import { createScheduler } from './jobs/scheduler.js';
import { createHouseholdService } from './services/household.js';
import { registerHouseholdRoutes } from './http/household-routes.js';
import { createSettingsService } from './services/account-settings.js';
import { createReminderService } from './services/reminders.js';
import { createExportService } from './services/export.js';
import { createUserRepo } from './repos/users.js';
import { createProductNameRepo } from './repos/product-names.js';
import { createOffClient } from './lookup/off-client.js';
import { createLookupService } from './services/lookup.js';
import { registerLookupRoutes } from './http/lookup-routes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MAX_URL_LENGTH = 2048;
const WRITE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/** Map startServer options onto the environment names loadConfig reads (Rule 100); options win over process.env. */
function envFromOptions(options) {
  const env = { ...process.env };
  const set = (key, value) => {
    if (value === undefined || value === null) return;
    env[key] = value instanceof Date ? value.toISOString() : String(value);
  };
  set('PT_ENV', options.env);
  set('PT_PORT', options.port);
  set('PT_DB_PATH', options.dbPath);
  set('PT_OUTBOX_PATH', options.outboxPath);
  set('PT_NOW', options.now);
  set('PT_BILLING_WEBHOOK_SECRET', options.webhookSecret);
  set('PT_LOOKUP_BASE_URL', options.lookupBaseUrl); // Rule 115: honoured only in test mode (config.js)
  if (options.scheduler !== undefined) env.PT_SCHEDULER = options.scheduler ? 'on' : 'off';
  return env;
}

function isApiPath(pathname) {
  return pathname.startsWith('/api/') || pathname.startsWith('/dev/api/') || pathname.startsWith('/__test/');
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
}

/**
 * @param {{env?: string, port?: number, dbPath?: string, outboxPath?: string, now?: string | Date, scheduler?: boolean,
 *   webhookSecret?: string, lookupBaseUrl?: string, log?: (line: string) => void, timers?: {setInterval: Function, clearInterval: Function}}} [options]
 *   webhookSecret: defaults to PT_BILLING_WEBHOOK_SECRET, random in development and test when unset (Rule 100).
 * @returns {Promise<{server: http.Server, url: string, origin: string, db: import('node:sqlite').DatabaseSync,
 *   clock: ReturnType<typeof createClock>, config: object, router: ReturnType<typeof createRouter>, pageHooks: object, close: () => Promise<void>}>}
 */
export async function startServer(options = {}) {
  const config = loadConfig(envFromOptions(options));
  const production = config.mode === 'production';
  const clock = createClock({ fixed: config.now, allowOffset: !production });
  const write = options.log ?? (config.mode === 'test' ? null : (line) => process.stdout.write(`${line}\n`));
  const log = createLogger({ write, production, clock });
  if (config.lookupBaseUrlIgnored) log.warn('PT_LOOKUP_BASE_URL ignored outside test'); // Rule 115, once at start
  const statics = buildStaticTable(ROOT, { production });
  const vendor = loadVendorFiles(path.join(ROOT, 'vendor')); // Rule 117: read once; a missing file stops start-up
  const db = openDatabase(config.dbPath, { nowIso: clock.nowIso });

  const sessions = createSessionStore({ db, clock });
  const tokens = createTokenStore({ db, clock });
  const outbox = createOutbox({ path: config.outboxPath, clock });
  const items = createItemService({ db, clock });
  // Rules 81 to 84: the stub delivers its signed events to the same handleBillingEvent as the webhook.
  const events = createBillingEvents({ db, clock, secret: config.webhookSecret, log });
  const provider = createProvider(config.billingProvider, {
    db, clock, secret: config.webhookSecret, deliver: (raw, signature) => events.handleBillingEvent(raw, signature),
  });
  const household = createHouseholdService({ db, clock, outbox, provider, log });
  const account = createAccountService({ db, clock, sessions, tokens, outbox, production, log, invites: household });
  const billing = createBillingService({ db, clock, provider });
  const settings = createSettingsService({ db, clock, sessions, tokens, provider, production });
  const limiters = [...account.limiters, ...household.limiters, ...settings.limiters];
  const reminders = createReminderService({ db, clock, tokens, outbox, origin: () => ctx.origin });
  const exporter = createExportService({ items, users: createUserRepo(db), clock });
  // Change 2: the shared name cache, the upstream client and the lookup service (Rules 105 to 116). Test mode without a
  // base URL has no upstream at all (null). PT_LOOKUP=off is config.lookupEnabled false (Rule 114).
  const productNames = createProductNameRepo(db, { log });
  const upstream = config.lookupBaseUrl === null ? null : createOffClient({ baseUrl: config.lookupBaseUrl });
  const lookup = createLookupService({
    db, clock, log, items, upstream, enabled: config.lookupEnabled, names: productNames, monotonicMs: clock.monotonicMs,
  });
  // review-round-1.md F14: lookup.purge() purges the two lookup limiters (and the cache), so the limiter task covers the
  // others only and each limiter is purged once per tick. All of them are counted by rateLimitKeyCount (Rule 111).
  const tickLimiters = [...limiters];
  limiters.push(...lookup.limiters);
  const scheduler = createScheduler({ timers: options.timers, tasks: [() => billing.tick(), () => reminders.run({ scheduled: true }), () => { for (const l of tickLimiters) l.purge(); }, () => tokens.purgeDead(), () => sessions.purgeDead(), () => lookup.purge()], log });

  const router = createRouter();
  registerAccountRoutes(router, { account, settings, production });
  registerItemRoutes(router, { items, exporter });
  registerBillingRoutes(router, { billing, events });
  registerHouseholdRoutes(router, { household });
  registerLookupRoutes(router, { lookup });
  if (config.devRoutes) registerDevRoutes(router, { outbox, billing, sessions, reminders, production });
  if (config.testRoutes) registerTestRoutes(router, { clock, db });

  const ctx = {
    config, clock, db, log, router, statics, vendor, production, port: 0, origin: '', sessions, account, items, outbox,
    productNames, upstream, lookup,
    pageHooks: { beforePage: null },
  };

  const server = http.createServer({ headersTimeout: 10_000, requestTimeout: 30_000 }, (req, res) => {
    handle(ctx, req, res);
  });

  let dbClosed = false;
  const closeDb = () => {
    if (dbClosed) return;
    dbClosed = true;
    scheduler.stop();
    db.close();
  };
  server.on('close', closeDb);

  try {
    await listen(server, config.port);
  } catch (err) {
    closeDb();
    throw err;
  }
  ctx.port = server.address().port;
  if (config.scheduler) scheduler.start();
  ctx.origin = `http://127.0.0.1:${ctx.port}`;

  const close = () => new Promise((resolve) => {
    if (!server.listening) { closeDb(); resolve(); return; }
    server.close(() => resolve());
    server.closeAllConnections();
  });

  return { server, url: ctx.origin, origin: ctx.origin, db, clock, config, router, pageHooks: ctx.pageHooks, outbox, limiters, close,
    /** Total keys held by every in-memory limiter (test seam for the tick purge, design.md 103a (c)). */
    rateLimitKeyCount: () => limiters.reduce((n, l) => n + l.size(), 0) };
}

function sendPage(ctx, res, name, status) {
  const body = ctx.statics.pages.get(name) ?? Buffer.from('Not found');
  // Rule 118: only a page answered with 200 may carry page-scoped headers (today: /app/scan).
  if (status === 200) for (const [k, v] of Object.entries(pageHeaders(name))) res.setHeader(k, v);
  sendBuffer(res, status, body, TYPES.html);
}

/** Cookie value of the session cookie, or undefined. */
function tokenFrom(ctx, req) {
  return parseCookies(req.headers.cookie)[cookieName({ production: ctx.production })];
}

/** Valid session for the request (Rules 52, 102); a slid session gets a fresh cookie on this response. */
function sessionFrom(ctx, req, res, token) {
  const session = ctx.sessions.lookup(token);
  if (session && session.refreshed) res.setHeader('Set-Cookie', sessionCookie(token, { production: ctx.production }));
  return session;
}

async function handleApi(ctx, req, res, url, state) {
  const { pathname } = url;
  if (pathname.startsWith('/dev/') && !ctx.config.devRoutes) throw new HttpError(404, 'not_found');
  const m = ctx.router.match(req.method, pathname);
  if (!m) throw new HttpError(404, 'not_found');
  state.route = m.pattern;
  let body = {};
  if (WRITE_METHODS.has(req.method)) {
    if (!m.options.skipOrigin && !isSameOrigin(req.headers, ctx.origin, allowedOrigins(ctx.port))) throw new HttpError(403, 'csrf_failed');
    const buf = await readBody(req, BODY_LIMITS[m.options.bodyLimit ?? 'default']);
    body = m.options.rawBody ? buf : parseJsonObject(buf, req.headers['content-type']);
  }
  const token = tokenFrom(ctx, req);
  let session = null;
  if (m.options.auth) {
    session = sessionFrom(ctx, req, res, token);
    if (!session) throw new HttpError(401, 'session_ended');
    state.userId = session.userId;
    if (m.options.auth === 'csrf' && !ctx.sessions.csrfMatches(session, req.headers['x-csrf-token'])) throw new HttpError(403, 'csrf_failed');
  }
  const ip = req.socket.remoteAddress ?? '';
  const result = await m.handler({ req, res, url, params: m.params, body, ctx, session, token, ip });
  if (result && !res.headersSent) sendJson(res, result.status, result.body, result.headers);
}

function handlePage(ctx, req, res, url, state) {
  const { pathname } = url;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendPage(ctx, res, NOT_FOUND.page, 404);
    return;
  }
  const vendored = ctx.vendor.get(pathname);
  if (vendored) {
    state.route = '/vendor/*'; // Rule 117: global headers, GET and HEAD only
    sendBuffer(res, 200, vendored.body, vendored.type);
    return;
  }
  const asset = ctx.statics.assets.get(pathname);
  if (asset) {
    state.route = pathname.startsWith('/src/') ? '/src/*' : pathname.startsWith('/fonts/') ? '/fonts/*' : pathname;
    sendBuffer(res, 200, asset.body, asset.type);
    return;
  }
  const session = sessionFrom(ctx, req, res, tokenFrom(ctx, req));
  if (session) state.userId = session.userId;
  const pageSession = session ? { householdId: ctx.account.householdIdOf(session.userId) } : null;
  const r = resolvePage(pathname, {
    session: pageSession,
    hasPage: (n) => ctx.statics.pages.has(n),
    dev: ctx.config.devRoutes,
    itemIsLive: (id) => ctx.items.isLive(session.userId, id),
  });
  state.route = r.route ?? '(not-found)';
  if (ctx.pageHooks.beforePage) ctx.pageHooks.beforePage(pathname);
  if ('redirect' in r) sendRedirect(res, r.redirect, r.status);
  else sendPage(ctx, res, r.page, r.status);
}

async function handle(ctx, req, res) {
  const started = process.hrtime.bigint();
  const reqId = randomBytes(6).toString('base64url');
  const state = { route: '(unmatched)', api: false, userId: undefined };
  res.on('finish', () => {
    const ms = Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10;
    ctx.log.request({ reqId, method: req.method, route: state.route, status: res.statusCode, ms, userId: state.userId });
  });
  applySecurityHeaders(res);
  try {
    if (!isAllowedHost(req.headers.host, ctx.port)) {
      state.route = '(bad-host)';
      res.writeHead(400, { 'Content-Length': 0 });
      res.end();
      return;
    }
    if (req.url.length > MAX_URL_LENGTH) { state.api = true; throw new HttpError(414, 'uri_too_long'); }
    if (!req.url.startsWith('/')) { state.api = true; throw new HttpError(400, 'bad_request'); }
    const url = new URL(req.url, ctx.origin);
    state.api = isApiPath(url.pathname);
    if (state.api) await handleApi(ctx, req, res, url, state);
    else handlePage(ctx, req, res, url, state);
  } catch (err) {
    respondToError(ctx, res, err, state, reqId);
  }
}

function respondToError(ctx, res, err, state, reqId) {
  if (res.headersSent) {
    ctx.log.error(err, reqId);
    res.destroy();
    return;
  }
  if (err instanceof HttpError) {
    if (state.api || err.status === 414 || err.status === 413 || err.status === 415) sendError(res, err);
    else sendPage(ctx, res, NOT_FOUND.page, err.status);
    return;
  }
  ctx.log.error(err, reqId);
  if (state.api) sendJson(res, 500, errorBody('server_error'));
  else sendPage(ctx, res, 'server-error', 500);
}
