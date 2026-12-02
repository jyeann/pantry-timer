# Accessibility review, built product, look A (WCAG 2.2 AA)

Reviewer: a11y-architect role (`claude-setup/.claude/agents/a11y-architect.md`). Target: the running app in `/home/user/pantry-timer`, started the way `acceptance/change-1/helpers.js startApp` does (fresh temp database, pinned clock, Chromium 1.63 via Playwright). No product file, test or doc was edited. `.holdout-hidden/` was not opened. Only this file was written. Scripts and PNGs are in the session scratchpad, not in the repo.

Hard requirement list: `docs/product/pantry-timer/changes/1/ux.md` ("Accessibility and responsive rules", "UI acceptance checks"). Where a finding would contradict it, the finding says "escalate" and the fix is not applied. Look rules: `design-approved-page.md`. Earlier review of the static demos: `screens/all-pages/checks/a11y-review.md` (AP-01 to AP-18).

## Verdict

**Pass with changes.** The restyle did not break accessibility, and most of the demo review's findings were fixed in the build. axe-core (wcag2a, wcag2aa, wcag21aa, wcag22aa, best-practice) reports **0 violations in 162 scene runs** (54 scenes x 375, 600, 768) plus the open-dialog, rate-limit, server-error and dark-scheme runs. Every computed text contrast passes, every tab stop has a 3 px ring, targets are 44 px, and nothing scrolls sideways at 320 px, at text-only 200 percent or with 1.4.12 spacing.

One real failure remains: the three alert dialogs are `position:fixed` with no scroll and are cut off at 400 percent zoom (F-01, HIGH). One hard rule of ux.md is not met: focus after navigation goes to the h1 on only 3 of 19 page loads (F-02, MEDIUM). The rest are Low.

Open: CRITICAL 0, HIGH 1, MEDIUM 1, LOW 8

## 1. Coverage

"v" = axe violations, "inc" = axe incomplete. All 20 pages of `public/*.html` were opened. Pages with several states were run in each state. Widths 375, 600, 768 for screenshots and axe. 320 for reflow, 1.4.12 spacing and text-only 200 percent. Every screenshot was written; I looked at about 35 of them as images (list at the end of this section), and checked the rest through DOM, axe and computed values.

| # | Page (route) | States run (each at 375, 600, 768) | axe v / inc | 320 reflow | 200 % text | 1.4.12 | Keyboard walk |
|---|---|---|---|---|---|---|---|
| 1 | Landing `/` | signed out, signed in | 0 / 0 | ok | ok | ok | ok |
| 2 | Sign up `/signup` | empty, error summary (3 problems), single error, email taken, invite context | 0 / 0 | ok | ok | ok | ok |
| 3 | Sign in `/signin` | empty, `?next`, signed-out notice, wrong credentials, rate limit with countdown (768) | 0 / 0 | ok | ok | ok | ok |
| 4 | Forgot `/forgot` | empty, sent | 0 / 0 | ok | ok | ok | ok |
| 5 | Reset `/reset` | valid token, 2-error summary, bad token | 0 / 0 | ok | ok | ok | ok |
| 6 | Reminders off `/reminders/off` | with token | 0 / 0 | ok | ok | ok | ok |
| 7 | Join `/join/<code>` | signed out, other household (typed confirmation), invalid | 0 / 0 | ok | ok | ok | ok |
| 8 | Terms `/terms` | main | 0 / 0 | ok | ok | ok | ok |
| 9 | Privacy `/privacy` | main | 0 / 0 | ok | ok | ok | ok |
| 10 | List `/app` | empty, items (5, expired + Eat first), Free with items, add errors, limit reached (30), edit, edit error, Undo toast, import panel, server down, account menu open | 0 / 1 (menu `aria-controls`) | ok | ok | ok | ok |
| 11 | Item not found `/app/items/<id>` | foreign id | 0 / 0 | ok | ok | ok | ok |
| 12 | Not found (any unknown route) | `/nothing-here` | 0 / 0 | ok | ok | ok | ok |
| 13 | Server error (500) | page served as a 500 through a route stub, because the app only sends it on a real fault | 0 / 0 (375 only) | not run | not run | not run | not run |
| 14 | Household `/settings/household` | owner (table or cards), invite sent and pending, Remove dialog, Make-owner dialog, member view, leave with mismatch, Free | 0 / 1 (menu), 1 (textarea, dialog overlap) | ok | ok | ok | ok |
| 15 | Plan `/settings/plan` | Free, Household, Cancel dialog | 0 / 1 (menu) | ok | ok | ok | ok |
| 16 | Reminders `/settings/reminders` | On, Free (locked), toggle, save failure | 0 / 1 (menu) | ok | ok | ok | ok |
| 17 | Account `/settings/account` | Household, Free (read-only window), delete mismatch | 0 / 1 (menu) | ok | ok | ok | ok |
| 18 | Checkout `/checkout` | main, busy "Confirming..." | 0 / 0 | ok | ok | ok | ok |
| 19 | No household `/no-household` | after removal | 0 / 0 | ok | ok | ok | ok |
| 20 | Outbox `/dev/outbox` | with mail (reset, invite, reminder digests) | 0 / 0 | ok | ok | ok | ok |

Totals: 54 scene states, 162 axe runs, 0 violations. Reflow at 320 and 375: 54 of 54 with `scrollWidth <= innerWidth` and no element past the right edge. Text-only 200 percent (every `--text-*-size` doubled) at 320, 375, 600 and 768: 54 of 54 without horizontal scroll (the only "clipped" element reported is the native `<input>`, a false positive). 1.4.12 (line-height 1.5, letter 0.12em, word 0.16em, paragraph 2em) at 768 and 320: no scroll, no clipped text.

Other tests run:

| Test | Result |
|---|---|
| Computed contrast, every visible text run (1,520 runs, light) and every control edge (394) | one pair under 4.5 or 3:1, and it is an inactive control (F-05) |
| Keyboard: Tab through every state at 375 and 768 (skip link, order, ring, element at box centre) | 0 stops without a `solid 3px` ring, 0 obscured, 0 targets under 44 px except inline links |
| Dialogs: remove member, make owner, cancel plan (open, Tab x6, Shift+Tab, Esc, axe) | focus trap, Esc, focus return all correct. Small-viewport fail in F-01 |
| Remove member confirmed | focus goes to the Members heading, "Sam was removed." visible and in status |
| Reduced motion | `.spinner` animation `none` under `prefers-reduced-motion: reduce`; no running animation or transition on any page (0 `getAnimations()`) |
| Dark scheme | the page stays light (`color-scheme: light`), axe 0 in `/signin`, `/app`, `/settings/account` |
| Headings, landmarks, names | 54 of 54 pages: one h1, no skipped level, no duplicate id, no unlabelled field, no empty button or link, `lang="en"` |

Screenshots viewed as images: landing 375; sign-up summary 375; sign-in wrong 375; reset errors 600; list with items 375 and 768; Undo toast 375; server down 375; household 375 and 768; remove dialog 375; dialog at 320x256; household as member 375; contact sheets of sign-up exists, edit, limit, import (375), plan, reminders, account, checkout (375), outbox, join, no household, free reminders, leave error (375), household 600, edit 600, landing 600; text-only 200 percent at 320 for household and list.

## 2. Findings

Severity: CRITICAL blocks a task for a group of users, HIGH fails an AA criterion in a way that blocks or hides an action, MEDIUM breaks a hard rule of ux.md or a clear usability barrier, LOW is a polish or best-practice gap.

| ID | Sev | Pages | WCAG | Evidence | Fix |
|---|---|---|---|---|---|
| F-01 | HIGH | Household (Remove, Make owner dialogs), Plan (Cancel plan dialog) | 1.4.10 Reflow; 2.4.11 Focus Not Obscured (focus outside the viewport); 2.1.1 in practice | `.dialog` is `position:fixed; top:15%` with `overflow:visible`. At 320x256 (400 % zoom of a 1280x1024 window) the dialog is 292 px high from y=38, so the action button ends at y=306 and is below the viewport (Keep bottom 252, Remove Sam bottom 306). The page behind is `inert`, so nothing scrolls. Keyboard focus lands on a button that cannot be seen. Screenshot: scratchpad `shots/dialog-320x256.png`. At 375x812 it fits. | Give the dialog `max-height: calc(100dvh - 2 * var(--space-md))`, `overflow-y:auto`, and `top` as `max(var(--space-md), 15%)`, or centre with `margin:auto` inside a scrolling fixed layer. Check again at 320x256. Does not touch ux.md. |
| F-02 | MEDIUM | `/`, `/signup`, `/signin`, `/forgot`, `/reset`, `/join/*`, `/reminders/off`, `/terms`, `/privacy`, 404 pages, `/settings/plan`, `/settings/reminders`, `/settings/account`, `/checkout`, `/dev/outbox` | 2.4.3 (best practice; not a WCAG failure); ux.md "Focus: After navigation, focus goes to the new page's h1" | After a full load `document.activeElement` is `BODY` on 16 of 19 routes. Only `/app` (H1 "Ana's household"), `/settings/household` and `/no-household` move focus to the h1. Several h1 elements already carry `tabindex="-1"` but nothing focuses them. The skip link, `main tabindex=-1` and Enter-to-main do work. | Focus the h1 on load on the other pages, as the three working pages do. This is the ux.md rule, so it is applied by the builder, not changed. Note the tension with J1/AC-J1.5 (first Tab must reach the skip link): AC-J1.5 passes today because focus stays at the top. Moving focus to the h1 makes the first Tab land after it. **Escalate to the lead:** either the rule is limited to client-side navigations and redirects after a form, or AC-J1.5 changes. |
| F-03 | LOW | Household, Plan (dialogs) | 1.4.11 (visual separation, not a strict failure); 3.2.x clarity | The dialog has no scrim or backdrop. The page text stays fully visible around and behind it, and at 375 the dialog edge overlaps the "Members" heading (`household-remove-dialog-375.png`). axe could not compute colours under the dialog (`color-contrast` incomplete, 2 nodes). | Add a scrim (`::backdrop` on `<dialog>`, or a fixed layer using `--color-text` at a token alpha) so only the dialog reads as active. Needs a token decision (director). |
| F-04 | LOW | Delete account, Join (other household), Leave household, Reminders (Free) | 3.3.2; 4.1.2 (carries AP-05) | These controls have `aria-disabled="true"` and are reachable. The reason is visible text, but `aria-describedby` is `null` on `#delete`, `#join`, `#leave-submit` and `#switch` (Free). The typed-confirmation line is linked to the input, not to the button. ux.md only asks for `aria-disabled` plus the visible line, so this is an improvement and not a violation. Mismatch errors are correct: focus goes to the field, error linked by `aria-describedby`. | Add `aria-describedby` to each button pointing to its reason line. |
| F-05 | LOW | Checkout (Confirming...), Sign in (busy), Delete, Join, Leave, Reminders Free, Add item (offline) | 1.4.3 (inactive components are exempt) (carries AP-11) | Disabled and `aria-disabled` controls get `opacity:.5`. White on the faded black is 3.9:1 and the Free switch label and its "Off" word are 3.9:1 (the only computed text under 4.5, `reminders-free`). While `Confirming...` is the only visible busy signal, it is also faded. | Do not fade the label of a busy or locked control. Keep full-contrast text and show the state with a border or an icon. Needs no new token. |
| F-06 | LOW | Household; all `/app`, account, join, reminders, plan, checkout | 4.1.3; ux.md "one status region" | One `role="status"` per page, present and empty at load: good. But `/settings/household` also has `#invite-msg` with `aria-live="polite"` (it speaks "Invite sent to ..." while the status stays empty), every signed-in page holds 1 to 5 empty `role="alert"` containers (`#offline`, `#import-alert`, `#add-alert`, `#list-alert`, `#error`, `#delete-alert`), and `/join/<bad>` writes "This invite link is not valid." into both `#error` (alert) and `#status` (double announcement). | Use the single status region for routine messages and keep alerts only for errors. Drop `aria-live` on `#invite-msg`. Write the invalid-link text to one region only. |
| F-07 | LOW | Checkout, Outbox | 1.3.2 Meaningful Sequence | DOM order is the banner (TEST MODE region, "Dev only" banner) then the h1, which matches ux.md ("first thing in main"). CSS `order:-1` puts the h1 above the banner on screen (`main.doc>h1{order:-1}`), so the visual and reading orders differ. | Remove `order:-1` on these pages or accept and note it. Do not move the DOM (ux.md wins; escalate if the visual order matters to design). |
| F-08 | LOW | Household table (600, 768), Limit message (375), headings at 320 or 200 % | 1.4.8 (AAA); readability | `overflow-wrap:anywhere` is set on every `h1,h2,h3,p,label,li,a`. Result: "ana@tes / t.local" in the members table at 600 and 768, "Househo / ld" in the "Upgrade to Household" link squeezed beside the limit message at 375, "Househol / d settings" and "someon / e" at 320 with text-only 200 %. Nothing is lost, but words break mid-letter. | Use `overflow-wrap:break-word` for headings and labels, keep `anywhere` for user content (item names, emails). Stack the limit message and its link below 600 px. |
| F-09 | LOW | All pages | 1.3.1 (presentation) | h1 and h2 render at the same size: both use `--text-heading-3-size` (30 px). The error summary heading "There are 3 problems" looks as big as the h1 "Sign up" above it (`signup-summary-375.png`), and the summary bullets sit beside wrapped links with uneven alignment. Level is carried by markup, not by looks. | Make h2 smaller than h1 (the tokens have 44, 30 and 22 px), and align list markers with the first line in the summary. Design tokens: director. |
| F-10 | LOW | Every page with a signed-in header | 4.1.2 | Account menu is `role="menu"` with `menuitem` links. Enter opens it, focus goes to the first item, Tab and ArrowDown both move, Esc closes and returns focus to the button. This follows ux.md, which asks for Tab through the items; the full ARIA menu pattern expects arrows only. axe cannot resolve `aria-controls="account-menu"` while the menu is hidden (incomplete, 23 runs). | **Escalate, do not change:** ux.md fixes the behaviour. If wanted, drop `role="menu"`/`menuitem` and use a disclosure button with a plain list of links (no pattern mismatch, same keyboard behaviour). |

No CRITICAL finding. Items checked and fine, with no finding:

- Names and roles: every field has a visible label; Show password is `aria-pressed`, label unchanged, 44 px, next in tab order, type toggles to text. Autocomplete values as in ux.md (email, new-password, current-password, nickname, `off` for typed confirmations). The invite code is `role="img"` with the spaced label "N W B J - 9 4 2 4".
- Error handling: field errors are linked by `aria-describedby` with `aria-invalid`, are not live, and focus goes to the first invalid field (Email on wrong credentials). The summary (`role="alert"`, h2 "There are 3 problems", one link per error) shows only for 2 or more errors; one error shows no summary. The password is cleared; the typed values stay.
- Status messages: add, remove ("Removed Rice. Press Ctrl+Z to undo."), Undo ("Restored Rice."), switch ("Saved. Reminders are off."), copy link, member removed, limit (visible and in status), rate limit (spoken twice only: start and "You can try again." after 61 s, with a visible countdown that is not live).
- Undo: toast is after the list, next Tab after the last row reaches Undo, focus after Undo goes to the row's Remove button, Ctrl+Z restores, the toast ends after 20 s.
- Focus: ring is 3 px solid accent on every stop (accent on card 4.04, on surface 3.87, on black 5.10), none hidden or covered, no sticky or fixed element except the dialog.
- Target size: no button, input or standalone link is under 44 px. The only small targets are the inline "Terms" (48x20) and "Privacy notice" (109x20) links inside the sign-up checkbox label, which are exempt as inline links.
- Switch semantics, TEST MODE region (first in `main`, 3 px border, described-by on the confirm button), members table (caption, `th scope`) and cards swap at 600 px with no extra tab stop, single `main`, `header`, `nav "Main"`, `footer` on every page, the dev bar inside the header.
- 404 and not-found pages carry an h1 and a link back. The 500 page has an h1 and a link.
- No other host: every page ran under the own-origin route guard of `newPage`; no blocked or failed foreign request.

## 3. Status of the demo review (AP-01 to AP-18)

| ID | Demo finding | Status in the built pages |
|---|---|---|
| AP-01 | Dialog markup (`role=dialog`, no description, no modal, Make-owner missing) | **Fixed.** `role="alertdialog"`, `aria-modal`, labelled by the question, described by the consequence, siblings `inert`, initial focus on Keep / Keep Household, Tab wraps, Esc closes and returns focus to the opener, focus to the Members heading after removal. Make-owner dialog exists. **New related problem:** F-01, F-03. |
| AP-02 | "Make owner" label in name | **Fixed.** Visible text is "Make Sam owner" and the name is the same. |
| AP-03 | Invite code `aria-label` on a span | **Fixed** with `role="img"`; axe has no incomplete for it. Reading with a real screen reader not tested. |
| AP-04 | Reminders save error points to a missing Try again | **Fixed.** The failure shows the generic ux.md text "Something went wrong on the server. Nothing was changed. Try again." in a `role="alert"`; the switch reverts and keeps focus. |
| AP-05 | `aria-disabled` without `aria-describedby` | **Carried** (F-04). |
| AP-06 | Several status regions, status inside `aria-busy` | **Mostly fixed.** One empty status region per page, no status inside a busy container. **Carried:** `#invite-msg` live region, empty alert containers and a double message on the invalid join link (F-06). |
| AP-07 | Standalone links under 44 px | **Fixed.** "Forgot password?", "Send a new reset link", "Back to the list", the Upgrade link are all 44 px. Inline links remain exempt. |
| AP-08 | Dev bar outside any landmark | **Fixed.** Inside `<header>`; axe `region` clean. |
| AP-09 | Outbox heading order, duplicate gallery headings | **Fixed.** h1 then h2 subjects. The galleries no longer exist. |
| AP-10 | Members table focusable region and 200 % scroll | **Fixed.** No extra tab stop; at text-only 200 % the page shows cards and does not scroll. Table at 600 and 768 breaks emails mid-word (F-08). |
| AP-11 | Busy and disabled buttons faded to 3.9:1 | **Carried** (F-05). |
| AP-12 | Limit state disables the form | **Fixed.** Name and date stay enabled, add is refused on submit, focus stays on Name, message tied to the form by `aria-describedby`, "Upgrade to Household" link. |
| AP-13 | Free "Eat first" field looks editable, no min/max | **Partly fixed.** `min=1 max=7`, `readonly`, linked locked text. The field still looks editable and Save stays enabled (not tested further; low impact). Not counted again. |
| AP-14 | Landing title repeats the name | **Fixed.** "Plans and sign up · Pantry Timer". |
| AP-15 | `main` has no `tabindex` | **Fixed.** `main tabindex="-1"`; Enter on the skip link moves focus to `main` and the next Tab reaches the first control. |
| AP-16 | Switch might be read twice | **Not checked.** Markup as ux.md asks (`aria-labelledby` label plus state word, `aria-checked`); needs a screen reader. |
| AP-17 | Current nav marked by fill only | **Fixed or fine.** `aria-current="page"` on the current main-nav link (sign-up) and the same cue. |
| AP-18 | Repeated landmarks in galleries | **Gone** with the galleries. One of each in the built pages. |

Demo ux.md deviations (section 5 of the demo review), now: the account menu, "Back to the list", Leave household with typed name, "Edit" buttons, the Add an item and What to eat first headings, the exact limit message, the "Expiry date: <date>" text, the full invite URL and the error summary are all present and tested. Not found in the build: the Household card's "Choose your Eat first window" is there (landing and plan). The Open items "Try again" button on the reminders error is not a control (text only, see AP-04).

## 4. Built pages compared with the approved demos

| Difference | Harms accessibility? |
|---|---|
| Real dialogs are fixed overlays without scrim; the demos drew them inline | **Yes**: F-01 (cut off at 400 %), F-03 (no separation). |
| Field errors are bold text with a 3 px near-black border; the demos also had an icon and a hidden "Error:" word | No. The error is linked, `aria-invalid` is set, and the border and weight are not colour cues. An icon would help scanning. Not raised as a finding. |
| h1 and h2 are the same size (30 px); the demos showed the same | Yes, small: F-09. |
| Checkout and Outbox: banner first in DOM, h1 first visually | Minor: F-07. |
| Members: table from 600 px, cards below; the demos switched by text units. Build uses a container query (`34em`) | No. 200 % text shows cards, no scroll, no extra tab stop. |
| Account menu, error summary, Undo toast, import panel, server-down banner exist (the demos could not show behaviour) | No. All tested. |
| Dev bar, skip link, footer, TEST BUILD tag as in the demos | No. |
| Dark mode not built (demo: not built either) | No violation: the page stays light and axe is clean in both schemes; ux.md says "axe reports zero violations in both", which holds. A real dark theme would be a design decision. |

## 5. What I could not check

- Real screen readers (NVDA, JAWS, VoiceOver, TalkBack) and voice control. Names, descriptions and live text come from the DOM, the Playwright aria snapshot and axe, not from speech. AP-03, AP-16 and the "Off/On read once" requirement of J17 need a real reader.
- Browsers other than Chromium, forced colours, real touch, real pinch zoom. 400 % zoom is approximated with a 320x256 viewport; 200 % is the text-only override of the `--text-*-size` properties (browser text zoom was not used). Windows high contrast would remove the card shadow; the control borders stay.
- The 10-second poll, the 30-second batching of sync announcements, and the Undo timer pause on hover or focus and restart on activity. I tested only the 20 s expiry (with the page clock) and Ctrl+Z. Session expiry with draft restore (J4.6) was not run.
- Server-down retry cycle (5 retries, "Still can't reach...") was seen only as the first banner state.
- Reduced motion beyond the spinner: no other animation or transition exists.
- The 500 page was checked through a route stub because the app only shows it on a real fault.
- Export downloads, the import action itself, the checkout confirm result, account deletion and household leave to `/no-household` were not driven to the end.
- Date picker internals and the native checkbox box; the Camera Plain font is not loaded, so every render used Inter.
- Hover and pointer cases (hover only affects the Undo timer).
- Contrast of the browser's date picker icon and placeholder text (placeholder is `--color-text-muted`, 6.0:1 on card).
- 320 px was measured, not screenshotted, except for the two 200 % renders listed above.

Open: CRITICAL 0, HIGH 1, MEDIUM 1, LOW 8
