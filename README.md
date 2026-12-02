# Pantry Timer

A shared household pantry list with expiry dates, built as a local SaaS prototype.
Households sign up, invite members, share one list that shows what to eat first, and get
reminders. The app runs on your own machine: it is not deployed, charges nothing, and sends no email.

## What is real and what is stubbed

| Area | Status | Notes |
|---|---|---|
| Accounts (sign-up, sign-in, password reset) | REAL | Email and password, stored in a local SQLite database. |
| Sessions | REAL | httpOnly cookie, 30 days. |
| Households and invites | REAL | One household per user. Invite by code or link. |
| Sync between devices | REAL | Other open tabs and devices pick up changes by polling every 10 s. |
| Plans and limits | REAL | Enforced by the server. Free and Household plans; prices are placeholders. |
| Reminders (scheduling and content) | REAL | 08:00 in each member's time zone, written to the outbox. |
| Export | REAL | Member data can be exported. |
| Account deletion | REAL | Ownership passes to the oldest member; a household with no members left is deleted. |
| Payments | STUB | TEST MODE checkout. No card is taken and nothing is charged. |
| Email delivery | STUB | Mail is written to a local outbox file, viewable at `/dev/outbox`. Nothing is sent. |
| Hosting | STUB | Listens on 127.0.0.1 only. |
| Legal pages | STUB | Terms and privacy text are drafts and are not approved. |
| Product names for scanned barcodes | REAL (outside service) | The server looks up a barcode's product name at Open Food Facts (world.openfoodfacts.org, data under the Open Database License) and keeps it for 30 days. It sends only the barcode number. Set `PT_LOOKUP=off` to stop all lookups; names are then typed. |
| Barcode scanner (typed number and camera) | REAL | Typing the number always works. The camera works only where the browser allows it (127.0.0.1, localhost or HTTPS), so in this build a laptop or desktop webcam only. Live decoding was proven only with Chromium's fake camera. Lookups need the server to have direct internet access. See [Barcode scanner](#barcode-scanner). |

## Run it

You need Node.js 22.13 or newer. There is nothing else to install: the barcode scanner's browser decoder (barcode-detector 3.2.5 and zxing-wasm 3.1.8, MIT; the WebAssembly part includes zxing-cpp, Apache-2.0) is committed in `vendor/`, see `vendor/THIRD-PARTY-NOTICES.txt`.
That is one vendored file set (see [Barcode scanner](#barcode-scanner)); there are still no npm runtime dependencies (`package.json` has no `dependencies`).

```sh
node --disable-warning=ExperimentalWarning scripts/serve.js
```

The command prints a line like `Serving at http://127.0.0.1:PORT`. Open that exact address in your browser.

- Use the printed `127.0.0.1` address. A `localhost` address on the same port also works.
- Do not open `index.html` or any file in `public/` directly from `file://`. Browsers block the
  module scripts there, so the page will not work. This was accepted by the owner. Always run the server.

### Configuration

The server reads these environment variables:

| Variable | Meaning |
|---|---|
| `PT_ENV` | `development`, `test` or `production`. If unset, the server starts in **development**. |
| `PT_PORT` | Port to listen on. `0` or unset picks a free port. |
| `PT_ORIGIN` | Address of the running app, used for the "Open Pantry Timer" link in reminders sent by `scripts/remind.js`. Without it (and without `PT_PORT`) that line is left out. |
| `PT_DB_PATH` | SQLite database file. Default `.data/pantry-timer.db`, relative to the working directory. |
| `PT_OUTBOX_PATH` | Outbox file for "sent" email. Default `.data/outbox.jsonl`. |
| `PT_NOW` | Fixes the server clock (ISO instant with a time zone). Allowed only with `PT_ENV=test`. |
| `PT_SCHEDULER` | `off` disables the in-process scheduler (`on` enables it in test mode). |
| `PT_BILLING_PROVIDER` | Must be `stub` (the only provider in this build). |
| `PT_BILLING_WEBHOOK_SECRET` | Required in production, 32 characters or more. Generated automatically in other modes. |
| `PT_STUBS_ACK` | Must be `local-only` in production, to acknowledge that payments and email are stubs. |
| `PT_LOOKUP` | `on` (default) or `off`. `off` stops every product-name lookup in any mode: no outside request, the name cache is neither read nor written, and the person types the name. Any other value stops start-up. |
| `PT_LOOKUP_BASE_URL` | Tests only. Honoured only with `PT_ENV=test`, and it must be `http://127.0.0.1:<port>` (a local stand-in for Open Food Facts). In development and production it is ignored and one warning is logged at start. |

**Warning.** Without `PT_ENV`, the server runs in development mode. Development mode exposes
`/dev/api/outbox`, which lists every mailed token without a session.
Never expose a development server beyond localhost. Production mode refuses to start unless
`PT_BILLING_WEBHOOK_SECRET` and `PT_STUBS_ACK=local-only` are set.

Reminders can also be run once by hand:

```sh
node scripts/remind.js            # forced run: no 08:00 gate, no dedupe
node scripts/remind.js --scheduled  # applies the 08:00 gate and once-per-day dedupe
```

## The look

Every page uses one look ("look A", approved for the second SaaS run, issue 1). It is data, not hand-written CSS:

- `design/tokens.json` is the director's token file (colours, type, spacing, corners, shadow). Do not edit it here.
- `design/tokens.proposed.json` holds the values measured from the reference site and not yet approved by the director.
- `npm run build:tokens` regenerates `public/tokens.css` from the two files. A test fails if it is out of date.
- `public/app.css` may only use those tokens: no raw colours, no pixel sizes (except the 600 and 768 px breakpoints), no other shadows.
- The font is Inter, served from `public/fonts/` (Latin subsets of three weights, with the licence file). Nothing loads from another site.
- The look is light only. A device set to dark mode still gets the light pages.

The pages the look was approved on, with screenshots and the review and QA reports, are in `docs/product/pantry-timer-saas-2/`.

## Barcode scanner

Added in 0.3.0 (issue #2). It fills in a product's name from its barcode; you still type the expiry date,
because barcodes do not hold one. Nothing is added until you press "Add item".

### How to use it

1. On the list (`/app`), choose "Scan a barcode". This opens `/app/scan`.
2. Either type the number under "Type the number" and press "Look up" (or Enter), or press "Start camera"
   and hold the barcode in front of the camera. EAN-13, EAN-8 and UPC-A (12 digits) are read; spaces and
   dashes in a typed number are ignored.
3. Under "Check and add", check the name (fill it in if the lookup found nothing), enter the expiry date and
   press "Add item". "Undo" in the message after adding removes the item again.

Typing the number always works, also with a keyboard or screen reader alone, and also when the camera or
the lookup is unavailable. A name already on your list gets a warning but can still be added. The plan
limits and read-only members work as on `/app`.

### Camera

- Browsers allow the camera only on HTTPS, `127.0.0.1` or `localhost`. The app listens on `127.0.0.1`
  only, so in this build the camera works only in a browser on the same computer as the server (a
  laptop or desktop webcam). Phones on your network cannot reach the server, and could not use the
  camera over plain HTTP even if they could.
- The camera is asked for only after "Start camera", and it is switched off after a read, on "Stop
  camera", when you leave the page or switch tabs, and on any error.
- **No camera picture leaves the device.** Frames are decoded in the browser; only the barcode number is
  sent, and only to Pantry Timer's own server. The scan page talks to its own origin only.
- The camera and WebAssembly are allowed on `/app/scan` only (its own `Content-Security-Policy` and
  `Permissions-Policy`); every other page keeps `camera=()`.

### The vendored decoder (the only third-party code)

When the browser has no built-in `BarcodeDetector` that reads EAN-13, the page loads a decoder that is
committed to this repository and served by our own server, never from a CDN. It loads only after "Start
camera". It is the only third-party code the app runs (Playwright and axe are test tools only); it is not an npm dependency.

| File | Package and version | Licence | Size | sha256 |
|---|---|---|---|---|
| `vendor/barcode-detector-3.2.5/ponyfill.js` | barcode-detector 3.2.5 (`dist/iife/ponyfill.js`) | MIT (`vendor/barcode-detector-3.2.5/LICENSE`) | 44,635 bytes | `0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c` |
| `vendor/zxing-wasm-3.1.8/zxing_reader.wasm` | zxing-wasm 3.1.8 (`dist/reader/zxing_reader.wasm`) | MIT (`vendor/zxing-wasm-3.1.8/LICENSE`); the compiled zxing-cpp (commit `f66b8ab4909e2ce33a1dc68add372e8d2ef99007`) is Apache-2.0 (`vendor/zxing-wasm-3.1.8/LICENSE.zxing-cpp`) | 946,307 bytes | `8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d` |

- The script tag carries Subresource Integrity (`sha256-DfA172izYuef8tui9wg03wdeuR44sPT1yWLfeleuqmw=`).
  `tests/vendor.test.js` fails if a byte, size or licence file changes.
- The notices (npm tarball integrity, files, the three licence texts) are in `vendor/THIRD-PARTY-NOTICES.txt`.
  The server also serves it at `/vendor/THIRD-PARTY-NOTICES.txt`; no page links to it (a dark-run default,
  open for the owner).
- Upgrading means replacing the files, the hashes in `tests/vendor.test.js`, the SRI constant in
  `src/client/scan/detector.js` and the notices in one reviewed commit.

### Product names: Open Food Facts

- The server (never the browser) asks `https://world.openfoodfacts.org` for the product name. It sends only
  the barcode number, with the User-Agent `PantryTimer/0.3 (local prototype)` and no personal data.
- Data source: [Open Food Facts](https://world.openfoodfacts.org), a volunteer database under the Open
  Database License (ODbL); its contents under the Database Contents License. The scan page always shows
  "Product data from Open Food Facts". Names can be missing, wrong or junk, so you always check the name.
- Names are kept in one cache shared by all households in the database table `product_names`: found names
  for 30 days, "not found" for 1 day, failures not at all, at most 10,000 rows.
- The answer has no cache field, but a cached code is answered noticeably faster, and while lookups to Open
  Food Facts are paused (cool-down or no budget left) a cached code still answers while a new one fails. So one
  household can tell that some account on this server looked up the same code recently. Accepted risk; the owner
  is asked to confirm it again.
- Limits: 20 lookups per person and 40 per household per minute; to Open Food Facts at most about 1 a
  second (bursts of 5, 4 at a time), with a pause after it answers 429 or 503 or fails three times in a row.
- **Kill switch:** start the server with `PT_LOOKUP=off` to stop all lookups. The page still works; every
  lookup then says it could not look up the number (it does not say lookups are switched off), and the
  person types the name. Existing cache rows stay until deleted.
- To forget names, stop the server and delete rows from `product_names` in `.data/pantry-timer.db` (the
  `code` is the 13-digit number, or 8 digits; a 12-digit UPC-A is stored with a leading 0), for example all rows:

  ```sh
  node --disable-warning=ExperimentalWarning -e "new (require('node:sqlite').DatabaseSync)('.data/pantry-timer.db').exec('DELETE FROM product_names')"
  ```

- `PT_LOOKUP_BASE_URL` exists for tests only (see Configuration). Tests never contact the internet: they use a
  local stand-in on 127.0.0.1.

## Run the tests

```sh
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install   # the Playwright download is only needed for tests
npm test                    # unit and server tests: tests/**/*.test.js (Node test runner)
npm run test:coverage       # the same tests with coverage thresholds (lines 80%, branches 70%, functions 80%)
npm run test:acceptance     # change 1 and change 2 browser journeys: acceptance/change-*/*.test.js; needs Chromium
node --test --test-concurrency=1 acceptance/saas-2/*.test.js   # the look, on the running server; needs Chromium
npm run test:acceptance:base  # base 0.1.0 journeys; passes only against the tag base-0.1.0
```

Acceptance tests need Chromium. Playwright finds it through `PLAYWRIGHT_BROWSERS_PATH`; set it to
the folder that holds the browser if it is not in Playwright's default location. The live-camera check
(AC-J27b) also needs `ffmpeg`; without it, it skips with a printed reason, which counts as "not verified".

`npm run test:holdout` runs a hidden test suite kept in `.holdout-hidden/`. That folder is in `.gitignore`
and is not part of the repository, so in a normal clone the command has nothing to run.

## What is not included

- Real payments, card capture or invoices.
- Real email delivery, or any email provider.
- A domain, hosting, or TLS.
- An approved privacy statement or terms of service.
- Backups, monitoring, or a secret manager.
- Social sign-in, two-factor sign-in, or mobile apps.
- Camera scanning on phones (needs hosting with HTTPS), an expiry date read from the barcode, quantities,
  brands, product photos, storing the barcode on an item, or a paid product database.
- A link to the third-party notices from any page (the file is served at `/vendor/THIRD-PARTY-NOTICES.txt`).

## Known limits

- A second open tab or device sees changes by polling every 10 s, not live.
- Without a display name the email is used as the name (and in the household name).
- Static files are sent with no-store and no compression.
- Dates follow the browser locale, so the format depends on browser settings.
- Copy, prices and plan limits are placeholders and unapproved.
- During a pending Undo, the item counter can show rows the server still counts.
- No dark look: the pages stay light whatever the device setting.
- The server sends `Cache-Control: no-store` on everything, so the stylesheets and the three font files (about 150 KB) are fetched again on every page. No compression either. Fine on 127.0.0.1; a launch decision.
- The page header has one account menu; the approved pictures also show settings tabs and header buttons that were not built.
- Scanning with a camera works on a laptop or desktop webcam only: phones cannot reach a server on 127.0.0.1, and cameras need HTTPS or localhost.
- To forget a wrong product name, delete its row from the `product_names` table (or all rows) in `.data/pantry-timer.db`.
- Live decoding from a moving camera stream is proven only with Chromium's fake camera. Real phones, real
  webcams and iOS Safari are not verified.
- Open Food Facts publishes no rate limit we could verify, and its names can be wrong or junk.
- Whether the shared name cache is acceptable under Open Food Facts' share-alike licence (ODbL) is a legal
  question for the owner and is still OPEN. Until it is answered, `PT_LOOKUP=off` stops all lookups.
- Behind an HTTP proxy (as in the build sandbox) the server's lookups fail and the person types the name.
- In a looked-up name, tabs and line breaks are removed before spaces are collapsed, so "Peanut" + tab + "noodles"
  becomes "Peanutnoodles". Low severity, kept as specified.
- With `PT_LOOKUP=off`, the page says the lookup failed rather than that lookups are switched off.

## Before a real launch

- Payment provider, with real prices and tax handling.
- Email provider and a sending domain.
- Hosting and TLS.
- Legal text approved by the owner (terms, privacy, data-protection notices).
- Backups and monitoring.
- Secrets in a secret manager, not environment files.
- Security sign-off.
- Owner decisions on the limits above, including the legal answer on the shared product-name cache.

## Project notes

- Base app (0.1.0, single-page, browser-only) is tagged `base-0.1.0`.
- Change record and decisions: `docs/product/pantry-timer/changes/1/` (accounts and households, 0.2.0)
  and `docs/product/pantry-timer/changes/2/` (barcode scanner, 0.3.0).
- Release notes: `CHANGELOG.md`.
