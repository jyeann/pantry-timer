# Pantry Timer change 1 (SaaS, local, stubs): UX

Sources: `changes/1/brief.md` (SC1 to SC23), `changes/1/decisions.md`, base `../../ux.md` (J1 to J11). Dark run: no gate has approved this copy. English only. Status is always shown in words. Colour only adds emphasis and is never the only signal.

**Carried forward from base, unchanged unless stated:**
- Badges "Expired" and "Eat first" are separate text elements.
- Time-left phrases are exactly "expires today / 1 day left / N days left / expired 1 day ago / expired N days ago".
- Days are counted as calendar days in the viewer's own time zone.
- Name rules: trimmed; empty or whitespace-only is refused; `maxlength="100"`; markup is shown literally; long names wrap and are never truncated.
- Sort: soonest date first; ties keep the order items were added.
- Field errors sit directly under their field, linked by `aria-describedby` with `aria-invalid`, and are not a live region. Focus goes to the first invalid field after a failed submit.
- The `role="status"` region is present and empty in the initial HTML; each new message replaces the previous one.
- Focus after add: Name. Focus after remove: see J6b.
- Reflow from 320 px, touch targets 44x44 px, light and dark contrast, visible focus ring, reduced motion respected, nothing loaded from another host.

**Changed from base:**
- The "Eat first" window is now a per-user setting (1 to 7 days, default 3) instead of a fixed 3.
- The storage note now reads "Your list is saved on this Pantry Timer server and shared with your household."
- Item remove still has no confirmation. **New:** it now offers a visible Undo for 20 seconds (J6b).

## SC-to-journey table

| SC | Journey | SC | Journey |
|---|---|---|---|
| SC1 | J1 First visit, landing and pricing | SC13 | J13 Free limits reached |
| SC2 | J2 Sign up | SC14 | J14 Upgrade (test-mode checkout) |
| SC3 | J3 Sign-up errors | SC15 | J15 Cancel and downgrade |
| SC4 | J4 Sign out, sign in, session | SC16 | J16 Daily reminder digest |
| SC5 | J5 Forgot and reset password | SC17 | J17 Turn reminders off |
| SC6 | J6 List with base rules (J6a add/sort/phrases/badges/errors, J6b remove + Undo) | SC18 | J18 Eat-first window |
| SC7 | J7 Edit an item | SC19 | J19 Export CSV and JSON |
| SC8 | J8 Import base-app list | SC20 | J20 Delete account |
| SC9 | J9 Sync across browsers | SC21 | J21 Phone width and keyboard (all pages) |
| SC10 | J10 Invite and join | SC22 | J22 Draft legal pages |
| SC11 | J11 Members: remove, leave | SC23 | J23 Own-server-only requests |
| SC12 | J12 Household isolation | | |

## Journeys

### J1 First visit (SC1, SC22, SC23)
1. A visitor opens `/` and sees the landing page:
   - Skip link "Skip to main content" (the first focusable element).
   - Header with the wordmark "Pantry Timer" and the links "Sign in" and "Sign up".
   - Hero: h1 "Know what to eat first, together", a tagline and the button "Sign up free".
   - Three feature points.
   - Pricing section with two plan cards, each showing its limits and price.
   - Footer.
2. No list, item data or add form is shown. Opening `/app` while signed out redirects to `/signin?next=/app` (J4).
3. Each plan card ends in a button: "Start free" goes to `/signup`; "Start free, upgrade later" goes to `/signup?plan=household`.

### J2 Sign up (SC2)
1. On `/signup` the person fills in:
   - Email.
   - Password, with the hint "At least 8 characters." always visible and linked to the field by `aria-describedby`.
   - Display name (optional).
   - The checkbox "I agree to the draft Terms and Privacy notice" (both are links).

   Then they press "Create account".
2. While the request runs, the button reads "Creating account..." and is disabled.
3. The person lands on `/app`, with the import offer first if J8 applies:
   - h1 "<Display name or email>'s household".
   - The empty message "Nothing here yet. Add an item above with its expiry date to see what to eat first."
   - Focus on the h1.
   - The status region says "Account created. Welcome to Pantry Timer." The same sentence appears as a visible banner the person can close.

### J3 Sign-up errors (SC3)
1. **Email already in use:** under Email, "An account with this email already exists. Sign in instead, or reset your password." with the links "Sign in instead" and "Reset your password". Nothing is created.
2. **Password too short:** under Password, "Password must be at least 8 characters. Yours has N." The field's `aria-describedby` references the hint and the error. This is checked in the browser and again on the server.
3. **Invalid email:** "Enter an email address like name@example.com."
4. **Box not ticked:** "Tick the box to agree to the draft Terms and Privacy notice."
5. **Two or more errors:** an error summary appears above the form: `role="alert"`, h2 "There are N problems", and one link per error that moves focus to its field. With exactly one error there is no summary.
6. After any error, focus goes to the first invalid field. Typed values are kept, except the password, which is cleared.

### J4 Sign out, sign in, session (SC4)
1. The account menu (button "Account: <name>") holds "Sign out". Choosing it shows `/signin` with the visible notice "You are signed out." The server ends the session.
2. Opening `/app` then redirects to `/signin` with the notice "Sign in to see your household list."
3. Signing in with Email and Password returns the person to `/app`, with the same items in the same order.
4. **Wrong credentials:** "Email or password is not right. Check both, or reset your password." The message never says which one was wrong. It is linked to Password by `aria-describedby`, and focus moves to Email.
5. **Rate limit:** "Too many sign-in attempts. Wait 1 minute and try again." The button stays disabled for that minute and a visible countdown runs. The status region speaks only twice: at the start, and at the end with "You can try again."
6. **Session expires mid-task:** the next action redirects to `/signin` with "Your session ended. Sign in again to continue." Unsent add-form values (name, date) and the values of an open edit form are held in sessionStorage only. They are restored after sign-in.

### J5 Forgot and reset password (SC5)
1. From the "Forgot password?" link on `/signin`, the person reaches `/forgot`, enters Email and presses "Send reset link".
2. The page always says "If an account exists for that email, a reset link is on its way. In this test build, open the Outbox to find it." The Outbox link appears in dev only. The page is identical whether or not the account exists.
3. In `/dev/outbox`, the email "Reset your Pantry Timer password" contains the link "Set a new password". **No password ever appears in the outbox or in logs.**
4. The link opens `/reset?token=...` with "New password", "Confirm new password" (each with its own show/hide button) and the button "Save new password". After saving, the person reaches `/signin` with "Password changed. Sign in with your new password."
5. The old password now fails with the J4 error. Reusing the link shows "This reset link has already been used or has expired. Ask for a new one." with the link "Send a new reset link". The link expires after 60 minutes.
6. **Passwords do not match:** "The two passwords do not match."

### J6a List with base rules (SC6)
The list follows base J2 to J5 and J8, scoped to the household:
- Each row also shows "Added by <name>".
- "Eat first" applies when days <= the window this viewer set.
- After an add, the status region says "Added Milk, 3 days left." Plus the limit suffix from J13 where it applies.
- The storage note is the changed text above.
- Page outline: h1 household name, h2 "Add an item", h2 "What to eat first".

### J6b Remove an item with Undo (SC6, new behaviour)
1. The person presses "Remove" (accessible name "Remove <name>"). The row disappears at once, with no dialog.
2. A visible toast appears: "Removed <name>." with the button "Undo".
   - It sits right after the list in DOM order, so the next Tab after the last row reaches it.
   - The status region says "Removed <name>. Press Ctrl+Z to undo."
   - Focus follows base J7: the next row, then the previous row, then Name. Focus does not move to Undo.
3. The Undo window is **20 seconds**:
   - The timer restarts on any keypress or pointer move anywhere in the page.
   - It pauses while the toast is focused or hovered.
   - Ctrl+Z / Cmd+Z undoes only when focus is not in a text field.
4. Pressing Undo cancels the pending removal. The item returns in its sorted position, with its original id and "Added by". The status region says "Restored <name>." Focus moves to that row's Remove button. If the restored row has not rendered yet, focus goes to Name.
5. When the window ends without Undo, the client sends the DELETE and the toast goes away. A reload afterwards shows no item. If a second removal happens first, the newer toast replaces the older one and the older removal is sent at once.
6. Other members see the removal on their first poll after the DELETE.

### J7 Edit an item (SC7)
1. Each row has the button "Edit" (accessible name "Edit <name>"). Activating it turns the row into an inline form with Name and Expiry date filled in and the buttons "Save" and "Cancel". Focus goes to Name.
2. **Save:** the row moves to its new sorted position, and its phrase and badges update at once. The status region says "Saved <name>, <phrase>." Focus moves to that row's Edit button.
3. **Esc or Cancel:** the row is restored unchanged and focus returns to Edit. Empty fields show the base error texts.
4. **Item removed by someone else:** visible text "This item was removed by another member. Your changes were not saved." The row then disappears.

### J8 Import a base-app list on first sign-in (SC8)
1. On the first sign-in in a browser whose `localStorage` still holds a base-app list, a panel appears above the list. It is a region, not a modal:
   - h2 "Bring your saved list?"
   - Body: "This browser has N items from the earlier Pantry Timer. Add them to <household>?"
   - Buttons "Import N items" and "Not now".
2. After "Import N items", the panel says "Imported N items." The items appear sorted, with "Added by" set to the person who imported them. The browser copy stays until the person clicks "Remove the copy in this browser", which is offered next.
3. If the import would pass the Free limit of 30, the panel says so before importing: "Your Free plan holds 30 items. You have X; only Y of these N fit. Import the first Y by date, or upgrade to Household." The buttons are "Import Y items" and "See plans".
   - Plural rule for every count in this panel: 1 gives "1 item", any other number gives "N items" (for example "Import 1 item", "only 1 of these 2 fit").
4. "Not now" hides the panel in this browser. Account settings offers it again as "Import list from this browser".
5. If the browser data cannot be read: visible text "The list saved in this browser could not be read, so there is nothing to import."

### J9 Sync across browsers (SC9)
- The app polls the server every 10 seconds while the tab is visible, and once right away when the tab becomes visible again.
- New rows appear without moving focus.
- The status region announces changes at most once per 30 seconds, batched, for example "List updated: 2 items added by Sam."
- Routine updates get no visible toast. The footer line "Updated just now" / "Updated N min ago" is always visible.

### J10 Invite and join (SC10)
1. On `/settings/household`, a Household owner fills in Email under "Invite someone" and presses "Send invite". The page says "Invite sent to <email>. In this test build it is in the Outbox." The pending invite is listed with the button "Cancel invite for <email>".
2. The same page has a link option:
   - A read-only field with the visible label "Invite link", holding `/join/<code>`.
   - The button "Copy link". On success, "Link copied." shows visibly and in the status region, and stays until the person's next action. On failure: "Could not copy. Select the link and copy it by hand." and the field text is selected.
   - "Invite code: ABCD-1234". Its accessible name spells the characters with spaces ("A B C D - 1 2 3 4").
   - "Make a new link", which invalidates the old one. Links expire after 7 days.
3. The invitee opens the link from `/dev/outbox`. `/join/<code>` shows "<Owner> invited you to <household> on Pantry Timer." with "Sign up to join" and "Sign in to join".
4. After signing up or in, the invitee lands on `/app` with the shared list and the visible banner "You joined <household>."
5. **Already in another household:** "You are already in <household A>. Joining <household B> means leaving A. Your items stay in A." The person must type household B's name to confirm (J20 typed-confirmation pattern). Each user belongs to one household.
6. **Expired, used or cancelled link:** "This invite is no longer valid. Ask <owner> for a new one." **Household full:** "<household> already has 6 members, the most the Household plan allows."

### J11 Members: remove and leave (SC11)
1. `/settings/household` lists each member with name, email, role ("Owner" or "Member") and "Joined <date>", under the heading or caption "Members (N of 6)".
   - At 600 px and wider: a `<table>` with that `<caption>` and `th scope` headers.
   - Below 600 px: a `<ul>` of cards.
   - Every row action names the person, for example "Remove Sam" and "Make Sam owner".
2. The owner presses "Remove Sam". A dialog asks "Remove Sam from <household>?" and explains "They lose access straight away. Items they added stay in the list." The buttons are "Keep" (initial focus) and "Remove Sam". After removal, "Sam was removed." shows visibly and in the status region. Focus goes to the Members heading, because the opener no longer exists.
3. On their next request, the removed member sees `/no-household` with "You are no longer a member of <household>." and the button "Start a new household".
4. **Leave:** a member presses "Leave household", types the household name and presses "Leave". Until the name matches, the button has `aria-disabled="true"` and the line "Type exactly <household> to continue." is visible. A mismatch on submit shows "The name you typed does not match <household>." The member then lands on `/no-household`.
5. The owner cannot leave while other members exist. They see "Make another member owner before leaving."

### J12 Household isolation (SC12)
Opening `/app/items/<id-of-another-household>`, or sending any request with a foreign id, gives:
- The page "Not found. This item does not exist or is not in your household." with the link "Back to your list".
- An API 404 with no data. Nothing reveals whether the item exists.

### J13 Free limits reached (SC13)
1. Limits are visible before they bite:
   - On Free, a real `<p>` near the list heading always reads "N of 30 items (Free plan)".
   - From 25 items it adds the visible warning "5 left on Free. Upgrade for unlimited items." The number counts down.
   - When an add takes the count to 25 or more, the add announcement gets the suffix " 5 left on Free." (with the current number). When it reaches 30, the suffix is " You have reached 30 of 30."
2. At 30, adding is refused:
   - The message "Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items." appears under the form, with the link "Upgrade to Household". The message is tied to the form by `aria-describedby`.
   - Nothing is added, focus stays on Name, and the server answers 403 `limit_items`.
3. On Free, the "Invite someone" area is replaced by "Inviting members needs the Household plan." and the button "See Household plan".

### J14 Upgrade, test-mode checkout (SC14)
1. `/settings/plan` shows the current plan "Free", a comparison of both plans, and the button "Upgrade to Household, $3 a month".
2. `/checkout` (STUB):
   - The banner "TEST MODE. No card is taken and nothing is charged." is the first thing in `main`. It is real text in an element with `role="region"` and `aria-label="Test mode"`.
   - The line item reads "Household plan, $3.00 / month (placeholder price)". There are no card fields.
   - A repeat paragraph above the buttons is linked to "Confirm test upgrade" by `aria-describedby`.
   - Buttons "Confirm test upgrade" and "Back".
3. After confirming, the person sees "Current plan: Household. Renews on <date + 1 month>." with "(test mode)". A visible banner and the status region say "You are on Household." The limits are lifted: the counter reads "N items (Household, up to 1,000)" and invites are enabled.

### J15 Cancel and downgrade (SC15)
1. "Cancel Household plan" opens a dialog:
   - Question: "Cancel your Household plan?"
   - Explanation: "Your plan stays active until <date>. After that you move to Free: 1 member, 30 items, no reminders. No items are deleted."
   - Buttons "Keep Household" (initial focus) and "Cancel plan".
2. After cancelling, the plan page reads "Household until <date>, then Free." with the button "Resume Household".
3. After the end date the plan page reads "Current plan: Free." The date is simulated with the dev control "Advance clock to plan end" on `/dev/outbox`. If the household holds more than 30 items:
   - Visible warning: "You have N items; Free holds 30. You can view, edit and remove items, but not add new ones until you are under 30."
   - Adding is refused with the J13 message.
4. Extra members keep read-only access. The owner sees "Free allows 1 member. Other members can view but not change the list until you upgrade or remove them." (See A3.)

### J16 Daily reminder digest (SC16)
- Running `node scripts/remind.js`, or the dev button "Run reminder job now", writes one email per member who has reminders on and at least one due item.
- Subject "Eat first today: N items". One line per item: "<name>, <phrase>".
- Only items within that member's window, counted in that member's time zone, are listed.
- If nothing is due, no email is written and the dev page shows "Reminder job ran: 0 emails written."
- On Free, nothing is sent and the reminders settings show "Email reminders need the Household plan."

### J17 Turn reminders off (SC17)
1. `/settings/reminders` has a switch (`role="switch"`) labelled "Email me a daily list of what to eat first". The visible state word "On"/"Off" is part of its label through `aria-labelledby`, so it is never read twice. Under it: "Sent at 08:00 your time (<zone>)." After a change, "Saved." appears.
2. Every reminder email ends with the link "Turn off these reminders". It opens `/reminders/off?token=...` without sign-in and shows "Reminders are off for <email>. You can turn them back on in Settings." That member gets no email on the next run.

### J18 Eat-first window (SC18)
- `/settings/account` has the field "Mark items 'Eat first' when this many days are left or fewer" (number, 1 to 7, default 3) and the button "Save".
- After saving, the page says "Saved. Items with 5 days or fewer now show Eat first." The badges in `/app` update at once and stay correct after a reload.
- A value outside 1 to 7 shows "Choose a number from 1 to 7."
- On Free, the field is read-only at 3, with "Changing this needs the Household plan." (See A2.)

### J19 Export (SC19)
- `/settings/account` has the section "Export your household list" with the buttons "Download CSV" and "Download JSON". Both work on every plan.
- File names: `pantry-timer-<household>-<YYYY-MM-DD>.csv` and `.json`.
- Columns or keys: name, expiry_date (YYYY-MM-DD), added_by.
- In the CSV, any cell starting with = + - or @ is prefixed with ', so it cannot run as a formula.

### J20 Delete account (SC20)
1. The section "Delete account" is styled red and also carries heading text. It says: "This deletes your account and sign-in. If you are the only member, the household and all its items are deleted too. Otherwise the longest-standing member becomes owner. This cannot be undone. Download an export first if you want a copy."
2. The person fills in:
   - "Type your email to confirm" (`autocomplete="off"`).
   - "Current password" (`autocomplete="current-password"`).

   Then they press "Delete my account". The button keeps `aria-disabled="true"` until the typed email matches exactly, and the line "Type exactly <email> to continue." stays visible. Pressing it with a mismatch shows "The email you typed does not match <email>."
3. Afterwards the person is on `/` with the visible notice "Your account was deleted." Signing in with that email gives the generic J4 error. Their rows are gone from the database.

### J21 Phone width and keyboard (SC21)
- Every page fits at 375 px and at 320 px without horizontal scrolling.
- Every control works with Tab, Enter and Space and has a visible label.
- Buttons, inputs and standalone links are at least 44x44 px.
- Dialogs follow the dialog rules (Accessibility section).

### J22 Draft legal pages (SC22)
`/terms` and `/privacy` start with the banner "Draft, not approved. This text is a placeholder and is not a legal agreement." Both are linked from sign-up and from the footer of every page, as "Terms (draft)" and "Privacy (draft)".

### J23 Own server only (SC23)
No page loads fonts, scripts, images, analytics or checkout from another host. The checkout and outbox pages are served by the local server.

## Screens and states

Every page has the same frame:
- Skip link "Skip to main content", the first focusable element.
- Header with the wordmark and the nav for the current state. In dev, the header also holds a thin bar "Dev build: emails go to the Outbox" that links to `/dev/outbox`.
- `main` with an h1.
- Footer: "Terms (draft)", "Privacy (draft)", "Pantry Timer, test build" and a visible "TEST BUILD" tag.
- The `role="status"` region.

**Shared states (every signed-in screen):**

| State | What the person sees (screen readers hear it through the role shown) |
|---|---|
| Loading (over 300 ms) | Skeleton plus "Loading your list..." with `aria-busy` on the region. |
| Server down / offline | Banner with `role="alert"` (the status region is not used): "Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying." and the button "Try again". Adding is disabled, with the text "Adding is paused until the server is back." Typed input is kept. Automatic retries run every 10 s, up to 5 times, then the text becomes "Still can't reach the server. Press Try again." |
| Save failed (single action) | Under the form or row, with `role="alert"`: "<name> was not saved. Check your connection and press Try again." |
| Session expired | Redirect with the J4.6 notice. Form values are restored. |
| Signed out | Redirect to `/signin?next=...` with "Sign in to see your household list." |
| Not found / other household | The J12 page. |
| Long or hostile content | Rendered as text only (`textContent`) and wrapped with `overflow-wrap:anywhere`, never truncated. Emails over 254 characters get "Email is too long." Display and household names are limited to 60 characters. |

| Screen | Regions | Specific states |
|---|---|---|
| `/` Landing and pricing | Header, hero, features, pricing cards, footer. Free card: "$0", "1 member", "Up to 30 items", "No email reminders", "Export any time". Household card: "$3 a month (placeholder price)", "Up to 6 members", "Unlimited items (fair use 1,000)", "Daily email reminders", "Choose your Eat first window". | Signed in: the header shows "Open your list". The deleted-account notice (J20). |
| `/signup` | Error summary (2+ errors), Email, Password with hint and show/hide, Display name, legal checkbox, "Create account", "Already have an account? Sign in" | J3 errors, busy, invite context "Sign up to join <household>". |
| `/signin` | Email, Password with show/hide, "Sign in", "Forgot password?", "New here? Sign up" | Notices, wrong credentials, rate limit. |
| `/forgot`, `/reset` | J5 fields, each password field with show/hide | Neutral confirmation, used or expired token, mismatch, too short, error summary. |
| `/app` List | h1 household, plan counter `<p>`, import panel, limit warning, h2 "Add an item" form, h2 "What to eat first" list, Undo toast (right after the list), storage note, "Updated ..." line | Empty, items, expired present, edit mode, limit reached, over limit after downgrade, read-only member ("You can view this list. Only the owner can add while the household is on Free." replaces the form), server down. A row holds: name, badges, phrase, "Expiry date: <locale date>", "Added by <name>", Edit, Remove. |
| `/settings/household` | Members table or cards, Invite (email field, "Invite link" field, code), pending invites, Leave | Free (invite area replaced), full ("Household is full."), only member ("Delete account to remove this household." instead of Leave), invite errors ("Enter an email address like name@example.com.", "<email> is already in this household."), copy failure. |
| `/join/<code>` | Invite summary, buttons | Valid, invalid, full, already in another household (typed confirmation). |
| `/no-household` | Message, "Start a new household" | After removal or leaving. |
| `/settings/plan` | Current plan, renew or end date, comparison, Upgrade / Cancel / Resume | Free, active, cancelled-until, after end. |
| `/checkout` (STUB) | TEST MODE region (first in main), line item, repeat paragraph, Confirm, Back | Busy "Confirming...", failure "Test checkout could not finish. Nothing was charged. Try again." |
| `/settings/reminders` | Switch, time and zone line | Free (locked text), saved, save error. |
| `/settings/account` | Display name, Eat-first window, Import, Export, Change password (show/hide on each field), Delete account | Field errors, "Saved.", typed-confirmation mismatch, "Current password is not right." |
| `/dev/outbox` (dev only; 404 when `NODE_ENV=production`) | Banner "Dev only. These emails were not sent. Passwords are never shown here.", email list (To, Subject, time, body as text, working links), "Run reminder job now", "Advance clock to plan end", "Clear outbox" | Empty "No emails yet.", reminder result line, markup shown literally. |
| `/terms`, `/privacy` | Draft banner, placeholder sections | Always marked as draft. |

## Copy
Every string in the journeys and tables above is final copy for this build. Additional strings:

| Element | Text |
|---|---|
| `<title>` pattern | "<Page> · Pantry Timer" |
| Skip link | Skip to main content |
| Hero tagline | One shared list of what expires next, on every phone in your home. No install. |
| Features | "One list for the whole household." / "Reminders before food goes off." / "Works in any browser." |
| Error summary heading | There are N problems |
| Show/hide button | Show password (its state is carried by `aria-pressed`) |
| Typed-confirmation hint | Type exactly <value> to continue. |
| Limit announcement suffixes | " N left on Free." / " You have reached 30 of 30." |
| Retry exhausted | Still can't reach the server. Press Try again. |
| Copy failure | Could not copy. Select the link and copy it by hand. |
| Item counter, Household | N items (Household, up to 1,000) |
| Fair-use cap | Your household has reached 1,000 items, the fair-use limit. Remove some to add more. |
| Added by | Added by <name> (for a deleted member: "Added by a former member") |
| Undo toast | Removed <name>. [Undo] |
| Undo announcement | Removed <name>. Press Ctrl+Z to undo. |
| Restored | Restored <name>. |
| Sync line | Updated just now / Updated N min ago |
| Generic server error | Something went wrong on the server. Nothing was changed. Try again. |

Base strings kept verbatim: the empty message, badges, phrases, "Expiry date: <date>", "Remove", "Enter a name for the item.", "Choose an expiry date.", "Added <name>, <phrase>.", "Removed <name>." (in the toast), "Add an item", "What to eat first", "Name", "e.g. Milk", "Add item". The base local-storage notes are dropped; the unreadable-data text is reworded in J8.5.

## Accessibility and responsive rules
- **Base rules:** every base rule applies to every page.
- **Visible errors:** every error, warning and data-loss state has visible text. When it appears without navigation, it is also announced: through `role="status"` for routine messages, or `role="alert"` for server down, save failed and the error summary. A message that exists only in a hidden or live region fails.
- **Words, not colour:** plan state, switch state, TEST MODE, draft and danger sections all carry words.
- **Destructive actions:**
  - Delete account needs the typed email and the password.
  - Leaving a household, and joining another one, need the typed household name.
  - Removing a member and cancelling a plan need a dialog.
  - Item remove has no confirmation but offers Undo for 20 s (J6b).
- **Typed confirmation:** the button has `aria-disabled="true"` (it stays focusable) and the visible line "Type exactly <value> to continue." A mismatch error is shown on submit.
- **Dialogs:**
  - `role="alertdialog"`, `aria-labelledby` pointing to the question and `aria-describedby` pointing to the consequence text.
  - Initial focus on the safe button. Tab wraps inside the dialog. The background is `inert`.
  - Esc means Keep. Focus returns to the opener, or to the section heading if the opener is gone.
- **Focus:**
  - After navigation, focus goes to the new page's h1.
  - After add, edit, remove and Undo, focus follows J6 and J7.
  - After a failed submit, focus goes to the first invalid field. For a wrong sign-in, focus goes to Email.
- **Error summary:** shown only with 2 or more errors. It has `role="alert"`, h2 "There are N problems", and links to each field.
- **Forms:**
  - Visible labels, and hints tied to their field with `aria-describedby` (the hint, plus the error when one is shown).
  - Autocomplete values:
    - Sign up: Email=`email`, Password=`new-password`, Display name=`nickname`.
    - Sign in: Email=`email`, Password=`current-password`.
    - Reset: both fields `new-password`.
    - Change password: current=`current-password`, new=`new-password`.
    - Delete account: Current password=`current-password`.
    - Typed-confirmation fields: `off`.
  - No password field blocks paste.
  - Show/hide button on every password field, including "Confirm new password": the label stays "Show password", `aria-pressed` carries the state, it is 44x44 px, and it comes right after its field in tab order.
- **Landmarks and outline:**
  - Skip link first, then header (holding the dev bar), nav "Main", main and footer.
  - The settings sub-nav is "Settings", with `aria-current="page"` on the current page.
  - `/app` outline: h1 household, h2 "Add an item", h2 "What to eat first".
- **Live regions:** sync is announced at most once per 30 s, batched. Rate-limit announcements come only at start and end. The switch state is part of its label, never announced twice.
- **Toast:** placed after the list in DOM order. It never covers the focused control. Its timer pauses on focus or hover and restarts on activity.
- **Width:**
  - Single column from 320 to 599 px. Plan cards stack. Members become cards below 600 px and a table from 600 px.
  - At 375 px and 320 px, `scrollWidth <= innerWidth` on every page.
- **Target size:** 44x44 px for buttons, inputs and standalone links. Inline links inside text are exempt.
- **Light and dark:** axe reports zero violations in both. The TEST MODE and draft banners have at least 4.5:1 text contrast.
- **No other host:** system fonts only, inline SVG icons, no CDN.

## UI acceptance checks

**Setup for all checks:**
- The server starts with a fresh temporary database. The server clock is pinned through the dev env `PT_NOW` to the same instant as the browser.
- Each check uses a new context with locale `en-US` and timezone `America/New_York`.
- Clock: `page.clock.install({ time: new Date('2026-06-15T12:00:00-04:00') })`. Time is moved with `page.clock.runFor(ms)`.
- Viewport 1280x800 unless stated.
- "+N" means the date N days after 2026-06-15, as YYYY-MM-DD.

**Helpers:**
- `signup(email, pw, name)` fills "Email", "Password" and "Display name", ticks "I agree to the draft Terms and Privacy notice", and clicks "Create account".
- `signin(email, pw)` and `add(name, +N)` work as in base.
- `outboxLink(subject, linkText)` returns the href of a link in the newest email with that subject.

Every check records requests (AC-J23).

**AC-J1 (SC1)**
1. Go to `/`. Expect h1 "Know what to eat first, together" and the links "Sign in" and "Sign up".
2. Expect the texts "$0", "Up to 30 items", "1 member", "$3 a month (placeholder price)", "Up to 6 members" and "Daily email reminders".
3. Expect no button "Add item".
4. Go to `/app`. Expect the URL `/signin?next=%2Fapp` and the text "Sign in to see your household list."
5. Press Tab once. Expect "Skip to main content" focused.

**AC-J2 (SC2)**
1. Run `signup('ana@test.local','password1','Ana')`. Expect `/app` and h1 "Ana's household".
2. Expect the empty message and "Account created. Welcome to Pantry Timer." visible.
3. Expect "0 of 30 items (Free plan)".
4. Expect h2 "Add an item" and h2 "What to eat first".

**AC-J3 (SC3)**
1. Sign up Ana, then sign out.
2. Run `signup('ana@test.local','password2','A2')`. Expect "An account with this email already exists. Sign in instead, or reset your password.", the links "Sign in instead" and "Reset your password", no error summary, and the URL `/signup`.
3. Run `signup('bo@test.local','short','Bo')`. Expect "Password must be at least 8 characters. Yours has 5." Expect focus on "Password" and its accessible description to contain "At least 8 characters." and the error.
4. Submit with email "x", password "short" and the box unticked. Expect `role=alert` with h2 "There are 3 problems" and 3 links. Click the second link and expect "Password" focused.
5. Sign in as bo@test.local / short. Expect the generic error. No account exists.
6. **[autocomplete]** On `/signup`, expect Email `autocomplete=email`, Password `new-password`, Display name `nickname`. Fill Password through the clipboard paste (`page.keyboard.press('Control+V')` after writing the clipboard) and expect the value set.
7. Expect button "Show password" right after Password in tab order, at least 44x44. Click it. Expect `aria-pressed="true"`, the input type text, and the label unchanged.

**AC-J4 (SC4)**
1. Sign up Ana. Run `add('Milk',+3)` and `add('Bread',+1)`.
2. Click "Account: Ana", then "Sign out". Expect "You are signed out." Go to `/app` and expect `/signin`.
3. Sign in. Expect the listitems Bread, Milk.
4. Sign out. Sign in with a wrong password. Expect the error, focus on Email, and the accessible description of "Password" to contain the error.
5. Clear cookies. Fill Name "Eggs" and Expiry date +3. Click "Add item". Expect `/signin` and "Your session ended. Sign in again to continue." Sign in. Expect Name "Eggs" and Expiry date +3. Open "Edit Milk", change Name to "Oat milk", clear cookies, click "Save", sign in. Expect the edit form open with "Oat milk".
6. **[autocomplete]** On `/signin`, expect Email `email` and Password `current-password`.
7. After 5 failed sign-ins, expect "Too many sign-in attempts. Wait 1 minute and try again." visible and the button disabled. Run `runFor(60000)` and expect "You can try again."

**AC-J5 (SC5)**
1. Sign up Ana and sign out. On `/forgot`, fill Email and click "Send reset link". Expect "If an account exists for that email, a reset link is on its way."
2. Get `outboxLink('Reset your Pantry Timer password','Set a new password')`. Expect the outbox page not to contain "password1".
3. Open the link. **[autocomplete]** Expect both fields `new-password`, each followed by a "Show password" button. Fill "newpass99" twice and click "Save new password". Expect "Password changed. Sign in with your new password."
4. Signing in with password1 fails. Signing in with newpass99 succeeds.
5. Open the link again. Expect "This reset link has already been used or has expired. Ask for a new one."

**AC-J6 (SC6)** Run base AC-J2 to AC-J8 on `/app` after `signup`. All strings are unchanged and each row also contains "Added by Ana". Then:
1. Run `add('Milk',+3)` and `add('Bread',+1)`. Click "Remove Bread". Expect the visible "Removed Bread." and the button "Undo". Expect `role=status` "Removed Bread. Press Ctrl+Z to undo." and focus on "Remove Milk". Press Tab. Expect "Undo" focused (it comes right after the list).
2. Click "Undo". Expect Bread, Milk, the status "Restored Bread.", and focus on "Remove Bread".
3. Click "Remove Bread". Move focus to `body` and run `page.clock.runFor(20000)`. Expect no "Undo" and one DELETE request recorded. Reload. Expect no "Bread".
4. Run `add('<b>x</b>',+5)`. Expect the literal text and no `b` element.
5. Click "Remove Milk". Focus "Undo" and run `runFor(20000)`. Expect "Undo" still present. Press Shift+Tab (focus leaves the toast), focus Name, type "a" (Ctrl+Z is ignored in the text field: expect Milk not restored), then `runFor(19000)`. Expect "Undo" still present.

**AC-J7 (SC7)**
1. Run `add('Rice',+10)` and `add('Eggs',+5)`. Click "Edit Rice", fill "Brown rice" with date +1, click "Save".
2. Expect the first listitem to contain "Brown rice", "1 day left" and "Eat first", and focus on "Edit Brown rice".
3. Click "Edit Eggs", clear Name, click "Save". Expect "Enter a name for the item." Press Escape. Expect "Eggs" unchanged.

**AC-J8 (SC8)**
1. Seed the base localStorage list with Milk +3 and Ham -1 through `addInitScript`.
2. Run `signup`. Expect "Bring your saved list?" and "This browser has 2 items from the earlier Pantry Timer."
3. Click "Import 2 items". Expect "Imported 2 items." and the listitems Ham, Milk.
4. With 29 server items and 2 local items, expect "only 1 of these 2 fit" and the button "Import 1 item" (singular).

**AC-J9 (SC9)** Two contexts, A and B, in one household (AC-J10), each with `page.clock.install`.
1. In A, run `add('Soup',+2)`.
2. In B, without a reload, run `page.clock.runFor(10000)`. Expect a listitem "Soup" with "Added by Ana" and focus unchanged.
3. In A, add 2 more items within 5 s. In B, run `runFor(30000)`. Expect `role=status` to have changed at most once in that window, with a batched "List updated: ...".

**AC-J10 (SC10)**
1. Ana upgrades (AC-J14). Invite sam@test.local. Expect "Invite sent to sam@test.local." and the button "Cancel invite for sam@test.local".
2. Expect a field with the label "Invite link". Click "Copy link" and expect "Link copied." With clipboard permission denied, click it again. Expect "Could not copy. Select the link and copy it by hand." and the field's selection equal to its full value. Expect the code's accessible name to contain spaced characters.
3. In a new context, open the invite link from the outbox. Expect "Ana invited you to Ana's household on Pantry Timer."
4. Click "Sign up to join" and sign up Sam. Expect "You joined Ana's household." and the same listitems.

**AC-J11 (SC11)**
1. After AC-J10, at 1280 px, expect a table with caption "Members (2 of 6)", column headers, and rows containing Ana Owner and Sam Member. At 390 px, expect no table and a list of 2 cards.
2. Click "Remove Sam". Expect an `alertdialog` named "Remove Sam from Ana's household?" with focus on "Keep". Click "Remove Sam" in the dialog. Expect "Sam was removed." and focus on the Members heading.
3. In Sam's context, reload. Expect "You are no longer a member of Ana's household."
4. Re-invite Sam. Sam clicks "Leave household". Expect "Leave" with `aria-disabled="true"` and the line "Type exactly Ana's household to continue." Type "Ana" and click "Leave". Expect "The name you typed does not match Ana's household." Type the full name and click "Leave". Expect `/no-household`.

**AC-J12 (SC12)**
1. Ana and Cy are in separate households. Cy adds "Secret" and the test reads its id from the API.
2. As Ana, open `/app/items/<id>`. Expect "Not found. This item does not exist or is not in your household."
3. As Ana, send PATCH and DELETE to `/api/items/<id>`. Expect 404 for both. "Secret" is unchanged for Cy.

**AC-J13 (SC13)**
1. Seed 24 items. Run `add('A',+3)`. Expect "25 of 30 items (Free plan)", "5 left on Free. Upgrade for unlimited items." and `role=status` "Added A, 3 days left. 5 left on Free."
2. Seed up to 29. Run `add('B',+3)`. Expect the status to end with "You have reached 30 of 30."
3. Run `add('Extra',+3)`. Expect "Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.", the link "Upgrade to Household", 30 listitems, focus on Name, and the form's accessible description to contain the message.
4. On `/settings/household`, expect "Inviting members needs the Household plan." and no textbox "Invite someone".

**AC-J14 (SC14)**
1. On `/settings/plan`, click "Upgrade to Household, $3 a month".
2. Expect the region "Test mode", first in main, containing "TEST MODE. No card is taken and nothing is charged." Expect no input labelled /card|cvc|expiry/i. Expect the accessible description of "Confirm test upgrade" to mention no charge.
3. Click "Confirm test upgrade". Expect "Current plan: Household. Renews on 7/15/2026." With 30 items, `add('Extra',+3)` now succeeds.

**AC-J15 (SC15)**
1. On Household with 31 items, click "Cancel Household plan". Expect focus on "Keep Household". Press Escape. Expect the dialog closed, focus on "Cancel Household plan", and the plan unchanged.
2. Open the dialog again and click "Cancel plan". Expect "Household until 7/15/2026, then Free."
3. Click "Advance clock to plan end". Expect "Current plan: Free."
4. On `/app`, expect 31 listitems and "You have 31 items; Free holds 30." Run `add('New',+2)`. Expect the J13 message and still 31 listitems.

**AC-J16 (SC16)**
1. Ana has window 3 and Sam window 5, both with reminders on. Items: Milk +2 and Yogurt +5.
2. Click "Run reminder job now". Expect 2 emails: Ana's lists "Milk, 2 days left" without Yogurt; Sam's lists both.
3. Remove both items and run the job. Expect "Reminder job ran: 0 emails written."

**AC-J17 (SC17)**
1. Ana turns the switch Off. Expect its accessible name to contain "Off" exactly once, and "Saved." visible. Run the job. Expect no email to Ana and one to Sam.
2. Open Sam's "Turn off these reminders" link while signed out. Expect "Reminders are off for sam@test.local." Run the job. Expect 0 emails.

**AC-J18 (SC18)**
1. On Household, run `add('Oats',+5)`. Expect no "Eat first".
2. Set the window to 5 and click "Save". Expect "Saved. Items with 5 days or fewer now show Eat first."
3. Expect Oats to show "Eat first", and still after a reload.
4. Enter 9. Expect "Choose a number from 1 to 7."

**AC-J19 (SC19)**
1. Items: Milk +3 and `=cmd` +4.
2. Download CSV. Expect the header `name,expiry_date,added_by`, the row `Milk,2026-06-18,Ana`, and the value `'=cmd`.
3. Download JSON. Expect 2 objects.
4. On Free, both downloads work.

**AC-J20 (SC20)**
1. **[autocomplete]** Expect "Type your email to confirm" `off` and "Current password" `current-password` with a "Show password" button.
2. Expect "Delete my account" to have `aria-disabled="true"` and "Type exactly ana@test.local to continue." visible. Type a wrong email, fill the password, click. Expect "The email you typed does not match ana@test.local." and no deletion.
3. Type "ana@test.local" and click. Expect `/` and "Your account was deleted."
4. Signing in as Ana gives the generic error. A DB query finds no user, item or session rows for Ana.

**AC-J21 (SC21)**
1. Width: for every route at 375x812 and 320x640, expect `scrollWidth <= innerWidth`. Routes: `/`, `/signup`, `/signin`, `/forgot`, `/reset`, `/app` (with a 100-character name), each `/settings/*`, `/checkout`, `/dev/outbox`, `/terms`, `/privacy`.
2. Run axe (`wcag2a`, `wcag2aa`, `wcag22aa`) and expect zero violations in light and dark, on each route and in these states: error summary, open dialog, Undo toast, server down.
3. Tab through every control and check:
   - A visible outline.
   - `document.elementFromPoint` at the box centre is the control or inside it.
   - Buttons, inputs and standalone links are at least 44x44 px. Inline links inside text are exempt.
4. Keyboard only on `/app`: add, edit (Enter on Edit, then Esc), remove, Undo (Tab to it and press Enter, or Ctrl+Z with focus on a button).
5. Dialog: open "Remove Sam" (AC-J11 setup). Expect focus on "Keep". Press Tab 10 times and expect focus inside the dialog each time. Press Escape. Expect the dialog closed, Sam still a member, and focus on "Remove Sam". Repeat with the remove confirmed: focus goes to the Members heading.
6. Server down: stop the API with `page.route('/api/**', r => r.abort())`. Run `add('X',+1)`. Expect `role=alert` with "Can't reach the Pantry Timer server.", the status region not containing that text, and Name still "X". Run `runFor(50000)`. Expect "Still can't reach the server. Press Try again."

**AC-J22 (SC22)** On `/signup`, and in the footer of every route from AC-J21, expect "Terms (draft)" and "Privacy (draft)". Each opens a page containing "Draft, not approved".

**AC-J23 (SC23)**
1. Install `page.route('**', r => new URL(r.request().url()).origin === serverOrigin ? r.continue() : r.abort())`. Fail the check on any `requestfailed` event caused by that abort.
2. Run AC-J1, J2, J6, J10, J14, J16 and J19.
3. Expect every request origin to equal 127.0.0.1:<port>.

## Ambiguities and contradictions in the brief
- **A1:** the brief says "invite by email", the task says invite by code or link. Both are offered.
- **A2:** the custom "Eat first" window is a Household feature, but SC18 names no plan. The window is locked on Free.
- **A3:** a downgrade with more than one member is undefined. Extra members become read-only.
- **A4:** SC20 says "data gone", but the household passes to another member. Items are kept as "Added by a former member".
- **A5:** SC21 says 375 px; base says 320 px. The 320 px floor is kept.
- **A6:** Undo is new, against base "no undo". Lead decision: 20 s, with the DELETE sent by the client when the timer ends. If the tab closes during the window, the item is not deleted. Is that acceptable?
- **A7:** decisions.md says "static hosting acceptable", which conflicts with the account server. Treated as local-only.
- **A8:** one household per user is assumed.
- **A9:** it is unclear whether a Household plan passes to the new owner.
- **A10:** no expiries are given. Reset links last 60 min and invites 7 days. Session lifetime is open.

## Open questions (owner)
- What is the final price ($3 is a placeholder)? All copy here is published user text and needs a human.
- Is read-only access for extra members after a downgrade (A3) acceptable?
- How long should a session last, and should there be a "remember me" option?


## Navigation and confirmation (LEAD amendment after the QA walk, change 1)
- The account menu (the 'Account: <name>' button) offers, in this order: 'Plan and billing', 'Household', 'Reminders', 'Account settings', 'Sign out'. Each opens its page (/settings/plan, /settings/household, /settings/reminders, /settings/account). The menu works with keyboard (Enter/Space opens, Escape closes and returns focus to the button, Tab moves through the items).
- Every settings page has a link 'Back to the list' (to /app) as the first link after the h1.
- 'Make <name> owner' asks first, with the same alertdialog pattern as 'Remove <name>': 'Make <name> the owner? You will become a member and lose owner rights.' with the safe button 'Keep' first and 'Make <name> owner' second; Esc = Keep.
- The invite link field and the copy button use the full URL (origin of the page plus /join/<code>).
