# Pantry Timer change 2: system design (barcode scanner)

Adds the page `/app/scan`: a typed barcode number (first) or a camera scan (second) fills the item name from Open Food Facts, looked up by our server; the person types the expiry date and adds the item through the change 1 add path. Everything still runs on 127.0.0.1. The server gains its first outbound host; the browser still talks only to its own origin.

Status: draft for the `spec-approved` step. The `design-approved` label was added to issue #2 by the owner (jyeann) on 2026-12-01 15:29 UTC (verified by LEAD from the issue events). AMEND by LEAD: this line only; the architect wrote it before the label was added.

Sources, in order of authority: `changes/2/decisions.md` (owner answers, binding), `spike.md`, `adr/0008-*.md`, `brief.md` (M1 to M7), `ux.md` (layout B amendment; binding for screen, states, strings, journeys J24 to J38 and checks AC-J24 to AC-J38). Base system: `changes/1/design.md` (Rules 31 to 103a) and ADR-0003 to ADR-0007, checked against the code at f176b26 (files read: `server/http/*`, `server/main.js`, `server/config.js`, `server/clock.js`, `server/db.js`, `server/migrations.js`, `server/log.js`, `server/jobs/scheduler.js`, `server/auth/rate-limit.js`, `server/services/items.js`, `server/repos/items.js`, `src/items.js`, `src/shared/{copy,plans,validate}.js`, `src/client/{api,announcer,undo,poll,forms,frame}.js`, `src/client/pages/app.js`, `public/app.html`, `public/app.css`, `scripts/serve.js`, `tests/safety.test.js`, `tests/http-units.test.js`, `tests/server.test.js`, `package.json`, `.gitignore`, `README.md`) and against the spike's copy of the vendored files. Where this document and ux.md disagree, ux.md wins and this document has a bug; contradictions found between ux.md and the code are listed in "Conflicts found" with a resolution, and ux.md is not changed.

## Stack

No new stack. Node 22.23, `node:http`, `node:sqlite`, `node:test`, Playwright 1.63.0 with axe, as ADR-0003.

- **Outbound HTTP:** Node's built-in global `fetch` (undici, bundled with Node 22). No import, so the Rule 33 import scan is unaffected. Chosen over `node:https` because one code path serves `https://world.openfoodfacts.org` in production and the `http://127.0.0.1:<port>` fixture in tests (ADR-0010).
- **Browser decoder:** native `BarcodeDetector` when it supports `ean_13`; otherwise the vendored `barcode-detector` 3.2.5 IIFE ponyfill with `zxing-wasm` 3.1.8's `zxing_reader.wasm`, both committed under `vendor/` and served from our origin (ADR-0008, ADR-0014, ADR-0015). Not an npm dependency: `package.json` keeps no `dependencies` key.
- **Test tools:** the existing Playwright Chromium; `ffmpeg` (present at `/usr/bin/ffmpeg`) for the fake camera file. No new devDependency.

| Check | Runs here? | Change |
|---|---|---|
| Unit and integration (`npm test`) | yes | new test files only; glob unchanged |
| Coverage | approximate | unchanged command; new client logic lives outside `src/client/pages/**` so it is covered |
| Acceptance | yes | `test:acceptance` glob becomes `"acceptance/change-*/*.test.js"` (scripts only, no dependency) so `acceptance/change-2/` runs with change 1 |
| Holdout | by hand | unchanged |
| Fake-device camera check | yes where ffmpeg exists | skipped with a printed reason when `ffmpeg` is missing (Testability) |

## Architecture

```
 Browser, page /app/scan (Permissions-Policy camera=(self); CSP adds 'wasm-unsafe-eval'; only this page)
 +----------------------------------------------------------------------------------------------+
 | public/app-scan.html -> src/client/pages/app-scan.js                                          |
 |   src/client/scan/{camera,detector,scan-loop,scan-view,lookup-client}.js                      |
 |   src/client/add-item.js (shared with /app)   src/client/undo.js, poll.js, forms.js, frame.js  |
 |   src/shared/barcode.js (pure; also used by the server)   base src/items.js normaliseName      |
 |   getUserMedia -> <video> -> native BarcodeDetector | vendored ponyfill + wasm (from our origin)|
 |   frames stay in the page; only the validated digits leave it                                 |
 +-------------------------------+--------------------------------------------------------------+
     same origin only:            | POST /api/lookup {"barcode":"5449000000996"}  (S+C, W)
     GET /vendor/... (lazy)       | GET /api/items (poll, ETag)  POST /api/items  DELETE /api/items/:id
 +-------------------------------v--------------------------------------------------------------+
 | server/main.js pipeline (unchanged order) -> lookup route -> services/lookup.js               |
 |   items.writerOf(userId)  (membership 403, read_only 403)                                     |
 |   shared/barcode.js validation (400) -> per-user + per-household limiters (429)               |
 |   PT_LOOKUP=off? -> 503   cache product_names (SQLite) hit? -> 200                            |
 |   in-flight map (one upstream call per code) -> upstream budget (token bucket, monotonic)     |
 |   lookup/off-client.js: GET https://world.openfoodfacts.org/api/v2/product/<code>.json        |
 |        ?fields=code,product_name   UA "PantryTimer/0.3 (local prototype)", 3 s, 16 KiB,        |
 |        no redirects, no cookies     (test only: PT_LOOKUP_BASE_URL=http://127.0.0.1:<port>)    |
 |   lookup/name.js clean -> cache write -> 200 found | unknown, or 502/503 lookup_failed        |
 | scheduler tick: + product_names purge (expired rows, then cap 10,000) + lookup limiter purge  |
 +----------------------------------------------------------------------------------------------+
```

## Module layout

New and changed files only. Everything else from change 1 is unchanged.

```
vendor/                                   NEW. Third-party browser files, byte-for-byte from npm. Not under src/
  barcode-detector-3.2.5/ponyfill.js      (dist/iife/ponyfill.js, 44,635 bytes, sha256 0df035ef...aeaa6c)
  barcode-detector-3.2.5/LICENSE          (MIT, from the package)
  zxing-wasm-3.1.8/zxing_reader.wasm      (dist/reader/zxing_reader.wasm, 946,307 bytes, sha256 8451d7fe...188f3d)
  zxing-wasm-3.1.8/LICENSE                (MIT, from the package)
  zxing-wasm-3.1.8/LICENSE.zxing-cpp      (Apache-2.0 text; zxing-cpp commit f66b8ab4909e2ce33a1dc68add372e8d2ef99007,
                                           the ZXING_CPP_COMMIT the ponyfill exports; plus its NOTICE if that commit has one)
  THIRD-PARTY-NOTICES.txt                 names, versions, npm integrity, sha256, source paths, the three licence texts
public/app-scan.html                      NEW page shell for /app/scan (DOM order of ux.md layout B)
public/app.html                           CHANGED: link "Scan a barcode" inside #add-form after .row
public/app.css                            CHANGED: .btn-outline, .full, scan preview and aiming frame, reduced-motion rule
src/shared/barcode.js                     NEW pure: stripBarcode, barcodeProblem, checkDigitOk, lookupKey, BARCODE_FORMATS
src/shared/copy.js                        CHANGED: SCAN strings (ux.md rows 1 to 30), FIELD_MESSAGES.barcode,
                                           ERROR_MESSAGES.lookup_failed, CONTEXT_MESSAGES.lookup.rate_limited
src/shared/paths.js                       CHANGED: safeNextPath accepts /app/scan (Conflict C9)
src/client/add-item.js                    NEW: submitItem({api, raw}) -> AddOutcome; the one client add path (ADR-0016)
src/client/pages/app.js                   CHANGED: onAdd calls submitItem; behaviour identical
src/client/pages/app-scan.js              NEW page entry; createPage({doc, api, navigate, timers, now, win, nav})
src/client/scan/barcode-field.js          NEW: typed-number checks and field errors
src/client/scan/camera.js                 NEW: getUserMedia, error mapping, stopAll
src/client/scan/detector.js               NEW: pickDetector, loadVendored, VENDOR constants
src/client/scan/scan-loop.js              NEW: detect timer, check digit filter, 30 s hint
src/client/scan/scan-view.js              NEW pure: state -> texts, announcement, focus target, button roles, section visibility
src/client/scan/lookup-client.js          NEW: POST /api/lookup -> LookupOutcome
server/lookup/name.js                     NEW pure: cleanProductName
server/lookup/off-client.js               NEW: the only outbound HTTP code in the repository
server/lookup/budget.js                   NEW: upstream token bucket, in-flight cap, cool-down (monotonic time)
server/repos/product-names.js             NEW: cache table access (constant SQL)
server/services/lookup.js                 NEW: route logic; exports LOOKUP constants
server/services/items.js                  CHANGED: exports writerOf(userId) (the existing private writer())
server/http/lookup-routes.js              NEW: POST /api/lookup
server/http/static.js                     CHANGED: TYPES.wasm, TYPES.txt; VENDOR_FILES table
server/http/security.js                   CHANGED: SCAN_CSP, SCAN_PERMISSIONS_POLICY, pageHeaders(page)
server/http/pages.js                      CHANGED: { pattern: '/app/scan', page: 'app-scan', access: 'session', member: true }
server/http/body.js                       CHANGED: BODY_LIMITS.lookup = 1024
server/main.js                            CHANGED: wiring, vendor serving, scan page headers, scheduler tasks, limiters
server/config.js                          CHANGED: PT_LOOKUP, PT_LOOKUP_BASE_URL (Rule 115)
server/clock.js                           CHANGED: monotonicMs() (real elapsed time, ignores PT_NOW and offsets)
server/log.js                             CHANGED: lookup(fields) with a fixed field whitelist (Rule 116)
server/migrations.js                      CHANGED: migration 3 (product_names)
tests/fixtures/off-fixture.js             NEW: local stand-in for Open Food Facts (Testability)
tests/*.test.js                           NEW files listed in Testability
acceptance/change-2/                      NEW, human-owned: AC-J24..AC-J38, helpers.js, ean-draw.js
README.md, CHANGELOG.md                   CHANGED lines (Rule 128)
package.json                              CHANGED: test:acceptance glob and version (0.1.0 -> 0.3.0, Open question 3; package-lock.json follows). No "dependencies"
```

`src/dates.js`, `src/status.js`, `src/items.js`, `src/storage.js` are not touched (Rule 101, check in "Base rules changed").

## Interfaces (JSDoc in code, TypeScript notation here)

```ts
// src/shared/barcode.js  (pure; browser and server)
const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a'];
stripBarcode(raw: unknown): string            // non-string -> ''; removes every match of /[\s-]/g
barcodeProblem(digits: string): null
  | { code: 'required' } | { code: 'digits' } | { code: 'length'; length: number } | { code: 'check_digit' }
                                               // order: '' -> required; /[^0-9]/ -> digits; length not 8|12|13 -> length;
                                               // checkDigitOk false -> check_digit
checkDigitOk(digits: string): boolean          // weights 3,1,3,... from the digit left of the check digit;
                                               // check = (10 - sum mod 10) mod 10
lookupKey(digits: string): string              // precondition barcodeProblem(digits) === null; 12 -> '0' + digits; 8 and 13 unchanged

// server/lookup/name.js
cleanProductName(raw: unknown): string         // Rule 109; '' means unknown

// server/lookup/off-client.js
type Upstream =
  | { outcome: 'found'; name: string }
  | { outcome: 'unknown' }
  | { outcome: 'failed'; reason: 'timeout'|'network'|'status'|'redirect'|'type'|'size'|'json'|'mismatch';
      status?: number; retryAfterSeconds?: number };
createOffClient(o: { baseUrl: string; userAgent: string; timeoutMs?: number /*3000*/; maxBytes?: number /*16384*/;
                     fetchImpl?: typeof fetch }): { get(key: string): Promise<Upstream> }   // never throws

// server/lookup/budget.js  (all times from monotonicMs, never the injected server clock)
createUpstreamBudget(o: { monotonicMs: () => number; perSecond?: number /*1*/; burst?: number /*5*/;
                          maxInFlight?: number /*4*/ }):
  { take(): 'ok' | 'budget' | 'inflight' | 'cooldown'; done(): void; coolDown(seconds: number): void; coolingFor(): number }
                                               // the non-'ok' values are the Rule 116 refusal reasons

// server/repos/product-names.js
createProductNameRepo(db): {
  get(code: string, nowIso: string): { name: string | null } | null;  // live rows only; name null = cached unknown
  put(r: { code: string; name: string | null; fetchedIso: string; expiresIso: string }): void;  // upsert
  purge(nowIso: string): number;               // Rule 110
  size(): number;
}

// server/services/lookup.js
const LOOKUP = { USER_AGENT: 'PantryTimer/0.3 (local prototype)', HOST: 'world.openfoodfacts.org',
  TIMEOUT_MS: 3000, MAX_BYTES: 16384, FOUND_TTL_DAYS: 30, UNKNOWN_TTL_DAYS: 1, CACHE_MAX_ROWS: 10000,
  PER_USER: { limit: 20, windowMs: 60000 }, PER_HOUSEHOLD: { limit: 40, windowMs: 60000 },
  UPSTREAM: { perSecond: 1, burst: 5, maxInFlight: 4, coolDownSeconds: 60, failureCoolDownSeconds: 30,
              maxRetryAfterSeconds: 300 } };
createLookupService(d: { db; clock; log; items: { writerOf(userId: number): Viewer };
  upstream: { get(key: string): Promise<Upstream> } | null;   // null: no upstream (test mode without a fixture)
  enabled: boolean;                                            // PT_LOOKUP
  budget?: ReturnType<typeof createUpstreamBudget>; monotonicMs?: () => number }):
  { lookup(userId: number, body: Record<string, unknown>): Promise<LookupBody>;  // throws HttpError
    purge(): void; limiters: Limiter[]; inFlightCount(): number };
type LookupBody = { result: 'found'; barcode: string; name: string } | { result: 'unknown'; barcode: string };

// server/services/items.js (added export of the existing private function)
writerOf(userId: number): Viewer               // 403 no_household / 403 read_only exactly as POST /api/items

// server/clock.js (added)
monotonicMs(): number                          // performance.now(); not pinned by PT_NOW, not moved by offsets

// src/client/add-item.js
type AddOutcome =
  | { kind: 'invalid'; errors: { name?: string; date?: string } }       // local validateInput failed; nothing sent
  | { kind: 'added'; item: ServerItem; itemCount: number; version: number; sent: { name: string; expiry: string } }
  | { kind: 'fields'; fields: Record<string, { code: string; message: string }> }
  | { kind: 'refused'; code: 'limit_items' | 'limit_fair_use' | 'read_only' }
  | { kind: 'no_household' } | { kind: 'session' } | { kind: 'failed'; name: string } | { kind: 'offline' };
submitItem(o: { api: Api; raw: { name: string; date: string } }): Promise<AddOutcome>

// src/client/scan/*
type LookupOutcome =
  | { kind: 'found'; name: string } | { kind: 'unknown' } | { kind: 'failed' } | { kind: 'rate_limited' }
  | { kind: 'read_only' } | { kind: 'no_household' } | { kind: 'session' } | { kind: 'offline' }
  | { kind: 'invalid'; problem: NonNullable<ReturnType<typeof barcodeProblem>> };
lookupBarcode(o: { api: Api; digits: string }): Promise<LookupOutcome>
pickDetector(o: { win: Window; loadVendored: () => Promise<BarcodeDetectorLike> }):
  Promise<{ kind: 'native' | 'vendored'; detector: BarcodeDetectorLike }>
loadVendored(o: { doc: Document; win: Window; timers; timeoutMs?: number /*20000*/ }): Promise<BarcodeDetectorLike>
createCamera(o: { nav: Navigator; video: HTMLVideoElement }):
  { supported: boolean; start(): Promise<{ ok: true } | { ok: false; state: 'denied' | 'no_camera' | 'busy' }>;
    stopAll(): void; readonly on: boolean }
createScanLoop(o: { detector; video; timers; intervalMs?: number /*200*/; hintMs?: number /*30000*/;
                    onCode(digits: string): void; onHint(): void }): { start(): void; stop(): void }
scanView(s: ScanState): { cameraMsg: string; result: string; announce: string | null; alert: string | null;
  focus: string | null /* element id */; lookUpFilled: boolean; checkOpen: boolean;
  typedHidden: boolean; cameraHidden: boolean; startHidden: boolean; buttonText: 'Start camera' | 'Stop camera' }
findDuplicate(items: ServerItem[], name: string): ServerItem | null    // normaliseName(x).toLowerCase() equality
```

## Data model

Migration 3 (`server/migrations.js`, appended to `MIGRATIONS`, run in the same single transaction as the others):

```sql
CREATE TABLE product_names (
  code TEXT PRIMARY KEY CHECK (length(code) IN (8, 13) AND code NOT GLOB '*[^0-9]*'),
  name TEXT CHECK (name IS NULL OR length(name) BETWEEN 1 AND 100),
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
) STRICT;
CREATE INDEX product_names_expires ON product_names (expires_at);
CREATE INDEX product_names_fetched ON product_names (fetched_at);
```

- `code`: the lookup key (`lookupKey`: EAN-13, UPC-A padded to 13, or EAN-8). `name`: the cleaned name (Rule 109), or NULL for "unknown". Timestamps from the injected clock.
- Stored: nothing else. No household, user, request time per user, brand, quantity, image, raw JSON or upstream status. It is shared by all households on the server (ADR-0011).
- Not stored: failures of any kind (no row), and the barcode on items (owner decision; `items` is unchanged).
- Not part of exports or account deletion (it holds no user data). Purged by the scheduler (Rule 110).

## API

One new route. Error bodies keep the change 1 shape; messages come from `src/shared/copy.js` (Rule 38).

| Method, path | Auth | Request | Success | Errors (code, HTTP: text) |
|---|---|---|---|---|
| POST /api/lookup | S+C, M, W | `{"barcode": string}`; body at most 1,024 bytes; other keys ignored | 200 `{"result":"found","barcode":"5449000000996","name":"Coca-Cola Original"}` · 200 `{"result":"unknown","barcode":"8000000000002"}` | 400 field `barcode`: `required` "Enter the barcode number." / `digits` "Use digits 0 to 9 only." / `length` "A barcode number has 8, 12 or 13 digits. Yours has N." (`params.length`) / `check_digit` "The last digit does not match the others. Check each digit and try again." · `rate_limited` 429 "Too many lookups in a short time. Type the name, or try the lookup again in 1 minute." with `params.retryAfterSeconds` and `Retry-After` · `lookup_failed` 502 (upstream timeout, network error, unexpected answer) or 503 (budget, cool-down, `PT_LOOKUP=off`, no upstream in test) "Could not look up <digits> just now. Type the name, then enter the expiry date." (`params.barcode`) · `read_only` 403 · `no_household` 403 · `session_ended` 401 · `csrf_failed` 403 · 413 / 415 / 400 `bad_json` as change 1 |

- `barcode` in the success body is the lookup key (12 digits come back as 13). The page shows the digits it sent, not this value (ux.md J25.4).
- No response says whether the cache answered (no field, no header).
- Order, all inside the existing pipeline: Origin (403), body limit and JSON (413/415/400), session (401), CSRF token (403), then the handler: membership (403 `no_household`), write permission (403 `read_only`), validation (400), per-user limiter (429), per-household limiter (429), `PT_LOOKUP` (503), cache, in-flight join, budget (503), upstream (502 or 200).
- **Why POST with CSRF** (ADR-0009): the call spends a shared upstream budget and per-user quota, so it is treated like a write: Origin check, CSRF token, small body cap. The digits travel in the body, so the logged route pattern `/api/lookup` never contains them.

`GET /vendor/barcode-detector-3.2.5/ponyfill.js`, `GET /vendor/zxing-wasm-3.1.8/zxing_reader.wasm`, `GET /vendor/THIRD-PARTY-NOTICES.txt`: static, no session needed (like `/src/**`), Rule 117. `GET /app/scan`: page, session and membership (Rule 62 table), Rule 118 headers.

## Security notes

Change 1 notes stand, except the SSRF line ("the server makes no outbound network requests"), which is replaced by the first item below.

- **SSRF.** One outbound destination, `https://world.openfoodfacts.org`, a constant in `server/services/lookup.js`. The only variable part of the URL is `lookupKey(digits)`, which is 8 or 13 ASCII digits by construction (Rule 104) and is checked again with `/^\d{8}(\d{5})?$/` immediately before the URL is built. The URL is built with `new URL('/api/v2/product/' + key + '.json?fields=code,product_name', base)` and the result's `protocol` and `host` are compared with the base before sending. No request field names a host, path or query. Redirects are not followed (`redirect: 'manual'`; any 3xx is `failed/redirect`). The test override (Rule 115) accepts only `http://127.0.0.1:<port>` and only with `PT_ENV=test`.
- **What leaves the server.** Method GET, the path above, and the headers `User-Agent: PantryTimer/0.3 (local prototype)` and `Accept: application/json`. No cookies (`credentials: 'omit'`; undici keeps no cookie jar), no `Referer`, no user id, household, IP or session data, no personal contact (owner decision). Requests are triggered by people but de-duplicated and cached, so upstream sees fewer requests than people make.
- **Response limits.** 3,000 ms total (connect, headers and body) through `AbortSignal.timeout`; body read as a stream and cancelled at 16,384 bytes (`failed/size`); `Content-Type` must start with `application/json` for a 200 (`failed/type`); `JSON.parse` only on a body under the cap, so nesting depth and size are bounded (JSON has no entity expansion). Only `status`, `code` and `product.product_name` are read, each with `typeof` checks and `Object.hasOwn`; the parsed object is never spread or merged into another object (no prototype pollution path).
- **Cache poisoning by community data.** Names are untrusted text. Cleaned by Rule 109 (controls and bidirectional overrides removed, whitespace collapsed, 100 code points), cached as plain text, sent as JSON, and rendered only with `textContent` and `value` (base Rule 20, unchanged scan in `tests/safety.test.js`). The person always sees and can edit the name before saving; the server validates it again on POST `/api/items` with the frozen `validateInput`. A wrong name in the cache lives at most 30 days; `DELETE FROM product_names WHERE code = ?` (or deleting all rows) is the operator's remedy, documented in README.
- **Cross-household inference.** The cache is shared. A member of household A could time a lookup and infer that some account on this server looked up the same code within 30 days. Accepted: the data is public product data and the inference names no household (ADR-0011). Corrected in review round 1 (D1): the response body and headers carry no cache field, but a cache hit is observably faster than a miss, and during an upstream cool-down or with the upstream budget empty a hit answers 200 where a miss answers 503. Accepted risk; owner re-confirmation requested.
- **Rate-limit evasion.** Limits key on user id and household id (never IP, never `X-Forwarded-For`, Rule 57). New accounts are limited by the sign-up limit (50 per IP per hour) and every account is under the global upstream budget, which is the real protection for the provider: at most 1 request per second sustained, 5 in a burst, 4 in flight, whatever the number of accounts. Cache hits count against the person's limit too, so repeated scans cannot be used to probe the cache cheaply.
- **Privacy.** The camera picture never leaves the page: frames go from the `<video>` element to the detector in the same page; no canvas export, blob, upload or analytics. The only scan data sent is the digits in `{"barcode": ...}`. The page script has no `fetch` of its own (it uses `src/client/api.js`, which is same-origin only and JSON only). AC-J38 checks body sizes and content types.
- **Supply chain of the vendored files.** Exact versions; files copied byte-for-byte from the npm tarballs whose integrity strings are in spike.md; sha256 pinned in a test (Rule 117); `vendor/` is outside `src/` so no build or bundler touches it; the files are read once at start and served from memory. The ponyfill's default wasm location is `https://fastly.jsdelivr.net/npm/zxing-wasm@3.1.8/...`; our page overrides it to our own path (Rule 119), and the scan page's `connect-src 'self'` would block the CDN even if the override were missed, which turns that bug into the visible "The scanner could not load." state instead of a silent third-party request. The ponyfill contains `fetch(` and `XMLHttpRequest` (inside the Emscripten loader; checked in the spike copy), which is why it cannot live under `src/` (Conflict C4). The script element also carries `integrity="sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw="` so a changed file on disk fails in the browser too.
- **CSP.** Unchanged on every response except the `/app/scan` page (Rule 118), which adds `'wasm-unsafe-eval'` to `script-src` and nothing else. `'wasm-unsafe-eval'` allows WebAssembly compilation only; it does not allow `eval` or `new Function` for JavaScript. No `media-src` is added: the preview uses `video.srcObject = stream`, which is not a URL fetch (assumption R2, proven by AC-J26/J27 and the fake-device check).
- **Camera permission and clickjacking.** `Permissions-Policy: camera=(self)` only on the `/app/scan` document; every other document keeps `camera=()`, so no other page of ours can open the camera. `X-Frame-Options: DENY` and `frame-ancestors 'none'` stay, so no other site can frame the scan page to trick a click on "Start camera". The camera starts only on a click of "Start camera", never on load (J24.3), and asks for video only (`audio: false`).
- **Error leakage.** Upstream status, body and error text never reach the client: the client gets `lookup_failed` and a copy.js message. Logs carry reason codes only (Rule 116). The vendored loader writes its own `console.error` lines in the browser on wasm failure; they contain only our own URL.
- **Abuse of the outbound host for amplification.** A single request makes at most one upstream request; joining an in-flight request and the cache make it fewer. The budget bounds the total.

## Conflicts found (ux.md or the brief against the real code), with resolutions

| # | Conflict | Resolution |
|---|---|---|
| C1 | Every response carries `Permissions-Policy: camera=(), ...` (`server/http/security.js`, Rule 93, asserted in `tests/http-units.test.js` and `tests/server.test.js`). With it, `getUserMedia` on `/app/scan` always fails with `NotAllowedError`, so ux.md J26/J27 cannot happen. The ux helpers replace `getUserMedia` in an init script, so AC-J26..J28 would pass anyway and hide the bug. | The `/app/scan` page response alone gets `camera=(self), microphone=(), geolocation=(), payment=()` (Rule 118). The global set and its tests stay unchanged. A fake-device acceptance check uses the real `getUserMedia` so the policy is exercised (Testability). |
| C2 | The CSP has `script-src 'self'` only. Chromium refuses to compile WebAssembly without `'wasm-unsafe-eval'`, so the vendored path (J27) cannot work. The spike ran with no CSP at all, so it did not show this. | `/app/scan` page response only: `script-src 'self' 'wasm-unsafe-eval'` (Rule 118). |
| C3 | The static allowlist (`server/http/static.js`) serves only `public/*.html`, `/app.css` and `/src/**/*.js`, with three MIME types; no `.wasm` and no `application/wasm` (needed by `WebAssembly.instantiateStreaming`). | A fixed `VENDOR_FILES` table of three entries and two new types (Rule 117). Nothing else under `vendor/` is served. |
| C4 | `tests/safety.test.js` bans `fetch(` (outside `src/client/api.js`) and `XMLHttpRequest` in every `src/**/*.js`, and the static table serves every `src/**/*.js`. The vendored ponyfill contains both strings. | Vendored files live in top-level `vendor/`, not `src/`; served only through `VENDOR_FILES`; pinned by hash instead of scanned (Rule 117). Our own scan modules under `src/client/scan/` stay inside the scan and use `api.js`. |
| C5 | ux.md's helper `fakeCamera(page, png)` needs barcode images, but `.gitignore` has `*.png` (decisions.md already hit this for screenshots). | No committed images. `acceptance/change-2/ean-draw.js` draws EAN-13/EAN-8/UPC-A bars from digits onto a canvas in the init script (standard L/G/R encoding tables, about 60 lines). The fake-device check renders that canvas to a temporary PNG with `page.screenshot` and converts it with ffmpeg into the test's temp directory. |
| C6 | ux.md J36 "reuses change 1 Rule 73" Undo, but `createUndo` (Rule 73, 103) commits a deferred DELETE on timeout and on `pagehide` flush. For an add, the item is already saved and Undo must send the DELETE; timeout and `pagehide` must send nothing (J36.4). | Reuse `createUndo` for timing, pauses and replacement with `onCommit` set to "hide the toast, send nothing"; the DELETE is sent by the Undo action itself (Rule 125, ADR-0016). |
| C7 | AC-J32 says "limit read from server config"; no such config exists. | The numbers are exported constants `LOOKUP.PER_USER` etc. in `server/services/lookup.js`, which acceptance helpers may import (they already import `server/main.js`). |
| C8 | Owner: User-Agent `PantryTimer/0.3 (local prototype)`; brief: `PantryTimer/<version>`; `package.json` says `"version": "0.1.0"`. | The User-Agent is the owner's literal string, a constant, not derived from `package.json`. Whether to bump `package.json` is Open question 3. |
| C9 | ux.md J24 and the page table make `/app/scan` session-only, so a signed-out visit goes to `/signin?next=%2Fapp%2Fscan`; but `safeNextPath` (Rule 61, `src/shared/paths.js`) does not accept `/app/scan` and would send the person to `/app` after sign-in. Same for Rule 78's session-ended path. | Rule 61's pattern gains `app/scan`: `^/(app(/scan)?|settings/...` (Rule 127). |
| C10 | ux.md state table: "Unknown: 404, or name empty". Our API cannot use 404 for "no such product" without colliding with "no such route", which the client would then show as Unknown. | Upstream 404 (and upstream status 0) map to our 200 `{"result":"unknown"}`. The client never reads an HTTP 404 from `/api/lookup` as Unknown; it shows Lookup failed (Rule 106). |
| C11 | Rule 31 pattern: `PT_NOW` outside test makes the server exit 1. The owner's binding decision for the lookup base URL is "ignored" outside test, not "refused". | Followed the owner: `PT_LOOKUP_BASE_URL` is ignored in development and production, with one fixed warning line at start. A malformed value in test mode is a ConfigError (exit 1) because a test that silently used the real host would break "tests never touch the internet" (Rule 115). |
| C12 | All server time comes from the injected clock (Rule 34), which `PT_NOW` pins in tests. A token bucket on the pinned clock never refills, so the 6th distinct lookup in any acceptance file would fail. | The upstream budget and cool-down use `clock.monotonicMs()` (real elapsed time, read only in `server/clock.js`, so the Rule 34 scan still holds). Per-user and per-household limits and cache expiry stay on the injected clock, so tests move them with `/__test/clock` (Rule 112). |
| C13 | ux.md "Undo failed" moves focus to "Back to the list", and "Read-only on add" moves focus to the h1 while hiding the scan sections. No conflict with code, but both differ from `/app`'s Rule 77 behaviour. | Followed ux.md; the shared `submitItem` returns outcomes and each page decides focus (ADR-0016). |

## Base rules changed or retired

**Base Rules 1 to 30: none changed.** The four frozen modules are imported, not edited: the scan page uses `normaliseName` and `validateInput` from `src/items.js` and `todayIso` from `src/dates.js`; the server uses `validateInput` through the unchanged `POST /api/items`.

Exact check, run in CI and by the reviewer:
1. `tests/safety.test.js` Rule 101 hashes (unchanged test, must stay green).
2. `git diff --exit-code f176b26 -- src/dates.js src/status.js src/items.js src/storage.js` prints nothing and exits 0.
3. `git diff --exit-code base-0.1.0 -- src/dates.js src/status.js src/items.js src/storage.js` exits 0.

**Change 1 rules amended (two-way unless stated):**

| Rule | Change |
|---|---|
| 31 Modes | Adds `PT_LOOKUP` and `PT_LOOKUP_BASE_URL` (Rule 115). |
| 33 No runtime dependencies | Still no `dependencies` in package.json and server code still imports only `node:` and relative files. Adds: the two vendored browser files under `vendor/` are the one exception to "no third-party code", per ADR-0008 (one-way, owner). |
| 37 Static serving | Adds the three `VENDOR_FILES` entries and the types `application/wasm` and `text/plain; charset=utf-8`. |
| 57 Other limits | Adds two rows: lookups 20 per user per minute, 40 per household per minute (Rule 111). |
| 60 Logging | Adds one lookup line per upstream call or refusal, never the barcode (Rule 116). |
| 61 Safe next | Accepts `/app/scan` (C9). |
| 62 Pages | Adds `/app/scan` (session and membership). |
| 72 Add | The client add path moves into `src/client/add-item.js`; behaviour on `/app` unchanged (ADR-0016). |
| 93 Headers | Exception for the `/app/scan` page response only: CSP and Permissions-Policy of Rule 118. `Cache-Control: no-store` stays on every response, vendor files included. |
| 94 Limits | Adds the 1,024-byte body limit for `/api/lookup`. |
| Security notes "SSRF: none" | Replaced (Security notes above). |

## Rules

Numbered after change 1's last rule (103, with 103a). Each is testable.

**Barcode number and lookup API**

104. **Barcode input** (`src/shared/barcode.js`, used unchanged by browser and server).
     - `stripBarcode` removes every match of `/[\s-]/g`; a non-string becomes `''`.
     - Checks, first failure wins: empty: `required`; any character outside `0` to `9`: `digits`; length not 8, 12 or 13: `length` with the digit count; GTIN check digit wrong: `check_digit`.
     - `lookupKey`: 12 digits get a leading `0`; 8 and 13 stay.
     - Copy: the four ux.md field errors (row 18), `N` = length after stripping.
105. **Route.** `POST /api/lookup`, options `{auth: 'csrf', bodyLimit: 'lookup'}` with `BODY_LIMITS.lookup = 1024`. The handler reads `body.barcode` only. The order is the one in the API section; validation failures are not counted by the limiters.
106. **Outcomes.**
     - Found: 200 `{result:'found', barcode:<key>, name}`. Unknown: 200 `{result:'unknown', barcode:<key>}`.
     - Upstream timeout, network error, non-200/404 status, redirect, wrong type, over size, bad JSON, code mismatch: 502 `lookup_failed`.
     - Budget empty, too many in flight, cool-down, `PT_LOOKUP=off`, or no upstream configured (test mode without the fixture): 503 `lookup_failed`.
     - Over a limiter: 429 `rate_limited`, context `lookup`, `params.retryAfterSeconds` and `Retry-After` from the limiter.
     - Membership, write permission and validation errors exactly as `POST /api/items` (they share `writerOf`).
     - The client maps: 200 found / unknown; 429; 403 `read_only`; 403 `no_household`; 401; 400 (shows the field error; normally unreachable because the browser checks first); every other status including 404 and 5xx: Lookup failed; fetch rejection: offline.

**Upstream client**

107. **Request.** Exactly one `GET <base>/api/v2/product/<key>.json?fields=code,product_name` with headers `User-Agent: PantryTimer/0.3 (local prototype)` and `Accept: application/json`; `redirect: 'manual'`, `credentials: 'omit'`, `cache: 'no-store'`, `signal: AbortSignal.timeout(3000)`. `<base>` is `https://world.openfoodfacts.org` except under Rule 115. Brand and quantity are not requested (brief question 5 default: product name only).
108. **Interpretation**, in order:
     1. Abort or timeout: `failed/timeout`. Fetch rejection: `failed/network`.
     2. Status 300 to 399: `failed/redirect`. Status 404: `unknown` (the body is drained up to the cap and ignored).
     3. Status 429 or 503: `failed/status` and a cool-down (Rule 112). Any other status except 200: `failed/status`.
     4. 200 with a `Content-Type` not starting `application/json`: `failed/type`. Body over 16,384 bytes: `failed/size`. `JSON.parse` error or a non-object: `failed/json`.
     5. A string `code` whose digits, left-padded with `0` to 13, differ from the key padded the same way: `failed/mismatch`.
     6. `status !== 1`, or `product` not an object: `unknown`.
     7. `cleanProductName(product.product_name)` empty (also when it is not a string): `unknown`; otherwise `found` with that name.
109. **Name cleaning** (`server/lookup/name.js`; the output always passes the frozen `validateInput` name rule or is empty):
     1. Not a string: `''`.
     2. `normalize('NFC')`.
     3. Remove `\p{Cc}` and the bidirectional and invisible controls U+061C, U+200B, U+200E, U+200F, U+202A to U+202E, U+2060, U+2066 to U+2069, U+FEFF.
     4. Replace each run of `\s` with one space.
     5. `normaliseName` from `src/items.js` (trim, 100 code points, trim).
     HTML entities are not decoded (they show literally; textContent).

**Cache, limits, de-duplication**

110. **Cache.** Lookups first read `product_names` (live row: `expires_at > clock.nowIso()`).
     - Found: stored for 30 days. Unknown: stored as `name = NULL` for 1 day. Failed of any kind: not stored.
     - The scheduler tick (every 60 s) runs `lookup.purge()`: delete rows with `expires_at <= now`, then, if more than 10,000 rows remain, delete the oldest by `fetched_at, code` down to 10,000, using constant SQL (Rule 95). A test seeds 10,005 rows and expects 10,000 after one purge.
     - `PT_LOOKUP=off` skips reads and writes.
111. **Per-person limits** (in memory, injected clock, `createWindowLimiter`, purged by the tick, reset on restart):
     - 20 lookups per user per 60 s (key `u:<userId>`), then 40 per household per 60 s (key `h:<householdId>`). Every request that passed validation counts, cache hits included.
     - The 21st request of a user inside the window gets 429 with `Retry-After` = seconds until the oldest hit leaves the window.
     - Why these numbers: one person unpacking reaches about one item every 3 s (20 a minute); two people at once fit in 40; a 6-member household cannot take more than 40 a minute of the shared upstream budget.
112. **Upstream budget** (`server/lookup/budget.js`, on `clock.monotonicMs()`, C12):
     - Token bucket of 5, refilled at 1 per second; at most 4 upstream requests in flight. No token or 4 in flight: 503 at once, nothing queued.
     - Upstream 429 or 503: no upstream request for `Retry-After` seconds when given (capped at 300), else 60 s. Three `failed` results in a row (any reason except `mismatch`): 30 s pause. Any `found` or `unknown` resets the count. During a pause, misses answer 503; cache hits still answer.
     - Why: the provider publishes no limit we could verify (spike.md). One request a second (60 a minute) is a polite ceiling for a prototype and is still about 60 times what one household needs, given the cache.
113. **In-flight de-duplication.** A map from key to the pending upstream promise. A second request for the same key while one is pending joins it (no token taken, no second upstream request) and gets the same outcome; each joiner has already counted against its own limits. The entry is removed when the promise settles, after the cache write.
114. **Kill switch.** `PT_LOOKUP=off` (any mode) answers every valid lookup with 503 `lookup_failed` without reading or writing the cache or contacting upstream. Default `on`; any other value is a ConfigError (exit 1). The scan page still works by typing the name (ADR-0018).
115. **Test seam.** `PT_LOOKUP_BASE_URL` (startServer option `lookupBaseUrl`, mapped like the others in `envFromOptions`):
     - Honoured only when `PT_ENV=test`. It must match `^http://127\.0\.0\.1:[0-9]{1,5}$`, otherwise ConfigError (exit 1).
     - In test mode without it there is no upstream: misses answer 503 and nothing leaves the machine.
     - In development and production it is ignored; if set, the server logs `{warn:"PT_LOOKUP_BASE_URL ignored outside test"}` once at start. The host is then always the constant `world.openfoodfacts.org` over HTTPS.
116. **Logging** (Rule 60 still holds; `server/log.js` gains `lookup(f)` with this whitelist only):
     - One line per upstream call: `{t, lookup:'upstream', outcome:'found'|'unknown'|'failed', reason?, upstreamStatus?, ms}` (`ms` from the monotonic clock).
     - One line per refusal: `{t, lookup:'refused', reason:'budget'|'inflight'|'cooldown'|'off'|'no_upstream'}`.
     - One `warn` per cool-down start: `"lookup upstream cooling down"`.
     - Never logged: the barcode or key, the product name, the request body, upstream headers or body, user or household id (the request line already has `userId`), cache hits. A test runs found, unknown, failed and rate-limited lookups and asserts that no log line contains `5449000000996`, `544900000099`, `Coca-Cola` or the fixture port (ADR-0017).

**Vendored files and the scan page's headers**

117. **Vendored files.**
     - Exactly the files in Module layout, under `vendor/`. `tests/vendor.test.js` asserts the sha256 of `ponyfill.js` = `0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c` and of `zxing_reader.wasm` = `8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d`, their sizes 44,635 and 946,307 bytes, that both LICENSE files and `THIRD-PARTY-NOTICES.txt` exist and name both versions, and that the SRI value in `src/client/scan/detector.js` equals base64(sha256(ponyfill.js)).
     - `VENDOR_FILES` in `server/http/static.js` maps `/vendor/barcode-detector-3.2.5/ponyfill.js` (`text/javascript; charset=utf-8`), `/vendor/zxing-wasm-3.1.8/zxing_reader.wasm` (`application/wasm`) and `/vendor/THIRD-PARTY-NOTICES.txt` (`text/plain; charset=utf-8`) to fixed files, read once at start; a missing file stops start-up (exit 1). Logged route `/vendor/*`. GET and HEAD only. Any other `/vendor/...` path is the 404 shell.
     - Headers: the global set of Rule 93, including `Cache-Control: no-store` (ADR-0014: the server is local, the file is fetched only when there is no native detector and only after "Start camera"; immutable caching waits for hosting).
     - `package.json` keeps no `dependencies` key (existing Rule 33 test).
118. **Scan page headers.** When `/app/scan` is answered with the page (200), and only then:
     - `Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'`
     - `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()`
     - All other headers as Rule 93. Redirects of `/app/scan` (303 to sign-in or `/no-household`) and every other response keep the global values. Tests: GET `/app/scan` signed in has both values; GET `/app`, `/`, `/api/me`, a vendor file and a 404 keep the global values exactly.

**Client: scan page**

119. **Decoder choice** (`detector.js`, on the first "Start camera" press, in parallel with the camera request):
     - Native when `typeof win.BarcodeDetector === 'function'` and `await BarcodeDetector.getSupportedFormats()` includes `ean_13`; the detector gets the formats of `BARCODE_FORMATS` that it supports. Any exception in this check means "use the vendored one".
     - Vendored otherwise: insert once per page `<script src="/vendor/barcode-detector-3.2.5/ponyfill.js" integrity="sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw=">` (created with `createElement`, constant attributes), wait for `load`; call `BarcodeDetectionAPI.setZXingModuleOverrides({ locateFile: (file) => file.endsWith('.wasm') ? '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm' : '/vendor/none' })` before anything else; force the wasm to load with the exported `prepareZXingModule` (the implementer confirms its option names in the vendored file; if they differ, one `detect()` on a 1x1 `ImageData` does the same); construct `new BarcodeDetector({ formats: BARCODE_FORMATS })`.
     - "Getting the scanner ready..." shows while the vendored load is pending after the camera stream is ready. Script `error`, a rejected prepare, or 20 s without readiness: Decoder failed state, camera stopped.
     - The promise is memoised; a failed load is retried on the next "Start camera" press.
     - Nothing of this runs on page load (J24.3, AC-J24: no `.wasm` request, no `getUserMedia`).
120. **Camera** (`camera.js`):
     - `supported` is false when `nav.mediaDevices?.getUserMedia` is not a function: No camera at page load (button hidden, text shown, not announced, focus stays on the h1).
     - `getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })`. Permission asked text shows when `nav.permissions?.query({name:'camera'})` answers `prompt`, fails, or is missing; not when it answers `granted`.
     - Errors: `NotAllowedError`, `SecurityError`: denied. `NotFoundError`, `OverconstrainedError`: no camera. `NotReadableError`, `AbortError`, anything else: busy.
     - `stopAll()`: `track.stop()` on every track of the stream, `video.srcObject = null`, preview hidden. Called synchronously on: a valid read, "Stop camera", any camera or decoder error, Added, Read-only on add, `visibilitychange` to hidden, `pagehide`, and a `click` on any `a[href]` (capture listener on `document`, so the tracks are ended before navigation starts, AC-J37a).
     - After a stop caused by leaving (hidden, `pagehide`, `pageshow` with `persisted`), becoming visible again shows the "camera turned off" line (row 29, not announced) and never restarts the camera.
121. **Scan loop** (`scan-loop.js`): every 200 ms (injected timers, one `detect` at a time) while `video.readyState >= 2`, call `detector.detect(video)`. For each result, `stripBarcode(rawValue)`; the first with `barcodeProblem === null` wins: stop the loop and the camera, then `onCode(digits)`. Invalid reads are ignored and scanning continues. A 30 s timer from Scanning shows and announces the "No barcode found yet..." text once; the camera keeps running. Detector exceptions are ignored for one frame; 10 in a row stop the camera with the Decoder failed state.
122. **Announcements.** The global `#status` region (`writeStatus`) gets at most one write per event, with the exact ux.md texts: Scanning, Nothing read in 30 s, Camera stopped by person, the camera error states on click, Found (+ duplicate suffix), Unknown, Lookup failed, Rate limited, Added (+ limit suffix + " Press Ctrl+Z to undo."), Undone. "Looking up <digits>..." is never announced (`#result` is not a live region; it only gets `aria-busy="true"` while the request runs). When the server is unreachable the offline banner's `role="alert"` is the only announcement. Limit hit on add, Read-only on add and Undo failed use the form message area (`role="alert"`) and do not also write `#status`.
123. **Focus, Rule S1, Rule S2.**
     - Focus moves only as the ux.md state table says, and only after the person's action resolves: prompt answered, lookup ended, add, undo. `scanView` returns the target id; the page calls `.focus()`. On arrival focus is on the h1 (`tabindex="-1"`).
     - S1: "Look up" has class `add` (filled) while "Check and add" is hidden and class `btn-outline` while it is open. "Start camera"/"Stop camera" always has `btn-outline full`. "Add item" is `add`. "Cancel" and "Try the lookup again" are `btn-quiet`. `.btn-outline`: transparent background, `2px solid var(--biro)` border, `var(--biro)` text, the `.add` size and shape, the existing `:focus-visible` ring.
     - S2: when the preview first shows, if its bottom edge is below the viewport, `video.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' })` where `reduced` is `matchMedia('(prefers-reduced-motion: reduce)').matches`. Focus stays on "Stop camera". Not repeated while scanning.
     - Tab order is the DOM order of ux.md; no positive `tabindex`.
124. **Check and add.**
     - Uses `submitItem` (`src/client/add-item.js`), the same code `/app` uses: local `validateInput`, `POST /api/items {name, expiry}`, the same outcome mapping. The server applies plan limits, fair use and read-only on this POST exactly as change 1 (Rules 67, 68).
     - Field ids `name`, `date`, `name-error`, `date-error` so `forms.js` works unchanged. `Name` has `maxlength="100"`.
     - The page loads `GET /api/me` (CSRF token) and `GET /api/items` (plan, `readOnly`, `itemCount`, items for duplicates) on open, then reuses `createPoller` (10 s, Rule 76/77 offline banner, retries, "Adding is paused..." on the Add button) without the sync announcer (the scan page shows no list).
     - Limit reached on open: Free and `itemCount >= 30`, or `itemCount >= 1000`: the J13 message (`limit_items` text plus the link "Upgrade to Household" to `/settings/plan`, or `limit_fair_use` text) and both scan sections hidden. Read-only on open: the read-only text; typed, camera and check sections hidden.
     - Duplicate: `findDuplicate(items, nameInput.value)` after a lookup fills Name and on each `input` of Name; on a match `#dup-note` shows row 25 and is added to Name's `aria-describedby` (hint, not error, no `aria-invalid`).
     - A new code with different digits while "Check and add" is open clears Name and Expiry date and replaces the Barcode line; "Try the lookup again" (same digits) follows J31 (fill Name only if it is still empty).
     - A Look up press while a lookup is running is ignored.
     - AMEND (LEAD, dark run, 2026-12-01; found by the hidden-test check M7): a lookup answer that arrives after Cancel, after another lookup has started with different digits, or after the person left the page is IGNORED: it changes nothing on the page. Reason: a stale answer must not overwrite what the person is typing. Door: two-way.
     - 401 from any call: `navigate('/signin?next=%2Fapp%2Fscan&notice=session-ended')`; no drafts are kept for this page. 403 `no_household`: `/no-household`.
125. **Undo after a scanned add** (C6). `createUndo({ timers, onCommit: () => hideToast() })`. After a 201: `undo.start({ item, sent })`, toast "Added <name>." with "Undo" (`#undo`) right after the "Check and add" section, and the Added announcement. Activity, pauses and Ctrl+Z / Cmd+Z exactly as Rule 73 (`isUndoKey`, `isTextField`). Undo (button or key): `undo.undo()` returns the entry, then `DELETE /api/items/:id` at once. 204 or 404: Undone state with the form refilled from `sent`, focus Expiry date. Any other answer or a rejected fetch: Undo failed text in `role="alert"`, focus "Back to the list". Timeout, a second add, `pagehide`: the toast goes and nothing is sent; Rule 103's keepalive DELETE does not apply on this page.
126. **`/app` link.** `public/app.html`: `<p class="scan-link"><a href="/app/scan">Scan a barcode</a></p>` inside `#add-form`, after `.row`, so it hides with the form when read-only (J35.1) and stays at the Free limit (J34.2).
127. **Paths.** `safeNextPath` accepts `/app/scan` (C9). The page table entry is `{ pattern: '/app/scan', page: 'app-scan', access: 'session', member: true }`.
128. **Text, attribution, README.**
     - Every new visible string is in `copy.js` `SCAN`, verbatim from the ux.md table (rows 1 to 30); the attribution "Product data from Open Food Facts" is plain text (owner answer 2) and always present in `main`.
     - README line 26 becomes: "You need Node.js 22.13 or newer. There is nothing else to install: the barcode scanner's browser decoder (barcode-detector 3.2.5 and zxing-wasm 3.1.8, MIT; the WebAssembly part includes zxing-cpp, Apache-2.0) is committed in `vendor/`, see `vendor/THIRD-PARTY-NOTICES.txt`."
     - README stub table gains: "| Product names for scanned barcodes | REAL (outside service) | The server looks up a barcode's product name at Open Food Facts (world.openfoodfacts.org, data under the Open Database License) and keeps it for 30 days. It sends only the barcode number. Set `PT_LOOKUP=off` to stop all lookups; names are then typed. |"
     - README "Known limits" gains: "Scanning with a camera works on a laptop or desktop webcam only: phones cannot reach a server on 127.0.0.1, and cameras need HTTPS or localhost." and "To forget a wrong product name, delete its row from the `product_names` table (or all rows) in `.data/pantry-timer.db`."
     - CHANGELOG gains a change 2 entry with the same facts.

## Testability

**No test touches the internet.** Test mode has no upstream unless `PT_LOOKUP_BASE_URL` points at the fixture on 127.0.0.1 (Rule 115). The acceptance route guard of change 1 (`page.route('**')` aborting other origins) stays in force on the browser side.

**Fixture server** `tests/fixtures/off-fixture.js`: `startOffFixture() -> { baseUrl, requests, hold(key), release(key), close() }`. It answers `GET /api/v2/product/<key>.json`, records `{path, search, headers}` for every request, and answers by key:

| Key | Answer | Expected outcome |
|---|---|---|
| 5449000000996 | 200 JSON `{"code":"5449000000996","status":1,"product":{"product_name":"Coca-Cola Original"}}` | found |
| 96385074 | 200, "Mints" | found |
| 0737628064502 | 200, "Peanut noodles"; the 12-digit path `737628064502` answers 500 so a missing normalisation fails | found |
| 8000000000002 | 404 `{"status":0}` | unknown |
| 4000000000006 | 200, status 1, `product_name: ""` | unknown |
| 5000000000012 | 500 | failed (502) |
| 5000000000029 | answers after 5,000 ms | failed (timeout, within about 3 s) |
| 5000000000036 | 302 `Location: http://127.0.0.1:<fixture>/elsewhere` (the target records any hit) | failed/redirect, target never hit |
| 5000000000043 | 200 JSON body of 20,000 bytes | failed/size |
| 5000000000050 | 200 `text/html` | failed/type |
| 5000000000067 | 200 `application/json` body `{"status":` | failed/json |
| 5000000000074 | 429 with `Retry-After: 120` | failed, then 120 s cool-down |
| 5000000000081 | 200, name = `"  Mixed\u0007 ‮up\t\t name "` followed by 150 `x` | found, cleaned and 100 code points |
| 5000000000098 | 200, status 1, `product_name: "   "` | unknown |
| 5000000000104 | 200, status 1, `code: "4006381333931"` | failed/mismatch |
| any other | 404 `{"status":0}` | unknown |

**Hidden-test seams** (documented here so tests written without this code can rely on them):
- `startServer({ env: 'test', lookupBaseUrl })` and env `PT_LOOKUP_BASE_URL`; `startServer({ ... })` also honours `PT_LOOKUP` from the environment.
- `import { LOOKUP } from 'server/services/lookup.js'` for every number above.
- The cache is the table `product_names` in the test database (`app.db`), readable and seedable directly.
- `/__test/clock {advanceMs: 60000}` moves the per-user window and cache expiry; the upstream budget and cool-down follow real time (C12) and are unit-tested with an injected `monotonicMs`.
- Page module: `createPage({ doc, api, navigate, timers, now, win, nav })` where `nav` replaces `navigator` (mediaDevices, permissions) and `win.BarcodeDetector` is read at press time, so init scripts can define it.
- DOM ids: `barcode`, `barcode-hint`, `barcode-error`, `lookup`, `camera-button`, `privacy`, `preview`, `camera-msg`, `result`, `check`, `barcode-line`, `name`, `name-error`, `dup-note`, `date`, `date-error`, `add-button`, `cancel`, `retry-lookup`, `form-alert`, `toast`, `toast-text`, `undo`, `attribution`, `counter`, `limit-warning`, `read-only`, `offline`, `offline-text`, `retry`, `add-paused`. Tests should still prefer roles and names.

**Unit tests (node:test, `tests/`):**
- `barcode.test.js`: every check and its order, check digits of all fixture codes (valid) and 5449000000997, 8000000000003 (invalid), stripping, `lookupKey`.
- `lookup-name.test.js`: Rule 109 steps, the 5000000000081 string, emoji not split below 100 code points, non-strings.
- `off-client.test.js` against the fixture: Rule 108 row by row; recorded request has exactly the path, `fields=code,product_name`, the User-Agent, no `cookie` header, no other query; the redirect target is never hit.
- `lookup-budget.test.js`: burst 5, refill 1/s, 4 in flight, cool-down from `Retry-After` (capped 300) and default 60 s, 3 failures then 30 s, reset on success; injected `monotonicMs`.
- `lookup-service.test.js`: Rule 105 order (read-only before validation; validation not counted; 21st request 429 with `Retry-After`; household 41st), cache TTLs via the injected clock, no failure caching, de-duplication (two concurrent requests for a held key make one fixture request, both get found), `PT_LOOKUP=off`, no upstream in test mode, purge and the 10,000 cap.
- `lookup-api.test.js` (HTTP against `startServer`): every API row, CSRF and Origin refusals, 413 at 1,025 bytes, read-only member 403 `read_only` (AC-J35's last line), `no_household`.
- `lookup-logs.test.js`: Rule 116 redaction.
- `config.test.js` additions: Rule 115 and Rule 114 in all three modes.
- `vendor.test.js`: Rule 117 hashes, sizes, licences, SRI; HTTP: the three paths with their types, `/vendor/LICENSE` and `/vendor/../package.json` are 404.
- `scan-headers.test.js`: Rule 118 both ways; the existing global header tests stay as they are.
- `safety.test.js` additions: no file in `src/` or `public/` contains `jsdelivr`, `unpkg` or `http://`/`https://` URLs except `/vendor/` constants; `src/client/scan/detector.js` contains the literal `/vendor/zxing-wasm-3.1.8/zxing_reader.wasm`; `server/lookup/off-client.js` is the only server file calling `fetch(`.
- Client modules with `tests/fake-dom.js`: `scan-view.test.js` (every ux.md state row: texts, announcement, focus id, S1 roles, sections), `camera.test.js` (error mapping, `stopAll` ends every track, link-click and visibility stops), `detector.test.js` (native-first, `getSupportedFormats` without `ean_13`, script injected once with integrity, `locateFile` returns the fixed path, load failure and timeout), `scan-loop.test.js` (fake timers, invalid reads ignored, 30 s hint once), `add-item.test.js` (every `AddOutcome`), `lookup-client.test.js` (status mapping, 404 is failed), `paths.test.js` addition.
- Regression: change 1 suites unchanged and green, especially `items-api`, `list-view`, `undo`, AC-J06 and AC-J13 (they cover `/app` add after the `submitItem` extraction).

**Acceptance (`acceptance/change-2/`, human-owned):** AC-J24 to AC-J38 verbatim from ux.md, using ux.md's init-script helpers (`fakeCamera`, `denyCamera`, `busyCamera`, `noCameraDevice`, `noMediaDevices`, `nativeDetector`, `toScan`, `allStopped`) with `ean-draw.js` instead of PNG files (C5), and the fixture through `startServer({ lookupBaseUrl })`.

**Fake-device check (one extra file, `acceptance/change-2/ac-j27b-real-camera-pipeline.test.js`):** proves what the init-script helpers bypass (C1, C2): the real `getUserMedia`, the page's Permissions-Policy and CSP, `srcObject` under `default-src 'none'`, and the vendored wasm decoding live video.
1. Draw 5449000000996 with `ean-draw.js` on a 640x480 white canvas in a blank page; `page.screenshot` to `<tmp>/ean.png`.
2. `ffmpeg -loglevel error -loop 1 -i <tmp>/ean.png -t 3 -r 10 -pix_fmt yuv420p -f yuv4mpegpipe <tmp>/ean.y4m`.
3. Launch Chromium with `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture=<tmp>/ean.y4m`; context `permissions: ['camera']`; no init-script camera helpers, no `nativeDetector`.
4. Sign up, `toScan()`, click "Start camera": expect the `.wasm` from our origin, then Found "Coca-Cola Original", no request to another origin, no CSP violation (`securitypolicyviolation` listener records none), and every track of the page's stream ended.
5. Control: the same flow against `/app` cannot call the camera (`navigator.mediaDevices.getUserMedia` rejects with `NotAllowedError` there because of `camera=()`).
If `ffmpeg` is not on `PATH` the test calls `t.skip('ffmpeg not found: fake-device camera check not run')`; LEAD records a skip as "not verified".

## Failure modes

| Failure | Detection | Behaviour |
|---|---|---|
| Upstream slow (over 3 s) | `AbortSignal.timeout` | 502, Lookup failed state, name typed; counts toward the 3-failure pause |
| Upstream down, DNS failure, TLS error, egress proxy required (as in this sandbox) | fetch rejects | 502 `failed/network`, Lookup failed; 3 in a row: 30 s pause with 503 |
| Upstream rate-limits us | 429 or 503 | Cool-down for `Retry-After` (max 300 s) or 60 s; misses 503; cache hits still served |
| Upstream redirects (moved API, captive portal) | 3xx | `failed/redirect`; never followed |
| Upstream answers HTML, huge or broken JSON | type, size, parse checks | 502, nothing cached |
| Upstream returns another product's code | Rule 108.5 | 502 `failed/mismatch`, nothing cached |
| Upstream name empty, junk or hostile | Rule 109; person reviews | Unknown when empty; otherwise shown in an editable field as plain text |
| Wrong name cached | person notices | Editable before save; expires in 30 days; operator deletes the row |
| Many people scan at once | budget | Up to 5 at once, then 1 per second; others 503 Lookup failed; typing works |
| Same code requested concurrently | in-flight map | One upstream request; all get the same outcome |
| One person scans fast | per-user limiter | 429 Rate limited state; typing works; next minute works |
| Cache grows | tick purge | At most 10,000 rows plus one minute of inserts |
| Database busy during cache write | `busy_timeout` 5000 | Write fails: the lookup still answers (cache write errors are logged and ignored) |
| Server process restarts | none | Limiters and budget reset (as Rule 57); cache survives |
| `PT_LOOKUP=off` | config | 503 for every lookup; typed names work |
| Vendored file missing at start | `VENDOR_FILES` read | Server exits 1 before listening |
| Vendored file changed in the repo | `vendor.test.js` | Test fails; in the browser the SRI check blocks the script: Decoder failed |
| wasm blocked or slow | script/prepare error, 20 s timer | Decoder failed state, camera stopped, focus on "Barcode number" |
| Native detector throws | 10 consecutive errors | Decoder failed state |
| Camera denied, absent, busy | `getUserMedia` error names | ux.md states, focus "Barcode number" |
| Tab hidden or page left while scanning | visibilitychange, pagehide, link click | All tracks stopped; "camera turned off" line on return; no restart |
| Our server unreachable | api.js rejects | Offline banner, Lookup failed text, adding paused, poller retries (Rule 77) |
| Session ends while on the page | 401 | Sign-in with `next=/app/scan` and the session-ended notice |
| Member becomes read-only while checking | 403 `read_only` on add or lookup | Read-only on add state, camera stopped |
| Plan limit reached by another member | 403 `limit_items` / `limit_fair_use` on add | Limit hit on add state, nothing added |
| Undo DELETE fails | non-204/404 | Undo failed text; item stays |
| Migration 3 fails at start | exception | Process exits 1; nothing partly migrated (one transaction) |

## Migration plan

1. **Ticket A, server lookup (M).** `src/shared/barcode.js`, migration 3, `product-names` repo, `lookup/name.js`, `lookup/off-client.js`, `lookup/budget.js`, `services/lookup.js`, `writerOf`, the route, config (Rules 114, 115), `clock.monotonicMs`, log line, scheduler tasks, copy for the API messages, fixture server, unit and HTTP tests. Shippable alone: an API nobody calls yet.
2. **Ticket B, vendored files and headers (S code, about 1 MB binary).** `vendor/` files and notices, `VENDOR_FILES`, types, Rule 118 headers on `/app/scan` (with a placeholder shell), `vendor.test.js`, `scan-headers.test.js`, README and CHANGELOG lines.
3. **Ticket C, client (L).** `add-item.js` extraction with `/app` regression run first; `/app` link; `public/app-scan.html`; `src/client/scan/*`; page entry; CSS; `SCAN` copy; `paths.js`; unit tests.
4. **Ticket D, acceptance (L, test author, human-owned).** `acceptance/change-2/`, `ean-draw.js`, the fake-device check, the `test:acceptance` glob.

Order A, B, C, D; A and B can run in parallel. Each ticket keeps `npm test` green and the Rule 101 check unchanged.

**Existing data:** none to migrate. Migration 3 only adds a table. Items are unchanged.

**Feature flag: none.** The change is additive (one page, one route, one table) and its UI is reached by one link; a flag would add a second, rarely tested path. The one runtime switch is `PT_LOOKUP=off` (Rule 114), because the outbound host is the one-way part and the ODbL question is still open: it lets the owner stop all outbound calls without a code change (ADR-0018).

**Rollback.** Revert the change's commits. The old code ignores `product_names` (its `migrate()` applies only the versions it knows; the `schema_migrations` row 3 is harmless), so no down-migration is needed; `DROP TABLE product_names` is optional. Items added by scanning are ordinary items and stay. `vendor/` goes with the revert. To stop only the outbound calls: `PT_LOOKUP=off` and a restart.

## Size, blast radius, door

- **Estimate:** 4 tickets (A M, B S, C L, D L); about 900 lines of production code, 1,100 lines of unit and integration tests, 1,300 lines of acceptance checks, plus about 1 MB of vendored files. **PR size: XL** as one PR; split as the four tickets (largest L).
- **Blast radius:** new code is isolated (new page, route, table, modules). Shared code touched: `server/main.js` (wiring, page headers), `server/http/{static,security,pages,body}.js`, `server/config.js`, `server/clock.js`, `server/log.js`, `server/migrations.js`, `server/services/items.js` (one export), `src/client/pages/app.js` (add path extraction, the riskiest edit for change 1 behaviour), `public/app.html` (one link), `public/app.css`, `src/shared/{copy,paths}.js`. Global headers, the CSP and every change 1 rule outside the table above are unchanged.
- **Door:** one-way for the outbound host and the vendored dependency (owner decided, ADR-0008). Two-way for everything else here: numbers, TTLs, cache shape, logging, client structure. The cache table can be dropped; the kill switch closes the outbound host at runtime.

## Open questions (owner)

1. **Legal, still open from the spike:** is the shared `product_names` cache (code to name, at most 10,000 rows, 30 days) an ODbL derived database needing share-alike or a notice beyond "Product data from Open Food Facts"? Until answered, `PT_LOOKUP=off` is the stop button. Should found names be kept 30 days (default) or less?
2. **Numbers:** 20 lookups per person and 40 per household per minute; upstream at most 1 per second, 5 at once in a burst. Accept? (Brief question 6; the household figure is new.)
3. **Version:** the User-Agent says 0.3 while `package.json` says 0.1.0. Bump `package.json` to 0.3.0 with this change, or keep the literal string only?
4. **Third-party notices:** served at `/vendor/THIRD-PARTY-NOTICES.txt` and committed, but not linked from any page (a link would be new copy). Enough, or add a link (for example in the footer or on the privacy page)?
5. **ffmpeg on the test machine:** the live-camera pipeline check skips with a reason where `ffmpeg` is missing. Accept that, or require ffmpeg wherever acceptance runs?

## ADRs for this change

ADR-0009 lookup API contract · ADR-0010 upstream client and name cleaning · ADR-0011 product name cache · ADR-0012 rate limits, upstream budget and de-duplication · ADR-0013 test seam for the lookup host · ADR-0014 vendored decoder files and page-scoped headers · ADR-0015 native-first detection and client module split · ADR-0016 one client add path and Undo after add · ADR-0017 lookup logging without barcodes · ADR-0018 runtime kill switch instead of a feature flag.

## Riskiest assumptions

- **R1** Chromium compiles the vendored wasm under our CSP with `'wasm-unsafe-eval'`, and the ponyfill's `setZXingModuleOverrides` / `prepareZXingModule` behave as read from the vendored file. The spike ran with no CSP and did not call `prepareZXingModule`.
- **R2** `video.srcObject = stream` is not blocked by `default-src 'none'` (no `media-src` needed).
- **R3** Chromium's fake-device flags with an ffmpeg-made Y4M give a stream the decoder reads; live decoding is unproven (spike.md).
- **R4** Open Food Facts keeps answering the v2 shapes seen in the spike (404 for unknown, `status` 0/1, `fields` filter honoured) and tolerates 1 request per second with an app-only User-Agent; its limit is unpublished as far as we could check.
- **R5** Moving `/app`'s add code into `submitItem` changes no change 1 behaviour; only the existing suites and the hidden change 1 tests prove it.
- **R6** Node 22's global fetch reaches the host directly. Where outbound HTTPS must go through a proxy (as in this sandbox), every real lookup fails and the scanner falls back to typing; tests are unaffected because they use the local fixture.
