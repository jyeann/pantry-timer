# Pantry Timer: spec

## Goal

A single static page where one person lists pantry items with expiry dates and sees, at a glance, what to eat first. No account, no server, no network after load; the list lives in this browser's `localStorage`. Source: `brief.md` (SC1 to SC12).

Hard requirements are in `ux.md` (journeys J1 to J11, copy table, AC-J1 to AC-J11). Where `design.md` and `ux.md` disagree, `ux.md` wins.

## Interface summary

See `design.md`, section **Interfaces** (types and function signatures) and **Rules 1 to 30**. In short:

- `src/dates.js`: `todayIso`, `parseIsoDate`, `isValidIsoDate`, `daysBetween`, `formatDate` (Rules 1, 2, 9, 24).
- `src/status.js`: `EAT_FIRST_DAYS`, `statusFor` (Rules 3 to 5).
- `src/items.js`: `normaliseName`, `validateInput`, `sortItems`, `addItem`, `removeItem`, `focusAfterRemove` (Rules 6 to 10, 12).
- `src/storage.js`: `parseStored`, `serialise`, `createStore(getStorage)` with `load`, `save`, `mutate` (Rules 14 to 19).
- `src/view.js`, `src/main.js`: DOM and wiring, `createApp({ now, getStorage, doc, locale })` (Rules 11 to 13, 20 to 27).
- `index.html`, `app.css`: page skeleton, CSP, Look B (Rules 22, 25, 27, 28, 30).
- Storage key `pantry-timer`, JSON `{"version":1,"nextId":N,"items":[...]}` (design.md Data).

## Acceptance criteria

Each SC maps to one ux.md journey and one acceptance file under `acceptance/` (node:test plus Playwright, Chromium from `/opt/pw-browsers`). Shared setup is `acceptance/helpers.js` (design.md Rule 29: fresh context, `en-US`, `Europe/London`, `page.clock.setFixedTime('2026-06-15T12:00:00+01:00')` before `goto`, never `clock.install`).

| SC | ux.md check | File |
|---|---|---|
| SC1 | AC-J1 First visit | `acceptance/ac-j01-first-visit.test.js` |
| SC2 | AC-J2 Add an item | `acceptance/ac-j02-add-item.test.js` |
| SC3 | AC-J3 Sorted list | `acceptance/ac-j03-sorted-list.test.js` |
| SC4 | AC-J4 Time left in words | `acceptance/ac-j04-time-left-words.test.js` |
| SC5 | AC-J5 Expired items | `acceptance/ac-j05-expired-items.test.js` |
| SC6 | AC-J6 Eat first marker | `acceptance/ac-j06-eat-first-marker.test.js` |
| SC7 | AC-J7 Remove an item (step 7 is manual: NVDA and VoiceOver) | `acceptance/ac-j07-remove-item.test.js` |
| SC8 | AC-J8 Missing name or date | `acceptance/ac-j08-missing-name-or-date.test.js` |
| SC9 | AC-J9 List survives reload | `acceptance/ac-j09-list-survives-reload.test.js` |
| SC10 | AC-J10 No network after load (lenient reading, decisions.md) | `acceptance/ac-j10-no-network-after-load.test.js` |
| SC11 | AC-J11 Phone width and keyboard only (reflow, text spacing via CSSOM per Rule 30, 44 px targets, keyboard walk, axe `wcag2a`/`wcag2aa`/`wcag22aa` light and dark, markup in name) | `acceptance/ac-j11-phone-width-keyboard.test.js` |
| SC12 | AC-J1 step 6 and AC-J9 step 4 (storage note) | `acceptance/ac-j01-first-visit.test.js`, `acceptance/ac-j09-list-survives-reload.test.js` |

Done means: every acceptance test passes, unit tests pass, coverage meets the floor, and the hidden holdout suite passes. Acceptance tests are read-only for the builder.

Unit tests beside the code (`tests/*.test.js`, written by the builder) follow design.md "Test notes": `dates`, `status`, `items`, `storage`, and the `safety` static scan.

## Out of scope

From `brief.md` "NOT building" and "Later": accounts, sync, server, analytics, barcode/OCR, recipes, quantities, categories, notifications, editing items, export/import, configurable eat-first window, PWA/offline, translations. Also not automated: whether "Removed <name>." is heard by NVDA and VoiceOver (ux.md J7 step 5, AC-J7 step 7), and the strict SC10 reading (open owner question).

## Verify commands

```
npm test                  # unit tests: node --test "tests/*.test.js"
npm run test:coverage     # unit tests with coverage floor on src/** (view.js and main.js excluded)
npm run test:acceptance   # AC-J1..AC-J11 in Chromium, one file at a time
npm run test:holdout      # hidden tests (run by the caller, not the builder)
```
