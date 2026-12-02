// design.md Rules 107 and 108, Security notes (SSRF, response limits), ADR-0010: the upstream client against the local
// fixture (tests/fixtures/off-fixture.js, read-only) and against raw loopback servers for transport edge cases.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import zlib from 'node:zlib';
import { createOffClient } from '../server/lookup/off-client.js';
import { LOOKUP, OFF_BASE_URL } from '../server/services/lookup.js';
import { startOffFixture, CODES, REDIRECT_TARGET_PATH } from './fixtures/off-fixture.js';

let fixture;
let client;
before(async () => {
  fixture = await startOffFixture();
  client = createOffClient({ baseUrl: fixture.baseUrl, userAgent: LOOKUP.USER_AGENT });
});
after(async () => { await fixture.close(); });

const QUICK = Object.entries(CODES).filter(([k]) => k !== '5000000000029' && k !== '737628064502');

for (const [key, spec] of QUICK) {
  test(`fixture ${key}: ${spec.outcome}${spec.reason ? `/${spec.reason}` : ''} (Rule 108)`, async () => {
    const r = await client.get(key);
    assert.equal(r.outcome, spec.outcome);
    if (spec.reason) assert.equal(r.reason, spec.reason);
    if (spec.outcome === 'found' && spec.name) assert.equal(r.name, spec.name);
  });
}

test('the dirty fixture name comes back cleaned (Rule 109)', async () => {
  assert.deepEqual(await client.get('5000000000081'), { outcome: 'found', name: `Mixed up name ${'x'.repeat(86)}` });
});

test('found and unknown results carry nothing else', async () => {
  assert.deepEqual(await client.get('5449000000996'), { outcome: 'found', name: 'Coca-Cola Original' });
  assert.deepEqual(await client.get('8000000000002'), { outcome: 'unknown' });
  assert.deepEqual(await client.get('4000000000006'), { outcome: 'unknown' });
  assert.deepEqual(await client.get('5000000000098'), { outcome: 'unknown' });
  assert.deepEqual(await client.get('1234567890128'), { outcome: 'unknown' }, 'any other key: 404');
});

test('500 is failed/status with the upstream status; 429 carries Retry-After seconds (Rule 108.3)', async () => {
  assert.deepEqual(await client.get('5000000000012'), { outcome: 'failed', reason: 'status', status: 500 });
  assert.deepEqual(await client.get('5000000000074'), { outcome: 'failed', reason: 'status', status: 429, retryAfterSeconds: 120 });
});

test('the request has exactly the path, the fields query, the User-Agent and Accept; no cookie or referer (Rule 107)', async () => {
  fixture.reset();
  await client.get('5449000000996');
  assert.equal(fixture.requests.length, 1);
  const [r] = fixture.requests;
  assert.equal(r.method, 'GET');
  assert.equal(r.path, '/api/v2/product/5449000000996.json');
  assert.equal(r.search, '?fields=code,product_name');
  assert.equal(r.headers['user-agent'], 'PantryTimer/0.3 (local prototype)');
  assert.equal(r.headers.accept, 'application/json');
  for (const h of ['cookie', 'referer', 'authorization', 'origin', 'x-forwarded-for']) assert.equal(r.headers[h], undefined, h);
});

test('a redirect is failed/redirect and its target is never hit (Rule 108.2)', async () => {
  fixture.reset();
  assert.deepEqual(await client.get('5000000000036'), { outcome: 'failed', reason: 'redirect', status: 302 });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(fixture.hits(REDIRECT_TARGET_PATH).length, 0);
  assert.equal(fixture.requests.length, 1);
});

test('UPC-A is asked as the 13-digit key; the 12-digit path is never asked (AC-J25.5)', async () => {
  fixture.reset();
  assert.deepEqual(await client.get('0737628064502'), { outcome: 'found', name: 'Peanut noodles' });
  assert.equal(fixture.requestsFor('0737628064502').length, 1);
  const twelve = await client.get('737628064502');
  assert.equal(twelve.outcome, 'failed');
  assert.equal(fixture.requestsFor('737628064502').length, 0);
});

test('a key that is not 8 or 13 digits is never sent (SSRF re-check)', async () => {
  fixture.reset();
  for (const bad of ['', '1234567', '123456789', '12345678901234', '5449000000996/../x', '5449000000996?x', ' 96385074',
    '96385074\n', 'abcdefgh', '٩٦٣٨٥٠٧٤', 96385074, null, undefined]) {
    const r = await client.get(bad);
    assert.equal(r.outcome, 'failed', JSON.stringify(bad));
  }
  assert.equal(fixture.requests.length, 0);
});

test('a slow upstream is failed/timeout within about 3 s (Rule 108.1, AC-J31)', async () => {
  const started = performance.now();
  assert.deepEqual(await client.get('5000000000029'), { outcome: 'failed', reason: 'timeout' });
  const ms = performance.now() - started;
  assert.ok(ms >= 2900 && ms < 4500, `${ms} ms`);
});

test('a refused connection is failed/network', async () => {
  const srv = net.createServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  await new Promise((r) => srv.close(r));
  const c = createOffClient({ baseUrl: `http://127.0.0.1:${port}`, userAgent: LOOKUP.USER_AGENT });
  assert.deepEqual(await c.get('5449000000996'), { outcome: 'failed', reason: 'network' });
});

test('createOffClient accepts only the constant host or a loopback http base', () => {
  assert.doesNotThrow(() => createOffClient({ baseUrl: OFF_BASE_URL, userAgent: LOOKUP.USER_AGENT }));
  assert.doesNotThrow(() => createOffClient(), 'default: the constant host');
  for (const bad of ['http://world.openfoodfacts.org', 'https://evil.example', 'http://localhost:80', 'http://127.0.0.1:80/x', '', null, 42]) {
    assert.throws(() => createOffClient({ baseUrl: bad, userAgent: LOOKUP.USER_AGENT }), TypeError, String(bad));
  }
});

test('the default User-Agent is the owner literal', async () => {
  fixture.reset();
  await createOffClient({ baseUrl: fixture.baseUrl }).get('96385074');
  assert.equal(fixture.requests[0].headers['user-agent'], LOOKUP.USER_AGENT);
});

// ---------- fetchImpl seam: exact Rule 108 order and value checks ----------

const KEY = '5449000000996';
function stub(status, body, headers = { 'content-type': 'application/json' }) {
  const calls = [];
  const fetchImpl = async (url, opts) => { calls.push({ url: String(url), opts }); return new Response(body, { status, headers }); };
  return { calls, client: createOffClient({ baseUrl: OFF_BASE_URL, fetchImpl }) };
}
const get = (status, body, headers) => stub(status, body, headers).client.get(KEY);
const json = (v) => JSON.stringify(v);

test('fetch options: GET, manual redirect, omit credentials, no-store, a timeout signal (Rule 107)', async () => {
  const s = stub(200, json({ code: KEY, status: 1, product: { product_name: 'Coke' } }));
  await s.client.get(KEY);
  const [{ url, opts }] = s.calls;
  assert.equal(url, 'https://world.openfoodfacts.org/api/v2/product/5449000000996.json?fields=code,product_name');
  assert.equal(opts.method, 'GET');
  assert.equal(opts.redirect, 'manual');
  assert.equal(opts.credentials, 'omit');
  assert.equal(opts.cache, 'no-store');
  assert.ok(opts.signal instanceof AbortSignal);
  assert.deepEqual(opts.headers, { 'User-Agent': 'PantryTimer/0.3 (local prototype)', Accept: 'application/json' });
});

test('every 3xx is a redirect failure; 404 is unknown whatever its body', async () => {
  for (const s of [300, 301, 303, 304, 307, 308, 399]) {
    assert.equal((await get(s, null, { location: 'https://evil.example/' })).reason, 'redirect', String(s));
  }
  assert.deepEqual(await get(404, 'x'.repeat(100000), { 'content-type': 'text/html' }), { outcome: 'unknown' });
});

test('503 is failed/status with Retry-After; other statuses are failed/status without it', async () => {
  assert.deepEqual(await get(503, '', { 'retry-after': '30' }), { outcome: 'failed', reason: 'status', status: 503, retryAfterSeconds: 30 });
  assert.deepEqual(await get(503, ''), { outcome: 'failed', reason: 'status', status: 503 });
  assert.deepEqual(await get(429, '', { 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' }), { outcome: 'failed', reason: 'status', status: 429 });
  assert.deepEqual(await get(429, '', { 'retry-after': '-5' }), { outcome: 'failed', reason: 'status', status: 429 });
  for (const s of [201, 204, 400, 401, 403, 410, 500, 502]) {
    assert.deepEqual(await get(s, null, { 'retry-after': '10' }), { outcome: 'failed', reason: 'status', status: s }, String(s));
  }
});

test('a 200 must be application/json (Rule 108.4)', async () => {
  const body = json({ code: KEY, status: 1, product: { product_name: 'Coke' } });
  assert.equal((await get(200, body, { 'content-type': 'text/plain' })).reason, 'type');
  assert.equal((await get(200, body, {})).reason, 'type');
  // review-round-1.md S2: the same strict test as server/http/body.js (application/json, optional parameters only).
  assert.equal((await get(200, body, { 'content-type': 'application/jsonp' })).reason, 'type');
  assert.equal((await get(200, body, { 'content-type': 'application/json-evil' })).reason, 'type');
  assert.equal((await get(200, body, { 'content-type': 'application/jsonx; charset=utf-8' })).reason, 'type');
  assert.equal((await get(200, body, { 'content-type': 'Application/JSON; charset=utf-8' })).outcome, 'found');
  assert.equal((await get(200, body, { 'content-type': 'application/json;charset=utf-8' })).outcome, 'found');
  assert.equal((await get(200, body, { 'content-type': 'application/json' })).outcome, 'found');
});

test('size: 16,384 bytes is read, 16,385 is failed/size (Rule 108.4)', async () => {
  const pad = (n) => { const head = json({ code: KEY, status: 1, product: { product_name: 'Coke' } }).slice(0, -1) + ',"p":"'; return `${head}${'x'.repeat(n - head.length - 2)}"}`; };
  assert.equal(pad(16384).length, 16384);
  assert.equal((await get(200, pad(16384))).outcome, 'found');
  assert.deepEqual(await get(200, pad(16385)), { outcome: 'failed', reason: 'size' });
});

test('size counts bytes, not characters', async () => {
  const name = 'é'.repeat(8200); // 16,400 bytes in UTF-8
  assert.deepEqual(await get(200, json({ code: KEY, status: 1, product: { product_name: name } })), { outcome: 'failed', reason: 'size' });
});

test('an endless stream is cancelled at the cap', async () => {
  let pulls = 0;
  let cancelled = false;
  const stream = new ReadableStream({
    pull(c) { pulls += 1; c.enqueue(new Uint8Array(1024).fill(32)); },
    cancel() { cancelled = true; },
  });
  assert.deepEqual(await get(200, stream), { outcome: 'failed', reason: 'size' });
  assert.ok(cancelled, 'stream cancelled');
  assert.ok(pulls <= 20, `${pulls} chunks read`);
});

test('bad JSON, invalid UTF-8 and non-objects are failed/json (Rule 108.4)', async () => {
  for (const body of ['{"status":', '', 'null', '[]', '[{"status":1}]', '1', '"x"', 'true']) {
    assert.deepEqual(await get(200, body), { outcome: 'failed', reason: 'json' }, body);
  }
  assert.deepEqual(await get(200, new Uint8Array([0x7b, 0xff, 0x7d])), { outcome: 'failed', reason: 'json' });
});

test('code mismatch after padding to 13 is failed/mismatch; equal after padding is fine (Rule 108.5)', async () => {
  const ok = (code) => json({ code, status: 1, product: { product_name: 'N' } });
  assert.deepEqual(await get(200, ok('4006381333931')), { outcome: 'failed', reason: 'mismatch' });
  assert.deepEqual(await get(200, ok('')), { outcome: 'failed', reason: 'mismatch' });
  assert.equal((await get(200, ok('05449000000996'))).reason, 'mismatch', '14 characters never equal 13');
  const upc = createOffClient({ baseUrl: OFF_BASE_URL, fetchImpl: async () => new Response(ok('737628064502'), { headers: { 'content-type': 'application/json' } }) });
  assert.equal((await upc.get('0737628064502')).outcome, 'found');
  const ean8 = createOffClient({ baseUrl: OFF_BASE_URL, fetchImpl: async () => new Response(ok('96385074'), { headers: { 'content-type': 'application/json' } }) });
  assert.equal((await ean8.get('96385074')).outcome, 'found');
  // review-round-1.md S1: a number, a missing code or any other type is mismatch.
  for (const code of [5449000000996, null, true, ['5449000000996'], { v: '5449000000996' }]) {
    assert.deepEqual(await get(200, json({ code, status: 1, product: { product_name: 'N' } })), { outcome: 'failed', reason: 'mismatch' }, json(code));
  }
  assert.deepEqual(await get(200, json({ status: 1, product: { product_name: 'N' } })), { outcome: 'failed', reason: 'mismatch' }, 'missing code');
  assert.deepEqual(await get(200, '{"__proto__":{"code":"5449000000996"},"status":1,"product":{"product_name":"N"}}'), { outcome: 'failed', reason: 'mismatch' }, 'inherited code');
  assert.deepEqual(await get(200, json({ status: 0 })), { outcome: 'failed', reason: 'mismatch' }, 'a 200 without code, even status 0');
  // Mismatch wins over an unknown status (order 5 before 6).
  assert.equal((await get(200, json({ code: '4006381333931', status: 0 }))).reason, 'mismatch');
});

test('status !== 1 or a product that is not an object is unknown (Rule 108.6)', async () => {
  for (const v of [{ status: 0 }, { status: '1', product: { product_name: 'N' } }, { product: { product_name: 'N' } },
    { status: 1 }, { status: 1, product: null }, { status: 1, product: [] }, { status: 1, product: 'N' },
    { status: 1, product: ['N'] }]) {
    assert.deepEqual(await get(200, json({ code: KEY, ...v })), { outcome: 'unknown' }, json(v));
  }
});

test('an empty, non-string or inherited product_name is unknown (Rule 108.7)', async () => {
  for (const name of ['', '   ', '‮​', null, 5, ['N'], { a: 1 }]) {
    assert.deepEqual(await get(200, json({ code: KEY, status: 1, product: { product_name: name } })), { outcome: 'unknown' }, json(name));
  }
  assert.deepEqual(await get(200, `{"code":"${KEY}","status":1,"product":{"__proto__":{"product_name":"Polluted"}}}`), { outcome: 'unknown' });
  assert.deepEqual(await get(200, `{"code":"${KEY}","__proto__":{"status":1},"product":{"product_name":"N"}}`), { outcome: 'unknown' });
  assert.equal(({}).product_name, undefined, 'no prototype pollution');
});

test('get never throws: a throwing or odd fetch is failed/network; an abort is failed/timeout', async () => {
  const throwing = createOffClient({ baseUrl: OFF_BASE_URL, fetchImpl: () => { throw new Error('boom'); } });
  assert.deepEqual(await throwing.get(KEY), { outcome: 'failed', reason: 'network' });
  const odd = createOffClient({ baseUrl: OFF_BASE_URL, fetchImpl: async () => ({ nonsense: true }) });
  assert.deepEqual(await odd.get(KEY), { outcome: 'failed', reason: 'network' });
  const aborted = createOffClient({ baseUrl: OFF_BASE_URL, fetchImpl: async () => { throw new DOMException('t', 'AbortError'); } });
  assert.deepEqual(await aborted.get(KEY), { outcome: 'failed', reason: 'timeout' });
});

// ---------- raw loopback servers: chunked, close-delimited, lying Content-Length, gzip bomb, stall ----------

/** Serve one raw HTTP response (bytes after the head written as given) and record whether the socket was closed early. */
async function rawServer(write) {
  const state = { requests: 0 };
  const srv = net.createServer((sock) => {
    sock.on('error', () => {});
    sock.once('data', () => { state.requests += 1; write(sock); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;
  return { state, client: createOffClient({ baseUrl, userAgent: LOOKUP.USER_AGENT, timeoutMs: 1500 }),
    close: () => new Promise((r) => { srv.close(r); srv.unref(); }) };
}

const HEAD = (extra) => `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n${extra}\r\n`;

test('a chunked body over the cap is failed/size', async () => {
  const s = await rawServer((sock) => {
    sock.write(HEAD('Transfer-Encoding: chunked\r\n'));
    const chunk = 'x'.repeat(4096);
    for (let i = 0; i < 8; i += 1) sock.write(`${chunk.length.toString(16)}\r\n${chunk}\r\n`);
    sock.end('0\r\n\r\n');
  });
  try { assert.deepEqual(await s.client.get(KEY), { outcome: 'failed', reason: 'size' }); } finally { await s.close(); }
});

test('a close-delimited body over the cap is failed/size', async () => {
  const s = await rawServer((sock) => { sock.write(HEAD('Connection: close\r\n')); sock.end('x'.repeat(40000)); });
  try { assert.deepEqual(await s.client.get(KEY), { outcome: 'failed', reason: 'size' }); } finally { await s.close(); }
});

test('a Content-Length that claims a small body cannot smuggle more bytes', async () => {
  const body = json({ code: KEY, status: 1, product: { product_name: 'Coke' } });
  const s = await rawServer((sock) => { sock.write(HEAD('Content-Length: 10\r\n')); sock.end(body + 'x'.repeat(40000)); });
  try { assert.deepEqual(await s.client.get(KEY), { outcome: 'failed', reason: 'json' }); } finally { await s.close(); }
});

test('a Content-Length under the cap does not excuse a longer stream; a huge one is not trusted either', async () => {
  const s = await rawServer((sock) => { sock.write(HEAD('Content-Length: 50000\r\n')); sock.write('x'.repeat(20000)); });
  try { assert.deepEqual(await s.client.get(KEY), { outcome: 'failed', reason: 'size' }); } finally { await s.close(); }
});

test('a gzip bomb is cut at 16 KiB of decoded bytes', async () => {
  const bomb = zlib.gzipSync(Buffer.alloc(50 * 1024 * 1024, 32));
  assert.ok(bomb.length < 100000);
  const s = await rawServer((sock) => {
    sock.write(HEAD(`Content-Encoding: gzip\r\nContent-Length: ${bomb.length}\r\n`));
    sock.end(bomb);
  });
  try {
    const before = process.memoryUsage().rss;
    assert.deepEqual(await s.client.get(KEY), { outcome: 'failed', reason: 'size' });
    assert.ok(process.memoryUsage().rss - before < 40 * 1024 * 1024, 'the bomb was not inflated');
  } finally { await s.close(); }
});

test('a gzip body under the cap decodes and is read', async () => {
  const body = zlib.gzipSync(json({ code: KEY, status: 1, product: { product_name: 'Zipped' } }));
  const s = await rawServer((sock) => { sock.write(HEAD(`Content-Encoding: gzip\r\nContent-Length: ${body.length}\r\n`)); sock.end(body); });
  try { assert.deepEqual(await s.client.get(KEY), { outcome: 'found', name: 'Zipped' }); } finally { await s.close(); }
});

test('a body that stalls after the headers is failed/timeout', async () => {
  const s = await rawServer((sock) => { sock.write(HEAD('Content-Length: 500\r\n')); sock.write('{"status":'); });
  try { assert.deepEqual(await s.client.get(KEY), { outcome: 'failed', reason: 'timeout' }); } finally { await s.close(); }
});
