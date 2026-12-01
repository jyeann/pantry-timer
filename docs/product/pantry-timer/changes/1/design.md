# Pantry Timer change 1: system design (SaaS, local, stubs)

The base app was one static page with `localStorage`. This change puts it behind a local Node server with accounts, a SQLite database, households, plans, a stub payment provider and an email outbox. Everything runs on 127.0.0.1. Nothing is deployed, charged or sent.

Sources: `changes/1/brief.md` (SC1 to SC23), `changes/1/ux.md` (hard requirements: J1 to J23, AC-J1 to AC-J23, states, copy), `changes/1/decisions.md`, `changes/1/screens/tokens.md` with `look-1-masking-tape.html` (Look 1, chosen by LEAD in the dark run), and the base `design.md` (Rules 1 to 30). Where this document and ux.md disagree, ux.md wins and this document has a bug. Base Rules 1 to 30 still hold unless "Base rules changed or retired" says otherwise.

## Stack

Adapter: node (proven)

- **Pick: `node`.** Plain JavaScript ES modules on Node 22.23 (`engines.node ">=22.13"`, the first release where `node:sqlite` needs no flag).
  - Server: `node:http`. Database: `node:sqlite` (`DatabaseSync`). Passwords: `node:crypto` scrypt.
  - Tests: `node:test`. Browser journeys: `playwright` 1.63.0 with `@axe-core/playwright` 4.14.1, both already dev dependencies.
  - **Zero runtime npm dependencies** (Rule 33).
  - Processes run with `--no-warnings`, verified to work with `node:sqlite`. `--disable-warning=ExperimentalWarning` is the narrower option; see Open question 12.
  - Why: the job is a small JSON API, a dozen static pages and one SQLite file. Node's standard library covers HTTP, SQLite, crypto and tests, so there is no supply chain to review.
- **Alternative 1: `node` adapter with Fastify, `better-sqlite3` and `@node-rs/argon2`.** The gate support is the same, since it is the same adapter. Rejected:
  - three runtime dependencies, two of them native builds;
  - the work routing, schema validation and Argon2 would save is small at this size;
  - it breaks the owner's "zero runtime dependencies if at all possible".
- **Alternative 2: `vitest-stryker` (experimental) for a React client, plus a separate API.** The gate runs every check, including Stryker mutation, which installs from npm. Rejected:
  - it needs a bundler and a build;
  - the client would be rewritten, so the tested base view code and Look markup would not be reused;
  - the TypeScript 6 pin is a known trap;
  - the adapter is fixture-proven only.

| Check | Runs here? | How |
|---|---|---|
| Unit and integration tests | yes | `npm test` = `node --no-warnings --test "tests/**/*.test.js"` |
| Coverage | approximate | `npm run test:coverage`: Node experimental coverage over `src/**` and `server/**`, excluding `src/client/pages/**`. Floors: lines 80, branches 70, functions 80. |
| Acceptance journeys (AC-J1 to AC-J23, with axe) | yes | `npm run test:acceptance` = `node --no-warnings --test --test-concurrency=1 "acceptance/change-1/*.test.js"`, using Chromium from `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` |
| Holdout | by hand only | `npm run test:holdout`; the base holdout tests import the unchanged base modules |
| Mutation, test-quality, replicates | no | verify.js is absent |
| Type check | no | not configured (JSDoc only) |

Weaker gate: verify.js, mutation, test-quality, replicates and type check are not available in this sandbox. Coverage comes from Node's experimental coverage, not verify.js. Holdout runs only by hand. Record this in decisions.md, and in `verify.config.json` `weakerGate` if the harness is added later.

## Architecture

```
 Browser (Chromium; every request goes to 127.0.0.1:<port>)
 +-------------------------------------------------------------------------------+
 | public/<page>.html  (static shells, no user data)   public/app.css (Look 1)  |
 | src/client/pages/<page>.js -> src/client/*.js (api, forms, list, undo, poll)  |
 |   imports src/shared/*.js (copy, plans, zone, validate, eat-first, ...)       |
 |   imports base src/{dates,status,items,storage}.js  (UNCHANGED)               |
 | localStorage 'pantry-timer' = base-app list, read only for the J8 import      |
 +-----------------------------------+-------------------------------------------+
            same-origin fetch, JSON | cookie pt_session (HttpOnly, Strict) + X-CSRF-Token
            poll GET /api/items every 10 s with If-None-Match (ETag from household.version)
 +-----------------------------------v-------------------------------------------+
 | node:http server  server/main.js  bound to 127.0.0.1 only                     |
 | pipeline: Host check -> security headers/CSP -> size limits -> route ->       |
 |           Origin + CSRF (writes) -> session -> rate limit -> handler          |
 | routes:  pages (static shells + auth redirects) | /api/* JSON | /dev/* (dev,  |
 |          test) | /__test/* (test only)                                        |
 | services: account, household, items, import, billing, reminders, export      |
 | repos: prepared statements only -> node:sqlite DatabaseSync ->                |
 |        PT_DB_PATH (.data/pantry-timer.db, WAL, foreign_keys=ON)               |
 | BillingProvider <- stub-provider (in process) -- signed event -->             |
 |        handleBillingEvent()  <-- also POST /api/billing/webhook (same code)   |
 | MailTransport <- outbox: JSON lines in PT_OUTBOX_PATH (.data/outbox.jsonl)    |
 |        read by /dev/outbox                                                    |
 | scheduler (every 60 s, injected timers): reminders (scheduled), billing tick, |
 |        purge                                                                  |
 | clock: real time, or PT_NOW (test), plus an offset (dev, test)                |
 +-------------------------------------------------------------------------------+
 scripts/serve.js = entry (start).  scripts/remind.js = one reminder run against PT_DB_PATH.
```

One process, one SQLite file, one outbox file. Pages are static HTML; data arrives only through the JSON API and reaches the DOM through `textContent` (Rule 20, extended by Rule 37).

## Module layout

```
package.json        "type":"module", engines >=22.13, NO "dependencies".
                    devDependencies: playwright 1.63.0, playwright-core 1.63.0, @axe-core/playwright 4.14.1.
                    scripts: serve, remind, test, test:coverage, test:acceptance, test:holdout.
public/             index.html (landing), signup, signin, forgot, reset, app (the base index.html, moved and
                    restyled), app-item (/app/items/:id not-found shell), settings-account, settings-household,
                    settings-plan, settings-reminders, checkout, join, no-household, reminders-off, terms,
                    privacy, outbox (dev), not-found. Plus app.css: the Look 1 tokens; replaces base app.css.
src/dates.js src/status.js src/items.js src/storage.js   BASE, BYTE-IDENTICAL (Rule 101).
src/shared/         pure, no DOM, no clock reads. Imported by server and client:
  copy.js           every visible string and the message builders (Rule 38).
  plans.js          PLANS, effectivePlan, addCheck, effectiveWindow, counterText, limitSuffix.
  eat-first.js      statusForWindow(days, windowDays).
  zone.js           todayInZone(now, tz), isValidTimeZone(tz), localDateOfInstant(iso, tz).
  validate.js       normaliseEmail, emailProblem, passwordProblem, normaliseDisplayName, householdNameFor.
  people.js         memberLabel(user | null).
  import-plan.js    importPlan({plan, serverCount, localItems}).
  sync-summary.js   syncSummary(changes).
  paths.js          safeNextPath(raw), NOTICE_KEYS.
src/client/         browser only:
  api.js            fetch wrapper; same-origin paths only; CSRF header; 401, 5xx and network handling.
  forms.js          field errors (generalised from base view.js), error summary, show/hide password,
                    typed confirmation.
  dialog.js         alertdialog with inert background.
  list-view.js      list render (Rule 75), from base view.js.
  undo.js           createUndo({timers, onCommit}): the J6b timer state machine.
  poll.js           createPoller({timers, doc, fetchList}).
  announcer.js      createAnnouncer({now, timers, write}): 30 s batching.
  drafts.js         sessionStorage drafts (J4.6).
  import-panel.js   J8 panel; reads localStorage through base parseStored.
  frame.js          header, account menu, dev bar, footer, notices.
  pages/<page>.js   one entry module per page; createPage({now, doc, fetch, timers, storage}).
server/
  main.js           startServer(options) -> {server, url, origin, db, clock, close}.
  config.js         loadConfig(env): modes, paths, secrets and the guards in Rules 31 and 97.
  clock.js          createClock({fixed, allowOffset}); the only file allowed to read real time.
  db.js, migrations.js   open, pragmas, numbered migrations in one transaction.
  http/             router.js, body.js (limits), security.js (headers, CSP, Host, Origin, CSRF),
                    cookies.js, static.js (allowlist), pages.js (page table and redirects).
  auth/             passwords.js (scrypt), sessions.js, tokens.js, rate-limit.js.
  repos/            users, households, memberships, items, invites, billing, audit, reminders.
  services/         account, household, items, import, billing, reminders, export, purge.
  billing/          provider.js (interface), stub-provider.js, events.js (sign, verify, dispatch).
  mail/             transport.js (interface), outbox.js (JSONL), templates.js.
  jobs/             scheduler.js.
  log.js            redacting JSON-line logger.
scripts/serve.js    CLI entry. Keeps `export async function start(port, options)` returning the http.Server.
scripts/remind.js   one reminder run (default: forced; --scheduled applies the 08:00 gate and dedupe).
tests/              unit and integration tests (node:test) for each module above, plus safety.test.js.
acceptance/change-1/  human-owned AC-J1..AC-J23 checks and helpers.js. Read-only during a harness run.
.data/              gitignored: database, outbox, nothing else.
```

**What the base files become:**
- `index.html` moves to `public/app.html`, gets the frame, and loses its CSP meta (the header replaces it, Rule 93).
- `app.css` is replaced by `public/app.css` (Look 1 tokens).
- `view.js` becomes `src/client/list-view.js` and `forms.js` (deleted at the end).
- `main.js` becomes `src/client/pages/app.js` (deleted).
- `scripts/serve.js` becomes the product entry.
- `dates.js`, `status.js`, `items.js` and `storage.js` are unchanged.

## Interfaces (new pure functions; JSDoc in code, TypeScript notation here)

```ts
type PlanId = 'free' | 'household';
type Role = 'owner' | 'member';
type ServerItem = { id: number; name: string; expiry: IsoDate; addedBy: string | null };  // null = former member
statusForWindow(days: number, windowDays: 1|2|3|4|5|6|7): Status       // {...statusFor(days), eatFirst: days <= windowDays}; RangeError otherwise
todayInZone(now: Date, timeZone: string): IsoDate                     // Intl.DateTimeFormat('en-CA',{timeZone,...}).formatToParts
localDateOfInstant(iso: string, timeZone: string): IsoDate
isValidTimeZone(tz: unknown): boolean                                 // string <= 64 chars and accepted by Intl.DateTimeFormat
normaliseEmail(raw: string): string                                   // NFC, trim, lower-case
emailProblem(raw: string): null | 'invalid' | 'too_long'
passwordProblem(pw: string): null | { code: 'too_short'; length: number } | { code: 'too_long' }
normaliseDisplayName(raw: string): string                             // strip \p{Cc}, trim, cap 60 code points, trim
householdNameFor(u: { displayName: string; email: string }): string   // "<label>'s household", label cut so total <= 60 code points
memberLabel(u: { displayName: string; email: string } | null): string // displayName || email; null -> 'a former member'
PLANS: { free: { members: 1, items: 30, reminders: false, customWindow: false },
         household: { members: 6, items: 1000, reminders: true, customWindow: true } }
effectivePlan(sub: Subscription | null, nowIso: string): PlanId       // Rule 66
limitSuffix(plan: PlanId, countAfterAdd: number): string        // Rules 70, 72; '' when no suffix applies (LEAD amendment: signature fixed)
addCheck(p: { plan: PlanId; count: number; adding: number }): { ok: true } | { ok: false; code: 'limit_items' | 'limit_fair_use'; room: number }
effectiveWindow(plan: PlanId, stored: number): number                 // free -> 3
importPlan(p: { plan: PlanId; serverCount: number; localItems: Item[] }): { fit: number; items: Item[] }  // first `fit` by sortItems
plural(n: number, word: 'item' | 'email'): string                     // "1 item", "N items"
safeNextPath(raw: unknown): string                                    // Rule 61
addMonthsUtc(iso: string, n: number): string                          // day clamped to the month's length
csvCell(v: string): string; toCsv(rows: string[][]): string           // server/services/export.js, Rule 91
```

## Data model (SQLite, every table STRICT, `PRAGMA foreign_keys=ON` on every connection)

Timestamps are ISO-8601 UTC text with milliseconds (`2026-06-15T16:00:00.000Z`), so they sort as text. Expiry dates are IsoDate. Ids are `INTEGER PRIMARY KEY AUTOINCREMENT`, so they are never reused (base Rule 10, now kept by the server).

| Table | Columns and constraints | Indexes |
|---|---|---|
| `users` | `id`; `email TEXT NOT NULL UNIQUE CHECK(length(email) BETWEEN 3 AND 254)` (normalised); `password_hash TEXT NOT NULL`; `display_name TEXT NOT NULL DEFAULT '' CHECK(length(display_name) <= 60)`; `time_zone TEXT NOT NULL DEFAULT 'UTC'`; `eat_first_days INTEGER NOT NULL DEFAULT 3 CHECK(eat_first_days BETWEEN 1 AND 7)`; `reminders_on INTEGER NOT NULL DEFAULT 1 CHECK(reminders_on IN (0,1))`; `former_household_name TEXT`; `former_reason TEXT CHECK(former_reason IN ('removed','left'))`; `created_at`; `password_changed_at` | UNIQUE(email) |
| `households` | `id`; `name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 60)`; `version INTEGER NOT NULL DEFAULT 1` (sync counter, Rule 43); `created_at`; `orphaned_at TEXT` | `(orphaned_at) WHERE orphaned_at IS NOT NULL` |
| `memberships` | `user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE` (one household per user); `household_id INTEGER NOT NULL REFERENCES households ON DELETE CASCADE`; `role TEXT NOT NULL CHECK(role IN ('owner','member'))`; `joined_at` | `(household_id, joined_at, user_id)`; `UNIQUE(household_id) WHERE role='owner'` |
| `items` | `id`; `household_id NOT NULL REFERENCES households ON DELETE CASCADE`; `name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100)`; `expiry TEXT NOT NULL CHECK(expiry GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')`; `added_by_user_id INTEGER REFERENCES users ON DELETE SET NULL`; `created_at`; `updated_at`; `updated_by_user_id ... ON DELETE SET NULL`; `deleted_at TEXT`; `deleted_by_user_id ... ON DELETE SET NULL` | `(household_id, expiry, id) WHERE deleted_at IS NULL`; `(deleted_at) WHERE deleted_at IS NOT NULL` |
| `sessions` | `token_hash BLOB PRIMARY KEY` (SHA-256 of the cookie value); `user_id NOT NULL REFERENCES users ON DELETE CASCADE`; `csrf_token TEXT NOT NULL`; `created_at`; `last_seen_at`; `expires_at` | `(user_id)`, `(expires_at)` |
| `tokens` | `token_hash BLOB PRIMARY KEY`; `purpose TEXT NOT NULL CHECK(purpose IN ('password_reset','unsubscribe'))`; `user_id NOT NULL ... ON DELETE CASCADE`; `created_at`; `expires_at`; `used_at TEXT` | `(user_id, purpose)`, `(expires_at)` |
| `invites` | `id`; `household_id NOT NULL ... ON DELETE CASCADE`; `kind TEXT NOT NULL CHECK(kind IN ('link','email'))`; `code TEXT UNIQUE` (link only, `ABCD-1234`); `token_hash BLOB UNIQUE` (email only); `email TEXT` (email only); `created_by_user_id ... ON DELETE SET NULL`; `created_at`; `expires_at`; `used_at`; `used_by_user_id ... ON DELETE SET NULL`; `cancelled_at`; `CHECK((kind='link' AND code IS NOT NULL AND token_hash IS NULL) OR (kind='email' AND token_hash IS NOT NULL AND email IS NOT NULL AND code IS NULL))` | `UNIQUE(household_id) WHERE kind='link' AND cancelled_at IS NULL`; `(household_id, kind)` |
| `subscriptions` | `household_id INTEGER PRIMARY KEY REFERENCES households ON DELETE CASCADE`; `plan TEXT NOT NULL CHECK(plan='household')`; `status TEXT NOT NULL CHECK(status IN ('active','ended'))`; `cancel_at_period_end INTEGER NOT NULL DEFAULT 0`; `current_period_start`; `current_period_end`; `provider TEXT NOT NULL` (`'stub'`); `provider_subscription_id TEXT NOT NULL UNIQUE`; `updated_at` | `(status, current_period_end)` |
| `checkout_sessions` | `id TEXT PRIMARY KEY` (`cs_test_<base64url 18 bytes>`); `household_id NOT NULL ... ON DELETE CASCADE`; `created_by_user_id ... ON DELETE SET NULL`; `plan`; `amount_cents INTEGER NOT NULL` (300); `currency TEXT NOT NULL` (`USD`); `status TEXT NOT NULL CHECK(status IN ('open','completed','expired'))`; `idempotency_key TEXT NOT NULL`; `created_at`; `expires_at` (+24 h) | `UNIQUE(household_id, idempotency_key)` |
| `billing_events` | `event_id TEXT PRIMARY KEY`; `type`; `household_id ... ON DELETE SET NULL`; `received_at`; `payload TEXT` (ids, dates and amounts only; no PII) | `(household_id)` |
| `import_batches` | `household_id ... ON DELETE CASCADE`; `idempotency_key TEXT`; `count`; `created_at`; `PRIMARY KEY(household_id, idempotency_key)` | |
| `reminder_sends` | `user_id ... ON DELETE CASCADE`; `local_date TEXT`; `sent_at`; `item_count`; `PRIMARY KEY(user_id, local_date)` | |
| `audit_log` | `id`; `at`; `household_id ... ON DELETE SET NULL`; `actor_user_id ... ON DELETE SET NULL`; `action TEXT NOT NULL`; `target_type TEXT`; `target_id INTEGER`; `detail TEXT` (JSON of ids, counts and dates only; never names, emails or tokens) | `(household_id, at)`, `(action, at)` |
| `schema_migrations` | `version INTEGER PRIMARY KEY`, `applied_at` | |

**How the model works:**
- **Sharing.** Items belong to a household, never to a user. A user sees the live items (`deleted_at IS NULL`) of the one household named by their `memberships` row.
- **Plans** are code constants (`PLANS`), not a table. The household's plan is derived from `subscriptions` (Rule 66). Billing is per household, so the plan stays with the household when ownership moves (A9).
- **Soft delete.** `DELETE /api/items/:id` sets `deleted_at` and `deleted_by_user_id` (Rule 42). Purge removes rows 30 days later.
- **"Added by a former member"** is any item whose `added_by_user_id` is NULL, which happens after that user's account is deleted (A4). A removed but still existing member keeps their name on items.
- **The deletion cascade** is the ordered procedure in Rule 46. Foreign keys back it up.

## API

All routes are JSON unless marked. Error bodies are `{"error":{"code":string,"message":string,"params"?:object,"fields"?:{[field]:{"code":string,"message":string}}}}`. Messages come from `src/shared/copy.js` (Rule 38).

**Auth column:**
- **none:** Origin check on writes (Rule 55).
- **S:** session.
- **S+C:** session plus CSRF token.
- **M:** member of a household.
- **O:** owner.
- **W:** member allowed to write (Rule 68).

The pages, the 300-character URL limit and the size limits apply everywhere (Rule 94).

### Account and session

| Method, path | Auth | Request | Success | Errors (code, HTTP: visible text) |
|---|---|---|---|---|
| GET /api/me | S | | 200 `{user:{id,email,displayName,timeZone,eatFirstDays,effectiveEatFirstDays,remindersOn}, household:{id,name,role,plan,readOnly}\|null, formerHousehold:{name,reason}\|null, csrfToken}` | `session_ended` 401 |
| POST /api/users | none | `{email,password,displayName?,agreeTerms,timeZone,invite?}` | 201 + Set-Cookie, `{next:'/app'}` | 400 fields: email `invalid` "Enter an email address like name@example.com." / `too_long` "Email is too long."; password `too_short` "Password must be at least 8 characters. Yours has N."; terms `required` "Tick the box to agree to the draft Terms and Privacy notice." · `email_taken` 409 "An account with this email already exists. Sign in instead, or reset your password." · `rate_limited` 429 |
| POST /api/session | none | `{email,password,timeZone}` | 200 + Set-Cookie | `bad_credentials` 401 "Email or password is not right. Check both, or reset your password." · `rate_limited` 429 "Too many sign-in attempts. Wait 1 minute and try again." with `params.retryAfterSeconds` and header `Retry-After` |
| DELETE /api/session | S+C | | 204, cookie cleared | |
| POST /api/password/forgot | none | `{email}` | 202 `{}`, always the same | 400 email `invalid` only when the syntax is bad |
| POST /api/password/reset/check | none | `{token}` | 200 `{valid:true}` | `token_invalid` 400 "This reset link has already been used or has expired. Ask for a new one." |
| POST /api/password/reset | none | `{token,password,confirm}` | 204 | `token_invalid` 400 (as above) · `password_mismatch` 400 "The two passwords do not match." · `too_short` 400 |
| PATCH /api/me | S+C | `{displayName?,eatFirstDays?,remindersOn?,timeZone?}` | 200 = GET /api/me | `window_range` 400 "Choose a number from 1 to 7." · `plan_required` 403 "Changing this needs the Household plan." (window) / "Email reminders need the Household plan." (reminders on) |
| POST /api/me/password | S+C | `{currentPassword,newPassword}` | 204 + new cookie | `wrong_password` 400 "Current password is not right." · `too_short` 400 |
| DELETE /api/me | S+C | `{confirmEmail,password}` | 204, cookie cleared | `confirm_mismatch` 400 "The email you typed does not match <email>." · `wrong_password` 400 · `rate_limited` 429 |
| POST /api/reminders/off | none | `{token}` | 200 `{email}`, which the page shows as "Reminders are off for <email>. You can turn them back on in Settings." | `token_invalid` 400 (NEW copy, Open question 10) |

### Household, invites, members

| Method, path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| POST /api/households | S+C, no membership | | 201 `{household}` | `already_in_household` 409 |
| GET /api/household | S, M | | 200 `{name, role, plan, memberLimit, members:[{userId,label,email,role,joinedAt}], invites:[{id,email,expiresAt}] (owner), link:{code,path,expiresAt}\|null (owner)}` | `no_household` 403 |
| POST /api/household/invites | S+C, O | `{email}` | 201 `{invite}` and one outbox email | `plan_required` 403 "Inviting members needs the Household plan." · `already_member` 409 "<email> is already in this household." · `household_full` 409 "Household is full." · email `invalid` 400 · `rate_limited` 429 |
| DELETE /api/household/invites/:id | S+C, O | | 204 | `not_found` 404 |
| POST /api/household/link | S+C, O | | 201 `{code,path,expiresAt}`; replaces any live link | `plan_required` 403 |
| GET /api/invites/:code | none (rate-limited) | | 200 `{householdName, ownerLabel}` | `invite_invalid` 410 "This invite is no longer valid. Ask <owner> for a new one." (`params.ownerLabel`; unknown codes get 404 with NEW fallback copy, Open question 10) · `household_full` 409 "<household> already has 6 members, the most the Household plan allows." |
| POST /api/join | S+C | `{code, confirmName?}` | 200 `{householdName}` | `already_in_household` 409 "You are already in <household A>. Joining <household B> means leaving A. Your items stay in A." (`params.current`, `params.target`) · `confirm_mismatch` 400 "The name you typed does not match <household>." · `owner_must_transfer` 409 "Make another member owner before leaving." · `invite_invalid` 410 · `household_full` 409 |
| DELETE /api/household/members/:userId | S+C, O | | 204 | `not_found` 404 (not in this household, or self) |
| POST /api/household/members/:userId/owner | S+C, O | | 204 | `not_found` 404 |
| POST /api/household/leave | S+C, M | `{confirmName}` | 204 | `confirm_mismatch` 400 · `owner_must_transfer` 409 · `only_member` 409 "Delete account to remove this household." |

### Items, import, export

| Method, path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| GET /api/items | S, M | `If-None-Match` | 200 `{version, household:{name,plan,role,readOnly,itemCount,itemLimit}, items: ServerItem[]}` with `ETag`; or 304 | `no_household` 403 (`params.name`): "You are no longer a member of <household>." |
| GET /api/items/:id | S, M | | 200 `{item}` | `not_found` 404 "Not found. This item does not exist or is not in your household." |
| POST /api/items | S+C, W | `{name, expiry}` | 201 `{item, version, itemCount}` | 400 fields: name "Enter a name for the item.", expiry "Choose an expiry date." · `limit_items` 403 "Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items." · `limit_fair_use` 403 "Your household has reached 1,000 items, the fair-use limit. Remove some to add more." · `read_only` 403 "You can view this list. Only the owner can add while the household is on Free." |
| PATCH /api/items/:id | S+C, W | `{name, expiry}` | 200 `{item, version}` | 400 fields · `not_found` 404 · `item_removed` 410 "This item was removed by another member. Your changes were not saved." · `read_only` 403 |
| DELETE /api/items/:id | S+C, W | | 204 (also when already removed) | `not_found` 404 · `read_only` 403 |
| POST /api/items/import | S+C, W, header `Idempotency-Key` | `{items:[{name,expiry}]}` (1 to 1000) | 201 `{imported, version}`; a repeated key returns the first result | `limit_items` 403 with `params.room` · `invalid_items` 400 · `idempotency_key_required` 400 |
| GET /api/export.csv | S, M | | 200 `text/csv; charset=utf-8`, attachment | |
| GET /api/export.json | S, M | | 200 `application/json`, attachment | |

### Billing (stub provider)

| Method, path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| GET /api/billing | S, M | | 200 `{plan, status:'free'\|'active'\|'cancelling', renewsOn\|null, endsOn\|null, testMode:true, canManage}` | |
| POST /api/billing/checkout | S+C, O, header `Idempotency-Key` (8 to 64 of `[A-Za-z0-9-]`) | `{plan:'household'}` | 201 `{sessionId, url:'/checkout?session=<id>'}`; a repeated key gives the same body | `already_subscribed` 409 · `idempotency_key_required` 400 |
| GET /api/billing/checkout/:id | S, O | | 200 `{lineItem:'Household plan', amountCents:300, currency:'USD', status, testMode:true}` | `not_found` 404 |
| POST /api/billing/checkout/:id/confirm | S+C, O; exists only while the provider is the stub | | 200 = GET /api/billing; idempotent | `checkout_failed` 410 or 500 "Test checkout could not finish. Nothing was charged. Try again." |
| POST /api/billing/cancel | S+C, O | | 200 = GET /api/billing; idempotent | `no_subscription` 409 |
| POST /api/billing/resume | S+C, O | | 200; idempotent | `no_subscription` 409 |
| POST /api/billing/webhook | signature only (Rule 83); no session, no CSRF | raw body up to 64 KiB | 200 `{received:true}` (also for duplicates) | `bad_signature` 400 |

### Pages, dev and test

- **Page routes** (GET, `text/html`, static shells): see Rule 62.
- **Dev and test only** (404 in production, Rule 96):
  - `GET /dev/outbox` (page).
  - `GET /dev/api/outbox` returns `{messages: OutboxMessage[]}`, newest first.
  - `POST /dev/api/outbox/clear` returns 204.
  - `POST /dev/api/reminders/run` returns `{emailsWritten}`.
  - `POST /dev/api/clock/advance-to-plan-end` (S+C) returns `{now}`; 409 `no_subscription`.
- **Test only** (`PT_ENV=test`):
  - `POST /__test/clock` with `{iso}` or `{advanceMs}`.
  - `POST /__test/seed-items` with `{email, count, expiry}` returns `{ids}`.
- **Generic errors:**
  - Any 5xx: `server_error` "Something went wrong on the server. Nothing was changed. Try again."
  - 403 `csrf_failed`, 413 `body_too_large`, 415 `unsupported_media_type`, 414 `uri_too_long`, 400 `bad_json`. Their visible text is the generic server error.

## Auth and sessions (summary; the binding text is in Rules 48 to 61)

- **Passwords:**
  - scrypt with N=32768, r=8, p=1, a 64-byte key, a 16-byte random salt and maxmem 64 MiB, run asynchronously.
  - Stored as `scrypt$32768$8$1$<salt b64url>$<key b64url>`.
  - Checked with `crypto.timingSafeEqual`. An unknown email is checked against a fixed dummy hash so timing does not reveal it.
- **Sessions:**
  - The cookie holds 32 random bytes (base64url). The database stores only the SHA-256 of the token.
  - Cookie `pt_session=<token>; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`. Production adds `Secure` and the `__Host-` prefix.
  - Sessions slide: 30 days from the last use.
  - Every sign-in, sign-up, password change and reset makes a new token (session fixation).
- **CSRF:**
  - Writes need: the Host and Origin allowlist, `Content-Type: application/json` for bodies, and `X-CSRF-Token` equal to the session's token (constant-time compare).
  - SameSite=Strict is the extra layer.
- **Tokens:**
  - Password reset: SHA-256 hash only, 60 minutes, single use, and a newer request voids older ones.
  - Invites: 7 days.
  - Unsubscribe: hash only, 60 days, can be used more than once.
- **Rate limits:** see Rule 57. Sign-in follows the exact ux.md behaviour.
- **Enumeration:** sign-in and forgot-password are enumeration-safe. Sign-up reveals that an email is in use, because ux.md J3 requires it (Open question 4).
- **Logging:** method, route pattern, status, duration, request id and user id only. Never bodies, query strings, cookies, tokens or passwords (Rule 60).

## Billing stub (summary; Rules 81 to 86)

- **Interface.** `BillingProvider` has `createCheckoutSession`, `cancelAtPeriodEnd`, `resume` and `tick(now)`. The stub implements them in process. Stub-only extras: `confirmTestCheckout` and `cancelImmediately`.
- **Events.** Every state change becomes a provider event, signed like a real webhook: HMAC-SHA256 over `t.body`. Event types: `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated` and `customer.subscription.deleted`.
- **Same code path.** Events go to `handleBillingEvent(rawBody, signatureHeader)`, the same function behind `POST /api/billing/webhook`. It checks the signature, dedupes by event id and applies the event.
- **Clock.** Renewal and the end of a cancelled plan are driven by `tick(clock.now())`, which runs in the scheduler and in the dev "Advance clock to plan end" control.
- **Secret.** `PT_BILLING_WEBHOOK_SECRET`. In production it is required (32 characters or more) and has no default. In development and test, if it is unset, each process makes a random one and never logs it.

## Reminders (summary; Rules 87 to 90)

- **Who gets one.** A user who has a membership, `reminders_on = 1`, and whose household is effectively on Household, and who has at least one due item. Due means `statusForWindow(daysBetween(todayInZone(now, user.time_zone), expiry), user.eat_first_days).eatFirst`, which includes expired items (base Rule 5).
- **Scheduled run:** every 60 s. It sends only once the member's local time is 08:00 or later, at most once per local date (dedupe through `reminder_sends`).
- **Forced run:** "Run reminder job now" and `node scripts/remind.js`. No time gate, no dedupe, but the send is still recorded.
- **Delivery:** one plain-text outbox message per member, with an unsubscribe link and a `List-Unsubscribe` header recorded.

## Sync and import (summary; Rules 43, 76, 79)

- **Polling.** `GET /api/items` every 10 s while the tab is visible, and once at once when it becomes visible again.
- **Cheap no-change answers.** The ETag is `W/"<householdId>.<version>.<role>.<plan>"`, so an unchanged list costs a 304. `households.version` goes up in the same transaction as every change that is visible in the list.
- **Import.** The client reads `localStorage['pantry-timer']` with the base `parseStored`. It computes `importPlan` and POSTs the first Y items with an `Idempotency-Key`. The server checks again and inserts all of them or none.

## Export and account deletion (summary; Rules 46, 91, 92)

- **Export:** CSV (RFC 4180, CRLF, no BOM, header `name,expiry_date,added_by`, formula guard) and JSON (an array of `{name, expiry_date, added_by}`). Both work on every plan.
- **Account deletion:**
  - Needs the session, CSRF, the exact typed email and the current password.
  - Runs in one transaction: ownership moves to the longest-standing member, or the household is deleted when the user is its only member.
  - Items the user added keep existing, with `added_by` NULL. Sessions, tokens, the membership and the user row are deleted.
  - Audit rows are anonymised.

## Security notes

- **XSS.**
  - Base Rule 20 applies to all of `src/client/**` and `src/shared/**`.
  - HTML shells hold no user data; the server never interpolates into HTML.
  - Outbox bodies, names, emails and household names are rendered with `textContent` only.
  - `href` values come only from fixed paths or from outbox links that match `^/(reset|join/[A-Za-z0-9_-]{1,64}|reminders/off)(\?token=[A-Za-z0-9_-]{20,64})?$`.
- **CSP** (an HTTP header on every response, Rule 93): `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'none'`.
- **SQL.** Only `db.prepare(<string literal or module constant>)` with `?` or `:name` parameters. Never template literals or string concatenation with values. `exec` is used only for constant migration and transaction SQL. A scan test enforces this (Rule 95).
- **Input limits.**
  - Bodies: 16 KiB (import 256 KiB, webhook 64 KiB). Header timeout 10 s. URL up to 2,048 characters.
  - Fields: email up to 254 characters, password 8 to 1,024 code points, names as in Rules 7 and 48.
- **SSRF:** none. The server makes no outbound network requests, and the stub provider and outbox are in process.
- **Open redirect:** none. `next` goes through `safeNextPath`, and every other redirect target is a constant.
- **DNS rebinding:** a Host header allowlist (Rule 32).
- **Dev surfaces:** `/dev/*` answers 404 in production. `PT_NOW` and `/__test/*` work only with `PT_ENV=test` (Rules 34 and 96).
- **Secrets:**
  - Only `PT_BILLING_WEBHOOK_SECRET`. It is read from the environment, never logged, and never written to the database or outbox.
  - No real keys exist. `.env` files are not read.
  - `.data/` is gitignored.

## Base rules changed or retired

| Base rule | Status | Change and reason |
|---|---|---|
| 1, 3, 4, 6, 7, 8, 9, 20, 24, 30 | kept | Rule 20 now covers every client module and the outbox page; Rule 6 also orders exports and emails |
| 2 Today | kept for the browser | The server computes a member's today with `todayInZone` (Rule 88), because the server has no browser time zone |
| 5 Eat first | **changed** | The threshold is the viewer's effective window (1 to 7; Free fixed at 3) through `statusForWindow`. `statusFor` and `EAT_FIRST_DAYS = 3` stay unchanged as the default (SC18, A2) |
| 10 Ids | **changed** | The server assigns ids (AUTOINCREMENT). `addItem`, `removeItem` and `nextId` stay in `items.js` but the product no longer uses them |
| 11 Successful add | **changed** | POST first, then render the server item; the announcement gets the limit suffix (Rule 72) |
| 12 Remove | **changed** | Undo for 20 s and a deferred DELETE (J6b, Rule 73). "No confirmation and no undo" becomes "no confirmation, Undo offered" |
| 13 Field errors | kept and generalised | Applies to every form; adds the error summary for 2 or more errors (Rule 80) |
| 14, 16, 17, 18, 19 Storage | **retired** | The server database is the store. The base `localStorage` key is only read, for import |
| 15 Readable data | kept for import only | `parseStored` decides whether the base list can be imported (J8.5) |
| 21 Status region | kept | The unreadable-at-start message is retired; sync batching is added (Rule 76) |
| 22 No network | **changed** | `connect-src 'self'`; requests go only to the page's own origin (SC23) |
| 23 Staying current | kept | Plus an immediate poll on becoming visible (Rule 76) |
| 25 Row layout | **changed** | Look 1 tape phrase first, "Added by", Edit and Remove (Rule 75) |
| 26 Clock injection | kept | Client unchanged; server clock added (Rule 34) |
| 27 Start-up order | **changed** | Data loads asynchronously; skeleton after 300 ms (Rule 77) |
| 28 Page skeleton | **changed** | Many pages, title pattern "<Page> · Pantry Timer", CSP in a header instead of meta, skip link, frame (Rule 93) |
| 29 Browser test env | **replaced** | America/New_York, `page.clock.install`, `PT_NOW` (Rule 99) |

## Rules

Each rule is numbered and testable. Base Rules 1 to 30 are above or in the base design.

**Environment and architecture**

31. **Modes.**
    - `PT_ENV` is `development` (default), `test` or `production`. `NODE_ENV=production` forces `production`.
    - Any other `PT_ENV` value, or `PT_NOW` set outside `test`, makes the server exit with code 1 before it listens.
32. **Bind and Host.**
    - The server listens on 127.0.0.1 only; the host cannot be configured.
    - A request whose `Host` is not `127.0.0.1:<port>` or `localhost:<port>` gets 400 with no body.
33. **No runtime dependencies.** `package.json` has no `dependencies` key, or an empty one. Server and shared code import only `node:` built-ins and relative files (scan test).
34. **Server clock.**
    - All server time comes from the injected `clock.now()`. `Date.now()` and `new Date()` with no arguments appear only in `server/clock.js` (scan test).
    - `PT_NOW` (an ISO instant) pins the clock in test mode. The pinned clock moves only through `/__test/clock` or Rule 63.
35. **Clock offset.** In development and test, `clock.advanceTo(instant)` adds an offset. Production has no offset and no route that sets one.
36. **Storage formats.** Timestamps are ISO UTC with milliseconds. Expiry is IsoDate, valid by Rule 9. Money is integer cents.
37. **Static serving.**
    - Only the allowlist built at start is served: `public/*.html` mapped to page routes, `/app.css`, and `/src/**/*.js` under `src/` excluding nothing else. `server/`, `scripts/`, `.data/`, `node_modules/` and dot-files are never served. Static file paths are never joined with request input.
    - HTML shells contain no user data.
    - Module MIME type is `text/javascript; charset=utf-8`.
38. **One copy source.** Every visible string, and every API `message`, comes from `src/shared/copy.js`, verbatim from ux.md. The client shows text it builds from `error.code` and `params`; it never inserts a server string as markup.

**Data**

39. **One household per user.** `memberships.user_id` is the primary key. A user without a membership row sees `/no-household`.
40. **One owner.** Each household with members has exactly one `owner` (partial unique index). Every role change happens in one transaction.
41. **Isolation.**
    - Every item, member and invite query is filtered by `household_id = <viewer's household>` in SQL.
    - An unknown id and another household's id produce the same 404 `not_found` body from the same query (SC12, J12). No response reveals that a foreign id exists.
42. **Soft delete.**
    - DELETE sets `deleted_at` and `deleted_by_user_id`. A DELETE of an own-household item that is already removed returns 204.
    - Soft-deleted rows are excluded from lists, counts, limits, exports and reminders.
    - PATCH of an own-household soft-deleted item returns 410 `item_removed`.
    - Purge deletes them 30 days after `deleted_at`.
43. **Version counter.**
    - `households.version` goes up by 1 in the same transaction as: an item insert, update, delete or import; a membership change; an ownership change; a subscription change.
    - `GET /api/items` sends `ETag: W/"<householdId>.<version>.<role>.<effectivePlan>"` and answers 304 when `If-None-Match` matches.
44. **Added by.** `addedBy = memberLabel(user)`: the display name, else the email. When `added_by_user_id` is NULL, the client shows "Added by a former member".
45. **Audit.**
    - These actions write one `audit_log` row each: `item.deleted`, `item.purged`, `member.removed`, `member.left`, `ownership.transferred`, `household.deleted`, `household.orphaned`, `account.deleted`, `invite.cancelled`, `invite.link_rotated`, `password.changed`, `password.reset`, `sessions.revoked`, `plan.upgraded`, `plan.cancelled`, `plan.resumed`, `plan.ended`, `plan.renewed`, `import.completed`.
    - `detail` holds ids, counts and dates only.
    - Audit rows are kept 365 days.
46. **Account deletion,** in one `BEGIN IMMEDIATE` transaction, in this order:
    1. Check the password, the typed email and CSRF.
    2. If the user is owner and other members exist: the member with the earliest `joined_at` (then the lowest `user_id`) becomes owner. An active subscription gets `cancel_at_period_end = 1`, because the payer has left (Rule 85).
    3. If the user is the only member: cancel the subscription immediately through the provider, then delete the household (its items, invites and checkout sessions cascade).
    4. Delete the user's sessions, tokens and membership.
    5. Set `target_id` to NULL on audit rows that point at the user.
    6. Delete the user. Foreign keys set `added_by`, `updated_by` and `deleted_by` to NULL in the remaining households.
    7. Write `account.deleted` with `actor_user_id` NULL.
    8. Clear the cookie.

    Afterwards no `users`, `sessions`, `tokens` or `memberships` row refers to the user (AC-J20.4).
47. **Orphaned households.**
    - A household left with no members (its only member joined another household, Rule 64) gets `orphaned_at`, and any subscription moves to `cancel_at_period_end`.
    - Purge deletes it 30 days later.

**Accounts, sessions, security**

48. **Email.**
    - `normaliseEmail`: NFC, trim, lower-case.
    - Valid when it is 254 characters or fewer and matches `^[^\s@]+@[^\s@]+\.[^\s@]+$`. Longer gives "Email is too long."; otherwise "Enter an email address like name@example.com."
    - Display names use `normaliseDisplayName` (capped, never rejected). `maxlength="60"`.
49. **Password.**
    - Length is counted in code points: under 8 gives "Password must be at least 8 characters. Yours has N." (N is the code-point count). Over 1,024 is rejected.
    - The browser checks it and the server checks it again.
    - Passwords are never trimmed or normalised.
50. **Hashing.**
    - scrypt with the parameters in Auth and sessions. Parameters are read from the stored string, so they can be raised later.
    - Production refuses to verify against N below 32768.
51. **Verify.**
    - Compare with `timingSafeEqual` on equal-length buffers.
    - An unknown email runs scrypt against a constant dummy hash and gets the same 401 `bad_credentials`.
52. **Session lifetime.**
    - `expires_at = last_seen_at + 30 days`.
    - It is refreshed (row and cookie `Max-Age`) when the last refresh is more than 1 hour old.
    - An expired or unknown token gets 401 `session_ended` from the API, or a page redirect (Rule 62).
53. **Fixation and revocation.**
    - Sign-up, sign-in, password change and reset create a new token and delete the session whose cookie came with the request.
    - Password change deletes every other session of the user; reset deletes every session of the user and creates none (the person signs in afterwards; ux.md J5.4). [Wording corrected by change run 1 follow-up, reviews.md row 8.]
    - Sign-out deletes its row and sends `Max-Age=0`.
54. **Cookie.** Exactly `pt_session=<43 chars>; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`. In production, `__Host-pt_session` with `Secure`. No other cookies.
55. **CSRF**, for every POST, PATCH, PUT and DELETE outside `/api/billing/webhook`, checked in this order:
    1. `Origin` must equal the server origin, or the same port on the other allowed host of Rule 32 (`http://127.0.0.1:<port>` and `http://localhost:<port>` are both accepted; any other origin is refused). If it is absent, `Sec-Fetch-Site` must be `same-origin`. Otherwise 403 `csrf_failed`.
    2. A non-empty body needs `Content-Type: application/json`, otherwise 415.
    3. Session routes check the session next (401 before 403).
    4. `X-CSRF-Token` must equal `sessions.csrf_token` (32 random bytes, base64url, compared in constant time), otherwise 403 `csrf_failed`.

    The client gets the token from `GET /api/me`.
56. **Sign-in rate limit.**
    - Failures are counted per normalised email in a sliding 60 s window. The 5th failure returns 429 `rate_limited`, with `retryAfterSeconds = 60` and `Retry-After: 60`, instead of 401.
    - Until 60 s after that failure, every attempt for that email returns 429 without checking the password.
    - A successful sign-in clears the email's counter.
    - Per IP: 100 attempts per 10 minutes, then 429.
    - The client disables the button and counts down 60 s. It announces only at the start and with "You can try again." (J4.5).
57. **Other limits** (in-memory, injected clock, reset on restart):

    | What | Limit | Over the limit |
    |---|---|---|
    | Sign-up | 50 per IP per hour | 429 |
    | Forgot password | 3 per email per hour | silent: same 202, no email |
    | Forgot password | 50 per IP per hour | 429 |
    | Reset check and reset | 50 per IP per 10 minutes | 429 |
    | Invite lookup and join | 60 per IP per minute | 429 |
    | Emailed invites | 20 per household per day | 429 |
    | Account deletion | 5 failures per user per 10 minutes | 429 |
    | Password change (wrong current password) | 5 failures per user per 10 minutes, the same limiter family as deletion but a separate counter; a success clears it | 429 `rate_limited` |
    | Reminders off | 60 per IP per minute | 429 |

    `X-Forwarded-For` is never trusted.
58. **Reset tokens.**
    - 32 random bytes, base64url. Only SHA-256 is stored. Valid for 60 minutes.
    - Valid only while `used_at IS NULL AND expires_at > now`. `used_at` is set in the same transaction as the password update.
    - A new forgot request sets `used_at` on the user's older unused reset tokens.
    - The reset page reads the token, removes it from the address bar with `history.replaceState`, keeps it in memory, and calls `/check` at once (AC-J5.5).
59. **Enumeration-safe answers.**
    - Sign-in failures always give the generic message.
    - Forgot always answers 202 with an identical body. The outbox write is queued after the response, so timing matches.
    - Join lookup reveals only the household and owner label to whoever holds a code.
    - Sign-up's `email_taken` is a documented ux.md exception.
60. **Logging.**
    - One JSON line per request: `{t, reqId, method, route (pattern, e.g. /api/items/:id), status, ms, userId?}`.
    - Never logged: query strings, bodies, cookies, `X-CSRF-Token`, `PT-Signature`, emails, passwords, tokens, invite codes.
    - Errors log `name`, `code` and, outside production, the stack.
    - A test captures the logs of a full auth, reset, invite and unsubscribe flow and asserts that none of those secrets appears.
61. **Safe next.**
    - `safeNextPath(raw)` returns `raw` only if it matches `^/(app|settings/(account|household|plan|reminders)|checkout(\?session=cs_test_[A-Za-z0-9_-]{1,32})?|join/[A-Za-z0-9_-]{1,64})$`. Anything else gives `/app`.
    - No other redirect takes input.
62. **Pages and redirects.**
    - Open to anyone: `/`, `/signup`, `/signin`, `/forgot`, `/reset`, `/join/:code`, `/reminders/off`, `/terms`, `/privacy`.
    - Session required: `/app`, `/app/items/:id`, `/settings/*`, `/checkout`, `/no-household`. A missing or expired session gets 303 to `/signin?next=<encodeURIComponent(path)>`, which shows "Sign in to see your household list." For `/app` the URL is exactly `/signin?next=%2Fapp` (AC-J1.4).
    - Membership required for `/app`, `/app/items/:id`, `/settings/household`, `/settings/plan` and `/checkout`. Without one: 303 to `/no-household`.
    - `/settings` gives 303 to `/settings/account`.
    - `/app/items/:id` gives 303 to `/app` when the item is in the viewer's household, otherwise the 404 not-found shell (J12).
    - Unknown paths get the 404 shell.
    - `notice` query keys come from the fixed set `signed-out`, `session-ended`, `password-changed`, `account-deleted`, `welcome`, `joined`, `upgraded`. Each maps to its ux.md text. Unknown keys are ignored. The page removes `notice` with `replaceState` after showing it.
63. **Dev clock control.** `POST /dev/api/clock/advance-to-plan-end`, in order:
    1. Set the clock to the caller's household `current_period_end`.
    2. Run `billing.tick`.
    3. Refresh the caller's session (`expires_at = now + 30 days`), because the jump can equal the session lifetime.

**Households and invites**

64. **Join.**
    - A user already in household A who joins B gets 409 `already_in_household` until they send `confirmName` equal to B's name exactly. A mismatch gives 400 `confirm_mismatch`.
    - An owner of A with other members gets 409 `owner_must_transfer`.
    - The only member of A leaves A orphaned (Rule 47).
    - Joining sets the role to `member`, increments both households' versions, and notifies nobody.
    - Sign-up with `invite` joins that household instead of creating one. If the invite has become invalid, the user gets their own household and `/app` shows the `invite_invalid` text.
65. **Invites.**
    - **Link code:** `[A-HJ-NP-Z]{4}-[0-9]{4}`, generated with `crypto.randomInt`, retried on collision. Multi-use until it expires (7 days), is replaced ("Make a new link") or the household is full. It is stored as is so the owner page can show it again (ADR-0007).
    - **Emailed invite:** a token of 32 random bytes, SHA-256 stored, single use, 7 days, not bound to the invited email (Open question 6). Its link is `/join/<token>`.
    - Creating either needs owner, Household plan and fewer than 6 members.
    - When a plan ends (Rule 85), every live invite and link is cancelled.
    - The code's accessible name spells its characters with spaces.
66. **Effective plan.**
    - `household` when a subscription exists with `status='active'` and either `cancel_at_period_end = 0` or `now < current_period_end`. Otherwise `free`.
    - So a renewal waiting for the tick never drops a paying household, and a cancelled plan ends exactly at `current_period_end`.
67. **Add check order.** Session, then CSRF, then membership, then write permission (Rule 68), then validation (400), then `addCheck` (403). An empty name at the limit shows the name error, not the limit.
68. **Write permission.**
    - On Household, every member may add, edit and remove.
    - On Free with more than one member, only the owner may. Others get 403 `read_only`, and the client replaces the form with the read-only text and hides Edit and Remove.
    - On Free, at or over 30 items, the owner may view, edit and remove but not add.
69. **Window.**
    - `effectiveWindow(plan, stored)` is the stored value on Household and 3 on Free. The stored value is kept across a downgrade.
    - PATCH of `eatFirstDays` on Free gives 403. An out-of-range or non-integer value gives 400 `window_range`.
70. **Counter and suffixes** (client, from `plans.js`):
    - Free: "N of 30 items (Free plan)".
    - Household: "N items (Household, up to 1,000)", with `plural`.
    - The warning "N left on Free. Upgrade for unlimited items." shows for counts 25 to 30.
    - Over 30 shows "You have N items; Free holds 30. You can view, edit and remove items, but not add new ones until you are under 30."
    - Add suffix: " N left on Free." when the count after the add is 25 to 29, " You have reached 30 of 30." at 30.
71. **Client statuses.** Each row uses `statusForWindow(daysBetween(todayIso(now()), expiry), me.effectiveEatFirstDays)`. Today is the browser's (base Rule 2).

**List behaviour (client)**

72. **Add.**
    1. Validate locally (base Rules 7 to 9, 13).
    2. POST.
    3. On 201: insert the server item, re-render, clear both fields and errors, announce "Added <name>, <phrase>." plus the Rule 70 suffix, and focus Name.
    4. On 403: show the message under the form, tie it to the form with `aria-describedby`, add nothing, and keep focus on Name.
73. **Remove and Undo** (J6b):
    - Remove hides the row at once. It does not send the DELETE. It moves focus by `focusAfterRemove` and shows the toast "Removed <name>." with "Undo" right after the list. The status region says "Removed <name>. Press Ctrl+Z to undo."
    - `createUndo` commits (sends the DELETE) 20 s after the later of the removal and the last `keydown` or `pointermove` anywhere in the page. It is paused while the toast has focus or the pointer is over it; leaving restarts the full 20 s.
    - A second Remove commits the pending one at once and replaces the toast.
    - Ctrl+Z or Cmd+Z undoes only when the active element is not an `input`, `textarea`, `select` or contenteditable.
    - Undo restores the row with its id and "Added by", announces "Restored <name>.", and focuses that row's Remove button, or Name if the row has not rendered.
    - A tab that closes inside the window does not delete (A6, Open question 2).
74. **Edit.**
    - Edit turns the row into `<form aria-label="Edit <name>">` with visible labels Name and Expiry date, plus Save and Cancel. Focus goes to Name.
    - Save sends PATCH, re-sorts, announces "Saved <name>, <phrase>." and focuses "Edit <name>".
    - Esc or Cancel restores the row and focuses Edit.
    - A 410 shows the J7.4 text and removes the row.
    - Concurrent edits: the last write wins.
75. **Row layout** (Look 1), in reading order:
    - `p.tape` with the phrase;
    - `span.name`;
    - "Expired" and "Eat first" badges as separate elements;
    - `p.meta` with "Expiry date: <formatDate>" and "Added by <label>";
    - `div.actions` with `button` "Edit" (`aria-label="Edit <name>"`) and "Remove" (`aria-label="Remove <name>"`), each with `data-id`.

    The tape tilt is static, and set to 0 under `prefers-reduced-motion`.
76. **Sync.**
    - `createPoller` sends `GET /api/items` with `If-None-Match` every 10 s while `document.visibilityState === 'visible'`, and at once on becoming visible. On becoming visible it also re-renders with a fresh today (base Rule 23).
    - New rows never move focus.
    - Changes not caused by this tab (the tab tracks ids it changed itself) go to `createAnnouncer`. The status region changes at most once in any 30 s window; changes inside the window are merged by `syncSummary` and written when it ends.
    - "Updated just now" / "Updated N min ago" counts from the last 200 or 304.
    - 403 `no_household` redirects to `/no-household`.
77. **Loading and failure.**
    - **Slow load:** if data has not arrived after 300 ms, show the skeleton, "Loading your list..." and `aria-busy`.
    - **Network error (fetch rejects):**
      - Show the `role="alert"` banner "Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying." with "Try again".
      - Disable adding, with "Adding is paused until the server is back." Typed input is kept.
      - Retry every 10 s, up to 5 times, then show "Still can't reach the server. Press Try again."
    - **A 5xx on a single action:** `role="alert"` under the form or row: "<name> was not saved. Check your connection and press Try again."
78. **Session ended.**
    - A 401 from any action saves `{add:{name,date}, edit:{id,name,date}}` in sessionStorage `pt.drafts` and navigates to `/signin?next=<path>&notice=session-ended`.
    - After sign-in, `/app` restores the drafts, reopens the edit form, then deletes the key.
79. **Import** (J8).
    - **When the panel shows:** after sign-in in a browser where `parseStored(localStorage['pantry-timer'])` is readable and has 1 or more items, and neither `pantry-timer.import-dismissed` nor `pantry-timer.imported` is `'1'`.
    - **Unreadable data:** the panel shows the J8.5 text.
    - **Free limit:** `importPlan` takes the first Y items by `sortItems` and uses the J8.3 copy with `plural`.
    - **On import:** POST with a random `Idempotency-Key`; set `pantry-timer.imported = '1'`; offer "Remove the copy in this browser", which removes `pantry-timer` only.
    - **"Not now":** sets `import-dismissed`.
    - **Settings:** "Import list from this browser" ignores both flags.
    - **Server side:** every item is checked with `validateInput`. The batch is all or nothing, and imported items are inserted in `sortItems` order so ties keep the base order.
80. **Forms and focus.**
    - An error summary (`role="alert"`, h2 "There are N problems", one link per field) appears only with 2 or more errors.
    - Focus goes to the first invalid field. On a wrong sign-in it goes to Email.
    - Passwords are cleared after an error. Other values are kept.
    - After navigation, focus goes to the h1.
    - Show/hide is a `button` "Show password" with `aria-pressed`, 44x44, right after its field.
    - Typed confirmation: the button keeps `aria-disabled="true"` until the value matches exactly, and the line "Type exactly <value> to continue." stays visible.

**Billing**

81. **Provider interface** (`server/billing/provider.js`):
    - `createCheckoutSession({householdId, plan, idempotencyKey, userId}): {sessionId, url}`
    - `cancelAtPeriodEnd(subscriptionId)`, `resume(subscriptionId)`, `cancelImmediately(subscriptionId)`
    - `tick(now)`
    - Stub only: `confirmTestCheckout(sessionId)`.

    Services call only this interface. The stub is chosen by `PT_BILLING_PROVIDER=stub`, the default and the only value.
82. **Checkout idempotency.**
    - `(household_id, idempotency_key)` is unique. A repeat returns the stored session.
    - Confirming a `completed` session returns the current state and emits nothing.
    - A household with an active subscription gets 409 `already_subscribed`.
    - Sessions expire after 24 h (410 `checkout_failed`).
83. **Signature.**
    - Header `PT-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, t + '.' + rawBody)>`.
    - Valid only if `|clock.now() - t| <= 300 s` and the decoded HMAC is equal by `timingSafeEqual` (same length first).
    - The raw body is verified before `JSON.parse`. Failures get 400 `bad_signature` and log only "bad signature".
84. **Event handling.**
    - `handleBillingEvent` inserts `billing_events(event_id)` and applies the event in one transaction. A duplicate id is a no-op with 200.
    - Effects:
      - `checkout.session.completed`: create or reactivate the subscription, period = now to `addMonthsUtc(now, 1)`.
      - `invoice.paid`: advance the period by 1 month.
      - `customer.subscription.updated`: set `cancel_at_period_end`.
      - `customer.subscription.deleted`: `status = 'ended'`, cancel invites (Rule 65).
    - Each effect bumps the version (Rule 43) and writes audit.
    - (LEAD amendment) Event body, JSON: `{"id": "evt_...", "type": "<one of the four types>", "created": <unix seconds>, "data": {"householdId": <int>, "subscriptionId": "sub_..." (not for checkout.session.completed), "sessionId": "cs_test_..." (checkout.session.completed only), "cancelAtPeriodEnd": <bool> (customer.subscription.updated only)}}`. `id` is the event id used for the duplicate check. An unknown `type` is stored and ignored with 200. An event for an unknown household or subscription is stored and ignored with 200 and changes nothing.
85. **Period end.**
    - `tick(now)`: for each active subscription with `current_period_end <= now`, the stub emits `customer.subscription.deleted` if `cancel_at_period_end`, else `invoice.paid`. Both go through Rule 84.
    - Downgrade deletes no items.
    - When an owner is deleted or orphaned, the subscription moves to `cancel_at_period_end = 1`, and only the new owner may resume it.
86. **Test mode labelling.**
    - Every billing response has `testMode: true`.
    - `/checkout` starts `main` with the "Test mode" region, takes no card fields, and states the price as "$3.00 / month (placeholder price)".
    - Dates are shown with `formatDate(localDateOfInstant(iso, browserZone))`.

**Reminders and outbox**

87. **Eligibility.** A user with a membership, `reminders_on = 1`, a household whose effective plan is `household`, and 1 or more due items (Rule 88). On Free no email is written.
88. **Due items.** Live items where `statusForWindow(daysBetween(todayInZone(now, user.time_zone), expiry), user.eat_first_days).eatFirst` holds, including expired ones. Sorted by `sortItems`. One line each: "<name>, <phrase>".
89. **Runs.**
    - **Scheduled** (in-process every 60 s; off in test unless `PT_SCHEDULER=on`): only users whose local time is 08:00 or later and who have no `reminder_sends` row for their local date. The row is inserted before the outbox write and deleted if the write fails.
    - **Forced** (dev button, `scripts/remind.js` without `--scheduled`): no gate and no dedupe check, but it upserts the row.
    - Both return `{emailsWritten}`. The dev page shows "Reminder job ran: N emails written." (with `plural`).
90. **Outbox message.**
    - One JSON line in `PT_OUTBOX_PATH`: `{id, createdAt, kind:'password_reset'|'invite'|'reminder', to, subject, text, links:[{text, href}], headers}`.
    - `href` is root-relative and matches the Security notes pattern.
    - Subjects: "Reset your Pantry Timer password" (link "Set a new password"); "Eat first today: N items" (with `plural`); the invite subject is NEW copy (Open question 10).
    - Every reminder ends with the link "Turn off these reminders" to `/reminders/off?token=<unsubscribe token>` and records `headers['List-Unsubscribe']`.
    - Plain text only. Header values are stripped of `\p{Cc}`.
    - No password ever appears in an outbox message.
    - `/reminders/off` is a page whose script POSTs the token, so the GET itself changes nothing.

**Export**

91. **CSV.**
    - Header `name,expiry_date,added_by`. One row per live item in `sortItems` order. `added_by` is `memberLabel` or `a former member`.
    - `csvCell`: a value starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. Then a value containing `,`, `"`, CR or LF is wrapped in quotes, with `"` doubled.
    - Lines end with CRLF. No BOM. `Content-Type: text/csv; charset=utf-8`.
92. **JSON and file names.**
    - JSON is a top-level array of `{name, expiry_date, added_by}` with the same order and values, but no formula prefix.
    - Files are named `pantry-timer-<slug>-<YYYY-MM-DD>.csv|.json`. `<slug>` is the household name lower-cased, with each run of non `[a-z0-9]` characters turned into `-`, trimmed, at most 40 characters, `household` if empty. The date is `todayInZone(now, user.time_zone)`.
    - `Content-Disposition: attachment; filename="..."`.

**HTTP and security**

93. **Headers** on every response:
    - the CSP in Security notes;
    - `X-Content-Type-Options: nosniff`;
    - `Referrer-Policy: no-referrer`;
    - `X-Frame-Options: DENY`;
    - `Cross-Origin-Opener-Policy: same-origin`;
    - `Cross-Origin-Resource-Policy: same-origin`;
    - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`;
    - `Cache-Control: no-store`.

    Every page has `<html lang="en">`, a `<title>` in the form "<Page> · Pantry Timer", `<link rel="icon" href="data:,">`, the skip link first, the frame and an empty `role="status"`. No inline script or style, no `style=`, no `on*=` attributes.
94. **Limits.**
    - Body caps as in Security notes, otherwise 413 before parsing. Bodies must be a JSON object, otherwise 400 `bad_json`.
    - Handlers read only known keys. They never merge request objects into other objects.
    - URL over 2,048 characters gives 414. `headersTimeout` 10 s, `requestTimeout` 30 s.
95. **SQL.** Every statement is a constant string passed to `db.prepare`. Values are bound as parameters. Multi-step writes run in `BEGIN IMMEDIATE ... COMMIT`, rolled back on error. A scan test rejects `prepare(` or `exec(` with a template literal containing `${` or a `+` concatenation.
96. **Dev and test gating.**
    - `/dev/*` and `/dev/api/*` exist only in development and test; production answers 404.
    - `/__test/*` and `PT_NOW` exist only in test.
    - Dev writes keep the Origin check, and the clock control needs a session (Rule 63).
    - The header dev bar "Dev build: emails go to the Outbox" is rendered only outside production.
97. **Secrets and startup guards.** In production the server refuses to start unless:
    - `PT_BILLING_WEBHOOK_SECRET` is 32 characters or more;
    - `PT_STUBS_ACK=local-only` is set (the stub provider and the outbox are the only implementations).

    Secrets are never logged, echoed or stored.
98. **Errors.** Unhandled errors return 500 `server_error` (JSON) or the 500 shell (HTML), never a stack trace or SQL. One bad request never stops the process.

**Tests**

99. **Browser test environment** (replaces base Rule 29):
    - A new context per check: locale `en-US`, `timezoneId: 'America/New_York'`, viewport 1280x800 unless stated.
    - `page.clock.install({ time: new Date('2026-06-15T12:00:00-04:00') })` before `goto`, moved with `runFor`.
    - The server is started with `PT_ENV=test` and `PT_NOW=2026-06-15T16:00:00.000Z`, the same instant.
    - Requests are recorded, and `page.route('**')` aborts other origins (AC-J23).
100. **Test server.**
    - `startServer({env:'test', port:0, dbPath, outboxPath, now, scheduler:false})` binds a free port and resolves `{url, origin, db, clock, close}`.
    - (LEAD amendment) `startServer` also accepts `webhookSecret`; when it is absent the value of `PT_BILLING_WEBHOOK_SECRET` is used, and in test mode a random one if that is unset too. Tests pass it as an option.
    - Each test file uses a fresh `fs.mkdtempSync(os.tmpdir()+'/pt-')` directory for the database and outbox, and removes it in `after`.
    - The `scripts/serve.js` child process (env `PT_PORT=0`, which prints "Serving at http://127.0.0.1:<port>") is used for checks that need production mode.
101. **Base modules frozen.** `src/dates.js`, `src/status.js`, `src/items.js` and `src/storage.js` stay byte-identical to tag `base-0.1.0`. A test compares their SHA-256 with the values recorded at that tag.

102. **Absolute session cap (LEAD amendment, dark run).** A session never lives longer than 90 days from its creation, however often it is used (the 30-day sliding window of Rule 52 still applies inside that). After 90 days the cookie is rejected like an expired one and the person signs in again. A session row stores `created_at`; the check uses the injected server clock.
103. **Pending Undo survives closing the tab (LEAD amendment, dark run).** When an item removal is waiting out its 20-second Undo window (Rule 73) and the page is hidden or closed (`pagehide`), the client sends the pending DELETE with `fetch(..., {keepalive: true})` and the CSRF header. Undo is no longer offered after that. A reload then shows the item gone.

## Testability

- **Server clock.** `PT_NOW` pins the instant (test only). `POST /__test/clock` moves it. The dev control (Rule 63) jumps to the plan end. Unit tests pass `createClock({fixed})` straight to services.
- **Client clock.** Page modules take `now` (default `() => new Date()`) and `timers` (default the globals), as in base Rule 26. Playwright's `clock.install` fakes both. Unit tests of `undo.js`, `poll.js` and `announcer.js` pass fake timers.
- **Database.** Path from `PT_DB_PATH` (default `.data/pantry-timer.db`; unit tests use `:memory:`). Migrations run at open. Acceptance checks may open the file read-only with `node:sqlite` (AC-J20.4).
- **Outbox.** Path from `PT_OUTBOX_PATH`. Tests read `GET /dev/api/outbox` or the file. `outboxLink(subject, text)` takes the newest message.
- **Seeding.** `POST /__test/seed-items` (AC-J13). Accounts are seeded through the real API.
- **Static scans** (`tests/safety.test.js`):
  - the banned DOM APIs from base Rule 20 in `src/**`;
  - raw time reads in `server/**` (Rule 34);
  - SQL concatenation (Rule 95);
  - imports other than `node:` or relative ones (Rule 33);
  - inline script or style in `public/*.html` (Rule 93).
- **Integration.** HTTP tests with `fetch` against `startServer` cover every API row above: isolation (SC12), CSRF rejection, the rate-limit boundaries, idempotent checkout and import, webhook signature, replay and stale `t`, deletion cascade, and log redaction.
- **Acceptance.** AC-J1 to AC-J23 from ux.md, verbatim, in `acceptance/change-1/`.

## Failure modes

| Failure | Detection | Behaviour |
|---|---|---|
| Server down, or the network drops | fetch rejects | Rule 77 banner, retries, input kept |
| A 5xx on one action | status 5xx | Rule 77 save-failed alert, nothing changed |
| Session expired mid-task | 401 | Drafts saved, sign-in, restored (Rule 78) |
| Member removed while viewing | 403 `no_household` on the next request or poll | `/no-household` with the former household's name |
| Edit of an item another member removed | 410 | J7.4 text, row removed |
| Two members edit the same item | none | Last write wins; the next poll shows the result |
| Tab closed during the Undo window | none | Not deleted (A6) |
| Duplicate checkout click or retry | Idempotency-Key | Same session; no second subscription |
| Webhook replayed, forged or stale | event id, HMAC, `t` window | No-op 200, or 400 `bad_signature` |
| Renewal due but tick not yet run | Rule 66 | Household stays active until the tick |
| Reminder job crash or repeat | `reminder_sends` | At most one scheduled email per member per local date |
| Outbox write fails | exception | Reminder row rolled back and retried next minute; reset or invite request answers 500 `server_error` (forgot still answers 202) |
| Database busy (server and `scripts/remind.js` at once) | SQLITE_BUSY | WAL plus `busy_timeout = 5000`, then 500 `server_error` |
| Migration fails, or the database is corrupt at start | exception at open | Process exits 1 before listening; nothing partly migrated (one transaction) |
| Disk full | write error | 500 `server_error`; reads keep working |
| Invalid browser time zone | `isValidTimeZone` false | The stored zone is kept (UTC for new users) |
| Base localStorage unreadable | `parseStored(...).unreadable` | J8.5 text, no import |
| Cookies blocked in the browser | sign-in then 401 | Back on `/signin` (no specific copy; Open question 10) |
| Brute force on sign-in or invite codes | Rules 56 and 57 | 429; code space about 3.3e9 with 7-day life |
| DNS rebinding against 127.0.0.1 | Host check | 400 |

## Migration plan from the base app

1. **Branch.** `change-1-saas` from tag `base-0.1.0`. Add the Rule 101 freeze check first.
2. **Server skeleton.** `server/` with config, clock, database, migrations, security pipeline and static allowlist. `scripts/serve.js` becomes the entry and keeps the `start` export. Move `index.html` and `app.css` to `public/`. Landing, legal and 404 shells. Security header tests.
3. **Accounts.** Sign-up, sign-in, sign-out, sessions, CSRF, rate limits, forgot and reset, the outbox and `/dev/outbox`.
4. **List.** The items API and `/app`. Port `view.js` and `main.js` to `list-view.js` and `pages/app.js` with Look 1. Edit and Undo. Delete `view.js` and `main.js`.
5. **Households.** Invites, join, members, leave, ownership, isolation tests.
6. **Plans and billing.** Limits, the stub provider, checkout, cancel and resume, the tick, the dev clock control.
7. **The rest.** Settings, reminders, export, account deletion, import, polling and announcements.
8. **Hardening and acceptance.** Width, axe and keyboard. Write `acceptance/change-1/`.

    Owner decision: the base `acceptance/ac-j01..j11` target the old single page at `/`. They are human-owned and cannot be edited during a run. Proposed: archive them unchanged under `acceptance/base-0.1.0/`, outside the default glob. ux.md AC-J6 already re-runs base AC-J2 to AC-J8 on `/app`.

**Existing users' data.** There is no server data to migrate. The base list moves only through the J8 import, at the user's choice, and the browser copy is removed only when the user asks.

**Rollback.** The base app stays at tag `base-0.1.0`. The new server does not touch the `pantry-timer` localStorage key except through the explicit remove action.

## Deliberately stubbed: what a real production launch still needs (owner decisions)

1. **Payments** (spend, secrets, legal): a real payment provider account, a provider adapter behind `BillingProvider`, live keys and a webhook secret in a secret manager, tax and VAT, final prices and currency, receipts, refunds and dunning, and a decision on who pays after an ownership transfer.
2. **Email** (spend, secrets): a provider, a sending domain with SPF, DKIM and DMARC, bounce and complaint handling, a `MailTransport` adapter, absolute link origins (`PT_PUBLIC_ORIGIN`), and RFC 8058 one-click unsubscribe over HTTPS.
3. **Hosting** (spend, deploy): a host, a domain, TLS and HSTS, `Secure` and `__Host-` cookies, a non-loopback bind behind a proxy (and with it a decision on trusting `X-Forwarded-For`), multi-instance rate limiting and scheduling, and possibly a managed database instead of one SQLite file.
4. **Legal and user data:** approved terms, privacy policy, cookie notice, GDPR data-processing terms, retention periods (audit 365 days, soft delete 30 days), and the consent basis for reminders that are on by default.
5. **Operations:** backups with a tested restore, monitoring and alerting, an incident contact, log retention and a support inbox.
6. **Security:** `security-reviewer` sign-off on auth, sessions, CSRF, invites, billing webhooks and deletion before the first real user. Optional 2FA and breached-password checks.
7. **Published copy:** every string in ux.md and the NEW strings here need a human before launch, including the $3 placeholder price.

## Open questions

1. **Undo timing source.** decisions.md says "8 s, server soft delete"; ux.md (a11y-reviewed) says 20 s with a client-deferred DELETE. I followed ux.md. Confirm, and record the correction in decisions.md.
2. **Tab closed inside the Undo window (A6).** The removal is lost today. Option: send the pending DELETE with `fetch(..., {keepalive:true})` on `pagehide`. That changes the A6 lead decision.
3. **SameSite=Strict.** A link from a real email client arrives without the session cookie, so a signed-in user sees sign-in once. Lax would avoid it. Strict was requested, so I kept it.
4. **Sign-up enumeration.** ux.md J3 requires "An account with this email already exists". This leaks which emails have accounts. Keep it, or switch to a "check your email" flow before launch?
5. **Session lifetime.** Sliding 30 days with no absolute cap. Add a 90-day absolute cap?
6. **Emailed invites.** They are not bound to the invited address (anyone with the link may join, once). Bind them?
7. **Shared invite link.** It is multi-use for 7 days, and the code is stored as is so the owner can see it again (ADR-0007). Make it single-use, or store it encrypted?
8. **Sole member joining another household** (Rule 47). The old household is orphaned and purged after 30 days, which matches "Your items stay in A" only briefly. Alternative: refuse the join until the user exports or deletes.
9. **Reminders on by default** for every member. Confirm the consent basis.
10. **NEW copy not in ux.md**, needs a human:
    - invalid unsubscribe token;
    - unknown invite code (no owner to name);
    - 429 text for invite lookup and other endpoints;
    - invite email subject and body;
    - `syncSummary` wording for removals and edits;
    - "Only the owner can change the plan.";
    - the dev-only "No plan end to advance to.";
    - the generic 404 page;
    - cookies-blocked guidance;
    - the plural rule applied outside J8 ("1 item (Household, up to 1,000)", "Eat first today: 1 item", "1 email written").
11. **Global item ids.** AUTOINCREMENT ids reveal how many items exist across all households. Switch to random ids before launch? Sorting would then need `created_at` plus a sequence.
12. **Warning flag.** `--no-warnings` (verified) hides every warning. `--disable-warning=ExperimentalWarning` is narrower; verify it on Node 22.23 and switch if it works.
13. **Base acceptance suite.** Archive under `acceptance/base-0.1.0/` (Migration step 8). This needs a human, because acceptance files are human-owned.

103a. **Follow-up amendments (change run 1, owner chose "close the open QA and review items"; dark run, LEAD).** (a) Rule 57 gains a row: 5 wrong current-password attempts per user per 10 minutes on `POST /api/me/password`, then 429 `rate_limited` without checking the password; separate counter from account deletion; success clears it. (b) Rule 55 step 1 accepts the Origin of either allowed host of Rule 32 (127.0.0.1 or localhost, same port). (c) The scheduler tick purges expired rate-limit keys and expired or used unsubscribe tokens. (d) Rule 53 wording corrected (reset). Reason: reviews.md rows 7 to 10. All two-way doors.
