# Change run 1: Pantry Timer to a SaaS product (dark run, local, stubs)

Request (owner, verbatim, 2026-12-01): "use this base app as core and run testing to run a existing code base with change request to a final product, the goal is to complete exactly as a saas product direction."

Size: new direction - changes what the product is (single-device local list to an accounts-based SaaS).

## Owner decisions from this chat (typed by the owner, 2026-12-01)
- Base app accepted as the starting point (owner statement in chat; no GitHub label exists in this sandbox). Base tagged base-0.1.0.
- Look "clean" is fine but not the best, same as the previous product run: carry a stronger design pass into this change.
- Hosting: free static hosting is acceptable; privacy statement optional and can be added at any time.
- Dates follow the browser locale: fine.
- Delivery: node is fine. Open with 'node scripts/serve.js'; opening index.html from file:// does not work (browsers block module scripts there) and this is accepted; the README must say so.
- SaaS scope: everything local with stubs for externals. Real accounts and sessions against a local database; billing layer with plans and limits against a STUB payment provider (no real card, no real charge); email as a local outbox file; no deploy; no real secrets. Real providers and deploy stay logged owner decisions.
- Budget: run to the end, hard cap about 4M tokens for this change run, then report.
- Gates (design-approved, spec-approved, accepted): skipped in this dark run, logged as skipped, never approved.

## Hard limits touched by a SaaS product (and how this run treats them)
login/accounts, payments, user data, secrets, deploy, spend, legal: all appear. They are built ONLY as local stubs per the owner's choice above. Nothing real is created, charged, deployed or published. Legal text (terms, privacy) is drafted as a placeholder and marked unapproved. Merge: nothing merged; work stays on branch change-1-saas in the sandbox repo.

## Token ledger (real, harness-reported; cumulative per agent differences)
| step | agent | tokens |
|---|---|---|
| discover | product-scoper | 35.9k |
| ux | ux-designer | 47.7k |
| ux | a11y-architect | 44.8k |
| look | ux-designer | 87.4k |
| design | architect | 185.1k |
| plan | planner | 84.2k |
| plan | test author H0 (helpers, archive) | 87.8k |
| plan | hidden-test checker (change 1) | 224.9k |
| plan | follow-up fixes: H0 +2.0k, HA +34.4k, HB +11.3k, HC +22.6k | 70k |
| plan | HC typed webhook events follow-up | 7k |
| plan | test authors A1 145.9k (+1.9k), A2 128.1k, A3 130.0k, HA 131.0k (+4.5k), HB 131.2k, HC 177.7k | 861k incl. follow-ups |
| ux fix round | ux-designer (resumed) | not reported (hand-back lost in a container restart; file verified by grep) |

## Phase decisions (discover)
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Primary customer | households / shared flats / cafes and small kitchens | households of 2-6 | sharing is what consumer apps charge for; cafes mean food-safety logs and legal exposure | product-scoper, LEAD agreed (dark run) | one-way |
| Build vs adopt | rebuild / extend the base | extend: keep src/dates, status, items rules and the Look; storage moves server-side | reuse is the owner's brief | scoper, LEAD agreed | one-way |
| Plans | free / household / more tiers | Free $0 (1 member, 30 items, no reminders) and Household $3/month (6 members, items to 1000, reminders); prices are placeholders | simplest SaaS shape | scoper, LEAD agreed | two-way until real launch |
| Account deletion of a household owner | oldest member takes over / delete household | oldest member takes over, else household deleted | avoids data loss | scoper default | two-way |
| Sign-in | password only / social / 2FA | email + password only | smallest real auth | scoper default | two-way |
| Sync | live connection / polling | poll every 10 s | no websocket complexity | scoper default | two-way |
| Reminders | time and zone | 08:00 in each member's time zone, to local outbox | | scoper default | two-way |
Owner questions still open for a REAL launch: price, real payment and email providers, hosting and domain, approved legal and GDPR text, backups and monitoring, secrets in a secret manager.
Gate skipped (dark run): design-approved, spec-approved, accepted (logged when reached; never approved)

## Phase decisions (ux)
| Decision | Chosen | Why | Decided by | Door |
|---|---|---|---|---|
| Invites | code/link; an emailed invite goes to the local outbox | brief said both | ux-designer, LEAD agreed | two-way |
| Eat-first window | a setting 1-7 days, default 3; locked on Free | brief listed it under Household | ux-designer | two-way |
| Downgrade with several members | extra members become read-only; items never deleted | brief: downgrade never deletes | ux-designer | one-way (data) |
| Deleted owner's items | kept, labelled "Added by a former member" | avoids data loss | ux-designer | two-way |
| Undo on remove | new: visible Undo for 8 s (server soft delete); base said no undo | owner asked what "no undo" meant; a SaaS with shared data needs it | ux-designer, LEAD agreed | two-way |
| Reset link 60 min, invite 7 days | as chosen | no value in brief | ux-designer | two-way |
| Session lifetime | 30 days, httpOnly cookie, no remember-me option | open in ux; LEAD default | LEAD | two-way |
| One household per user | assumed | simplest | ux-designer | one-way (data model) |
Test hooks the build must provide: env PT_NOW (server clock), dev outbox controls "Run reminder job now" and "Advance clock to plan end"; outbox page 404 outside dev.
OWNER QUESTION raised: earlier answer "free static hosting is acceptable" no longer fits: a SaaS with accounts needs a server and a database. Hosting is now a spend decision (real launch only; this run is 127.0.0.1).
- a11y review of SaaS ux.md: 17 findings (4 HIGH), all applied by LEAD decision (Undo changed to 20 s, restart on activity).
- 2026-12-01: container restarted during the ux fix round; the scratchpad survived. ux.md verified by grep (20 s undo, alertdialog, error summary, autocomplete map, skip link, Import 1 item, page.route, J6 step 5, J21 step 5 all present).

## Phase decisions (look, design gate skipped)
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Look | 1 masking tape / 2 till receipt / 3 pantry shelves | 1 masking tape: time left written large on a crooked tape strip above each name, cool grey page, blue-black ink | memorable choice is the thing people came for; keeps tested row structure; the receipt is hard to read over 26 rows; shelves nearest a generic app | designer recommended, LEAD decided after viewing 375px light and dark renders (dark run: owner not asked) | one-way |
LEAD checks of the three mock files in a browser: no horizontal scroll at 320/375/1280, no external requests, 1 small target each (a link, to fix in build). Owner feedback to keep: the look should not be generic; this is unreviewed by the owner.
Gate skipped (dark run): design-approved

## Phase decisions (design)
Saved verbatim by script from the architect's reply: design.md (807 lines) and ADR 0003-0007 (no retyping). Adapter: node (proven). Weaker gate: verify.js, mutation, test-quality, replicates and type check are not available; coverage by node's own tool.
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Stack | node (proven) / vitest-stryker / junit | node: zero runtime deps, node:http, node:sqlite, scrypt, plain ES modules | proven adapter; nothing to install or secure | architect, LEAD accepted | one-way |
| Datastore | SQLite file / managed DB later | SQLite (node:sqlite, experimental warning) | local run, one file | architect | one-way (data) |
| Undo timing | decisions.md said 8 s server soft delete; ux.md (a11y reviewed) says 20 s client-deferred DELETE | ux.md wins; decisions.md line corrected here | ux.md is the hard requirement | LEAD | two-way |
| Tab closed inside the Undo window | lose removal / keepalive DELETE on pagehide | send the pending DELETE with fetch keepalive on pagehide | a removed item should stay removed | LEAD | two-way |
| Session lifetime | sliding 30 days / plus absolute cap | add a 90-day absolute cap | no cost | LEAD | two-way |
| SameSite | Strict / Lax | Strict (kept) | owner-facing instruction; costs one extra sign-in from an email link | LEAD | two-way |
| Sign-up enumeration | ux.md J3 text / check-your-email flow | keep ux.md text for the MVP; OWNER question before launch | | LEAD | two-way |
| Emailed invite bound to address; shared invite single-use | bind / not | not bound, multi-use 7 days for the MVP; OWNER question before launch | | LEAD | two-way |
| Sole member joining another household | orphan and purge after 30 days / refuse | keep design (purge after 30 days) | | LEAD | two-way |
| Global item ids | AUTOINCREMENT / random | AUTOINCREMENT now; random before launch (OWNER) | | LEAD | two-way |
| Node warning flag | --no-warnings / --disable-warning=ExperimentalWarning | builder uses the narrower flag if it works on 22.23, else --no-warnings | | LEAD | two-way |
| Base acceptance ac-j01..j11 | edit / delete / archive unchanged | archive unchanged under acceptance/base-0.1.0/ by the test author (they test the retired single page at /); the base suite keeps running against tag base-0.1.0 | acceptance files are human-owned and are never edited or weakened; behaviour is deliberately replaced (design.md 'Base rules changed') | LEAD (dark run) | one-way |
NEW user-facing strings not in ux.md (design.md Open question 10): need human approval before any publication.
Open owner questions for a REAL launch: see design.md 'Deliberately stubbed' (payments, email, hosting, legal, operations, security sign-off, published copy).
Gate skipped (dark run): spec-approved

## Phase decisions (plan)
- Planner: 24 tickets, all afk (T24, the base acceptance archive, was marked hitl by the planner because acceptance files are human-owned; LEAD decided in the dark run to archive them unchanged with git mv and log it).
- Test authors split: H0 helpers first, then A1/A2/A3 acceptance and HA/HB/HC hidden suites in parallel (hidden suites under .holdout-hidden/change-1/, never shown to builders).
AMEND: acceptance/ac-j01..ac-j12 and acceptance/helpers.js moved UNCHANGED (git mv) to acceptance/base-0.1.0/. Reason: they test the retired single page at / (design.md 'Base rules changed'); they keep passing against tag base-0.1.0 (18/18 verified). Decided by LEAD in the dark run.
AMEND: acceptance/base-0.1.0/helpers.js line 3 - import path '../scripts/serve.js' became '../../scripts/serve.js' (move only).
AMEND: .holdout-hidden/browser.test.js line 8 - import path now '../acceptance/base-0.1.0/helpers.js' (move only; gitignored file).
AMEND: changes/1/design.md - added Rules 102 (90-day absolute session cap) and 103 (pending Undo sent with keepalive on pagehide). Reason: LEAD triage decisions of the design phase that were not in the architect's text. Done by LEAD after the ledger was written; hidden and acceptance tests for both are requested from the test authors.
AMEND: changes/1/design.md - Rule 100: startServer accepts a webhookSecret option (env var and random fallback unchanged); Interfaces: limitSuffix(plan, countAfterAdd) signature fixed. Reason: the independent hidden-test check found tests depending on call forms and an env var the design left open. By LEAD.
- Independent hidden-test check (fresh tdd-guide, read-only, 225k tokens): 0 wrong expected values; 4 HIGH weaknesses (webhook secret passing, accepted-signature check too loose, dedupe check passes when nothing is stored, logging check only negative), 6 MEDIUM (deletion rate-limit disagreement between two files, invented signatures and field names, crypto monkeypatch, deletion event not in the design, timing-ratio flake), LOW (vacuous asserts, missing citations), and security gaps: billing owner-only and cross-household confirm, mass assignment, error leakage, /dev auth, more rate limits, static scans. All sent to the owning test authors.
AMEND: changes/1/design.md - Rule 84: webhook event JSON shape fixed ({id,type,created,data:{householdId,subscriptionId?,sessionId?,cancelAtPeriodEnd?}}); unknown type or unknown household/subscription is stored and ignored with 200. Reason: requested by the HC test author; the design left it open.

## Test phase summary (before build)
- Acceptance (acceptance/change-1): 8+7+8 files, 67+ tests, all RED (startApp: server module not found), verified by LEAD. Hidden suites (.holdout-hidden/change-1): ha-* 140 tests, hb-* 44, hc-* 75 (all RED, none a test bug per authors and an independent checker). Base hidden and acceptance suites pass against tag base-0.1.0 only.
- Token estimate at this point (harness-reported sums): about 1.75M of the 4M cap for this change run.
Gate: builders see design.md, ux.md, tokens.md, acceptance/change-1/ and tests/ only. Hidden suites are run by LEAD, never by a builder (discipline, not enforcement).

## Build run 1 (T1-T4) - builder tdd-guide, 190.3k tokens
LEAD verified: npm test 249/249, coverage 99% lines (floor 80), AC-J1 1/1. Hidden HA suite run by LEAD: fails with 'sign-up failed: HTTP 404' because sign-up is T5 (run 2): expected, not a product defect. Hidden suites are therefore not run again until run 2.
Builder decisions kept: static HTML shells with strings checked against copy.js by test (Rule 38 vs 37); dev bar stripped in production; added public/server-error.html (Rule 98); engines >=22.13; --disable-warning=ExperimentalWarning works on 22.23.5 (OQ 12 resolved); import_batches may need migration 2 for stored first result (T21); next= keeps path only (Rule 62; Rule 61 /checkout?session= may need a decision in run 4).
New copy needing a human: 404 page text, page titles, placeholder legal text.
Builder slip: wrote two test files after their code (copy, log); logged, not repeated by rule. Stray folder /tmp/.data created by an accidental run from /tmp (deletion was denied to the agent): harmless.

## Build run 2 (T5-T7) - builder tdd-guide, 257.4k tokens
LEAD verified: npm test 348/348; acceptance J1, J2, J3, J5: 6/6. Hidden HA suite run by LEAD (never by the builder): 103/140 pass on first contact; the 37 failures are routes of later tickets (PATCH /api/me, items, invites, join, billing, import, /reminders/off, dev clock), none in scope of T5-T7.
Builder decisions kept: focus goes to h1 only on /app (Rule 80 vs AC-J1.5 conflict: the AC wins); reset revokes all sessions and issues none (Rule 53 vs reset API: API and ux.md win); terms error field named fields.terms; top-level code of a 400 with fields = first field's code.
NEW copy needing a human: generic 429 text, over-1,024-character password text, sign-in countdown text, reset email body, welcome-banner 'Close', outbox labels To:/Subject:.
Running token total (harness-reported): about 2.2M of the 4M cap.

## Build run 3 (T8-T11) - builder tdd-guide, 237.6k tokens
LEAD verified: npm test 404/404; acceptance J1-J7 + J12: 21/21; hidden items/isolation/pure-module suites: 26/27 (the failure is the members and invites routes: run 4).
Bug the builder found and fixed: an add pressed while a POST was still running was dropped and the 201 cleared what was typed since; adds now queue.
Builder decisions kept: a soft-deleted item is 'not found' (404, same as unknown id); PATCH checks id (404/410) before validation; 404 on Save treated like 410 (J7.4 text); during a pending Undo the counter shows visible rows but the server still counts the item (an add at exactly 30 fails until the DELETE is sent); a 401 on the deferred DELETE saves drafts and goes to sign-in; 400 field codes: name required, expiry invalid.
NEW copy needing a human: 'You are no longer a member of your household.' (fallback).
Not done yet: poll, announcer, 'Updated...' line, offline banner (T22), Free-limit warnings (T14).
Running token total: about 2.44M of the 4M cap.

## Build run 4a (T14-T16 billing) - builder tdd-guide, 237.6k tokens
LEAD verified: npm test 504/504; acceptance J1-J7, J12, J14, J15 pass, J13 passes steps 1-3 and fails at step 4 (needs the invite area, run 4b). Hidden billing/limits suites run by LEAD: 32/39 pass; the 7 failures need members, invites or the Eat-first window setting (run 4b, T17).
Builder decisions kept: owner-only error is 403 owner_only; limit warning at 30 reads '0 left on Free. Upgrade for unlimited items.'; a repeated idempotency key returns the stored session even after upgrading, a new key gets 409; any member may use the dev clock control (Rule 63 'the caller's household'); a valid signature with bad JSON or without id/type gets 400 bad_json; cancel/resume state is not repeated in the status region (strict-mode clash; focus change already announces).
Not done: owner deleted/orphaned subscription move (T12/T20).
NEW copy needing a human: 'Plan and billing', 'Clock moved to <iso>.'
Running token total: about 2.68M of the 4M cap. Remaining budget is tight: runs 4b, 5, 6 then review, QA, release, retro. If the cap bites, the later phases will be reported as not done.

## Build run 4b (T12-T13) - builder tdd-guide, 276.6k tokens
LEAD verified: npm test 576/576; acceptance J1-J7, J10-J15: 29/30 then 30/30 after the test author fixed AC-J10 (assertion compared {start,end,len} with {start,end}: a test bug, confirmed by LEAD; the builder did not edit the test).
AMEND: acceptance/change-1/ac-j10-invite-and-join.test.js - the selection assertion now compares only start and end. Reason: test bug (extra len key), proven by LEAD; the product was right. By the test author.
Hidden HB/HC billing suites run by LEAD: 72/77. 3 failures need later tickets (account deletion T20, Eat-first window T17, reminders T18); 2 were TEST bugs in the hidden suite (a miscount of checkout sessions; an undefined variable `sam`), sent to the HC author.
Builder decisions kept: unknown invite code is 404 invite_invalid; members heading always 'of 6'; non-owner on owner-only routes 403 owner_only; sole member joining another household: provider.cancelAtPeriodEnd called after the join commits (failure logged, join stays); 'Make another member owner before leaving.' appears after pressing Leave; expired invite text at sign-up passes through sessionStorage; 'Invite sent to' visible line uses aria-live polite (not the status region).
NEW copy needing a human: Household settings, Join a household, No household, Pending invites, table headers, 'Type the household name to confirm', 'Join household', 'Only the owner can change members and invites.', unknown-invite fallback, invite email subject/body/link text.
Running token total: about 2.99M of the 4M cap. Runs 5 and 6 plus review, QA, release and retro must fit in about 1M: the reviewers will be asked for lean reports, and the review/QA scope is reduced if the cap is near.

## Build run 5 (T17-T22) - builder tdd-guide, 214.8k tokens
LEAD verified: npm test 624/624. The whole hidden suite (HA 140 + HB 44 + HC 75 = 259, never read by any builder) run by LEAD: 257/259 pass. The 2 failures are real product deviations from the design, not test bugs:
 1. POST /api/import with a 100 KiB body gets 413; design.md (Security notes, bodies) says the import cap is 256 KiB (webhook 64 KiB, others 16 KiB).
 2. Rule 60 says one JSON log line per request; the builder made request logging silent in test mode, so 'node scripts/serve.js' with PT_ENV=test writes none. Both go to run 6.
Builder decisions kept (confirmed by LEAD): transaction() joins an outer transaction (db.isTransaction) so account deletion cancels the subscription inside one BEGIN IMMEDIATE; migration 2 adds import_batches.version so a repeated Idempotency-Key replays the first result; dev 'Reminder job ran: N emails written.' not copied into the status region; downloads via /api/export.csv and /api/export.json; poll answers older than this tab's last own write are ignored; Import button hidden when 0 items fit; PATCH remindersOn:false allowed on Free (turning on returns 403).
NEW copy needing a human: Account settings, Account, Eat-first window, Import, Change password, Email reminders, Reminders headings; 'Password changed.', 'Turning reminders off...', 'The copy in this browser was removed.', invalid unsubscribe token text, delete-account 429 text, syncSummary forms, reminder email intro line.
Running token total: about 3.22M of the 4M cap. Remaining plan within about 780k: run 6 (hardening plus the two fixes), one security review (auth, payments, user data), one first-time-user QA walk, release docs, retro. The performance, code-standards and a11y reviewer runs and a second QA round are dropped for budget and listed as not done.

## Build run 6 (T23 + two defects) - builder tdd-guide, 99.8k tokens
LEAD verified: npm test 628/628; coverage 99.69/96.80/98.18; FULL acceptance 67/67; FULL hidden suite 259/259 (run by LEAD, never seen by a builder).
D1 fixed: the import route is POST /api/items/import with a 256 KiB cap (design says so); the brief's '/api/import' is the same route. D2 fixed: 'node scripts/serve.js' logs one JSON line per request in every mode.
T23: J21 text-spacing clip, 44px targets (checkbox, solo links), edit form accessible name, J14 exact plan line, a click-before-load race on /checkout, J10 joined notice no longer copied into the status region.
KNOWN CONFLICT between two acceptance tests (not edited): ac-j23-own-origin.test.js:89 needs the text 'You joined Ana's household.' exactly once, ac-j10-invite-and-join.test.js:82 allows the status region to repeat it (.first()). To pass J23 the builder dropped the screen-reader announcement of the joined notice (visible banner kept, as ux.md J10.4 asks). Fix for the test author: allow .first() in J23:89, then restore the announcement. NOT done (budget). Listed for the owner.
Running token total: about 3.32M of the 4M cap.

## Review and QA round (change 1)
Tokens: security-reviewer 131.5k, spec-reviewer 62.2k, QA walker 93.5k = 287k. Running total about 3.61M of the 4M cap. See reviews.md for the triage.
AMEND: changes/1/ux.md - appended 'Navigation and confirmation': account menu links to the four settings pages, 'Back to the list' on every settings page, confirmation dialog for 'Make <name> owner', absolute invite URL. Reason: the independent QA walk found these unreachable or unsafe; scripted tests visited the URLs directly. LEAD, dark run (two-way).

## Release, retro and totals
Release: doc-updater (haiku) rewrote README.md and CHANGELOG.md (0.2.0) after the spec reviewer found the README still described the base product. LEAD cold-checked: a clean copy of the committed files, npm ci (0 vulnerabilities), node scripts/serve.js as the README says: / 200, /signup 200, /app signed out 303; /dev/api/outbox answers 200 in development mode, as the README warns.
Fix round after QA: test author wrote ac-j24 first (3 tests RED for the right reasons), builder implemented the account menu, 'Back to the list', the Make-owner confirmation dialog and the absolute invite URL (58k). One older test (ac-j11 'Make Sam owner') contradicted the amendment and was updated by the test author:
AMEND: acceptance/change-1/ac-j11-members-remove-leave.test.js - 'Make Sam owner' test now expects the alertdialog and confirms it. Reason: ux.md amendment (QA finding); the old test said 'no dialog is listed'. By the test author.
Gate skipped (dark run): accepted. SKIPPED, NOT APPROVED. The owner has not used the result.
Final LEAD-verified state: unit 640/640, coverage 99.7/96.8/98.2, acceptance 70/70, hidden 259/259, cold README start OK.
Tokens (harness-reported, cumulative per agent): discover 36k; ux 93k (+ one unreported fix round); look 87k; design 185k; plan and tests 1,342k (planner 84k, helpers 90k, A1 159k, A2 132k, A3 130k, HA 169k, HB 143k, HC 210k, hidden-test checker 225k); build 1,572k (runs 1 to 6, 190k 257k 238k 238k 277k 215k 100k and a 58k fix round); review and QA 287k; release 42k; retro 33k. TOTAL about 3.7M of the 4M cap.
Not done (budget): code-standards, a11y and performance reviewers; a second independent QA walk after the fix round; the joined-notice announcement fix; low QA findings (members table squeeze, tape above the name, email as display name, Reminders 'On' on Free, duplicate TEST MODE text, reminder email content); security items 7 to 10 in reviews.md.

## Change run 1, follow-up run ("close the open QA and review items", owner choice, dark run)
Setup: tag base-0.1.0 recreated locally from origin/accepted-base (not pushed). node_modules is an untracked symlink dir (playwright from /opt/node-tools, @axe-core/playwright installed in the scratchpad); the first acceptance baseline failed 24/24 only because playwright was not resolvable.
AMEND: design.md section 103a (Rules 53 wording, 55 Origin accepts 127.0.0.1 and localhost on the same port, 57 new row password-change limit 5 per 10 min, tick purge). LEAD, before any test or code.
AMEND: acceptance/change-1/ac-j23-own-origin.test.js:89 - `.first()` added (sanctioned by the owner's task; resolves the J23/J10 conflict). By the test author.
AMEND: tests/client-auth.test.js - 'joined' notice is now announced (old assertion contradicted reviews.md row 5). By the test author.
Roles: test author (red tests first, each round), builder (separate agent, no test edits), reviewers code / a11y / performance (read-only), QA walker 2 (did not read tests). All foreground except the first test author launch.
Rounds: R1 ac-j25 + 3 unit files (items 1 to 3 of the task); reviews; R2 ac-j26 + 3 unit files (a11y, code, perf findings); QA walk 2; R3 ac-j27 (household width, email wrap, brand link).
Lesson (again): R1's members-table test only measured mid-word breaks and passed while the owner actions were cut off; the a11y review and QA walk 2 caught it; R2 and R3 tests use real-world data and viewport bounds.
Decisions kept: email as display name NOT changed (ux.md and design.md say 'display name or email', memberLabel/householdNameFor; hidden suite cannot be run here): OWNER DECISION, and note QA 2 F2: a deleted owner's email remains in the household name for the remaining members. Reminder email date format is ISO on its own line after the item line (ac-j16 pins the item line). remind.js: PT_ORIGIN, else PT_PORT, else no link. Reminders status copy and the transfer copy are NEW copy needing a human ('Saved. Reminders are on/off.', '<name> is now the owner.', 'Expires <date>', 'Open Pantry Timer: <url>').
Not done, by choice (logged): static asset caching and gzip (changes the no-store headers that design Rules cover; owner decision), reminder tick scan at thousands of paying households, early 304 in the poll, list diff rendering, Undo bar position and keyboard focus after Remove (matches ux.md J6b), heading focus ring for mouse users, 'Members (2 of 6)' on Free (earlier decision), unpadded dates and Eggs/eggs (accepted), focus on h1 on three settings pages after load (ux.md says h1; not WCAG failure), reading order tape-then-name.
Tokens this follow-up (harness-reported, cumulative per agent): test author 237k (3 rounds), builder 164k (3 rounds; round 1 169k as a separate agent run), code reviewer 117k, a11y reviewer 151k, performance reviewer 159k, QA walk 187k. About 1.2M of the 2M budget; the LEAD's own context is not reported. Previous change run total about 3.7M.
Final verified by LEAD after the last commit: unit 659/659, coverage 99.52 / 96.50 / 97.68, acceptance 94/94 (axe included). Hidden suite (259) NOT run: it is not in this repository. Gate skipped (dark run): accepted.
