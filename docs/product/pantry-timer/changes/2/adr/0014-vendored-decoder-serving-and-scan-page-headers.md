# ADR-0014: Vendored decoder files in vendor/, served from a fixed table, with camera and wasm allowed only on the /app/scan page

## Context
ADR-0008 (owner) adds barcode-detector 3.2.5 (IIFE `ponyfill.js`, 44,635 bytes) and zxing-wasm 3.1.8 (`zxing_reader.wasm`, 946,307 bytes), sha256 in spike.md, served from our origin. The code at f176b26 blocks this in four ways (design.md Conflicts C1 to C4):
- every response sends `Permissions-Policy: camera=()`, so `getUserMedia` always fails;
- the CSP `script-src 'self'` forbids WebAssembly compilation in Chromium (needs `'wasm-unsafe-eval'`); the spike ran without a CSP;
- the static table serves only HTML, `app.css` and `src/**/*.js`, with no `application/wasm` type;
- `tests/safety.test.js` bans `fetch(` and `XMLHttpRequest` in every `src/**/*.js`, and the ponyfill's Emscripten loader contains both.
Existing tests assert the global header set exactly.

## Options
1. **Put the files under `src/vendor/` and relax the global CSP and Permissions-Policy.** Fewest server changes; but the safety scan would need exceptions, every page could open the camera and compile wasm, and the existing exact-header tests change.
2. **`vendor/` at the root, a fixed three-entry serving table, and page-scoped headers on `/app/scan` only.** The vendored code stays outside our scans but is pinned by hash; only the one page that needs the camera and wasm gets them.
3. **Load from a CDN.** Breaks the owner's "browser talks only to its own origin" and M4.

Caching sub-choice: (a) `Cache-Control: public, max-age=31536000, immutable` on the versioned paths, saving about 0.9 MB per scan-page visit; (b) keep `no-store` everywhere as Rule 93 says.

## Decision
Option 2 with caching (b).
- Files: `vendor/barcode-detector-3.2.5/{ponyfill.js, LICENSE}`, `vendor/zxing-wasm-3.1.8/{zxing_reader.wasm, LICENSE, LICENSE.zxing-cpp}` (Apache-2.0 for the compiled zxing-cpp at commit f66b8ab4909e2ce33a1dc68add372e8d2ef99007), `vendor/THIRD-PARTY-NOTICES.txt`.
- Served only at `/vendor/barcode-detector-3.2.5/ponyfill.js` (`text/javascript; charset=utf-8`), `/vendor/zxing-wasm-3.1.8/zxing_reader.wasm` (`application/wasm`), `/vendor/THIRD-PARTY-NOTICES.txt` (`text/plain; charset=utf-8`); read at start, missing file = exit 1; everything else under `/vendor/` is 404.
- `tests/vendor.test.js` fails if either sha256 or size changes, if a licence file is missing, or if the client's SRI constant does not match the file. The script element carries `integrity="sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw="`.
- `/app/scan` page responses only: CSP with `script-src 'self' 'wasm-unsafe-eval'` (nothing else added) and `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()`. All other responses keep the change 1 headers byte for byte. `X-Frame-Options: DENY` and `frame-ancestors 'none'` stay.
- `Cache-Control: no-store` stays on the vendor files: the server is on loopback, the wasm is fetched only without a native detector and only after "Start camera", and one rule with no exception is easier to check. Revisit with hosting.
- README's "no other runtime dependencies" line is replaced (design.md Rule 128).

## Consequences
- Positive: least privilege per document (no other page can open the camera or compile wasm); our safety scans keep their full strength over our own code; a changed vendored byte fails CI and the browser; the CDN default of the library is overridden and also blocked by `connect-src 'self'`.
- Negative: two header sets to maintain; the init-script camera helpers of ux.md bypass the Permissions-Policy, so a separate fake-device check with the real `getUserMedia` is required (design.md Testability); about 0.9 MB re-downloaded per scan-page use on the fallback path.
- Upgrading the library means replacing the files, the hashes in the test, the SRI constant and the notices in one reviewed commit.

## Door
One-way for shipping third-party code (owner, ADR-0008); two-way for location, serving and header scoping.

## Status
Proposed (architect, change 2).

## Date
2026-12-01
