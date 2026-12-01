// Self-test of the test fixture tests/fixtures/off-fixture.js (test package H0), so a broken fixture is never
// mistaken for a broken build. Every expected value cites design.md Testability "Fixture server" or Rule 104.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startOffFixture, CODES, DIRTY_NAME, OVERSIZE_BYTES, REDIRECT_TARGET_PATH } from './fixtures/off-fixture.js';

/** design.md Rule 104: weights 3,1,3,... from the digit left of the check digit; check = (10 - sum mod 10) mod 10. */
function checkDigitOk(d) {
  const body = d.slice(0, -1).split('').reverse();
  const sum = body.reduce((s, c, i) => s + Number(c) * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(d.at(-1));
}

let fx;
before(async () => { fx = await startOffFixture(); });
after(async () => { await fx?.close(); });

const get = (path, init = {}) => fetch(`${fx.baseUrl}${path}`, { redirect: 'manual', ...init });

test('every fixture key and the mismatch echo code are valid GTINs; the two invalid design codes are not', () => {
  for (const key of Object.keys(CODES)) assert.ok(checkDigitOk(key), `${key} check digit`); // design.md Rule 104
  assert.ok(checkDigitOk('4006381333931')); // design.md Testability row 5000000000104
  assert.equal(checkDigitOk('5449000000997'), false); // design.md Testability barcode.test.js "invalid"
  assert.equal(checkDigitOk('8000000000003'), false); // ux.md Ambiguities B1
});

test('baseUrl matches the Rule 115 seam pattern', () => {
  assert.match(fx.baseUrl, /^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/); // design.md Rule 115
});

test('answers found, unknown and failure keys as the design table says and records path, search and headers', async () => {
  fx.reset();
  const r = await get('/api/v2/product/5449000000996.json?fields=code,product_name', { headers: { 'User-Agent': 'PantryTimer/0.3 (local prototype)', Accept: 'application/json' } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await r.json(), { code: '5449000000996', status: 1, product: { product_name: 'Coca-Cola Original' } }); // design.md Testability
  assert.equal(fx.requests.length, 1);
  assert.equal(fx.requests[0].path, '/api/v2/product/5449000000996.json');
  assert.equal(fx.requests[0].search, '?fields=code,product_name');
  assert.equal(fx.requests[0].headers['user-agent'], 'PantryTimer/0.3 (local prototype)'); // design.md Rule 107
  assert.deepEqual(fx.requestsFor('5449000000996').length, 1);

  assert.equal((await get('/api/v2/product/96385074.json')).status, 200);
  assert.equal((await (await get('/api/v2/product/0737628064502.json')).json()).product.product_name, 'Peanut noodles');
  assert.equal((await get('/api/v2/product/737628064502.json')).status, 500); // design.md Testability 12-digit path
  const unknown = await get('/api/v2/product/8000000000002.json');
  assert.equal(unknown.status, 404);
  assert.deepEqual(await unknown.json(), { status: 0 });
  assert.equal((await (await get('/api/v2/product/4000000000006.json')).json()).product.product_name, '');
  assert.equal((await get('/api/v2/product/5000000000012.json')).status, 500);
  const redirect = await get('/api/v2/product/5000000000036.json');
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('location'), `${fx.baseUrl}${REDIRECT_TARGET_PATH}`);
  assert.equal(fx.hits(REDIRECT_TARGET_PATH).length, 0); // design.md Testability "target never hit" (fetch did not follow)
  const big = await get('/api/v2/product/5000000000043.json');
  assert.equal((await big.text()).length, OVERSIZE_BYTES); // design.md Testability "20,000 bytes"
  assert.match((await get('/api/v2/product/5000000000050.json')).headers.get('content-type'), /^text\/html/);
  assert.equal(await (await get('/api/v2/product/5000000000067.json')).text(), '{"status":');
  const limited = await get('/api/v2/product/5000000000074.json');
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '120');
  assert.equal((await (await get('/api/v2/product/5000000000081.json')).json()).product.product_name, DIRTY_NAME);
  assert.equal((await (await get('/api/v2/product/5000000000098.json')).json()).product.product_name, '   ');
  assert.equal((await (await get('/api/v2/product/5000000000104.json')).json()).code, '4006381333931');
  assert.equal((await get('/api/v2/product/1234567890128.json')).status, 404); // "any other"
});

test('the slow key does not answer quickly, and hold/release and per-key overrides work', async () => {
  fx.reset();
  await assert.rejects(get('/api/v2/product/5000000000029.json', { signal: AbortSignal.timeout(300) }), { name: 'TimeoutError' });
  fx.hold('96385074');
  const pending = get('/api/v2/product/96385074.json');
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((r) => setImmediate(r));
  assert.equal(settled, false);
  fx.release('96385074');
  assert.equal((await pending).status, 200);
  fx.answer('5449000000996', { status: 503, headers: { 'Retry-After': '7' }, body: '' });
  assert.equal((await get('/api/v2/product/5449000000996.json')).status, 503);
  fx.reset();
  assert.equal((await get('/api/v2/product/5449000000996.json')).status, 200);
});
