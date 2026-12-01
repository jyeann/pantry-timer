# Pantry Timer

A shared household pantry list with expiry dates, built as a local SaaS prototype.
Households sign up, invite members, share one list that shows what to eat first, and get
reminders. The app runs on your own machine: it is not deployed, charges nothing, and sends no email.

## What is real and what is stubbed

| Area | Status | Notes |
|---|---|---|
| Accounts (sign-up, sign-in, password reset) | REAL | Email and password, stored in a local SQLite database. |
| Sessions | REAL | httpOnly cookie, 30 days. |
| Households and invites | REAL | One household per user. Invite by code or link. |
| Sync between devices | REAL | Other open tabs and devices pick up changes by polling every 10 s. |
| Plans and limits | REAL | Enforced by the server. Free and Household plans; prices are placeholders. |
| Reminders (scheduling and content) | REAL | 08:00 in each member's time zone, written to the outbox. |
| Export | REAL | Member data can be exported. |
| Account deletion | REAL | Ownership passes to the oldest member; a household with no members left is deleted. |
| Payments | STUB | TEST MODE checkout. No card is taken and nothing is charged. |
| Email delivery | STUB | Mail is written to a local outbox file, viewable at `/dev/outbox`. Nothing is sent. |
| Hosting | STUB | Listens on 127.0.0.1 only. |
| Legal pages | STUB | Terms and privacy text are drafts and are not approved. |

## Run it

You need Node.js 22.13 or newer. There are no other runtime dependencies to install.

```sh
node --disable-warning=ExperimentalWarning scripts/serve.js
```

The command prints a line like `Serving at http://127.0.0.1:PORT`. Open that exact address in your browser.

- Use the printed `127.0.0.1` address. `localhost` is accepted for reading, but writes from a
  `localhost` page are refused by the Origin check (403 `csrf_failed`).
- Do not open `index.html` or any file in `public/` directly from `file://`. Browsers block the
  module scripts there, so the page will not work. This was accepted by the owner. Always run the server.

### Configuration

The server reads these environment variables:

| Variable | Meaning |
|---|---|
| `PT_ENV` | `development`, `test` or `production`. If unset, the server starts in **development**. |
| `PT_PORT` | Port to listen on. `0` or unset picks a free port. |
| `PT_ORIGIN` | Address of the running app, used for the "Open Pantry Timer" link in reminders sent by `scripts/remind.js`. Without it (and without `PT_PORT`) that line is left out. |
| `PT_DB_PATH` | SQLite database file. Default `.data/pantry-timer.db`, relative to the working directory. |
| `PT_OUTBOX_PATH` | Outbox file for "sent" email. Default `.data/outbox.jsonl`. |
| `PT_NOW` | Fixes the server clock (ISO instant with a time zone). Allowed only with `PT_ENV=test`. |
| `PT_SCHEDULER` | `off` disables the in-process scheduler (`on` enables it in test mode). |
| `PT_BILLING_PROVIDER` | Must be `stub` (the only provider in this build). |
| `PT_BILLING_WEBHOOK_SECRET` | Required in production, 32 characters or more. Generated automatically in other modes. |
| `PT_STUBS_ACK` | Must be `local-only` in production, to acknowledge that payments and email are stubs. |

**Warning.** Without `PT_ENV`, the server runs in development mode. Development mode exposes
`/dev/api/outbox`, which lists every mailed token without a session.
Never expose a development server beyond localhost. Production mode refuses to start unless
`PT_BILLING_WEBHOOK_SECRET` and `PT_STUBS_ACK=local-only` are set.

Reminders can also be run once by hand:

```sh
node scripts/remind.js            # forced run: no 08:00 gate, no dedupe
node scripts/remind.js --scheduled  # applies the 08:00 gate and once-per-day dedupe
```

## The look

Every page uses one look ("look A", approved for the second SaaS run, issue 1). It is data, not hand-written CSS:

- `design/tokens.json` is the director's token file (colours, type, spacing, corners, shadow). Do not edit it here.
- `design/tokens.proposed.json` holds the values measured from the reference site and not yet approved by the director.
- `npm run build:tokens` regenerates `public/tokens.css` from the two files. A test fails if it is out of date.
- `public/app.css` may only use those tokens: no raw colours, no pixel sizes (except the 600 and 768 px breakpoints), no other shadows.
- The font is Inter, served from `public/fonts/` (Latin subsets of three weights, with the licence file). Nothing loads from another site.
- The look is light only. A device set to dark mode still gets the light pages.

The pages the look was approved on, with screenshots and the review and QA reports, are in `docs/product/pantry-timer-saas-2/`.

## Run the tests

```sh
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install   # the Playwright download is only needed for tests
npm test                    # unit and server tests (Node test runner)
npm run test:coverage       # the same tests with coverage thresholds (lines 80%, branches 70%, functions 80%)
npm run test:acceptance     # change 1 browser journeys; needs Chromium
node --test --test-concurrency=1 acceptance/saas-2/*.test.js   # the look, on the running server; needs Chromium
npm run test:acceptance:base  # base 0.1.0 journeys; passes only against the tag base-0.1.0
```

Acceptance tests need Chromium. Playwright finds it through `PLAYWRIGHT_BROWSERS_PATH`; set it to
the folder that holds the browser if it is not in Playwright's default location.

## What is not included

- Real payments, card capture or invoices.
- Real email delivery, or any email provider.
- A domain, hosting, or TLS.
- An approved privacy statement or terms of service.
- Backups, monitoring, or a secret manager.
- Social sign-in, two-factor sign-in, or mobile apps.

## Known limits

- A second open tab or device sees changes by polling every 10 s, not live.
- The "You joined" notice is not announced to screen readers.
- The password change form has no attempt limit on the current password.
- Dates follow the browser locale, so the format depends on browser settings.
- Copy, prices and plan limits are placeholders and unapproved.
- During a pending Undo, the item counter can show rows the server still counts.
- Reminder emails list no dates and no link back to the app.
- Rate-limit and unsubscribe-token storage is not cleaned up yet.
- No dark look: the pages stay light whatever the device setting.
- The server sends `Cache-Control: no-store` on everything, so the stylesheets and the three font files (about 150 KB) are fetched again on every page. No compression either. Fine on 127.0.0.1; a launch decision.
- The page header has one account menu; the approved pictures also show settings tabs and header buttons that were not built.

## Before a real launch

- Payment provider, with real prices and tax handling.
- Email provider and a sending domain.
- Hosting and TLS.
- Legal text approved by the owner (terms, privacy, data-protection notices).
- Backups and monitoring.
- Secrets in a secret manager, not environment files.
- Security sign-off.
- Owner decisions on the limits above.

## Project notes

- Base app (0.1.0, single-page, browser-only) is tagged `base-0.1.0`.
- Change record and decisions: `docs/product/pantry-timer/changes/1/`.
- Release notes: `CHANGELOG.md`.
