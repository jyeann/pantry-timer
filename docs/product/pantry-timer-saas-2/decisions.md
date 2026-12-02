# Decisions: pantry-timer-saas-2

Spec issue: #1
Look: A (picked by the owner in chat, 2026-12-01; the design-approved label is still the owner's to add)

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Look | A strict reference / B Inter + larger corners / C no gradient accents | pending | Owner chooses (kickoff `look: me`; an agent vote never passes a design gate). Lead recommends B, labelled uncalibrated: A's 2.4 px and 4 px corners look square against the "rounded" reference; B's fonts need no licence; C is the fallback if pink and red are rejected | owner (not yet decided); recommendation by LEAD | one-way |
| Phases 1 and 2 form | full agent runs / cut-down by LEAD | cut-down brief.md and ux.md by LEAD | scoped to the look gate; `product-scoper` and `ux-designer` not run; owner has not approved the scope | LEAD | two-way |
| Key screens | household list, sign up, landing, pricing | household list and sign up | list is the main screen, sign up the first form; both have all six states | LEAD | two-way |
| Primary button fill | white (rule 2) / accent | accent with near-black text | accent is the token's primary highlight; white on accent fails AA (4.04) | LEAD; open for the director | two-way |

## Round 2 (2026-12-01)
Look: A (see Round 3).

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Redo the looks from the real site | keep round 1 / measure the reference and rebuild | rebuild (round 2) | owner pointed out the gap to the real site; round 1 was built from tokens alone | owner asked, LEAD did | two-way |
| Reference source | fetch lovable.dev / use the owner's screenshot | owner's screenshot | the site returns a Cloudflare challenge to scripts; no attempt made to bypass it | LEAD | two-way |
| Token changes | edit tokens.json / overlay file of proposals | overlay `tokens.round2.json`, status proposed | tokens.json is the director's; proposals need sign-off | LEAD; open for the director | two-way |
| Primary button | accent (round 1) / near-black pill | near-black pill, fill `color.text` | measured on the reference; also removes the white-on-accent contrast failure | LEAD; open for the director | two-way |
| Network | leave blocked / add lovable.dev | added lovable.dev and www.lovable.dev to the personal environment "Claude Setup" (approved by the user at the prompt) | needed to try fetching the reference; did not work around the bot challenge | LEAD, approved by the owner | two-way |
| Button edge | reference hairline #C5C5C5 (1.7 to 1) / muted grey #636363 (6.0 to 1) | muted grey | round 2 a11y review R2-01; WCAG 1.4.11 | LEAD; open for the director | two-way |
| Round 2 a11y review | sample / all six files at 600, 768, 375 | all six files, plus reflow at 320 and text-only 200% | owner asked for every page, not one | owner asked, LEAD ran | two-way |

## Round 3 (2026-12-01)
Look: A

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Look | A measured reference / B Inter, rounder / C no gradient | A | owner's own pick in chat ("pick a"); it matches the lead's uncalibrated recommendation, but the owner decided. The gate label `design-approved` is not added | owner | one-way |
| Screens designed | key screens only / every page | every page of the product (16 pages with look A, plus the two key screens from round 2) | owner asked "Design all the product pages too"; changes the kickoff choice `design: key` to every screen | owner | two-way |
| Pages source | invent / `pantry-timer/changes/1/ux.md` | copy and states taken from changes/1 ux.md; where it gave none I wrote short copy and marked it in the page | no new product behaviour | LEAD | two-way |
| Delete-account section | red / heavy border and icon | thick near-black border, icon and heading | rule 3: no red for state | LEAD; open for the director | two-way |
| Members table | table at 600 px and up, cards below | as in ux.md J11, wrapped in a keyboard-scrollable region so large text does not scroll the page | WCAG 1.4.10 data-table exception | LEAD | two-way |

## Phases 3 and 4a (2026-12-01)
Spec issue: #1
Look: A
design-approved label: added by the owner on jyeann/pantry-timer#1.

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Run kind | rebuild / re-skin the existing product | re-skin: class names, one stylesheet, one script; behaviour and copy untouched | the brief says the new work is the look; 26 journey tests pin the behaviour | LEAD | one-way |
| Stack | `node` (proven) / `vitest-stryker` (experimental) / CSS framework on `node` | `node` (proven), no new runtime dependency | product already runs on it; nothing here needs a bundler | LEAD | two-way |
| Colour scheme | light only / design dark first | light only, dark half of AC-J21 amended | no dark tokens exist or were approved; ADR 0003 | LEAD proposes, owner decides at spec-approved | one-way |
| Font | self-host Inter / system fonts / licence Camera | self-host Inter (open licence), `font-src` own origin; ADR 0002 | the approved pages are drawn in Inter; security header changes | LEAD proposes, owner decides at spec-approved | one-way |
| Tokens in the product | hand-copied values / generated from token files | generated and checked; ADR 0001 | stops drift | LEAD | two-way |
| Weaker gate | none available | `verify.js`, mutation, test-quality, replicates and type check not run | not installed here; same as change 1 | LEAD; owner sees it on the page | two-way |
| architect agent | run / LEAD writes design.md | LEAD wrote it | `architect` not registered here | LEAD | two-way |

## Phase 4b (plan), 2026-12-01
design-approved and spec-approved labels: added by the owner (jyeann) on jyeann/pantry-timer#1, read from GitHub. The owner gave no comment, so the recommended options on the spec page stand: light only (ADR 0003), self-hosted Inter (ADR 0002), the proposed tokens adopted (ADR 0001). Door: one-way for the first two, as logged above.

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Recommended options on the spec page | change / keep | keep, by the label | label added without comment | owner | one-way |
| Tickets | one big / 8 sub-issues of #1 | 8, labelled afk or hitl | tokens, font and core stylesheet block the page tickets | LEAD | two-way |
| Test author | builder / LEAD | LEAD wrote the tests; the builder is a different agent in phase 5 | rule: builder never writes or sees the holdout | LEAD | two-way |
| Hidden tests | none / local only | `.holdout-hidden/saas-2/` (gitignored, local), 4 tests | design.md Testability | LEAD | two-way |
| No harness in this repo | install / run by hand | by hand: no `verify.config.json`, no `pipeline.js`, journeys are the acceptance tests | harness not installed here; same as change 1 | LEAD | two-way |
| Planner agent | run / LEAD plans | LEAD planned | `planner` not registered here | LEAD | two-way |

Test run (RED, each fails because the look is missing, not because the test is broken):
- unit: `tests/look-tokens.test.js` 6 of 6 fail (missing token files, script, tokens.css; old stylesheet); `tests/safety.test.js` look test fails; `tests/http-units.test.js` policy and static-table tests fail; `tests/server.test.js` static test fails; all other unit tests unchanged (baseline 655 pass).
- browser: `acceptance/saas-2/ac-look-pages.test.js` 5 of 5 fail (old dark background, no card on the sign-in form, policy still forbids fonts, members table hidden).
- hidden: 2 of 4 fail (tokens.css missing, fonts folder missing); 2 pass today as guards (no animation yet; skip link already first).

Deviation from `design.md` (approved; not edited, so the approval stands): its "Files that change" says the server is untouched except one header line. In fact `server/http/static.js` (its allowlist serves only app.css, pages and src) must also serve `/tokens.css` and `/fonts/*.woff2`, and the matching unit test is amended. Behaviour of the server is otherwise unchanged. The owner sees this at `accepted`.

AMEND: tests/safety.test.js - the Look 1 token test is replaced by the Look A test (ADR 0001, 0002, 0003)
AMEND: tests/http-units.test.js - CSP font-src becomes 'self' (ADR 0002); the static allowlist test adds /tokens.css and /fonts/*.woff2
AMEND: tests/server.test.js - app.css check no longer expects the Look 1 variable --enamel; tokens.css served

## Run mode: dark run (from 2026-12-01, after phase 4b)
The owner said: "switching this project to dark run." Per ADR-0008 of claude-setup:
- Owner gates still ahead are skipped and written down as skipped, never approved. `design-approved` and `spec-approved` were real owner approvals (labels by jyeann on #1) before the switch and stay that way.
- Gate skipped (dark run): accepted   (to be written when reached; skipped, never approved. No change run may start on it. The owner can review it later.)
- A skipped gate is labelled uncalibrated where an agent judged in the owner's place.
- Hard limits still stop for the owner: login and accounts, payments, user data, data migrations, deploy, secrets, spend, legal. This run touches none of them: it changes styles, markup, one stylesheet generator, a static file list and one security header. Hosting, real payments and real email stay open owner questions.
- Merging: agents merge nothing. The work stays on branch `claude/friendly-dirac-25fpk0`; there is no pull request.
- One-way decisions an agent takes from now are logged here as rows, with their door.
- `hitl` tickets are decided by an agent and logged: #5 (font) was done in the build phase with Latin subsets of the installed Inter files; #11 (side-by-side walk) is done by an independent agent in phase 7, and a manual walk is queued for the owner at `accepted`.
- The mode ends by itself after 24 hours (default) or when the owner says "ask me first". The `.harness/owner-mode.json` file is not written: the harness is not installed in this repository, so the mode is recorded here and followed by the lead agent.

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Run mode | attended / dark run | dark run, GitHub still used for the existing tickets and the spec issue | owner's instruction | owner | two-way |
| Page count | 21 (as written in design.md and the spec) / 20 | 20 HTML pages; the "21" counted app.css by mistake | `ls public` | LEAD | two-way |

## Build phase notes (dark run)
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Where the approved demo and the real page differ in words | change the real copy / keep the real copy | keep the real copy; the demo's different wording (for example "Create your account", the lede under the sign-up heading, "Export any time" on the Household plan, the terms and privacy body text, the "What you get" heading) is the demo's invention | the spec says copy is unchanged and `tests/copy.test.js` pins it | LEAD | two-way |
| Header frame | one shared script / markup on each page | markup on each page (the frame script has only notices and the account menu); the gradient mark is a decorative span | how the product is built | builder, LEAD agreed | two-way |
| Ticket #7 | - | done: 12 public pages restyled; tests 664 pass, 86 journeys pass, 5 look tests pass | verified by LEAD | LEAD | two-way |
| Time-left phrase position on the list row | under the name, as in the approved page / above the name, as pinned by tests | above the name, plain muted text (no tape strip) | `tests/list-view.test.js` pins the row's child order and `ac-j25` requires the phrase above the name at 375 and 1280 px; spec says behaviour unchanged. The owner can ask for the approved order later; two tests would change | LEAD | two-way |
| Token test and CSS ids | forbid `#add-form` style selectors / read declarations only | read declarations only | the test took id selectors for hex colours; fixed in `tests/look-tokens.test.js` | LEAD (test author) | two-way |
| Ticket #8 | - | done: list page restyled (CSS and two HTML files; the client scripts needed no change); 664 unit, 86 journeys, 5 look tests pass; the Free-limit message, offline banner and import panel were not looked at on the real page | verified by LEAD from screenshots | LEAD | two-way |
| Settings sub-navigation and header buttons | add (as drawn in the approved pages) / leave | leave as built | the approved settings pages show a Household / Plan / Reminders / Account row of pills and 'Household list / Settings / Account' header buttons that the product does not have (it has one account menu); adding them is new navigation and new behaviour, not a restyle. A change request if the owner wants it | LEAD | two-way |
| Household page width | 64ch as approved / 96ch as built | 96ch | at 64ch the existing test 'members table at 1280 wide breaks no word' (ac-j25) fails | builder, LEAD agreed | two-way |
| Ticket #9 | - | done: household, plan, reminders and account restyled; members table from 600 px; 664 unit, 86 journeys, 5 look tests pass; checked by screenshot at 768 px | verified by LEAD | LEAD | two-way |
| Hidden test allowed names | `--target` outside the token names / allowed | allowed; the hidden test was wrong | `--target` is the derived 44 px target-size helper (ux.md J21: targets 44 px or larger) that the lead told the builder to generate; `spec.md` rule 1 did not list derived names. Checked against the cited line before the builder was told anything | LEAD (test author) | two-way |
| Ticket #10 | - | done: checkout and outbox restyled; the approved pages' extra strings ('Your order', friendlier times) are not in the product and were not added; the black 'Run reminder job now' sits last because focus order is unchanged | verified by LEAD | LEAD | two-way |

## Phase 6 (review), dark run
| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Findings that contradict the approved design or `ux.md` (dark mode, no-store caching, visual order, focus to h1, the account menu keys) | apply / escalate | escalate to the owner; not applied | the rule is that a finding that contradicts a hard requirement is escalated, not applied | LEAD | one-way (dark mode) / two-way (rest) |
| Reviewer agent types | registered agents / general-purpose with the role file | general-purpose with the role file | the four types are not registered here | LEAD | two-way |
| Font provenance | undocumented / record | recorded: Latin subsets (U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD, all layout features) of the Regular, Medium and SemiBold OTF files of Debian package fonts-inter 4.0+ds-1, made with fontTools subset, flavour woff2; licence text is the package copyright file with the SIL OFL 1.1 text | security review F-2 | LEAD | two-way |
| Hidden-test folder | - | one builder command tried to list `.holdout-hidden/` and the permission check blocked it; the builder says it read nothing. The hidden tests then passed 4 of 4, so nothing was fitted to them | honesty about a near miss | LEAD | two-way |
| Review-fix round | - | done: dialog scroll, duplicate and dead CSS, font preloads; 664 unit, 5 look tests and 4 hidden pass; full journeys re-run after | verified by LEAD | LEAD | two-way |

## Phase 7 (QA), dark run
Independent walk of all 23 journeys through the real UI at 375, 600, 768 and 1280 px (`qa.md`, 19 screenshots): no failed step. 0 CRITICAL, 1 HIGH, 2 MEDIUM, 10 LOW.

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Q-01 HIGH: Undo toast is off-screen on a long list | fix / escalate | fixed in the stylesheet (sticky at the bottom, DOM order kept as `ux.md` J6b requires); the old stylesheet had the same flaw | measured at 375 and 1280 px by the builder; journeys still pass | LEAD | two-way |
| Q-03 MEDIUM: 'Househo/ld' breaks mid-word | fix / accept | fixed: ordinary text breaks only between words, user content still breaks anywhere. Side effect: a very long email in the members table at 600 px scrolls inside its box | `ux.md` needs hostile names to wrap; a message link must not split | LEAD | two-way |
| Q-02 MEDIUM: no header nav or settings tabs as in the approved pictures | build / escalate | escalated (already logged under phase 4: new navigation is new behaviour) | not a restyle | LEAD | two-way |
| Q-04 to Q-13 (LOW) | fix / log | logged in `qa.md`, not fixed: stale sign-in notice, pending invite after joining by link, reset clears both fields, '0 left on Free', outbox button order and doubled subject, plan card layout, password field width at 375, account menu shifts layout, item-not-found page style, reminders already On after upgrade. Most are behaviour that predates the restyle; each can be a change request | not a restyle | LEAD | two-way |
| Ticket #11 (hitl): side-by-side walk | wait for the owner / an independent agent | independent agent did it; a manual walk by the owner is queued for `accepted` | dark run rule for hitl tickets | LEAD | two-way |

## Gates and result (dark run)
- Gate skipped (dark run): accepted
  Skipped, never approved. No change run may start on it. The owner can review it later; a manual walk of the pages next to the approved pictures is queued for them.
- Final gate on the last commit: 664 of 665 unit tests pass (1 skipped), 86 of 86 browser journeys, 5 of 5 look tests, 4 of 4 hidden tests. Not run: `verify.js`, mutation, test-quality, replicates, type check (weaker gate, as in change 1).
- Phase 8: README and CHANGELOG (0.3.0) updated. Phase 9: `retro.md` written; the KPI roll-up was not run (harness not installed).
