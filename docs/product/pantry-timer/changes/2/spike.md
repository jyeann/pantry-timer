# Spike (change 2): decoder library and product-lookup host

Run by LEAD, 2026-12-01, against the real Open Food Facts endpoint and a real Chromium. Nothing in `src/` or `server/` depends on it yet. Scripts: `spike/` (gen.mjs makes test barcodes with bwip-js, run.mjs loads them in Chromium; both use a scratch install, not this repo's package.json).

## A. Product lookup: Open Food Facts (`world.openfoodfacts.org`)
Request used: `GET /api/v2/product/<code>.json?fields=code,product_name,brands,quantity`, header `User-Agent: PantryTimerSpike/0.1 (local prototype)`. HTTPS, no key, no account.

| Case | Code | Result |
|---|---|---|
| Known EAN-13 | 5449000000996 | HTTP 200, status 1, "Coca-Cola Original", 330 ml, 0.59 s |
| Known EAN-13 | 3017620422003 | HTTP 200, status 1, "Nutella" |
| UPC-A (12 digits) | 737628064502 | HTTP 200, `code` returned as 0737628064502 (13 digits): the server should normalise UPC-A to 13 digits |
| Unknown code (NOTE: 8000000000003 has an invalid check digit, so it was not a valid code; the browser would reject it before lookup. Use 8000000000002 as the valid-but-unknown fixture) | 8000000000003 | **HTTP 404**, status 0 "product not found"; OFF answers 404 for an unknown code whether or not the check digit is valid |
| Invalid code | 0000000000017 | HTTP 200 with status 0 "no code or invalid code": so the server must validate first and treat status 0 as unknown whatever the HTTP code |
| Product exists, name empty | 4000000000006 | HTTP 200, status 1, `product_name: ""`: must be treated as unknown |
| Junk entry | 0123456789012 | status 1, "Peanut Butter Crunch": community data can be wrong; the person confirms the name before saving |

Typical latency 0.4 s. The server must set a short timeout (about 3 s), a size cap on the response, and treat anything unexpected as "lookup failed".

Terms (read at /terms-of-use): database under ODbL, contents under Database Contents Licence, images CC BY-SA; attribution to Open Food Facts is required and contributions can be inaccurate. NOT verified in this spike: a published request-rate limit (the terms page does not state one; the project's API documentation host is not reachable from this sandbox). The design must therefore rate-limit and cache on our side and send an identifying User-Agent.

Consequences for the design:
- Show an attribution line on the scan screen ("Product data from Open Food Facts") and in the README. New on-screen string: needs owner approval.
- Store only the looked-up name (and barcode) in our cache, never images. Whether the cache counts as a derived database under ODbL share-alike is a LEGAL question: logged for the owner (small, per-household names; no redistribution), not decided by an agent.
- The User-Agent should name the app and a contact. I will not put the owner's email in it without their say-so: Owner decision below.

## B. Decoder: `barcode-detector` 3.2.5 (MIT) on `zxing-wasm` 3.1.8 (MIT; zxing-cpp is Apache-2.0)
It implements the standard BarcodeDetector API, so the page uses the native detector when present and this ponyfill when not.

Files to vendor (IIFE build): `ponyfill.js` 44,635 bytes (gzip 14.9 KB), sha256 0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c; `zxing_reader.wasm` 946,307 bytes (gzip 411 KB), sha256 8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d. npm integrity: barcode-detector@3.2.5 sha512-TuJdsjU5U+b8+O5G1/ZgR8VeLHd1T/5GpjPDJLoafNZYuf438vVP6jriuvR1S9PWVbR2ZoOKleKEzG5ltdaM5g==, zxing-wasm@3.1.8 sha512-FpxLK7/lfZrlnmqoRUZd+4qpVlYabsuPx6tRxzN7V/E9IwijQ1dOJSlJGHoA2Yc62hkdvzDD8+qjRPGUx+5j+g==.

Results in Chromium on Linux (which has NO native BarcodeDetector, so this is the fallback path):
| Image | Read as |
|---|---|
| EAN-13 5449000000996 | ean_13 5449000000996, 17 ms |
| UPC-A 737628064502 | ean_13 0737628064502, 9 ms |
| EAN-8 96385074 | ean_8 96385074, 4 ms |
| QR code (formats limited to EAN/UPC) | nothing (as wanted) |
Requests to any origin other than the page's own: **none**, once `setZXingModuleOverrides({locateFile})` points the wasm at our own server. By default the library fetches the wasm from the jsDelivr CDN, which would break the "browser talks only to its own origin" rule: the override is mandatory and a test must assert it.

Risks and open points:
- The wasm file is large (about 0.9 MB, 0.4 MB gzipped) and is only fetched when the scan screen opens without a native detector. The server must serve `.wasm` with `application/wasm`.
- Supply chain: pin exact versions, commit the two files with the hashes above plus the licence texts, and add a test that fails if the file hashes change. No `dependencies` entry is added to package.json.
- Not proven here: decoding a LIVE camera stream (fake camera via ffmpeg-made video and Chromium's fake-device flags; ffmpeg is installed). That is a test-author task. Real-phone behaviour (iOS Safari) is not testable in this sandbox and is listed as not verified.
