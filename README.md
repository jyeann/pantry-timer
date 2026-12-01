# Pantry Timer

A single web page where you list the items in your pantry with their expiry dates, and it shows what to eat first.
It needs no account, no install and no server, and the list stays in your browser.

## Run it

You need Node.js 22.12 or newer.

```sh
node scripts/serve.js
```

The script prints a `http://127.0.0.1:<port>` address. Open it in a browser.
`scripts/serve.js` is a test and development helper, not part of the product. The page itself is three published paths: `index.html`, `app.css` and `src/`.

## Run the tests

```sh
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install   # skip the browser download where Chromium is already installed
npm test                 # unit tests (Node's test runner)
npm run test:coverage    # unit tests with coverage on the pure logic in src/
npm run test:acceptance  # browser journey tests
```

The acceptance tests need Chromium. Playwright finds it through the `PLAYWRIGHT_BROWSERS_PATH` environment variable, so set that to the folder that holds the browser if it is not in Playwright's default location.

## What it stores, and where

- The list is saved in the browser's `localStorage` under the key `pantry-timer`.
- It is stored only in the browser on that device. Clearing browser data deletes it.
- The page's own screen says this too.

## What is not included

- No accounts, logins or sign-up.
- No sync between devices.
- No notifications or emails.
- No hosting. Where the page is published is not decided yet.
- No privacy statement. The only storage notice is the one on the page.

## Known limits

- A second open tab does not update live. Stale rows can mislead until the next add or reload.
- Dates use the browser's locale, so the format depends on the browser settings.
- Removing an item has no undo and no confirmation.
- The on-screen wording has not been approved by the owner.
