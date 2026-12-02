# Changelog

## 0.3.0 - 2026-12-01

The second SaaS run (issue 1): every page of the product now uses the approved "look A". Behaviour,
wording and the API are unchanged.

### Changed

- All 20 pages and the markup the scripts build are restyled: cream page, near-black text, black pill buttons,
  white cards with 28 px corners and a soft shadow, muted grey secondary text, a small pink-to-red mark
  beside the name, blue "Eat first" pills.
- The members list is a table from 600 px up and a card list below (it was 900 px).
- Dialogs now fit and scroll on very small or zoomed screens.
- The Undo toast stays at the bottom of the screen on long lists.
- The look is light only. Dark mode support is removed (owner choice at the spec gate).
- The content-security policy now allows fonts from the site's own origin (`font-src 'self'`); nothing else changed.

### Added

- Design tokens in `design/`, a generator `npm run build:tokens` and the generated `public/tokens.css`.
- Inter, self-hosted in `public/fonts/` with its licence, preloaded on every page.
- Tests: `tests/look-tokens.test.js`, `acceptance/saas-2/ac-look-pages.test.js`; the look and static-file tests in
  `tests/safety.test.js`, `tests/http-units.test.js` and `tests/server.test.js` were amended for the new look.
- Records for the run in `docs/product/pantry-timer-saas-2/`: brief, UX notes, design, decisions, reviews, QA.

### Known

- Escalated to the owner and not changed: no dark look, no caching or compression, visual order of two banners,
  settings navigation shown in the approved pictures but not built, and the focus-to-heading rule on navigation.
  See `docs/product/pantry-timer-saas-2/reviews.md` and `qa.md`.
- The gate for this run skipped `accepted` (dark run); it was never approved.

Barcode scanner (issue #2): scan a product's barcode or type its number, and the name is filled in. You still
type the expiry date and press "Add item". The app still runs only on your own machine.

### Added

- A "Scan a barcode" page at `/app/scan`, linked from the list. Typing the number (EAN-13, EAN-8 or UPC-A)
  always works; "Start camera" reads the barcode with the camera where the browser allows it.
- Product names from Open Food Facts (world.openfoodfacts.org, data under the Open Database License), looked
  up by our server through a new `POST /api/lookup`. No camera picture leaves the device: only the barcode
  number is sent, with the User-Agent
  `PantryTimer/0.3 (local prototype)`. The page always shows "Product data from Open Food Facts".
- A shared name cache, the new table `product_names` (migration 3): found names for 30 days, "not found" for
  1 day, failures not kept, at most 10,000 rows. To forget a wrong name, delete its row (or all rows) from
  `product_names` in `.data/pantry-timer.db`.
- Limits: 20 lookups per person and 40 per household per minute; to Open Food Facts about 1 a second with
  bursts of 5, at most 4 at a time, and a pause after 429 or 503 answers or three failures in a row.
- `PT_LOOKUP=off` stops all lookups (no outside request, cache not read or written); the person types the name.
  `PT_LOOKUP_BASE_URL` points the server at a local stand-in, in test mode only.
- The first third-party code: a browser barcode decoder committed in `vendor/` (barcode-detector 3.2.5 and
  zxing-wasm 3.1.8, MIT; the WebAssembly part includes zxing-cpp, Apache-2.0), served from our own server,
  loaded only after "Start camera" when the browser has no built-in detector, pinned by sha256 and
  Subresource Integrity. Notices in `vendor/THIRD-PARTY-NOTICES.txt`, also served at
  `/vendor/THIRD-PARTY-NOTICES.txt` and linked from no page. Still no npm runtime dependencies.
- After an add on the scan page, "Undo" removes the item again. A name already on the list gets a warning
  but can still be added. Plan limits and read-only members work as on `/app`.

### Changed

- `/app/scan` alone may use the camera and WebAssembly (its own Content-Security-Policy with
  `'wasm-unsafe-eval'` and `Permissions-Policy: camera=(self)`). Every other response keeps the 0.2.0 headers.
- The sign-in `next` address accepts `/app/scan`.
- The add path of `/app` moved into a shared module; `/app` behaves as before.
- `package.json` version is now 0.3.0 (it still said 0.1.0 in 0.2.0), matching the lookup User-Agent.
- `npm run test:acceptance` runs change 1 and change 2 journeys (`acceptance/change-*/`).
- The four base modules (`src/dates.js`, `src/status.js`, `src/items.js`, `src/storage.js`) are unchanged.

### Not done

- No expiry date from the barcode; no quantities, brands, photos or stored barcodes on items; no paid
  product database.
- No camera scanning on phones: the camera needs HTTPS or localhost, and the app listens on 127.0.0.1 only.
- No link to the third-party notices from any page.
- No on-screen text saying lookups are switched off: with `PT_LOOKUP=off` the page says the lookup failed.

### Known limits

- Scanning with a camera works on a laptop or desktop webcam only: phones cannot reach a server on 127.0.0.1, and cameras need HTTPS or localhost.
- To forget a wrong product name, delete its row from the `product_names` table (or all rows) in `.data/pantry-timer.db`.
- Live decoding is proven only with Chromium's fake camera; real phones, real webcams and iOS Safari are not verified.
- Open Food Facts publishes no rate limit we could verify, and its names can be wrong or junk.
- Whether the shared name cache is acceptable under the ODbL (share-alike) is a legal question for the owner
  and is still OPEN. `PT_LOOKUP=off` stops all lookups until it is answered.
- Behind an HTTP proxy the server's lookups fail and the person types the name.
- Tabs and line breaks in a looked-up name are removed before spaces are collapsed ("Peanut" + tab +
  "noodles" becomes "Peanutnoodles").
- The wording and the limits are drafts, not yet approved by the owner.

## 0.2.0 - 2026-12-01

Pantry Timer becomes a local SaaS prototype: a shared household pantry list with accounts. It runs
on your own machine. Payments, email and hosting are stubs; nothing is deployed, charged or sent.

### Changed

- The list is stored on the server in a local SQLite database instead of only in the browser.
- Removing an item now has a visible Undo for 8 seconds. The 0.1.0 "no undo" limit is retired.
- Start the app with `node scripts/serve.js` and open the printed `127.0.0.1` address.
  Opening the page from `file://` does not work.

### Added

- Accounts: sign-up, sign-in, password change and reset, with email and password only.
- Sessions in an httpOnly cookie, lasting 30 days.
- Households: one household per user, invites by code or link, and member roles.
- Sync: other open tabs and devices see changes by polling every 10 seconds.
- Plans and limits, enforced by the server:
  - Free: 1 member, up to 30 items, no email reminders, export allowed.
  - Household: up to 6 members, up to 1,000 items, daily email reminders, a custom "eat first" window.
  - Prices are placeholders. Checkout is a TEST MODE stub: no card, no charge.
- Reminders at 08:00 in each member's time zone, written to a local outbox file (`/dev/outbox`).
- Export of household data, and account deletion (ownership passes to the oldest member).
- Legal pages (terms, privacy): drafts, not approved.
- Command-line reminder run: `scripts/remind.js`.
- Configuration through `PT_*` environment variables. Production mode refuses to start without a
  webhook secret and `PT_STUBS_ACK=local-only`.

### Known limits

- Other open tabs and devices update by polling every 10 seconds, not live.
- The "You joined" notice is not announced to screen readers.
- The password change form has no attempt limit on the current password.
- Dates follow the browser locale.
- Copy, prices and plan limits are placeholders and not approved by the owner.
- During a pending Undo, the item counter can show rows the server still counts.
- Reminder emails list no dates and no link back to the app.
- Rate-limit and unsubscribe-token storage is not cleaned up yet.
- Development mode (no `PT_ENV`) exposes every mailed token at `/dev/api/outbox`. Keep it on localhost.

## 0.1.0 - 2026-11-30

First version of Pantry Timer.

### Included

- Add an item with a name (up to 100 characters) and an expiry date.
- One list sorted by expiry date, soonest first. Expired items sit at the top and are labelled "Expired".
- Time left in plain words, for example "expires today", "1 day left" or "expired 2 days ago".
- Items expiring within 3 days, and expired items, are marked "Eat first".
- Remove an item. When the list is empty, the empty-state message returns.
- Missing name or date is refused with a message naming the field.
- The list is saved in this browser (`localStorage`) and is still there after a reload.
- A notice on the page that the list is stored only in this browser.
- Works at phone width and with the keyboard alone.

### Known limits

- A second open tab does not update live.
- Dates use the browser's locale.
- Removing an item has no undo.
- The on-screen wording has not been approved by the owner.
