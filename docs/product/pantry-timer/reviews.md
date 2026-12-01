# Reviews (phase 6): LEAD triage

Reviewers (parallel): code-reviewer R-code (0/0/1/6), spec-reviewer R-spec (0/0/1/5), security-reviewer R-sec (0/0/1/5), a11y-architect R-a11y (0/0/2/3), performance-optimizer R-perf (0/1/1/3).
ux.md was given to every reviewer as a hard requirement list. No reviewer found a contradiction, so nothing was escalated.

| # | Sev | Source | Finding | Decision |
|---|---|---|---|---|
| 1 | HIGH | R-perf | new Intl.DateTimeFormat per row per render; 25 of 34 ms at 500 items, 224-284 ms on a 4x slow CPU | FIX: cache one formatter per locale (inside Rule 24) |
| 2 | MEDIUM | R-a11y, R-spec | date input's calendar-button Tab stop has no app focus ring (ux.md: ring on every control) | FIX: CSS for date input focus-within and the picker indicator; screenshot every stop |
| 3 | MEDIUM | R-a11y | name and badges are adjacent inline spans with no whitespace; read as "MilkExpiredEat first" | FIX: text node space between spans |
| 4 | MEDIUM | R-sec | lockfile root says "latest" for axe; two playwright-core versions; engines >=22.8 vs axe needs >=22.12 | FIX: pin playwright-core 1.63.0, engines >=22.12, regenerate lockfile, check npm ci |
| 5 | MEDIUM | R-code | onRemove captures the removed item through a closure variable; can announce "Removed ." | FIX: read the name from state before the call; fixed fallback |
| 6 | LOW | R-a11y | ul list-style none loses list semantics in Safari | FIX: role="list" |
| 7 | LOW | R-a11y | placeholder colour not set | FIX: input::placeholder colour from --muted, opacity 1 |
| 8 | LOW | R-sec | nextId = MAX_SAFE_INTEGER makes the next save unreadable | FIX: reject nextId >= MAX_SAFE_INTEGER on load, unit test |
| 9 | LOW | R-spec | design.md Rule 25 says spans are direct children of li; Look B and the builder use div.info; ux.md wins | DOC FIX: reword Rule 25 (AMEND logged) |
| 10 | LOW | R-a11y | typing only spaces clears the name error | NOT APPLIED: Rule 13 says "non-empty value"; changing it is a design change; logged |
| 11 | LOW | R-sec | mutate overwrites an unreadable key without backup | NOT APPLIED: design Open question 2 (owner) |
| 12 | LOW | R-sec | bidi/format characters kept in names | NOT APPLIED: design Open question 6 (owner) |
| 13 | LOW | R-sec | serve.js sends no security headers | NOT APPLIED: test server only; hosting headers are an owner question |
| 14 | LOW | R-code | storage note text duplicated in markup and script; save() boolean ignored; loaded.mode unused; render looks up #empty; onInput closure style | NOT APPLIED: cosmetic; logged |
| 15 | LOW | R-spec | main.js wiring (note swap, 250 ms message) is tested only by the hidden suite | LOGGED: visible test left for a later change |
| 16 | LOW | R-perf | whole list re-rendered on each change; startup loads 8 files; focus lookup scans list | NOT APPLIED: fine to ~1000 items after fix 1; modulepreload touches SC10 wording (owner) |
| 17 | LOW | R-spec | TASKS.md is a hand-written status file | LOGGED: product-tree deviation, acceptable only because there is no GitHub here; delete before publishing |

Fix round 1 applied by the builder (items 1-8), verified by LEAD: unit 127/127, coverage 100% on pure modules, acceptance 16/16, holdout 50/50, one playwright-core, npm ci OK, date-field focus ring seen in screenshots at all four Tab stops (the app ring around the field; the calendar icon also gets the browser frame).
Builder extras: resetDateFormatters() called on visibilitychange (a cached formatter keeps the time zone it was built with); new text "Item removed." is a fallback not in ux.md copy: owner approval needed before publishing; builder could not rm -rf node_modules (permission), so the lockfile was updated in place and npm ci verified.

Open: CRITICAL 0, HIGH 0
