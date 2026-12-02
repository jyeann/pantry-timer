// design.md Rule 110, Data model, ADR-0011: product_names cache repo (get live rows, upsert, purge, cap), TTLs and the
// scheduler purge. Constant SQL only (Rule 95, scanned by safety.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../server/db.js';
import { createProductNameRepo, cacheRowFor } from '../server/repos/product-names.js';
import { LOOKUP } from '../server/services/lookup.js';
import { startServer } from '../server/main.js';

const T0 = '2026-12-01T12:00:00.000Z';
const DAY = 86_400_000;
const at = (ms) => new Date(Date.parse(T0) + ms).toISOString();

function setup() {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  return { db, repo: createProductNameRepo(db) };
}

test('put then get: a found name and a cached unknown (name null); a missing code is null', () => {
  const { db, repo } = setup();
  repo.put({ code: '5449000000996', name: 'Coca-Cola Original', fetchedIso: T0, expiresIso: at(DAY) });
  repo.put({ code: '8000000000002', name: null, fetchedIso: T0, expiresIso: at(DAY) });
  assert.deepEqual(repo.get('5449000000996', T0), { name: 'Coca-Cola Original' });
  assert.deepEqual(repo.get('8000000000002', T0), { name: null });
  assert.equal(repo.get('96385074', T0), null);
  assert.equal(repo.size(), 2);
  db.close();
});

test('get returns live rows only: expires_at > now (boundary is expired)', () => {
  const { db, repo } = setup();
  repo.put({ code: '96385074', name: 'Mints', fetchedIso: T0, expiresIso: at(1000) });
  assert.deepEqual(repo.get('96385074', at(999)), { name: 'Mints' });
  assert.equal(repo.get('96385074', at(1000)), null);
  assert.equal(repo.get('96385074', at(1001)), null);
  db.close();
});

test('put is an upsert: a newer answer replaces the row', () => {
  const { db, repo } = setup();
  repo.put({ code: '96385074', name: null, fetchedIso: T0, expiresIso: at(DAY) });
  repo.put({ code: '96385074', name: 'Mints', fetchedIso: at(5), expiresIso: at(30 * DAY) });
  assert.deepEqual(repo.get('96385074', at(2 * DAY)), { name: 'Mints' });
  assert.equal(repo.size(), 1);
  assert.deepEqual({ ...db.prepare('SELECT fetched_at, expires_at FROM product_names').get() }, { fetched_at: at(5), expires_at: at(30 * DAY) });
  db.close();
});

test('put ignores write errors (Failure modes: the lookup still answers) and reports them to the logger', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const errors = [];
  const repo = createProductNameRepo(db, { log: { error: (e) => errors.push(e) } });
  assert.equal(repo.put({ code: 'not-a-code', name: 'X', fetchedIso: T0, expiresIso: at(DAY) }), false);
  assert.equal(repo.put({ code: '96385074', name: 'x'.repeat(101), fetchedIso: T0, expiresIso: at(DAY) }), false);
  assert.equal(errors.length, 2);
  assert.equal(repo.put({ code: '96385074', name: 'Mints', fetchedIso: T0, expiresIso: at(DAY) }), true);
  db.close();
  assert.doesNotThrow(() => createProductNameRepo(openDatabase(':memory:', { nowIso: () => T0 })).put({ code: 'x', name: 'y', fetchedIso: T0, expiresIso: T0 }));
});

test('TTLs: found 30 days, unknown 1 day, failures never cached (Rule 110)', () => {
  assert.deepEqual(cacheRowFor('5449000000996', { outcome: 'found', name: 'Coca-Cola Original' }, T0),
    { code: '5449000000996', name: 'Coca-Cola Original', fetchedIso: T0, expiresIso: at(30 * DAY) });
  assert.deepEqual(cacheRowFor('8000000000002', { outcome: 'unknown' }, T0),
    { code: '8000000000002', name: null, fetchedIso: T0, expiresIso: at(DAY) });
  for (const reason of ['timeout', 'network', 'status', 'redirect', 'type', 'size', 'json', 'mismatch']) {
    assert.equal(cacheRowFor('5449000000996', { outcome: 'failed', reason }, T0), null, reason);
  }
  assert.equal(LOOKUP.FOUND_TTL_DAYS, 30);
  assert.equal(LOOKUP.UNKNOWN_TTL_DAYS, 1);
});

test('TTL boundaries through the repo: found live until 30 days, unknown until 1 day', () => {
  const { db, repo } = setup();
  repo.put(cacheRowFor('5449000000996', { outcome: 'found', name: 'Coke' }, T0));
  repo.put(cacheRowFor('8000000000002', { outcome: 'unknown' }, T0));
  assert.deepEqual(repo.get('8000000000002', at(DAY - 1)), { name: null });
  assert.equal(repo.get('8000000000002', at(DAY)), null);
  assert.deepEqual(repo.get('5449000000996', at(30 * DAY - 1)), { name: 'Coke' });
  assert.equal(repo.get('5449000000996', at(30 * DAY)), null);
  db.close();
});

test('purge deletes expired rows (expires_at <= now) and keeps live ones', () => {
  const { db, repo } = setup();
  repo.put({ code: '96385074', name: 'Mints', fetchedIso: T0, expiresIso: at(1000) });
  repo.put({ code: '5449000000996', name: 'Coke', fetchedIso: T0, expiresIso: at(1001) });
  repo.put({ code: '8000000000002', name: null, fetchedIso: T0, expiresIso: at(500) });
  assert.equal(repo.purge(at(1000)), 2);
  assert.equal(repo.size(), 1);
  assert.deepEqual(repo.get('5449000000996', at(1000)), { name: 'Coke' });
  db.close();
});

const seed = (db, n, { fetched = (i) => at(i * 1000), expires = () => at(30 * DAY) } = {}) => {
  const ins = db.prepare('INSERT INTO product_names (code, name, fetched_at, expires_at) VALUES (?, ?, ?, ?)');
  db.exec('BEGIN');
  for (let i = 0; i < n; i += 1) ins.run(String(10_000_000 + i), `P${i}`, fetched(i), expires(i));
  db.exec('COMMIT');
};

test('cap: 10,005 rows become 10,000 after one purge, oldest fetched_at first (Rule 110)', () => {
  const { db, repo } = setup();
  seed(db, 10_005);
  assert.equal(repo.purge(T0), 5);
  assert.equal(repo.size(), LOOKUP.CACHE_MAX_ROWS);
  const left = db.prepare('SELECT min(code) AS lo FROM product_names').get().lo;
  assert.equal(left, '10000005');
  db.close();
});

test('cap ties on fetched_at are broken by code', () => {
  const { db, repo } = setup();
  seed(db, 10_002, { fetched: () => T0 });
  assert.equal(repo.purge(T0), 2);
  assert.equal(repo.get('10000000', T0), null);
  assert.equal(repo.get('10000001', T0), null);
  assert.deepEqual(repo.get('10000002', T0), { name: 'P2' });
  db.close();
});

test('expired rows go first, then the cap applies to what is left', () => {
  const { db, repo } = setup();
  // 10,010 rows: the 20 newest are expired, so removing them leaves 9,990 and the cap removes nothing.
  seed(db, 10_010, { expires: (i) => (i >= 9_990 ? at(-1) : at(30 * DAY)) });
  assert.equal(repo.purge(T0), 20);
  assert.equal(repo.size(), 9_990);
  assert.deepEqual(repo.get('10000000', T0), { name: 'P0' }, 'the oldest live row stays');
  db.close();
});

test('at exactly 10,000 rows nothing is removed', () => {
  const { db, repo } = setup();
  seed(db, 10_000);
  assert.equal(repo.purge(T0), 0);
  assert.equal(repo.size(), 10_000);
  db.close();
});

test('the scheduler tick purges expired product_names rows', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-pn-'));
  let tick = null;
  const timers = { setInterval: (fn) => { tick = fn; return { unref() {} }; }, clearInterval: () => {} };
  const app = await startServer({ env: 'test', now: T0, scheduler: true, timers, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'o.jsonl') });
  try {
    const ins = app.db.prepare('INSERT INTO product_names (code, name, fetched_at, expires_at) VALUES (?, ?, ?, ?)');
    ins.run('96385074', 'Mints', T0, at(-1));
    ins.run('5449000000996', 'Coke', T0, at(DAY));
    assert.equal(typeof tick, 'function');
    tick();
    assert.deepEqual(app.db.prepare('SELECT code FROM product_names').all().map((r) => r.code), ['5449000000996']);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
