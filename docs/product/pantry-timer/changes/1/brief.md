# Change 1 brief: Pantry Timer as a SaaS (dark run, local, stubs)

Owner request (verbatim, 2026-12-01): "use this base app as core and run testing to run a existing code base with change request to a final product, the goal is to complete exactly as a saas product direction."
Constraints come from `decisions.md` in this folder: everything runs locally, external services are stubs, nothing is deployed, charged or published, and the gates are skipped and logged.

## Problem and customer

**Idea in one sentence:** the same "what do I eat first" list, now kept on a server so a whole household sees one shared, synced list on every device and gets a reminder before food goes off.

**Primary customer: a household of 2 to 6 people sharing one kitchen** (a family, a couple or a shared flat). One person signs up, creates the household and invites the others.
**Job to be done:** "When any of us shops, cooks or opens the fridge, show us the same list of what expires next, and remind us before something goes off, so we stop throwing food away and buying it twice."
**Why they would pay:** the base app already does the job for one person on one device for free. Shared, synced lists across several people's phones and email reminders are what consumer trackers charge for (see below). The base app cannot offer either without a server.

**Why not small cafes or kitchens:** kitchen expiry tools (Expirio from $47 a month, Date Check Pro, FreshCheq) sell food-safety compliance: HACCP logs, prep labels, audits and multi-site reports. That is a different product, with legal exposure that a name-and-date list does not meet. Cafes are deferred.

## Existing products (with sources)

| Product | What it does well | What it gets wrong, or what we learn | Price seen | Source |
|---|---|---|---|---|
| Fango (Android/iOS) | One subscription covers up to 4 phones as one household. Free full trial month | Mobile install only | Subscription (price not shown) | https://play.google.com/store/apps/details?id=fi.fango.app |
| StockPal | Household sharing through an invite code. One subscription covers all members | iOS only, a full inventory app | Not listed | https://apps.apple.com/app/id6761338566 |
| FIFO: Pantry and Recipes | Household sharing, recipes | Bundles recipes; price is high for the job | $7.99 a month | https://apps.apple.com/ca/app/id6783625628 |
| Expiry (A. Eriksen) | Cheap, works with Apple Family Sharing | Apple only | $4.99 to $9.99 a year | https://apps.apple.com/us/app/expiry/id1606893630 |
| Xpiry, Food Stock | AI recipes, inventory | No clear sharing | $3.99 to $5.99 a month, $39.99 to $49.99 a year | https://apps.apple.com/app/id6756198499 , https://apps.apple.com/app/id6757546143 |
| Expirio (business) | Expiry tracking for shops and kitchens | Business compliance product, not households | Free to 100 products, then from $47 a month | https://www.capterra.com/p/147621/Expirio/alternatives/ |
| Grocy (open source) | Full self-hosted stock tracking | Needs a self-hosted server and lots of setup | Free | https://github.com/yinchinan010/grocy |

Pattern: paid consumer trackers cost about $2 to $8 a month or $5 to $50 a year, and household sharing is the main paid feature. They are almost all native mobile apps. A browser-first shared list with no install is still open.

## Decision: extend

Extend the existing Pantry Timer: its date, status, sort and name rules are tested and already match the job, so we keep them and add accounts, a server and sharing around them. Adopting Grocy would bring the setup burden the base brief rejected, and the mobile apps cannot be extended.

## How the existing app is reused as the core

- **Stays:** `src/dates.js` (calendar-day counting in the user's local time zone), `src/status.js` (phrases, "expired", "Eat first" within 3 days), `src/items.js` (`normaliseName`, `validateInput`, `sortItems`, focus after remove) and the "clean" Look, which gets the stronger design pass the owner asked for.
- **Changes:** storage moves from `localStorage` (`src/storage.js`) to a local server and database behind an account. Item ids come from the server. The list belongs to a household, not a browser.
- **New:** sign-up and sign-in, households and invites, plans and limits, a stub checkout, an email outbox, settings, export and account deletion.
- **Migration:** on first sign-in, if the browser still holds a base-app list, the user is offered to import it into their household.

## MVP scope

Each capability is marked **REAL** (built and tested locally against the local database) or **STUB** (a local stand-in for an external service).

**In**
- Accounts: sign up with email and password, sign in, sign out, password reset by emailed link. REAL (the reset email is STUB delivery).
- Sessions: a signed-in session survives a reload and ends on sign-out. REAL.
- Sync across devices: the list is kept on the server; another browser signed in to the same household sees changes after a reload or within about 10 seconds. REAL (local server).
- Household sharing: create a household, invite by email, accept the invite, see members, remove a member, leave. Each item shows who added it. REAL (invite email STUB delivery).
- Items: add, edit (name and date), remove, all using the base rules. REAL.
- Plans and limits: enforced by the server. REAL.
- Billing: upgrade through a stub checkout page, cancel, and see the current plan and next renewal date. The provider is a **STUB**: no card number is taken and nothing is charged.
- Email reminders: a daily digest of items expiring within the "eat first" window, on or off per user. Scheduling and content are REAL. Delivery is **STUB**: messages are written to a local outbox file and a dev-only outbox page.
- Settings: display name, "eat first" window (1 to 7 days, default 3), reminder on or off. REAL.
- Data export: download the household list as CSV and JSON. REAL.
- Account deletion: delete my account and my data, with confirmation; if I am the only member, the household goes too. REAL.
- Legal pages: terms and privacy drafted as placeholders, visibly marked "draft, not approved". STUB (legal text).
- Hosting: runs only on `node scripts/serve.js` on 127.0.0.1. STUB (no deploy).

**NOT in this MVP:** real payment provider, real email sending, deploy, domain, social or SSO login, two-factor sign-in, mobile apps, push notifications, barcode/OCR, recipes, shopping lists, quantities, categories, business or cafe features, admin console, analytics, translations.

**Later:** cafe/kitchen plan with labels and logs, push notifications, PWA and offline, 2FA, annual billing, translations, a support inbox.

## Plans (plain terms; prices are placeholders, see open questions)

| Plan | Price | Limits |
|---|---|---|
| Free | $0 | 1 member (no invites), up to 30 items, no email reminders, export allowed |
| Household | $3 a month (placeholder) | Up to 6 members, unlimited items (fair-use cap 1,000), daily email reminders, custom "eat first" window |

Downgrading never deletes items: over the limit, you can view and remove but not add. Free must always allow export and account deletion.

## Success criteria (testable in a browser)

**First use and accounts**
- **SC1** A first-time visitor sees what the product does, the Free and Household plans with their limits and prices, and Sign up and Sign in controls. The list is not shown until signed in.
- **SC2** After signing up with an email and a password of 8 or more characters, the user lands on an empty list for their new household, with the empty-state message.
- **SC3** Signing up with an email already in use, or a short password, shows a message naming the problem and creates nothing.
- **SC4** After signing out, visiting the list sends the user to sign in. After signing in again, they see their items unchanged.
- **SC5** "Forgot password" puts a reset link in the outbox. Opening it lets the user set a new password; the old one no longer works and the link cannot be used twice.

**The list (base rules kept)**
- **SC6** Adding, ordering, the day phrases, the "expired" and "Eat first" markers, and the empty-name and no-date messages behave as in the base brief SC2 to SC8.
- **SC7** The user can edit an item's name or date. The list re-sorts and the phrase updates at once.
- **SC8** On first sign-in in a browser that still holds a base-app list, the user is offered to import it. After accepting, those items appear in the household list.

**Sync and sharing**
- **SC9** An item added in one browser appears in a second browser signed in to the same household after a reload, or within 10 seconds without one.
- **SC10** A Household-plan owner invites an email address. Opening the invite link from the outbox and signing up or signing in joins the household, and the newcomer sees the same list.
- **SC11** The members page lists every member. The owner can remove a member, who then loses access on their next request. A member can leave.
- **SC12** A signed-in user cannot see or change another household's items, even by editing an id in the address or the request. They get a "not found" response.

**Plans and billing (stub)**
- **SC13** On Free, adding a 31st item is refused with a message that names the limit and offers an upgrade. The invite control explains that inviting needs Household.
- **SC14** Upgrading opens a stub checkout page clearly labelled "test mode, no charge". After confirming, the user sees Household as the current plan, with a renewal date, and the limits are lifted.
- **SC15** After cancelling, the user sees the date when the plan ends. After that date (simulated), the account is on Free, no items are deleted and adding is blocked while over the limit.

**Reminders (stub delivery)**
- **SC16** With reminders on, running the daily reminder job puts one email per member in the outbox, listing only the items within that member's "eat first" window. If nothing is due, no email is sent.
- **SC17** Turning reminders off in settings stops that member's emails on the next run. Every reminder email has a working one-click "turn off reminders" link.

**Settings, export, deletion**
- **SC18** Changing the "eat first" window to 5 days updates which items show "Eat first" at once and after a reload.
- **SC19** Export downloads a CSV and a JSON file containing every item's name, expiry date and who added it.
- **SC20** Deleting the account asks the user to type a confirmation. Afterwards they are signed out, cannot sign in with that email, and their data is gone from the database.

**Quality**
- **SC21** At 375 px wide, every page fits without horizontal scrolling. Every control can be used with Tab and Enter and has an accessible label.
- **SC22** Terms and privacy pages are linked from sign-up and every page footer, and each says "draft, not approved".
- **SC23** No page sends a request to any host other than the local server (checked by recording requests in a browser test).

## Risks

- **Security of real logins and user data:** passwords, sessions, invites and deletion need `security-reviewer`: hashed passwords, CSRF protection, rate-limited sign-in, and household isolation (SC12).
- **Stubs look finished:** a stub checkout or outbox can be mistaken for launch-ready. Every stub is labelled on screen and listed in the README.
- **Weak paying reason:** the base app is free and does the core job. If households do not value sharing and reminders, the paid plan will not sell.
- **Date rules across members:** each member counts days in their own time zone; reminders use the member's zone.

## SaaS readiness: needed for a real launch (owner decisions, not agent decisions)

1. A real payment provider account, keys, tax and VAT handling, and the final prices (spend, secrets, legal).
2. A real email provider, a sending domain with SPF/DKIM, and bounce handling (spend, secrets).
3. Hosting, a database service, a domain and TLS (spend, deploy).
4. Approved terms, privacy policy, cookie notice and GDPR data-processing terms (legal, user data).
5. Backups with a tested restore, monitoring, alerting and an incident contact (operations).
6. Production secrets in a secret manager, and a security review before the first real user.

## Open questions with defaults

1. **Primary customer?** Default: households of 2 to 6. Cafes later.
2. **Household plan price?** Default placeholder $3 a month, no annual plan. **Needs the owner** before any real launch (pricing is spend and scope).
3. **Free item limit?** Default 30 items, 1 member.
4. **Sign-in method?** Default email and password only; no social login.
5. **Live updates or reload?** Default polling every 10 seconds; no websockets.
6. **Reminder time?** Default 08:00 in the member's time zone, run on demand in tests.
7. **What happens to a household when its owner deletes their account?** Default: ownership passes to the longest-standing member; if none, the household is deleted.
8. **Legal text and real providers?** Placeholders and stubs only. **Needs the owner** (legal, spend, secrets).
