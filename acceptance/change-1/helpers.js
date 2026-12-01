// Shared setup for the change-1 ux.md AC-J1..AC-J23 checks (design.md Rules 99 and 100, ux.md "UI acceptance checks").
// Human-owned: read-only during a harness run. One server per startApp() call, so tests never share state.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

// Chromium is preinstalled; never run `playwright install` (base design.md Open question 1).
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/opt/pw-browsers';
const { chromium } = await import('playwright');
const { expect: baseExpect } = await import('playwright/test');

/** Short waits keep a missing feature from hanging the run (as base helpers). */
export const TIMEOUT = 5000;
export const expect = baseExpect.configure({ timeout: TIMEOUT });
/** node:test options for browser checks; sign-up and sign-in run scrypt (design.md Rule 48ff), so allow time. */
export const TEST_OPTS = { timeout: 120000 };

/** Server instant pinned through PT_NOW / startServer({now}) (design.md Rule 99). */
export const SERVER_NOW = '2026-06-15T16:00:00.000Z';
/** Browser clock, the same instant in America/New_York (design.md Rule 99, ux.md setup). */
export const BROWSER_NOW = '2026-06-15T12:00:00-04:00';
/** "+N" is counted from this date (ux.md setup). */
export const TODAY = '2026-06-15';
/** Default password used by ux.md checks (AC-J2). */
export const PASSWORD = 'password1';

const SERVER_MAIN = new URL('../../server/main.js', import.meta.url);
/** Test-only webhook secret (32+ chars, design.md Rules 83, 97, 100); not a real secret, used only when the caller gives none. */
const TEST_WEBHOOK_SECRET = 'test-only-webhook-secret-0123456789abcdef';

/** ux.md "+N": 2026-06-15 plus N calendar days as YYYY-MM-DD (negative N allowed). */
export function plusDays(n) {
  const [y, m, d] = TODAY.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Load startServer from server/main.js (design.md Module layout); a missing server is reported as such, not as a helper bug. */
async function loadStartServer() {
  let mod;
  try {
    mod = await import(SERVER_MAIN.href);
  } catch (err) {
    if (err && err.code === 'ERR_MODULE_NOT_FOUND' && String(err.message).includes(SERVER_MAIN.pathname)) {
      throw new Error(`server not found: ${SERVER_MAIN.pathname} does not exist yet (design.md Module layout, Rule 100: server/main.js exports startServer)`, { cause: err });
    }
    throw err;
  }
  if (typeof mod.startServer !== 'function') {
    throw new Error('server/main.js has no exported function startServer (design.md Rule 100)');
  }
  return mod.startServer;
}

/**
 * Start one test server on a free port in a fresh mkdtemp directory (design.md Rule 100).
 * Returns {url, origin, db, clock, close, dir, dbPath, outboxPath, newPage}. close() closes pages, browser, server and removes the dir.
 */
export async function startApp(options = {}) {
  const startServer = await loadStartServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  const dbPath = path.join(dir, 'pantry-timer.db');
  const outboxPath = path.join(dir, 'outbox.jsonl');
  // Caller options (webhookSecret or any other startServer option, design.md Rule 100) override these defaults.
  const serverOptions = { env: 'test', port: 0, dbPath, outboxPath, now: SERVER_NOW, scheduler: false, webhookSecret: TEST_WEBHOOK_SECRET, ...options };
  let server;
  try {
    server = await startServer(serverOptions);
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
  const origin = server.origin ?? new URL(server.url).origin;
  let browser = null;
  const contexts = new Set();
  const app = {
    url: server.url,
    origin,
    db: server.db,
    clock: server.clock,
    /** Webhook secret the server was started with, for signing stub events (design.md Rule 83). */
    webhookSecret: serverOptions.webhookSecret,
    dir,
    dbPath,
    outboxPath,
    /** One Chromium per app, launched on first use (API-only tests never start it). */
    async browser() {
      browser ??= await chromium.launch();
      return browser;
    },
    /** New browser context + page per check (design.md Rule 99). See newPage below. */
    newPage: (opts) => newPage(app, opts),
    _contexts: contexts,
    async close() {
      for (const c of contexts) await c.close().catch(() => {});
      contexts.clear();
      if (browser) await browser.close().catch(() => {});
      browser = null;
      try {
        if (typeof server.close === 'function') await server.close();
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  };
  return app;
}

/**
 * Fresh context: en-US, America/New_York, 1280x800, baseURL = server origin, clock installed BEFORE any goto
 * (design.md Rule 99; ux.md setup). Records every request and installs the AC-J23 own-origin guard.
 * options: viewport, colorScheme, initScript (fn or {fn,arg}), permissions, goto (path to open, default none).
 * Returns {page, context, requests, blocked, failed, assertOwnOrigin(), close()}.
 */
export async function newPage(app, options = {}) {
  const browser = await app.browser();
  const context = await browser.newContext({
    baseURL: app.origin,
    locale: 'en-US',
    timezoneId: 'America/New_York',
    viewport: options.viewport ?? { width: 1280, height: 800 },
    colorScheme: options.colorScheme ?? 'light',
    permissions: options.permissions ?? [],
  });
  app._contexts.add(context);
  context.setDefaultTimeout(TIMEOUT);
  context.setDefaultNavigationTimeout(TIMEOUT * 2);
  const t = { app, context, requests: [], blocked: [], failed: [] };
  recordRequests(t);
  await installOriginGuard(t);
  const page = await context.newPage();
  t.page = page;
  await page.clock.install({ time: new Date(BROWSER_NOW) });
  if (options.initScript) {
    const s = options.initScript;
    if (typeof s === 'function') await page.addInitScript(s);
    else await page.addInitScript(s.fn, s.arg);
  }
  t.assertOwnOrigin = () => assertOwnOrigin(t);
  t.close = async () => {
    app._contexts.delete(context);
    await context.close();
    assertOwnOrigin(t);
  };
  if (options.goto) await page.goto(options.goto);
  return t;
}

/** Request recorder: every request of the context as {method, url, origin, path, resourceType} (ux.md "Every check records requests", AC-J23.3). */
function recordRequests(t) {
  t.context.on('request', (req) => {
    const u = new URL(req.url());
    t.requests.push({ method: req.method(), url: req.url(), origin: u.origin, path: u.pathname + u.search, resourceType: req.resourceType() });
  });
}

/** AC-J23.1 guard: route('**') continues own-origin requests and aborts every other origin; aborted or failed foreign requests are kept. */
async function installOriginGuard(t) {
  await t.context.route('**', (route) => {
    const url = route.request().url();
    if (new URL(url).origin === t.app.origin) return route.continue();
    t.blocked.push(url);
    return route.abort();
  });
  t.context.on('requestfailed', (req) => {
    if (new URL(req.url()).origin !== t.app.origin || t.blocked.includes(req.url())) t.failed.push(req.url());
  });
}

/** AC-J23.1 and .3: throws if the guard aborted anything or any recorded request left 127.0.0.1:<port>. */
export function assertOwnOrigin(t) {
  const foreign = t.requests.filter((r) => r.origin !== t.app.origin && !r.url.startsWith('data:')).map((r) => r.url);
  const bad = [...new Set([...t.blocked, ...t.failed, ...foreign])];
  if (bad.length) throw new Error(`AC-J23: requests outside ${t.app.origin}: ${bad.join(', ')}`);
}

/** Recorded requests filtered by method and path regex (ux.md AC-J6.3 "one DELETE request recorded"). */
export function requestsMatching(t, method, pathRe) {
  return t.requests.filter((r) => r.method === method && pathRe.test(r.path));
}

// Selectors: roles and visible text (ux.md "UI acceptance checks"; base helpers).
export const nameField = (page) => page.getByRole('textbox', { name: 'Name', exact: true });
export const dateField = (page) => page.getByLabel('Expiry date', { exact: true });
export const addButton = (page) => page.getByRole('button', { name: 'Add item', exact: true });
export const statusRegion = (page) => page.getByRole('status');

async function gotoUnlessOn(page, pathname) {
  const here = page.url().startsWith('http') ? new URL(page.url()).pathname : '';
  if (here !== pathname) await page.goto(pathname);
}

/** ux.md helper signup(email, pw, name): fills Email, Password, Display name, ticks the terms box, clicks "Create account". Opens /signup unless already there. */
export async function signup(page, email, pw, name) {
  await gotoUnlessOn(page, '/signup');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(pw);
  if (name !== undefined) await page.getByLabel(/^Display name/).fill(name);
  const terms = page.getByRole('checkbox', { name: 'I agree to the draft Terms and Privacy notice' });
  if (!(await terms.isChecked())) await terms.check();
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
}

/** ux.md helper signin(email, pw) "as in base": fills Email and Password on /signin, clicks "Sign in". Opens /signin unless already there (keeps ?next). */
export async function signin(page, email, pw) {
  await gotoUnlessOn(page, '/signin');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(pw);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** ux.md helper add(name, +N) "as in base": fills Name and Expiry date (+N as YYYY-MM-DD), clicks "Add item". */
export async function add(page, name, n) {
  await nameField(page).fill(name);
  await dateField(page).fill(plusDays(n));
  await addButton(page).click();
}

/** design.md Rule 99 "moved with runFor" + Rule 34 /__test/clock: advances the server clock and the page clock by the same ms. */
export async function advanceBoth(app, page, ms) {
  await setClock(app, { advanceMs: ms });
  await page.clock.runFor(ms);
}

// ---------- HTTP / API helpers (design.md API section; accounts are seeded through the real API, Testability) ----------

function parseBody(text, type) {
  if (!text) return null;
  if (type && type.includes('application/json')) {
    try { return JSON.parse(text); } catch { return text; }
  }
  return text;
}

/** Raw same-origin request with Origin header (design.md Rule 55); returns {status, headers, body}. */
export async function request(app, method, p, { body, headers = {}, cookie } = {}) {
  const h = { Origin: app.origin, ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] ??= 'application/json';
  const res = await fetch(new URL(p, app.origin), {
    method,
    headers: h,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    redirect: 'manual',
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: parseBody(text, res.headers.get('content-type')) };
}

function sessionFrom(res) {
  for (const c of res.headers.getSetCookie()) {
    const m = /^pt_session=([^;]*)/.exec(c);
    if (m) return m[1];
  }
  return null;
}

function apiError(what, res) {
  const code = res.body && res.body.error ? res.body.error.code : JSON.stringify(res.body);
  return new Error(`${what} failed: HTTP ${res.status} ${code}`);
}

/**
 * A signed-in API client (cookie pt_session + X-CSRF-Token from GET /api/me, design.md Rules 54 and 55).
 * Methods: get/post/patch/put/del(path, body?, headers?) -> {status, headers, body}; refresh() reloads /api/me.
 */
function makeClient(app, email, password, token) {
  const client = {
    app, email, password, token, csrfToken: null, me: null,
    get cookie() { return `pt_session=${client.token}`; },
    async send(method, p, body, headers = {}) {
      const h = { ...headers };
      if (method !== 'GET' && client.csrfToken) h['X-CSRF-Token'] = client.csrfToken;
      const res = await request(app, method, p, { body, headers: h, cookie: client.cookie });
      const next = sessionFrom(res);
      if (next) client.token = next;
      return res;
    },
    get: (p, h) => client.send('GET', p, undefined, h),
    post: (p, b, h) => client.send('POST', p, b, h),
    patch: (p, b, h) => client.send('PATCH', p, b, h),
    put: (p, b, h) => client.send('PUT', p, b, h),
    del: (p, b, h) => client.send('DELETE', p, b, h),
    async refresh() {
      const res = await client.get('/api/me');
      if (res.status !== 200) throw apiError('GET /api/me', res);
      client.me = res.body;
      client.csrfToken = res.body.csrfToken;
      return client;
    },
  };
  return client;
}

/** POST /api/users then GET /api/me for the CSRF token (design.md API "Account and session", Rule 55). invite = code or token joins that household (Rule 47ff). */
export async function apiSignup(app, { email, password = PASSWORD, displayName, timeZone = 'America/New_York', invite, agreeTerms = true } = {}) {
  const body = { email, password, agreeTerms, timeZone };
  if (displayName !== undefined) body.displayName = displayName;
  if (invite !== undefined) body.invite = invite;
  const res = await request(app, 'POST', '/api/users', { body });
  if (res.status !== 201) throw apiError(`sign-up ${email}`, res);
  const token = sessionFrom(res);
  if (!token) throw new Error('sign-up returned no pt_session cookie (design.md Rule 54)');
  return makeClient(app, email, password, token).refresh();
}

/** POST /api/session then GET /api/me (design.md API "Account and session"). */
export async function apiSignin(app, email, password = PASSWORD, timeZone = 'America/New_York') {
  const res = await request(app, 'POST', '/api/session', { body: { email, password, timeZone } });
  if (res.status !== 200) throw apiError(`sign-in ${email}`, res);
  return makeClient(app, email, password, sessionFrom(res)).refresh();
}

/** Put an API client's session cookie into a browser context (Rule 54 cookie attributes), so a page starts signed in. */
export async function useSession(t, client) {
  await t.context.addCookies([{ name: 'pt_session', value: client.token, url: t.app.origin, httpOnly: true, sameSite: 'Strict' }]);
}

/** POST /__test/seed-items {email, count, expiry} -> ids (design.md API "Test only", Testability "Seeding", AC-J13). */
export async function seedItems(app, email, count, expiry = plusDays(10)) {
  const res = await request(app, 'POST', '/__test/seed-items', { body: { email, count, expiry } });
  if (res.status < 200 || res.status > 299) throw apiError('seed-items', res);
  return res.body.ids;
}

/** POST /__test/clock with {iso} or {advanceMs} (design.md API "Test only", Rules 34 and 35). */
export async function setClock(app, change) {
  const res = await request(app, 'POST', '/__test/clock', { body: change });
  if (res.status < 200 || res.status > 299) throw apiError('__test/clock', res);
  return res.body;
}

/** Upgrade the client's household through the stub checkout API: create (Idempotency-Key) then confirm (design.md Billing, Rules 81-84; ux.md AC-J14). */
export async function upgrade(client, idempotencyKey = `k-${randomUUID()}`) {
  const created = await client.post('/api/billing/checkout', { plan: 'household' }, { 'Idempotency-Key': idempotencyKey });
  if (created.status !== 201) throw apiError('checkout', created);
  const confirmed = await client.post(`/api/billing/checkout/${encodeURIComponent(created.body.sessionId)}/confirm`);
  if (confirmed.status !== 200) throw apiError('checkout confirm', confirmed);
  await client.refresh();
  return confirmed.body;
}

/** GET /dev/api/outbox -> messages, newest first (design.md API "Dev and test only", Rule 90). */
export async function outbox(app) {
  const res = await request(app, 'GET', '/dev/api/outbox');
  if (res.status !== 200) throw apiError('outbox', res);
  return res.body.messages;
}

/** Newest outbox message matching subject (string, RegExp or null), recipient `to` and/or `kind` (Rule 90; Testability "Outbox"). */
export async function outboxMessage(app, { subject = null, to, kind } = {}) {
  const msgs = await outbox(app);
  const hit = msgs.find((m) =>
    (subject === null || (subject instanceof RegExp ? subject.test(m.subject) : m.subject === subject))
    && (to === undefined || m.to === to)
    && (kind === undefined || m.kind === kind));
  if (!hit) throw new Error(`no outbox message for ${JSON.stringify({ subject: String(subject), to, kind })}`);
  return hit;
}

/** ux.md helper outboxLink(subject, linkText): href of that link in the newest matching email (root-relative, Rule 90). Filter also by {to, kind}. */
export async function outboxLink(app, subject, linkText, filter = {}) {
  const msg = await outboxMessage(app, { subject, ...filter });
  const link = msg.links.find((l) => l.text === linkText) ?? (linkText === undefined ? msg.links[0] : undefined);
  if (!link) throw new Error(`outbox message "${msg.subject}" has no link "${linkText}"`);
  return link.href;
}

/**
 * Ana (owner, upgraded) and Sam (member, joined through an emailed invite) in "Ana's household" (ux.md AC-J10/AC-J11 setup; design.md Rules 47ff, 90).
 * Invite subject is NEW copy (Open question 10), so the invite email is found by kind and recipient, never by subject.
 */
export async function twoMemberHousehold(app, { ana = { email: 'ana@test.local', displayName: 'Ana' }, sam = { email: 'sam@test.local', displayName: 'Sam' } } = {}) {
  const owner = await apiSignup(app, ana);
  await upgrade(owner);
  const inv = await owner.post('/api/household/invites', { email: sam.email });
  if (inv.status !== 201) throw apiError('invite', inv);
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: sam.email });
  const code = decodeURIComponent(new URL(href, app.origin).pathname.split('/').pop());
  const member = await apiSignup(app, { ...sam, invite: code });
  return { ana: owner, sam: member, inviteHref: href };
}

/** Open the test database read-only with node:sqlite (design.md Testability "Database", ux.md AC-J20.4). Caller closes it. */
export function openDbReadOnly(app) {
  return new DatabaseSync(app.dbPath, { readOnly: true });
}
