# Pantry Timer change 2 (barcode scanner): UX

**AMEND 2026-12-01 (layout B, owner's choice at the design gate; decisions.md "Owner decision at the design gate").** What changed and why: (1) section order on `/app/scan` is now "Type the number" first, then "Or use the camera" (the owner chose "number first"); (2) the two h2s are renamed to match that order; (3) "below" becomes "above" in five camera messages, because the number field is now above them; (4) new Rule S1, the approved button fix: while "Check and add" is open, "Start camera" and "Look up" are outline buttons and "Add item" is the only filled one; (5) new Rule S2, found when looking at the B screens: on a narrow screen the camera preview is scrolled into view when it starts, because in B it begins low on the page; focus does not move; (6) DOM/tab order, journeys J24-J38 and checks AC-J24..AC-J38 updated to match, with new keyboard-order and button-role checks. Focus targets of every state are unchanged (they name controls, not positions). Every other string is verbatim. Changed strings are marked "CHANGED for B" in the copy table.

Sources: `changes/2/brief.md` (M1 to M7), `changes/2/decisions.md`, `spike.md`, `adr/0008-*.md`, change 1 `ux.md` (J1 to J23) and `design.md` (Rules 68, 73, 101, API table). Attended run; no gate has approved this copy. English only. Status is always shown in words.

**Carried forward from change 1, unchanged:** page frame (skip link, header, h1, footer, empty `role="status"`), field-error rules (error under the field, `aria-describedby` + `aria-invalid`, not a live region, focus to the first invalid field), name rules (trim, `maxlength="100"`, literal markup), base strings "Name", "Expiry date", "Add item", "Enter a name for the item.", "Choose an expiry date.", "Added <name>, <phrase>.", the J13 limit copy and suffixes, the read-only text, the offline banner, the Undo timer rules (Rule 73), 44x44 targets, 320 px reflow, light and dark, no other host. The four frozen modules (`src/dates.js`, `src/status.js`, `src/items.js`, `src/storage.js`) are not changed; the scan page uses them as they are.

**Changed from change 1:**
- `/app`: the "Add an item" form gains the link "Scan a barcode" after the form row. It is hidden whenever the read-only text replaces the form.
- New page `/app/scan`.
- Undo is also offered after an add made on the scan page (J36). The manual add on `/app` is unchanged (no Undo).

## Measure-to-journey table

| Measure | Journeys |
|---|---|
| M1 camera scan of a known product | J24, J26, J27, J29 |
| M2 keyboard-only typed number | J25, J29 |
| M3 failure states end in typing the name | J28, J30, J31, J32 |
| M4 own origin only, digits only | J38 |
| M5 camera off after read and on leave | J29, J37 |
| M6 limits, read-only, Undo as in change 1 | J34, J35, J36 |
| Duplicate warning | J33 |

## Screen: `/app/scan`

`<title>` "Scan a barcode · Pantry Timer". Outline and DOM order (layout B, "number first"; visual order equals DOM order, no CSS reordering):
1. h1 "Scan a barcode" (focused on arrival, `tabindex="-1"`), then the link "Back to the list" (first link after the h1, as on settings pages).
2. Intro `<p>`: "Scan a product's barcode or type its number. We fill in the name; you add the expiry date."
3. Plan counter `<p>` as on `/app` ("N of 30 items (Free plan)" / "N items (Household, up to 1,000)"), and the J13 warning from 25 items.
4. Section h2 "Type the number" (CHANGED for B: was 5th, "Or type the number"):
   - Field "Barcode number", `inputmode="numeric"`, `autocomplete="off"`, `maxlength="20"`, hint "The 8, 12 or 13 digits under the stripes. Spaces are fine." (always visible, in `aria-describedby`). It is the first focusable control after "Back to the list".
   - Button "Look up", full width of the column. Enter in the field submits.
5. Section h2 "Or use the camera" (CHANGED for B: was 4th, "Use the camera"):
   - Button "Start camera" (becomes "Stop camera" while on; same element, focus stays on it), full width of the column.
   - Privacy line, always visible: "The camera picture stays on this device. Only the barcode number is sent to Pantry Timer."
   - `<video muted playsinline aria-label="Camera preview">`, shown only while scanning, not focusable. A decorative aiming frame (`aria-hidden`); its moving line is off under `prefers-reduced-motion`.
   - Camera message `<p id="camera-msg">` for the states below.
6. Result `<p id="result">` with `aria-busy` while a lookup runs.
7. Section h2 "Check and add" (hidden until a lookup ends, any outcome):
   - Line "Barcode: <digits>".
   - Name (prefilled when found), duplicate note under it when it applies (J33), Expiry date, button "Add item", button "Cancel".
   - Form message area (`role="alert"`) for limit, read-only, save failed.
8. Undo toast right after the "Check and add" section in DOM order: "Added <name>." with the button "Undo".
9. Attribution `<p>`, always visible, last in main: "Product data from Open Food Facts".

**Tab order (Idle, focus starts on the h1):** "Back to the list", "Barcode number", "Look up", "Start camera", then the footer. With "Check and add" open: ... "Start camera", "Try the lookup again" (when shown), "Name", "Expiry date", "Add item", "Cancel", then "Undo" when the toast is shown, then the footer. Header controls come before the h1 in DOM and are reached with Shift+Tab.

**Rule S1, button roles (owner-approved button fix).** Two looks, both from Look 1 tokens, both at least 44x44 px, both with the same `:focus-visible` ring:
- Filled (primary): background `--biro`, text `--on-biro`.
- Outline (secondary): transparent background, 2 px border and text in `--biro`, same size and shape as filled.

| State | "Look up" | "Start camera" / "Stop camera" | "Add item" |
|---|---|---|---|
| "Check and add" hidden (Idle, camera states, field errors, Looking up) | filled | outline | not shown |
| "Check and add" open (Found, Unknown, Lookup failed, Rate limited, Duplicate, Limit hit on add, Undone) | outline | outline | filled, the only filled button on the page |

"Cancel" and "Try the lookup again" keep the change 1 quiet-button look (`.btn-quiet`). Only the look changes: element, accessible name, position, tab order and focus never change with Rule S1. When "Check and add" closes (Added, Cancel), "Look up" returns to filled.

**Rule S2, preview in view (new for B).** When the preview first shows (Scanning), if its bottom edge is below the viewport, the page scrolls the smallest amount that brings the whole preview into view (`scrollIntoView({block:"nearest"})`, instant under `prefers-reduced-motion`). Focus stays on "Stop camera". Not repeated while scanning; no other scrolling is added.

### States

| State | Trigger | Visible text (exact) | Announced (`role="status"` unless stated) | Focus |
|---|---|---|---|---|
| Idle | page open | intro, privacy line | nothing | h1 |
| Permission asked | "Start camera" pressed, browser prompt open | "Your browser is asking to use the camera. Choose Allow to scan." | nothing | stays on button |
| Decoder loading | no native `BarcodeDetector`, or it lacks `ean_13` | "Getting the scanner ready..." | nothing | stays |
| Scanning | stream and detector ready | button now "Stop camera"; preview shown and scrolled into view (Rule S2) | "Camera on. Point it at a barcode." | stays on "Stop camera" |
| Nothing read in 30 s | timer while scanning (camera keeps running) | "No barcode found yet. Move closer, add light, or type the number above." | same text, once | stays |
| Camera stopped by person | "Stop camera" | preview hidden, button "Start camera" | "Camera off." | stays on "Start camera" |
| Permission denied | `NotAllowedError` / `SecurityError` | "Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again." | same text | "Barcode number" |
| No camera | `navigator.mediaDevices` missing (shown at page load, button hidden), or `NotFoundError` / `OverconstrainedError` | "No camera found. Type the barcode number above." | on click only | "Barcode number" (on click only) |
| Camera busy | `NotReadableError`, `AbortError` | "The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above." | same text | "Barcode number" |
| Decoder failed | vendored file fails to load | "The scanner could not load. Type the barcode number above." | same text; camera stopped | "Barcode number" |
| Code read | first EAN-13 / EAN-8 / UPC-A with a valid check digit | camera stops; result "Looking up <digits>..." | nothing yet | unchanged |
| Looking up (typed) | "Look up" with a valid number | result "Looking up <digits>..." | nothing yet | unchanged |
| Found | lookup returns a non-empty name | result "Found: <name>. Check the name, then enter the expiry date."; Name filled; "Look up" and "Start camera" outline, "Add item" filled (Rule S1) | "Found <name>. Check the name, then enter the expiry date." (+ " It is already in your list." when J33 applies) | Expiry date |
| Unknown | 404, or name empty | "No product name found for <digits>. Type the name, then enter the expiry date." | same text | Name |
| Lookup failed / offline | upstream error or timeout, our 5xx, or no network | "Could not look up <digits> just now. Type the name, then enter the expiry date." + button "Try the lookup again" | same text | Name |
| Rate limited | 429 from our server | "Too many lookups in a short time. Type the name, or try the lookup again in 1 minute." ("Try the lookup again" not shown) | same text | Name |
| Our server down | network failure on any call | change 1 offline banner (`role="alert"`) plus the Lookup failed text; adding paused ("Adding is paused until the server is back.") | banner via `role="alert"` | Name |
| Duplicate | Name matches a list item (J33) | note under Name | in the Found announcement | as row above |
| Limit reached on open | Free and count >= 30 (or fair-use 1,000) | J13 message + link "Upgrade to Household"; both "Type the number" and "Or use the camera" sections hidden | nothing | h1 |
| Limit hit on add | 403 `limit_items` / `limit_fair_use` | J13 message in the form message area; nothing added | `role="alert"` | Name |
| Read-only on open | `readOnly` true | change 1 read-only text; typed, camera and check sections hidden | nothing | h1 |
| Read-only on add | 403 `read_only` | same text in the form message area; camera stopped; scan sections hidden | `role="alert"` | h1 |
| Added | 201 | toast "Added <name>." [Undo]; "Check and add" hidden and cleared; "Look up" filled again | "Added <name>, <phrase>.<limit suffix> Press Ctrl+Z to undo." | "Start camera" if the code came from the camera, else "Barcode number" (cleared) |
| Undone | Undo / Ctrl+Z | toast gone; "Check and add" shown again with the same Name and date | "Undone. <name> is not in your list." | Expiry date |
| Undo failed | DELETE fails | "Could not undo. <name> is still in your list. Remove it from the list instead." | `role="alert"` | "Back to the list" |
| Camera stopped on leave | tab hidden, `pagehide`, back/forward cache restore | on return: "The camera turned off when you left this page. Press Start camera to scan again." | nothing | unchanged |

## Journeys

Every journey starts at `/` and reaches pages by clicking: "Sign up" (or "Sign in"), then `/app`, then "Scan a barcode". The only URLs opened directly are `/` and links the person was given (outbox invite and reset links).

### J24 Reach the scan page
1. On `/app`, under the Add item row, the person clicks the link "Scan a barcode". `/app/scan` opens with focus on h1 "Scan a barcode".
2. "Back to the list" returns to `/app`.
3. Nothing starts on arrival: no camera prompt, no decoder download, no lookup.
4. From the focused h1, Tab reaches "Back to the list", then "Barcode number" (layout B: the number field is the first control of the page body), then "Look up", then "Start camera".

### J25 Typed number (the primary path in layout B; always available)
1. The person types into "Barcode number" (first section of the page, two Tabs from the h1) and presses Enter or "Look up".
2. Spaces and hyphens are removed first. Checks run in this order, in the browser and again on the server (400 with the same message), and the first failing one is shown under the field:
   - empty: "Enter the barcode number."
   - any character other than 0 to 9: "Use digits 0 to 9 only."
   - length not 8, 12 or 13: "A barcode number has 8, 12 or 13 digits. Yours has N."
   - GTIN check digit wrong (weights 3,1,3,... from the digit left of the check digit; check = (10 - sum mod 10) mod 10): "The last digit does not match the others. Check each digit and try again."
3. On an error: nothing is sent, the field gets `aria-invalid="true"`, its description is the hint plus the error, focus goes to the field. The error clears on the next successful Look up.
4. A valid number goes to the lookup (J29 to J32). The "Barcode:" line shows the digits as typed without spaces; the server normalises 12 digits to 13 for the lookup only.

### J26 Camera with the native detector
1. The person presses "Start camera" (in "Or use the camera", under the number section). The privacy line, right under the button, is visible before the prompt appears.
2. Permission asked state until the browser answers; then Scanning ("Camera on. Point it at a barcode."). The preview is scrolled into view if it is not (Rule S2); focus stays on "Stop camera".
3. Prefer the rear camera (`facingMode: "environment"`). Formats asked: `ean_13`, `ean_8`, `upc_a`. Codes failing the check digit are ignored and scanning continues.
4. On a valid read: all tracks stop, the preview hides, the button reads "Start camera", lookup begins (J29 to J32).

### J27 Camera with the vendored decoder
Same as J26, plus: when `BarcodeDetector` is absent or does not support `ean_13`, the decoder script and wasm are fetched from our own origin (never a CDN) on the first "Start camera" press, in parallel with the permission request. "Getting the scanner ready..." shows until both are ready. If loading fails: Decoder failed state; the camera is stopped.

### J28 Camera refused or missing
Permission denied, No camera, Camera busy and Decoder failed (state table) each show their text in the camera section, announce it, stop any stream, and move focus to "Barcode number", which in layout B is in the section above the message (hence "above" in the texts). "Start camera" stays available for another try (except No camera at page load, where it is hidden).

### J29 Found: confirm and add
1. Found state: "Check and add" appears below the result line with "Barcode: <digits>", Name filled with the product name (cut to 100 characters), focus on Expiry date. "Look up" and "Start camera" switch to outline so "Add item" is the only filled button (Rule S1).
2. The person can edit Name. They type a date and press "Add item". Empty Name or date give the base errors; nothing is added without a date.
3. Added state (J36 for Undo). The item appears on `/app` and for other members on their next poll, as a normal item ("Added by <name>"). No barcode is stored on the item.
4. "Cancel" hides and clears "Check and add", returns "Look up" to filled, and returns focus to "Start camera" or "Barcode number" (where the code came from).

### J30 Unknown product
404, or a found product with an empty name: Unknown state. Name is empty and focused; the person types it, then the date, then Add item. Nothing about the code is saved.

### J31 Lookup failed or offline
Timeout (about 3 s on the server), upstream error, our 5xx: Lookup failed state, focus Name, the person can type and add. "Try the lookup again" repeats the lookup for the same digits; if it then finds a name it fills Name only if Name is still empty, else it leaves the typed name and shows the Found line. If our server is unreachable, the change 1 offline banner also appears and adding waits for it.

### J32 Rate limited
429: Rate limited state, focus Name, typing and adding still work. After 1 minute the next scan or Look up works again; there is no countdown.

### J33 Duplicate already in the list
1. When Name is filled by a lookup, and on each edit of Name, it is compared with the list (trimmed, case-insensitive, via `normaliseName`).
2. On a match, under Name: "Already in your list: <name>, <phrase>. Adding it again makes a second entry." It is a hint (in Name's `aria-describedby`), not an error, and does not block Add item.
3. The Found announcement gets the suffix " It is already in your list."

### J34 Plan item limit (Free 30)
1. The counter and the 25-item warning show as on `/app`.
2. At 30 on open: Limit reached on open. "Scan a barcode" on `/app` stays visible; the scan page explains.
3. If another member fills the list while this person is checking a result: Limit hit on add, focus Name, nothing added (server 403 `limit_items`). Same for the 1,000 fair-use cap with its change 1 text.
4. An add that takes the count to 25 or more appends the J13 suffix before " Press Ctrl+Z to undo."

### J35 Read-only member after a downgrade
1. On `/app` the read-only text replaces the form, so "Scan a barcode" is not shown.
2. A member already on the scan page when the household drops to Free: pressing Add item gives Read-only on add; the camera stops. Reloading the page gives Read-only on open.
3. The server refuses the lookup itself for a read-only member with 403 `read_only` (lookups exist only to add).

### J36 Undo after a scanned add
1. Reuses change 1 Rule 73 timing: 20 s, restarted by any `keydown` or `pointermove`, paused while the toast has focus or hover, Ctrl+Z / Cmd+Z only when focus is not in a text field. The toast sits after "Check and add" so the next Tab after it reaches "Undo".
2. Difference from remove-Undo: the item is saved at once (POST on Add item). Undo sends DELETE for that item id right away.
3. Undone state: the form comes back filled so a wrong date can be fixed; focus on Expiry date.
4. Window ends: toast goes, nothing is sent. A second add replaces the toast; the earlier item stays. Leaving the page ends the offer; the item stays.

### J37 Camera stops when leaving
All tracks are stopped (`track.stop()`) and the preview cleared on: a valid read, "Stop camera", any error, Added, `visibilitychange` to hidden, `pagehide`, and clicking any link. On `pageshow` from the back/forward cache or on becoming visible again, the camera is not restarted; the "camera turned off" line shows.

### J38 Privacy, own origin, attribution
- The only scan data sent is the barcode digits in the lookup request. No image, canvas, blob or frame is ever sent.
- The browser talks only to our server; the wasm comes from our origin with `application/wasm`.
- The attribution line is on the scan page at all times.

## New copy needing owner approval

**Changed for layout B (before -> after).** Six rows change; the other 24 rows are verbatim as first written.
- Row 4, first h2: "Use the camera" -> "Type the number" is now the first h2; second h2: "Or type the number" -> "Or use the camera" (order now: Type the number / Or use the camera / Check and add).
- Row 11: "...or type the number below." -> "...or type the number above."
- Row 13: "Type the barcode number below, or allow..." -> "Type the barcode number above, or allow..."
- Row 14: "No camera found. Type the barcode number below." -> "...above."
- Row 15: "...or type the barcode number below." -> "...above."
- Row 16: "The scanner could not load. Type the barcode number below." -> "...above."

Not changed but worth a look: row 3 (intro) still says "Scan ... or type its number", camera first in words while the page puts typing first. Kept verbatim; the owner may swap it.

| # | Where | Text |
|---|---|---|
| 1 | `/app` link | Scan a barcode |
| 2 | `<title>` / h1 | Scan a barcode · Pantry Timer / Scan a barcode |
| 3 | Intro | Scan a product's barcode or type its number. We fill in the name; you add the expiry date. |
| 4 | h2s (CHANGED for B) | Type the number / Or use the camera / Check and add |
| 5 | Buttons | Start camera / Stop camera / Look up / Try the lookup again / Cancel |
| 6 | Privacy line | The camera picture stays on this device. Only the barcode number is sent to Pantry Timer. |
| 7 | Video label | Camera preview |
| 8 | Permission asked | Your browser is asking to use the camera. Choose Allow to scan. |
| 9 | Decoder loading | Getting the scanner ready... |
| 10 | Scanning | Camera on. Point it at a barcode. |
| 11 | Nothing read (CHANGED for B) | No barcode found yet. Move closer, add light, or type the number above. |
| 12 | Stopped | Camera off. |
| 13 | Denied (CHANGED for B) | Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again. |
| 14 | No camera (CHANGED for B) | No camera found. Type the barcode number above. |
| 15 | Camera busy (CHANGED for B) | The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above. |
| 16 | Decoder failed (CHANGED for B) | The scanner could not load. Type the barcode number above. |
| 17 | Field label / hint | Barcode number / The 8, 12 or 13 digits under the stripes. Spaces are fine. |
| 18 | Field errors | Enter the barcode number. / Use digits 0 to 9 only. / A barcode number has 8, 12 or 13 digits. Yours has N. / The last digit does not match the others. Check each digit and try again. |
| 19 | Looking up | Looking up <digits>... |
| 20 | Barcode line | Barcode: <digits> |
| 21 | Found (visible / announced) | Found: <name>. Check the name, then enter the expiry date. / Found <name>. Check the name, then enter the expiry date. |
| 22 | Unknown | No product name found for <digits>. Type the name, then enter the expiry date. |
| 23 | Lookup failed | Could not look up <digits> just now. Type the name, then enter the expiry date. |
| 24 | Rate limited | Too many lookups in a short time. Type the name, or try the lookup again in 1 minute. |
| 25 | Duplicate note / suffix | Already in your list: <name>, <phrase>. Adding it again makes a second entry. / " It is already in your list." |
| 26 | Added toast / announcement | Added <name>. [Undo] / Added <name>, <phrase>.<limit suffix> Press Ctrl+Z to undo. |
| 27 | Undone | Undone. <name> is not in your list. |
| 28 | Undo failed | Could not undo. <name> is still in your list. Remove it from the list instead. |
| 29 | Camera off on return | The camera turned off when you left this page. Press Start camera to scan again. |
| 30 | Attribution | Product data from Open Food Facts |

Reused unchanged: "Back to the list", "Name", "Expiry date", "Add item", "Undo", the base field errors, J13 limit and suffix texts, "Upgrade to Household", the read-only text, the offline banner and "Adding is paused until the server is back.".

## Accessibility (self-review against change 1 rules)
- **The typed path is first (layout B):** it is the first section of the page, before the camera, needs no permission, and reaches every outcome the camera reaches. Every camera failure moves focus to it; the failure text says "above" because the field is above the camera message.
- **The camera stays easy to find:** "Start camera" is a full-width outline button directly under the number section, on the first phone screen (375x812) in Idle; the preview is scrolled into view when it starts (Rule S2).
- **One primary action:** Rule S1. Look alone changes; names, order and focus do not, so screen-reader and keyboard users get the same page.
- **Live region:** one announcement per lookup (the outcome), never the "Looking up" step; camera start, stop and nothing-read announced once each. Errors that need action now (limit, read-only, undo failed, server down) use `role="alert"`. Field errors are not live; focus carries them.
- **Focus:** never moved by the camera itself; only after the person's action resolves (prompt answered, lookup finished, add, undo). Button text swaps "Start camera"/"Stop camera" in place so focus is not lost.
- **No time pressure:** scanning never times out; the 30 s line is a hint. Undo follows Rule 73 pauses.
- **Video:** labelled, not focusable, no audio. Nothing is conveyed only by the preview; the read code is shown as text.
- **Words, not colour:** every state has text; the aiming frame is decorative.
- **Targets and reflow:** buttons and the field 44x44; the preview is `max-width:100%` and fits at 320 px.
- **Contrast:** outline buttons keep text and border in `--biro` on the page colour (mock: 7.43:1 light, 8.97:1 dark), above 4.5:1 for text and 3:1 for the border.
- **Reduced motion:** no animated scan line.

## UI acceptance checks

**Setup (adds to change 1 setup):**
- The server's product lookup points at a local fixture server (test-only setting; name chosen by the architect). Fixture answers by 13-digit code:

| Code | Fixture answer | Expected state |
|---|---|---|
| 5449000000996 | 200, status 1, "Coca-Cola Original" | Found |
| 96385074 (EAN-8) | 200, "Mints" | Found |
| 0737628064502 | 200, "Peanut noodles" (fixture fails the check if asked for 737628064502) | Found |
| 8000000000002 | 404, status 0 | Unknown |
| 4000000000006 | 200, status 1, `product_name: ""` | Unknown |
| 5000000000012 | 500 | Lookup failed |
| 5000000000029 | answers after 5 s | Lookup failed (server timeout) |

- Helpers (init scripts, no app hooks):
  - `fakeCamera(page, png)`: replaces `getUserMedia` with a `canvas.captureStream()` that draws the barcode image; pushes each track to `window.__tracks`.
  - `denyCamera(page)` / `busyCamera(page)` / `noCameraDevice(page)`: `getUserMedia` rejects with `NotAllowedError` / `NotReadableError` / `NotFoundError`. `noMediaDevices(page)` deletes `navigator.mediaDevices`.
  - `nativeDetector(page, value)`: defines `window.BarcodeDetector` with `getSupportedFormats()` = `['ean_13','ean_8','upc_a']` and `detect()` resolving `[{rawValue:value, format:'ean_13'}]`.
  - Chromium on Linux has no native detector, so without `nativeDetector` the vendored decoder is used.
  - `toScan()`: on `/app` click link "Scan a barcode"; expect `/app/scan` and h1 "Scan a barcode" focused.
  - `allStopped()`: every track in `window.__tracks` has `readyState === 'ended'`.
- Every check records requests (AC-J38).

**AC-J24** Sign up. On `/app` expect link "Scan a barcode" after "Add item". Run `toScan()`. Expect "Back to the list" as the first link after h1, "Product data from Open Food Facts", the privacy line, and no request for a `.wasm` file and no `getUserMedia` call. Layout B order: heading "Type the number" comes before heading "Or use the camera" in DOM order (compare `getByRole('heading',{name:'Type the number'})` and `getByRole('heading',{name:'Or use the camera'})` positions), and the textbox "Barcode number" comes before the button "Start camera". Keyboard order: from the focused h1, Tab -> link "Back to the list", Tab -> textbox "Barcode number", Tab -> button "Look up", Tab -> button "Start camera". Button roles in Idle (Rule S1): "Look up" has a non-transparent background equal to `--biro`; "Start camera" has a transparent background and a border of at least 2 px.

**AC-J25 (typed, keyboard only)** `toScan()`. Press Tab twice (focus on "Back to the list", then on "Barcode number"; never using the mouse).
1. Press Enter empty: "Enter the barcode number.", field focused, `aria-invalid="true"`, description contains the hint and the error, no lookup request.
2. "54490000009a6": "Use digits 0 to 9 only." "1234567": "A barcode number has 8, 12 or 13 digits. Yours has 7." "5449000000997": "The last digit does not match the others. Check each digit and try again."
3. "5 449000 000996", Enter: one lookup request whose only scan data is "5449000000996"; then Found, Name "Coca-Cola Original", focus on Expiry date, status "Found Coca-Cola Original. Check the name, then enter the expiry date."
4. Type +3, press Enter: status "Added Coca-Cola Original, 3 days left. Press Ctrl+Z to undo.", focus on "Barcode number" (empty). Click "Back to the list": listitem "Coca-Cola Original" with "3 days left".
5. "737628064502": fixture asked for 0737628064502; Name "Peanut noodles"; "Barcode: 737628064502". "96385074": Name "Mints".

**AC-J26 (native detector)** `nativeDetector(page,'5449000000996')`, `fakeCamera`. `toScan()`, click "Start camera". Expect status "Camera on. Point it at a barcode." then Found, `allStopped()`, button "Start camera", no `.wasm` request.

**AC-J27 (vendored decoder)** `fakeCamera` with the 5449000000996 image, no native detector. Hold the `.wasm` route: expect "Getting the scanner ready...". Release: expect the `.wasm` from the server origin with `content-type: application/wasm`, then Found and `allStopped()`. Separately, abort the `.wasm` route: expect "The scanner could not load. Type the barcode number above." and focus on "Barcode number".

**AC-J28** For each of `denyCamera`, `noCameraDevice`, `busyCamera`: `toScan()`, click "Start camera"; expect the state's exact text visible and in `role=status` (each ends with "above" where it names the number, e.g. "Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again."), focus on "Barcode number", the textbox's top edge above the message's top edge (`boundingBox().y`), and the typed path (AC-J25.3) still works. With `noMediaDevices`: no "Start camera" button and "No camera found. Type the barcode number above." visible on arrival. Rule S2: at 375x812 with `fakeCamera`, click "Start camera"; once "Stop camera" shows, the element with label "Camera preview" lies fully inside the viewport and focus is still on "Stop camera". With `fakeCamera` on a blank image: `page.clock.runFor(30000)`; expect "No barcode found yet..." once, camera still on; click "Stop camera"; expect "Camera off." and `allStopped()`.

**AC-J29** Typed 5449000000996, Found. Rule S1: among the buttons inside `main`, exactly one has a non-transparent background, and it is "Add item"; "Look up" and "Start camera" have transparent backgrounds and keep their accessible names; focus is on "Expiry date". Shift+Tab from "Name" reaches "Start camera" (or "Try the lookup again" when shown). Change Name to "Cola", press "Add item" with no date: "Choose an expiry date.", nothing added. Set +3, Add: listitem "Cola". Again with 5449000000996, click "Cancel": "Check and add" hidden, focus on "Barcode number", "Look up" filled again.

**AC-J30** Typed 8000000000002: "No product name found for 8000000000002. Type the name, then enter the expiry date.", focus Name (empty). Same for 4000000000006. Type "Beans", +4, Add: listitem "Beans".

**AC-J31** Typed 5000000000012: "Could not look up 5000000000012 just now..." and "Try the lookup again", focus Name, "Add item" the only filled button (Rule S1). 5000000000029: the same text within 5 s of pressing Look up. With `page.route('/api/**', r => r.abort())`: the offline banner `role=alert` and the failed text.

**AC-J32** Make lookups until the server answers 429 (limit read from server config). Expect "Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.", no "Try the lookup again", focus Name, and adding a typed name with a date works.

**AC-J33** Add "Coca-Cola Original" +3 on `/app`. `toScan()`, typed 5449000000996. Expect status ending " It is already in your list.", Name's description containing "Already in your list: Coca-Cola Original, 3 days left.", Name not `aria-invalid`. Add with +7: two listitems "Coca-Cola Original".

**AC-J34** Seed 29 items. `toScan()`; expect "29 of 30 items (Free plan)". Typed 5449000000996, +3, Add: status contains "You have reached 30 of 30." and ends "Press Ctrl+Z to undo." Click "Back to the list", then "Scan a barcode": expect the J13 message, link "Upgrade to Household", no "Start camera", no "Barcode number". Separately at 29: open a result, add one item through the API as another request, then click Add item: J13 message in `role=alert`, still 30 items, focus Name.

**AC-J35** Ana upgrades and invites Sam (change 1 AC-J14, AC-J10, by clicking). Sam: `toScan()`, typed 5449000000996, Found. Ana: cancel plan, click "Advance clock to plan end" on `/dev/outbox`. Sam: +3, Add: expect "You can view this list. Only the owner can add while the household is on Free." in `role=alert`, `allStopped()`, nothing added. Sam reloads: same text, no "Start camera". Sam clicks "Back to the list": no link "Scan a barcode". A direct lookup request as Sam returns 403 `read_only`.

**AC-J36** Typed 5449000000996, +3, Add. Expect toast "Added Coca-Cola Original." with "Undo", and "Undo" next after the "Check and add" section in DOM order. Focus a button, press Control+Z: one DELETE for the new id, status "Undone. Coca-Cola Original is not in your list.", form shown with Name and +3, focus Expiry date, "Add item" the only filled button (Rule S1). Add again; focus "Barcode number"; press Control+Z: nothing happens. `runFor(20000)` with focus on `body`: toast gone, no DELETE, the item is on `/app`. Make the DELETE fail (`page.route` 500): "Could not undo. Coca-Cola Original is still in your list. Remove it from the list instead." in `role=alert`.

**AC-J37** `fakeCamera` (blank image), "Start camera". (a) Click "Back to the list": `allStopped()` (read before navigation via `pagehide` listener in the init script). (b) Again, then `page.evaluate` to dispatch `visibilitychange` with `document.visibilityState` hidden (or open a new page and bring it to front): `allStopped()`; back to the scan page: "The camera turned off when you left this page. Press Start camera to scan again." and no new `getUserMedia` call.

**AC-J38** Install the change 1 own-origin route guard. Run AC-J25, J26, J27, J29. Expect every request origin to be the server; every request made on `/app/scan` to have no body larger than 1 KiB and no `image/*`, `multipart/*` or `application/octet-stream` content type; the lookup request to contain the digits and nothing else derived from the camera. Run axe (`wcag2a`, `wcag2aa`, `wcag22aa`) on `/app/scan` in light and dark in these states: Idle, Scanning, Denied, Found with duplicate note, field error, Undo toast, Limit reached on open; zero violations. At 320x640 and 375x812: `scrollWidth <= innerWidth` in Idle and Found, and at 375x812 in Idle the button "Start camera" is fully inside the first viewport without scrolling.

## Ambiguities
- **B1:** the spike's "valid code, no such product" 8000000000003 fails the GTIN check digit, so the browser rejects it before any lookup. Fixtures use 8000000000002 (valid) instead.
- **B2:** "auto add" is read as auto-fill of the name; adding still needs a date and a press (owner decision 2).
- **B3:** Undo after add is a new direction (change 1 Undo was for remove). Chosen: POST at once, Undo sends DELETE, scan page only.
- **B4:** duplicate is matched by name because items do not store barcodes (out of scope).

## Open questions
1. Approve all 30 strings above, and whether "Open Food Facts" in the attribution is a link (default: plain text, so no off-site link).
2. Undo after add: scan page only (default) or every add, including `/app`?
3. Duplicate by name (default) or by barcode (needs a stored barcode per item)?
4. Spaces and hyphens in the typed number are removed silently (default). Is that acceptable against "digits only"?
5. UPC-E (8-digit compressed UPC) is not supported; EAN-8 is. Add UPC-E?
6. Names longer than 100 characters are cut to 100. Include the brand in the name?
7. After an add, stay on the scan page (default) or return to `/app`?
8. Rate-limit numbers (brief default: 20 lookups per user per minute; 1 upstream request per second).
9. Should "Scan a barcode" on `/app` be hidden when the Free list is full (default: shown; the scan page explains)?
10. Phones cannot reach a 127.0.0.1 server and need HTTPS for the camera: accept webcam-only testing for this change?
11. (B) "Camera on. Point it at a barcode." is announced only (as specified). Should it also be visible text under the preview? The earlier mocks showed it; the B mock follows this spec and does not.
12. (B) The intro (row 3) still names scanning before typing. Keep verbatim (default) or reword to match the order?
13. (B, not verifiable here) On a phone, moving focus to "Barcode number" after a camera failure may open the on-screen keyboard and hide the camera message under it. The message is also announced, and the field is where the person needs to be. Needs a check on a real phone once hosting with HTTPS exists.
