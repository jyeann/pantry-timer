# Tokens: look 1, Masking tape (recommended, not approved)

Source mock: [look-1-masking-tape.html](look-1-masking-tape.html). System fonts only, nothing loaded from another host.

## Colour custom properties

Set on `:root`; the dark values go inside `@media (prefers-color-scheme: dark)`.

| Property | Light | Dark | Use |
|---|---|---|---|
| --enamel | #F2F3F0 | #16191F | page background |
| --marker | #1D2334 | #E8EAEE | body text, Expired badge fill, borders of badges, toast and warning bar |
| --pencil | #4F5665 | #A8AEBA | secondary text (counter, meta, notes, hints), input border |
| --tape | #E6D6A2 | #5A4F33 | tape label background (time-left phrase only) |
| --tape-ink | #1D2334 | #F6EDCF | text on tape |
| --biro | #2A4A99 | #A3B8F2 | links, primary button fill, quiet button text, focus ring |
| --on-biro | #FFFFFF | #101624 | text on primary button |
| --line | #C9CCD3 | #3A404C | row separators, quiet button border (decorative; never the only boundary of a control's meaning) |
| --field | #FFFFFF | #1E222A | input and toast background |
| --warn-bg | #FFF6D6 | #2E2A1C | limit warning background |

All text pairs above are at least 4.5:1 in both schemes (marker on enamel, pencil on enamel, tape-ink on tape, biro on enamel, on-biro on biro). Verify with axe in both schemes during build.

## Type

- UI and body: "Avenir Next", "Segoe UI", system-ui, sans-serif.
- Tape label only: ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", sans-serif, weight 700.
- Scale (px): 14 meta, hints, footer, counter notes / 16 body, labels, buttons / 20 h2, item name, tape label, wordmark / 28 h1 / 36 landing h1.
- Line height: 1.5 body, 1.2 headings and tape.
- Weights: 400 body, 600 labels and quiet buttons, 700 headings, names, badges, primary buttons.
- Measure: content column max 34rem (about 65 characters); app and sign-up column 23.4375rem on the mock to show 375 px, fluid in the build.

## Spacing

Base unit 4px. Used steps: 4, 8, 12, 16, 24, 28 (h2 top margin). Page side padding 16px. Row padding 16px top and bottom. Gap between Edit and Remove 8px.

## Radius and borders

- Inputs, buttons, toast: 8px.
- Badges: 4px.
- Tape: no radius; torn ends via clip-path polygon(2% 0, 98% 4%, 100% 50%, 97% 100%, 1% 96%, 0 45%).
- Tape tilt: rotate(-1.2deg) on odd rows, rotate(0.8deg) on even rows. Set to 0 under prefers-reduced-motion if the owner asks; it is static, not animated.
- No shadows anywhere.

## Focus ring

outline: 3px solid var(--biro); outline-offset: 3px; on :focus-visible for every interactive element. Never removed.

## Controls

- Every button, input and standalone link: min-height 44px, min-width 44px.
- Primary button (Add item, Undo, Create account, Sign up free, plan buttons): background --biro, text --on-biro, weight 700, padding 8px 20px.
- Quiet button (Edit, Remove, Account, Show password, header nav links): transparent, text --biro, 1px border --line, weight 600, padding 0 12px.
- Inputs: 1px border --pencil, background --field; invalid state 2px border --marker plus visible error text.

## Status styles (always words; colour is never the only signal)

- Time left (tape): the exact phrase from ux.md in the tape style above, shown on every row, first in the row.
- Expired badge: text "Expired", background --marker, text --enamel, 2px border --marker, 14px bold, padding 0 8px, radius 4px.
- Eat first badge: text "Eat first", transparent, text --marker, 2px border --marker, same size. An expired item shows both badges as separate elements.
- Field error: bold text under the field, 4px left bar --marker, padding-left 8px.
- Limit warning ("N left on Free..."): background --warn-bg, 4px left bar --marker, padding 8px 12px.
- Undo toast: in normal flow right after the list (not fixed), 2px border --marker, background --field, radius 8px, text left and primary "Undo" button right.
- TEST BUILD tag in footer: 2px border --marker, bold. TEST MODE and Draft banners (not drawn in the mock) use the same pattern as the limit warning with real text, at least 4.5:1.

## Layout

- Single column from 320 to 599 px. From 600 px the add form sits in one row and the plan cards sit side by side.
- Long names: overflow-wrap: anywhere, never truncated. Markup shown as text.
