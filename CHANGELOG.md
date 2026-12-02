# Changelog

## 0.3.0 - 2026-12-01

The second SaaS run (issue 1): every page of the product now uses the approved "look A". Behaviour,
wording and the API are unchanged.

### Changed

- All 20 pages and the markup the scripts build are restyled: cream page, near-black text, black pill buttons,
  white cards with 28 px corners and a soft shadow, muted grey secondary text, a small pink-to-red mark
  beside the name, blue "Eat first" pills.
- The members list is a table from 600 px up and a card list below (it was 900 px).
- Dialogs now fit and scroll on very small or zoomed screens.
- The Undo toast stays at the bottom of the screen on long lists.
- The look is light only. Dark mode support is removed (owner choice at the spec gate).
- The content-security policy now allows fonts from the site's own origin (`font-src 'self'`); nothing else changed.

### Added

- Design tokens in `design/`, a generator `npm run build:tokens` and the generated `public/tokens.css`.
- Inter, self-hosted in `public/fonts/` with its licence, preloaded on every page.
- Tests: `tests/look-tokens.test.js`, `acceptance/saas-2/ac-look-pages.test.js`; the look and static-file tests in
  `tests/safety.test.js`, `tests/http-units.test.js` and `tests/server.test.js` were amended for the new look.
- Records for the run in `docs/product/pantry-timer-saas-2/`: brief, UX notes, design, decisions, reviews, QA.

### Known

- Escalated to the owner and not changed: no dark look, no caching or compression, visual order of two banners,
  settings navigation shown in the approved pictures but not built, and the focus-to-heading rule on navigation.
  See `docs/product/pantry-timer-saas-2/reviews.md` and `qa.md`.
- The gate for this run skipped `accepted` (dark run); it was never approved.

## 0.2.0 - 2026-12-01

Pantry Timer becomes a local SaaS prototype: a shared household pantry list with accounts. It runs
on your own machine. Payments, email and hosting are stubs; nothing is deployed, charged or sent.

### Changed

- The list is stored on the server in a local SQLite database instead of only in the browser.
- Removing an item now has a visible Undo for 8 seconds. The 0.1.0 "no undo" limit is retired.
- Start the app with `node scripts/serve.js` and open the printed `127.0.0.1` address.
  Opening the page from `file://` does not work.

### Added

- Accounts: sign-up, sign-in, password change and reset, with email and password only.
- Sessions in an httpOnly cookie, lasting 30 days.
- Households: one household per user, invites by code or link, and member roles.
- Sync: other open tabs and devices see changes by polling every 10 seconds.
- Plans and limits, enforced by the server:
  - Free: 1 member, up to 30 items, no email reminders, export allowed.
  - Household: up to 6 members, up to 1,000 items, daily email reminders, a custom "eat first" window.
  - Prices are placeholders. Checkout is a TEST MODE stub: no card, no charge.
- Reminders at 08:00 in each member's time zone, written to a local outbox file (`/dev/outbox`).
- Export of household data, and account deletion (ownership passes to the oldest member).
- Legal pages (terms, privacy): drafts, not approved.
- Command-line reminder run: `scripts/remind.js`.
- Configuration through `PT_*` environment variables. Production mode refuses to start without a
  webhook secret and `PT_STUBS_ACK=local-only`.

### Known limits

- Other open tabs and devices update by polling every 10 seconds, not live.
- The "You joined" notice is not announced to screen readers.
- The password change form has no attempt limit on the current password.
- Dates follow the browser locale.
- Copy, prices and plan limits are placeholders and not approved by the owner.
- During a pending Undo, the item counter can show rows the server still counts.
- Reminder emails list no dates and no link back to the app.
- Rate-limit and unsubscribe-token storage is not cleaned up yet.
- Development mode (no `PT_ENV`) exposes every mailed token at `/dev/api/outbox`. Keep it on localhost.

## 0.1.0 - 2026-11-30

First version of Pantry Timer.

### Included

- Add an item with a name (up to 100 characters) and an expiry date.
- One list sorted by expiry date, soonest first. Expired items sit at the top and are labelled "Expired".
- Time left in plain words, for example "expires today", "1 day left" or "expired 2 days ago".
- Items expiring within 3 days, and expired items, are marked "Eat first".
- Remove an item. When the list is empty, the empty-state message returns.
- Missing name or date is refused with a message naming the field.
- The list is saved in this browser (`localStorage`) and is still there after a reload.
- A notice on the page that the list is stored only in this browser.
- Works at phone width and with the keyboard alone.

### Known limits

- A second open tab does not update live.
- Dates use the browser's locale.
- Removing an item has no undo.
- The on-screen wording has not been approved by the owner.
