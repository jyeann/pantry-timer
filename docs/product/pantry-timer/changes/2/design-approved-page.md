# Change 2: the new "Scan a barcode" page. Design page for the owner

Status: draft for you to judge. Nothing here is approved until you add the `design-approved` label.

## What the new page is for

From your list, a new link "Scan a barcode" opens this page. You hold a product up to the camera (or type the number printed under the stripes), Pantry Timer fills in the product's name, and you type the expiry date and press Add item. Nothing is added without a date. The page looks like the rest of Pantry Timer (the "masking tape" look you already have: same colours, same type, same buttons). Only the way this one page is laid out is new, and that is what you are choosing.

Each option shows four moments: the page just opened, the camera on, a product found that is already in your list, and the camera blocked by the browser. The dark camera box is a drawing; on the real page your live camera picture appears there. A blue outline marks where the cursor lands.

## The three options

### A. Camera first
The camera is a big box at the top with one filled "Start camera" button. Typing the number is a plain section underneath.

- Phone, light: [scan-a-camera-first-375-light.png](screens/scan-a-camera-first-375-light.png) · dark: [scan-a-camera-first-375-dark.png](screens/scan-a-camera-first-375-dark.png)
- Laptop, light: [scan-a-camera-first-1280-light.png](screens/scan-a-camera-first-1280-light.png) · dark: [scan-a-camera-first-1280-dark.png](screens/scan-a-camera-first-1280-dark.png)
- Mock page: [scan-a-camera-first.html](screens/scan-a-camera-first.html)
- Weakest point: when the camera is blocked, the big filled "Start camera" button still shouts louder than the number box the message sends you to. Typing also looks like the lesser way, which we promised it would not be.

### B. Number first
The number box and a filled "Look up" button come first. The camera is a quiet button further down.

- Phone, light: [scan-b-number-first-375-light.png](screens/scan-b-number-first-375-light.png) · dark: [scan-b-number-first-375-dark.png](screens/scan-b-number-first-375-dark.png)
- Laptop, light: [scan-b-number-first-1280-light.png](screens/scan-b-number-first-1280-light.png) · dark: [scan-b-number-first-1280-dark.png](screens/scan-b-number-first-1280-dark.png)
- Mock page: [scan-b-number-first.html](screens/scan-b-number-first.html)
- Weakest point: on a phone, the camera picture starts near the bottom of the screen, so you would scroll to see what you are pointing at. It also needs wording changes (headings, and "below" becomes "above"), because the camera now sits under the number box.

### C. Single sheet (recommended)
One white sheet holds both ways: the camera with its button on top, a thin line, then the number box with "Look up". The result and "Check and add" appear on the same sheet.

- Phone, light: [scan-c-single-sheet-375-light.png](screens/scan-c-single-sheet-375-light.png) · dark: [scan-c-single-sheet-375-dark.png](screens/scan-c-single-sheet-375-dark.png)
- Laptop, light: [scan-c-single-sheet-1280-light.png](screens/scan-c-single-sheet-1280-light.png) · dark: [scan-c-single-sheet-1280-dark.png](screens/scan-c-single-sheet-1280-dark.png)
- Mock page: [scan-c-single-sheet.html](screens/scan-c-single-sheet.html)
- Weakest point: once a product is found, the sheet has three filled buttons (Start camera, Look up, Add item), so "Add item" does not stand out as the one next step.

## My recommendation: C, single sheet

- Both ways are on the first screen of a phone before anything happens, with the same weight. Typing is not hidden as a backup.
- With the camera on, the picture is still on the first screen, right under the button you pressed.
- When the camera is blocked, the message sits directly above the number box, and the cursor moves there. The message says "below" and the box really is just below.
- It keeps every word from the agreed wording; nothing needs rewording.
- A is a close second and makes the camera most obvious, but it treats typing as second class. B is best for people who never use a camera, but it hides the camera picture on phones and needs new wording.

## What I am unsure about

- C's three filled buttons after a product is found. A fix I would suggest: while "Check and add" is open, show "Start camera" and "Look up" as outline buttons, so only "Add item" is filled. Say yes or no.
- "Camera on. Point it at a barcode." The agreed wording only says it is read aloud to screen reader users. I also showed it as visible text under the camera, because it helps everyone. Say if you would rather it stayed spoken only.
- The duplicate note ("Already in your list...") uses the pale yellow warning strip. It is close to the tape colour, the same worry as in change 1.
- The camera picture is a drawing. A real webcam picture will look busier, and the scanning line on it is the tape colour (it does not move for people who turn off motion).
- Phones cannot reach the test build yet, so the phone images show how the layout fits, not a real phone scan.
- The laptop images put the four moments side by side to save space. The real page is one column, as on your list page.

## New words on screen (from ux.md, unchanged in C, the recommendation)

1. Link on your list: Scan a barcode
2. Tab title / page title: Scan a barcode · Pantry Timer / Scan a barcode
3. Intro: Scan a product's barcode or type its number. We fill in the name; you add the expiry date.
4. Headings: Use the camera / Or type the number / Check and add
5. Buttons: Start camera / Stop camera / Look up / Try the lookup again / Cancel
6. Privacy line: The camera picture stays on this device. Only the barcode number is sent to Pantry Timer.
7. Name of the camera picture (read aloud): Camera preview
8. Browser asking: Your browser is asking to use the camera. Choose Allow to scan.
9. Loading: Getting the scanner ready...
10. Camera on: Camera on. Point it at a barcode.
11. Nothing read yet: No barcode found yet. Move closer, add light, or type the number below.
12. Stopped: Camera off.
13. Blocked: Camera access is blocked. Type the barcode number below, or allow the camera in your browser settings and press Start camera again.
14. No camera: No camera found. Type the barcode number below.
15. Camera busy: The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number below.
16. Scanner failed: The scanner could not load. Type the barcode number below.
17. Number box and its help: Barcode number / The 8, 12 or 13 digits under the stripes. Spaces are fine.
18. Number mistakes: Enter the barcode number. / Use digits 0 to 9 only. / A barcode number has 8, 12 or 13 digits. Yours has N. / The last digit does not match the others. Check each digit and try again.
19. Looking up: Looking up <digits>...
20. Barcode line: Barcode: <digits>
21. Found (shown / read aloud): Found: <name>. Check the name, then enter the expiry date. / Found <name>. Check the name, then enter the expiry date.
22. Unknown: No product name found for <digits>. Type the name, then enter the expiry date.
23. Lookup failed: Could not look up <digits> just now. Type the name, then enter the expiry date.
24. Too many: Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.
25. Already in list / read-aloud ending: Already in your list: <name>, <phrase>. Adding it again makes a second entry. / " It is already in your list."
26. After adding (shown / read aloud): Added <name>. [Undo] / Added <name>, <phrase>.<limit suffix> Press Ctrl+Z to undo.
27. Undone: Undone. <name> is not in your list.
28. Undo failed: Could not undo. <name> is still in your list. Remove it from the list instead.
29. Camera off after leaving: The camera turned off when you left this page. Press Start camera to scan again.
30. Credit line: Product data from Open Food Facts

Changed: none in A or C. Option B only would change three things, because the camera moves under the number box: the headings become "Type the number" and "Or use the camera", and "below" becomes "above" in lines 11, 13, 14, 15 and 16.

## What you are asked to approve

1. Which layout: A, B or C (I recommend C).
2. Whether "Add item" should be the only filled button while "Check and add" is open (my suggested fix for C).
3. Whether "Camera on. Point it at a barcode." is also shown on screen, or only read aloud.
4. The 30 lines of wording above, and whether "Open Food Facts" in the credit line is a link (default: plain text).

## Who judges what

- You judge taste and wording: which layout feels right, and whether the words say what you mean.
- Accessibility (contrast, button sizes, keyboard use, what is read aloud, no sideways scrolling) is checked by automated tests in the build. For these mocks I ran the checks myself: no sideways scrolling at 320, 375 and 1280 px wide in light and dark; no requests to any other website; every button and box at least 44 by 44 px; all text contrast at least 6.6 to 1 (the minimum is 4.5 to 1), status messages at least 11.9 to 1.
