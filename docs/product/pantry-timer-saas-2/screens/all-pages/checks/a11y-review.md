# Accessibility review, all pages, look A (WCAG 2.2 AA)

Reviewer: a11y-architect. Scope: the 16 files `screens/all-pages/look-a-*.html` (landing, sign-in, forgot-password, reset-password, household-list-more, settings-household, join, no-household, settings-plan, checkout, settings-reminders, settings-account, dev-outbox, terms, privacy, shared-states). Each holds the main screen plus a gallery of states. No rendered file, token or build script was edited. Only this file was written. Evidence (PNGs, JSON) is in `/tmp/claude-0/a11yall/` and is not part of the repo.

Spec used: `changes/1/ux.md` (including the LEAD navigation amendment), `design/direction.md`, `design/tokens.json`, `tokens.round2.json`, and the round 2 review (R2-01..R2-09).

All 16 files are static HTML with no script. That decides what could be tested: markup, names, roles, order, contrast, size, reflow, axe. Behaviour (focus moves, dialog focus trap, Esc, live announcements, timers, aria-busy updates) cannot be tested. See "What I could not check".

## Verdict

**Look A, all pages: pass with changes.** axe-core reports 0 violations in all 64 runs (16 files x 320, 375, 600, 768). There is no horizontal scroll at 320, 375, 600 or 768 at default size, at text-only 200 percent, or with 1.4.12 text spacing. Contrast, focus ring, target size (2.5.8), switch semantics, show/hide password, the members table / card swap, TEST MODE region and typed confirmation markup are all sound. No finding is High.

Three Medium findings should be fixed before design-approved: the dialog markup (AP-01), "Make owner" label-in-name (AP-02), and the invite-code name that screen readers will not read (AP-03). Several Lows are build notes. Separately, section 5 lists places where the pages differ from ux.md; some are missing controls (Leave household, row Edit, "Back to the list") that matter for operability once built.

## 1. Coverage

Playwright chromium, no options. Full-page screenshots at 375, 600, 768 (48 PNGs). 320 was run for axe and reflow only, not screenshotted. axe-core with tags wcag2a, wcag2aa, wcag21aa, wcag22aa. "v" = violations. "inc" = incomplete (needs review).

| File | 320 | 375 | 600 | 768 |
|---|---|---|---|---|
| landing | v0 inc0 | rendered, v0 | rendered, v0 | rendered, v0 |
| sign-in | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| forgot-password | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| reset-password | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| household-list-more | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| settings-household | v0 inc1 | rendered, v0 inc1 | rendered, v0 inc1 | rendered, v0 inc1 |
| join | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| no-household | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| settings-plan | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| checkout | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| settings-reminders | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| settings-account | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| dev-outbox | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| terms | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| privacy | v0 | rendered, v0 | rendered, v0 | rendered, v0 |
| shared-states | v0 | rendered, v0 | rendered, v0 | rendered, v0 |

The one "incomplete" is `aria-prohibited-attr` on the invite-code `<span aria-label>` (3 nodes), see AP-03. No other file has any incomplete. Extra axe pass at 768 with best-practice and experimental rules (supplementary, not WCAG failures): `region` on the dev bar in all 16 (AP-09), `landmark-unique` in checkout, settings-account, settings-household (gallery repeats), `heading-order` in dev-outbox (AP-10), `label-content-name-mismatch` x5 in settings-household (AP-02).

`scrollWidth <= innerWidth` at 320, 375, 600, 768 for all 16 (64 of 64).

What I looked at: landing and sign-in at 375, 600 and 768 as separate images. The other 14 files as three-width contact sheets (375 | 600 | 768 side by side, downscaled). For settings-household and settings-account the sheets were cut at 4200 px; I viewed the rest of settings-account at 768 separately. Not viewed as pixels: the lower part of settings-account at 375 and 600, and about 100 to 1000 px at the foot of settings-household. Those parts were checked by DOM and axe only. Also viewed: text-only 200 percent renders of household-list-more and settings-household at 600, and focus crops of the dev bar and the aria-current pill.

What I saw: nothing clipped or overlapping. The header nav wraps to three rows at 375. Add form is one column at 375 and three columns at 600 and 768. Focus rings clear in every Focus frame. Disabled and busy buttons are visibly grey. Members swap from cards (375) to a table (600, 768). The Delete account section has a heavy black border, an icon and the heading text.

## 2. Contrast (computed, WCAG relative luminance)

Token values: text #030303, surface #FBFAF8, card #FFFFFF, accent #4B73FF, text-muted #636363, hairline #C5C5C5.

| Pairing | Where | Ratio | Needed | Result |
|---|---|---|---|---|
| white on near-black | dev bar text and its Outbox link, TEST BUILD tag, Expired badge, primary buttons, aria-current pill | 20.62 | 4.5 | pass |
| text on surface / on card | body, headings, labels | 19.77 / 20.62 | 4.5 | pass |
| text-muted on surface | lede, footer line (16 and 14 px) | 5.76 | 4.5 | pass |
| text-muted on card | hints, row meta, note | 6.01 | 4.5 | pass |
| switch track border and knob (near-black) on card / surface | all switches | 20.62 / 19.77 | 3 | pass |
| switch On: white knob on black track | reminders | 20.62 | 3 | pass |
| heavy border (3 px near-black) on surface / card | Delete account, TEST MODE, Dev only, Draft banners | 19.77 / 20.62 | 3 | pass |
| aria-current pill: white on black; inactive pill border muted on surface | subnav | 20.62; 5.76 | 4.5; 3 | pass |
| near-black on accent | Eat first badge (14 px, 600) | 5.10 | 4.5 | pass |
| accent badge edge on card / surface | badge shape | 4.04 / 3.87 | 3 | pass (word also carries it) |
| focus ring accent on surface / card / black fill / dev bar black | all stops | 3.87 / 4.04 / 5.10 / 5.10 | 3 | pass |
| button and field borders (muted, 1 px) on card / surface | `.btn`, inputs, table rules | 6.01 / 5.76 | 3 | pass |
| hairline #C5C5C5 on card | **not used** (token declared, 0 uses) | 1.73 | n/a | R2-01 fixed |
| disabled primary: white on 50 percent black | busy and aria-disabled buttons | 3.90 | exempt (inactive) | exempt, see AP-11 |
| disabled secondary text, locked switch label (black at 50 percent) | Free reminders switch | 3.90 | exempt | exempt, see AP-11 |
| disabled field text, muted at 50 percent on card | Loading frames | 2.14 | exempt | exempt |
| pink/red gradient mark | logo, `aria-hidden` | 2.38 / 3.64 | exempt | exempt |

axe color-contrast raised nothing in 64 runs. Not measured: the native date input's picker icon and the browser checkbox (none in this set).

## 3. Findings

Severity: Medium = fix before design-approved; Low = fix in the build or note; Info = no change needed.

| ID | Sev | Files | WCAG | Evidence | Change | New token? |
|---|---|---|---|---|---|---|
| AP-01 | Medium | settings-household (Remove Sam), settings-plan (Cancel plan) | 4.1.2 Name, Role, Value; 1.3.1; 2.4.3 | Both dialogs are `<div role="dialog" aria-labelledby=...>`, drawn inline in the page flow. No `aria-describedby` for the consequence text, no `aria-modal`, not `alertdialog`. ux.md requires `role="alertdialog"`, labelled by the question, described by the consequence, inert background, initial focus on the safe button. The "Make Sam owner" dialog from the LEAD amendment is not drawn at all. "Keep" shows the focus ring through a fake `.is-focus` class, not real focus. | Use `role="alertdialog"` with `aria-labelledby` and `aria-describedby` (the consequence paragraph). In the build: modal, `inert` background, focus to Keep, Tab wrap, Esc = Keep, focus return (to the Members heading after remove). Add the Make owner dialog. | No |
| AP-02 | Medium | settings-household (table x2 rows, cards x2, all galleries: 5 axe nodes) | 2.5.3 Label in Name | Visible "Make owner", accessible name "Make Jun owner" (`aria-label`). The visible words are not a contiguous part of the name, so a voice user saying "click Make owner" fails. axe experimental rule `label-content-name-mismatch` flags 5 nodes. "Remove" to "Remove Jun" and "Cancel" to "Cancel invite for ..." are fine (prefix). | Make the visible text carry the person, for example "Make Jun owner", or change the name to start with the visible text ("Make owner, Jun"). The ux.md name "Make Sam owner" suggests changing the visible text. | No |
| AP-03 | Medium | settings-household (3 places: main, Disabled, Error) | 4.1.2; 1.1.1 (spec J10.2) | `<p>Invite code: <span aria-label="A B C D - 1 2 3 4">ABCD-1234</span></p>`. `aria-label` on a role-less span is prohibited; axe returns `aria-prohibited-attr` as incomplete (3 nodes). Most screen readers ignore it, so the spaced reading ux.md asks for is not delivered. | Use `<span aria-hidden="true">ABCD-1234</span><span class="sr-only">A B C D - 1 2 3 4</span>`. | No |
| AP-04 | Low | settings-reminders (Error state) | 3.3.1; 3.3.3 | Text says "Reminders were not saved. Check your connection and press Try again." No Try again control exists in the frame (the other save-failed states in shared-states have one). The text points to a control that is not there. | Add a Try again button, or reword. Note ux.md's save-failed copy is "<name> was not saved. Check your connection and press Try again." | No |
| AP-05 | Low | settings-account (Delete my account), join (Join <household>), settings-reminders Free (locked switch) | 3.3.2; 1.3.1; carries R2-03 | These are `aria-disabled="true"` and tab-reachable (verified), but have no `aria-describedby`. The reason is a sibling `.hint` linked to the input (Delete, Join) or not linked at all (switch: "Email reminders need the Household plan."). Send invite, Add item and the sign-in lockout do have describedby. | Add `aria-describedby` to each aria-disabled control pointing to its reason or typed-confirmation line. Block the click in script. | No |
| AP-06 | Low | all 16 (persistent region), household-list-more, settings-*, forgot, sign-in, no-household, shared-states, checkout (Loading) | 4.1.3 Status Messages; carries R2-04 | Each file now has one empty `<p role="status" class="sr-only">` (good). But Loading frames still put `role="status"` inside an `aria-busy="true"` container (`<div aria-busy><p role="status">`). Visible notices are themselves `role="status"` (sign-in "You are signed out.", the Undo toast, forgot "Sent") so there are 2 to 5 status regions per page. ux.md: one status region, present and empty at load. Text already present at load is not announced. | Keep one persistent status region and write the messages into it. Keep notices and the Undo toast as plain visible text. Keep the status element outside the `aria-busy` container. | No |
| AP-07 | Low | forgot-password, reset-password, sign-in, dev-outbox, household-list-more, settings-plan | ux.md target size (44x44 standalone links); 2.5.8 passes | Standalone links are 17 to 20 px high: "Forgot password?" 137x20, "Back to sign in" 111x20, "Open the Outbox" 130x20, "Send a new reset link" 163x20, "Turn off these reminders" 189x20, "Set a new password" 154x20, "Upgrade to Household" 151x17 (inline in a message). WCAG 2.5.8 passes by spacing or the inline exception (axe target-size: 0 violations). ux.md rule J21 and the target-size rule says 44x44 for standalone links. The dev bar "Outbox" link is 49x17, inline in a sentence, exempt. | Give standalone links `min-height:var(--target)` like the footer links, or accept the inline exemption and amend ux.md. | No |
| AP-08 | Low | all 16 | 1.3.1; 2.4.1; ux.md "Landmarks" | The dev bar `div.devbar` sits between the skip link and `<header>`, outside any landmark (axe `region`, all 16). ux.md puts the dev bar in the header. Tab order is skip link, Outbox, Household list, ... so the Outbox link comes before the nav. | Move the dev bar inside `<header>` (or give it a labelled region) as ux.md says. | No |
| AP-09 | Low | dev-outbox; settings-household; all galleries | 1.3.1; 2.4.6; carries R2-06 | dev-outbox: h1 then h3 email subjects, no h2 (axe heading-order, best-practice). settings-household: "Invite link" appears as h3 and as the field label right under it (read twice). In every gallery, the "State: X" tags are h3 and the frames repeat h2/h1-level sections under them (h2 inside h3). | Outbox: make the subjects h2. Settings: drop the h3 or the label text duplication. The gallery is demo only. | No |
| AP-10 | Low | settings-household | 1.4.10 usability; 2.1.1 | `.tblwrap` has `role="region" tabindex="0"` but does not scroll at 600, 768, 1000 or 1280 at default size (scrollWidth equals clientWidth), so it is an extra tab stop (5 in the gallery). At text-only 200 percent the table is still shown from 600 px and scrolls inside the region (895 content in 552 at 600; 895 in 720 at 768): Joined and Actions (Remove, Make owner) are out of view until scrolled. The region is focusable and named, so this is allowed for two-dimensional data, but it is a poor result. | Switch table to cards on a width that follows text size (em breakpoint, or `@container`), and add `tabindex` only when the region overflows. | No |
| AP-11 | Low | sign-in, checkout, forgot, reset (Loading frames); aria-disabled buttons | 1.4.3 (exempt, arguable) | Busy states are `disabled` buttons at opacity .5: "Signing in...", "Confirming...", "Saving...", "Sending..." render white on #818181 = 3.90:1. Inactive components are exempt, but the busy word is the only visible status in these states. | Do not fade the busy label: keep full-contrast text and show the busy state with the spinner and words. Or put the words in a status line. | No |
| AP-12 | Low | household-list-more (Limit state) | ux.md J13.2; 2.1.1 | In the Limit frame the Name and Expiry date inputs are natively `disabled` (not focusable, 2.14:1 faded) and "Add item" is aria-disabled. ux.md: adding is refused after an attempt, nothing is added, focus stays on Name, the form stays usable. | Leave fields enabled, refuse on submit, keep the message tied by describedby. | No |
| AP-13 | Low | settings-account (Free) | 1.3.1; 3.3.2 | The Eat-first field is `readonly` with value 3 and a linked hint, but looks identical to an editable field, Save is enabled, and the number input has no `min="1" max="7"` (all states). | Add `min`/`max`; style read-only differently (muted fill) and disable the Save with aria-disabled and describedby. | Maybe: a read-only fill needs a surface tint; text-muted fill on card is enough without a new token |
| AP-14 | Low | landing | 2.4.2 | `<title>Pantry Timer · Pantry Timer</title>` repeats the name. | Use "Pantry Timer" or "Pantry Timer · Plans and pricing". | No |
| AP-15 | Info | all 16 | 2.4.1 (carries R2-07) | Skip link is first stop and visible with ring. Enter sets `#main`. `main` has no `tabindex="-1"`. In Chromium the next Tab landed on "Household" (first link in main). Other browsers not tested. | Add `tabindex="-1"` to main in the build. | No |
| AP-16 | Info | settings-reminders | 4.1.2 | Switch: `<button role="switch" aria-checked aria-labelledby=span>` where the span holds "Email me a daily list of what to eat first <strong>On</strong>". Name contains the visible On/Off (2.5.3 pass). Because `aria-checked` also carries the state, a screen reader may say "On, switch, on". ux.md asks for exactly this markup, so no change is needed, but check it in NVDA/VoiceOver. Track and knob are `aria-hidden`. | Verify with a screen reader. | No |
| AP-17 | Info | settings-* (subnav), main nav | 1.4.1; 2.4.8 (AAA) | The current subnav item is shown by a black fill plus `aria-current="page"`. The visual cue is fill only (20:1 against the outlined pills, not hue). The main nav never marks the current page. Fine for AA. | Optional: add `aria-current` to the main nav link. | No |
| AP-18 | Info | checkout, settings-account, settings-household | 1.3.1 (best-practice) | Gallery frames repeat landmarks with equal names (4 x region "Test mode", 6 x "Your details", 5 x "Members table"). In the real page there is one of each. | Demo only. | No |

Items checked and fine (no finding):

- Names and labels: every input has a label; no duplicate ids per page (16 of 16); `lang="en"` on all; 1 h1 and 1 main per file; titles follow "<Page> · Pantry Timer" (landing excepted, AP-14).
- Show/hide password (reset x2, sign-in, account x4): the visible text "Show password" is the start of the accessible name "Show password (New password)" etc.; `aria-pressed="false"`; 44 px high; directly after its field in tab order (verified in tab dump). At 375 it wraps under the field but stays next in order.
- Autocomplete: sign-in email/current-password; reset new-password x2; account current-password / new-password x2; delete email `off`, delete password current-password; forgot email. 1.3.5 pass.
- Errors: icon + "Error: " sr-only prefix + bold text + 3 px near-black border + `aria-invalid` + `aria-describedby`; suggestions given ("like name@example.com"). Not colour only. No error summary exists in this set (so R2-05 is n/a here).
- Switch: `role="switch"`, `aria-checked`, `aria-labelledby`; focus ring around the whole control; On/Off words visible; track 24 px high inside a 44 px target. Free state locked via `aria-disabled` (reachable by Tab).
- TEST MODE: `<div role="region" aria-label="Test mode">` with `<strong>TEST MODE.</strong>` text, first element in main on checkout, 3 px border, 20:1. The "Confirm test upgrade" button is described by the repeat paragraph. No card fields.
- Members: `table` with `caption` (sr-only, same words as the h2), `th scope="col"` and `th scope="row"`. Below 600 the table is `display:none` and the card `ul` is shown; at 600+ the reverse. aria snapshots at 375 and 768 confirm only one is in the accessibility tree. Every row action names the person.
- Keyboard (Chromium, tabbed through all 16 at 768 and 375, 7 to 113 stops each): order follows reading order; every stop has a 3 px solid accent outline offset 3 px (0 stops without a ring); no stop is hidden; aria-disabled buttons are reached (sign-in lockout "Sign in" is stop 20 at 768) and native-disabled busy controls are skipped by design.
- Target size: all buttons, inputs and pills are at least 44 px high; footer links 44 px; only the standalone and inline text links in AP-07 are smaller.
- Reduced motion: spinner `animation-name` is `none` under `prefers-reduced-motion: reduce` (checkout, forgot, reset, sign-in). `document.getAnimations()` is 0 on all 16. No transitions.
- Reflow: no horizontal scroll at 320 or 375 in any file. Text-only 200 percent (all `--text-*-size` doubled) at 320, 375, 600, 768: no horizontal scroll in all 16 x 4. The R2-02 add-form collapse is gone (it wraps, see household-list-more at 600 in `t200-look-a-household-list-more-600.png`). 1.4.12 (line-height 1.5, letter 0.12em, word 0.16em, paragraph 2em) at 375 and 768: no scroll and no clipped text in all 16 x 2.
- Focus not obscured (2.4.11): no sticky or overlaying element. The skip link is hidden by `translateY(-300%)` and shown on focus. Ring on the dev bar link is visible (crop `focus-devbar.png`).
- Data in text: markup is shown literally in shared-states (`<script>alert(1)</script>` as text); long names wrap.

## 4. Round 2 findings, status here

| Round 2 | Status in all-pages look A | Evidence |
|---|---|---|
| R2-01 secondary button edge 1.73:1 | **Fixed** | `.btn`, `.subnav a`, inputs and table rules all use `--color-text-muted` (6.01 on card, 5.76 on surface). `--color-hairline` is declared in `:root` but used 0 times. |
| R2-02 text-only 200 percent breaks add form | **Fixed** for these 16 (no scroll at 320 to 768). Residual: the members table (AP-10) | add form uses flex-wrap; test 16 x 4 passes. Sign-up (the other file in R2-02) is not in this set. |
| R2-03 aria-disabled and reason | **Partly fixed** | aria-disabled is used and reachable on Send invite, Add item, sign-in lockout, Join, Delete, locked switch. Describedby is present on 3 of 6. Lockout text is now `role="status"`. No countdown is drawn (ux.md J4.5). See AP-05. |
| R2-04 status inside aria-busy | **Partly fixed** | Persistent empty status region added to every file. Loading frames still wrap `role="status"` in `aria-busy`. See AP-06. |
| R2-05 error-summary link spacing | **Not applicable here** | no file contains an error summary (0 hits for "There are"). Reset page ux.md state "error summary" is also not drawn. |
| R2-06 gallery heading structure | **Still applies** | AP-09. |
| R2-07 main has no tabindex | **Still applies** | AP-15. |
| R2-08 Camera Plain not loaded | **Still applies** | `--font-sans` names Camera Plain first; no font is loaded, so renders use the fallback. Retest if licensed. |
| R2-09 not tested (forced colors, real SR, other engines, touch) | **Still applies**, see below. | |

## 5. Where copy or structure deviates from ux.md

Copy that matches exactly (checked against the strings): skip link; footer (Terms (draft), Privacy (draft), "Pantry Timer, test build", TEST BUILD); Draft banner; TEST MODE text and line item "Household plan, $3.00 / month (placeholder price)"; "Confirming..."; checkout failure; Outbox banner and buttons; "No emails yet."; "Reminder job ran: 0 emails written."; reminder email subject and lines; reset email; forgot "Sent" text; wrong-credentials text; "Email or password..."; reset "The two passwords do not match." and used-link text; join texts (invite, invalid, full, other household, typed-confirmation line); no-household text; plan texts and dialog text; "Cancel Household plan", "Keep Household", "Cancel plan", "Resume Household"; Free-after-end warning; reminders switch label, "Sent at 08:00 your time (<zone>).", "Saved.", locked text, "Reminders are off for <email>..."; account Eat-first label and "Saved. Items with 5 days or fewer now show Eat first.", "Choose a number from 1 to 7.", Delete account paragraph and typed-confirmation texts; shared states (not found, server down, save failed, retry exhausted, session expired, server error); landing hero, tagline, features and plan lines.

Deviations:

| Page | Deviation |
|---|---|
| All 16 | No account menu: the header shows three plain links ("Household list", "Settings", "Account: Maya"), not the "Account: <name>" menu button with Plan and billing, Household, Reminders, Account settings, Sign out. Dev bar is outside the header (AP-08). |
| settings-household, settings-plan, settings-reminders, settings-account | No "Back to the list" link as the first link after the h1 (LEAD amendment; 0 hits in all files). |
| settings-household | No "Leave household" button, typed-name field, "Type exactly <household> to continue." line or "The name you typed does not match <household>." (J11.4). Only a stray note "Make another member owner before leaving." appears under the invite card, away from any Leave control. |
| settings-household | Pending invite button reads "Cancel" (name "Cancel invite for lee@example.com"); ux.md names the button "Cancel invite for <email>". |
| settings-household | Invite link value is `/join/k3f9-ab27`; the LEAD amendment says full URL (origin plus /join/<code>). |
| settings-household | Not drawn: "Invite sent to <email>..." result, "Link copied.", copy-failure text, "<email> is already in this household.", "<Name> was removed." result, the "Make <name> the owner?" dialog. Dialog is `role="dialog"` (AP-01). |
| settings-household | Free state shows "Members (1 of 1)" with the Invite card replaced (text matches); the "Only member" frame text matches but there is no Leave to replace. |
| household-list-more | Row meta reads "expires today, 1 Dec 2026. Added by Jun"; the base string "Expiry date: <locale date>" is not there. No Edit button on any row (ux.md: Edit and Remove). No h2 "Add an item" or "What to eat first" in the main screen (h1, then h2 "Bring your saved list?" only), no add form in the main screen, no storage note ("Your list is saved on this Pantry Timer server and shared with your household."). |
| household-list-more | Limit message reads "Free plan holds 30 items. Upgrade to Household to add more."; ux.md: "Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items." |
| household-list-more | Offline text ends "Adding is paused until the connection is back."; ux.md: "...until the server is back." The Undo toast is `role="status"` itself and not placed after a list in the frame (the list is empty). |
| settings-reminders | Error text "Reminders were not saved. Check your connection and press Try again." has no Try again control (AP-04) and is not an ux.md string. |
| settings-plan | Owner note for extra members after downgrade ("Free allows 1 member. Other members can view...") not drawn. Active line reads "Renews on 1 Jan 2027. (test mode)" under the h2; ux.md has "Current plan: Household. Renews on <date>." as one statement. |
| sign-in | "Sign in to see your household list." and "Password changed. Sign in with your new password." notices are not drawn; the rate-limit state has no visible countdown (J4.5). |
| reset-password | "Password must be at least 8 characters..." state and the error summary (2+ errors) from the ux.md screen table are not drawn. |
| landing | Household card lacks "Choose your Eat first window". Signed-in header ("Open your list") and the deleted-account notice states are not drawn. Title repeats the name (AP-14). |
| settings-account | Display name `autocomplete="name"` (ux.md names nickname only for sign-up; no conflict). No account-menu "Import list from this browser" duplicate issue except the h3 and button repeat the same words. |
| dev-outbox | "Dev only..." banner is a bordered paragraph, not a labelled region (ux.md names the Outbox and TEST MODE regions; only TEST MODE has a stated role). Email links are `href="#x"` placeholders. |
| Galleries | Every file adds an "All states" section inside `main` with extra h2/h3, regions and role=status/alert. Fine as a mock, but not the shipped structure. |

## 6. What I could not check

- Behaviour. The files have no script, so I could not test dialog focus (initial focus, Tab wrap, inert background, Esc, focus return), focus after navigation or after add/remove/undo, the typed-confirmation enabling and mismatch error on submit, Undo timer pause and restart, live-region announcements, the 10 s sync batching, the Copy link success and failure states, or show/hide toggling `aria-pressed` and input type. Everything "in the build" above is a requirement, not a result.
- Screen readers (NVDA, JAWS, VoiceOver, TalkBack) and voice control. Names are computed from markup and Playwright aria snapshots only. AP-16 and AP-03 need a real reader.
- Browsers other than Chromium; forced-colors / Windows high contrast (the card shadow vanishes there, only `.btn` and input borders remain as edges); real touch devices; dark mode (none exists here); the real Camera Plain font (R2-08).
- 320 px was run for axe and reflow but not screenshotted. 375 px and 768 px contact sheets were downscaled; small details (1 px borders) were judged by computed values, not pixels. The foot of settings-account at 375 and 600 and a short tail of settings-household were not viewed as pixels.
- Native date picker internals and the unchecked state of any checkbox (none in this set).
- Real server states such as `NODE_ENV=production` returning 404 for the Outbox.
