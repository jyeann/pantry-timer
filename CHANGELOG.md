# Changelog

## 0.1.0 - 2026-11-30

First version of Pantry Timer.

### Included

- Add an item with a name (up to 100 characters) and an expiry date.
- One list sorted by expiry date, soonest first. Expired items sit at the top and are labelled "Expired".
- Time left in plain words, for example "expires today", "1 day left" or "expired 2 days ago".
- Items expiring within 3 days, and expired items, are marked "Eat first".
- Remove an item. When the list is empty, the empty-state message returns.
- Missing name or date is refused with a message naming the field.
- The list is saved in this browser (`localStorage`) and is still there after a reload.
- A notice on the page that the list is stored only in this browser.
- Works at phone width and with the keyboard alone.

### Known limits

- A second open tab does not update live.
- Dates use the browser's locale.
- Removing an item has no undo.
- The on-screen wording has not been approved by the owner.
