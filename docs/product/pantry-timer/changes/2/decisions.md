# Change run 2: barcode scanner (attended)

Issue: #2. Branch: change-2-barcode. Base: change-1-saas at f176b26.

Request (owner, verbatim): "add a barcode scanner to scan the product and auto add it to the list."

Size: change - new behaviour inside the approved product; no hard limit touched, one new outbound lookup host pending the owner's yes.
Door: two-way except the outbound host and any runtime dependency (decided in alignment).

## Owner decisions (typed by the owner)
- 2026-12-01: Change 1 accepted as the base, after the other session (change-1-saas) finished. Base commit f176b26. The original `accepted` gate of change 1 was skipped in a dark run; this decision stands in for it. Owner's words: "Wait for the other session to finish, then accept the base." The other session reported "change run 1 finished", no unpushed work.

## Baseline re-run by LEAD on f176b26 (2026-12-01)
- npm test: 659 tests, 658 pass, 0 fail, 1 skipped.
- npm run test:coverage: lines 99.47, branches 96.41, functions 97.68 (floors 80/70/80).
- npm run test:acceptance: 94 of 94 pass (Chromium).
- Hidden tests live outside the repository; not run here.

## Carried open from change 1 (not part of this change)
New on-screen copy awaiting owner approval; email shown as display name when none is set. Owner questions for a real launch (price, providers, hosting, legal) remain open.

## Gates
design-approved: not yet. spec-approved: not yet. accepted: not yet. Only the owner adds these labels.

## Token ledger
| step | agent | tokens |
|---|---|---|
| setup | lead (this session) | not reported by the harness |
| discover+ux | general-purpose agent acting as product-scoper and ux-designer, opus [phase:discover][phase:ux][class:judgement] | 150.0k |
| look | general-purpose agent acting as ux-designer, opus [phase:look][class:judgement] | 148.8k |
| design | general-purpose agent acting as architect, opus [phase:design][class:judgement]; wrote design.md and ADR 0009-0018 itself, nothing retyped | 315.5k |
| R1 build T1-T3 | general-purpose agent as builder, opus [phase:build][class:coding] | 290.0k |
| tests H0 | general-purpose agent as test author, opus [phase:plan][class:coding] | 221.0k |
| tests A1 | test author | 229.8k |
| tests A2 | test author | 288.0k |
| tests HD | test author (hidden) | 288.6k |
| tests HE | test author (hidden) | 266.0k |
| hidden-test independent check | general-purpose agent, opus [phase:plan][class:judgement] | 318.9k |
| hidden-test fixes HD / HE | resumed authors | 322.9k / 297.4k (cumulative per agent differences not separated) |
| R2 build T4-T6 | general-purpose agent as builder, opus [phase:build][class:coding] | 222.7k + 4.3k (report request) |
| R3 build T7-T9 | general-purpose agent as builder, opus [phase:build][class:coding] | 237.7k |
| R4 build T10 | general-purpose agent as builder, opus [phase:build][class:coding] | 130.3k |
| R5 build T11 | general-purpose agent as builder, opus [phase:build][class:coding] | 245.7k |
| R6 build T12 | general-purpose agent as builder, opus [phase:build][class:coding] | 234.6k |
| R7 build T13-T14 (+ pagehide follow-up) | general-purpose agent as builder, opus [phase:build][class:coding] | 210.0k + 8.9k |
| R8 build T15 | general-purpose agent as builder, opus [phase:build][class:coding] | 170.1k |
| review: code / spec / security / a11y / performance | general-purpose agents as reviewers, opus [phase:review][class:judgement] | 162.0k / 223.9k / 187.6k / 212.5k / 195.8k |
| R9 fix round 1 (builder) | general-purpose agent as builder, opus [phase:build][class:coding] | 277.7k |
| a11y re-check | resumed a11y reviewer | 250.0k (cumulative) |
| QA walk (first-time customer, read no tests) | general-purpose agent [phase:qa][class:judgement] | 183.5k |
| R10 fix round 2 (builder) | general-purpose agent as builder, opus [phase:build][class:coding] | 183.1k |
| round-2 test authors (A1, A2, HE; cumulative incl. earlier work) | resumed authors | A1 292.3k, A2 353.9k, HE 379.8k |
| QA retest | resumed QA agent | 207.0k (cumulative) |
| G9 test authors (A2, HE) + builder G9 | resumed | A2 357.7k, HE 390.3k, builder 194.4k (cumulative per agent) |
| ux amend for B | general-purpose agent acting as ux-designer, opus [phase:ux][class:judgement] | 150.4k |

## Alignment answers from the owner (attended, 2026-12-01)
| # | Question | Owner answer | Door |
|---|---|---|---|
| 1 | Where the product name comes from | Open food database looked up by the SERVER, with a local cache and manual fallback. New outbound host approved in principle; exact host, terms of use and rate limits are checked in the spike and reported before code depends on them | one-way (outbound host) |
| 2 | Expiry date | Scan fills the name and puts focus on Expiry date; the person types the date. Nothing is added without a date. No quantity, no categories | two-way |
| 3 | Camera support | Add a VENDORED decoding library as fallback when the native detector is missing. First runtime dependency, replaces ADR-0003's zero-dependency rule for this library. See adr/0008 | one-way |
| 4 | Privacy | Only the validated barcode number goes to our server; no camera images leave the device | one-way |
Note: the first ask of question 3 was not answered; the owner said "reset and re ask", it was asked again and answered as above.

## Open for the next steps
- Library and host are not chosen yet: spike first (real endpoint), then the owner sees the result.
- The workflow's named agents (product-scoper, ux-designer, a11y-architect, architect, planner, tdd-guide, security-reviewer, and so on) and the rules files are not present in this environment. Only general-purpose agents exist, so I use those, tagged by phase, and say so in the ledger.

## Spike (2026-12-01), reported to the owner, not yet confirmed
- Environment change (owner approved the prompt): host `world.openfoodfacts.org` added to the allowlist of the personal environment "Claude Setup". One-off for real-endpoint checks; tests use a local fixture server and never need it. The owner may remove it after the spike.
- Findings in spike.md. Proposed pair: Open Food Facts + barcode-detector 3.2.5 (zxing-wasm 3.1.8), vendored, wasm served from our own origin.
- Owner decisions open: (1) confirm the pair; (2) User-Agent contact string, generic by default; (3) attribution line on the scan screen (new on-screen string); (4) licence question whether a name cache counts as ODbL-derived: owner/legal call.
- Not verified: provider rate limit (not stated on the terms page), live camera decode, real phones (iOS Safari).

## Owner confirmation after the spike (2026-12-01)
| Decision | Owner answer | Door |
|---|---|---|
| Lookup host + decoder pair | Confirmed: Open Food Facts (world.openfoodfacts.org) and vendored barcode-detector 3.2.5 on zxing-wasm 3.1.8 | one-way |
| User-Agent contact | App name only, e.g. `PantryTimer/0.3 (local prototype)`; no personal contact. Add a real contact before any public launch | two-way |
Still open for later: attribution line wording (new on-screen string, owner approves at the design-approved gate); the legal question whether a name cache counts as ODbL-derived (owner/legal call, not decided by an agent); provider rate limit not stated, so the server rate-limits and caches itself.

## Discover and ux (2026-12-01)
brief.md and ux.md written by an agent (journeys J24-J38, checks AC-J24..AC-J38, 30 new strings). LEAD checked: the agent's correction of the spike fixture is right (8000000000003 fails the check digit; 8000000000002 passes), spike.md fixed. Defaults the agent chose without owner input (owner may change at the gate): stay on the scan page after an add; duplicates warn but never block; read-only member's lookup refused by the server (403); full Free list hides both scan sections; rate-limit numbers are proposals for the architect. Open questions are listed in ux.md.

## Look (2026-12-01)
Three layouts of /app/scan rendered (screens/, 12 screenshots, 375 and 1280, light and dark). Agent recommends C 'single sheet'; LEAD viewed C at 375 light and agrees it reads clearly. Agent-reported checks (not re-run by LEAD): no horizontal scroll at 320/375/1280, no external requests, controls >= 44 px, lowest contrast 11.91 (dark duplicate note) and 6.61 (privacy line, light). Owner page: design-approved-page.md. Gate: design-approved NOT set; waiting for the owner.

## Owner decision at the design gate (typed by the owner, 2026-12-01)
- Layout: option B, "number first" (typed number is the primary path, camera second). Owner's words: "I choose option b, and the button fix is approved. but follow uiux design".
- Button fix approved: while "Check and add" is open, the "Start camera" and "Look up" buttons show as outline (secondary) buttons so "Add item" is the one filled primary action.
- "Follow uiux design": read as: the screen must follow ux.md (amended for B), not the mock's improvisations. LEAD amends ux.md for B (heading order, "above"/"below" wording, DOM and focus order) and re-renders B; every string change is flagged for the owner.
- Gate status: the `design-approved` label is NOT yet on issue #2. Only the owner adds it. Strings, the visible-or-announced question and the other open questions are still awaiting the owner.

## Layout B amendment (2026-12-01)
ux.md amended for B, mock and 4 screenshots re-rendered, design-approved-page.md rewritten as the final B page. LEAD viewed the B screens and cropped the Found state: Look up and Start camera are outline, Add item is the only filled button (button fix confirmed).
Two UI decisions the agent ADDED beyond what the owner approved, flagged for the owner: Rule S1 (Start/Stop camera is always a full-width outline button with a 2 px blue border) and Rule S2 (when the camera starts the page scrolls just enough to show the whole preview). 6 of the 30 strings changed ('below' becomes 'above' in 5, headings swapped). Process finding: .gitignore excluded *.png, so the first gate comment pointed at screenshots the owner could not open on GitHub; fixed by force-adding the screenshots (3.7 MB) in this commit. Agent-reported mock checks (scroll, outside requests, 44 px, contrast) not re-run by LEAD. Unverified: phone keyboard covering the denied message (open question 13), real phones.

## Owner answers to the design-gate questions (typed by the owner, 2026-12-01)
Owner's words: "use the defaults, approve S1 and S2".
| # | Question | Answer (default) | Door |
|---|---|---|---|
| 1 | 'Camera on. Point it at a barcode.' | announced to screen readers only, not shown on screen | two-way |
| 2 | 'Open Food Facts' in the credit line | plain text, not a link | two-way |
| 3 | Duplicates | match by NAME; warn, never block; the barcode is not stored with items | two-way |
| 4 | Pale-yellow duplicate note | keep | two-way |
| 5 | Intro wording | keep 'Scan a product's barcode or type its number. We fill in the name; you add the expiry date.' | two-way |
| 6 | Choices made for the owner | accepted: stay on the scan page after an add; a full Free list hides both scan sections; a read-only member's lookup is refused by the server (403) | two-way |
| 7 | Rule S1 (camera button always full-width outline, 2 px blue) and Rule S2 (page scrolls to show the whole camera picture on start) | APPROVED | two-way |
| - | Layout B, the button fix, the 6 changed strings (headings swapped, 'below' to 'above' in 5) and the other 24 strings | taken as approved by 'use the defaults'; wording stays a draft until the owner reads the final build |  |
Gate: the `design-approved` label is still NOT on issue #2 (checked 2026-12-01). Only the owner adds it. Nothing past the look step starts until it is there.

## design-approved gate passed (2026-12-01)
The owner added `design-approved` to issue #2 (first to #1 by mistake; verified from the issue events on 2026-12-01 15:29:50 UTC, actor jyeann). No `verdict:` line was written by me.

## Design phase (2026-12-01)
design.md (538 lines, rules 104-128) and ADR 0009-0018 written by the architect agent. LEAD verified two of its 13 'conflicts found' directly in the code: server/http/security.js sends `Permissions-Policy: camera=()` on every response and its CSP has no 'wasm-unsafe-eval' (so, unamended, the camera and the decoder would both fail; the spike ran with no CSP). Not re-verified by LEAD: C3-C13, the cache and rate-limit numbers.
Owner questions open (from the architect): (1) legal: is the shared name cache (30 days, max 10,000 rows) ODbL-derived; is 30 days right; PT_LOOKUP=off is the stop button; (2) confirm limits: 20 per person and 40 per household per minute, upstream 1 per second with bursts of 5; (3) bump package.json to 0.3.0 to match the User-Agent; (4) third-party notices at /vendor/THIRD-PARTY-NOTICES.txt linked from no page: enough, or add a link (new on-screen text)?; (5) live-camera check skips with a printed reason where ffmpeg is missing: accept?
Riskiest assumptions: R1 Chromium compiles the wasm under our CSP with wasm-unsafe-eval (spike had no CSP); R2 video srcObject is not blocked by default-src 'none'; R3 the fake camera video decodes; R4 Open Food Facts keeps its shapes and tolerates 1 request per second; R5 moving add code out of app.js changes no change 1 behaviour; R6 Node fetch ignores a proxy (every real lookup fails behind one; tests use a fixture).
Size: XL as one PR (agent suggests 4 tickets). Door: two-way for code; the vendored files and host are one-way (ADR 0008).

## Spec step (2026-12-01)
spec-approved-page.md written by LEAD (seven sections, the real choices with alternatives, what we are unsure about, who judges each layer, five owner questions). Gate: `spec-approved` is NOT set; only the owner adds it. Nothing past this point (plan, tests, build) starts before it. Honesty notes carried into the page: phones cannot use the camera in this build (127.0.0.1 only); live-stream decoding under the real CSP is unproven; the provider rate limit is unpublished.

## Switch to dark run for change 2 (typed by the owner, 2026-12-01)
Owner's words: "change to dark run, go ahead with the plan".
- Scope: change 2 (CR-A, issue #2) only. Change 3 (payments) stays ATTENDED and blocked: payments, secrets, spend, legal, user data and deploy are hard limits and are never decided in a dark run.
- Gates `spec-approved` and `accepted` are SKIPPED and logged as skipped, never approved. I add no labels and write no `verdict:` line. (`design-approved` was added by the owner earlier.)
- The five spec questions the owner did not answer are taken at the proposed DEFAULTS, each logged here as a dark-run default, not an owner decision: (2) limits 20 per person and 40 per household per minute, upstream 1 per second with bursts of 5; (3) package.json goes to 0.3.0; (4) notices file served, no link on any page; (5) the live-camera check skips with a printed reason where ffmpeg is missing. Question (1), the legal status of the shared name cache, is a LEGAL question and stays OPEN for the owner: nothing is published, the app stays local, and PT_LOOKUP=off stops all lookups. Any real launch needs that answer.
- Dark-run rules I keep: agents in the foreground; a test author who is not the builder writes acceptance and hidden tests first; hidden tests are never shown to builders; I re-run every suite myself; no merge, no deploy, no real secrets; at most 3 review/qa round trips; one-way items still written down with their door.

## Plan phase (2026-12-01, dark run)
Planner (general-purpose agent, opus [phase:plan][class:judgement], 165.6k tokens): 15 tickets, all afk, none hitl (every value fixed by design.md, ux.md or a logged default). Sub-issues of #2 created: T1..T15 = #12..#26 (see ticket-issues.json; labelled afk). TASKS.md has 8 builder runs R1-R8 and 5 test packages H0, A1, A2, HD, HE.
LEAD decision on plan order (deviation from 'all tests first'): H0 (helpers, fixture server, and the live-camera slice test ac2-j27b) goes first; the slice R1 is built next as a go/no-go on design risks R1-R3; A1, A2, HD, HE are written after the go/no-go. Why: if the vendored decoder cannot run under the real CSP, the acceptance tests for the camera path would be written for a design that must change, and the fallback (native detector + typed number only) reopens an owner decision (ADR-0008). The slice itself is covered by a test-author test, not a builder test. Door: two-way.
Plan notes: tag base-0.1.0 is not in this clone, so the frozen-module check diffs against f176b26. Acceptance files go in acceptance/change-2/ with prefix ac2- (change 1 already owns ac-j24..j27). Ticket numbers #4-#11 belong to another session's work, not to this change.

## H0 test package done (2026-12-01)
Author: general-purpose agent [phase:plan][class:coding], 221.0k tokens. Files: acceptance/change-2/helpers.js, ean-draw.js, ac2-j27b-real-camera-pipeline.test.js; tests/fixtures/off-fixture.js; tests/fixtures-selftest-off-fixture.test.js. LEAD re-ran: npm test 663 tests, 662 pass, 0 fail, 1 skipped (the old skip); ac2-j27b: tests 1 and 2 RED ('element(s) not found', the missing 'Scan a barcode' link = missing behaviour), control GREEN on purpose. The agent also proved the real pipeline outside the repo in the scratchpad: real npm tarballs (sha256 match), real getUserMedia with a fake device under the exact Rule 118 CSP and Permissions-Policy decoded ean_13 5449000000996, ean_8 96385074 and UPC-A 737628064502 as ean_13 0737628064502 (agent-reported, not re-run by LEAD). That clears most of design risks R2 and R3 and R1 except prepareZXingModule (not called).
AMEND (LEAD): the /app link 'Scan a barcode' moved from T11 to T2 (design.md line 399 vs TASKS.md): otherwise run R1 could never turn AC-J27b green by clicking. tickets.json and TASKS.md updated; issue #13 (T2) and #22 (T11) get a comment.
Accepted from the author's findings: file name prefix ac2-; recordCamera helper wraps getUserMedia and passes calls and results through unchanged (needed to see the track end; design.md 'no init-script camera helpers' read as 'no fake stream'); fixture offers both start()/stop() and startOffFixture(). Note: design.md line 428 holds a raw U+202E character in the dirty-name example; the fixture exports it as DIRTY_NAME.

## Build run R1 (T1-T3, the vertical slice) - builder, 290.0k tokens, GO (2026-12-01)
LEAD re-ran: npm test 762 tests, 761 pass, 0 fail, 1 skipped (baseline 663/662/0/1); coverage lines 99.57, branches 96.37, functions 96.88; npm run test:acceptance 97 tests, 96 pass, 1 fail (AC-J27b test 2 'Found', waits on POST /api/lookup = T8, then T11/T13; red for missing behaviour); AC-J27b test 1 (live fake camera decoded by the vendored wasm under the real Rule 118 CSP + Permissions-Policy, one lookup with exactly the digits, camera stopped, no CSP violation) and the control GREEN; change-1 acceptance still 94/94; frozen-module diff against f176b26 clean; package.json has no 'dependencies'; vendor sha256 match (0df035ef..., 8451d7fe...); builder touched no test-author file (git diff against H0 commit empty).
GO/NO-GO: design risks R1 (wasm compiles under CSP with 'wasm-unsafe-eval'; override and prepare options as ADR 0015), R2 (video srcObject under default-src 'none') and R3 (fake camera decodes) are PROVEN by a real run, no workaround. This removes the fallback question (native detector + typed number only) from the owner's table.
Builder decisions kept: vendor files loaded in main.js at start (a missing file makes startup fail); page headers only on a 200; camera.start ignores presses while starting and ends a late stream if stopped meanwhile; extras beyond the T3 minimum (401 redirect, camera error texts, 'Camera off.', stop on link click/visibilitychange/pagehide); 'Look up' and the field exist but are not wired until T11. No new on-screen strings beyond ux.md rows 1-30 (row 18 field errors left for T11). Builder note: the verification step 7 one-liner needs Number(...) on Node 22.23 (process.exit rejects a boolean).
Process note: a WIP commit (9f3da4c) was made by LEAD mid-run at the stop hook's request; the builder's report says it committed nothing.

## Test phase summary (2026-12-01, dark run)
Authors (none is a builder): H0 (done above), A1 acceptance AC-J24..J31, A2 acceptance AC-J32..J38, HD hidden server (127 tests, 9 files), HE hidden client/headers/regression (59 tests, 5 files). Hidden files live only in .holdout-hidden/change-2/ (gitignored) and are never shown to builders.
LEAD re-ran after all authors finished (before R2): npm test 762 tests, 761 pass, 0 fail, 1 skipped; npm run test:acceptance 150 tests, 108 pass, 42 fail; change-1 acceptance alone 94/94; change-2 acceptance per file: j24 5/5, j25 0/4, j26 2/3, j27 0/2, j27b 2/3, j28 2/6, j29 0/5, j30 0/1, j31 0/5, j32 0/2, j33 0/2, j34 0/3, j35 0/1, j36 0/3, j37 1/4, j38 2/7 (56 tests, 42 red); npm run test:holdout 186 tests, 52 pass, 134 fail (HD 122 red + HE 12 red, as reported). The authors' own summaries overstated their red counts (A1 said 26, actual 22; A2 said 22, actual 20): LEAD numbers are the ones above. Reasons per test come from the authors (each RED said to be missing behaviour: 404 route, missing module, missing typed path/result states/return line, no migration 3); LEAD did not independently re-derive each reason. Frozen modules clean against f176b26.
Spec findings from the authors, decided by LEAD:
- AC-J35 (ux.md:282) cannot happen as written: change-1 Rule 63.3 refreshes only the caller's session, so Sam's session ends exactly at the plan end (HTTP 401 session_ended). A2's test moves the server clock 1 day before Sam joins. AMEND (LEAD): AC-J35 is satisfied by that setup; ux.md is not edited, this line is the record. Door: two-way.
- Offline-banner announcement (ux.md:81 vs 83, Rule 122): the banner's role=alert is the only announcement; role=status does not repeat the failed text (A1 follows Rule 122).
- Permission state 'denied' (Rule 120): headless Chromium answers 'denied' for an ungranted camera even though getUserMedia resolves; A1's held-camera fake reports 'prompt'. DEFAULT (LEAD, dark run): 'denied' does not show 'Permission asked' and is not treated as an error by itself; the real getUserMedia result decides. Open for the owner only as a wording matter.
- A late lookup answer arriving after Cancel or after leaving the page is ignored (HE encodes this; design is silent): ACCEPTED as the requirement.
- Rule 109 vs ux: tabs/newlines removed by \p{Cc} before whitespace collapse (design.md 325-326) and Rule 104 strips all whitespace in a typed number. Taken as the spec as written; the tab case is not asserted.
- Open numbers the spec leaves unspecified (Retry-After rounding, coolingFor unit, which reason wins) are not asserted.
Independent hidden-test check (fresh agent) requested before R2; findings go back to HD/HE authors.

## Independent check of the hidden tests and fixes (2026-12-01)
A fresh read-only agent checked HD and HE against the spec (no implementation read). Findings: H1 HIGH wrong assertion (10 HD tests could never pass), H2 HIGH size-cap tests too weak (security), M1-M7 and L1-L8. Verdict then: not safe to hand to builders. Fixes applied by the HD and HE authors (resumed); one disagreement accepted: H2(b) 'Content-Length 100, 1 MB sent' cannot give failed/size because Node's fetch delivers exactly the 100 declared bytes (author measured it), so the test accepts failed/size, json or network. LEAD decided M7: design.md Rule 124 AMEND (stale lookup answers are ignored). LEAD re-ran after the fixes: npm run test:holdout 209 tests, 62 pass, 147 fail (HD 137: 9 green, 128 red; HE 72: 53 green, 19 red; the red ones are missing behaviour per the authors' per-test reasons, not independently re-derived by LEAD for every test); LEAD checked the H1 fix directly (every copy of the digits is stripped). Not covered by any hidden test (left to builder unit tests and the QA walk): Rule 116 ms on monotonic clock, Rule 128 README/CHANGELOG lines.
Hidden-test caveat: the spec leaves some values open (error code of a 400 with fields, Retry-After rounding, coolingFor unit); the tests do not assert them, and HE's stub uses code 'invalid' + fields.barcode for a 400.

## Build run R2 (T4-T6: config seam, upstream client, name cleaning, cache) - builder, ~227k tokens (2026-12-01)
The builder ended its first turn without a report; LEAD checked disk and ran the suites, then asked for the report (SendMessage). LEAD re-ran: npm test 851 tests, 850 pass, 0 fail, 1 skipped (was 762/761); coverage lines 99.63, branches 96.53, functions 96.83; frozen modules clean; no 'dependencies'; npm run test:acceptance 150 tests, 108 pass, 42 fail (unchanged: lookup-dependent checks wait for T8); hidden suite (run only by LEAD) 209 tests, 101 pass, 108 fail (was 62/147): hd-lookup-name 9/9, hd-off-client 20/20, hd-migration-frozen 4/4, hd-vendor-startup 4/4 now GREEN against code the builder wrote WITHOUT seeing them; hd-lookup-api 2/32, budget 1/18, cache 4/15, limits 0/14, logs 0/8, seam 4/13 wait for T7-T9. The builder did not read or run .holdout-hidden/ (its statement).
Builder decisions confirmed by LEAD: empty PT_LOOKUP / PT_LOOKUP_BASE_URL count as unset; test base URL needs port 1-65535; Rule 109 literal order (control characters incl. tab/newline removed BEFORE whitespace collapse, so 'Peanut<TAB>noodles' becomes 'Peanutnoodles': KNOWN QUIRK, low severity, kept because the spec and an author's expected value say so; a future change could turn whitespace controls into spaces); a key failing the regex returns failed/network without a request; Retry-After as whole seconds only (HTTP date ignored, 300 s cap lives in the T7 budget); Content-Type compared case-insensitively; the tick purges expired cache rows even with PT_LOOKUP=off.
The builder edited existing change-1 test files for the new migration (tests/db.test.js TABLES list), config and clock tests (additions), safety.test.js (+2): additions only, no weakening seen (LEAD diff stat: 178 insertions, 1 deletion).
Process: TASKS.md step 7 one-liner must read Number('dependencies' in require('./package.json')).

## Build run R3 (T7-T9: limiters, lookup service, POST /api/lookup, logging) - builder, 237.7k tokens (2026-12-01)
LEAD re-ran: npm test 906 tests, 905 pass, 0 fail, 1 skipped; coverage lines 99.65, branches 96.64, functions 96.94; frozen modules clean; no 'dependencies'. Hidden suite (run only by LEAD): 209 tests, 188 pass, 21 fail. HD files: lookup-api 32/32, budget 18/18, limits 14/14, seam 13/13, name 9/9, off-client 20/20, migration 4/4, vendor-startup 4/4, cache 14/15, logs 7/8. The 2 HD failures are TEST BUGS, proven by LEAD and sent back to the HD author (not the builder): (1) cache test expects notnull 0 on the primary-key column, but in a STRICT table a PRIMARY KEY column is implicitly NOT NULL (LEAD probe: notnull 1 STRICT, 0 non-strict; design.md:199 says STRICT); (2) logs test whitelists upstream request headers without 'pragma' and 'cache-control: no-cache', which Node fetch adds because design Rule 107 requires cache: 'no-store' (hd-off-client asserts it). The other 19 HE failures are page-side (T11-T14), still unbuilt.
Builder (R3) decisions to confirm, all accepted by LEAD: coolingFor() in whole seconds; extra budget.record(result), budget.inFlight() and a service option 'names'; after a pause starts the failure count returns to 0; lookup_failed.params.barcode = the digits as sent (12 stay 12), success bodies carry the 13-digit key; lookup.purge() also purges expired rows when PT_LOOKUP=off; a request passing the user limit but failing the household limit still counts against the user; no startServer({lookup}) option (tests set PT_LOOKUP in the environment).
Change-1 test touched: tests/http-units.test.js pinned BODY_LIMITS exactly; builder added lookup: 1024 (amended Rule 94 requires it); not a test-author file.
Process slip: the builder tried to run change-2 acceptance in a scratch worktree for a baseline (denied by the permission system) and that command also LISTED .holdout-hidden/ (file names only). Builder states nothing under it was read or run. Logged; impact: it saw hidden test file NAMES (they match the design's module paths and TASKS.md, so no new information).
No new on-screen strings: three API messages are ux.md rows 18, 23, 24 verbatim (src/shared/copy.js).

## Build run R4 (T10: shared add path, /app unchanged) - builder, 130.3k tokens (2026-12-01)
LEAD re-ran: npm test 928 tests, 927 pass, 0 fail, 1 skipped; coverage lines 99.61, branches 96.59, functions 96.94; change-1 acceptance 94/94; hidden he-app-add-regression 11/11, he-scan-headers 7/7, he-vendor-serving 18/18, he-safe-next 5/5; frozen modules clean; no 'dependencies'. HD cache and logs fixes by the HD author reported 15/15 and 8/8 (LEAD re-runs the whole hidden suite after R5).
Moved to src/client/add-item.js (submitItem): local validateInput, POST /api/items {name, expiry} via the injected api, response classification (201 added, 401 session, 400 with fields, 403 no_household, other 403 'refused' with its code, anything else failed). Stayed in app.js: all DOM work, poller calls, 201 handling, queue, edit, Undo, drafts.
Deviation from design.md accepted by LEAD: 'refused.code' passes through ANY 403 code except no_household (design typed it as limit_items/limit_fair_use/read_only only) because POST /api/items can return 403 csrf_failed and /app showed errorMessage('csrf_failed') for it; narrowing would have changed /app. The scan page maps unknown refused codes. Untested small differences (field-error clear one microtask later for invalid input; one extra await on 201) are judged harmless; the hidden /app regression suite and change-1 acceptance are the proof (green).

## Build run R5 (T11: scan page typed path, lookup client, result states) - builder, 245.7k tokens (2026-12-01)
The builder ended its first turn without a report again; LEAD checked the disk, ran the suites, then asked for the report. LEAD re-ran: npm test 980 tests, 979 pass, 0 fail, 1 skipped; coverage lines 99.62, branches 96.59, functions 97.35; frozen clean; no 'dependencies'. Change-2 acceptance per file (LEAD): j24 5/5, j25 3/4, j26 3/3, j27 2/2, j27b 2/3, j28 5/6, j29 4/5, j30 0/1, j31 4/5, j32 0/2, j33 0/2, j34 0/3, j35 0/1, j36 0/3, j37 1/4, j38 4/7 (reds wait on T12 add, T13 camera texts, T14 Undo; e.g. J25.4, J30, J31 test 1 and J32 all fail at the first 'Add item' step). Hidden suite per file (LEAD): all 10 HD files green (137/137), he-app-add-regression 11/11, he-safe-next 5/5, he-scan-headers 7/7, he-vendor-serving 18/18, he-scan-edges 20/31 (11 wait on Undo, return line and add path).
Builder decisions accepted by LEAD: (1) client sends the 12-digit UPC-A as typed, the server pads (test J25.5 and design API section); (2) 'Check and add' hides while Looking up and on a field error, values kept, cleared only when the digits differ; side effect: focus briefly falls to body while 'Try the lookup again' runs, then moves to Name or Expiry date (minor, noted for the QA walk); (3) Found fills Name only if empty; (4) the offline state also shows 'Try the lookup again'; (5) a 403 read_only answer to a lookup reuses the 'Read-only on open' display (text, scan sections hidden, h1 focus, camera stopped) since ux.md has no exact row; (6) a camera read with the same digits as the running lookup is dropped, different digits replace it; (7) Cancel also clears the result line.
No on-screen strings beyond ux.md and reused change-1 texts. No test-author file found wrong.

## Build run R6 (T12: Check and add, duplicates, plan limits, read-only) - builder, 234.6k tokens (2026-12-01)
LEAD re-ran: npm test 1006 tests, 1005 pass, 0 fail, 1 skipped; frozen clean. Change-2 acceptance per file (LEAD): j24 5/5, j25 4/4, j26 3/3, j27 2/2, j27b 2/3, j28 5/6, j29 5/5, j30 1/1, j31 5/5, j32 1/2, j33 2/2, j34 3/3, j35 1/1, j36 0/3, j37 2/4, j38 6/7. Remaining reds: Undo toast (T14: j32 test 1 end, j36, j38 'Undo toast' axe), camera return line (T13: j37 x2), Rule S2 scroll (T13: j28), j27b test 2.
TEST BUG (not product): ac2-j27b test 2 expects exactly 1 fixture request but the server cache (30 days, Rule 110) already holds the code from test 1; LEAD proved it: test 2 run alone PASSES, in the file it fails (order-dependent). Sent to the H0 author to fix (builder never edits acceptance).
Builder decisions accepted: 'Limit hit on add' shows the J13 message with the 'Upgrade to Household' link (change-1 J13.2) in its own span; 'Read-only on add' shows the text once in #form-alert, Check and add stays so the alert can show, typed and camera sections hidden; read-only wins over limit on open; Added clears Barcode number only when focus goes there (typed code); the poller never switches the page into read-only/limit, only open and a refused add do; Added clears the result line. Duplicate matching is by normaliseName lowercased (findDuplicate in scan-view.js).
Two existing R1 unit tests in tests/scan-page.test.js were changed because Rule 124 now requires GET /api/items on open (they asserted no requests on arrival): accepted.
No new on-screen strings. Reused change-1 texts incl. ITEMS.saveFailed.

## Build run R7 (T13-T14: camera states, return line, Rule S2, Undo after add) + follow-ups - builder (2026-12-01)
LEAD re-ran after all follow-ups: npm test 1041 tests, 1040 pass, 0 fail, 1 skipped; coverage lines 99.66, branches 96.58, functions 97.86; frozen modules clean; no 'dependencies'; npm run test:acceptance 150 tests: 149 pass 1 fail on the first full run, then 150/150 on four further full runs (the one failure was intermittent, test name not captured); change-2 acceptance per file all green one at a time; hidden suite 209/209 twice (HD 137 + HE 72).
Test bugs found against the built page and fixed by their AUTHORS (the builder never edits tests): ac2-j27b test 2 (cache order dependence), ac2-j37 startScanning (asserted ended tracks live), he-scan-edges 'answer after Cancel' (scenario unreachable: ux.md:56 hides Check and add while Looking up; replaced by 'Cancel after an answered lookup'; the late-answer rule stays covered by the different-digits test), he-scan-edges 'session ended' (poller race; test now waits on the sign-in URL). Product defect found by a hidden test and fixed by the builder: after pagehide the page dropped EVERY later answer; now a pagehide drops only requests in flight (lookupSeq / leaveGen counters), new requests work, with and without a pageshow; same rule applied to Add item and Undo answers (slightly beyond Rule 124 AMEND, item is still saved or deleted on the server).
FLAKINESS WATCH: acceptance showed 1 failure in 5 full runs (unnamed); hidden 'Undo after add: leaving the page' failed once for its author, then passed 19 of 19; hidden suite 209/209 on two LEAD runs. To check again in the release phase.
Builder decisions accepted: Undo failed text in a separate #undo-alert (role=alert) after the toast because the form message area sits inside the hidden Check and add section; Undo answered 401 or 403 no_household follows Rule 124 (sign-in / no-household); the Undo button keeps /app's filled .btn look, so a toast and a new Check and add can show two filled buttons at once (strict reading of S1 not tested: NOTED for the QA walk); the item counter goes down only on a 204; Rule S2 scrolls once per camera start (scrollIntoView block nearest, instant under reduced motion); link clicks, including the skip link, stop the camera and set the leave flag. No new on-screen strings.

## Build run R8 (T15: version 0.3.0, README, CHANGELOG, frozen and dependency checks) - builder, 170.1k tokens (2026-12-01)
LEAD re-ran: npm test 1047 tests, 1046 pass, 0 fail, 1 skipped; coverage lines 99.66, branches 96.58, functions 97.86; frozen clean; no 'dependencies'; version 0.3.0; acceptance 150/150; hidden 209/209. ALL EIGHT BUILD RUNS DONE (T1-T15).
Builder notes: package.json and package-lock.json were still 0.1.0 although change 1 shipped as 0.2.0 in the CHANGELOG (fixed by the bump to 0.3.0; CHANGELOG says so); design.md line 102 is stale (package.json now changes version too); with PT_LOOKUP=off the page says 'Could not look up ... just now' rather than 'lookups are off' (ADR-0018 negative, wording choice left to the owner); the tab/newline name quirk is documented. New safety tests: frozen diff with a control, no 'dependencies', version matches the User-Agent, no image/storage APIs in src/client/scan, notices linked from no page. README has a Barcode scanner section with honest caveats.
Next: review phase (code, spec, security, a11y, performance in parallel), then a QA walk by an agent that has not read the tests, then release checks.

## Review phase, round 1 (2026-12-01)
Five reviewers ran in parallel, read-only, none read the hidden tests. Result and every decision are in review-round-1.md (binding). Open HIGH: 2 (a11y H1 focus lost during a retry because Check and add hides; a11y H2 decoder loading shows 'Start camera' with the camera already on and a dead button). No CRITICAL. MEDIUM fixed this round: a11y M1-M5, spec M1-M2, code #1-#4. Security: all LOW, four fixed (S1-S4); owner notes: ODbL cache legal question OPEN; cache inference re-confirmation; global upstream budget fairness. Performance: one MEDIUM (vendor files no-store and uncompressed, ~1 MB per scan visit without a native detector) DEFERRED to hosting time with the numbers (cold slow 4G 5.3 s). Tech debt recorded: app-scan.js 650-line closure and duplication with app.js.
LEAD verified directly before triage: reviewers' claims about the R7 state matched what I had already seen (button S1 with toast, retry hiding). Not re-verified by LEAD: the reviewers' measurements.
Process: fix round 1 of at most 3: test authors first (A1, A2, HE, HD), then one builder run, then LEAD re-run and targeted re-review.

## Fix round 1: tests first (2026-12-01)
Test authors updated and added tests against review-round-1.md (A1 9 new, A2 12 new + 2 focus tests, HE 15 new + 1 re-added, HD S1-S4 9 red + 1 skipped as unobservable (F14), no existing assertion contradicted an amendment except two amended). LEAD baseline before the builder: npm test 1047 tests 1046 pass 1 skipped; acceptance 172 tests, 150 pass, 22 fail; hidden 236 tests (HD 137+... see runs), 210 pass, 25 fail; every red names an amendment (F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F13, S1-S4). Change-1 acceptance 94/94.
LEAD decisions for the test authors' questions are in review-round-1.md (focus after Undo click, Barcode line under F9, F5/F13/F7 wording).
Tokens (resumed authors, cumulative per agent, not separated): A1 265.5k, A2 328.4k, HE 341.3k, HD 348.5k.

## Fix round 1 built and verified (2026-12-01)
Builder R9 (277.7k tokens) built F1-F14, S1-S4, D1 against the authors' red tests. It reported 4 acceptance tests still red and blamed the tests; LEAD checked each and agreed (probes: Chromium's date input consumes several Tab presses; Playwright treats aria-disabled as not enabled; the skip link correctly adds #main to the URL; a hidden section is not in the accessibility tree and the holdRequests helper released before continuing a held route). The test authors fixed them without weakening; the same bugs were then found by the HE author in four hidden tests (+ an F12 URL race because the sign-in page strips the notice with replaceState; F5 banner assertion contradicted LEAD's decision; skip link is hidden so a mouse click cannot reach it). Not a product defect in any of them.
LEAD re-ran (final): npm test 1073 tests, 1072 pass, 0 fail, 1 skipped; coverage lines 99.67, branches 96.50, functions 97.76; frozen modules clean; no 'dependencies'; npm run test:acceptance 172/172 (change-1 94 + change-2 78); hidden suite 237 tests, 236 pass, 0 fail, 1 skipped (F14 unobservable by design), run twice with identical results. No stray diagnostic files.
Builder decisions accepted: F5 shows the announced Lookup failed text when only /api/me fails (no banner unless the poller fails); F1 a lookup with new digits updates the 'Barcode:' line at once and hides the old retry; Look up stays outline while the section is open; Add item has no description during a lookup (avoids a new string); F11 sets the counter to the cap instead of re-fetching; F3 'newer' is judged at press and at answer; Added still stops a running camera.
Open owner items so far: ODbL cache legal question; cache-inference acceptance (security #9, now stated truthfully in README and design.md); vendor caching/compression at hosting time (perf #1); privacy.html draft does not mention camera/Open Food Facts/name cache (legal text is the owner's); intro wording vs layout B; PT_LOOKUP=off wording.
Next: targeted a11y re-check of H1, H2, M1-M5; first-time-user QA walk (an agent that has not read the tests); release checks.

## QA walk and a11y re-check (2026-12-01)
a11y re-check at 36bfafe: H1, H2, M1-M5, L1, L4, L8 all FIXED, none regressed; 76 axe runs (38 states x light/dark) 0 violations; 0 CRITICAL / 0 HIGH open. New: N1 MEDIUM (keyboard Undo drops focus to body while the DELETE runs), N2-N5 LOW.
QA walk (an agent that read no tests, clicked from the entry page, looked at every screenshot): verdict 'yes, with reservations': nobody gets stuck or loses data; 12 defects: #1 MEDIUM (after a mistyped number the previous product's Check and add stays and Add item adds the OLD product), #2 MEDIUM (a new number pressed while a lookup runs is silently ignored), #3 MEDIUM (plan-limit error stays after Undo frees a slot), #4 MEDIUM (announced 'Press Ctrl+Z' does nothing where focus lands), #5-#12 LOW/LOW-MEDIUM (see review-round-2.md). Not tested by QA: real webcams/phones/iOS Safari/Firefox, live Open Food Facts, PT_LOOKUP=off, rate limits, screen readers beyond live-region text.
Triage and binding amendments G1-G8: review-round-2.md. Fix round 2 of at most 3. Deferred with reasons: QA #6, #8, #10, #11, #12, a11y N3.

## Fix round 2 built and verified (2026-12-01)
Builder R10 (183.1k) built G1-G8 against the authors' red tests (nothing still red, no test judged wrong). LEAD re-ran: npm test 1082 tests, 1081 pass, 0 fail, 1 skipped; coverage lines 99.67, branches 96.50, functions 97.76; frozen clean; no 'dependencies'; npm run test:acceptance 185/185 (change-1 94 + change-2 91); hidden suite 262 tests, 261 pass, 0 fail, 1 skipped (F14, unobservable), identical on two runs.
Builder decisions accepted: the Read-only-on-add text is never cleared by G3 (it is the only content left in that state); G1 closes only an OPEN section (a validation failure with no section open leaves a running first lookup alone); G5 moves focus first on every press of Undo from the toast (then Undone moves it to Expiry date when nothing newer exists: two focus moves on a slow network, accepted); G6 always calls scrollIntoView nearest (no-op when already visible).

## QA retest and G9 (2026-12-01): third and last review/QA round trip
QA retest at 0ba7c73 (an agent that read no tests): #1, #2, #3, #4, #5, #7, #9 FIXED; read-only member and the regression walk (375x812 and 1280x800, light and dark) pass; verdict 'yes, I would hand this to a real household today'. NOT fixed by design/deferral: #6 no visible Undone text, #8 camera-on hint announced only (owner decision 'use the defaults'). NEW-1 MEDIUM (slow Undo: the DELETE answer moved focus to Expiry date while the person was typing the next barcode, so digits went into the date): fixed as G9 (test authors first, then builder): when the DELETE answers and the person has moved on (Barcode field not empty, focus in another editable field, or newer lookup/form), the page announces Undone (or the Undo failed alert) and updates the counter and list but does not refill the form or move focus.
LEAD re-ran after G9: npm test 1085 tests, 1084 pass, 0 fail, 1 skipped; coverage lines 99.63, branches 96.39, functions 97.76; frozen clean; no 'dependencies'; npm run test:acceptance 186/186 on two runs (change-1 94 + change-2 92); hidden suite 270 tests, 269 pass, 0 fail, 1 skipped (F14) on the first run (second run: see below).
Builder G9 decisions accepted: focus on a button or body is not 'moving on' (refill and focus Expiry date as before); when newer work existed, Undo failed keeps focus where it is instead of going to Back to the list.

## Close of change run 2 (2026-12-01, dark run)
Draft PR #27 (base change-1-saas, head change-2-barcode), size XL, one-way items = ADR 0008 (first vendored third-party code, first outbound host). Gates: design-approved was added by the owner; spec-approved and accepted were SKIPPED in the dark run and are NOT approved; no verdict line was written by an agent; no label was added by an agent. Nothing merged.
Final LEAD re-run (branch head ab7ed33 plus docs): npm test 1085 tests, 1084 pass, 0 fail, 1 skipped; coverage lines 99.63, branches 96.39, functions 97.76; acceptance 186/186 twice (change-1 94, change-2 92); hidden 270 tests, 269 pass, 0 fail, 1 skipped, twice; frozen modules clean; no 'dependencies'; cold clone of the branch from GitHub: npm test 1081 of 1082 at that commit, server starts as the README says.
FINAL TOKEN LEDGER (sum of each agent's final cumulative figure as reported by the harness; resumed agents report cumulative totals including re-read context, so this over-counts new work; the lead's own tokens are not reported; no cap was set for this change): about 6.3M. Largest: HE test author 390.3k, A2 357.7k, HD 348.5k, design 315.5k, hidden-test check 318.9k, A1 292.3k, R1 290.0k, R9 277.7k.
Environment change made during the run (owner-approved prompt): host world.openfoodfacts.org added to the allowlist of the personal environment 'Claude Setup' (one-off for the spike; the owner may remove it).
Open owner decisions: see the PR description (ODbL cache legal question, cache inference, vendor caching at hosting time, privacy text, string approval and wording choices) and review-round-1/2.md.
Process findings: retro.md (one proposal); two builders ended a run without a report; 14 WIP commits made at the stop hook's request, all labelled unverified.
