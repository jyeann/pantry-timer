// design.md Rules 31, 34, 81, 89, 97, 100: modes, paths, secrets and start-up guards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadConfig, ConfigError } from '../server/config.js';

const SECRET = 'x'.repeat(32);
const PROD_OK = { PT_ENV: 'production', PT_BILLING_WEBHOOK_SECRET: SECRET, PT_STUBS_ACK: 'local-only' };

test('defaults to development mode with .data paths, port 0 and the scheduler on', () => {
  const c = loadConfig({});
  assert.equal(c.mode, 'development');
  assert.equal(c.port, 0);
  assert.equal(c.dbPath, path.join('.data', 'pantry-timer.db'));
  assert.equal(c.outboxPath, path.join('.data', 'outbox.jsonl'));
  assert.equal(c.now, null);
  assert.equal(c.scheduler, true);
  assert.equal(c.billingProvider, 'stub');
});

test('accepts the three modes and nothing else (Rule 31)', () => {
  assert.equal(loadConfig({ PT_ENV: 'development' }).mode, 'development');
  assert.equal(loadConfig({ PT_ENV: 'test' }).mode, 'test');
  assert.equal(loadConfig(PROD_OK).mode, 'production');
  for (const bad of ['prod', 'TEST', 'staging', ' test']) {
    assert.throws(() => loadConfig({ PT_ENV: bad }), ConfigError, bad);
  }
});

test('NODE_ENV=production forces production whatever PT_ENV says (Rule 31)', () => {
  const c = loadConfig({ ...PROD_OK, PT_ENV: 'development', NODE_ENV: 'production' });
  assert.equal(c.mode, 'production');
  assert.throws(() => loadConfig({ PT_ENV: 'test', NODE_ENV: 'production' }), ConfigError);
});

test('PT_NOW pins the clock only in test mode and must be an ISO instant (Rules 31, 34)', () => {
  assert.equal(loadConfig({ PT_ENV: 'test', PT_NOW: '2026-06-15T16:00:00.000Z' }).now, '2026-06-15T16:00:00.000Z');
  assert.throws(() => loadConfig({ PT_NOW: '2026-06-15T16:00:00.000Z' }), ConfigError);
  assert.throws(() => loadConfig({ ...PROD_OK, PT_NOW: '2026-06-15T16:00:00.000Z' }), ConfigError);
  assert.throws(() => loadConfig({ PT_ENV: 'test', PT_NOW: 'yesterday' }), ConfigError);
  assert.throws(() => loadConfig({ PT_ENV: 'test', PT_NOW: '2026-06-15' }), ConfigError);
});

test('an empty PT_NOW counts as unset', () => {
  assert.equal(loadConfig({ PT_NOW: '' }).now, null);
});

test('production refuses to start without a 32-character webhook secret (Rule 97)', () => {
  assert.throws(() => loadConfig({ ...PROD_OK, PT_BILLING_WEBHOOK_SECRET: undefined }), /PT_BILLING_WEBHOOK_SECRET/);
  assert.throws(() => loadConfig({ ...PROD_OK, PT_BILLING_WEBHOOK_SECRET: 'x'.repeat(31) }), /PT_BILLING_WEBHOOK_SECRET/);
  assert.equal(loadConfig(PROD_OK).webhookSecret, SECRET);
});

test('production refuses to start without PT_STUBS_ACK=local-only (Rule 97)', () => {
  assert.throws(() => loadConfig({ ...PROD_OK, PT_STUBS_ACK: undefined }), /PT_STUBS_ACK/);
  assert.throws(() => loadConfig({ ...PROD_OK, PT_STUBS_ACK: 'yes' }), /PT_STUBS_ACK/);
});

test('guard errors never echo the secret value (Rule 97)', () => {
  const short = 'short-secret-value';
  try {
    loadConfig({ ...PROD_OK, PT_BILLING_WEBHOOK_SECRET: short });
    assert.fail('should throw');
  } catch (err) {
    assert.ok(!String(err.message).includes(short));
  }
});

test('development and test make a random webhook secret when none is set (Rule 100)', () => {
  const a = loadConfig({ PT_ENV: 'test' }).webhookSecret;
  const b = loadConfig({ PT_ENV: 'test' }).webhookSecret;
  assert.ok(a.length >= 32);
  assert.notEqual(a, b);
  assert.equal(loadConfig({ PT_BILLING_WEBHOOK_SECRET: 'given' }).webhookSecret, 'given');
});

test('reads paths and port from PT_DB_PATH, PT_OUTBOX_PATH and PT_PORT', () => {
  const c = loadConfig({ PT_DB_PATH: '/tmp/a.db', PT_OUTBOX_PATH: '/tmp/o.jsonl', PT_PORT: '8123' });
  assert.equal(c.dbPath, '/tmp/a.db');
  assert.equal(c.outboxPath, '/tmp/o.jsonl');
  assert.equal(c.port, 8123);
});

test('rejects a port that is not an integer from 0 to 65535', () => {
  for (const bad of ['-1', '65536', 'abc', '1.5']) {
    assert.throws(() => loadConfig({ PT_PORT: bad }), ConfigError, bad);
  }
});

test('the scheduler is off in test unless PT_SCHEDULER=on (Rule 89)', () => {
  assert.equal(loadConfig({ PT_ENV: 'test' }).scheduler, false);
  assert.equal(loadConfig({ PT_ENV: 'test', PT_SCHEDULER: 'on' }).scheduler, true);
  assert.equal(loadConfig({ PT_SCHEDULER: 'off' }).scheduler, false);
});

test('the stub is the only billing provider (Rule 81)', () => {
  assert.equal(loadConfig({ PT_BILLING_PROVIDER: 'stub' }).billingProvider, 'stub');
  assert.throws(() => loadConfig({ PT_BILLING_PROVIDER: 'stripe' }), ConfigError);
});

test('reports whether dev and test-only surfaces are enabled (Rule 96)', () => {
  assert.deepEqual([loadConfig({}).devRoutes, loadConfig({}).testRoutes], [true, false]);
  assert.deepEqual([loadConfig({ PT_ENV: 'test' }).devRoutes, loadConfig({ PT_ENV: 'test' }).testRoutes], [true, true]);
  assert.deepEqual([loadConfig(PROD_OK).devRoutes, loadConfig(PROD_OK).testRoutes], [false, false]);
});

// ---------- change 2: Rules 114 (PT_LOOKUP kill switch) and 115 (PT_LOOKUP_BASE_URL test seam) ----------

const OFF_BASE = 'https://world.openfoodfacts.org';
const FIXTURE = 'http://127.0.0.1:41234';
const ENVS = { development: {}, test: { PT_ENV: 'test' }, production: PROD_OK };

test('PT_LOOKUP defaults to on and accepts on and off in all three modes (Rule 114)', () => {
  for (const [mode, env] of Object.entries(ENVS)) {
    assert.equal(loadConfig(env).lookupEnabled, true, `${mode} default`);
    assert.equal(loadConfig({ ...env, PT_LOOKUP: 'on' }).lookupEnabled, true, `${mode} on`);
    assert.equal(loadConfig({ ...env, PT_LOOKUP: 'off' }).lookupEnabled, false, `${mode} off`);
    assert.equal(loadConfig({ ...env, PT_LOOKUP: '' }).lookupEnabled, true, `${mode} empty counts as unset`);
  }
});

test('any other PT_LOOKUP value is a ConfigError in all three modes (Rule 114)', () => {
  for (const [mode, env] of Object.entries(ENVS)) {
    for (const bad of ['OFF', 'On', 'false', '0', '1', 'yes', ' off', 'off ', 'disabled']) {
      assert.throws(() => loadConfig({ ...env, PT_LOOKUP: bad }), ConfigError, `${mode} ${JSON.stringify(bad)}`);
    }
  }
});

test('test mode honours a loopback PT_LOOKUP_BASE_URL; without it there is no upstream (Rule 115)', () => {
  const t = loadConfig({ PT_ENV: 'test', PT_LOOKUP_BASE_URL: FIXTURE });
  assert.equal(t.lookupBaseUrl, FIXTURE);
  assert.equal(t.lookupBaseUrlIgnored, false);
  assert.equal(loadConfig({ PT_ENV: 'test', PT_LOOKUP_BASE_URL: 'http://127.0.0.1:1' }).lookupBaseUrl, 'http://127.0.0.1:1');
  assert.equal(loadConfig({ PT_ENV: 'test', PT_LOOKUP_BASE_URL: 'http://127.0.0.1:65535' }).lookupBaseUrl, 'http://127.0.0.1:65535');
  const none = loadConfig({ PT_ENV: 'test' });
  assert.equal(none.lookupBaseUrl, null);
  assert.equal(none.lookupBaseUrlIgnored, false);
  assert.equal(loadConfig({ PT_ENV: 'test', PT_LOOKUP_BASE_URL: '' }).lookupBaseUrl, null);
});

test('test mode refuses any PT_LOOKUP_BASE_URL that is not http://127.0.0.1:<port> (Rule 115, C11)', () => {
  const bad = [
    'https://127.0.0.1:4000', 'http://localhost:4000', 'http://127.0.0.2:4000', 'http://127.0.0.1', 'http://127.0.0.1:',
    'http://127.0.0.1:4000/', 'http://127.0.0.1:4000/api', 'http://127.0.0.1:123456', 'http://127.0.0.1:65536',
    'http://127.0.0.1:99999', 'http://user@127.0.0.1:4000', 'HTTP://127.0.0.1:4000', ' http://127.0.0.1:4000',
    'http://127.0.0.1:4000\n', 'https://world.openfoodfacts.org', 'http://[::1]:4000', 'http://127.0.0.1:4000?x=1',
  ];
  for (const v of bad) {
    assert.throws(() => loadConfig({ PT_ENV: 'test', PT_LOOKUP_BASE_URL: v }), ConfigError, JSON.stringify(v));
  }
});

test('development and production ignore PT_LOOKUP_BASE_URL, whatever its value, and flag one warning (Rule 115)', () => {
  for (const env of [ENVS.development, ENVS.production]) {
    for (const v of [FIXTURE, 'http://evil.example:80', 'not a url']) {
      const c = loadConfig({ ...env, PT_LOOKUP_BASE_URL: v });
      assert.equal(c.lookupBaseUrl, OFF_BASE);
      assert.equal(c.lookupBaseUrlIgnored, true);
    }
    const plain = loadConfig(env);
    assert.equal(plain.lookupBaseUrl, OFF_BASE);
    assert.equal(plain.lookupBaseUrlIgnored, false);
  }
});

test('ConfigError for the lookup base URL does not echo the value', () => {
  const v = 'http://secret-host.example:1234';
  try {
    loadConfig({ PT_ENV: 'test', PT_LOOKUP_BASE_URL: v });
    assert.fail('should throw');
  } catch (err) {
    assert.ok(err instanceof ConfigError);
    assert.ok(!String(err.message).includes('secret-host'));
  }
});
