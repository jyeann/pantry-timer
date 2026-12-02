// design.md Rule 116, ADR-0017: lookup log lines carry outcomes and reason codes only, never the barcode, the key, the
// product name, ids or the fixture host. Unit part: the log.lookup whitelist. Integration part: every outcome through
// startServer with the local fixture (tests/fixtures/off-fixture.js, read-only).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../server/log.js';
import { startServer } from '../server/main.js';
import { LOOKUP } from '../server/services/lookup.js';
import { startOffFixture } from './fixtures/off-fixture.js';

const T = '2026-06-15T16:00:00.000Z';
const clock = { nowIso: () => T };

function capture() {
  const lines = [];
  return { lines, log: createLogger({ write: (l) => lines.push(JSON.parse(l)), production: false, clock }) };
}

describe('log.lookup whitelist (Rule 116)', () => {
  test('an upstream line keeps exactly t, lookup, outcome, reason, upstreamStatus and ms', () => {
    const { lines, log } = capture();
    log.lookup({ lookup: 'upstream', outcome: 'failed', reason: 'status', upstreamStatus: 429, ms: 12.34 });
    log.lookup({ lookup: 'upstream', outcome: 'found', ms: 3 });
    assert.deepEqual(lines, [
      { t: T, lookup: 'upstream', outcome: 'failed', reason: 'status', upstreamStatus: 429, ms: 12.3 },
      { t: T, lookup: 'upstream', outcome: 'found', ms: 3 },
    ]);
  });

  test('a refusal line keeps exactly t, lookup and reason', () => {
    const { lines, log } = capture();
    for (const reason of ['budget', 'inflight', 'cooldown', 'off', 'no_upstream']) log.lookup({ lookup: 'refused', reason, ms: 1, outcome: 'found' });
    assert.deepEqual(lines.map((l) => Object.keys(l).sort().join(',')), Array(5).fill('lookup,reason,t'));
    assert.deepEqual(lines.map((l) => l.reason), ['budget', 'inflight', 'cooldown', 'off', 'no_upstream']);
  });

  test('extra keys are dropped and values outside the fixed sets never pass through', () => {
    const { lines, log } = capture();
    log.lookup({
      lookup: 'upstream', outcome: 'found', ms: 2, barcode: '5449000000996', key: '5449000000996', name: 'Coca-Cola Original',
      userId: 7, householdId: 3, body: { barcode: '5449000000996' }, url: 'http://127.0.0.1:1234/x',
    });
    log.lookup({ lookup: 'upstream', outcome: 'Coca-Cola', reason: '5449000000996', upstreamStatus: '5449000000996', ms: 'x' });
    log.lookup({ lookup: 'refused', reason: '5449000000996' });
    log.lookup({ lookup: 'cache', outcome: 'found' });
    log.lookup(null);
    log.lookup('5449000000996');
    assert.deepEqual(lines[0], { t: T, lookup: 'upstream', outcome: 'found', ms: 2 });
    assert.deepEqual(lines[1], { t: T, lookup: 'upstream', ms: 0 });
    assert.deepEqual(lines[2], { t: T, lookup: 'refused' });
    assert.equal(lines.length, 3, 'a line of no known kind is not written at all');
    const text = JSON.stringify(lines);
    for (const s of ['5449000000996', 'Coca-Cola', '127.0.0.1', 'userId', 'householdId']) assert.ok(!text.includes(s), s);
  });
});

describe('no lookup log line carries the scan (Rule 116, ADR-0017, AC-J38 server side)', () => {
  let fixture;
  let app;
  let dir;
  const lines = [];
  before(async () => {
    fixture = await startOffFixture();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-logs-'));
  });
  after(async () => {
    if (app) await app.close();
    await fixture.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function boot(extraEnv = {}) {
    const saved = {};
    for (const [k, v] of Object.entries(extraEnv)) { saved[k] = process.env[k]; process.env[k] = v; }
    try {
      return await startServer({
        env: 'test', port: 0, dbPath: path.join(dir, `db-${Math.random().toString(36).slice(2)}.sqlite`),
        outboxPath: path.join(dir, 'outbox.jsonl'), now: T, scheduler: false, webhookSecret: 'w'.repeat(40),
        lookupBaseUrl: fixture.baseUrl, log: (l) => lines.push(l),
      });
    } finally {
      for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    }
  }

  async function user(a) {
    const r = await fetch(`${a.origin}/api/users`, {
      method: 'POST', headers: { Origin: a.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `u${Math.random().toString(36).slice(2)}@test.local`, password: 'password1', agreeTerms: true, timeZone: 'UTC', displayName: 'Ana' }),
    });
    assert.equal(r.status, 201);
    const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
    const me = await (await fetch(`${a.origin}/api/me`, { headers: { Cookie: cookie } })).json();
    return { cookie, csrf: me.csrfToken };
  }

  const lookup = async (a, u, barcode) => {
    const r = await fetch(`${a.origin}/api/lookup`, {
      method: 'POST', headers: { Origin: a.origin, Cookie: u.cookie, 'X-CSRF-Token': u.csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode }),
    });
    await r.text();
    return r.status;
  };

  test('found, unknown, failed, cache hit, rate-limited and off: lines hold no digits, name or fixture port', async () => {
    app = await boot();
    const ana = await user(app);
    assert.equal(await lookup(app, ana, '5449000000996'), 200); // found
    assert.equal(await lookup(app, ana, '5449 0000 00996'), 200); // cache hit: no lookup line
    assert.equal(await lookup(app, ana, '7376-2806-4502'), 200); // UPC-A, asked as 0737628064502: found
    assert.equal(await lookup(app, ana, '8000000000002'), 200); // unknown
    assert.equal(await lookup(app, ana, '5000000000012'), 502); // failed/status 500
    assert.equal(await lookup(app, ana, '5000000000104'), 502); // failed/mismatch
    for (let i = 0; i < LOOKUP.PER_USER.limit; i += 1) await lookup(app, ana, '5449000000996');
    assert.equal(await lookup(app, ana, '5449000000996'), 429); // rate-limited
    await app.close();

    app = await boot({ PT_LOOKUP: 'off' });
    const bo = await user(app);
    assert.equal(await lookup(app, bo, '5449000000996'), 503);
    await app.close();
    app = null;

    const parsed = lines.map((l) => JSON.parse(l));
    const lookupLines = parsed.filter((l) => 'lookup' in l);
    const upstream = lookupLines.filter((l) => l.lookup === 'upstream');
    assert.deepEqual(upstream.map((l) => l.outcome), ['found', 'found', 'unknown', 'failed', 'failed'],
      'one line per upstream call, none for cache hits or rate-limited requests');
    assert.deepEqual(upstream.map((l) => l.reason), [undefined, undefined, undefined, 'status', 'mismatch']);
    assert.equal(upstream[3].upstreamStatus, 500);
    for (const l of upstream) assert.equal(typeof l.ms, 'number');
    assert.deepEqual(lookupLines.filter((l) => l.lookup === 'refused').map((l) => l.reason), ['off']);

    // reqId is random base64url: drop it so a chance run of digits cannot look like the port.
    const all = parsed.map(({ reqId, ...rest }) => JSON.stringify(rest)).join('\n');
    for (const s of ['5449000000996', '544900000099', '737628064502', '8000000000002', '5000000000012', '5000000000104',
      'Coca-Cola', 'Peanut', String(fixture.port), 'openfoodfacts', '127.0.0.1']) {
      assert.ok(!all.includes(s), `no log line contains ${s}`);
    }
  });
});
