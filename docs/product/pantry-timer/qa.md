# QA (phase 7): first-time-user walk

Walker: e2e-runner (sonnet, medium). It did not write the journey tests and was told not to read `acceptance/`, `tests/`, dot-directories or `design.md`. Chromium via Playwright at 1280, 375, 320 and, as a stand-in for 200% zoom, 640 and 160 CSS px. Screenshots and probes: `scratchpad/qa/`.

Result: no blocking or high defects. 4 minor, 3 nits.

## Worked as intended
Empty first visit, sort order across expired / today / tomorrow / 365 days / 29 Feb 2028 ("456 days left"), badges only where due, markup and emoji names shown as literal text with no console errors, long names wrap at every width, rapid double Enter adds one item, empty and whitespace-only submit show inline errors, reload keeps the list, `localStorage.clear()` mid-session then add works, duplicates remove one at a time, dark mode legible, keyboard order correct, no horizontal scroll at any width.

## Defects and decisions
| # | Sev | Defect | Decision |
|---|---|---|---|
| 2 | minor | Corrupt saved data is swallowed: page shows the normal empty state with no visible warning, and the next add overwrites it. Cause: ux.md and design.md put the message only in the visually hidden status region. | **FIXED** (back to build): ux.md and design.md Rule 15 amended; same sentence shown in visible `p#unreadable`. AMEND logged in decisions.md. |
| 1 | minor | A second open tab does not update live; stale rows can mislead until the next add or reload. The next add merges correctly (nothing lost). | Logged. By design (Rule 19, no live sync). Owner question: keep? |
| 3 | minor | At 160 CSS px (emulating 320 at 200% zoom) the date input is cramped and the last digit clipped; badges stack. Emulated by viewport width, not true zoom. | Logged, unconfirmed. |
| 4 | minor/nit | Dates show in the browser locale (e.g. 2/29/2028), unpadded and ambiguous for D/M users. | Logged. By design (Rule 24, ux.md). Owner question: fixed format? |
| 5 | nit | Expired rows carry two badges plus "expired N days ago"; Remove buttons are heavy on a long list. | Logged. Matches brief SC5 and SC6. |
| 6 | nit | Names are cut at 100 characters with no message; duplicates allowed with no hint. | Logged. Matches design. |
| 7 | nit | Four Tab presses from Name to Add item because the date input has three segments. | Logged. Browser behaviour. |

## What scripted journeys would likely miss (walker's view)
Cross-tab staleness, corrupt storage, locale and time-zone display, real browser zoom, visual judgement (clutter, weight, contrast, focus visibility), a page left open past midnight (partly covered by the visibility re-render, not when the tab stays visible), mobile-browser date pickers, real screen-reader announcements.

Not done: real zoom, real screen readers (NVDA/VoiceOver, AC-J7 step 7 is manual by design).
