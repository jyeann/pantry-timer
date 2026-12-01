// HTTP integration for POST /api/lookup (design.md API, Rules 104 to 106, 110, 111, 114, 115; ADR-0009, ADR-0018):
// every API row over HTTP against startServer and the local fixture (tests/fixtures/off-fixture.js, read-only).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';
import { LOOKUP } from '../server/services/lookup.js';
import { BODY_LIMITS } from '../server/http/body.js';
import { startOffFixture } from './fixtures/off-fixture.js';

const NOW = '2026-06-15T16:00:00.000Z';
const dirs = [];
const servers = [];
let fixture;

before(async () => { fixture = await startOffFixture(); });
after(async () => {
  for (const s of servers) await s.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  await fixture.close();
});

async function boot({ upstream = true, env = {}, scheduler = false, timers } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-lookup-'));
  dirs.push(dir);
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  try {
    const app = await startServer({
      env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
      now: NOW, scheduler, timers, webhookSecret: 'w'.repeat(40), log: () => {},
      lookupBaseUrl: upstream ? fixture.baseUrl : undefined,
    });
    servers.push(app);
    return app;
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

async function call(app, method, p, { body, raw, user, csrf = true, origin = app.origin, type = 'application/json', headers = {} } = {}) {
  const h = { ...headers };
  if (origin) h.Origin = origin;
  if (user) {
    h.Cookie = user.cookie;
    if (csrf && method !== 'GET') h['X-CSRF-Token'] = user.csrf;
  }
  if ((body !== undefined || raw !== undefined) && type) h['Content-Type'] = type;
  const res = await fetch(app.origin + p, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, json, text };
}

let seq = 0;
async function signUp(app, { displayName = 'Ana', email, invite } = {}) {
  seq += 1;
  const mail = email ?? `user${seq}@test.local`;
  const body = { email: mail, password: 'password1', agreeTerms: true, timeZone: 'UTC', displayName };
  if (invite !== undefined) body.invite = invite;
  const r = await call(app, 'POST', '/api/users', { body });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken, id: me.json.user.id, email: mail };
}

async function upgrade(app, user) {
  seq += 1;
  const h = { Origin: app.origin, Cookie: user.cookie, 'X-CSRF-Token': user.csrf, 'Content-Type': 'application/json', 'Idempotency-Key': `key-${seq}-abcdef` };
  const c = await fetch(`${app.origin}/api/billing/checkout`, { method: 'POST', headers: h, body: '{"plan":"household"}' });
  const { sessionId } = await c.json();
  assert.equal((await call(app, 'POST', `/api/billing/checkout/${sessionId}/confirm`, { user })).status, 200);
}

async function pair(app) {
  const ana = await signUp(app, { displayName: 'Ana' });
  await upgrade(app, ana);
  const samEmail = `sam${(seq += 1)}@test.local`;
  await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: samEmail } });
  const msgs = (await call(app, 'GET', '/dev/api/outbox')).json.messages;
  const token = msgs.find((m) => m.kind === 'invite' && m.to === samEmail).links[0].href.split('/').pop();
  const sam = await signUp(app, { displayName: 'Sam', email: samEmail, invite: token });
  return { ana, sam };
}

const lookup = (app, user, barcode, opts = {}) => call(app, 'POST', '/api/lookup', { user, body: { barcode }, ...opts });

describe('POST /api/lookup outcomes (Rule 106)', () => {
  let app;
  let ana;
  before(async () => { app = await boot(); ana = await signUp(app); });

  test('found: 200 with result, the key and the cleaned name; no cache signal in body or headers', async () => {
    fixture.reset();
    const first = await lookup(app, ana, '5449000000996');
    assert.equal(first.status, 200);
    assert.deepEqual(first.json, { result: 'found', barcode: '5449000000996', name: 'Coca-Cola Original' });
    const second = await lookup(app, ana, '5449 0000 00996');
    assert.equal(second.status, 200);
    assert.equal(second.text, first.text, 'a cache hit answers byte for byte the same body');
    assert.deepEqual([...second.headers.keys()].sort(), [...first.headers.keys()].sort().filter((k) => k !== 'set-cookie'));
    assert.equal(fixture.requestsFor('5449000000996').length, 1);
    assert.equal(first.headers.get('cache-control'), 'no-store');
  });

  test('UPC-A answers the 13-digit key; EAN-8 stays 8; unknown is 200 result unknown', async () => {
    assert.deepEqual((await lookup(app, ana, '7376-2806-4502')).json, { result: 'found', barcode: '0737628064502', name: 'Peanut noodles' });
    assert.deepEqual((await lookup(app, ana, '96385074')).json, { result: 'found', barcode: '96385074', name: 'Mints' });
    const u = await lookup(app, ana, '8000000000002');
    assert.equal(u.status, 200);
    assert.deepEqual(u.json, { result: 'unknown', barcode: '8000000000002' });
    assert.deepEqual((await lookup(app, ana, '4000000000006')).json, { result: 'unknown', barcode: '4000000000006' });
    assert.equal(fixture.requestsFor('737628064502').length, 0);
  });

  // Each failure test gets its own server: the upstream budget (5 tokens, 1 per real second) is spent above.
  test('upstream trouble is 502 lookup_failed with the digits sent; no upstream detail or host leaks', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const r = await lookup(app, ana, '5000000000012');
    assert.equal(r.status, 502);
    assert.deepEqual(r.json, { error: { code: 'lookup_failed', message: 'Could not look up 5000000000012 just now. Type the name, then enter the expiry date.', params: { barcode: '5000000000012' } } });
    for (const s of [String(fixture.port), '127.0.0.1', 'openfoodfacts', '500', 'status']) {
      assert.ok(!r.text.replaceAll('5000000000012', '').includes(s), s);
    }
    const mm = await lookup(app, ana, '5000000000104');
    assert.equal(mm.status, 502);
    assert.equal(mm.json.error.code, 'lookup_failed');
  });

  test('a 12-digit lookup_failed names the 12 digits the person typed (stripped)', async () => {
    // 012345678905 pads to 0012345678905, which the fixture does not know: 404 = unknown. Use an override to fail it.
    fixture.answer('0012345678905', { status: 500, headers: {}, body: '' });
    const app = await boot();
    const ana = await signUp(app);
    const r = await lookup(app, ana, '0123 4567 8905');
    assert.equal(r.status, 502);
    assert.deepEqual(r.json.error.params, { barcode: '012345678905' });
  });
});

describe('POST /api/lookup validation (Rule 104) over HTTP', () => {
  test('field errors with the ux.md row 18 texts and params.length', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const want = [
      ['', 'required', 'Enter the barcode number.'],
      ['12a45678', 'digits', 'Use digits 0 to 9 only.'],
      ['1234567', 'length', 'A barcode number has 8, 12 or 13 digits. Yours has 7.'],
      ['5449000000997', 'check_digit', 'The last digit does not match the others. Check each digit and try again.'],
    ];
    for (const [barcode, code, message] of want) {
      const r = await lookup(app, ana, barcode);
      assert.equal(r.status, 400, barcode);
      assert.equal(r.json.error.code, code);
      assert.equal(r.json.error.fields.barcode.code, code);
      assert.equal(r.json.error.fields.barcode.message, message);
      assert.equal(r.json.error.message, message);
      if (code === 'length') assert.deepEqual(r.json.error.fields.barcode.params, { length: 7 });
    }
    const empty = await call(app, 'POST', '/api/lookup', { user: ana });
    assert.equal(empty.status, 400, 'no body at all is {}: required');
    assert.equal(empty.json.error.code, 'required');
  });
});

describe('POST /api/lookup pipeline refusals (Rule 105, Rule 94)', () => {
  let app;
  let ana;
  before(async () => { app = await boot(); ana = await signUp(app); });

  test('a foreign or missing Origin is 403 csrf_failed before anything else', async () => {
    assert.equal((await lookup(app, ana, '5449000000996', { origin: 'http://evil.test' })).json.error.code, 'csrf_failed');
    const none = await lookup(app, null, '5449000000996', { origin: null });
    assert.equal(none.status, 403);
    assert.equal(none.json.error.code, 'csrf_failed');
  });

  test('body cap is 1,024 bytes: 1,025 is 413; 1,024 passes the cap', async () => {
    assert.equal(BODY_LIMITS.lookup, 1024);
    const pad = (n) => { const base = '{"barcode":"5449000000996","p":""}'; return base.replace('""', `"${'x'.repeat(n - base.length)}"`); };
    assert.equal(Buffer.byteLength(pad(1025)), 1025);
    const big = await call(app, 'POST', '/api/lookup', { user: ana, raw: pad(1025) });
    assert.equal(big.status, 413);
    assert.equal(big.json.error.code, 'body_too_large');
    const ok = await call(app, 'POST', '/api/lookup', { user: ana, raw: pad(1024) });
    assert.equal(ok.status, 200);
    const signedOut = await call(app, 'POST', '/api/lookup', { raw: pad(1025) });
    assert.equal(signedOut.status, 413, 'body limit comes before the session check');
  });

  test('content type 415, bad JSON 400, then 401 and CSRF token 403', async () => {
    assert.equal((await call(app, 'POST', '/api/lookup', { user: ana, raw: 'barcode=5449000000996', type: 'application/x-www-form-urlencoded' })).status, 415);
    const bad = await call(app, 'POST', '/api/lookup', { user: ana, raw: '{"barcode":' });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, 'bad_json');
    assert.equal((await call(app, 'POST', '/api/lookup', { user: ana, raw: '["5449000000996"]' })).json.error.code, 'bad_json');
    assert.equal((await call(app, 'POST', '/api/lookup', { raw: '{"barcode":"x"}' })).status, 401, 'session before validation');
    const s = await call(app, 'POST', '/api/lookup', { body: { barcode: '5449000000996' } });
    assert.equal(s.json.error.code, 'session_ended');
    const c = await lookup(app, ana, '5449000000996', { csrf: false });
    assert.equal(c.status, 403);
    assert.equal(c.json.error.code, 'csrf_failed');
  });

  test('GET /api/lookup is not a route (404)', async () => {
    assert.equal((await call(app, 'GET', '/api/lookup', { user: ana })).status, 404);
  });
});

describe('membership and write permission (Rules 68, 106; AC-J35 last line)', () => {
  test('a read-only member gets 403 read_only, even with an invalid barcode (before validation)', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    await call(app, 'POST', '/api/billing/cancel', { user: ana });
    await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana });
    const s = await call(app, 'POST', '/api/session', { body: { email: sam.email, password: 'password1', timeZone: 'UTC' } });
    sam.cookie = s.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
    sam.csrf = (await call(app, 'GET', '/api/me', { user: sam })).json.csrfToken;
    for (const barcode of ['5449000000996', 'nonsense']) {
      const r = await lookup(app, sam, barcode);
      assert.equal(r.status, 403, barcode);
      assert.equal(r.json.error.code, 'read_only');
      assert.equal(r.json.error.message, 'You can view this list. Only the owner can add while the household is on Free.');
    }
  });

  test('a user without a household gets 403 no_household with the former name', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    await call(app, 'DELETE', `/api/household/members/${sam.id}`, { user: ana });
    const r = await lookup(app, sam, '');
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'no_household');
    assert.equal(r.json.error.message, "You are no longer a member of Ana's household.");
  });
});

describe('limits (Rule 111) over HTTP', () => {
  test('the 21st lookup in a minute is 429 rate_limited with Retry-After and the ux.md row 24 text; next minute works', async () => {
    const app = await boot();
    const ana = await signUp(app);
    for (let i = 0; i < LOOKUP.PER_USER.limit; i += 1) assert.equal((await lookup(app, ana, '5449000000996')).status, 200);
    const r = await lookup(app, ana, '5449000000996');
    assert.equal(r.status, 429);
    assert.equal(r.headers.get('retry-after'), '60');
    assert.deepEqual(r.json, { error: { code: 'rate_limited', message: 'Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.', params: { retryAfterSeconds: 60 } } });
    assert.equal((await lookup(app, ana, 'x')).status, 400, 'validation still answers under the limit');
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 60_000 } });
    assert.equal((await lookup(app, ana, '5449000000996')).status, 200);
  });

  test('limits key on the user, not the address: X-Forwarded-For changes nothing', async () => {
    const app = await boot();
    const ana = await signUp(app);
    for (let i = 0; i < 20; i += 1) await lookup(app, ana, '96385074', { headers: { 'X-Forwarded-For': `10.0.0.${i}` } });
    assert.equal((await lookup(app, ana, '96385074', { headers: { 'X-Forwarded-For': '10.9.9.9' } })).status, 429);
    const bo = await signUp(app, { displayName: 'Bo' });
    assert.equal((await lookup(app, bo, '96385074')).status, 200, 'another user from the same address is not limited');
  });
});

describe('kill switch and no upstream (Rules 114, 115)', () => {
  test('PT_LOOKUP=off: 503 lookup_failed, cache neither read nor written, fixture never asked', async () => {
    const app = await boot({ env: { PT_LOOKUP: 'off' } });
    const ana = await signUp(app);
    app.db.prepare("INSERT INTO product_names (code, name, fetched_at, expires_at) VALUES ('96385074', 'Cached mints', ?, '2027-01-01T00:00:00.000Z')").run(NOW);
    fixture.reset();
    for (const code of ['96385074', '5449000000996']) {
      const r = await lookup(app, ana, code);
      assert.equal(r.status, 503);
      assert.equal(r.json.error.code, 'lookup_failed');
      assert.deepEqual(r.json.error.params, { barcode: code });
    }
    assert.equal(fixture.requests.length, 0);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM product_names').get().n, 1);
  });

  test('test mode without lookupBaseUrl: misses 503, nothing leaves the machine', async () => {
    const app = await boot({ upstream: false });
    const ana = await signUp(app);
    fixture.reset();
    const r = await lookup(app, ana, '5449000000996');
    assert.equal(r.status, 503);
    assert.equal(r.json.error.code, 'lookup_failed');
    assert.equal(fixture.requests.length, 0);
  });
});

describe('scheduler wiring (Rule 110)', () => {
  test('the tick purges expired cache rows and lookup limiter keys', async () => {
    const ticks = [];
    const timers = { setInterval: (fn) => { ticks.push(fn); return 1; }, clearInterval: () => {} };
    const app = await boot({ scheduler: true, timers });
    const ana = await signUp(app);
    await lookup(app, ana, '5449000000996');
    app.db.prepare("INSERT INTO product_names (code, name, fetched_at, expires_at) VALUES ('96385074', NULL, ?, ?)").run(NOW, NOW);
    const before = app.rateLimitKeyCount();
    assert.ok(before >= 2, 'the lookup limiters are counted');
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 61 * 60_000 } });
    ticks[0]();
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM product_names WHERE code = '96385074'").get().n, 0);
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM product_names WHERE code = '5449000000996'").get().n, 1);
    assert.equal(app.rateLimitKeyCount(), 0);
  });
});

describe('review-round-1.md F14', () => {
  test('the lookup limiters are purged once per tick', async () => {
    const ticks = [];
    const timers = { setInterval: (fn) => { ticks.push(fn); return 1; }, clearInterval: () => {} };
    const app = await boot({ scheduler: true, timers });
    const counts = app.limiters.map(() => 0);
    app.limiters.forEach((l, i) => {
      const purge = l.purge.bind(l);
      l.purge = () => { counts[i] += 1; return purge(); };
    });
    await ticks[0]();
    assert.ok(counts.length >= 2);
    assert.deepEqual(counts, app.limiters.map(() => 1), 'every limiter, the two lookup ones included, purged exactly once');
  });
});
