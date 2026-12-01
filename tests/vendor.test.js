// Vendored decoder files (design.md Rule 117, ADR-0008, ADR-0014; ticket T1, T3 step 6).
// Pins the bytes of the two third-party browser files and checks how the server serves them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/main.js';
import { SECURITY_HEADERS } from '../server/http/security.js';
import { VENDOR_FILES, TYPES, loadVendorFiles } from '../server/http/static.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = (p) => path.join(root, 'vendor', p);
const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex');

const PONYFILL = 'barcode-detector-3.2.5/ponyfill.js';
const WASM = 'zxing-wasm-3.1.8/zxing_reader.wasm';

test('ponyfill.js has the Rule 117 sha256 and size', () => {
  const buf = fs.readFileSync(vendor(PONYFILL));
  assert.equal(buf.length, 44635);
  assert.equal(sha256Hex(buf), '0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c');
});

test('zxing_reader.wasm has the Rule 117 sha256 and size', () => {
  const buf = fs.readFileSync(vendor(WASM));
  assert.equal(buf.length, 946307);
  assert.equal(sha256Hex(buf), '8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d');
});

test('licence files exist: MIT for both packages, Apache-2.0 for zxing-cpp (Module layout)', () => {
  for (const p of ['barcode-detector-3.2.5/LICENSE', 'zxing-wasm-3.1.8/LICENSE']) {
    assert.match(fs.readFileSync(vendor(p), 'utf8'), /MIT License/, p);
  }
  assert.match(fs.readFileSync(vendor('zxing-wasm-3.1.8/LICENSE.zxing-cpp'), 'utf8'), /Apache License\s+Version 2\.0/);
});

test('THIRD-PARTY-NOTICES.txt names both versions, integrity, hashes and the three licences', () => {
  const t = fs.readFileSync(vendor('THIRD-PARTY-NOTICES.txt'), 'utf8');
  for (const s of [
    'barcode-detector 3.2.5', 'zxing-wasm 3.1.8', 'f66b8ab4909e2ce33a1dc68add372e8d2ef99007',
    'sha512-TuJdsjU5U+b8+O5G1/ZgR8VeLHd1T/5GpjPDJLoafNZYuf438vVP6jriuvR1S9PWVbR2ZoOKleKEzG5ltdaM5g==',
    'sha512-FpxLK7/lfZrlnmqoRUZd+4qpVlYabsuPx6tRxzN7V/E9IwijQ1dOJSlJGHoA2Yc62hkdvzDD8+qjRPGUx+5j+g==',
    '0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c',
    '8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d',
    'dist/iife/ponyfill.js', 'dist/reader/zxing_reader.wasm',
    'MIT License', 'Apache License',
  ]) assert.ok(t.includes(s), s);
});

test('the SRI constant in detector.js equals base64(sha256(ponyfill.js)) (Rule 117, Rule 119)', async () => {
  const { VENDOR } = await import('../src/client/scan/detector.js');
  const digest = createHash('sha256').update(fs.readFileSync(vendor(PONYFILL))).digest('base64');
  assert.equal(VENDOR.integrity, `sha256-${digest}`);
  assert.equal(VENDOR.integrity, 'sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw=');
});

test('VENDOR_FILES is exactly the three Rule 117 paths with their types', () => {
  assert.deepEqual(Object.keys(VENDOR_FILES).sort(), [
    '/vendor/THIRD-PARTY-NOTICES.txt',
    '/vendor/barcode-detector-3.2.5/ponyfill.js',
    '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm',
  ]);
  assert.equal(TYPES.wasm, 'application/wasm');
  assert.equal(TYPES.txt, 'text/plain; charset=utf-8');
  assert.equal(VENDOR_FILES['/vendor/barcode-detector-3.2.5/ponyfill.js'].type, TYPES.js);
  assert.equal(VENDOR_FILES['/vendor/zxing-wasm-3.1.8/zxing_reader.wasm'].type, TYPES.wasm);
  assert.equal(VENDOR_FILES['/vendor/THIRD-PARTY-NOTICES.txt'].type, TYPES.txt);
});

test('loadVendorFiles throws when a vendored file is missing (start-up stops, Rule 117)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-vendor-'));
  try {
    assert.throws(() => loadVendorFiles(dir), /vendor/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('review-round-1.md S4: loadVendorFiles checks the pinned sha256 of both vendored files and names only the file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-vendor-'));
  try {
    for (const { file } of Object.values(VENDOR_FILES)) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.copyFileSync(vendor(file), path.join(dir, file));
    }
    assert.equal(loadVendorFiles(dir).size, 3, 'the real files pass');
    for (const file of [PONYFILL, WASM]) {
      const full = path.join(dir, file);
      const good = fs.readFileSync(full);
      const bad = Buffer.from(good);
      bad[bad.length - 1] ^= 1;
      fs.writeFileSync(full, bad);
      assert.throws(() => loadVendorFiles(dir), (err) => {
        assert.ok(err.message.includes(`vendor/${file}`), err.message);
        assert.doesNotMatch(err.message, /[0-9a-f]{64}/, 'no hash in the message');
        return true;
      });
      fs.writeFileSync(full, good);
    }
    // THIRD-PARTY-NOTICES.txt is not pinned.
    fs.appendFileSync(path.join(dir, 'THIRD-PARTY-NOTICES.txt'), '\n');
    assert.equal(loadVendorFiles(dir).size, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- HTTP ----------

let dir;
let app;
const logs = [];
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: '2026-06-15T16:00:00.000Z', scheduler: false, webhookSecret: randomBytes(24).toString('hex'), log: (line) => logs.push(line),
  });
});
after(async () => {
  await app?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function raw(method, p) {
  const u = new URL(app.origin);
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: u.port, method, path: p, headers: { Host: u.host }, setHost: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

function assertGlobalHeaders(h) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(h[k.toLowerCase()], v, k);
}

for (const [urlPath, file, type] of [
  ['/vendor/barcode-detector-3.2.5/ponyfill.js', PONYFILL, 'text/javascript; charset=utf-8'],
  ['/vendor/zxing-wasm-3.1.8/zxing_reader.wasm', WASM, 'application/wasm'],
  ['/vendor/THIRD-PARTY-NOTICES.txt', 'THIRD-PARTY-NOTICES.txt', 'text/plain; charset=utf-8'],
]) {
  test(`GET ${urlPath} serves the file byte for byte as ${type} with the global headers`, async () => {
    const r = await raw('GET', urlPath);
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], type);
    assert.ok(r.body.equals(fs.readFileSync(vendor(file))));
    assertGlobalHeaders(r.headers);
  });

  test(`HEAD ${urlPath} answers 200 with no body`, async () => {
    const r = await raw('HEAD', urlPath);
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], type);
    assert.equal(r.body.length, 0);
  });
}

test('any other /vendor/ path is the 404 shell (Rule 117)', async () => {
  for (const p of ['/vendor/LICENSE', '/vendor/../package.json', '/vendor/barcode-detector-3.2.5/LICENSE',
    '/vendor/zxing-wasm-3.1.8/LICENSE.zxing-cpp', '/vendor/', '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm/x', '/vendor/%2e%2e/package.json']) {
    const r = await raw('GET', p);
    assert.equal(r.status, 404, p);
    assert.equal(r.headers['content-type'], 'text/html; charset=utf-8', p);
    assertGlobalHeaders(r.headers);
  }
});

test('POST to a vendor file is not served (GET and HEAD only)', async () => {
  const r = await raw('POST', '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm');
  assert.notEqual(r.status, 200);
  assert.equal(r.headers['content-type'], 'text/html; charset=utf-8');
});

test('vendor requests are logged with the route /vendor/* (Rule 117)', async () => {
  logs.length = 0;
  await raw('GET', '/vendor/THIRD-PARTY-NOTICES.txt');
  await new Promise((r) => setImmediate(r));
  const lines = logs.map((l) => JSON.parse(l)).filter((l) => l.route !== undefined);
  assert.ok(lines.some((l) => l.route === '/vendor/*' && l.status === 200), JSON.stringify(lines));
});
