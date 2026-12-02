// submitItem: the one client add path shared by /app and /app/scan (design.md Interfaces, Rules 72, 124; ADR-0016).
// A fake api records every request; each AddOutcome is checked. No DOM, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitItem } from '../src/client/add-item.js';
import { NAME_ERROR, DATE_ERROR } from '../src/items.js';

/** A fake api whose request() answers from a list (an Error rejects, as a fetch failure does). */
function fakeApi(...answers) {
  const calls = [];
  return {
    calls,
    request(method, path, body, headers, options) {
      calls.push({ method, path, body, headers, options, args: arguments.length });
      const a = answers.shift();
      if (a instanceof Error) return Promise.reject(a);
      return Promise.resolve({ ok: a.status >= 200 && a.status < 300, headers: new Map(), body: null, ...a });
    },
  };
}

const ITEM = { id: 7, name: 'Milk', expiry: '2026-12-05', addedBy: { label: 'Ann' } };
const raw = (name = 'Milk', date = '2026-12-05') => ({ name, date });

test('an empty name gives invalid with the base name error and sends nothing (Rule 72.1)', async () => {
  const api = fakeApi();
  const out = await submitItem({ api, raw: raw('   ', '2026-12-05') });
  assert.deepEqual(out, { kind: 'invalid', errors: { name: NAME_ERROR } });
  assert.equal(api.calls.length, 0);
});

test('a bad date gives invalid with the base date error and sends nothing', async () => {
  const api = fakeApi();
  const out = await submitItem({ api, raw: raw('Milk', '2026-02-30') });
  assert.deepEqual(out, { kind: 'invalid', errors: { date: DATE_ERROR } });
  assert.equal(api.calls.length, 0);
});

test('both fields wrong give both errors', async () => {
  const api = fakeApi();
  const out = await submitItem({ api, raw: raw('', '') });
  assert.deepEqual(out, { kind: 'invalid', errors: { name: NAME_ERROR, date: DATE_ERROR } });
  assert.equal(api.calls.length, 0);
});

test('201 gives added with the server item, count, version and what was sent (normalised name)', async () => {
  const api = fakeApi({ status: 201, body: { item: ITEM, itemCount: 4, version: 12 } });
  const out = await submitItem({ api, raw: raw('  Milk   ', '2026-12-05') });
  assert.deepEqual(out, { kind: 'added', item: ITEM, itemCount: 4, version: 12, sent: { name: 'Milk', expiry: '2026-12-05' } });
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].method, 'POST');
  assert.equal(api.calls[0].path, '/api/items');
  assert.deepEqual(api.calls[0].body, { name: 'Milk', expiry: '2026-12-05' });
  assert.equal(api.calls[0].args, 3, 'same call shape as /app before the extraction: no extra headers or options');
});

test('the POST is sent synchronously, before submitItem yields (no added delay on /app)', () => {
  const api = fakeApi({ status: 201, body: { item: ITEM, itemCount: 1, version: 1 } });
  const p = submitItem({ api, raw: raw() });
  assert.equal(api.calls.length, 1);
  return p;
});

test('400 with fields gives fields with the server field map', async () => {
  const fields = { name: { code: 'name_required', message: 'Enter a name.' } };
  const api = fakeApi({ status: 400, body: { error: { code: 'invalid', fields } } });
  const out = await submitItem({ api, raw: raw() });
  assert.deepEqual(out, { kind: 'fields', fields });
});

test('400 without fields gives failed with the sent name', async () => {
  const api = fakeApi({ status: 400, body: { error: { code: 'bad_json' } } });
  assert.deepEqual(await submitItem({ api, raw: raw(' Milk ') }), { kind: 'failed', name: 'Milk' });
});

for (const code of ['limit_items', 'limit_fair_use', 'read_only']) {
  test(`403 ${code} gives refused with that code (Rules 67, 68)`, async () => {
    const api = fakeApi({ status: 403, body: { error: { code } } });
    assert.deepEqual(await submitItem({ api, raw: raw() }), { kind: 'refused', code });
  });
}

test('403 with another server code (csrf_failed) is passed through as refused, as /app showed it before', async () => {
  const api = fakeApi({ status: 403, body: { error: { code: 'csrf_failed' } } });
  assert.deepEqual(await submitItem({ api, raw: raw() }), { kind: 'refused', code: 'csrf_failed' });
});

test('403 no_household gives no_household', async () => {
  const api = fakeApi({ status: 403, body: { error: { code: 'no_household', params: { name: 'Home' } } } });
  assert.deepEqual(await submitItem({ api, raw: raw() }), { kind: 'no_household' });
});

test('403 without an error code gives failed', async () => {
  const api = fakeApi({ status: 403, body: null });
  assert.deepEqual(await submitItem({ api, raw: raw() }), { kind: 'failed', name: 'Milk' });
});

test('401 gives session, whatever the body', async () => {
  assert.deepEqual(await submitItem({ api: fakeApi({ status: 401, body: null }), raw: raw() }), { kind: 'session' });
  assert.deepEqual(await submitItem({ api: fakeApi({ status: 401, body: { error: { code: 'session_required' } } }), raw: raw() }), { kind: 'session' });
});

for (const status of [500, 502, 404, 409, 200]) {
  test(`status ${status} gives failed with the sent name (Rule 77 save failed)`, async () => {
    const api = fakeApi({ status, body: status === 500 ? { error: { code: 'server_error' } } : null });
    assert.deepEqual(await submitItem({ api, raw: raw('  Oat milk ') }), { kind: 'failed', name: 'Oat milk' });
  });
}

test('a rejected request (network down) gives offline', async () => {
  const api = fakeApi(new TypeError('Failed to fetch'));
  assert.deepEqual(await submitItem({ api, raw: raw() }), { kind: 'offline' });
  assert.equal(api.calls.length, 1);
});

test('the raw values are read once, so later edits to the object do not change what is sent', async () => {
  const api = fakeApi({ status: 201, body: { item: ITEM, itemCount: 1, version: 1 } });
  const r = raw();
  const p = submitItem({ api, raw: r });
  r.name = 'Changed';
  const out = await p;
  assert.deepEqual(out.sent, { name: 'Milk', expiry: '2026-12-05' });
});
