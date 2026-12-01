# Pantry Timer: product brief

## Problem and user

**Idea in one sentence:** a single web page where you list what is in your pantry with each item's expiry date, and it tells you what to eat first.

**User:** one person who cooks at home and keeps a cupboard or fridge of food with best-before dates. Food goes off because nobody remembers what expires next.

**Job to be done:** "When I am deciding what to cook, show me which items expire soonest, so I use them before they go off." They want to see it at a glance, with no sign-up, no install and no setup.

## Existing products (with sources)

The repository has nothing like this yet (the product repo is empty).

| Product | What it does well | What it gets wrong for this job | Source |
|---|---|---|---|
| Grocy (open source, MIT, self-hosted web app) | Full stock tracking with due dates, expiry warnings, shopping lists, recipes and barcode scanning | You need a server, a login and product setup first. Users say setup and barcodes are hard work, far too much for "what do I eat first" | https://github.com/yinchinan010/grocy , https://www.digitec.ch/en/page/how-i-want-to-digitise-the-contents-of-my-fridge-and-fail-to-do-so-39565 |
| Dispensa (open source, MIT, Android) | Free, no ads, barcode lookup through Open Food Facts, reads expiry dates with OCR, backups | Android only, so you have to install it. It does a lot more than this job needs | https://apt.izzysoft.de/fdroid/index/apk/eu.frigo.dispensa?repo=main |
| FridgeTrack (iOS) | Works offline first with no login, and data stays on the device | iOS only, closed source, has to be installed | https://apps.apple.com/app/id6749074023 |
| Use By: Food Tracker (iOS) | No account, no subscription, no grocery database to fight with | iOS only, has to be installed | https://www.producthunt.com/products/use-by-food-tracker/makers |
| Pantrio (iOS) | No account of its own and no vendor servers. Syncs through iCloud | Apple only, closed source | https://apps.apple.com/us/app/id6762813456 |

Pattern: the no-account trackers are all native mobile apps, and the open web option (Grocy) needs a server and a login. No existing option opens straight in any browser, needs no install and no server, and still does this job.

## Decision: build

Build a small static page. Grocy breaks the hard limits (it needs a server and accounts), and the mobile apps tie the user to one platform and an install. The job is small enough that a single page using the browser's own storage does it end to end at almost no cost, so adopting or extending a heavier tool would add work without making it better.

## MVP scope

**In**
- Add an item with a name and an expiry date (date only, no time).
- One list sorted by expiry date, soonest first. Expired items sit at the top and are marked as expired.
- Each item shows how far it is from expiry in plain words ("expires today", "3 days left", "expired 2 days ago").
- Items expiring within 3 days (including expired items) are visibly marked "eat first".
- Remove an item (eaten or thrown away).
- The list is kept in this browser on this device and is still there after a reload.
- Works on a phone-width screen and with the keyboard alone.

**NOT building (hard limits and explicit exclusions)**
- No accounts, logins, sign-up or sync between devices.
- No server, backend, database or analytics. The page makes no network requests after it loads.
- No payments and no collection of personal data.
- No barcode scanning, OCR, product database or Open Food Facts lookup.
- No recipes, meal plans, shopping lists, quantities, categories or storage locations.
- No push notifications or emails.

**Later (deferred, not promised)**
- Edit an existing item's name or date.
- Export and import the list as a file (backup, moving to another device).
- A setting for the "eat first" window (default 3 days).
- Making the app installable and usable offline (PWA).
- Translations.

## Success criteria (testable, user-visible)

- **SC1** On first visit with no saved data, the user sees the page title, an empty-state message explaining how to add an item, and the add form. No login, sign-up or cookie wall appears.
- **SC2** After typing a name, picking a date and pressing the add button (or Enter), the user sees the item in the list with its name and its expiry date. The name field is cleared and focused, ready for the next item.
- **SC3** With items dated in 10 days, 1 day and 5 days, the list shows them in the order 1, 5, 10 days, whatever order they were added in.
- **SC4** Each item shows its distance from expiry in words. An item dated today shows "expires today", tomorrow shows "1 day left", 4 days ahead shows "4 days left", and 2 days ago shows "expired 2 days ago".
- **SC5** An item whose date has passed appears above all unexpired items, with a visible "expired" label that does not rely on colour alone.
- **SC6** Items expiring within 3 days (and expired items) show a visible "eat first" marker. Items more than 3 days away do not.
- **SC7** Each item has a remove control. After the user clicks it, the item disappears from the list. When the last item is removed, the empty-state message from SC1 returns.
- **SC8** Submitting with an empty name or no date adds nothing, and the user sees a message saying which field is missing.
- **SC9** After adding items and reloading the page (or closing and reopening the tab), the user sees the same items in the same order.
- **SC10** After the page loads, using it (adding, removing, reloading from cache) sends no network request to any host. A browser test can check this by recording requests.
- **SC11** At a 375 px wide viewport, the form and list fit with no horizontal scrolling. Every control can be reached and used with Tab and Enter, and has an accessible label.
- **SC12** Somewhere on the page the user can read that the list is stored only in this browser, and that clearing browser data deletes it.

## Risks

- **Data loss:** the list lives only in the browser. Clearing site data, private browsing, or Safari's storage eviction can wipe it. SC12 tells users this, and export is the first deferred item.
- **Date edge cases:** time zones and midnight boundaries can make "days left" off by one. Count calendar days in the user's local time zone, and test around midnight and daylight-saving changes.
- **Typing cost:** typing every item by hand may feel slow, which is why the other apps scan barcodes. The MVP bets that a quick name-and-date form is enough. Watch whether people keep using it.
- **Already exists:** native apps already do this job well. The reason to exist is "nothing to install, opens anywhere". If that does not matter to users, adopt an existing app instead.

## Open questions with defaults

1. **Where is the list stored?** Default: the browser's local storage, on this device only.
2. **What size is the "eat first" window?** Default: 3 days, fixed in the MVP.
3. **Best-before or use-by?** Default: one date per item, labelled "expiry date". No distinction.
4. **Date display format?** Default: the browser's native date picker, with dates shown in the user's locale.
5. **Duplicates (two cans of the same thing with different dates)?** Default: allowed as separate rows. No quantity field.
6. **Language?** Default: English only. Translations later.
7. **Where is it hosted?** Default: any free static host. **Needs a human** only if hosting would cost money or needs a domain bought (spend). Otherwise this is a two-way door.
8. **Does a pantry list count as personal data?** Default: no. It stays on the device and is never sent anywhere, so it needs no privacy notice beyond SC12. If the owner wants a formal privacy statement, that is a legal question for a human.
