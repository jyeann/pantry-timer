# Accessibility review, round 2: looks A, B, C (WCAG 2.2 AA)

Reviewer: a11y-architect. Scope: `look-{a,b,c}-{household-list,sign-up}.html` in `screens/round2/` (K1 household list, K2 sign up), filled screen plus five states each. No rendered file, token or build script was edited. Only this file was written. Evidence (PNGs, scripts) is in `/tmp/claude-0/a11yr2/` and is not part of the repo.

## What differs between the looks

A diff of the six files shows the CSS of the looks differs in exactly these lines (everything else, including all markup, is identical apart from id prefixes):

| | A | B | C |
|---|---|---|---|
| Card / control radius | 28 px / 16 px | 40 px / 24 px (controls are full pills at 44 px high) | 28 px / 16 px |
| Logo mark (decorative, `aria-hidden`) | pink to red gradient circle | same as A | solid near-black circle |
| Font stack | Camera Plain Variable, then Inter | Inter | Camera Plain Variable, then Inter |

Every finding below applies to all three looks unless a row says otherwise. None of the three differences changes contrast, target size, focus, reflow or axe results. The glow from round 1 is gone in all three, so A and B no longer put pink or red near text; the gradient mark sits beside the wordmark, never under it.

## 1. Coverage

Rendered with Playwright chromium, full page, no options. 600, 768 and 375 were screenshotted and viewed (18 PNGs, all looked at). 320 was run for axe and reflow but not screenshotted. axe-core with tags wcag2a, wcag2aa, wcag21aa, wcag22aa.

| File | 600 | 768 | 375 | 320 (axe + reflow only) |
|---|---|---|---|---|
| look-a-household-list | yes, 0 violations | yes, 0 | yes, 0 | yes, 0 |
| look-a-sign-up | yes, 0 | yes, 0 | yes, 0 | yes, 0 |
| look-b-household-list | yes, 0 | yes, 0 | yes, 0 | yes, 0 |
| look-b-sign-up | yes, 0 | yes, 0 | yes, 0 | yes, 0 |
| look-c-household-list | yes, 0 | yes, 0 | yes, 0 | yes, 0 |
| look-c-sign-up | yes, 0 | yes, 0 | yes, 0 | yes, 0 |

axe: 0 violations and 0 incomplete in all 24 runs. No horizontal scroll at 320, 375, 600 or 768 at default text size (scrollWidth equals viewport in all 24). axe cannot judge opacity-faded disabled controls, shadows or hairline borders, so the contrast section below is computed by hand.

What I saw in the renders: nothing clipped or overlapping at 600, 768 or 375. K1 add form is three columns at 600 and 768, one column at 375. The "Add item" button lines up with the inputs, including in the error state. Disabled controls are visibly grey. Focus rings are clearly visible on every control in the focus state. Row buttons wrap under the meta text at 375, which is fine. At 375 the Expired and Eat first badges sit left of Remove under the item text; clear.

## 2. Contrast (computed, WCAG relative luminance)

| Pairing | Where | Ratio | Needed | Result |
|---|---|---|---|---|
| text #030303 on surface #FBFAF8 | body, headings | 19.77 | 4.5 | pass |
| text on card #FFF | cards, fields, labels, errors | 20.62 | 4.5 | pass |
| text-muted #636363 on surface | lede (16 px) | 5.76 | 4.5 | pass |
| text-muted on card | hints, item meta, note (14 px) | 6.01 | 4.5 | pass |
| card white on near-black | primary button, "Expired" badge | 20.62 | 4.5 | pass |
| near-black on accent #4B73FF | "Eat first" badge (14 px, weight 600) | 5.10 | 4.5 | pass |
| accent ring on surface | focus ring | 3.87 | 3 | pass |
| accent ring on card | focus ring inside cards | 4.04 | 3 | pass |
| accent ring on near-black (button fill) | ring is drawn 3 px outside the button, so it meets the card, not the fill (5.10 anyway) | 4.04 / 5.10 | 3 | pass |
| accent badge fill on card / surface | badge edge | 4.04 / 3.87 | 3 | pass (text label also carries it) |
| field border text-muted 1 px on card | all text inputs | 6.01 | 3 | pass (round 1 used text, now muted; still fine) |
| invalid field border near-black 3 px | error state | 20.62 | 3 | pass |
| **hairline #C5C5C5 on card** | edge of white pill buttons (Remove, Try again) | **1.73** | 3 if the edge is what identifies the control | **fail, arguable** (R2-01) |
| **hairline on surface** | edge of "Account: Maya" and "Sign in" pills, white fill on page | **1.65** (white fill vs page is 1.04) | 3 | **fail, arguable** (R2-01) |
| disabled field text and primary-button label at opacity .5 | disabled states | 3.90 | exempt (inactive component) | exempt |
| disabled field border at .5 | disabled states | 2.14 | exempt | exempt |
| pink #FF66F4 / red #FF0178 on surface | logo mark only | 2.38 / 3.64 | exempt (logo, decorative, `aria-hidden`) | exempt |
| accent as text colour | not used anywhere | 3.87 on surface | 4.5 | not applicable, keep it that way |

Card edges (0.5 px 8 percent ring, about 1.1:1) and the new float shadow are decoration on text containers, not control boundaries. Not a finding.

I did not measure the border of the native unchecked checkbox (browser default). It looked visibly grey in the renders but I have no number.

## 3. Findings (round 2)

Severity: Medium = should fix before design-approved; Low = fix in the build or note; Info = no change.

| ID | Sev | Files | WCAG | Evidence | What to change | New token the palette lacks? |
|---|---|---|---|---|---|---|
| R2-01 | Medium | all six (Remove, Try again, Account: Maya, Sign in) | 1.4.11 Non-text Contrast (arguable: the text label at 20:1 identifies the button) | The only edge of a white pill button is `--color-hairline` #C5C5C5: 1.73:1 on a white card, 1.65:1 on the page. Visible in every render as a faint outline. Round 1 had 1.1:1 from a shadow, so this is better but still under 3:1. | Use `color.text-muted` (#636363, 6.01 on card, 5.76 on surface) as the 1 px edge, like the inputs already do. Or, if the lighter edge is wanted, record that the hairline is decoration and the label is the identifier, and have the director accept the risk. | No if text-muted is used. Yes only if a lighter edge is wanted: the lightest neutral that reaches 3:1 on both card and surface is about #8C8C8C (3.36 / 3.22). #949494 fails on the page (2.91). |
| R2-02 | Medium | household-list x3 (add form at 600), sign-up x3 (at 375) | 1.4.4 Resize Text, 1.4.10 Reflow (strictly passes at 400 percent zoom, see below; this is about text-only scaling) | Test: text sizes doubled by overriding the text tokens. K1 at 600 px: the 2fr 1fr auto add form leaves the Name field about 30 px wide (see "Spir", "Froz" in `t200-600-look-a-household-list.png`) and the page scrolls sideways by 10 px. K2 at 375 px: 38 px sideways scroll. Fine at 768 and 1280, fine at 600 for K2. Browser zoom to 400 percent (320 px viewport) passes with no scroll, because the media queries use px and the viewport narrows. | Make the add-form column switch depend on available width, not a px breakpoint alone: for example `grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr))`, or set the `@media` breakpoints in em. Add `min-width:0` to grid children so inputs and headings can shrink. | No |
| R2-03 | Low | all six (disabled states) | 4.1.3 Status Messages, 3.3.1; carries round 1 F-05 | The disabled button now has `aria-describedby` to the reason (an improvement). But it is still a native `disabled` button: not in the tab order (Tab skips it, confirmed), so a keyboard or screen reader user in forms mode never lands on it to hear the reason. K1 has a focusable "Upgrade to Household" link next to the reason, which helps. K2 "Too many attempts. Wait 1 minute and try again." is plain text, not `role="status"`, so it is not announced when the lockout starts. | Use `aria-disabled="true"` and block the click, so the button stays focusable and reads its reason. Put the K2 lockout text in a persistent `role="status"` (or `alert`) region and inject the message. | No |
| R2-04 | Low | household-list x3 | 4.1.3 | Loading state: `<div aria-busy="true"><p role="status">Loading your list...</p></div>`. The status sits inside a region marked busy, and some screen readers hold back updates inside `aria-busy`. Also the page has no region for results of Add item or Remove ("Spinach added", "Spinach removed"), although ux.md asks for a status region for results without navigation. | Keep the status element outside the busy container, and add one persistent polite status region for add and remove results. K2 loading is fine: `role="status"` with "Creating your account." (F-04 fixed). In the build, the region must exist before the text is inserted; in these static files the text is already present at load, so this was not testable as a live change. | No |
| R2-05 | Low | sign-up x3 | 2.5.8 Target Size (Minimum) | Error summary links are 20 px high, 24 px apart (pitch 24.0 px, measured: y 1917.4, 1941.4, 1965.4). They pass only through the spacing exception, with the 24 px circles exactly touching. axe passes it. Wrapped links on narrow screens are fine (one target). | Add a few px of space between list items, or `min-height:24px` on summary links, so the pass is not on the boundary. | No |
| R2-06 | Low | all six | 1.3.1, 2.4.6 | Gallery heading structure carried over from F-13: error summary heading "There are N problems" is an h3 inside a section already headed by h3 "State: Error". h1 and h2 are the same size below 768 px. The small "State: ..." tags are real headings at 14 px. | Demo only. In the real app: h1, then h2 sections, summary heading at the section level. Do not ship the gallery. | No |
| R2-07 | Info | all six | 2.4.1 | Skip link works: first Tab stop, visible with ring at (10,10), Enter moves to `#main`, next Tab lands on the first field. `<main id="main">` has no `tabindex="-1"`. Fine in Chromium (verified); older Safari or Firefox may not move the focus start. I tested Chromium only. | Add `tabindex="-1"` to main in the build. | No |
| R2-08 | Info | A, C | none testable | Look A and C name Camera Plain Variable first. It is not loaded in these files, so every render used the Inter fallback. Real Camera Plain metrics may change line wraps and the R2-02 breakpoints. Not checked. | Retest if the font is licensed. | No |
| R2-09 | Info | all six | none | Not tested: forced-colors / Windows high contrast, a real screen reader (NVDA, VoiceOver, TalkBack), Firefox and WebKit, real touch devices, a dark mode (none exists). In forced-colors the card shadows disappear, so only the button hairline and input borders remain as edges. | Test in the build. | No |

Items checked with no finding: text and muted text contrast, accent ring contrast and 3 px width, field borders, error text (icon, bold, hidden "Error: " prefix, `aria-invalid`, `aria-describedby`; not colour alone; suggestions given: "like name@example.com", "Yours has 5") for 3.3.1 and 3.3.3; names and roles (every input has a label, buttons are named, no unlabelled buttons, no duplicate ids per page, 1 h1 per page, `lang="en"`, Remove buttons are "Remove <item>" so the visible word is at the start of the accessible name, 2.5.3 pass; date input has a visible label and exposes its native parts); targets (buttons, links in header, fields 44 px high, checkbox 24 x 24 with a 336 x 44 label; "Upgrade to Household" is an inline link, exempt); 1.4.12 text spacing (line height 1.5, letter 0.12em, word 0.16em, paragraph 2em: no clipping and no sideways scroll on all six, one render viewed); `prefers-reduced-motion` (spinner animation is `none` when reduced, confirmed in K2); 1.4.1 (links underlined in near-black, badges carry words); 2.4.11 (no sticky or overlaying element; elementFromPoint at every tab stop returned the focused control, so nothing covers it; focus ring overlaps the 10 px gaps by at most 6 px).

Keyboard (Chromium, 768 px, tabbed through all six): K1 has 41 stops, K2 25. Each date input shows 4 stops (month, day, year, picker), native. Order matches reading order: skip link, account link, add form, rows (K1); skip, sign in, email, password, display name, checkbox, submit (K2). Disabled controls are skipped by design. Every stop shows a solid 3 px accent outline. The gallery repeats the same controls six times; ignore that, it is the demo.

## 4. Round 1 findings F-01 to F-15

| Round 1 | Round 2 status | Note |
|---|---|---|
| F-01 secondary button edge weak (1.1:1) | **Partly fixed, left open** | Edge is now a real 1 px hairline: 1.73 on card, 1.65 on page. Better, still under 3:1. See R2-01. |
| F-02 card edges not a control boundary | Unchanged (info) | Still decoration. New float shadow on the form card is also decoration. |
| F-03 skeleton bars near invisible | **Fixed** | Bars removed. Loading is one card with the words "Loading your list...". |
| F-04 K2 loading has no status region | **Fixed** | `role="status"` "Creating your account." plus `aria-busy` on the button. Caveat in R2-04. |
| F-05 disabled reason not tied to button | **Partly fixed** | `aria-describedby` added; button still natively disabled, not focusable. See R2-03. |
| F-06 pink glow under text | **Fixed** | No glow element in any of the six. Gradient survives only as a 24 px logo mark beside the wordmark. |
| F-07 accent never a text colour | Unchanged (pass) | Accent is used only as badge fill, ring and focus. |
| F-08 focus ring | Unchanged (pass) | 3 px, offset 3 px, 3.87 to 5.10:1, verified at all stops. |
| F-09 disabled and error signals | Unchanged (pass) | Still words plus icon plus thick border. |
| F-10 target sizes | Unchanged (pass) | Plus new marginal pass on summary links, R2-05. |
| F-11 focus to error summary; add-button offset | **Half fixed** | Button offset now aligns with the input row at 600 and 768 (the calc uses text size, line height and gap, seen in renders). Focus move to the summary needs script, not testable in static files, still a build item. |
| F-12 required fields not marked | **Left** | Only "Display name (optional)". Acceptable. Optionally add `aria-required`. |
| F-13 heading structure in gallery | **Left** | R2-06. |
| F-14 date input at narrow widths | **Left, now partly worse** | No clipping at 320 to 768 at default size, but at 200 percent text the date field is squeezed and Name collapses. See R2-02. |
| F-15 radius differences | **Resolved as a design decision** | Radii now come from proposed tokens (28/16 for A and C, 40/24 for B) and not from the 2.4 px values. Control radius 16 and 24 are estimates, not measured; no a11y effect. |

## 5. Verdict per look

- **Look A: pass with changes.** Fix R2-01 and R2-02 before design-approved; R2-03 to R2-05 are build notes.
- **Look B: pass with changes.** Same list as A. The pill-shaped fields and 40 px cards cause no extra problem (no clipping, ring follows the corner).
- **Look C: pass with changes.** Same list as A. The solid black mark is the lowest risk against the "pink and red never under text" rule, but that rule is already met by A and B in round 2.
