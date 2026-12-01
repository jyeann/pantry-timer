# pantry-timer-saas-2: brief (phase 1)

Written by LEAD, not by `product-scoper`: phases 1 and 2 are cut down to what the look gate needs. The owner has not approved this scope; it is logged in `decisions.md`.
Base: the shipped Pantry Timer (`../pantry-timer/`) and its first SaaS change (`../pantry-timer/changes/1/brief.md`, SC1 to SC23). This run is a second, separate SaaS run with a new look from `design/direction.md` in `claude-setup` (reference: lovable.dev).

## Problem and customer
A household of 2 to 6 people shares one kitchen. They throw food away because nobody sees one shared list of what expires next. They want one list, on every phone, that says what to eat first.

## Decision: extend
Keep the tested date, status, sort and name rules of the base app. Add accounts, a household and sync around them (as in change 1). The new work in this run is the look.

## Not building (this run)
Real payments, real email sending, deploy, domain, social login, apps, recipes, cafe features. Stubs stay labelled.

## Success criteria (user-visible, testable)
- **SC1** A new visitor can create an account with an email and a password of 8 or more characters, and lands on an empty list with a message saying what to do next.
- **SC2** A wrong or missing sign-up field names the problem next to the field and creates nothing.
- **SC3** Items are shown soonest first, each with its name, its time-left phrase and a word badge ("Expired", "Eat first"). Colour is never the only signal.
- **SC4** A person can add an item with a name and a date; an empty name or missing date shows a message and adds nothing.
- **SC5** On Free, the 31st item is refused with a message that names the limit and offers an upgrade.
- **SC6** Every screen works at 600 px and 768 px wide and above, with the keyboard alone, and meets WCAG 2.2 AA contrast.

## Open questions (defaults)
1. Household plan price: placeholder $3 a month. Needs the owner before any launch.
2. Look: chosen by the owner at `design-approved`, never by an agent.
