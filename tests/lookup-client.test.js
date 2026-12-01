// src/client/scan/lookup-client.js (design.md Interfaces LookupOutcome, Rule 106 client mapping, Conflict C10;
// ticket T11 step 6). The request goes through the injected api helper; only the digits are sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupBarcode } from '../src/client/scan/lookup-client.js';

function fakeApi(answer) {
  const calls = [];
  return {
    calls,
    async request(method, path, body) {
      calls.push({ method, path, body });
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer() : answer;
    },
  };
}
const err = (status, code, extra = {}) => ({ status, ok: false, body: { error: { code, message: 'x', ...extra } } });

test('sends exactly POST /api/lookup {barcode: digits} and nothing else (ux.md J38, design.md API)', async () => {
  const api = fakeApi({ status: 200, ok: true, body: { result: 'found', barcode: '0737628064502', name: 'Peanut noodles' } });
  const out = await lookupBarcode({ api, digits: '737628064502' });
  assert.deepEqual(api.calls, [{ method: 'POST', path: '/api/lookup', body: { barcode: '737628064502' } }]);
  assert.deepEqual(out, { kind: 'found', name: 'Peanut noodles' });
});

test('200 unknown, and 200 found with an empty or missing name, are Unknown (ux.md state Unknown)', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi({ status: 200, body: { result: 'unknown', barcode: '8000000000002' } }), digits: '8000000000002' }), { kind: 'unknown' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi({ status: 200, body: { result: 'found', name: '   ' } }), digits: '4000000000006' }), { kind: 'unknown' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi({ status: 200, body: { result: 'found' } }), digits: '4000000000006' }), { kind: 'unknown' });
});

test('200 with an unexpected body is Lookup failed', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi({ status: 200, body: null }), digits: '5449000000996' }), { kind: 'failed' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi({ status: 200, body: { result: 'maybe' } }), digits: '5449000000996' }), { kind: 'failed' });
});

test('HTTP 404 from /api/lookup is Lookup failed, never Unknown (Conflict C10, Rule 106)', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(404, 'not_found')), digits: '8000000000002' }), { kind: 'failed' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi({ status: 404, body: null }), digits: '8000000000002' }), { kind: 'failed' });
});

test('502, 503, 500 and any other unexpected status are Lookup failed (Rule 106)', async () => {
  for (const s of [500, 502, 503, 418, 413, 415]) {
    assert.deepEqual(await lookupBarcode({ api: fakeApi(err(s, 'lookup_failed')), digits: '5000000000012' }), { kind: 'failed' }, String(s));
  }
  // 403 with a code other than read_only / no_household (csrf_failed): failed
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(403, 'csrf_failed')), digits: '5449000000996' }), { kind: 'failed' });
});

test('429 is Rate limited; 401 session; 403 read_only and no_household', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(429, 'rate_limited')), digits: '5449000000996' }), { kind: 'rate_limited' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(401, 'session_ended')), digits: '5449000000996' }), { kind: 'session' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(403, 'read_only')), digits: '5449000000996' }), { kind: 'read_only' });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(403, 'no_household')), digits: '5449000000996' }), { kind: 'no_household' });
});

test('400 with a barcode field error is invalid with the problem (length keeps its count)', async () => {
  const len = err(400, 'length', { fields: { barcode: { code: 'length', message: 'm', params: { length: 7 } } } });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(len), digits: '1234567' }), { kind: 'invalid', problem: { code: 'length', length: 7 } });
  const cd = err(400, 'check_digit', { fields: { barcode: { code: 'check_digit', message: 'm' } } });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(cd), digits: '5449000000997' }), { kind: 'invalid', problem: { code: 'check_digit' } });
  for (const c of ['required', 'digits']) {
    const r = err(400, c, { fields: { barcode: { code: c, message: 'm' } } });
    assert.deepEqual(await lookupBarcode({ api: fakeApi(r), digits: 'x' }), { kind: 'invalid', problem: { code: c } });
  }
});

test('400 without a known barcode field error (bad_json, unknown code) is Lookup failed', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi(err(400, 'bad_json')), digits: '5449000000996' }), { kind: 'failed' });
  const odd = err(400, 'weird', { fields: { barcode: { code: 'weird' } } });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(odd), digits: '5449000000996' }), { kind: 'failed' });
  const noLen = err(400, 'length', { fields: { barcode: { code: 'length' } } });
  assert.deepEqual(await lookupBarcode({ api: fakeApi(noLen), digits: '1' }), { kind: 'invalid', problem: { code: 'length', length: 1 } });
});

test('a rejected request (no network) is offline', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi(new TypeError('Failed to fetch')), digits: '5449000000996' }), { kind: 'offline' });
});

test('an answer without a status is Lookup failed', async () => {
  assert.deepEqual(await lookupBarcode({ api: fakeApi(undefined), digits: '5449000000996' }), { kind: 'failed' });
});
