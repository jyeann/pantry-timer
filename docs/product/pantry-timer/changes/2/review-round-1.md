# Review round 1: triage and binding amendments (change 2, dark run, 2026-12-01)

Reviewers (all read-only, none read the hidden tests): code-reviewer 0 CRITICAL / 0 HIGH / 6 MEDIUM / 6 LOW (162.0k tokens); spec-reviewer 0 / 0 / 2 MEDIUM / 5 LOW (223.9k); security-reviewer 0 / 0 / 0 MEDIUM / 11 LOW or info (187.6k); a11y-architect 0 CRITICAL / **2 HIGH** / 5 MEDIUM / 9 LOW (212.5k); performance-optimizer 0 / 0 / 1 MEDIUM / 6 LOW (~190k, hand-back did not report tokens). Open HIGH: a11y H1 and H2, so the gate is closed until they are fixed. This is fix round 1 of at most 3.

This file is BINDING for the test authors and the builder. Where it contradicts ux.md or design.md, this file wins; each contradiction is listed in "Amendments".

## Amendments (behaviour changes)

| ID | From | Change | Door |
|---|---|---|---|
| F1 | a11y H1, L2 | "Check and add" is NOT hidden by a lookup that starts while it is open (retry, new lookup, field error). It stays visible, `#result` gets aria-busy, focus stays where it is, and "Add item" is disabled while the lookup runs (aria-disabled, still focusable). A new lookup with DIFFERENT digits still clears Name and Expiry date when it starts (Rule 124). Replaces ux.md line 56 "Check and add hidden (... field errors, Looking up)" and ux.md:41 "hidden until a lookup ends" for the case where it was already open. It stays hidden while idle/camera states and before the first lookup. Never hide the focused element. | two-way |
| F2 | a11y H2 | While the decoder is loading but the camera stream is already on (preview shown), the button already reads "Stop camera" and pressing it stops the camera ("Camera off." announced), cancels the pending decoder wait and does not later start scanning. | two-way |
| F3 | a11y M1, spec M1, code #3 | "Undo" in the toast is an outline button (same look as "Start camera"), so "Add item" is the only filled button even while a toast is visible (Rule S1 holds in the common repeated workflow). If a newer lookup has started or Check and add is open when Undo is pressed, the DELETE is still sent and "Undone. <name> is not in your list." is announced, but the form is NOT refilled, the running lookup is NOT dropped and focus does not move; otherwise Undone behaves as today. | two-way |
| F4 | code #2 | A late Add answer (201) never drops a lookup the person started after pressing Add and never clears the Barcode number field they typed then; it announces Added, updates the counter, shows the toast, and leaves the new lookup alone. | two-way |
| F5 | code #1 | If `GET /api/me` fails (network), the typed path is never stuck: a lookup press shows the offline state (banner via the poller, "Try the lookup again") and `running` is reset; the poller starts anyway. | two-way |
| F6 | code #4, spec L2 | The "any link click stops the camera" listener ignores fragment-only links (`#main`, skip link), modified clicks (ctrl/meta/shift/alt or non-primary button) and `target=_blank`. | two-way |
| F7 | spec M2, a11y L1 | Build the decorative aiming frame from the approved B mock: `aria-hidden`, moving line off under `prefers-reduced-motion`. CSS/markup only. | two-way |
| F8 | a11y M2 | Offline: "Add item" keeps focusability and shows a visibly disabled look (aria-disabled="true" + `.add[aria-disabled]` style, click does nothing), with "Adding is paused..." in its aria-describedby. | two-way |
| F9 | a11y M3, spec L1 | Read-only on add: Name, Expiry date, Add item and Cancel are hidden; only the alert text stays in the form message area; focus h1. (Supersedes the R6 decision that kept the form visible.) | two-way |
| F10 | a11y M4, M5 | `#camera-msg` moves in the DOM to directly after the camera button (before the privacy line and the preview). The error states (denied, no camera, busy, decoder failed) and the 30 s hint scroll the message into view if it is below the viewport (`scrollIntoView({block:'nearest'})`, instant under reduced motion) WITHOUT moving focus. | two-way |
| F11 | a11y L4, L8 | Undo gets `aria-describedby="toast-text"`. A 403 `limit_items`/`limit_fair_use` refusal refreshes the counter (30 of 30 / 1,000). | two-way |
| F12 | spec L3 | The sign-in redirect on 401 from `GET /api/me` on open carries `&notice=session-ended` like every other 401. | two-way |
| F13 | code #11 | Native `getSupportedFormats()` is raced against the same 20 s load timeout and then falls back to the vendored decoder or Decoder failed. | two-way |
| F14 | code #9, perf #6 | The lookup limiters are purged once per tick. | two-way |
| S1 | security #1 | Upstream body: `code` must be a string equal to the padded key, otherwise failed/mismatch (a number, a missing `code` or any other type is mismatch). | two-way |
| S2 | security #2 | Upstream Content-Type check uses the same strict JSON-type test as `server/http/body.js` (`application/json` with optional parameters only; `application/json-evil` and `application/jsonp` are failed/type). | two-way |
| S3 | security #4 | Product names are made well-formed (`toWellFormed()`) before cleaning, so the first answer and the cached one are identical. | two-way |
| S4 | security #11 | At start the server checks the sha256 of both vendored files against the pinned values and refuses to start on a mismatch (exit 1, message names the file). | two-way |
| D1 | doc fixes | design.md line ~102 says package.json also changes its version; design.md's "the response carries no cache signal" is corrected: a cache hit is observably faster and, during a cool-down or empty budget, a hit answers 200 where a miss answers 503 (accepted risk, owner re-confirmation requested); README gets the same sentence. | two-way |

## Deferred, with the reason (not forgotten)

| From | Finding | Why deferred | Owner needed |
|---|---|---|---|
| perf #1 (MEDIUM) | Vendored files are `no-store`, uncompressed and fetched one after the other (~1 MB per scan-page visit without a native detector; 68 ms on loopback, about 5.3 s on slow 4G) | ADR-0014 chose no-store and the hidden vendor tests pin it; the server is 127.0.0.1-only today so loopback cost is irrelevant. Recommendation: when it is hosted, serve `/vendor/*` with `Cache-Control: public, max-age=31536000, immutable` (paths are versioned and the script has SRI), precompress with brotli, and start the wasm fetch together with the script (est. cold slow-4G 5.3 s to about 2 s, repeat visits about 0 B). | yes, at hosting time |
| security #3 | Names made only of invisible format characters (U+00AD, U+034F, U+3164, U+115F/1160, U+180E, U+2061-2064, tag characters) pass as "found" and look blank | Stripping all `\p{Cf}` would break emoji ZWJ sequences; the person reviews the name before saving; no XSS. A narrower list needs an amendment of Rule 109 and its hidden tests. LOW. | no, next change |
| security #5, #6 | 100-code-point cut can split a grapheme; EAN-8 and its zero-padded 13-digit form are two cache keys | cosmetic / duplicate cache row only, limiters unaffected | no |
| security #7, #8, perf #4 | Upstream budget is global (about 60 new codes a minute server-wide); unknown rows can evict found names at the 10,000 cap | single-household local prototype; documented | yes if multi-tenant |
| security #9 | Cross-household cache inference (hit 3 ms vs miss 156 ms; exact signal during cool-down) | accepted in ADR-0011, now stated truthfully (D1); re-confirmation requested | yes |
| security #10 | A 404 whose body never ends holds the in-flight slot for 3 s | matches Rule 108.2 | no |
| code #5, #6 | duplicated helpers between app.js and app-scan.js; app-scan.js is a 650-line closure (camera controller about 130 lines) | maintainability only; behaviour is under 56 acceptance and 72 hidden tests; extraction after this fix round so the fixes are not mixed with a refactor. TECH DEBT, first item for the next change | no |
| code #7, #8, #10, #12 | dead scanView outputs, cyclic import of LOOKUP constants, dead null-guards, focus decision leaking into the page | LOW | no |
| a11y L2 (rest), L3, L5, L6, L7, L9 | intro wording vs layout B, quiet-button border contrast (carried over from change 1), 175x20 inline upgrade link, alert text containing the button name, empty `.alert` display | LOW or owner wording; the quiet-button border is a change-1 token | intro wording: owner |
| perf #2, #3, #5, #7 | camera resolution constraints, scan-loop CPU, eviction index, unbundled modules | LOW, measured fine on desktop; phones unverified | no |
| spec L4 | public/privacy.html (draft, not approved) does not mention the camera, Open Food Facts or the name cache | legal text is the owner's; agents do not write it | yes (legal) |
| spec L5 | PT_LOOKUP=off shows "Could not look up ..." | ADR-0018, documented; wording choice | owner wording |

## How the fixes are made
1. Test authors first (not the builder): A1 and A2 update the acceptance tests that contradict the amendments (with AMEND lines, citing this file) and add RED tests for F1 to F13; HE does the same in the hidden client tests; HD adds RED tests for S1 to S4 and F14 where observable. Every new expected value cites this file or ux.md.
2. Then one builder run for all of it. Then LEAD re-runs everything and the review agents with open findings re-check (a11y for H1, H2, M1 to M5).

## LEAD decisions added after the test authors' questions (2026-12-01)
- F3 focus: when Undo is clicked with the mouse while a newer lookup is running or a newer Check and add is open, focus moves to "Expiry date" of the open Check and add, else to "Barcode number" (the clicked button disappears with the toast; focus never falls to body).
- F9: the "Barcode: <digits>" line is hidden together with Name, Expiry date, Add item and Cancel.
- F5: with only GET /api/me failing, the typed path shows the lookup-failed text and "Try the lookup again" at once; the offline banner appears when the poller fails too.
- F13: after the native check times out the vendored decoder may take a fresh load window; Decoder failed or a working scan are both acceptable, a stuck "Getting the scanner ready..." is not.
- F7: the aiming frame is the approved mock's `.aim` element, aria-hidden, with one animated line that has no animation under prefers-reduced-motion.
- F6 and F1 as written.
