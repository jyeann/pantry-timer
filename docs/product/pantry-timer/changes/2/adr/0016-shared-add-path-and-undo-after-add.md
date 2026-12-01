# ADR-0016: One client add path shared by /app and /app/scan, and Undo after add built on the existing Undo timer

## Context
ux.md requires the scan page's "Add item" to behave exactly as change 1's add (plan limits, fair use, read-only, field errors, save failed, offline; M6) and adds Undo after a scanned add (J36), reusing Rule 73's timing. At f176b26 the client add logic is inline in `src/client/pages/app.js` (`onAdd`), which is excluded from coverage; the server side (`POST /api/items`, `items.create`) is already shared. `createUndo` (`src/client/undo.js`) implements Rule 73 for removals: the DELETE is deferred and sent on timeout, replacement or `pagehide` flush (Rule 103).

## Options
1. **Copy `onAdd` into the scan page.** No risk to `/app`; but two copies of the outcome mapping (201, 400 fields, 403 codes, 401, 5xx, offline) drift apart, and neither is unit-tested.
2. **Extract `submitItem({api, raw})` into `src/client/add-item.js` returning a tagged outcome; both pages map outcomes to their own focus and text.** One tested mapping; `/app` changes shape but not behaviour.
3. **Undo after add as a deferred POST** (show the item, send the POST after 20 s, like remove). Mirrors remove-Undo; but the item would not exist for other members or after a closed tab, and plan-limit errors would arrive 20 s late. ux.md B3 chose "POST at once, Undo sends DELETE".
4. **A new timer for add-Undo.** Duplicates Rule 73's pause, restart and key handling.

## Decision
Options 2 and, for Undo, reuse of `createUndo` with inverted meaning.
- `submitItem` does local `validateInput` (frozen module), POSTs `{name, expiry}`, and returns `invalid | added | fields | refused(code) | no_household | session | failed | offline`. `/app`'s `onAdd` becomes a switch over it with identical texts, focus and Rule 77 handling; change 1 suites run before and after the extraction.
- On the scan page, `createUndo({timers, onCommit: hideToast})`: a timeout, a second add or `pagehide` only hides the toast and sends nothing; pressing Undo (button, or Ctrl+Z / Cmd+Z outside text fields) takes the entry and sends `DELETE /api/items/:id` at once. 204 or 404 gives the Undone state with the form refilled; anything else gives "Could not undo..." in `role="alert"` with focus on "Back to the list". Rule 103's keepalive DELETE is not used on this page.
- `/app` keeps no Undo after add (ux.md "Changed from change 1"; Open question 2 of ux.md stays with the owner).

## Consequences
- Positive: one place maps add responses; plan-limit, fair-use and read-only behaviour on the scan page is change 1's by construction; Undo timing is Rule 73's by construction.
- Negative: an edit to `app.js`, the most used page (design.md R5); `createUndo`'s `onCommit` name now means "window ended" on one page and "send DELETE" on the other, which needs a comment at both call sites.

## Door
Two-way.

## Status
Proposed (architect, change 2).

## Date
2026-12-01
