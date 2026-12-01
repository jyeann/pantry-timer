# Change 2: the new "Scan a barcode" page. Final design for your approval (layout B)

Status: waiting for you. Nothing here is approved until you add the `design-approved` label to issue #2.

You chose layout B, "number first", and approved the button fix. Layouts A and C are no longer options; their pictures and mock pages stay in `screens/` for the record.

## What the page does

From your list, the link "Scan a barcode" opens this page. You type the number printed under the stripes, or press "Start camera" and hold the product up. Pantry Timer fills in the product's name. You type the expiry date and press Add item. Nothing is added without a date. The page uses the look you already have (same colours, type and buttons).

## How layout B looks

From top to bottom: the title and "Back to the list"; a short intro; your item count; **Type the number** (the number box and a filled "Look up" button); **Or use the camera** (a full-width outline "Start camera" button, the privacy line, and the camera picture once it is on); then the result line and **Check and add**; the credit line at the very bottom.

The pictures show four moments: just opened, camera on, a product found that is already in your list, and the camera blocked by the browser. The dark camera box is a drawing; the real page shows your live camera picture there. A blue ring shows where the cursor is.

- Phone, light: [scan-b-number-first-375-light.png](screens/scan-b-number-first-375-light.png) · dark: [scan-b-number-first-375-dark.png](screens/scan-b-number-first-375-dark.png)
- Laptop, light: [scan-b-number-first-1280-light.png](screens/scan-b-number-first-1280-light.png) · dark: [scan-b-number-first-1280-dark.png](screens/scan-b-number-first-1280-dark.png)
- Mock page: [scan-b-number-first.html](screens/scan-b-number-first.html)

On the laptop pictures the four moments sit side by side to save space. The real page is one column.

## The button fix, as built

- Normally "Look up" is the one filled button and "Start camera" is an outline button.
- Once a product is looked up and "Check and add" opens, "Look up" and "Start camera" both turn into outline buttons, so "Add item" is the only filled button on the page.
- When you add the item or press Cancel, "Look up" becomes filled again.
- Only the look changes. The buttons keep their names and their place, so keyboard and screen reader users get the same page.

## Two small additions I made after looking at the pictures

- On a phone the camera picture starts low on the screen. When the camera turns on, the page scrolls just enough to show the whole picture. The cursor stays on "Stop camera".
- "Start camera" is a full-width outline button (not a small grey one), so a phone user sees it on the first screen without scrolling.

## Wording that changed from the earlier 30 lines

Six lines change, because the number box is now above the camera. The other 24 are word for word as before.

1. Headings: "Use the camera / Or type the number / Check and add" become **"Type the number / Or use the camera / Check and add"**.
2. Nothing read yet: "...or type the number below." becomes **"...or type the number above."**
3. Blocked: "Camera access is blocked. Type the barcode number **above**, or allow the camera in your browser settings and press Start camera again."
4. No camera: "No camera found. Type the barcode number **above**."
5. Camera busy: "The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number **above**."
6. Scanner failed: "The scanner could not load. Type the barcode number **above**."

The full list of all 30 lines is in `ux.md`, section "New copy needing owner approval", with the changed lines marked.

## Questions only you can answer

1. **"Camera on. Point it at a barcode."** Today it is only read aloud to screen reader users, and the B pictures follow that. Should it also be shown on screen under the camera picture?
2. **Credit line:** is "Open Food Facts" in "Product data from Open Food Facts" a link to their site, or plain text? (Default: plain text.)
3. **Duplicates:** warn when the same *name* is already in your list (default), or match by *barcode* (that means storing the barcode with each item)?
4. **Pale yellow note:** the "Already in your list..." note uses the pale yellow warning strip, which is close to the tape colour (the same worry as in change 1). Keep it, or pick another colour?
5. **Intro wording:** the intro still says "Scan a product's barcode or type its number", camera first, while the page now puts typing first. Keep it (default) or reword?
6. **Choices I made for you, which you may change:** after adding, you stay on the scan page; a duplicate warns but never blocks adding; when a Free list is full (30 items), the page hides both the number box and the camera and explains why.
7. **Rate limits** (how many lookups per minute): not for you to pick here. The architect sets these numbers.

## What I could not check

- Phones cannot reach the test build yet, so the phone pictures show how the layout fits, not a real phone scan.
- On a phone, when the camera is blocked the cursor jumps to the number box. That might pop up the keyboard and cover the message under the camera. The message is also read aloud. This needs a real phone test once the app is hosted.
- The camera picture is a drawing; a real webcam picture looks busier.

## What you are asked to approve

1. Layout B as shown, with the button fix.
2. The six changed lines of wording above, plus the other 24 unchanged lines in `ux.md`.
3. Your answers to questions 1 to 5 (or "use the defaults").

If all is well, add the `design-approved` label to issue #2.

## Who checks what

- You judge taste and wording.
- Accessibility is checked by automated tests in the build. For this mock I checked it myself: no sideways scrolling at 320, 375 and 1280 px wide, light and dark; no requests to any other website; every button and box at least 44 by 44 px. Text contrast (minimum allowed 4.5 to 1): main text 14.05 light / 14.61 dark; status messages 14.05 / 14.61; privacy line, hint and credit line 6.61 / 7.90; outline button text and border 7.43 / 8.97; filled button text 8.27 / 9.20; "Already in your list" note 14.46 / 11.91.
