# Review round 2: QA walk and a11y re-check (change 2, dark run, 2026-12-01)

Sources: independent QA walk as a first-time customer (agent that read no tests; 12 defects: 4 MEDIUM, 1 LOW-MEDIUM, 7 LOW) and the a11y re-check at 36bfafe (H1, H2 and M1-M5 FIXED, 0 CRITICAL / 0 HIGH open; new N1 MEDIUM, N2-N5 LOW). This is fix round 2 of at most 3. Binding for test authors and builder; where it contradicts ux.md, design.md or review-round-1.md, this file wins.

## Amendments

| ID | From | Change |
|---|---|---|
| G1 | QA #1 (MEDIUM) | A Look up attempt that FAILS validation (empty, non-digit, wrong length, wrong check digit) with digits that differ from the open "Check and add" section's barcode closes and clears that section (Name, Expiry date, Barcode line, duplicate note, form alert), so "Add item" can never add a product the person has moved away from. A validation failure with the same digits (only spaces or hyphens differ) keeps the section. Focus stays on the field error as today. Narrows F1 "field error keeps the section". |
| G2 | QA #2 (MEDIUM) | Pressing Look up (or Enter) with DIFFERENT digits while a lookup is running REPLACES it: the old answer is ignored (Rule 124 AMEND), the new lookup starts. With the SAME digits the press is ignored. Replaces "A Look up press while a lookup is running is ignored" for different digits. |
| G3 | QA #3 (MEDIUM) | The form alert (limit or other refusal text in the "Check and add" message area) is cleared when the item counter changes (Undo succeeded, poll), when Undo succeeds, and when a new lookup starts. It never contradicts the counter. |
| G4 | QA #4 (MEDIUM, keyboard and screen-reader) | The Added announcement says "Press Ctrl+Z to undo." and focus lands in the Barcode number field, where change-1 Rule 73 suppresses Ctrl+Z. So on the scan page Ctrl+Z / Cmd+Z undoes the last add when focus is in the Barcode number field AND that field is EMPTY (the browser's own text undo has nothing to do there; `preventDefault` only when the Undo is taken). In a non-empty Barcode number field, in Name or in Expiry date it stays a text edit. |
| G5 | a11y N1 (MEDIUM) | Keyboard Undo (Enter or Space on the Undo button) moves focus first (to "Expiry date" if a newer Check and add is open, else to "Barcode number"), then hides the toast and sends the DELETE; focus is never on `body` while the DELETE runs. The Undone-refill behaviour of Rule 125 (focus to Expiry date) is unchanged when no newer form exists. Extends the LEAD decision on F3. |
| G6 | QA #5, #7 | When a lookup starts (typed, camera, "Try the lookup again"), `#result` is scrolled into view with `scrollIntoView({block:'nearest'})` (instant under reduced motion) WITHOUT moving focus, so the "Looking up..." and the failed text are visible at 375x812. No new strings. |
| G7 | QA #9, a11y N5 (CSS) | "Try the lookup again" gets visible space under it before the Name label; the aiming-frame corners and line get a thin dark outline (text-shadow or drop-shadow ring) so they stay visible on a bright picture. aria-hidden stays. |
| G8 | a11y N2, N4 | While a lookup runs, the disabled "Add item" points `aria-describedby` at `#result` (no new string). In Read-only on add, `#result` is cleared and the "Check and add" heading is hidden with the form. |

## Deferred, with reasons

| From | Finding | Reason |
|---|---|---|
| QA #6 | Undone message is announced but not visible | Owner copy decision: ux.md row 27 is announced only (the refilled form is the visible sign); owner can ask for visible text. LOW |
| QA #8 | "Camera on" hint announced only | Owner decided (2026-12-01, 'use the defaults') announced only. Recorded again. |
| QA #10 | 100-character cut can fall mid-word | Rule 109 cuts at 100 code points by design; word-boundary cut is polish. LOW |
| QA #11 | Duplicate note names the first match only | Rule 124 behaviour; LOW |
| QA #12 | Leaving the page drops a half-filled form | Same as the list page add form (change 1). LOW |
| a11y N3 | Dimmed Add item contrast 3.13:1 light (inactive controls are exempt) | LOW; a dedicated disabled colour pair is a design token decision |
| tabs removed from names; past dates accepted | known quirks documented in README | LOW |

## How
Test authors first (A1: G1, G2, G6, G7 where observable; A2: G3, G4, G5, G8; HE hidden: same edge cases), updating any existing assertion that contradicts G1/G2/G4 with an AMEND comment citing this file, then one builder run, then LEAD re-runs everything and the QA agent repeats its failing steps.

## G9 (added after the QA retest, fix round 3 = the last allowed; LEAD, 2026-12-01)
Source: QA NEW-1 (MEDIUM, slow server only): Undo is slow, the person is already typing the next barcode in the Barcode number field (focus moved there by G5), the DELETE answer then refills the old form and moves focus to Expiry date, so the remaining digits land in the date.
Rule: when the DELETE answer arrives, (a) if the Barcode number field is no longer empty, or focus is on any editable field other than the one G5 moved it to, or a newer lookup/form exists, treat it as NEWER WORK: announce "Undone. <name> is not in your list.", update counter and list, but do NOT refill the form and do NOT move focus; (b) otherwise (field still empty, focus still on Barcode number or body) refill and move focus to Expiry date as Rule 125 says. Never move focus after an async answer onto a field the person has not chosen while they are typing elsewhere. No new strings (a visible "Undoing..." is deferred with QA #6).
