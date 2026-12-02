// Unit tests for server/http pure helpers: security headers, Host and Origin checks (Rules 32, 55, 93),
// body limits and JSON parsing (Rule 94), the router, the page table (Rule 62) and the static allowlist (Rule 37).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CSP, SECURITY_HEADERS, isAllowedHost, isSameOrigin } from '../server/http/security.js';
import { readBody, parseJsonObject, BODY_LIMITS } from '../server/http/body.js';
import { HttpError } from '../server/http/respond.js';
import { createRouter } from '../server/http/router.js';
import { resolvePage } from '../server/http/pages.js';
import { buildStaticTable, stripDevOnly } from '../server/http/static.js';

test('the CSP is exactly the Security notes policy (Rule 93)', () => {
  assert.equal(CSP, "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'");
});

test('the security header set matches Rule 93', () => {
  assert.deepEqual({ ...SECURITY_HEADERS }, {
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cache-Control': 'no-store',
  });
});

test('Host must be 127.0.0.1:<port> or localhost:<port> (Rule 32)', () => {
  assert.equal(isAllowedHost('127.0.0.1:4000', 4000), true);
  assert.equal(isAllowedHost('localhost:4000', 4000), true);
  for (const bad of [undefined, '', '127.0.0.1', 'localhost', '127.0.0.1:4001', 'evil.test:4000', 'LOCALHOST:4000x', '0.0.0.0:4000', '[::1]:4000']) {
    assert.equal(isAllowedHost(bad, 4000), false, String(bad));
  }
});

test('Origin must equal the server origin, else Sec-Fetch-Site same-origin when Origin is absent (Rule 55)', () => {
  const o = 'http://127.0.0.1:4000';
  assert.equal(isSameOrigin({ origin: o }, o), true);
  assert.equal(isSameOrigin({ origin: 'http://localhost:4000' }, o), false);
  assert.equal(isSameOrigin({ origin: 'null' }, o), false);
  assert.equal(isSameOrigin({ 'sec-fetch-site': 'same-origin' }, o), true);
  assert.equal(isSameOrigin({ 'sec-fetch-site': 'cross-site' }, o), false);
  assert.equal(isSameOrigin({}, o), false);
  assert.equal(isSameOrigin({ origin: 'http://evil.test', 'sec-fetch-site': 'same-origin' }, o), false);
});

function fakeReq(chunks, headers = {}) {
  const r = Readable.from(chunks.map((c) => Buffer.from(c)));
  r.headers = headers;
  return r;
}

test('body limits are 16 KiB, 256 KiB for import, 64 KiB for the webhook and 1 KiB for lookup (Security notes; change 2 Rule 94 amended)', () => {
  assert.deepEqual({ ...BODY_LIMITS }, { default: 16384, import: 262144, webhook: 65536, lookup: 1024 });
});

test('readBody returns the bytes within the limit', async () => {
  const buf = await readBody(fakeReq(['{"a":', '1}'], { 'content-length': '7' }), 16);
  assert.equal(buf.toString(), '{"a":1}');
});

test('readBody rejects a declared Content-Length over the limit with 413 before reading (Rule 94)', async () => {
  await assert.rejects(readBody(fakeReq(['x'], { 'content-length': '17' }), 16), (e) => e instanceof HttpError && e.status === 413 && e.code === 'body_too_large');
});

test('readBody rejects a streamed body that grows past the limit with 413', async () => {
  await assert.rejects(readBody(fakeReq(['0123456789', '0123456789']), 16), (e) => e.status === 413 && e.code === 'body_too_large');
});

test('parseJsonObject accepts an empty body as an empty object', () => {
  assert.deepEqual(parseJsonObject(Buffer.alloc(0), undefined), {});
});

test('parseJsonObject needs application/json for a non-empty body (415)', () => {
  assert.throws(() => parseJsonObject(Buffer.from('{}'), 'text/plain'), (e) => e.status === 415 && e.code === 'unsupported_media_type');
  assert.throws(() => parseJsonObject(Buffer.from('{}'), undefined), (e) => e.status === 415);
  assert.deepEqual(parseJsonObject(Buffer.from('{"a":1}'), 'application/json; charset=utf-8'), { a: 1 });
});

test('parseJsonObject rejects bad JSON and non-objects with 400 bad_json (Rule 94)', () => {
  for (const raw of ['{', '[]', 'null', '"x"', '12', 'true']) {
    assert.throws(() => parseJsonObject(Buffer.from(raw), 'application/json'), (e) => e.status === 400 && e.code === 'bad_json', raw);
  }
});

test('the router matches method and pattern, extracts params and reports the pattern', () => {
  const r = createRouter();
  const h = () => {};
  r.add('GET', '/api/items/:id', h);
  r.add('POST', '/api/items', h);
  const m = r.match('GET', '/api/items/42');
  assert.equal(m.handler, h);
  assert.equal(m.pattern, '/api/items/:id');
  assert.deepEqual({ ...m.params }, { id: '42' });
  assert.equal(r.match('DELETE', '/api/items/42'), null);
  assert.equal(r.match('GET', '/api/items/42/x'), null);
  assert.equal(r.match('GET', '/api/items/'), null);
  assert.equal(r.match('POST', '/api/items').pattern, '/api/items');
});

test('router params are decoded and a malformed escape does not match', () => {
  const r = createRouter();
  r.add('GET', '/join/:code', () => {});
  assert.equal(r.match('GET', '/join/AB%2DCD').params.code, 'AB-CD');
  assert.equal(r.match('GET', '/join/%E0%A4%A'), null);
});

const has = (...names) => (n) => names.includes(n);

test('public pages are served to anyone (Rule 62)', () => {
  assert.deepEqual(resolvePage('/', { session: null, hasPage: has('index') }), { page: 'index', route: '/', status: 200 });
  assert.deepEqual(resolvePage('/terms', { session: null, hasPage: has('terms') }), { page: 'terms', route: '/terms', status: 200 });
  assert.deepEqual(resolvePage('/privacy', { session: null, hasPage: has('privacy') }), { page: 'privacy', route: '/privacy', status: 200 });
  assert.equal(resolvePage('/join/ABCD-1234', { session: null, hasPage: has('join') }).route, '/join/:code');
});

test('session pages redirect a visitor without a session to sign-in with next (Rule 62, AC-J1.4)', () => {
  assert.deepEqual(resolvePage('/app', { session: null, hasPage: has('app') }), { redirect: '/signin?next=%2Fapp', route: '/app', status: 303 });
  assert.equal(resolvePage('/app/items/7', { session: null, hasPage: has('app-item') }).redirect, '/signin?next=%2Fapp%2Fitems%2F7');
  assert.equal(resolvePage('/settings/plan', { session: null, hasPage: () => false }).redirect, '/signin?next=%2Fsettings%2Fplan');
  assert.equal(resolvePage('/checkout', { session: null, hasPage: () => false }).redirect, '/signin?next=%2Fcheckout');
  assert.equal(resolvePage('/no-household', { session: null, hasPage: () => false }).redirect, '/signin?next=%2Fno-household');
});

test('/settings redirects to /settings/account (Rule 62)', () => {
  assert.deepEqual(resolvePage('/settings', { session: null, hasPage: () => false }), { redirect: '/settings/account', route: '/settings', status: 303 });
});

test('unknown paths, unbuilt pages and trailing slashes get the 404 shell (Rule 62)', () => {
  const notFound = { page: 'not-found', route: null, status: 404 };
  assert.deepEqual(resolvePage('/nope', { session: null, hasPage: () => true }), notFound);
  assert.deepEqual(resolvePage('/signup', { session: null, hasPage: () => false }), notFound);
  assert.deepEqual(resolvePage('/terms/', { session: null, hasPage: () => true }), notFound);
  assert.deepEqual(resolvePage('/settings/other', { session: null, hasPage: () => true }), notFound);
});

test('a signed-in visitor gets a built session page', () => {
  assert.deepEqual(resolvePage('/app', { session: { userId: 1 }, hasPage: has('app') }), { page: 'app', route: '/app', status: 200 });
});

function tempTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  const put = (p, body) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), body); };
  put('public/index.html', '<p>a</p><!--dev--><p>dev</p><!--/dev--><p>b</p>');
  put('public/app.css', 'body{}');
  put('public/tokens.css', ':root{}');
  put('public/fonts/inter.woff2', 'font');
  put('public/fonts/LICENSE.txt', 'licence');
  put('public/fonts/.hidden.woff2', 'secret');
  put('public/notes.txt', 'x');
  put('src/a.js', 'export const a = 1;');
  put('src/client/pages/b.js', 'export const b = 1;');
  put('src/.hidden.js', 'secret');
  put('src/.dir/c.js', 'secret');
  put('src/readme.md', 'x');
  put('server/main.js', 'x');
  return root;
}

test('the static allowlist holds only public pages, /app.css, /tokens.css, /fonts/*.woff2 and src/**/*.js without dot-files (Rule 37; ADR 0001, 0002)', () => {
  const root = tempTree();
  try {
    const t = buildStaticTable(root, { production: false });
    assert.deepEqual([...t.assets.keys()].sort(), ['/app.css', '/fonts/inter.woff2', '/src/a.js', '/src/client/pages/b.js', '/tokens.css']);
    assert.equal(t.assets.get('/fonts/inter.woff2').type, 'font/woff2');
    assert.equal(t.assets.get('/tokens.css').type, 'text/css; charset=utf-8');
    assert.equal(t.assets.get('/src/a.js').type, 'text/javascript; charset=utf-8');
    assert.equal(t.assets.get('/app.css').type, 'text/css; charset=utf-8');
    assert.deepEqual([...t.pages.keys()], ['index']);
    assert.equal(t.pages.get('index').toString(), '<p>a</p><!--dev--><p>dev</p><!--/dev--><p>b</p>');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('production strips dev-only blocks from pages (Rule 96)', () => {
  const root = tempTree();
  try {
    const t = buildStaticTable(root, { production: true });
    assert.equal(t.pages.get('index').toString(), '<p>a</p><p>b</p>');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  assert.equal(stripDevOnly('x<!--dev-->1<!--/dev-->y<!--dev-->2\n3<!--/dev-->z'), 'xyz');
});
