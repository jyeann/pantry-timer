// Local stand-in for Open Food Facts (design.md Testability "Fixture server", ADR-0013; ux.md "UI acceptance checks"
// Setup table). Human-owned (test package H0): read-only for builders (TASKS.md conventions).
//
// It answers GET /api/v2/product/<key>.json on http://127.0.0.1:<random port>, records every request it receives
// (any path, so a followed redirect or a wrong path shows up), and answers by key as the design.md table says.
// No test ever reaches the internet: the server under test is pointed here with startServer({ lookupBaseUrl })
// / PT_LOOKUP_BASE_URL under PT_ENV=test (design.md Rule 115).
//
// Check digits: every key in CODES is a valid GTIN (weights 3,1,3,... from the digit left of the check digit,
// check = (10 - sum mod 10) mod 10; design.md Rule 104). Verified by H0 with this one-liner, output "true" for
// every key (and false for 5449000000997 and 8000000000003, the two invalid codes of design.md Testability):
//   node -e 'const ok=d=>{const b=d.slice(0,-1).split("").reverse();let s=0;b.forEach((c,i)=>s+=(+c)*(i%2?1:3));
//            return (10-s%10)%10===+d.at(-1)};for(const c of process.argv.slice(1))console.log(c,ok(c))' <codes>
// The self-test tests/fixtures-selftest-off-fixture.test.js re-runs that check, so a typo here fails `npm test`.
import http from 'node:http';

/** Product path of the provider (design.md Rule 107). */
export const PRODUCT_PATH_RE = /^\/api\/v2\/product\/([^/]+)\.json$/;
/** The redirect target of 5000000000036; any hit on it is recorded (design.md Testability row 5000000000036). */
export const REDIRECT_TARGET_PATH = '/elsewhere';
/** Delay of the slow code, ms (design.md Testability "answers after 5,000 ms"; ux.md setup "answers after 5 s"). */
export const SLOW_MS = 5000;
/** Size of the oversize body (design.md Testability row 5000000000043 "body of 20,000 bytes"). */
export const OVERSIZE_BYTES = 20000;
/** Raw (uncleaned) name of 5000000000081 (design.md Testability row 5000000000081). U+0007 BEL, U+202E RLO. */
export const DIRTY_NAME = `  Mixed\u0007 ‮up\t\t name ${'x'.repeat(150)}`;

const JSON_TYPE = 'application/json; charset=utf-8';
const json = (status, value, extraHeaders = {}) => ({ status, headers: { 'Content-Type': JSON_TYPE, ...extraHeaders }, body: JSON.stringify(value) });
const product = (code, name) => json(200, { code, status: 1, product: { product_name: name } });

function oversizeBody() {
  const head = '{"code":"5000000000043","status":1,"product":{"product_name":"Oversize"},"pad":"';
  const tail = '"}';
  return head + 'x'.repeat(OVERSIZE_BYTES - head.length - tail.length) + tail;
}

/**
 * Behaviour per key. `outcome` is the expected result of the server's upstream client (design.md Rule 108 /
 * Testability "Expected outcome"); `ux` is the expected page state where ux.md names one.
 * An answer is {status, headers, body, delayMs?} or a function (ctx) -> answer, ctx = {baseUrl}.
 */
export const CODES = Object.freeze({
  // design.md Testability; ux.md setup "5449000000996 | 200, status 1, Coca-Cola Original | Found"
  '5449000000996': { outcome: 'found', name: 'Coca-Cola Original', ux: 'Found', answer: () => product('5449000000996', 'Coca-Cola Original') },
  // design.md Testability "96385074 | 200, Mints"; ux.md setup (EAN-8) Found
  '96385074': { outcome: 'found', name: 'Mints', ux: 'Found', answer: () => product('96385074', 'Mints') },
  // design.md Testability "0737628064502 | 200, Peanut noodles"; the OFF answer echoes 13 digits (spike.md A, UPC-A row)
  '0737628064502': { outcome: 'found', name: 'Peanut noodles', ux: 'Found', answer: () => product('0737628064502', 'Peanut noodles') },
  // design.md Testability "the 12-digit path 737628064502 answers 500 so a missing normalisation fails";
  // ux.md setup "fixture fails the check if asked for 737628064502"
  '737628064502': { outcome: 'failed', reason: 'status', ux: 'Lookup failed', answer: () => json(500, { status: 0, status_verbose: 'fixture: 12-digit key must be padded to 13 (design.md Rule 104 lookupKey)' }) },
  // design.md Testability "8000000000002 | 404 {"status":0} | unknown"; ux.md B1 (valid check digit, unlike 8000000000003)
  '8000000000002': { outcome: 'unknown', ux: 'Unknown', answer: () => json(404, { status: 0 }) },
  // design.md Testability "4000000000006 | 200, status 1, product_name: "" | unknown"
  '4000000000006': { outcome: 'unknown', ux: 'Unknown', answer: () => json(200, { code: '4000000000006', status: 1, product: { product_name: '' } }) },
  // design.md Testability "5000000000012 | 500 | failed (502)"
  '5000000000012': { outcome: 'failed', reason: 'status', ux: 'Lookup failed', answer: () => json(500, { status: 0 }) },
  // design.md Testability "5000000000029 | answers after 5,000 ms | failed (timeout, within about 3 s)"
  '5000000000029': { outcome: 'failed', reason: 'timeout', ux: 'Lookup failed', answer: () => ({ ...product('5000000000029', 'Slow product'), delayMs: SLOW_MS }) },
  // design.md Testability "5000000000036 | 302 Location: http://127.0.0.1:<fixture>/elsewhere | failed/redirect, target never hit"
  '5000000000036': { outcome: 'failed', reason: 'redirect', answer: ({ baseUrl }) => ({ status: 302, headers: { Location: `${baseUrl}${REDIRECT_TARGET_PATH}` }, body: '' }) },
  // design.md Testability "5000000000043 | 200 JSON body of 20,000 bytes | failed/size"
  '5000000000043': { outcome: 'failed', reason: 'size', answer: () => ({ status: 200, headers: { 'Content-Type': JSON_TYPE }, body: oversizeBody() }) },
  // design.md Testability "5000000000050 | 200 text/html | failed/type"
  '5000000000050': { outcome: 'failed', reason: 'type', answer: () => ({ status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: '<!doctype html><title>Not JSON</title>' }) },
  // design.md Testability "5000000000067 | 200 application/json body {"status": | failed/json"
  '5000000000067': { outcome: 'failed', reason: 'json', answer: () => ({ status: 200, headers: { 'Content-Type': 'application/json' }, body: '{"status":' }) },
  // design.md Testability "5000000000074 | 429 with Retry-After: 120 | failed, then 120 s cool-down"
  '5000000000074': { outcome: 'failed', reason: 'status', retryAfterSeconds: 120, answer: () => json(429, { status: 0 }, { 'Retry-After': '120' }) },
  // design.md Testability "5000000000081 | 200, name = "  Mixed\u0007 ‮up\t\t name " followed by 150 x | found, cleaned and 100 code points"
  '5000000000081': { outcome: 'found', answer: () => product('5000000000081', DIRTY_NAME) },
  // design.md Testability "5000000000098 | 200, status 1, product_name: "   " | unknown"
  '5000000000098': { outcome: 'unknown', answer: () => json(200, { code: '5000000000098', status: 1, product: { product_name: '   ' } }) },
  // design.md Testability "5000000000104 | 200, status 1, code: "4006381333931" | failed/mismatch"
  '5000000000104': { outcome: 'failed', reason: 'mismatch', answer: () => product('4006381333931', 'Another product') },
});

/** Answer for a key not in CODES (design.md Testability "any other | 404 {"status":0} | unknown"). */
const DEFAULT_ANSWER = () => json(404, { status: 0 });
/** Answer for a path that is not a product path. */
const NOT_A_PRODUCT_PATH = () => json(404, { status: 0, status_verbose: 'fixture: not a product path' });

/**
 * Create (not yet listening) fixture. start() listens on 127.0.0.1:0; stop()/close() stop it and cut pending answers.
 * @returns {{
 *   baseUrl: string|null, port: number|null, requests: Array<{method:string,path:string,search:string,key:string|null,headers:Record<string,string|string[]>}>,
 *   start(): Promise<object>, stop(): Promise<void>, close(): Promise<void>,
 *   hold(key:string): void, release(key:string): void,
 *   answer(key:string, spec: object|((ctx:{baseUrl:string}) => object)): void, reset(): void,
 *   requestsFor(key:string): object[], hits(path:string): object[]
 * }}
 */
export function createOffFixture() {
  const requests = [];
  const overrides = new Map();
  const holds = new Map(); // key -> { promise, resolve }
  const sockets = new Set();
  const timers = new Set();
  let server = null;

  const fixture = {
    baseUrl: null,
    port: null,
    /** Every request received, in order: {method, path, search, key, headers} (design.md Testability "records {path, search, headers}"). */
    requests,
    async start() {
      if (server) return fixture;
      server = http.createServer((req, res) => { handle(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); }); });
      server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
      });
      fixture.port = server.address().port;
      // design.md Rule 115: the seam accepts only ^http://127\.0\.0\.1:[0-9]{1,5}$ (no trailing slash).
      fixture.baseUrl = `http://127.0.0.1:${fixture.port}`;
      return fixture;
    },
    async stop() {
      for (const t of timers) clearTimeout(t);
      timers.clear();
      for (const h of holds.values()) h.resolve();
      holds.clear();
      if (!server) return;
      const s = server;
      server = null;
      for (const sock of sockets) sock.destroy();
      await new Promise((resolve) => s.close(() => resolve()));
    },
    close() { return fixture.stop(); },
    /** Hold answers for `key` until release(key) (design.md Testability hold/release; used for de-duplication tests). */
    hold(key) {
      if (holds.has(key)) return;
      let resolve;
      const promise = new Promise((r) => { resolve = r; });
      holds.set(key, { promise, resolve });
    },
    release(key) {
      const h = holds.get(key);
      holds.delete(key);
      if (h) h.resolve();
    },
    /** Override the answer for one key: {status, headers, body, delayMs} or a function (ctx) -> that. */
    answer(key, spec) { overrides.set(key, spec); },
    /** Forget overrides and recorded requests (holds are released). */
    reset() {
      overrides.clear();
      requests.length = 0;
      for (const k of [...holds.keys()]) fixture.release(k);
    },
    /** Recorded product requests for one key (the path's key exactly, e.g. '0737628064502'). */
    requestsFor(key) { return requests.filter((r) => r.key === key); },
    /** Recorded requests for one path (e.g. REDIRECT_TARGET_PATH). */
    hits(path) { return requests.filter((r) => r.path === path); },
  };

  function delay(ms) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { timers.delete(t); resolve(); }, ms);
      timers.add(t);
    });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const m = PRODUCT_PATH_RE.exec(url.pathname);
    const key = m ? decodeURIComponent(m[1]) : null;
    requests.push({ method: req.method, path: url.pathname, search: url.search, key, headers: { ...req.headers } });
    req.resume(); // drain any body

    let spec;
    if (url.pathname === REDIRECT_TARGET_PATH) spec = json(200, { status: 0, status_verbose: 'fixture: redirect target (must never be hit)' });
    else if (!m || req.method !== 'GET') spec = NOT_A_PRODUCT_PATH;
    else if (overrides.has(key)) spec = overrides.get(key);
    else if (Object.hasOwn(CODES, key)) spec = CODES[key].answer;
    else spec = DEFAULT_ANSWER;
    const a = typeof spec === 'function' ? spec({ baseUrl: fixture.baseUrl }) : spec;

    const h = key !== null ? holds.get(key) : undefined;
    if (h) await h.promise;
    if (a.delayMs) await delay(a.delayMs);
    if (res.destroyed || !server) return;
    const body = a.body ?? '';
    res.writeHead(a.status, { 'Content-Length': Buffer.byteLength(body), ...(a.headers ?? {}) });
    res.end(body);
  }

  return fixture;
}

/** Create and start a fixture (design.md Testability `startOffFixture() -> { baseUrl, requests, hold, release, close }`). */
export async function startOffFixture() {
  return createOffFixture().start();
}
