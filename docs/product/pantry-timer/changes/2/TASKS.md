# TASKS change 2: barcode scanner (planner run, dark run; tickets in tickets.json)

| Tickets (R = design.md rule) | |
|---|---|
| T1 vendor/ files, VENDOR_FILES, wasm/txt types, hash test, acceptance+holdout globs (R117,33,37) S | T2 /app/scan page entry, scan-only CSP + Permissions-Policy, safeNextPath, **plus the /app link 'Scan a barcode' (R126; moved here from T11 so AC-J27b can click to the page)** (R118,126,127) S |
| **T3 VERTICAL SLICE**: barcode.js, detector, camera, scan-loop, minimal page; live fake camera decoded under real headers (R104,119-121; AC-J27b.1) L | T4 PT_LOOKUP, PT_LOOKUP_BASE_URL seam, monotonicMs (R114,115) S |
| T5 off-client + name cleaning (R107-109) M | T6 migration 3, product_names repo, purge + 10,000 cap (R110) M |
| T7 limiters, upstream budget, in-flight de-dup, cool-down (R111-113) M | T8 lookup service + POST /api/lookup, writerOf, order, kill switch, tick (R104-106,110,114) M |
| T9 lookup logging, no barcodes (R116) S | T10 submitItem extraction to src/client/add-item.js, /app unchanged (R72,124; ADR-0016) M |
| T11 scan page DOM, SCAN copy, S1, /app link, typed path, lookup-client, scan-view (R122,123,126,128) L | T12 check and add, duplicates, limits/read-only, poller, 401 (R124) M |
| T13 camera UI states, leave-stops, S2 (R119-123) M | T14 Undo after a scanned add (R125) M |
| T15 README/CHANGELOG, 0.3.0, frozen-module check, AC-J38 hardening (R128,33,101) S | |

All 15 tickets afk. No hitl: every value is fixed by design.md, ux.md or a logged dark-run default; the open ODbL legal question is the owner's and no ticket waits on it (PT_LOOKUP=off is the stop button). Real phones are out of scope (127.0.0.1 only).

## Test packages (authors are never the builders; hidden tests never shown to builders)

| Pkg | Author writes | Location | When |
|---|---|---|---|
| H0 | helpers.js (wraps change-1 helpers: startApp with fixture, fakeCamera, denyCamera, busyCamera, noCameraDevice, noMediaDevices, nativeDetector, toScan, allStopped), ean-draw.js, **tests/fixtures/off-fixture.js** (design.md Testability table), ac2-j27b-real-camera-pipeline.test.js (test 1 decode, test 2 Found) | acceptance/change-2/, tests/fixtures/ | first, before R1 |
| A1 | ac2-j24-reach-scan, ac2-j25-typed-number, ac2-j26-native-detector, ac2-j27-vendored-decoder, ac2-j28-camera-problems, ac2-j29-found-add, ac2-j30-unknown, ac2-j31-lookup-failed | acceptance/change-2/ | after the R1 go/no-go, before R5 |
| A2 | ac2-j32-rate-limited, ac2-j33-duplicate, ac2-j34-plan-limit, ac2-j35-read-only, ac2-j36-undo-after-add, ac2-j37-camera-stops, ac2-j38-privacy-axe-width | acceptance/change-2/ | same time as A1 |
| HD | hd-*: lookup API order and codes, validation, upstream mapping via fixture, cache TTL/purge/cap, limiters, de-dup, kill switch, seam config, log redaction, migration on a change-1 db | .holdout-hidden/change-2/ (gitignored) | same time as A1, before R2 |
| HE | he-*: scan headers both ways, vendor 404/traversal/HEAD, other pages' CSP unchanged, /app add path regression, safeNextPath, scan page state edge cases, Undo-after-add edges | .holdout-hidden/change-2/ | same time as A1, before R4 |

Conventions as change-1 test-notes.md: `ac2-jNN-<slug>` names (change 1 already owns ac-j24..ac-j27); import only acceptance/change-2/helpers.js (which imports ../change-1/helpers.js); every expected value cites ux.md or design.md; roles and ux.md text, Testability ids only as fallback; fixture and helpers read-only for builders. Builders write unit tests in tests/ test-first. LEAD confirms each package RED for the right reason before the run that needs it.

## Builder runs (one foreground run each; "done" = listed checks green + verification list green)

| Run | Tickets | Done when |
|---|---|---|
| R1 | T1, T2, T3 | AC-J27b test 1 + control; vendor, scan-headers, barcode, detector, camera, scan-loop unit tests. **Go/no-go**: if R1-R3 (design.md) fail, stop; LEAD logs the fallback (native detector + typed number only, vendored path cut) as a scope change for the owner, not a silent workaround |
| R2 | T4, T5, T6 | config, clock, lookup-name, off-client, product-names unit tests; HD files for those areas |
| R3 | T7, T8, T9 | lookup-budget, lookup-service, lookup-api, lookup-logs; all HD green |
| R4 | T10 alone | add-item.test.js; full change-1 acceptance + change-1 hidden with the same counts as the baseline LEAD records before the run; HE /app regression file |
| R5 | T11 | AC-J24, J25, J30, J31, J32 |
| R6 | T12 | AC-J29, J33, J34, J35 |
| R7 | T13, T14 | AC-J26, J27, J27b test 2, J28, J36, J37 |
| R8 | T15 | AC-J38; every suite; all HE green |

Order: H0 -> R1 (go/no-go) -> A1, A2, HD, HE in parallel -> R2 -> R3 -> R4 -> R5 -> R6 -> R7 -> R8. R4 has no dependency on R2/R3 and may move earlier; it stays a run of its own so a change-1 regression has one cause.

## LEAD verification after every run

1. `npm test`
2. `npm run test:coverage` (floors 80/70/80; src/client/scan and add-item.js are covered)
3. `npm run test:acceptance` (glob acceptance/change-*/: change 1 + change 2; RED only for checks of later runs)
4. `npm run test:holdout` (change 1 + .holdout-hidden/change-2/)
5. `git diff --exit-code f176b26 -- src/dates.js src/status.js src/items.js src/storage.js` (tag base-0.1.0 is not in this clone; safety.test.js covers it when present)
6. `node --test tests/vendor.test.js` and `sha256sum vendor/barcode-detector-3.2.5/ponyfill.js vendor/zxing-wasm-3.1.8/zxing_reader.wasm` (0df035ef...aeaa6c, 8451d7fe...188f3d)
7. `git diff --name-only <run start> -- acceptance/ tests/fixtures/` is empty (builder touched no test-author files); `node -e "process.exit(Number('dependencies' in require('./package.json')))"` (Number: Node 22 rejects a boolean exit code; also asserted in tests/safety.test.js)

## Plan risks

1. **The slice fails** (wasm under 'wasm-unsafe-eval', prepareZXingModule option names, fake-device Y4M not decoding). It is first on purpose; the fallback cuts the vendored path, which reopens an owner decision (ADR-0008), so it is logged, not decided.
2. **submitItem extraction breaks /app** (R5): app.js is outside coverage and only suites prove it; isolated run R4 with a recorded baseline.
3. **Slow and flaky browser runs**: ~60 new browser checks at concurrency 1 on top of 94, a real-time upstream budget beside a pinned clock (C12), 5 s fixture delays, axe in 14 state/theme pairs. Also: vendor tarballs need the npm registry; ffmpeg missing turns AC-J27b into a skip ("not verified").

## Cut first if budget runs short

1. HE scope down to headers, vendor serving and /app regression. 2. AC-J38 axe matrix to light mode, Idle and Found only. 3. T13 polish: Rule S2 scroll, 30 s hint, return-line text (keep every stop-on-leave, it is privacy). Never cut: the slice, own-origin and privacy checks, frozen modules, change-1 regression, server limits and budget.
