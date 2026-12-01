# Reviews and QA (change 1): LEAD triage

Reviewers (parallel, report only): security-reviewer 0/0/1/3 (131k tokens), spec-reviewer 0/1/1/3 (62k), QA walker (independent, did not read tests) 1 HIGH, 2 MEDIUM, 7 LOW (94k). Dropped for budget: code-standards reviewer, a11y reviewer, performance reviewer (axe runs in AC-J21 and the base performance fix carried over). ux.md and design.md were given as hard requirements; nothing was escalated against them except the notes below.

| # | Sev | Source | Finding | Decision |
|---|---|---|---|---|
| 1 | HIGH | QA | No link from the UI to Plan, Household, Reminders, Account/export/delete; the account menu only offers Sign out; settings pages have no way back to the list. Upgrade, invite, export, delete are unreachable by clicking. All scripted tests went straight to /settings/*. | FIX (round 1): ux.md and design amended; new acceptance check by clicks |
| 2 | MEDIUM | QA | 'Make X owner' acts in one click with no confirmation; ownership moved by a mis-click | FIX (round 1): confirmation dialog |
| 3 | MEDIUM | QA | Invite link shown and copied as a relative path (/join/CODE), useless to paste | FIX (round 1): absolute URL from the request origin |
| 4 | HIGH | spec-reviewer | README.md still describes the base product ('no accounts, no server'), lists no stubs, nothing on node scripts/serve.js or file:// | FIX in release phase (README and CHANGELOG rewrite) |
| 5 | MEDIUM | spec, a11y | 'You joined...' notice no longer announced to screen readers (builder workaround for a conflict between ac-j23:89 and ac-j10:82) | LOGGED for the owner; fix is: test author allows .first() in J23:89, then restore the announcement. Not done (budget) |
| 6 | MEDIUM | security | Without PT_ENV the server starts in development mode and /dev/api/outbox exposes every mailed token without a session. Spec-sanctioned (Rules 96/97) | OWNER DECISION for any real use: refuse to start without an explicit PT_ENV, or require PT_ENV=production. README states it |
| 7 | LOW | security | no attempt limit on the current password in POST /api/me/password (Rule 57 has no row) | LOGGED: needs a spec amendment; reuse the deletion limiter (5 per 10 min) |
| 8 | LOW | security | Rule 53 wording vs behaviour on reset: code deletes all of the user's sessions and sets none (matches ux.md J5.4) | LOGGED: change Rule 53's wording |
| 9 | LOW | security | rate-limit maps and unsubscribe tokens grow without cleanup | LOGGED: purge in the scheduler tick |
| 10 | LOW | security | pages opened at http://localhost:PORT get 403 on every write (Host allows localhost, Origin check only 127.0.0.1) | LOGGED: README says to use the printed 127.0.0.1 URL |
| 11 | LOW | QA | members table squeezes columns at 1280 (broken words); tape strip sits inline touching the name instead of above it (brief); email shown as display name and household name when no display name; Reminders shows On on Free; duplicate TEST MODE text; unpadded US dates; reminder email lists no dates and no app link; Eggs/eggs both allowed | LOGGED, not fixed (budget). Dates follow the browser locale as the owner accepted |
| 12 | LOW | spec | counter shows visible rows during a pending Undo while the server still counts the item | LOGGED, accepted for the MVP |

Open: CRITICAL 0, HIGH 2 (rows 1 and 4; row 1 in fix round 1, row 4 in the release phase)

## Follow-up run: status of the open rows
| Row | Status |
|---|---|
| 5 announcement | FIXED (ac-j23 .first(), ac-j25 a, announcesNotice restored) |
| 7 password attempts | FIXED (design 103a, 5 per 10 min, tests/followup-password-limit) |
| 8 Rule 53 wording | FIXED in design.md |
| 9 purge | FIXED (limiters, unsubscribe tokens, expired sessions; independent tasks) |
| 10 localhost Origin | FIXED (Rule 55 amended) |
| 11 members table, tape above name, Reminders On on Free, duplicate TEST MODE, reminder email | FIXED (ac-j25, j26, j27) |
| 11 email as display name | NOT CHANGED, owner decision (spec says display name or email; QA 2 F2: departed owner's email stays in the household name) |
| 11 dates, Eggs/eggs | accepted by the owner |
Reviews: code-reviewer 0 HIGH (remind.js port fallback fixed), a11y 1 HIGH (members table, fixed in R2/R3) 3 MEDIUM (fixed), perf 0 HIGH (caching/gzip and tick scale logged). QA walk 2: 0 HIGH, F1 F3 F5 fixed, F2 F4 F6 F7 F8 F9 logged (decisions.md). Not re-walked by a person after R3: the layout of /settings/household at 1280 was only checked by ac-j27.
