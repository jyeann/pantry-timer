# pantry-timer-saas-2: UX (phase 2)

Written by LEAD, cut down to the two key screens and the journeys behind SC1 to SC6 of `brief.md`. Not yet reviewed by `a11y-architect` for the rest of the product; the contrast of the key screens is reviewed on the design-approved page. English only. Status is always shown in words; colour only adds emphasis.

**Key screens (kickoff choice `design: key`):** K1 Household list (`/app`) and K2 Sign up (`/signup`). Chosen because K1 is where people spend their time and K2 is the first form they meet. The landing page and pricing are not designed in this gate.

## Journeys
- **J1 Sign up (SC1, SC2).** Fields: Email, Password (hint "At least 8 characters." always visible), Display name (optional), checkbox "I agree to the draft Terms and Privacy notice". Button "Create account". In flight: the button reads "Creating account..." and the form is disabled. Success: lands on `/app` with the empty message. Errors sit under their field; with 2 or more, a summary "There are N problems" with one link per error comes first. Too many attempts: "Too many attempts. Wait 1 minute and try again." and the button stays disabled.
- **J2 See what to eat first (SC3).** `/app` shows h1 "<Name>'s household", an add form, and the list soonest first. Phrases are exactly "expires today", "1 day left", "N days left", "expired 1 day ago", "expired N days ago". "Eat first" is shown for 0 to 3 days left, "Expired" for past dates.
- **J3 Add an item (SC4).** Fields Name and Expiry date, button "Add item". Empty name: "Enter a name for the item." Missing date: "Pick an expiry date." Focus returns to Name after a successful add.
- **J4 Free limit (SC5).** At 30 items the button is disabled and the message reads "Free plan holds 30 items. Upgrade to Household to add more."

## Screens and states
| State | K1 Household list | K2 Sign up |
|---|---|---|
| empty | "Nothing here yet. Add an item above with its expiry date to see what to eat first." | blank form |
| loading | list placeholder rows with text "Loading your list..." | button "Creating account..." |
| filled | 5 items, mixed status | all fields valid |
| error | add form errors, plus a sync banner "Could not reach the server. Your changes are not saved. Try again." with a "Try again" button | summary and per-field errors |
| disabled | "Add item" at the free limit, with the reason shown | form disabled after too many attempts |
| focus | visible ring on every control | visible ring on every control |

Long or hostile names wrap and are shown as plain text, never truncated.

## Copy
Exactly as written above. Sample items for the render: Spinach, Greek yoghurt, Chicken thighs, Oat milk, Rice.

## Accessibility and responsive rules
- Layouts checked at 600 px and 768 px and above (`breakpoint.sm`, `breakpoint.md`), no horizontal scroll.
- Tab order follows reading order; a skip link comes first; focus ring on every control; targets 44 px or larger.
- Field errors are linked with `aria-describedby` and `aria-invalid`. A status region announces results that appear without navigation.
- Text on its background meets WCAG 2.2 AA (4.5:1, 3:1 for large text). Pink and red gradients are decoration and never sit under text.

## UI acceptance checks
1. K2: submit with a 5-character password: see "Password must be at least 8 characters. Yours has 5." under Password, focus on Password.
2. K2: submit with an existing email: see the in-use message under Email, nothing created.
3. K1: with no items, see the empty message; add "Spinach" dated tomorrow: row shows "1 day left" and badge "Eat first", focus on Name.
4. K1: submit an empty Name: see "Enter a name for the item." under Name.
5. K1: with 30 items, "Add item" is disabled and the limit message is visible.
6. Both screens: at 600 px and 768 px wide, no horizontal scroll; Tab reaches every control with a visible ring.

## All pages (round 3)
After the owner chose look A, every other page of the product was designed from `../pantry-timer/changes/1/ux.md` (screens, states and copy as written there). The list and files are on `design-approved-page.md`. This file still describes the two key screens only.
