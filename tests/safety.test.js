// Static safety scans (design.md Testability "Static scans"; Rules 20, 33, 34, 37, 93, 95, 101).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (f) => path.relative(root, f).split(path.sep).join('/');

/** All files under dir (recursive), skipping dot-entries. */
function walk(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

const read = (f) => fs.readFileSync(f, 'utf8');
const srcFiles = walk(path.join(root, 'src'), '.js');
const serverFiles = walk(path.join(root, 'server'), '.js');
const sharedFiles = walk(path.join(root, 'src', 'shared'), '.js');
const pageFiles = walk(path.join(root, 'public'), '.html');

// ---------- Rule 101: base modules frozen ----------

/** SHA-256 recorded at tag base-0.1.0 (`git show base-0.1.0:src/<f> | sha256sum`). */
const BASE_SHA256 = {
  'dates.js': 'a990b663f320badea5752ab1e1f8daded05bdf12ba446f364e3101fc227a279b',
  'status.js': '1748797770a448a60280a90f9c3ebac82b3e972f8cbd31a5256a1a144ea5d3b6',
  'items.js': 'cf4de809b9399de0eabd0b9a4d83eebd81055ef5e71853709cd72214662b5d46',
  'storage.js': 'be959a0adb7649114cf094c25cd0279e3ad14e6637cc22cef87877e8313c9077',
};
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

for (const [file, hash] of Object.entries(BASE_SHA256)) {
  test(`src/${file} is byte-identical to tag base-0.1.0 (Rule 101)`, () => {
    assert.equal(sha256(fs.readFileSync(path.join(root, 'src', file))), hash);
  });
}

test('the recorded hashes match the base-0.1.0 tag when git can show it (Rule 101)', (t) => {
  let blobs;
  try {
    blobs = Object.keys(BASE_SHA256).map((f) => execFileSync('git', ['show', `base-0.1.0:src/${f}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    t.skip('git or the base-0.1.0 tag is not available here');
    return;
  }
  assert.deepEqual(blobs.map(sha256), Object.values(BASE_SHA256));
});

// change 2 design.md "Base rules changed", check 2: the four frozen files equal revision f176b26 (the change 2
// starting point) in the working tree, uncommitted edits included. Skips only where git or that revision is missing.
const FROZEN = Object.keys(BASE_SHA256).map((f) => `src/${f}`);
const FROZEN_REV = 'f176b26';

/** Exit status of `git diff --quiet <rev> -- <files>`: 0 same, 1 different; null when git or rev is unavailable. */
function gitDiffStatus(rev, files) {
  try {
    execFileSync('git', ['cat-file', '-e', `${rev}^{commit}`], { cwd: root, stdio: 'ignore' });
  } catch {
    return null;
  }
  try {
    execFileSync('git', ['diff', '--quiet', '--exit-code', rev, '--', ...files], { cwd: root, stdio: 'ignore' });
    return 0;
  } catch (e) {
    return typeof e.status === 'number' ? e.status : null;
  }
}

test(`the four frozen modules show no git diff against ${FROZEN_REV} (Rule 101, change 2 check 2)`, (t) => {
  // Self-check: the same helper does see a difference where one exists (package.json changed after f176b26).
  const control = gitDiffStatus(FROZEN_REV, ['package.json']);
  if (control === null) {
    t.skip(`git or revision ${FROZEN_REV} is not available here`);
    return;
  }
  assert.equal(control, 1, 'control: package.json differs from f176b26, so the helper can detect a diff');
  assert.equal(gitDiffStatus(FROZEN_REV, FROZEN), 0, `${FROZEN.join(', ')} differ from ${FROZEN_REV}`);
});

// ---------- Rule 33: no runtime dependencies ----------

test('package.json has no runtime dependencies and needs Node 22.13 or newer (Rule 33, Stack)', () => {
  const pkg = JSON.parse(read(path.join(root, 'package.json')));
  assert.ok(pkg.dependencies === undefined || Object.keys(pkg.dependencies).length === 0, 'no dependencies');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines.node, '>=22.13');
});

test('package.json has no "dependencies" key at all (Rule 117: "keeps no dependencies key")', () => {
  const pkg = JSON.parse(read(path.join(root, 'package.json')));
  assert.equal(Object.hasOwn(pkg, 'dependencies'), false);
  // The LEAD one-liner (TASKS.md step 7) must exit 0 on Node 22: process.exit rejects a boolean, hence Number(...).
  const out = execFileSync(process.execPath, ['-e', "process.exit(Number('dependencies' in require('./package.json')))"], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(out.length, 0);
});

test('package.json version is 0.3.0 and matches the lookup User-Agent PantryTimer/0.3 (dark-run default, question 3; C8)', async () => {
  const pkg = JSON.parse(read(path.join(root, 'package.json')));
  const { LOOKUP } = await import('../server/services/lookup.js');
  assert.equal(pkg.version, '0.3.0');
  const ua = /^PantryTimer\/(\d+)\.(\d+) \(local prototype\)$/.exec(LOOKUP.USER_AGENT);
  assert.ok(ua, LOOKUP.USER_AGENT);
  assert.equal(pkg.version.split('.').slice(0, 2).join('.'), `${ua[1]}.${ua[2]}`);
});

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
function importsOf(code) {
  return [...code.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3]);
}
const allowedSpecifier = (s) => s.startsWith('node:') || s.startsWith('./') || s.startsWith('../');

test('the import scanner finds static, side-effect and dynamic imports', () => {
  const code = "import a from 'x';\nimport { b } from \"./b.js\";\nimport './c.js';\nexport { d } from '../d.js';\nconst e = await import('node:fs');";
  assert.deepEqual(importsOf(code), ['x', './b.js', './c.js', '../d.js', 'node:fs']);
});

test('server and shared code import only node: built-ins and relative files (Rule 33)', () => {
  for (const f of [...serverFiles, ...sharedFiles, path.join(root, 'scripts', 'serve.js')]) {
    for (const s of importsOf(read(f))) assert.ok(allowedSpecifier(s), `${rel(f)} imports ${s}`);
  }
});

test('browser code imports only relative files', () => {
  for (const f of srcFiles) {
    for (const s of importsOf(read(f))) assert.ok(s.startsWith('./') || s.startsWith('../'), `${rel(f)} imports ${s}`);
  }
});

// ---------- Rule 34: raw time reads only in server/clock.js ----------

const RAW_TIME = /\bDate\.now\s*\(|\bnew\s+Date\s*\(\s*\)/;

test('the raw-time scanner flags Date.now() and new Date() without arguments', () => {
  assert.match('const t = Date.now();', RAW_TIME);
  assert.match('const d = new Date();', RAW_TIME);
  assert.doesNotMatch('const d = new Date(ms);', RAW_TIME);
});

test('no server file except server/clock.js reads real time (Rule 34)', () => {
  assert.ok(serverFiles.length > 0);
  for (const f of serverFiles) {
    if (rel(f) === 'server/clock.js') continue;
    assert.doesNotMatch(read(f), RAW_TIME, rel(f));
  }
});

test('shared modules never read the clock (Module layout)', () => {
  for (const f of sharedFiles) assert.doesNotMatch(read(f), RAW_TIME, rel(f));
});

// ---------- change 2, Rule 107 / ADR-0010: one outbound HTTP module ----------

test('server/lookup/off-client.js is the only server file that calls fetch( (ADR-0010)', () => {
  const callers = serverFiles.filter((f) => /\bfetch\s*\(/.test(read(f))).map(rel);
  assert.deepEqual(callers, ['server/lookup/off-client.js']);
});

test('no server file other than off-client.js imports node:http request helpers, node:https, node:net or node:tls for outbound use', () => {
  for (const f of serverFiles) {
    if (rel(f) === 'server/lookup/off-client.js') continue;
    assert.doesNotMatch(read(f), /from 'node:(https|net|tls|dgram)'/, rel(f));
    assert.doesNotMatch(read(f), /\bhttp\.(request|get)\s*\(/, rel(f));
  }
});

// ---------- Rule 95: SQL only from constant strings ----------

const SQL_TEMPLATE = /\b(?:prepare|exec)\s*\(\s*`[^`]*\$\{/;
const SQL_CONCAT = /\b(?:prepare|exec)\s*\((?:[^()]|\([^()]*\))*\+/;

test('the SQL scanner flags template interpolation and concatenation', () => {
  assert.match('db.prepare(`SELECT * FROM t WHERE id = ${id}`)', SQL_TEMPLATE);
  assert.match("db.prepare('SELECT * FROM t WHERE id = ' + id)", SQL_CONCAT);
  assert.match('db.exec(sql + more)', SQL_CONCAT);
  assert.doesNotMatch("db.prepare('SELECT * FROM t WHERE id = ?')", SQL_CONCAT);
  assert.doesNotMatch('db.exec(m.sql)', SQL_TEMPLATE);
});

test('no prepare( or exec( call builds SQL from values (Rule 95)', () => {
  for (const f of [...serverFiles, ...walk(path.join(root, 'scripts'), '.js')]) {
    const code = read(f);
    assert.doesNotMatch(code, SQL_TEMPLATE, rel(f));
    assert.doesNotMatch(code, SQL_CONCAT, rel(f));
  }
});

// ---------- Base Rule 20 (extended by Rule 37): banned DOM and code-evaluation APIs ----------

const BANNED = [
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\s*\.\s*write(ln)?\b/],
  ['eval', /\beval\s*\(/],
  ['new Function', /\bnew\s+Function\b/],
  ['string setTimeout', /\bset(Timeout|Interval)\s*\(\s*['"`]/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['WebSocket', /\bWebSocket\b/],
  ['EventSource', /\bEventSource\b/],
  ['sendBeacon', /\bsendBeacon\b/],
];
/** Same-origin requests go through src/client/api.js only (Rule 22 changed, Module layout). */
const FETCH_ALLOWED = new Set(['src/client/api.js']);

for (const f of srcFiles) {
  test(`${rel(f)} uses no banned HTML or code-evaluation API (base Rule 20)`, () => {
    const code = read(f);
    for (const [label, re] of BANNED) assert.doesNotMatch(code, re, `${rel(f)} uses ${label}`);
    if (!FETCH_ALLOWED.has(rel(f))) assert.doesNotMatch(code, /\bfetch\s*\(/, `${rel(f)} calls fetch`);
  });
}

test('pure base and shared modules do not touch window, document or storage', () => {
  for (const f of [...Object.keys(BASE_SHA256).map((n) => path.join(root, 'src', n)), ...sharedFiles]) {
    // Identifiers outside string literals and line comments; copy text such as "Eat first window" is allowed.
    const code = read(f).replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\/\/.*$/gm, "''");
    assert.doesNotMatch(code, /\b(window|document|localStorage|sessionStorage|globalThis)\b/, rel(f));
  }
});

// ---------- Rule 93: HTML shells ----------

test('the page shells exist in public/ and the base index.html moved there (Module layout)', () => {
  const names = pageFiles.map((f) => path.basename(f, '.html'));
  for (const n of ['index', 'app', 'signin', 'terms', 'privacy', 'not-found', 'server-error']) assert.ok(names.includes(n), n);
  assert.equal(fs.existsSync(path.join(root, 'index.html')), false, 'root index.html moved to public/app.html');
  assert.equal(fs.existsSync(path.join(root, 'app.css')), false, 'root app.css replaced by public/app.css');
  assert.ok(fs.existsSync(path.join(root, 'public', 'app.css')));
});

for (const f of pageFiles) {
  const name = rel(f);
  test(`${name} follows the page skeleton (Rule 93, ux.md frame)`, () => {
    const html = read(f);
    assert.match(html, /^<!doctype html>\n<html lang="en">/);
    assert.match(html, /<meta charset="utf-8">/);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
    assert.match(html, /<title>[^<]+ · Pantry Timer<\/title>/);
    assert.match(html, /<link rel="icon" href="data:,">/);
    assert.match(html, /<link rel="stylesheet" href="\/app.css">/);
    assert.doesNotMatch(html, /http-equiv/i, 'CSP comes from the header');
    const body = /<body>\s*([\s\S]*)<\/body>/.exec(html)[1];
    assert.match(body, /^<a class="skip" href="#main">Skip to main content<\/a>/, 'skip link first');
    assert.match(body, /<main id="main"[^>]*>[\s\S]*<h1[^>]*>/, 'main with an h1');
    assert.match(body, /<div role="status"[^>]*><\/div>/, 'empty status region');
    assert.match(body, /<footer>[\s\S]*<a href="\/terms">Terms \(draft\)<\/a>[\s\S]*<a href="\/privacy">Privacy \(draft\)<\/a>[\s\S]*Pantry Timer, test build[\s\S]*TEST BUILD[\s\S]*<\/footer>/);
    assert.match(body, /<!--dev--><p class="devbar"><a href="\/dev\/outbox">Dev build: emails go to the Outbox<\/a><\/p><!--\/dev-->/);
  });

  test(`${name} has no inline script or style, no style= and no on* attributes (Rule 93)`, () => {
    const html = read(f);
    for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.match(attrs, /\btype="module" src="\/src\/[A-Za-z0-9_/-]+\.js"/, 'module script from /src');
      assert.equal(body.trim(), '', 'script body is empty');
    }
    assert.doesNotMatch(html, /<style\b/i);
    assert.doesNotMatch(html, /\sstyle\s*=/i);
    assert.doesNotMatch(html, /<[^>]*\son[a-z]+\s*=/i);
    assert.doesNotMatch(html, /\b(https?:)?\/\/[a-z0-9]/i, 'nothing from another host');
  });
}

test('the stylesheet uses the Look A tokens, light only, the focus ring and own-origin fonts (ADR 0001, 0002, 0003)', () => {
  const css = read(path.join(root, 'public', 'app.css'));
  const tokens = read(path.join(root, 'public', 'tokens.css'));
  for (const v of ['--color-surface', '--color-text', '--color-card', '--color-accent', '--color-text-muted']) assert.ok(tokens.includes(v), v);
  assert.doesNotMatch(css + tokens, /prefers-color-scheme\s*:\s*dark/, 'light only (ADR 0003)');
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*medium solid var\(--color-accent\)/);
  assert.doesNotMatch(css + tokens, /@import/);
  for (const [, u] of (css + tokens).matchAll(/url\(\s*['"]?([^'")]+)/g)) assert.match(u, /^\/fonts\/[A-Za-z0-9._-]+\.woff2$/, 'fonts only from the own origin');
});

// ---------- change 2: own origin only (design.md Rule 117, Rule 119, Conflict C4; ux.md J38) ----------

/** Every file under src/ and public/ (all types; vendor/ is outside this scan, Conflict C4). */
// public/fonts/LICENSE.txt is the font's licence text (it quotes the licence URL); it is documentation, never loaded by a page.
const ownFiles = [...walk(path.join(root, 'src'), ''), ...walk(path.join(root, 'public'), '')].filter((f) => !f.endsWith(path.join('fonts', 'LICENSE.txt')));
const OTHER_HOST = /jsdelivr|unpkg|https?:\/\//i;

test('the own-origin scanner flags CDN names and absolute http(s) URLs', () => {
  assert.match('import x from "https://cdn.example/x.js"', OTHER_HOST);
  assert.match('fastly.jsdelivr.net/npm/zxing-wasm', OTHER_HOST);
  assert.match('//unpkg.com/x', OTHER_HOST);
  assert.match('http://127.0.0.1:4000', OTHER_HOST);
  assert.doesNotMatch("'/vendor/zxing-wasm-3.1.8/zxing_reader.wasm'", OTHER_HOST);
});

test('no file under src/ or public/ names a CDN or an http:// or https:// URL', () => {
  assert.ok(ownFiles.length > 0);
  for (const f of ownFiles) assert.doesNotMatch(read(f), OTHER_HOST, rel(f));
});

test('detector.js points the wasm at the literal own-origin path (Rule 119)', () => {
  const code = read(path.join(root, 'src', 'client', 'scan', 'detector.js'));
  assert.ok(code.includes("'/vendor/zxing-wasm-3.1.8/zxing_reader.wasm'"));
  assert.ok(code.includes("'/vendor/barcode-detector-3.2.5/ponyfill.js'"));
});

test('vendor/ is outside src/, so the scans above never cover third-party code (Conflict C4)', () => {
  assert.equal(fs.existsSync(path.join(root, 'src', 'vendor')), false);
  assert.ok(fs.existsSync(path.join(root, 'vendor', 'barcode-detector-3.2.5', 'ponyfill.js')));
});

// ---------- change 2: no camera image leaves the page (spec "Only the barcode number leaves the phone"; ux.md J38) ----------

const scanFiles = [...walk(path.join(root, 'src', 'client', 'scan'), '.js'), path.join(root, 'src', 'client', 'pages', 'app-scan.js')];
const FRAME_OUT = [
  ['canvas toDataURL', /\btoDataURL\b/],
  ['canvas toBlob', /\btoBlob\b/],
  ['getImageData', /\bgetImageData\b/],
  ['FormData', /\bFormData\b/],
  ['Blob', /\bnew\s+Blob\b/],
  ['MediaRecorder', /\bMediaRecorder\b/],
  ['captureStream', /\bcaptureStream\b/],
  ['ImageCapture', /\bImageCapture\b/],
  ['localStorage', /\blocalStorage\b/],
  ['sessionStorage', /\bsessionStorage\b/],
  ['indexedDB', /\bindexedDB\b/],
];

test('the frame-export scanner flags canvas exports, uploads, recorders and storage', () => {
  for (const s of ['c.toDataURL()', 'c.toBlob(cb)', 'new FormData()', 'new Blob([x])', 'new MediaRecorder(s)', 'v.captureStream()', 'localStorage.x']) {
    assert.ok(FRAME_OUT.some(([, re]) => re.test(s)), s);
  }
  assert.ok(!FRAME_OUT.some(([, re]) => re.test("detector.detect(video)")));
});

test('scan page modules never export, upload, record or store a camera frame', () => {
  assert.ok(scanFiles.length >= 7, 'scan modules found');
  for (const f of scanFiles) {
    const code = read(f);
    for (const [label, re] of FRAME_OUT) assert.doesNotMatch(code, re, `${rel(f)} uses ${label}`);
  }
});

test('no page links the notices file (dark-run default, question 4: served, linked from no page)', () => {
  for (const f of [...pageFiles, ...srcFiles]) assert.doesNotMatch(read(f), /THIRD-PARTY-NOTICES/, rel(f));
});
