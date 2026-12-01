# QA walk, look A restyle (pantry-timer-saas-2)

Walker: QA role (e2e-runner / gan-evaluator), run as a first-time user in Chromium (Playwright), app started with the `acceptance/change-1/helpers.js` `startApp` set-up (fresh DB, server clock pinned to 2026-06-15, browser clock the same instant, `America/New_York`). No product file, test or doc was changed. `.holdout-hidden/` was not opened. Only this file and `qa/` were written. Scripts are in the session scratchpad, not in the repo.

Method: UI only (click, type, Tab, Escape). The API was used only to seed 28 items (Free limit), to build the same data for the page sweep, and to upgrade Ana once for the screenshot sweep. Every page was also swept at 375, 600, 768 and 1280 px (18 routes/states x 4 widths = 72 loads) for horizontal scroll and for targets under 44 px, and screenshotted next to its approved page (`screens/all-pages/*.html`, `screens/round2/look-a-*.html`, rendered at the same width; my renders and the PNGs in `checks/` agree).

Result in one line: **CRITICAL 0, HIGH 1, MEDIUM 2, LOW 10.** The restyle looks like look A on every page and no step of the 23 journeys failed, but the Undo toast cannot be seen on a normal-length list (Q-01).

## 1. Steps walked

Width key: 375 = phone, 768 = tablet, 1280 = desktop. 600 was swept for every page (no overflow, same layout rules as 768 apart from the members cards/table switch) and walked by hand only for the dialogs' neighbours; see section 5.

| # | Page / flow | Width | Result |
|---|---|---|---|
| 1 | `/` landing: read hero, 3 features, 2 plan cards, footer; first Tab = "Skip to main content" | 375, 768, 1280 | Pass. Copy as ux.md J1 incl. "Choose your Eat first window". See Q-11 |
| 2 | Sign up from the hero link, submit empty | 375 | Pass. "There are 3 problems" summary, 3 field errors, focus to first invalid field, password cleared |
| 3 | Sign up Ana (all fields, ticked box) | 375 | Pass. Lands on `/app`, focus on h1, "Account created. Welcome to Pantry Timer." banner with Close, "0 of 30 items (Free plan)", empty message |
| 4 | Empty-name add | 375 | Pass. Both field errors under their fields, focus on Name. [02-list shows list, empty error in sheet 12] |
| 5 | Add Milk (+3), expired item (-2), "today" item (0), 100-char hostile name with `<img onerror>` and `<b>` | 375 | Pass. Sorted soonest first, badges "Expired" + "Eat first", phrases right, markup shown as text, long word wraps, no overflow (375 = 375). Name is silently cut at 100 characters (maxlength, per ux.md) |
| 6 | Edit Milk, save | 375 | Pass (edit form inline, Save/Cancel). Note: with the edit form open there are two textboxes named "Name" |
| 7 | Remove, Undo (button and Ctrl+Z), toast | 375 | Works, **but the toast is off-screen on a long list: Q-01** |
| 8 | Fill to 29, 30, try 31 (28 seeded through the API) | 375 | Pass. Counter, "1 left on Free", refusal text under the form with "Upgrade to Household" link, 30 rows kept. See Q-03, Q-06 |
| 9 | Account menu (open, read the 5 entries) | 375 | Works (entries in the ux.md order). Layout shift: Q-05 |
| 10 | Open household, plan, reminders, account settings (Free) | 375 | Pass, no overflow. Texts as ux.md ("Inviting members needs the Household plan.", "Email reminders need the Household plan.", "Changing this needs the Household plan.") |
| 11 | Upgrade: Plan -> "Upgrade to Household, $3 a month" -> TEST MODE checkout -> "Confirm test upgrade" | 375, 768 | Pass. Back on plan page "Current plan: Household. Renews on 7/15/2026. (test mode)" with "You are on Household." banner. 31st item then adds fine, counter "31 items (Household, up to 1,000)" |
| 12 | Invite Sam by email; bad email; "Copy link"; read invite code | 768 | Pass. "Invite sent to sam@test.local. In this test build it is in the Outbox.", error text, clipboard holds the full URL. See Q-08 |
| 13 | Sam opens the invite link in a second browser context, signs up, lands on the shared list | 375 (Sam), 768 (Ana) | Pass. "You joined Ana's household.", same rows, "Added by Ana" |
| 14 | Sync: Ana adds, Sam sees on load; Sam adds, Ana's open tab shows it within 11 s | 768 / 375 | Pass |
| 15 | "Make Sam owner" dialog, Esc | 768 | Pass (dialog with Keep first). No scrim: known F-03 |
| 16 | "Remove Sam" -> dialog -> confirm | 768 | Pass. "Sam was removed.", count back to 1 of 6. Sam reloads: `/no-household`, "You are no longer a member of Ana's household." |
| 17 | Sam "Start a new household" | 375 | Pass (own empty household) |
| 18 | New link, Sam2 joins, "Leave household", typed name wrong then right | 375 | Pass. "Type exactly Ana's household to continue.", mismatch text, then `/no-household`. Reused link: "This invite is no longer valid. Ask Ana for a new one." Bad code: own message |
| 19 | Owner page after Sam left; owner has no Leave, shows "Delete account to remove this household." | 375 | Pass |
| 20 | Reminders: default state, switch off, on | 768 | Pass. Label "Email me a daily list of what to eat first / Off", "Saved." appears. Default was On after upgrade (Q-13) |
| 21 | `/dev/outbox`, "Run reminder job now", read the mail | 768 | Pass. "Reminder job ran: 1 email written.", subject "Eat first today: 2 items", lines "Soup, 2 days left", link "Turn off these reminders" |
| 22 | Open "Turn off these reminders" signed out | 375 | Pass. "Reminders are off for sam2@test.local. You can turn them back on in Settings." Next run writes nothing for that person |
| 23 | Export CSV and JSON | 1280 | Pass. Files `pantry-timer-ana-s-household-2026-06-15.csv/.json`; CSV header `name,expiry_date,added_by`; `=cmd` came out as `'=cmd` |
| 24 | Eat-first window: 5 saves, badges follow; 9 refused | 1280 | Pass. "Saved. Items with 5 days or fewer now show Eat first.", "Choose a number from 1 to 7." |
| 25 | Change password | 1280 | Pass ("Password changed.") |
| 26 | Cancel Household plan (dialog), then "Resume Household" | 1280 | Pass. "Household until 7/15/2026, then Free. (test mode)" and back |
| 27 | Sign out, wrong password, forgot, outbox link, reset (mismatch, then ok), sign in with new one | 1280 | Pass with Q-07, Q-09. Wrong sign-in: generic error, focus on Email. Forgot page identical text, dev Outbox hint present |
| 28 | Import panel with a base-app list in localStorage (3 items), "Import 3 items" | 375 | Pass. "Bring your saved list?", "Imported 3 items.", "Remove the copy in this browser" offered |
| 29 | Server down (API aborted) while adding | 375 | Pass. Alert banner, "Try again", "Adding is paused until the server is back.", typed values kept |
| 30 | Delete account: wrong email -> mismatch text; right email + password | 375 | Pass. Lands on `/` with "Your account was deleted." |
| 31 | `/terms`, `/privacy`, unknown page, `/app/items/<bad id>` | 375, 768, 1280 | Pass. Draft banner on both, 404 page, item not found text. See Q-04 |
| 32 | Page sweep of 18 routes/states | 375, 600, 768, 1280 | No horizontal scroll on any (scrollWidth = innerWidth); no stand-alone target under 44 px (only the two inline links in the sign-up checkbox sentence, which ux.md exempts); no request left the origin during the walk |

## 2. Defects

Known and escalated in `reviews/` (dark mode removed R-01, dialog cut off at 400 % zoom F-01, focus not on h1 F-02, CSS `order` on checkout/outbox F-07, no dialog scrim F-03, disabled reasons F-04, h1 = h2 size F-09, menu role F-10, no-store caching P1) are not repeated. I saw F-03, F-07 and F-08 with my own eyes; my disagreement with one of them is Q-03.

| ID | Sev | Where | What I saw | Reproduce | Expected |
|---|---|---|---|---|---|
| Q-01 | HIGH | `/app`, any width, worst on phone | After "Remove", the toast "Removed X. [Undo]" is placed after the whole list, so it appears below the fold. With 13 items at 375x800 the Undo button was at y = 2394 px with scroll 0; the status line is not visible text. The person sees the row vanish and no sign that it can be brought back; the 20 s window then ends. Same on desktop for any list longer than about 7 rows. [03](qa/03-undo-offscreen-375.jpg) | Sign up, add 13 items, press "Remove" on the first row, look at the screen | ux.md J6b: "A visible toast appears". The approved list page ("State: Undo") shows it directly under the list, which works only when the list is short. The DOM position can stay (ux.md wants it right after the list), but the toast needs to be in view (fixed to the bottom of the viewport, or scrolled into view) |
| Q-02 | MEDIUM | All settings pages, checkout, signed-in 404 and item-not-found | The approved pages have a header nav ("Household list", "Settings", "Account: name") and a pill sub-nav on settings pages (Household / Plan / Reminders / Account, current one filled). The build has only "Account: name" and a "Back to the list" link; moving from Plan to Reminders needs the account menu every time. `/checkout` and `/app/items/<bad id>` show only the wordmark, with no account button at all, so a signed-in person on the checkout page has no way out except "Back". [06](qa/06-household-owner-768.jpg) [17](qa/17-vs-approved-household-768.jpg) [18](qa/18-vs-approved-checkout-768.jpg) | Sign in, open `/settings/plan`; open `/checkout?session=...`; open `/app/items/zzz` | Approved pages (`look-a-settings-*.html`) show the nav and sub-nav; ux.md "Screens": nav "Settings" with `aria-current`. The LEAD amendment replaced it with the menu, which may be the intended change, but then the approved pages and `design-approved-page.md` are out of date. A first-time user will look for Settings tabs |
| Q-03 | MEDIUM | `/app` at the Free limit, 375 | The one link that sells the upgrade breaks inside a word: "Househo / ld", squeezed beside the refusal text. [04](qa/04-free-limit-375.jpg) | Reach 30 items, add a 31st at 375 px | Link on its own line, or at least no mid-word break. I disagree with review F-08 rating this LOW: it is the conversion moment and the first thing a Free user at the limit sees. The same `overflow-wrap:anywhere` splits emails in the members table ("ana@test.loc / al" at 600 and 768) |
| Q-04 | LOW | `/app/items/<id of nothing>` | The whole message "Not found. This item does not exist or is not in your household." is the h1, huge and left-aligned, with a left-aligned link, no card and no account button. Every other page centres a short h1 and puts text in a card. [10](qa/10-sheet-404-terms-outbox-375.jpg) (second column) | Open `/app/items/zzz` signed in | `look-a-shared-states.html` "Not found": short heading, message in a card, centred |
| Q-05 | LOW | Account menu, 375 | Opening the menu pushes the page down and moves the "Account: Ana" button onto its own row under the wordmark; it is a block in the flow, not a popover. [11](qa/11-sheet-join-menu-375.jpg) (4th column) | Click "Account: Ana" at 375 | Menu overlays the page; button stays where it was |
| Q-06 | LOW | `/app`, Free, 30 of 30 | Warning reads "0 left on Free. Upgrade for unlimited items." directly above the refusal. Reads oddly. [04](qa/04-free-limit-375.jpg) | Reach 30 items | ux.md J13 says the number counts down; at 0 a different sentence ("You have reached 30 of 30.") fits better. Copy question for the owner |
| Q-07 | LOW | `/signin` | The notice "You are signed out." stays above the form after a failed sign-in, next to "Email or password is not right." | Sign out, sign in with a wrong password | Notice goes once the person tries again |
| Q-08 | LOW | `/settings/household`, owner | The pending invite "sam@test.local" stays listed with "Cancel invite" after Sam has joined (he joined through the shared link, not that email invite). The owner sees someone as invited who is already in the table above. [06](qa/06-household-owner-768.jpg) | Email an invite to Sam, have Sam join with the invite link, reload the owner's page | List shows only invites that can still be used, or marks it |
| Q-09 | LOW | `/reset` | When the two passwords do not match, both fields are emptied. A person who retypes only the confirm field gets a second error "Password must be at least 8 characters. Yours has 0." and the summary "There are 2 problems", which is confusing | Open a reset link, type two different passwords, save, retype only the second | ux.md J3.6 clears the password on sign-up; for reset keep the new password, or say both were cleared |
| Q-10 | LOW | `/dev/outbox` | Buttons are ordered "Clear outbox" (first), "Advance clock...", "Run reminder job now"; the approved page has Run first and Clear last. Each mail shows its subject twice (as heading and as a "Subject:" line). [19](qa/19-vs-approved-outbox-768.jpg) | Open the outbox with mail | Approved order; dev-only page, so low |
| Q-11 | LOW | Landing 768 and 1280 | The two plan cards sit side by side with unequal height (Free card has an empty lower half; the Household price wraps to 3 lines in a half-width card). The approved 768 page stacks them full width. [14](qa/14-vs-approved-landing-768.jpg) [13](qa/13-sheet-1280.jpg) | Open `/` at 768 | Same arrangement as the approved page, or equal-height cards |
| Q-12 | LOW | Sign in, sign up, reset, account at 375 | The password field shrinks to about 125 px wide beside the 44 px "Show password" button, which is as wide as the field. [09](qa/09-sheet-auth-375.jpg) | Open `/signin` at 375 | Approved sign-in puts the show/hide control inside or under the field; fine to keep, but it is cramped for typing |
| Q-13 | LOW | `/settings/reminders` after upgrade | Reminders were already On the first time I opened the page after upgrading. I never opted in | Upgrade, open Reminders | ux.md J16 says reminders go to members "who have reminders on" but not what the default is. Owner question, not a bug in the code |

## 3. Differences from the approved pages that a person would notice

Overall: yes, the same design. Cream background, black pill main buttons, white pill secondary, 28 px white cards with soft shadow, pink-to-red round mark, Inter, blue "Eat first" pill, black "Expired" pill, thick-bordered danger section with an icon. Page-by-page comparisons at 768 are in [14](qa/14-vs-approved-landing-768.jpg) to [19](qa/19-vs-approved-outbox-768.jpg); phone sheets in [08](qa/08-sheet-settings-join-375.jpg) to [12](qa/12-sheet-errors-serverdown-import-375.jpg).

- No header nav and no settings pill row (Q-02).
- Sign up: heading "Sign up" (approved: "Create your account" with a one-line tagline); "Show password" button beside the field; checkbox is a large plain square (approved: smaller checkbox, ticked look) [15](qa/15-vs-approved-signup-768.jpg).
- List: the approved add form is one row inside a card without a heading; built has the h2 "Add an item" in the card (ux.md requires the h2). Rows put "Added by" and date on separate lines at 768; approved keeps them in one grey line. Rows carry both "Expired" and "Eat first" (as ux.md/base) [16](qa/16-vs-approved-list-768.jpg).
- Checkout: h1 "Upgrade to Household" and one card without the "Your order" heading and without the explanation line "This is a test. Confirming switches your household to the Household plan without a payment." (which ux.md J14 wants linked to the Confirm button) [18](qa/18-vs-approved-checkout-768.jpg). The accessible description may still exist, but a person does not see it.
- Household: the invite link is the full address (ux amendment; approved shows `/join/..`); the "Share a link" subheading is gone; Cancel button names the email.
- Landing: the "What you get" heading of the approved page is not there; the approved "All states" galleries are of course not in the product. Dev bar: only the word "Outbox" is a link in the approved bar, the whole line is underlined in the build.
- Members table at 600/768: emails break mid-word.
- 1280: header runs full width but content stays in a column of about 600 px with wide empty sides; the approved set was only drawn to 768 (round 2 drew 1280 for two pages) [13](qa/13-sheet-1280.jpg).

## 4. What the scripted journeys (AC-J1 to AC-J26) miss

- Where things are on screen. AC-J6 checks "Undo" exists and has focus order; nothing checks it is inside the viewport (Q-01). The same blind spot hides the position of the limit message, the status lines and the dialogs.
- Visual look against the approved pages: layout, nav, headings, card arrangement and word breaks (Q-02, Q-03, Q-04, Q-11).
- Real data amounts: every Undo, list and toast check uses 2 to 3 rows.
- States that coexist: the stale "signed out" notice (Q-07), the stale pending invite (Q-08), the cleared reset fields (Q-09).
- Whether a signed-in person can navigate from every page (checkout, item not found).
- The shared invite link versus the e-mailed invite (two ways in, one list).
- Account menu behaviour as a layout element.
- AC-J21 axe passes in the "dark" emulation although the page is now always light; that proves nothing about dark any more (known R-01/R-02).

## 5. What I could not check

- Dark mode (the page is light only by ADR 0003; known R-01).
- A real screen reader, other browsers, touch devices, forced colours. Keyboard: I used Tab for the skip link and Escape for dialogs only; the full keyboard run is in the a11y review.
- Dialogs at 375 and at 600 (walked at 768; the a11y review covers the 320 px cut-off, F-01).
- Rate-limit countdown after 5 failed sign-ins, session expiry in the middle of a task with form restore (J4.6), the 20 s Undo timer behaviour with pause/hover, polling batch announcements (J9.3), and the Free-after-downgrade state with more than 30 items (J15.3/4): not walked by hand; the acceptance tests cover them.
- Checkout failure and busy states, an "advance clock to plan end" run, a household with 6 members and the "full" state, the over-1,000-items cap.
- Real email, real payment, real time passing (all stubs). The pinned clock (2026-06-15) means the dates in the screenshots are June.
- The scheduler (`scheduler:false` here); the reminder job was run from the outbox page only.

## 6. Screenshots (19, in `qa/`)

[01 landing 375](qa/01-landing-375.jpg) | [02 list 375](qa/02-list-375.jpg) | [03 Undo off-screen](qa/03-undo-offscreen-375.jpg) | [04 Free limit](qa/04-free-limit-375.jpg) | [05 account 375](qa/05-account-375.jpg) | [06 household 768](qa/06-household-owner-768.jpg) | [07 remove dialog](qa/07-remove-dialog-768.jpg) | [08 sheet](qa/08-sheet-settings-join-375.jpg) | [09 sheet](qa/09-sheet-auth-375.jpg) | [10 sheet](qa/10-sheet-404-terms-outbox-375.jpg) | [11 sheet](qa/11-sheet-join-menu-375.jpg) | [12 sheet](qa/12-sheet-errors-serverdown-import-375.jpg) | [13 sheet 1280](qa/13-sheet-1280.jpg) | [14](qa/14-vs-approved-landing-768.jpg) | [15](qa/15-vs-approved-signup-768.jpg) | [16](qa/16-vs-approved-list-768.jpg) | [17](qa/17-vs-approved-household-768.jpg) | [18](qa/18-vs-approved-checkout-768.jpg) | [19](qa/19-vs-approved-outbox-768.jpg)

In files 14 to 19 the left half is the approved page, the right half the product, both at 768 px. Sheets 08 to 12 show four product pages side by side at 375 px: 08 household, plan, reminders, join (a used link); 09 sign in, forgot, reset, join while signed in; 10 not found, item not found, terms, outbox; 11 join, sign up to join, no household, menu open; 12 Undo, empty-name errors, server down, import panel. 13 shows landing, list, household and account at 1280.
