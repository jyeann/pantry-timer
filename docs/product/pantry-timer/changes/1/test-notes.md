# Change 1: test notes

Written by the test author (H0). Acceptance and hidden suites are human-owned and read-only during a harness run.

## Suites and how to run them

| Script | Runs | Passes against |
|---|---|---|
| `npm test` | `tests/*.test.js` (builder's unit and integration tests) | the working tree |
| `npm run test:coverage` | the same, with the 80% floor | the working tree |
| `npm run test:acceptance` | `acceptance/change-1/*.test.js`, one file at a time, 180 s per test | the change-1 build (needs `server/main.js`) |
| `npm run test:acceptance:base` | `acceptance/base-0.1.0/*.test.js` (base AC-J1..J12, archived unchanged) | **only tag `base-0.1.0`**: they test the retired single page at `/`, which design.md "Base rules changed or retired" replaces. Run them from a checkout of the tag (`git worktree add ../pt-base base-0.1.0`), not on this branch once the build replaces `/`. |
| `npm run test:holdout` | `.holdout-hidden/*.test.js` and `.holdout-hidden/change-1/*.test.js`, 180 s per test | the base hidden tests cover the frozen pure modules (Rule 101) and keep passing; `.holdout-hidden/browser.test.js` uses the base page, so it only passes against `base-0.1.0` too |

- Timeouts are generous on purpose: sign-up, sign-in, password change and reset run scrypt (Rules 48ff), and browser checks start Chromium.
- `--no-warnings` hides the `node:sqlite` ExperimentalWarning (design.md Open question 12). Drop it if a test needs to see warnings.
- Chromium comes from `/opt/pw-browsers`; never run `playwright install`.
- Until `server/main.js` exists every change-1 test fails at `startApp()` with `server not found: .../server/main.js does not exist yet`. That is the expected red state, not a helper bug.

## Archive of the base suite (T24)

`acceptance/ac-j01..j12-*.test.js` and `acceptance/helpers.js` were moved with `git mv` to `acceptance/base-0.1.0/` without content changes, except these import-path lines (AMEND, logged for LEAD):
- `acceptance/base-0.1.0/helpers.js` line 3: `'../scripts/serve.js'` became `'../../scripts/serve.js'`.
- `.holdout-hidden/browser.test.js` line 8 (gitignored file, not moved): `'../acceptance/helpers.js'` became `'../acceptance/base-0.1.0/helpers.js'`.

## Conventions for the parallel test authors (A1, A2, A3, HA, HB, HC)

- **File names.** Acceptance: `acceptance/change-1/ac-jNN-<slug>.test.js`, two-digit NN (`ac-j01-landing.test.js`). Hidden: `.holdout-hidden/change-1/ha-<slug>.test.js` (auth, sessions, CSRF, rate limits, HTTP), `hb-<slug>` (data, households, items, limits), `hc-<slug>` (billing, reminders, export, deletion, sync).
- **Helpers.** Import only from `acceptance/change-1/helpers.js` (hidden suites: `../../acceptance/change-1/helpers.js`). Do not copy or fork it; ask LEAD for a helper change.
- **Isolation.** One `startApp()` per test file or per test, in `before`/`after` (`app.close()` removes the temp directory). No state is shared between files; never rely on file order. Use one `newPage(app)` (new context) per check (Rule 99).
- **Clocks.** Never call `page.clock.install` again or `setFixedTime`; `newPage` already installed 2026-06-15T12:00-04:00. Move browser time with `page.clock.runFor(ms)`; when the server must agree (session expiry, rate-limit windows, plan end), use `advanceBoth(app, page, ms)`.
- **Seeding.** Accounts through the real API (`apiSignup`, `twoMemberHousehold`), items through `seedItems` (Testability "Seeding"). Use the browser `signup` only where the check is about the sign-up UI.
- **AC-J23.** Every browser check ends with `t.assertOwnOrigin()` (or `await t.close()`, which calls it). AC-J21.6 may add its own `page.route('/api/**', r => r.abort())`; aborts by that route are not counted.
- **Expected values.** Every expected value in a hidden test carries a comment citing its source: `// design.md Rule 56` or `// ux.md AC-J13.1`. No value without a source.
- **Unapproved copy.** For the NEW strings listed in design.md Open question 10 (invalid unsubscribe token, unknown invite code, 429 text outside sign-in, invite email subject and body, `syncSummary` wording, "Only the owner can change the plan.", "No plan end to advance to.", the generic 404 page, cookies-blocked guidance, plural outside J8), assert the error `code` and HTTP status, never the text. Find the invite email by `kind: 'invite'` and `to`, not by subject.
- **Selectors.** Roles and visible text from ux.md, exact where ux.md quotes text. No CSS classes or ids from the build.
- **Names.** Test names describe behaviour: `rejects a write without X-CSRF-Token with 403 csrf_failed`.
- **Never** edit `acceptance/base-0.1.0/`, product code (`src/`, `server/`, `public/`, `scripts/`), or another author's files.
