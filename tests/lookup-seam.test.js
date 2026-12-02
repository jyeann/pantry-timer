// design.md Rules 114 and 115, Testability "Hidden-test seams": startServer({lookupBaseUrl}) and PT_LOOKUP from the
// environment; the ignored-outside-test warning is logged exactly once at start.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';
import { ConfigError } from '../server/config.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-seam-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const paths = () => { n += 1; return { dbPath: path.join(dir, `db${n}.sqlite`), outboxPath: path.join(dir, `outbox${n}.jsonl`) }; };
const WARN = 'PT_LOOKUP_BASE_URL ignored outside test';
const FIXTURE = 'http://127.0.0.1:45678';

async function withEnv(vars, fn) {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test('startServer maps lookupBaseUrl onto PT_LOOKUP_BASE_URL in test mode (Rule 115)', async () => {
  const app = await startServer({ env: 'test', ...paths(), lookupBaseUrl: FIXTURE });
  try {
    assert.equal(app.config.lookupBaseUrl, FIXTURE);
    assert.equal(app.config.lookupEnabled, true);
  } finally { await app.close(); }
});

test('test mode without a base URL has no upstream (Rule 115)', async () => {
  await withEnv({ PT_LOOKUP_BASE_URL: undefined }, async () => {
    const app = await startServer({ env: 'test', ...paths() });
    try { assert.equal(app.config.lookupBaseUrl, null); } finally { await app.close(); }
  });
});

test('a malformed lookupBaseUrl in test mode refuses to start (Rule 115)', async () => {
  await assert.rejects(startServer({ env: 'test', ...paths(), lookupBaseUrl: 'http://localhost:4000' }), ConfigError);
  await assert.rejects(startServer({ env: 'test', ...paths(), lookupBaseUrl: 'https://world.openfoodfacts.org' }), ConfigError);
});

test('startServer honours PT_LOOKUP from the environment (Rule 114)', async () => {
  await withEnv({ PT_LOOKUP: 'off' }, async () => {
    const app = await startServer({ env: 'test', ...paths() });
    try { assert.equal(app.config.lookupEnabled, false); } finally { await app.close(); }
  });
  await withEnv({ PT_LOOKUP: 'maybe' }, async () => {
    await assert.rejects(startServer({ env: 'test', ...paths() }), ConfigError);
  });
});

test('development ignores lookupBaseUrl and logs exactly one warning line at start (Rule 115)', async () => {
  const lines = [];
  const app = await startServer({ env: 'development', ...paths(), scheduler: false, lookupBaseUrl: FIXTURE, log: (l) => lines.push(l) });
  try {
    assert.equal(app.config.lookupBaseUrl, 'https://world.openfoodfacts.org');
    const warns = lines.map((l) => JSON.parse(l)).filter((o) => 'warn' in o);
    assert.equal(warns.length, 1);
    assert.equal(warns[0].warn, WARN);
    assert.deepEqual(Object.keys(warns[0]).sort(), ['t', 'warn']);
    assert.ok(!lines.some((l) => l.includes('45678')), 'the ignored value is not logged');
  } finally { await app.close(); }
});

test('production ignores PT_LOOKUP_BASE_URL, even a malformed one, with one warning line (Rule 115)', async () => {
  const lines = [];
  await withEnv({ PT_STUBS_ACK: 'local-only', PT_LOOKUP_BASE_URL: 'not even a url' }, async () => {
    const app = await startServer({ env: 'production', ...paths(), scheduler: false, webhookSecret: 'y'.repeat(32), log: (l) => lines.push(l) });
    try {
      assert.equal(app.config.lookupBaseUrl, 'https://world.openfoodfacts.org');
      assert.equal(lines.filter((l) => JSON.parse(l).warn === WARN).length, 1);
    } finally { await app.close(); }
  });
});

test('development without PT_LOOKUP_BASE_URL logs no lookup warning', async () => {
  const lines = [];
  await withEnv({ PT_LOOKUP_BASE_URL: undefined }, async () => {
    const app = await startServer({ env: 'development', ...paths(), scheduler: false, log: (l) => lines.push(l) });
    try { assert.equal(lines.filter((l) => 'warn' in JSON.parse(l)).length, 0); } finally { await app.close(); }
  });
});
