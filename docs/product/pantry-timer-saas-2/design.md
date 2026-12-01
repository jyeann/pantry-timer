# pantry-timer-saas-2: system design (phase 3)

Written by LEAD, not by the read-only `architect` agent (that type is not registered in this session). Needs the owner's judgement at `spec-approved`.

Sources: `brief.md`, `ux.md` (key screens), `design-approved-page.md` (look A, all 16 pages, approved at the design gate), the product it restyles (`../pantry-timer/changes/1/design.md` and `ux.md`, whose behaviour, copy, ids and ARIA are the hard requirements), and `design-tools/` (the generator that drew the approved pages).

## What this run is

The SaaS product already exists in this repository: a Node server, a SQLite database, 21 static pages and the plain-JavaScript client. This run changes how every page looks, to the approved look A, and nothing about what it does. No new endpoint, table, route or string. Where the approved demo pages and the built product differ in behaviour, the built product and its `ux.md` win and the demo is the one that is wrong.

## Stack

Adapter: node (proven)

- **Pick: `node` adapter, the stack the product already runs.** Plain JavaScript on Node 22, standard-library HTTP server and SQLite, tests on `node:test`, browser journeys on Playwright with axe. No runtime dependencies are added.
  - Why: the work is stylesheet, markup classes and one small build script. Nothing here needs a framework or a bundler.
- **Alternative 1: `vitest-stryker` (experimental), moving the client to Vite and React.** Rejected. It means a bundler, a build step and a rewrite of every page for a change that is only visual. The 26 existing journey tests drive the current markup.
- **Alternative 2: a CSS framework (for example Tailwind) on the current stack.** Same adapter and same gate support. Rejected: it adds a build step and a dependency, and the look is already specified as tokens.

| Check | Runs here? | How |
|---|---|---|
| Unit and integration tests | yes | `npm test`. Baseline 2026-12-01: 655 of 657 pass, 1 skipped, 1 fails only because the Playwright dev dependency is not installed in this container |
| Acceptance journeys with axe (AC-J1 to AC-J26) | yes, after installing dev dependencies | `npm run test:acceptance`, Chromium from `/opt/pw-browsers` |
| Coverage | approximate | `npm run test:coverage`, Node's experimental coverage |
| Holdout | by hand only | `npm run test:holdout` |
| Mutation, test-quality, replicates, type check | no | `verify.js` is not installed here |

Weaker gate: `verify.js`, mutation, test-quality, replicates and type check are not run. The same weaker gate was accepted for change 1. Recorded in `decisions.md`.

## Architecture

```
design/tokens.json            director's tokens (snapshot of claude-setup 15f3077)
design/tokens.proposed.json   proposals measured from the reference (not approved)
        |  scripts/build-tokens.js   (new, no dependencies)
        v
public/tokens.css             generated custom properties, committed
public/app.css                rewritten: component rules that use only var(--token)
public/*.html, src/client/*   class names only; behaviour, ids, ARIA and copy unchanged
```

- **Tokens are data, CSS is generated from them.** `build-tokens.js` turns the token files into `tokens.css`. `app.css` may only use `var(--...)` for colour, size, radius and shadow. A unit test fails the build on a raw colour, a pixel size or a shadow outside the tokens, and on a `tokens.css` that is out of date. This is the check the design pages already passed.
- **Components, not pages.** The approved pages use 14 components: page frame (skip link, dev bar, header, footer), hero, big card, row card, field with hint and error, password field with show button, buttons (primary, plain, wide, busy, disabled-with-reason), badge, notice and banner, error summary, switch, members table and card list, dialog, subnav. `app.css` implements each once. The demo stylesheet in `design-tools/build3.cjs` is the reference implementation.
- **Responsive.** Layout changes at 600 px and 768 px from the breakpoint tokens; the members table switches to cards by its own width in text units, so large text never forces sideways scroll.
- **Own origin only (SC23).** Nothing is loaded from another host. See ADR 0002 for the font.

## Files that change

- New: `design/tokens.json`, `design/tokens.proposed.json`, `scripts/build-tokens.js`, `public/tokens.css`, one test file for tokens-only CSS and freshness, the font file (see ADR 0002).
- Rewritten: `public/app.css`.
- Class names and wrapper elements only: the 21 pages in `public/` and the markup the client builds in `src/view.js`, `src/client/*-view.js` and `src/client/pages/*`.
- Server: one line in the security headers (`font-src`), only if the owner approves the self-hosted font.
- Not touched: server logic, repositories, migrations, API, sync, billing, mail, `src/dates.js`, `src/status.js`, `src/items.js`, every user-visible string.

## Interfaces

No API or function signature changes. The contracts the restyle must keep:
- every element id, `name`, label text, accessible name, ARIA attribute and focus rule in `changes/1/ux.md` and the 26 acceptance tests;
- the exact copy (a copy test already pins it);
- focus order, the skip link target, the single status region and the dialog rules.

## Data model

None. No migration.

## Failure modes

| Failure | What the person sees | Guard |
|---|---|---|
| Font file missing or blocked | The next font in the stack; the layout holds | fallback stack; layout checked with the fallback |
| `tokens.css` out of date | Wrong colours | freshness test fails the build |
| A page keeps old class names | Unstyled block | acceptance run visits every route; screenshot walk in QA |
| Large text or narrow screen | Layout breaks or scrolls sideways | checks at 320, 375, 600 and 768 px and at 200 percent text, as for the demo |
| Dark mode setting on the device | Light look only (ADR 0003) | stated on the spec page |

## Security notes

- **Content-Security-Policy.** Today it forbids fonts entirely. Self-hosting the font (ADR 0002) changes `font-src` from none to the site's own origin. Nothing else in the policy changes. Needs `security-reviewer`.
- No new inputs, no new scripts, no new requests. Inline styles stay forbidden (`style-src 'self'`), so all styling is in the stylesheets.
- The font file is under the SIL Open Font License; the licence text ships with it.

## Testability

- Existing: unit tests (655 pass at baseline) and the 26 browser journeys, which must stay green except the dark-mode pass in AC-J21 (ADR 0003, needs an `AMEND:` line in `decisions.md`).
- New: tokens-only and freshness tests for the CSS; a contrast test over the token pairs the pages use (text on page, text on card, muted text, text on black, text on accent, focus ring); layout checks at 600 and 768 px.
- Judged by people, not tests: how close each built page is to its approved page. QA walks every page next to its demo.

## Open questions for the owner

1. **Font:** self-host Inter (default), system fonts only, or licence Camera Plain Variable (spend).
2. **Dark mode:** light only (default) or design dark tokens first as a separate design step.
3. **Proposed tokens:** adopt `text-muted`, `radius.card`, `radius.control` and `shadow.float` as the product's tokens, or amend them.
4. **Near-black value:** `#030303` from the tokens, or `#191918` read from the screenshot.
5. **Pink and red mark:** keep the round gradient mark, or drop it (look C's black mark).
6. **Landing and the 15 pages never seen on the real site:** accepted as following the look by rule.
