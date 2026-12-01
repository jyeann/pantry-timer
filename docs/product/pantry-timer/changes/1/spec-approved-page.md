# Spec-approved page: Pantry Timer as a SaaS (change 1)

> Dark run: written for the owner but not reviewed by them. The gate is logged as skipped, never approved. Everything outside the app (payments, email, hosting) is a local stand-in.

## Problem and who it is for

A household of two to six people shares one kitchen, and food goes off because nobody can see the same list. The first Pantry Timer keeps one person's list inside one browser. This change turns it into a service: one shared, synced list for the whole household on every phone, with reminders before food goes off, a free plan and a paid plan.

## Not building

Real card payments, real email sending, going live on the internet, social sign-in, two-step sign-in, phone apps, push notifications, barcodes, recipes, shopping lists, café or restaurant features, analytics, other languages. Several households per person.

## The real choices

1. **Who it is for: households of 2 to 6**, not cafés. Cafés mean food-safety logs and legal risk. Trade-off: a smaller first market.
2. **Extend the existing app, not rebuild.** The rules for dates, "Expired", "Eat first", sorting and names stay unchanged. The list moves from your browser to a server.
3. **Plans:** Free (1 person, 30 items, no email reminders) and Household ($3 a month placeholder; 6 people, up to 1,000 items, daily reminders, adjustable "eat first" window). Downgrading never deletes items; extra members become read-only.
4. **One home per person, owner and members.** If an owner deletes their account, the longest-standing member takes over; with no one left the household is deleted.
5. **Look: "masking tape".** The time left is written big on a strip of tape above each item, like a label on a jar. Alternatives were a till receipt and pantry shelves. An agent chose it; you have not.

### Stack

A plain web server on Node with no extra libraries, a built-in SQLite database, and the existing plain-JavaScript pages. Gate support: proven. Alternatives: a Vite and React stack (experimental support) or a mixed test setup (experimental, loses coverage checks). Checks the gate would not run in this sandbox: mutation testing, test-quality and replicate runs, a type check. Coverage is measured by Node's own tool.

## Screens

Three looks were rendered and compared; the chosen one and all key screens are in screens/design-approved-page.md. The look was chosen by an agent in a dark run.

## Done means

- I can sign up, sign in, reset a forgotten password (the reset email appears in a local outbox page) and sign out.
- My household's list is the same on my phone and my partner's, and updates within about 10 seconds.
- I can add, edit, remove (with a visible Undo for 20 seconds) and see the same "Expired" and "Eat first" labels as before.
- I can invite housemates by a link or code, remove a member, leave, or take over as owner.
- Free shows "N of 30 items" before I hit the limit; upgrading goes through a clearly marked test checkout with no card and no charge.
- I get a daily reminder email in the local outbox at 08:00 my time on the Household plan.
- I can export my items (CSV and JSON) and delete my account after typing my email.
- Nothing I type can break the page, and one household can never see another's list.
- It works at phone width, with a keyboard only, and sends nothing to any other website.

## What we're unsure about

- All prices, limits and wording are placeholders; every on-screen string needs human approval before real use.
- Whether the free static hosting you accepted earlier still applies: a service with accounts needs a server and a database, so hosting is now a spend decision.
- Payments, real email, hosting, legal text (terms, privacy, GDPR), backups, monitoring and a real security review are all still to be decided by you before any launch.
- The sign-up message reveals whether an email already has an account; invites are not tied to an email address.

## Who judges each layer

| Layer | Judged by | Why |
|---|---|---|
| problem | skip (dark run) | the owner was not asked |
| impression | checks and developer review | screens checked in a browser; an agent chose the look |
| approach | developer review | read-only architect, reviewed by the lead agent |
| correctness | checks | unit, browser acceptance and hidden tests, run in this sandbox |
| craft | reviewers and an independent first-time-user walk | code, security, accessibility, performance reviewers and a QA walk |
