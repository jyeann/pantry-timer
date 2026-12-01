# Pantry Timer: system design

One static page: `index.html`, `app.css` and native ES modules under `src/`. It has no framework, no build step, no runtime dependencies and no server. Data lives in the browser's `localStorage`. Node 22 runs the unit tests. Playwright, driven from `node:test`, runs the browser journeys against Chromium preinstalled at `/opt/pw-browsers`.

Sources: `brief.md` (SC1 to SC12), `ux.md` (hard requirements, AC-J1 to AC-J11), `design-approved-page.md` and `screens/key-list.html` (Look B, clean), `decisions.md`. Where this document and ux.md disagree, ux.md wins and this document is a bug.

## Stack

Adapter: node (proven)

- **Pick: `node`.** Plain JavaScript ES modules. Pure logic is tested with `node:test`. Browser journeys use the `playwright` library inside `node:test`, the same pattern as the adapter's fixture `testbench/retro-board/journeys/`. No framework: the app is one form, one list and one status region, about 300 lines of DOM code. A framework would add a build step, a bigger CSP surface and dependencies without making the job easier. The adapter's one relevant limit (no `.tsx`/`.jsx`) does not apply. A type check is not configured: the app is plain JavaScript with JSDoc types.
- **Alternative 1: `vitest-stryker` (experimental).** Vite, React and TypeScript, with Vitest, Stryker and Playwright. The gate supports every check, and Stryker could run mutation in this sandbox without verify.js because it installs from npm. Rejected: React plus a bundler is far too much for one form and one list. It needs a build, which raises the "no network after load" risk through chunk loading, and the TypeScript 6 pin is a known trap. The adapter is fixture-proven only.
- **Alternative 2: `junit` (experimental), with Playwright as the main runner.** One runner for everything. Rejected: the gate loses test-quality always and coverage, because Playwright writes no lcov. Mutation needs `mutation.command`. The catalogue marks Playwright-as-main-runner as unproven.

**What actually runs in this sandbox.** The harness verify gate (`verify.js`) is not available here, so the checks below are run by hand with npm scripts.

| Check | Runs here? | How |
|---|---|---|
| Unit tests | yes | `npm test` = `node --test "tests/*.test.js"` |
| Coverage | yes, approximate | `npm run test:coverage` = `node --test --experimental-test-coverage --test-coverage-include="src/**" --test-coverage-exclude="src/view.js" --test-coverage-exclude="src/main.js" --test-coverage-lines=80 --test-coverage-branches=70 --test-coverage-functions=80 "tests/*.test.js"` (needs Node 22.8 or newer for the thresholds). `view.js` and `main.js` are covered only by journeys, which produce no coverage. |
| Journeys / acceptance (AC-J1 to AC-J11, including axe) | yes | `npm run test:acceptance` = `node --test --test-concurrency=1 "acceptance/*.test.js"`. It uses `scripts/serve.js` and Chromium from `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. Browsers are never installed. |
| Holdout (hidden tests) | only if the caller runs them by hand | they import `src/*.js` and cite the Rules below |
| Mutation | no | verify.js's mutation sampler is absent. Stryker is not part of this pick. |
| Test-quality, replicates | no | verify.js only |
| Type check | no | not configured (plain JS) |

Weaker gate: mutation, test-quality, replicates and type check do not run here. Holdout runs only if the caller runs it by hand. Coverage is measured by Node's own experimental coverage and not by verify.js, and it covers only the pure modules. Unit tests and the Playwright acceptance journeys (with axe) do run. Record this in decisions.md, and in `verify.config.json` `weakerGate` if the harness is added later.

## Module layout

```
package.json          "type": "module", engines.node ">=22.8", no dependencies.
                      devDependencies: playwright (exact version matching /opt/pw-browsers), @axe-core/playwright.
                      scripts: test, test:coverage, test:acceptance, serve.
index.html            the page: markup from screens/key-list.html (list empty), CSP meta, <link rel="stylesheet" href="app.css">,
                      <script type="module" src="src/main.js">. No inline script, no inline style, no style= attributes.
app.css               Look B styles from screens/key-list.html, moved out of the <style> element, plus .field-error and [hidden] rules.
src/dates.js          pure: todayIso, parseIsoDate, isValidIsoDate, daysBetween, formatDate.
src/status.js         pure: EAT_FIRST_DAYS, statusFor.
src/items.js          pure: normaliseName, validateInput, sortItems, addItem, removeItem, focusAfterRemove.
src/storage.js        pure parse/serialise plus createStore(getStorage), which wraps a Storage-like object; no DOM.
src/view.js           DOM only: render(list, state, today, locale), showErrors, clearError, announce, applyFocus.
                      createElement/textContent only.
src/main.js           entry: createApp({ now, getStorage, doc, locale }) wires clock, store and view; started at the bottom
                      with real globals. Never imported by unit tests.
tests/*.test.js       unit tests beside the code (dates, status, items, storage, plus a static scan of src/ and index.html).
acceptance/           human-written ux.md AC-J1..AC-J11 Playwright checks under node:test; read-only during a harness run.
acceptance/helpers.js starts scripts/serve.js on a free port; opens a fresh context with locale en-US, timezoneId Europe/London,
                      page.clock.setFixedTime.
holdout/              hidden tests (not written by the builder).
scripts/serve.js      test/dev-only static server: node:http, bound to 127.0.0.1, serves an allowlist built at start
                      (/ -> index.html, /app.css, /src/<name>.js) with correct MIME types (text/javascript for modules),
                      Cache-Control: no-store, 404 for everything else. Prints "Serving at http://127.0.0.1:<port>".
                      Not part of the product.
```

Published files: `index.html`, `app.css`, `src/`. Nothing else goes to the static host. Modules in `src/` that unit tests import (`dates`, `status`, `items`, `storage`) must not touch `window`, `document` or `localStorage` when imported.

## Interfaces

Types (JSDoc in code, shown here in TypeScript notation):

```ts
type IsoDate = string;            // "YYYY-MM-DD", year 1000-9999, a real calendar date
type Item = { id: number; name: string; expiry: IsoDate };   // id: positive safe integer, unique, never reused
type State = { nextId: number; items: Item[] };              // items kept in insertion (id) order
type Status = { days: number; phrase: string; expired: boolean; eatFirst: boolean };
type InputErrors = { name?: 'Enter a name for the item.'; date?: 'Choose an expiry date.' };
type Clock = () => Date;          // default () => new Date()
type FocusTarget = { kind: 'remove'; id: number } | { kind: 'name' };
type LoadResult = { state: State; mode: 'ok' | 'blocked'; unreadable: boolean };
```

Pure functions (no globals, no clock reads, deterministic):

- `todayIso(now: Date): IsoDate`: the local calendar date of `now` (`getFullYear/getMonth/getDate`, zero-padded). Rule 2.
- `parseIsoDate(s: string): {y,m,d} | null` and `isValidIsoDate(s): boolean`. Rule 9.
- `daysBetween(today: IsoDate, expiry: IsoDate): number`: `(Date.UTC(ey,em-1,ed) - Date.UTC(ty,tm-1,td)) / 86400000`, an exact integer. Rule 1.
- `formatDate(expiry: IsoDate, locale?: string): string`: `new Intl.DateTimeFormat(locale).format(new Date(y, m-1, d, 12))`. en-US gives `6/18/2026`. Rule 24.
- `statusFor(days: number): Status`, with `EAT_FIRST_DAYS = 3`. Rules 3 to 5.
- `normaliseName(raw: string): string`. Rule 7.
- `validateInput(rawName: string, rawDate: string): { ok: true; name: string; expiry: IsoDate } | { ok: false; errors: InputErrors }`. Rules 8 and 9.
- `sortItems(items: Item[]): Item[]`: a new array, input untouched. Rule 6.
- `addItem(state, name, expiry): { state: State; item: Item }` and `removeItem(state, id): { state: State; removed: Item | null }`: new objects, no mutation. Rules 10 and 12.
- `focusAfterRemove(sortedIds: number[], removedId: number): FocusTarget`. Rule 12.
- `parseStored(raw: string | null): { state: State; unreadable: boolean }` and `serialise(state): string`. Rules 14 and 15.

Effectful pieces:

- `createStore(getStorage: () => Storage)`: `load(): LoadResult`, `save(state): boolean` (false means saving failed), `mutate(fn: (s: State) => State): State`. Rules 16 to 19.
- `createApp({ now = () => new Date(), getStorage = () => globalThis.localStorage, doc = document, locale = undefined })`. Rule 26.

## Data

- **Key:** `pantry-timer` in `window.localStorage` (this origin, this browser only).
- **Value:** JSON `{"version":1,"nextId":4,"items":[{"id":1,"name":"Rice","expiry":"2026-06-25"},{"id":2,"name":"Bread","expiry":"2026-06-16"},{"id":3,"name":"Eggs","expiry":"2026-06-20"}]}`. Items are stored in id order. Display order is always derived with `sortItems`, never stored.
- **Backup key:** `pantry-timer.corrupt` holds the raw text of the first unreadable value (Rule 16).
- **Probe key:** `pantry-timer.probe` is written and removed once at start (Rule 17).
- **Nothing else** is stored: no cookies, no IndexedDB, no sessionStorage.
- **No limit on item count.** A full quota is handled as a failed save (Rule 18).
- **Migration:** a future `version: 2` adds a `migrate(v1)` step in `parseStored`. Until then any version other than 1 is unreadable (Rule 15).

## Rules

Each rule is a short, numbered requirement that tests can cite ("Rule 6"). "Today" always means Rule 2.

1. **Day count.** `days = daysBetween(today, expiry)` counts whole calendar days and uses only the Y-M-D parts of both dates (UTC arithmetic on those parts). It never subtracts two local timestamps, so the time of day, the time zone offset and daylight-saving changes cannot shift the result by one. For example, `daysBetween('2026-03-28','2026-03-30') === 2` in Europe/London across the March change, and `daysBetween('2026-06-15','2026-06-15') === 0` at 00:00:01 and at 23:59:59.
2. **Today.** Today is `todayIso(now())`: the local calendar date of the injected clock in the browser's time zone. An item dated today has `days = 0` from 00:00 to 23:59:59 local time.
3. **Phrase.** `days = 0` gives "expires today". `1` gives "1 day left". `n > 1` gives "n days left". `-1` gives "expired 1 day ago". `n < -1` gives "expired |n| days ago". Lower case, exactly as written, no trailing full stop.
4. **Expired.** `expired` is true when `days < 0`. An expired row shows a badge element whose whole text is exactly `Expired`, after the name.
5. **Eat first.** `eatFirst` is true when `days <= 3` (this includes 0 and every expired item). The row then shows a badge element whose whole text is exactly `Eat first`. Rows with `days >= 4` have no such element. The window is fixed at 3 (`EAT_FIRST_DAYS`).
6. **Sort.** Items are ordered by `expiry` ascending, then by `id` ascending. Expiry strings are fixed-width `YYYY-MM-DD`, so comparing them as strings is chronological. Expired items therefore always come first. Equal dates keep the order they were added, including after a reload. `sortItems` returns a new array and does not change its input.
7. **Name normalisation.** `normaliseName(raw)` works in this order:
   1. Remove every control character (`/\p{Cc}/gu`: U+0000 to U+001F and U+007F to U+009F, which includes tab and newline).
   2. Trim leading and trailing white space (`String.prototype.trim`).
   3. Cap at 100 code points (`Array.from(s).slice(0, 100).join('')`), so a surrogate pair is never split.
   4. Trim again.

   Interior spaces and all other characters, including `<`, `>`, `&` and quotes, are kept exactly. The input also has `maxlength="100"`.
8. **Name required.** If `normaliseName` returns `''` (empty or whitespace-only input, or control characters only), the name error "Enter a name for the item." is shown and nothing is added. The name that is stored, shown and announced is the normalised name.
9. **Date required and valid.** The date is valid only if it matches `^[1-9]\d{3}-\d{2}-\d{2}$` and is a real calendar date (month 01 to 12, day within that month, leap years respected; `2026-02-29` is invalid and `2028-02-29` is valid). Anything else, including `''`, shows the date error "Choose an expiry date." and adds nothing. Past dates are allowed.
10. **Ids.** A new item gets `id = state.nextId`, and `nextId` then increases by 1. Ids are never reused, even after a removal. Duplicate names and dates are allowed as separate rows.
11. **Successful add.** Steps in this order:
    1. Write the new state through `mutate` (Rule 19).
    2. Re-render the list.
    3. Clear both fields (Name `''`, Expiry date `''`).
    4. Remove any field errors (Rule 13).
    5. Set the status region to `Added <name>, <phrase>.`
    6. Focus the Name field.
12. **Remove.** Activating the Remove button of item `id` (its `aria-label` is `Remove <name>`) works in this order:
    1. Compute `focusAfterRemove(sortedIdsBeforeRemoval, id)`. The target is the next row's Remove button; if the row was last, the previous row's; if the list is now empty, the Name field.
    2. Remove the item through `mutate`.
    3. Re-render.
    4. Set the status region to `Removed <name>.`
    5. Move focus to the target.

    No confirmation and no undo.
13. **Field errors.**
    - **Elements:** each error element (`#name-error`, `#date-error`) sits directly under its field, is in the HTML from the start with `hidden`, and is never inside a live region.
    - **Showing an error:** clear `hidden`, set `aria-invalid="true"` on the field, and add the error id to the field's `aria-describedby`.
    - **Clearing an error:** this happens when that field fires `input` with a non-empty value, or on a successful add. Set `hidden`, remove `aria-invalid`, and remove the id from `aria-describedby` (remove the attribute if it ends up empty).
    - **Failed submit:**
      - Show the error for every invalid field and clear the error of every valid field.
      - Keep the values that were typed.
      - Focus the first invalid field (Name before Expiry date).
      - Do not change the status region.
14. **Storage format.** Saves write `serialise(state)` to key `pantry-timer` as described in Data.
15. **Readable data.** A stored value is readable only if all of these hold:
    - It parses as JSON and is an object with `version === 1`.
    - `nextId` is a safe integer greater than every item id.
    - `items` is an array.
    - Every item has exactly a positive safe integer `id` (unique), a `name` that is a non-empty string equal to `normaliseName(name)`, and an `expiry` valid by Rule 9.

    A missing key (`null`) is a normal first visit: empty state, no message. Anything else that fails is unreadable: the app starts empty and, 250 ms after start, the status region says "Your saved list could not be read, so it starts empty." The page never throws on bad data, and it never keeps part of a bad list. The same sentence is also shown as visible text: `<p id="unreadable" class="note" hidden>` sits above the empty message in the initial HTML, loses `hidden` synchronously at start when data is unreadable, and gets `hidden` again after the next successful add (Rule 11). It is not a live region; the status message stays as written.
16. **Corrupt backup.** When a value is unreadable and `pantry-timer.corrupt` does not exist yet, the raw text is copied there before anything else is written (best effort; failures are ignored). The main key is left as it is until the next successful save replaces it.
17. **Blocked storage at start.** Storage is reached only through `getStorage()`, called inside `try`. If `getStorage()`, `getItem`, or the probe (`setItem('pantry-timer.probe','1')` then `removeItem`) throws, the mode is `blocked`. The app then keeps items in memory for this visit, and the storage note text becomes "This browser is not letting the page save. Your list will be lost when you close this tab." If `getItem` worked but the probe failed, the items that were read are still shown.
18. **Save failure later.** If a `setItem` throws during a session (for example, the quota is full), the change still applies in memory, the mode switches to `blocked`, and the note changes as in Rule 17. The add or remove announcement is still made, and no error is thrown.
19. **Read before write.** In `ok` mode, `mutate(fn)` re-reads the key just before each change. It applies `fn` to that fresh state if the state is readable, otherwise to the in-memory state, then saves. A second tab's changes are therefore merged and not overwritten, and the next id stays unique. The other tab shows them after its next action or reload (no live sync).
20. **Text-only rendering.** Every user or stored string reaches the DOM only through `textContent`, `value`, or `setAttribute('aria-label', …)` / `setAttribute('data-id', …)`. `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function` and string `setTimeout` are banned in `src/` (a unit test scans for them). A name `<b>x</b>` shows literally, and no `b` element is created.
21. **Status region.** `<div role="status" id="status" class="sr">` is in the HTML and empty at load. Each message replaces the previous text (`textContent =`). The "could not be read" message is set with `setTimeout(…, 250)` after start, so assistive technology hears a change.
22. **No network.**
    - **Code:** the page uses no `fetch`, XHR, WebSocket, EventSource, `sendBeacon`, external fonts, icons or scripts.
    - **CSP:** `connect-src 'none'` enforces this.
    - **Favicon:** the page declares `<link rel="icon" href="data:,">`, so no `/favicon.ico` request is made.
    - **Reloads:** these fetch only the page's own files (the lenient SC10 reading in decisions.md).
23. **Staying current.** On `visibilitychange` to visible, the list is re-rendered with a fresh today, so a page left open overnight shows the right phrases. If a Remove button had focus, the button with the same `data-id` gets it back.
24. **Date line.** Each row shows `Expiry date: ` plus `formatDate(expiry)` with the browser's default locale (no options). The date is built at local noon from its parts, never by parsing the ISO string with `new Date(iso)`, which would read it as UTC.
25. **Empty state and row layout.** When there are no items, the `ul` has `hidden` and the empty message is shown. With one or more items, the empty message has `hidden`. Each `li` contains, in order, a `div.info` (as in the approved Look B markup) holding these spans in this reading order, then the Remove button:
    - `span.name`
    - a `span.badge.b-exp` "Expired" when expired
    - a `span.badge.b-eat` "Eat first" when eat-first
    - `span.left` with the phrase
    - `span.date` with the date line
    - after the `div.info`: `button.remove[type=button]` with text `Remove`, `aria-label="Remove <name>"` and `data-id`
26. **Clock injection.** Only `main.js` reads the clock, through the injected `now()` (default `() => new Date()`). Every other module takes `today: IsoDate` or `now: Date` as an argument. Unit tests pass fixed values. Browser tests rely on Rule 29.
27. **Start-up order.** `main.js` loads the state, renders the list, sets the note text and attaches listeners in one synchronous pass when the module runs. There is no loading indicator. The form's `submit` handler always calls `preventDefault()`. The form has `novalidate`, and the inputs have no `required`, so the browser's own validation bubbles never appear.
28. **Page skeleton.**
    - **Head:** `<html lang="en">`, `<title>Pantry Timer</title>`, viewport meta, and the CSP meta from Security notes, placed first in `<head>`.
    - **Copy:** exactly the ux.md copy table.
    - **Form:** Name input `id="name" maxlength="100" placeholder="e.g. Milk" autocomplete="off"`, and date input `id="date" type="date"`.
    - **Styles:** focus ring `:focus-visible { outline: 3px solid }`, base text 16 px, controls at least 44 px, `overflow-wrap: anywhere` on names, and no animation (so `prefers-reduced-motion` is satisfied by default).
29. **Browser test environment.**
    - **Context:** a fresh context with `locale: 'en-US'` and `timezoneId: 'Europe/London'`.
    - **Clock:** fix it with `page.clock.setFixedTime(...)` before `goto`. Do not pause timers with `clock.install` (Rule 21 needs timers).
    - **Seeded storage:** for corrupt or blocked cases, seed `localStorage` or override the `localStorage` getter or `Storage.prototype.setItem` with `addInitScript`.
30. **Test-injected CSS.** Because of `style-src 'self'`, a `<style>` with inline content (`page.addStyleTag({content})`) is blocked. Tests that need extra CSS (the AC-J11 text-spacing step) inject it through the CSS object model (`document.styleSheets[0].insertRule(...)` in `page.evaluate`), or use a context with `bypassCSP: true` for that test only.

## Failure modes

| Failure | Detection | Behaviour |
|---|---|---|
| No saved data | `getItem` returns `null` | Empty state, no message (Rule 15) |
| Corrupt, malformed or future-version data | `parseStored` fails validation | Start empty, delayed status message, raw copied to backup, main key kept until the next save (Rules 15, 16) |
| Storage blocked (cookies off, sandboxed frame, some private modes) | `getStorage`, `getItem` or the probe throws | Memory-only, blocked note (Rule 17) |
| Quota full or write refused mid-session | `setItem` throws | Change kept in memory, blocked note (Rule 18) |
| Two tabs open | n/a | Read before write merges changes; the other tab is stale until it acts or reloads (Rule 19) |
| Page left open past midnight | `visibilitychange` | Re-render with the new today (Rule 23) |
| Invalid or odd date from the picker | Rule 9 | Date error, nothing added |
| Markup or control characters in a name | Rules 7, 20 | Controls stripped, markup shown literally |
| Clock or time zone change, DST | Rule 1 | Day count unaffected by time of day or offset |
| JavaScript disabled or module fails to load | n/a | Static page with the empty message and storage note; adding does nothing (no fallback, see Open questions) |
| Browser data cleared, Safari eviction | Not detectable | List gone; the storage note told the user (SC12) |

## Security notes

- **Text-only rendering** (Rule 20). There is no HTML templating anywhere. A unit test (`tests/safety.test.js`) scans `src/*.js` for the banned APIs and `index.html` for inline `<script>` bodies, `<style>` elements, `style=` attributes and `on*=` handler attributes.
- **CSP meta**, placed first in `<head>`:
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`
  - `connect-src 'none'` makes SC10 hold even if a future change adds a fetch.
  - `form-action 'none'` blocks a native submit if JavaScript fails half-way.
  - `frame-ancestors` cannot be set in a meta tag. If the static host allows headers, also send `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` (hosting is an open owner question).
- Also add `<meta name="referrer" content="no-referrer">`.
- **Data:** nothing leaves the device. There are no cookies, analytics or third-party origins. Stored data is never run as code: `JSON.parse` only, then shape validation (Rule 15). Values read back are treated as untrusted, just like user input.
- **Test server:** `scripts/serve.js` is for tests and development only. It binds 127.0.0.1, serves a fixed allowlist (no path joining with request input) and is never deployed.
- **Dependencies:** none at runtime. Dev dependencies are `playwright` and `@axe-core/playwright` only, at exact versions, with a lockfile committed.

## Test notes

- **Unit:**
  - `dates.test.js`: midnight edges, the DST days for Europe/London and America/New_York (time zone set by running the test with `TZ=...` or by building `Date`s with explicit offsets), leap years, invalid dates, years under 1000.
  - `status.test.js`: -2, -1, 0, 1, 3, 4, 30.
  - `items.test.js`: normalisation (controls, trim, 100 code points with emoji at the boundary), validation, a sort with ties, immutability, every branch of `focusAfterRemove`.
  - `storage.test.js`: uses an in-memory fake Storage, and fakes that throw on getter, `getItem` and `setItem`. Cases: missing, corrupt JSON, wrong version, duplicate ids, a bad item, the backup written only once, read before write.
  - `safety.test.js`: the static scan from Security notes.
- **Acceptance:** AC-J1 to AC-J11 from ux.md, verbatim, plus the axe runs (`@axe-core/playwright` injects through Playwright and is not blocked by the page CSP).
- **Manual:** NVDA and VoiceOver hearing "Removed <name>." (ux.md J7 step 5).

## Open questions

1. **Playwright version.** It has to match the Chromium build in `/opt/pw-browsers`. List that directory, pin the `playwright` release whose `browsers.json` names that revision, and set `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. If no exact match is available, use `chromium.launch({ executablePath })`. Never run `playwright install`.
2. **Corrupt backup key (Rule 16).** This is my addition; ux.md only says "starts empty". Keep it, given the data-loss risk?
3. **Read before write between tabs (Rule 19) and re-render on visibility (Rule 23).** Small additions not in ux.md. Keep them, or settle for last-write-wins?
4. **Year range 1000 to 9999 (Rule 9).** This rejects odd picker values such as year 0099 or 20260. Acceptable?
5. **No-JavaScript fallback.** There is none, and adding a `<noscript>` message would be new user text. Leave it out?
6. **Bidi and format characters.** Rule 7 strips only `\p{Cc}`, not `\p{Cf}` (for example U+202E). Each name renders in its own element, so the spoofing risk is low. Strip them too?
7. **Still open from ux.md and decisions.md:** the strict SC10 reading (it would need a service worker), no undo on Remove, the 100-character limit, approval of the new copy, hosting and its headers (`frame-ancestors`), and a privacy statement.
