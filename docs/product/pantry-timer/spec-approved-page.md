# Spec-approved page: Pantry Timer

> Dark run: this page was written for the owner but not reviewed by them. The gate is logged as skipped, never approved.

## Problem and who it is for

One person cooking at home forgets which food in the pantry will go off first, and ends up throwing it away. Today they use memory, a note, or a spreadsheet. Pantry Timer is one page where they type what they have and when it expires, and it shows what to eat first. There is no sign-up and nothing to install.

## Not building

No accounts, no server, no sync between devices, no analytics, no payments, no personal data. No barcode scanning, recipes, quantities or notifications. No undo or confirmation when removing an item. Later, maybe: editing an item, export and import, a setting for the "eat first" window, offline install, other languages.

## The real choices

1. **Build it ourselves, not adopt an existing app.** The one web option (Grocy) needs a server and a login; the others are phone apps you install. Trade-off: we maintain a small page ourselves.
2. **The list lives only in your browser.** Alternative: a small server. Browser-only is simple and private, but the list exists only on that device and is lost if browser data is cleared. The page says so on screen.
3. **The look: "clean".** Alternatives were a warm look and a bold look, rendered and compared. Clean puts the least between you and the item names, uses the device's own font, and keeps red for "Expired" only. The owner did not choose this; an agent did.
4. **"Eat first" means expiring within 3 days, including today and anything already expired.** Alternatives: 1 or 7 days. Easy to change later.

### Stack

Proposed: a plain web page with no framework and no build step, tested with Node's own test runner and a real browser. Gate support: proven. Alternatives: Vite with React and TypeScript (experimental support; every check would run, but far more machinery than one form and one list needs), or a mixed test setup (experimental, and loses coverage and test-quality checks).

Checks the gate would not run here: mutation testing, test-quality and replicate runs, and a type check, because the harness gate is not available in this sandbox. Coverage is measured only on the pure logic. The hidden tests run only by hand.

## Screens

The looks and key screens (empty list, populated list with an expired item) are in the design page: design-approved-page.md. The look was chosen by an agent in a dark run, so the owner has not approved it.

## Done means

- A first visit shows an empty list and an add form, with no login.
- I can add a name and expiry date and see it in the list at once.
- The list is ordered soonest first, expired items on top, with the time left in words.
- Items expiring within 3 days, and expired ones, carry the words "Eat first"; expired ones also say "Expired".
- I can remove an item, and the empty message returns when none are left.
- Leaving a field empty adds nothing and tells me which one is missing.
- After reloading, the same list is there.
- After the page has loaded it contacts no other site.
- It works on a phone-width screen with the keyboard only, and every control has a label.
- It tells me the list is stored only in this browser.

## What we're unsure about

- Hosting: a free static host is assumed. Any cost is a spend decision for the owner.
- Privacy: nothing beyond the on-screen storage note. A formal statement is a legal decision.
- Removing has no confirmation or undo. Acceptable?
- The 100-character name limit and all the on-screen wording are new text that nobody has approved.
- Whether the page should announce an item's position in the list when added.
- "No network requests" is read leniently: reloading fetches the page's own files. A strict reading would need offline support, which is parked for later.
- The experimental parts: nothing here uses the experimental stack, but several quality checks are weaker than in a full run (see Stack).

## Who judges each layer

| Layer | Judged by | Why |
|---|---|---|
| problem | skip (dark run) | the owner was not asked |
| impression | checks and developer review | screens checked in a browser for overflow and tap size; the look was chosen by an agent |
| approach | developer review | read-only architect, reviewed by the lead agent |
| correctness | checks | unit tests, browser journeys, hidden tests run by hand |
| craft | reviewers and a first-time-user walk | code, security and accessibility reviewers, then an independent browser walk |
