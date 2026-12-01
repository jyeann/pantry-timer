# Pantry Timer: UX

Source: `brief.md` in this folder (SC1 to SC12). One screen only. English only. Words carry every status; colour is decoration and never the only signal.

## SC to journey map

| SC | Journey |
|---|---|
| SC1 | J1 First visit |
| SC2 | J2 Add an item |
| SC3 | J3 Sorted list |
| SC4 | J4 Time left in words |
| SC5 | J5 Expired items |
| SC6 | J6 Eat first marker |
| SC7 | J7 Remove an item |
| SC8 | J8 Missing name or date |
| SC9 | J9 List survives reload |
| SC10 | J10 No network after load |
| SC11 | J11 Phone width and keyboard only |
| SC12 | J1 First visit (storage note), J9 |

## Journeys

Day counts are whole calendar days in the user's local time zone: `days = expiryDate - today`. "Eat first" applies when `days <= 3` (this includes today and every expired item).

### J1 First visit (SC1, SC12)
1. Person opens the page with no saved data.
2. They see the heading "Pantry Timer", the add form (Name, Expiry date, Add item button), the empty-state message, and the storage note under the list.
3. No login, sign-up, cookie banner or dialog appears. Focus starts at the top of the document; the first Tab lands on the Name field.
4. They know it is ready because the empty message tells them what to do.

### J2 Add an item (SC2)
1. Person types "Milk" in Name, picks a date in Expiry date.
2. They press "Add item" or Enter in either field.
3. The item appears in the list in its sorted position showing name, the date in their locale, the time-left words, and markers if any.
4. Both fields are cleared: the Name field is emptied and receives focus, and the Expiry date field is also emptied, so the next item needs a date chosen.
5. The status region announces "Added Milk, 3 days left." They know it worked from the new row and the announcement.

### J3 Sorted list (SC3)
1. Person adds "Rice" (+10 days), then "Bread" (+1 day), then "Eggs" (+5 days).
2. The list always shows Bread, Eggs, Rice. Items with the same date keep the order they were added.

### J4 Time left in words (SC4)
Each row shows one phrase:
- days = 0: "expires today"
- days = 1: "1 day left"
- days > 1: "N days left"
- days = -1: "expired 1 day ago"
- days < -1: "expired N days ago"

### J5 Expired items (SC5)
1. A list contains an item dated 2 days ago and items in the future.
2. The expired item is at the top, with a text label "Expired" next to the name and the phrase "expired 2 days ago". It also has "Eat first".

### J6 Eat first marker (SC6)
1. Items with days from -infinity to 3 show a text label "Eat first".
2. Items with 4 or more days show no marker.

### J7 Remove an item (SC7)
1. Each row has a button with visible text "Remove" and accessible name "Remove <item name>".
2. Person activates it (click, or Enter/Space when focused). The row disappears at once; no confirmation dialog.
3. The status region text is set to "Removed <name>." first; then focus moves to the Remove button of the next row, or the previous row if it was last, or the Name field if the list is now empty.
4. When the last item goes, the empty-state message returns.
5. Note: whether "Removed <name>." is actually heard after the focus move is a manual check with NVDA and VoiceOver, not part of the automated checks.

### J8 Missing name or date (SC8)
1. Person submits with an empty (or whitespace-only) name and/or no date.
2. Nothing is added. Directly under each missing field its error text appears (see Copy), with text contrast of at least 4.5:1. A red border may be added but never on its own: the error text is always shown. Each error is linked to its field by `aria-describedby`, and the field gets `aria-invalid="true"`.
3. Errors are not a live region. Focus moves to the first invalid field, and the screen reader reads the error text through `aria-describedby`.
4. Each error disappears when the person types a value into that field or the form is submitted successfully. When an error clears, the field's `aria-invalid` is removed and the error's id is removed from its `aria-describedby`.

### J9 List survives reload (SC9, SC12)
1. Person adds items, then reloads or closes and reopens the tab.
2. The same items show in the same order; time-left words are recalculated for today.
3. The storage note stays visible so they know where the data lives.

### J10 No network after load (SC10)
1. After the page has loaded, adding, removing and reloading make no request to any host other than the page reload itself (see Open questions). No fonts, icons or analytics from other hosts are ever fetched.

### J11 Phone width and keyboard only (SC11)
1. At 375 px wide (and down to 320 px) the form stacks vertically (Name, Expiry date, Add item full width) and list rows wrap; no horizontal scrolling.
2. Using only Tab, Shift+Tab, Enter and Space, the person can add an item, remove an item and read every status.

## Screens and states

The page is `<html lang="en">`. One screen, top to bottom:
1. Header: `h1` "Pantry Timer", tagline.
2. Add form (`form`, labelled by `h2` "Add an item"): Name text input, Expiry date input (`type="date"`), Add item button, field error slots directly under each field.
3. List region (`h2` "What to eat first"): `ul` of items, or empty message.
4. Storage note (`p` below the list, always visible).
5. Status region (`role="status"`, visually hidden) for add/remove announcements. It is present and empty in the initial HTML; text is only set after load. Each new message replaces the previous one.

Each list item (`li`) contains, in reading order: name, markers ("Expired", "Eat first" as text badges, each in its own element), time-left phrase, date ("Expiry date: <locale date>"), Remove button.

| State | What the person sees |
|---|---|
| Empty | Form, empty message "Nothing here yet. Add an item above with its expiry date to see what to eat first.", storage note. No `ul` rendered (or empty `ul` hidden). |
| One item | One row; empty message hidden with the `hidden` attribute, so it is removed from the accessibility tree. |
| Many | Rows sorted by date, soonest first, ties by add order. Page grows vertically; no inner scroll box. |
| Expired present | Expired rows at the top with "Expired" and "Eat first" badges and "expired N days ago". |
| Validation error | Error text directly under each missing field; nothing added; previously typed values kept. |
| Loading | No visible loading state: the list is read synchronously from local storage before first paint. |
| Long name | Name wraps (`overflow-wrap: anywhere`); never truncated, never widens the page. Max length 100 characters (`maxlength="100"`). |
| Markup in name | Shown literally as text (e.g. `<b>x</b>` appears with the angle brackets). Never interpreted as HTML. |
| Saved data unreadable | Treated as empty: empty message shows, and "Your saved list could not be read, so it starts empty." is injected into the status region after load, and the same sentence is also shown as visible text in `p#unreadable` (placed above the empty message, present and hidden in the initial HTML, shown at start when data is unreadable, hidden again after the next successful add). Page does not crash. |
| Storage unavailable (e.g. blocked) | Items can be added for this visit; note changes to "This browser is not letting the page save. Your list will be lost when you close this tab." |

## Copy

| Element | Text |
|---|---|
| Page title (`<title>`) | Pantry Timer |
| `h1` | Pantry Timer |
| Tagline | See what to eat first, before it goes off. |
| Form heading | Add an item |
| Name label | Name |
| Name placeholder | e.g. Milk |
| Date label | Expiry date |
| Add button | Add item |
| List heading | What to eat first |
| Empty message | Nothing here yet. Add an item above with its expiry date to see what to eat first. |
| Badge, expired | Expired |
| Badge, eat first | Eat first |
| Time left | expires today / 1 day left / N days left / expired 1 day ago / expired N days ago |
| Date line | Expiry date: <date in user locale> |
| Remove button | Remove (accessible name: "Remove <name>") |
| Name error | Enter a name for the item. |
| Date error | Choose an expiry date. |
| Announce add | Added <name>, <time-left phrase>. |
| Announce remove | Removed <name>. |
| Storage note | Your list is saved only in this browser on this device. Clearing your browser data deletes it. |
| Storage blocked note | This browser is not letting the page save. Your list will be lost when you close this tab. |
| Unreadable data | Your saved list could not be read, so it starts empty. |

## Accessibility and responsive rules

- `<html lang="en">`.
- Every input has a visible `<label for>`. The Remove button's accessible name includes the item name.
- Tab order: Name, Expiry date, Add item, then each row's Remove button top to bottom. No positive `tabindex`.
- Enter in Name or Expiry date submits the form (native form submit).
- Focus after add: Name field. After remove: see J7. After failed submit: first invalid field.
- Status region: present and empty in the initial HTML; text set after load; each message replaces the previous. Field errors are not in a live region; they are read via `aria-describedby`.
- Status is in words ("Expired", "Eat first", time-left phrase). Colour or icons may add emphasis only. Badges and error text have text contrast of at least 4.5:1 in both light and dark (`prefers-color-scheme`); non-text borders at least 3:1. An error is never shown by a red border alone.
- Visible focus ring on every control, at least 3:1 against its background. No sticky or fixed element may cover a focused control.
- Hidden content (empty message when items exist) uses the `hidden` attribute.
- The list is a real `ul`; each row is one `li` so screen readers announce the count.
- Respect `prefers-reduced-motion`: no animation on add/remove when set.
- Reflow from 320 px wide and up (designed for 375 to 390 px): single column, form controls full width, base text at least 16 px (prevents iOS zoom on focus), `document.documentElement.scrollWidth <= window.innerWidth`.
- Touch targets at least 44 by 44 px at every width, never below 24 by 24 px.
- Text spacing: with line-height 1.5, paragraph spacing 2x font size, letter-spacing 0.12em and word-spacing 0.16em, no text is clipped and there is no horizontal scroll.
- No external fonts, icons or scripts (supports SC10).

## UI acceptance checks

Setup for every check: fresh browser context (empty local storage), viewport 1280x800 unless stated, locale `en-US`, time zone fixed (e.g. `Europe/London`), and the clock fixed to a known date (Playwright `page.clock.setFixedTime`, e.g. 2026-06-15 12:00 local). "+N" means a date N days from that fixed date, entered in the Expiry date field as `YYYY-MM-DD`. Selectors use roles and visible text; `getByRole('listitem')` is scoped to the list under heading "What to eat first". Badge checks ("Expired", "Eat first") match an element inside the row's listitem by exact, case-sensitive text (e.g. `row.getByText('Expired', { exact: true })`), so the phrase "expired 2 days ago" never satisfies a badge check.

Helper "add(name, +N)": fill label "Name" with name, fill label "Expiry date" with date, click button "Add item".

### AC-J1 First visit (SC1, SC12)
1. Go to the page.
2. Expect heading level 1 "Pantry Timer".
3. Expect text "Nothing here yet. Add an item above with its expiry date to see what to eat first."
4. Expect textbox labelled "Name", field labelled "Expiry date", button "Add item" visible.
5. Expect no element with role `dialog`, and no visible text matching /log in|sign in|sign up|cookie/i.
6. Expect text "Your list is saved only in this browser on this device. Clearing your browser data deletes it."
7. Press Tab once. Expect field "Name" focused.

### AC-J2 Add an item (SC2)
1. add("Milk", +3).
2. Expect one listitem containing "Milk", "3 days left", and "Expiry date: " followed by the locale date for +3 (e.g. "6/18/2026" in en-US).
3. Expect field "Name" to have value "" and to be focused.
4. Expect field "Expiry date" to have value "".
5. Expect the empty message to be hidden.
6. Expect `role=status` to contain "Added Milk, 3 days left."
7. Fill Name "Rice", fill date +10, press Enter in the date field. Expect a listitem containing "Rice" (Enter works).

### AC-J3 Sorted list (SC3)
1. add("Rice", +10), add("Bread", +1), add("Eggs", +5).
2. Expect listitems in order with names: Bread, Eggs, Rice.

### AC-J4 Time left in words (SC4)
1. add("A", 0), add("B", +1), add("C", +4), add("D", -2).
2. Expect listitem with "A" contains "expires today"; "B" contains "1 day left"; "C" contains "4 days left"; "D" contains "expired 2 days ago".
3. add("E", -1). Expect listitem "E" contains "expired 1 day ago".

### AC-J5 Expired items (SC5)
1. add("Yogurt", +6), add("Cheese", +2), add("Ham", -2).
2. Expect first listitem contains "Ham" and an element inside it with exact, case-sensitive text "Expired".
3. Expect listitems "Cheese" and "Yogurt" contain no element with exact text "Expired".

### AC-J6 Eat first marker (SC6)
1. add("Ham", -2), add("Soup", 0), add("Beans", +3), add("Oats", +4), add("Pasta", +30).
2. Expect listitems "Ham", "Soup", "Beans" each contain an element with exact, case-sensitive text "Eat first".
3. Expect listitems "Oats" and "Pasta" contain no element with exact text "Eat first".

### AC-J7 Remove an item (SC7)
1. add("Milk", +3), add("Bread", +1).
2. Click button "Remove Bread". Expect no listitem containing "Bread"; one listitem "Milk" remains. Expect `role=status` contains "Removed Bread."
3. Expect button "Remove Milk" is focused.
4. Click button "Remove Milk". Expect no listitems and the text "Nothing here yet. Add an item above with its expiry date to see what to eat first." visible. Expect field "Name" focused.
5. add("A", +1), add("B", +2), add("C", +3). Click "Remove C" (last row). Expect button "Remove B" focused.
6. Click "Remove A" (first row). Expect button "Remove B" (the next row) focused.
7. Manual, not automated: with NVDA and VoiceOver, confirm "Removed <name>." is heard after a removal.

### AC-J8 Missing name or date (SC8)
1. Click "Add item" with both fields empty. Expect "Enter a name for the item." and "Choose an expiry date." visible, each directly under its field; zero listitems; field "Name" focused and `aria-invalid="true"`.
2. Expect the accessible description of field "Name" to be "Enter a name for the item." and of field "Expiry date" to be "Choose an expiry date." (via `aria-describedby`). Expect neither error element to be inside a live region (`aria-live` or `role=alert`/`status`).
3. Fill Name "Milk", leave date empty, click "Add item". Expect "Choose an expiry date." visible, "Enter a name for the item." not visible, zero listitems, Name still "Milk". Expect field "Name" has no `aria-invalid` and its `aria-describedby` does not reference the name error id.
4. Clear Name, fill Name "   " (spaces), fill date +3, click "Add item". Expect "Enter a name for the item." visible, zero listitems.
5. Fill Name "Milk", click "Add item". Expect both errors hidden, neither field has `aria-invalid`, neither `aria-describedby` references an error id, and one listitem "Milk".

### AC-J9 List survives reload (SC9, SC12)
1. add("Rice", +10), add("Bread", +1), add("Eggs", +5).
2. Reload the page. Expect listitem names in order Bread, Eggs, Rice, with "1 day left", "5 days left", "10 days left".
3. Close the page, open a new page in the same context, go to the URL. Expect the same three items in the same order.
4. Expect the storage note text from AC-J1 visible.

### AC-J10 No network after load (SC10)
1. Go to the page and wait for load. Then start recording `page.on('request')`.
2. add("Milk", +3), add("Ham", -1), click "Remove Ham", reload.
3. Expect zero recorded requests to any origin other than the page's own origin, and zero requests of type `xhr`, `fetch`, `websocket`, `beacon` or `eventsource` to any origin. This check uses the lenient reading: document and static asset requests from the reload to the page's own origin are allowed. The strict reading (no request at all on reload) is listed under Open questions below.

### AC-J11 Phone width and keyboard only (SC11)
1. Set viewport 375x812. Go to the page.
2. add("A very long item name that keeps going and going without stopping for quite a while", +2).
3. Expect `document.documentElement.scrollWidth <= 375`.
4. Repeat steps 1 to 3 at viewport 320x640; expect `scrollWidth <= 320`.
5. Text spacing: inject CSS `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }`. Expect no horizontal scroll and no element whose `scrollHeight > clientHeight` or `scrollWidth > clientWidth` with `overflow: hidden` (no clipped text).
6. Expect the bounding box of button "Add item" and of each "Remove ..." button to be at least 44 by 44 px.
7. Keyboard only: press Tab until "Name" is focused; type "Milk"; Tab to "Expiry date"; type the date; press Enter. Expect a listitem "Milk".
8. Press Tab through every control. For each focused control expect its bounding box to be inside the viewport, not covered by another element at its centre (`elementFromPoint`), and its computed `outline-style` not `none`.
9. Press Tab until button "Remove Milk" is focused; press Enter. Expect no listitem "Milk".
10. Run axe with tags `wcag2a`, `wcag2aa`, `wcag22aa`: expect zero violations. Repeat with `colorScheme: 'dark'`. Repeat in the validation-error state (click "Add item" with empty fields) and with an "Expired" badge visible (add("Ham", -2)).
11. add("<b>x</b>", +5). Expect a listitem whose text contains the literal "<b>x</b>" and no `b` element inside the list.

## Open questions

- Should SC10 be read strictly (no requests at all on reload)? If yes, offline support has to come forward from "Later".
- Remove has no confirmation and no undo. Is that acceptable for the MVP, given the data-loss risk the brief already names?
- I set a 100-character name limit; it isn't in the brief.
- The copy is new user-facing text. Under the merge rules, publishing it needs a human to approve it.
- Owner decision: announce position in list? (for example, after an add, saying where the item landed). Not applied because it adds copy the brief did not ask for.
