# pantry-timer-saas-2: spec (phase 4b)

Spec issue: jyeann/pantry-timer#1. Approved at `design-approved` (look A, 16 pages) and `spec-approved` (this scope). Sources: `brief.md`, `ux.md`, `design.md`, `adr/`, `design-approved-page.md`, and the product's own `../pantry-timer/changes/1/ux.md` (the behaviour that must not change).

## Scope
Restyle all 21 pages in `public/` and the markup the client builds, to look A. No new route, API, table or string. Light only (ADR 0003). Inter self-hosted (ADR 0002). Tokens generated and checked (ADR 0001).

## Rules
1. **Tokens.** The director's `design/tokens.json` and `design/tokens.proposed.json` are in the repo. `scripts/build-tokens.js` exports `buildTokensCss(director, proposed)` and writes `public/tokens.css` (committed). Custom property names: `--color-<name>`, `--space-<name>`, `--radius-<name>`, `--shadow-<name>`, `--weight-<name>`, `--text-<name>-size|lh|ls|w`, `--font-sans`. `tokens.css` holds only `:root` and `@font-face`, and declares `color-scheme: light`.
2. **Stylesheet.** `public/app.css` uses only `var(--...)` for colour, size, radius and shadow; pixel sizes only inside breakpoint queries (600 px and 768 px); no dark scheme, no `@import`.
3. **Pages.** Every page links `/tokens.css` then `/app.css`, keeps no inline style, keeps the skip link first.
4. **Look values** (computed, from the approved pages): page background `#FBFAF8`; headings `#030303`, centred, Inter; big cards white with 28 px corners and the float shadow; fields and rows 16 px corners; main action a black pill (white text, fully round, 44 px or taller); plain buttons white pills with a muted-grey edge; focus ring 3 px accent; secondary text `#636363`.
5. **Font.** One Inter variable font file under `/fonts/`, family name `Inter`, with its licence file; `font-src 'self'` in the policy; the static table serves `/tokens.css` and `/fonts/*.woff2` (type `font/woff2`). Nothing loads from another origin.
6. **Members.** At 600 px and up the members list is a table; narrower, a card list; the table is not exposed when the cards are.
7. **Unchanged:** behaviour, ids, labels, accessible names, copy (`tests/copy.test.js`), focus order, API.

## Tests (written before any code; RED today)
- `tests/look-tokens.test.js`: rules 1 to 3 and the colour pairs.
- Amended: `tests/safety.test.js` (look test), `tests/http-units.test.js` (policy, static table), `tests/server.test.js` (tokens served).
- `acceptance/saas-2/ac-look-pages.test.js`: rule 4, 5, 6 on the running server.
- Hidden, not given to the builder: reduced motion, token-only properties, licence ships, skip link first.
- Still required green: all other unit tests and AC-J1 to AC-J26 (AC-J21 runs axe with the dark setting emulated; the page now stays light, and it must still pass).

## Done means
As on the spec-approved page.
