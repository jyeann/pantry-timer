# Change 2 brief: barcode scanner (attended)

Owner request (verbatim, 2026-12-01): "add a barcode scanner to scan the product and auto add it to the list."
Binding inputs: `decisions.md` (owner answers and post-spike confirmation), `spike.md`, `adr/0008-vendored-barcode-decoder-and-lookup-host.md`. Base: change 1 at f176b26.

## Who and why

**Who:** a member of a household (change 1 primary customer) unpacking shopping into the pantry, usually with an item in one hand and a laptop or phone in the other.
**Job:** "When I put food away, let me add each item without typing its name, so keeping the list complete is fast enough that I actually do it."
**Why now:** typing names is the slowest part of adding an item and the reason lists go stale. A scan fills the name; the person still supplies the one fact the barcode cannot give, the expiry date.

**What "auto add" means here (owner decision 2):** a scan fills Name and moves focus to Expiry date. The person types the date and presses Add item. Nothing is added without a date. "Auto" is the name lookup, not a silent add.

## Scope

**In**
- A scan page reached from the "Add an item" section of `/app`, with a camera scanner and a typed barcode-number field. The typed field always works and is the accessible path.
- Camera decode: the browser's native `BarcodeDetector` when present; otherwise the vendored barcode-detector 3.2.5 / zxing-wasm 3.1.8, served from our own origin and loaded only on that page (ADR-0008).
- Formats: EAN-13, EAN-8, UPC-A. UPC-A is normalised to 13 digits by the server.
- Server-side name lookup in Open Food Facts (`world.openfoodfacts.org`, fixed host, about 3 s timeout, size cap), a local cache of barcode to name, a per-user rate limit, and User-Agent with the app name only (`PantryTimer/<version> (local prototype)`).
- The person confirms or edits the looked-up name before saving; an empty name from the database is treated as unknown.
- Fallbacks: unknown code, lookup failed or offline, rate limited, decoder failed, camera denied or absent: each ends in typing the name by hand.
- Change 1 rules still apply on this page: plan limits (Free 30), fair-use cap, read-only members, Undo (reused, here to take back an add), offline banner, own-origin-only requests.
- Duplicate warning when the list already holds an item with the same name. It warns; it does not block.
- Attribution line "Product data from Open Food Facts" on the scan page and in the README.

**Out:** quantities, categories, brands as separate data, nutrition or product images, reading the expiry date from the pack, batch or continuous scanning, contributing data back to Open Food Facts, QR and other symbologies, offline lookup, storing the barcode on the list item, any change to `src/dates.js`, `src/status.js`, `src/items.js`, `src/storage.js` (frozen, Rule 101).

## Success measures (testable in a browser, details in ux.md)

- **M1** A known product scanned with a camera reaches "name filled, focus on Expiry date" with no typing; after typing a date and one press of Add item it is in the list. Lookup answers within 1 s in tests (spike typical 0.4 s; cache hit faster).
- **M2** The same item can be added with the keyboard only, by typing the number, with no camera at all.
- **M3** Every failure state (denied, no camera, decoder failed, unknown, lookup failed, rate limited) leaves the person one Tab or less from typing the name, with a visible and announced reason.
- **M4** No request goes to any host other than our server; the only scan data sent is the digits of the barcode; no image, frame or blob is uploaded.
- **M5** The camera is off (all tracks ended) after a successful read and whenever the person leaves the page.
- **M6** Free-plan limit, read-only member and Undo behave exactly as in change 1.
- **M7** Usage (share of adds made by scanning) is NOT measured: the build has no analytics. Owner may ask testers instead.

## Risks

- **Wrong community data:** names can be wrong or junk (spike: "Peanut Butter Crunch" on a test code). Mitigation: the name is always shown in an editable field before saving.
- **Phones cannot use it in this build:** the server listens on 127.0.0.1 only, and cameras need a secure context (HTTPS or localhost). Scanning works with a laptop or desktop webcam only until hosting and TLS exist. Real phones, iOS Safari in particular, are not verified.
- **Provider rate limit unknown:** not stated in the terms. We cache and rate-limit ourselves; heavy use could still be blocked upstream.
- **Licence:** whether our name cache is an ODbL derived database is a legal question for the owner, not decided here.
- **Supply chain and size:** first runtime dependency (ADR-0008); the wasm is about 0.9 MB (0.4 MB gzipped), fetched only when no native detector exists. Pinned hashes; a CDN fetch would break M4, so the wasm location override is mandatory.
- **Camera UIs exclude people:** blind and low-vision users, and users without cameras, must not be second class. The typed path is first-class, not an error branch.
- **Privacy perception:** a camera prompt in a food app can alarm people. The page says what happens to the image before the prompt appears.

## Owner questions still open

1. Approve the new on-screen copy (table in ux.md), including the attribution line, and whether "Open Food Facts" is a link.
2. Legal: is the barcode-to-name cache ODbL-derived (share-alike)? How long are cache entries kept? Default: 30 days, names only.
3. Undo after an add: offered only for adds made on the scan page (default), or for every add?
4. Duplicate rule: same name, case-insensitive (default), warn only. Or match on barcode, which would mean storing barcodes on items?
5. Should the brand be part of the filled name ("Ferrero Nutella")? Default: product name only.
6. Rate limit numbers. Default proposal: 20 lookups per user per minute and 1 upstream request per second for the whole server.
7. Accept that phone scanning waits for hosting with TLS (change 3 or later)?
