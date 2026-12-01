# Changelog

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
