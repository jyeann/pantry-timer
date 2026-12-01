# Decisions (phases 1-2, real run, no gates, no harness init)

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Build vs adopt | build / adopt Grocy / adopt a mobile app | build | existing web option needs server + login; others are native mobile | product-scoper (R01), LEAD agreed | one-way |
| "Eat first" window | 1 / 3 / 7 days | 3 days, boundary inclusive (0-3 days left) | brief default; ux-designer made the boundary explicit | ux-designer, LEAD agreed | two-way |
| Past-date phrase | "expired 1 day ago" | as written | SC4 gave no singular for the past | ux-designer | two-way |
| Reflow target | 375 / 320 px | 320 px and up, checked at 320 and 375 | WCAG 1.4.10 AA is 320; stricter than the brief, no conflict | a11y review F9, LEAD applied | two-way |
| Announce list position on add | yes / no | not applied | new user-facing copy the brief did not ask for | LEAD (F8 deferred) | two-way |
| SC10 strict reading (no requests on reload) | strict / allow own files | allow the page's own files; no other hosts, no data-sending requests | strict needs a service worker, which the brief puts in "Later" | ux-designer; open for owner | two-way |

## Open questions for the owner (not decided by agents)
- Hosting: free static host is the default; any cost is a spend decision.
- Privacy: no statement beyond SC12; a formal one is a legal decision.
- Remove has no confirmation or undo: acceptable for the MVP?
- 100-character name limit is not in the brief.
- New user-facing copy needs human approval before publishing.
- Announce the item's position in the list on add?

## Run mode (phases 2b-9)
- 2026-11-30: owner chose "dark run, local only" in answer to a question from LEAD. No GitHub, no spec issue, no labels. Per ADR-0008: Gate skipped (dark run): design-approved
- Gate skipped (dark run): spec-approved
- Gate skipped (dark run): accepted   (to be written when reached; skipped, never approved)
- Hard limits (login, payments, user data, migrations, deploy, secrets, spend, legal): none touched. Hosting and privacy statement stay open owner questions.
- Deviations from SKILL.md, all because there is no harness/GitHub here: no pipeline.js, no verify.js gate, no hash locks, no tasks-sync. Tickets live in TASKS.md written by hand.

## Phase 2b
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Look | A warm / B clean / C bold | B clean | quick glance, system fonts (no fetch), only one status colour; checked in a browser: no overflow at 320px, 44px targets, 0 external requests, light and dark | ux-designer recommended, LEAD decided (dark run: owner not asked) | one-way |
Gate skipped (dark run): design-approved

## Phase 3
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Stack | node (proven) / vitest-stryker (experimental) / junit (experimental) | node: plain HTML + ES modules, no framework, no build | one form and one list; strict CSP; proven adapter | architect, LEAD accepted (dark run) | one-way |
| Data | localStorage versioned JSON / IndexedDB | localStorage, key pantry-timer, corrupt backup key | synchronous, tiny data | architect, LEAD accepted | one-way |
Weaker gate: mutation, test-quality, replicates and type check do not run here; holdout runs only by hand; coverage by node's own tool on pure modules only. (verify.js is not available in this sandbox.)
Saved verbatim: design.md and adr/ extracted from the architect's transcript by script (no retyping).
Rules the architect added beyond ux.md, kept by LEAD: corrupt backup (R16), read-before-write across tabs (R19), re-render on visibility (R23), year range 1000-9999 (R9). Open owner questions: noscript text, bidi characters.

## Phase 4 (plan)
- Gate skipped (dark run): spec-approved (spec-approved-page.md written; not reviewed by the owner)
- T1 scaffolding (package.json, lockfile, scripts/serve.js) done by LEAD, not the builder, so the test author can run tests. playwright 1.63.0 matches /opt/pw-browsers chromium-1243 (checked by launching it).
- Planner returned 14 tickets, all afk. One merge-rule note: T2 publishes new user copy, which needs a human before publishing.
- Test author (tdd-guide, separate run): 16 acceptance tests, 50 hidden tests. LEAD re-ran both: acceptance 16/16 fail, holdout 50/50 fail, all for missing behaviour (404 page, missing module). Test author could not prove the tests pass against a working build (permission denied for a reference implementation).
- Hidden-test source check by a fresh agent: see below.
- Hidden-test check (fresh tdd-guide, read-only): 0 wrong expected values, 0 contradictions with acceptance. Weak spots: favicon test vacuous, parseIsoDate shape assumed, one fixed-time near a date edge, 2 uncited assertions, U+202E literal. All sent to the test author.
AMEND: holdout/browser.test.js - fixed-time margin, favicon check made real, citations added (test author, after independent check)
AMEND: holdout/dates.test.js - parseIsoDate shape loosened to numeric parts (design.md Interfaces does not fix the type)
AMEND: holdout/items.test.js - U+202E written as an escape, marked provisional (design.md Open question 6)
AMEND: acceptance/helpers.js - setFixedTime now carries +01:00 so the fixed time is 12:00 in Europe/London as ux.md says
- Holdout moved to .holdout-hidden/ (outside the builder's brief); the builder is told about acceptance/ and tests/ only. Discipline, not harness enforcement.

## Phase 5 (build)
- Builder (tdd-guide, did not see the holdout): tickets T2-T14 done. LEAD re-ran: unit 122/122, coverage 100% on pure modules, acceptance 15/16, holdout 50/50 (run by LEAD, never by the builder).
- Builder claims AC-J11 keyboard-walk test is wrong (blur() does not reset Tab start; date input has several Tab stops). Builder did not edit it (only the test author amends). Sent to the test author to verify.
- Builder choices kept: div.info wrapper in rows (Rule 25 says spans are direct children of li: design vs Look B markup, ux.md reading order intact); nextId>=1 for empty state; extra item keys make stored data unreadable; createStore exposes read-only mode getter.
AMEND: acceptance/ac-j11-phone-width-keyboard.test.js - step 8: focus start reset by clicking the h1 (blur() leaves Chromium's start on Name); repeated date-segment stops count as one control; walk ends back at Name; exact Tab-order match replaces a count. Reason: the test was wrong, confirmed by the test author with a probe against the built app. Not weakened: viewport, covered and outline checks unchanged.
- LEAD re-ran after the amend: acceptance 16/16, holdout 50/50, unit 122/122.
- Open finding for review: the date input's 4th Tab stop (Chromium calendar button) has no app focus ring (only the browser's thin ring). ux.md says a visible ring on every control.
AMEND: design.md Rule 25 - rows hold a div.info wrapper as in the approved Look B markup; reading order unchanged. Reason: spec-reviewer found the rule contradicted the approved look; ux.md wins over design.md. (LEAD, dark run)

## Phase 6 (review)
- 5 reviewers in parallel; 0 CRITICAL, 1 HIGH (formatter per row), 5 MEDIUM, ~15 LOW. HIGH and MEDIUM fixed; LOWs fixed or logged with reasons (reviews.md). Open: CRITICAL 0, HIGH 0.
- New owner question: "Item removed." fallback text is new user-facing copy.

## Phase 7 (qa)
- QA walker (e2e-runner, did not read acceptance/ or tests/): no blocking or high defects; 4 minor, 3 nit. Report: qa.md.
- Triage: (2) corrupt data gave no visible warning, because ux.md and design.md put the message only in the visually hidden status region: a spec flaw the reviewers and tests could not catch. FIX (back to build). (1) stale second tab: known, Rule 19, logged. (3) 160px date clipping: emulated by width only, unconfirmed, logged. (4) M/D/YYYY by locale: by design (Rule 24), owner may want fixed format. (5-7) nits logged.
AMEND: ux.md - Saved data unreadable state: message is also shown as visible text in p#unreadable (hidden in initial HTML, shown at start when unreadable, hidden after next successful add). Reason: QA walk showed the sighted user gets no warning. Two-way door, agent decision (dark run).
AMEND: design.md Rule 15 - the same visible p#unreadable paragraph. Reason: follows ux.md amendment.
AMEND: acceptance/ac-j12-unreadable-data-visible.test.js (new, 2 tests) and 1 test in .holdout-hidden/browser.test.js for the amended ux.md 'Saved data unreadable' row and design.md Rule 15. Tests written first (RED: acceptance 16/18, holdout 50/51, failing only because p#unreadable is missing). By the test author.

## Phase 8 (release) and gate
- doc-updater (haiku, low) wrote README.md and CHANGELOG.md (no issue numbers: no GitHub in this run). LEAD cold-checked in a clean copy: npm ci OK, unit 128/128, serve.js starts, acceptance 18/18.
- Gate skipped (dark run): accepted. SKIPPED, NOT APPROVED. The owner has not looked at the result; the look, the copy, hosting and privacy are still owner decisions. ADR-0008 says a skipped accepted must not start a change run (ticket #202 not built).
- Re-walk after the QA fix: LEAD (not an independent agent) screenshotted the corrupt-data state in light and dark at 375px: visible and readable. This is weaker than the skill's independent re-walk.

## Owner answers, 2026-12-01 (typed by the owner in the session)
- Look: "clean look is fine, but not the best, same like the previous product run." Recorded as an owner comment, not as the design-approved label: the gate stays logged as skipped. Follow-up wanted: a stronger design pass on the look (the owner finds the agents' looks generic).
- Hosting: a free static host is acceptable. Spend above free still needs the owner.
- Privacy statement: an option that can be added at any time; not required for this MVP.
- Dates: following the browser locale is fine (Rule 24 as built).
- Remove without confirmation or undo: owner asked what this means; explained, no decision yet.
