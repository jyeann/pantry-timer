// Page-scoped headers of /app/scan (design.md Rule 118, Conflicts C1, C2; ticket T2). Both directions: the scan page
// gets the scan CSP and Permissions-Policy, and every other response keeps the change 1 values exactly (Rule 93).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';
import { SECURITY_HEADERS, CSP, SCAN_CSP, SCAN_PERMISSIONS_POLICY, pageHeaders } from '../server/http/security.js';
import { PAGES } from '../server/http/pages.js';

const GLOBAL_PP = 'camera=(), microphone=(), geolocation=(), payment=()';
const RULE_118_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'";
const RULE_118_PP = 'camera=(self), microphone=(), geolocation=(), payment=()';

test('SCAN_CSP and SCAN_PERMISSIONS_POLICY are exactly the Rule 118 values', () => {
  assert.equal(SCAN_CSP, RULE_118_CSP);
  assert.equal(SCAN_PERMISSIONS_POLICY, RULE_118_PP);
  // Only 'wasm-unsafe-eval' is added to script-src; the rest of the CSP is the global one.
  assert.equal(SCAN_CSP, CSP.replace("script-src 'self';", "script-src 'self' 'wasm-unsafe-eval';"));
});

test('the global headers are unchanged (change 1 Rule 93)', () => {
  assert.equal(SECURITY_HEADERS['Content-Security-Policy'], "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'");
  assert.equal(SECURITY_HEADERS['Permissions-Policy'], GLOBAL_PP);
});

test('pageHeaders gives the scan values for app-scan only and nothing for every other page', () => {
  assert.deepEqual(pageHeaders('app-scan'), { 'Content-Security-Policy': RULE_118_CSP, 'Permissions-Policy': RULE_118_PP });
  for (const p of PAGES) if (p.page !== 'app-scan') assert.deepEqual(pageHeaders(p.page), {}, p.page);
  assert.deepEqual(pageHeaders('not-found'), {});
  assert.deepEqual(pageHeaders(undefined), {});
});

test('the page table has /app/scan as a session page that needs a household (Rule 127)', () => {
  assert.deepEqual(PAGES.find((p) => p.pattern === '/app/scan'), { pattern: '/app/scan', page: 'app-scan', access: 'session', member: true });
});

// ---------- HTTP ----------

let dir;
let app;
let ana;
let loner;

async function call(method, p, { cookie, csrf, body } = {}) {
  const h = { Origin: app.origin };
  if (cookie) h.Cookie = cookie;
  if (csrf) h['X-CSRF-Token'] = csrf;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text };
}

async function signUp(email) {
  const r = await call('POST', '/api/users', { body: { email, password: 'password1', agreeTerms: true, timeZone: 'America/New_York', displayName: 'Ana' } });
  assert.equal(r.status, 201, r.text);
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = JSON.parse((await call('GET', '/api/me', { cookie })).text);
  return { cookie, me };
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: '2026-06-15T16:00:00.000Z', scheduler: false, webhookSecret: 'w'.repeat(40), log: () => {},
  });
  ana = await signUp('ana-scan@test.local');
  loner = await signUp('loner-scan@test.local');
  // A signed-in person without a household (Rule 62 member pages redirect to /no-household).
  app.db.prepare('DELETE FROM memberships WHERE user_id = ?').run(loner.me.user.id);
});
after(async () => {
  await app?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Every Rule 93 header has exactly its global value. */
function assertGlobal(h, label) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(h.get(k), v, `${label}: ${k}`);
}

test('GET /app/scan signed in answers the page with the scan CSP and Permissions-Policy, other headers global', async () => {
  const r = await call('GET', '/app/scan', { cookie: ana.cookie });
  assert.equal(r.status, 200);
  assert.match(r.text, /<h1[^>]*>Scan a barcode<\/h1>/);
  assert.equal(r.headers.get('content-security-policy'), RULE_118_CSP);
  assert.equal(r.headers.get('permissions-policy'), RULE_118_PP);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (k === 'Content-Security-Policy' || k === 'Permissions-Policy') continue;
    assert.equal(r.headers.get(k), v, k);
  }
});

test('HEAD /app/scan signed in carries the same scan headers', async () => {
  const r = await call('HEAD', '/app/scan', { cookie: ana.cookie });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-security-policy'), RULE_118_CSP);
  assert.equal(r.headers.get('permissions-policy'), RULE_118_PP);
});

test('the 303 redirects of /app/scan keep the global headers (signed out, no household)', async () => {
  const out = await call('GET', '/app/scan');
  assert.equal(out.status, 303);
  assert.equal(out.headers.get('location'), '/signin?next=%2Fapp%2Fscan');
  assertGlobal(out.headers, 'signed out');
  const none = await call('GET', '/app/scan', { cookie: loner.cookie });
  assert.equal(none.status, 303);
  assert.equal(none.headers.get('location'), '/no-household');
  assertGlobal(none.headers, 'no household');
});

test('every other response keeps the change 1 values exactly: /app, /, /api/me, a vendor file, a 404, /src module, /app.css', async () => {
  const cases = [
    ['/app', ana.cookie, 200],
    ['/', null, 200],
    ['/api/me', ana.cookie, 200],
    ['/vendor/zxing-wasm-3.1.8/zxing_reader.wasm', ana.cookie, 200],
    ['/vendor/barcode-detector-3.2.5/ponyfill.js', ana.cookie, 200],
    ['/no-such-page', ana.cookie, 404],
    ['/app/scan/x', ana.cookie, 404],
    ['/src/client/pages/app-scan.js', ana.cookie, 200],
    ['/app.css', null, 200],
  ];
  for (const [p, cookie, status] of cases) {
    const r = await call('GET', p, { cookie: cookie ?? undefined });
    assert.equal(r.status, status, p);
    assertGlobal(r.headers, p);
  }
});

test('POST /app/scan is the 404 shell with the global headers', async () => {
  const r = await call('POST', '/app/scan', { cookie: ana.cookie });
  assert.equal(r.status, 404);
  assertGlobal(r.headers, 'POST /app/scan');
});
