# Spec-approved page: barcode scanner (change 2, issue #2)

Written for the owner. Nothing is built yet. Please read it, answer the five questions at the end, and add the `spec-approved` label to issue #2 only if you are happy. Full detail: `design.md` (rules 104 to 128), `ux.md`, and ADR 0008 to 0018 in this folder.

## Problem and who it is for

Typing the name of every tin and packet is slow, so people skip it and the list goes out of date. You asked: "add a barcode scanner to scan the product and auto add it to the list." The people are the households already using Pantry Timer, mostly on a phone in the kitchen.

## Not building

- No expiry date from the barcode: barcodes do not hold one. The person still types the date, and nothing is added without it.
- No quantity, no categories, no brands, no product photos.
- No storing the barcode on the item (duplicates are found by name).
- No paid product database.
- No real phone testing, no hosting, no HTTPS: the app still runs on 127.0.0.1 only (see "What we're unsure about").
- Payments (change 3) are a separate request and are not touched here.

## The real choices

1. **Name source: Open Food Facts, looked up by our server, never by the browser.** Free and open, but coverage is partial and the names are written by volunteers, so the person always checks the name before saving. Alternatives: a local cache only (almost never knows a new product) or a paid database (spend and keys). You chose this one.
2. **A saved cache of names, shared by all households.** Found names are kept 30 days, "not found" for 1 day, failures not at all, at most 10,000 names. It makes repeat scans instant and spares the free service. Whether this cache falls under the database's share-alike licence is a legal question for you (question 1).
3. **A scanner library we copy into the project ("vendored").** Used only when the browser has no built-in scanner (for example iPhone Safari). It adds about 45 KB of script plus a 0.95 MB scanning file that loads only when needed, served from our own server, never from the internet. It is the first outside code in the app, replacing the "no extra libraries" rule for this one library. A test will fail if either file changes.
4. **Only the barcode number leaves the phone.** No camera picture is sent or stored. The server sends the free service only the number, with the app name `PantryTimer/0.3 (local prototype)` and no personal contact.
5. **Layout B, "number first".** Typing the number is the main path (it always works, also for screen-reader and keyboard users); the camera is a clearly visible second button. While a result is open, "Add item" is the only filled button. The camera button is always a full-width outline and the page scrolls to show the picture when the camera starts (both approved by you).
6. **Limits:** per person 20 lookups a minute, per household 40, and the shared upstream budget about 1 a second with bursts of 5. These numbers are proposals (question 2).
7. **Safety fixes found while reading the real code.** Today every page tells the browser the camera is forbidden, and the security policy would also block the scanner file. The design allows the camera and the scanner on the scan page only, and nothing else changes. A switch `PT_LOOKUP=off` stops all outside lookups.
8. **Stack:** the same plain Node server and SQLite. One new database table (migration 3), one new route `POST /api/lookup`, one new page `/app/scan`. The four base rule files (dates, status, items, storage) stay byte-for-byte identical, and a test checks it.

## Screens

The new page is `/app/scan`, reached from a "Scan a barcode" link on the main list, in layout B. Pictures: `screens/scan-b-number-first-*.png` (phone and desktop, light and dark); the chosen look and wording are in `design-approved-page.md` and `ux.md` (30 on-screen lines, 6 changed for layout B). The camera picture in those mocks is only a drawing.

## Done means

- From the list I click "Scan a barcode", type 5449000000996, press "Look up", and get "Coca-Cola Original" filled in, with focus on Expiry date. I enter a date, press "Add item", and it is on the list. Undo works.
- The same works with the camera when the browser can use one, and with the typed number when it cannot. Every camera problem (blocked, no camera, busy, scanner failed to load) tells me what to do and moves me to the number box.
- A product that is not found, a lookup that fails, the free service being busy, or too many lookups each show a clear message and let me type the name myself.
- A name already on my list gets a warning but I can still add it.
- The Free limit (30 items) and read-only members behave as before: a full Free list hides the scan sections, and a read-only member cannot look up or add.
- The camera switches off when I leave the page. No camera picture is ever sent anywhere; the browser sends nothing to another website (only our server talks to Open Food Facts).
- It works at phone width and by keyboard only, with no accessibility violations found by the automated check in the states listed in `ux.md`.
- Nothing from change 1 breaks: the existing 659 unit tests and 94 browser tests still pass.

## What we're unsure about

- **Phones.** The camera needs HTTPS or 127.0.0.1. The app runs only on 127.0.0.1, so a phone on your Wi-Fi cannot use the camera in this build. Scanning from a phone needs hosting with HTTPS, which is a separate decision. We can test with a fake camera on a computer, but not a real phone.
- **Live decoding is not yet proven.** The spike read still pictures. Reading a moving camera stream, under the real security policy, is the biggest technical risk and will be the first thing built and tested.
- **Open Food Facts' own limit is not published** and its data can be wrong or junk. Our caching and limits are the protection, and the person always confirms the name.
- **Behind a proxy** (as in this test sandbox) our server's real lookups will fail and the person types the name. Tests use a local stand-in and never touch the internet.
- All the wording, limits and the 30-line copy table are drafts until you read the finished build.

## Who judges each layer

| Layer | Judged by | Why |
|---|---|---|
| problem | you (the owner) | you asked for it and chose the answers in `decisions.md` |
| impression | you | layout B, wording and the button rules are yours; automated checks measure scroll, size and contrast only |
| approach | you plus developer review | the architect wrote it from the real code; an independent security reviewer will read the lookup route, the cache and the headers |
| correctness | checks | unit, browser acceptance (fake camera and a stand-in lookup server) and hidden tests, re-run by the lead |
| craft | reviewers and a first-time-user walk | code, security, accessibility and performance reviewers, then someone who has not seen the tests clicks through |

## Questions only you can answer

1. **Legal:** is a shared cache of looked-up names under Open Food Facts' licence (ODbL, share-alike) acceptable? Is 30 days a fine keep time? Until you decide, the switch `PT_LOOKUP=off` stops lookups.
2. **Limits:** 20 a minute per person, 40 per household, and about 1 a second to the free service. OK, or other numbers?
3. **Version:** change `package.json` from 0.1.0 to 0.3.0 so the app name in the lookup matches?
4. **Notices:** the licence notices for the scanner are served at `/vendor/THIRD-PARTY-NOTICES.txt` but linked from no page. Enough, or add a link (new on-screen words)?
5. **Camera check:** the live-camera test needs the `ffmpeg` tool and prints a skip reason where it is missing. Accept that?
