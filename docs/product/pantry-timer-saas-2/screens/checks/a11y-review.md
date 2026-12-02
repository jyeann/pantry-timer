# Accessibility review: looks A, B, C (WCAG 2.2 AA)

Reviewer: a11y-architect. Scope: K1 household list and K2 sign up, three looks, at 600 and 768 px. Method: read the CSS and markup of all six files, recomputed every contrast ratio from `tokens.json`, and looked at the 600 px render of look A. I did not rely on `report.md`. No rendered file and no token was edited.

## Differences between the looks (all a11y-relevant facts)

The CSS of the three looks differs in only a few lines, so most findings apply to all three.
- A: Camera Plain then Inter, radius 4 px (cards) and 2.4 px (controls), pink to red gradient bar, rule and glow.
- B: Inter, radius 24 px (cards) and 10 px (controls), same gradients as A.
- C: same radii as A, no gradients, the top bar is `color.text`.

## Contrast table (computed, WCAG relative luminance)

| Pairing | Where used | Ratio | Needed | Result |
|---|---|---|---|---|
| text on surface | body, headings | 19.77 | 4.5 | pass |
| text on card | cards, inputs, secondary buttons | 20.62 | 4.5 | pass |
| text on accent | primary button, "Eat first" badge | 5.10 | 4.5 | pass |
| card (white) on text | "Expired" badge | 20.62 | 4.5 | pass |
| accent as focus ring on surface | focus ring | 3.87 | 3 | pass |
| accent as focus ring on card | focus ring in cards | 4.04 | 3 | pass |
| accent fill on card | primary button, badge edge | 4.04 | 3 | pass |
| accent fill on surface | not used directly | 3.87 | 3 | pass |
| accent link underline on card/surface | all links | 4.04 / 3.87 | 3 | pass |
| accent as text on surface | not used | 3.87 | 4.5 | would fail |
| input border (`text`, 1 px) on card | all inputs | 20.62 | 3 | pass |
| card edge (shadow ring 0.5 px, 8% black) on surface | cards | about 1.1 | none for a text-only card | see F-02 |
| secondary button white on white card, edge from shadow only | Remove, Try again | about 1.1 | 3 if boundary is needed to identify the control | see F-02 |
| pink on surface, red on surface | decoration only | 2.38 / 3.64 | not text | OK as decoration, see F-06 |
| disabled controls at opacity .5 | disabled states | about 2 | exempt | exempt, see F-09 |

## Findings

| ID | Severity | Where | WCAG | What to change | New token needed? |
|---|---|---|---|---|---|
| F-01 | Medium | All looks. Secondary pill buttons ("Remove", "Try again") are white on a white card. Their only edge is the 0.5 px 8% shadow ring (about 1.1:1), visible in the 600 px render as a faint outline. | 1.4.11 Non-text Contrast (arguable; the text label at 20:1 identifies the control, but the button affordance is weak, and some auditors fail this) | Give secondary buttons a 1 px solid `color.text` border like the inputs, or place them on `color.surface`. Keep `shadow.card` as decoration only. | No |
| F-02 | Info | All looks. Card edges (about 1.1:1). | 1.4.11 | No change needed. Cards are text containers, not controls, so no 3:1 edge is required. Record the decision so nobody later relies on the shadow as a control boundary. Input boundaries are fine (1 px `color.text`, 20:1; thick border when invalid). | No |
| F-03 | Medium | All looks, K1 loading state. `.skel` placeholder bars use `color.surface` on `color.card` (1.04:1), so sighted users see almost nothing. The text "Loading your list..." carries the state, with `role="status"` and `aria-busy`. | 1.4.11 does not strictly apply (decorative), but the loading state is nearly invisible | Keep the text as the signal. Either drop the bars, or give them a visible tone. A visible tone needs a neutral grey the palette lacks. | Yes, a mid neutral grey (only if bars are kept) |
| F-04 | Low | All looks, K2 loading. Submit becomes disabled with "Creating account..." and a spinner. There is no live region, so a screen reader is not told the form is busy or that it finished. The ux rule asks for a status region. | 4.1.3 Status Messages | Add a persistent `role="status"` element on K2 and put the in-flight and result text in it. Do not rely on a disabled button for announcements, since it loses focus. | No |
| F-05 | Low | All looks, K1 and K2 disabled state. The reason text ("Free plan holds 30 items...", "Too many attempts...") is visible but not tied to the disabled button, and a disabled button cannot be focused to read it. | 1.3.1, 3.3.1 | Link the reason with `aria-describedby` on the button, or use `aria-disabled="true"` so the button stays focusable and the reason is read. | No |
| F-06 | Low | Looks A and B. `.glow` is a pink radial gradient, absolutely positioned (192 px wide, 144 px high, 48 px above the hero). At 600 and 768 px it clears the h1 and lede, but at narrow phone widths (about 375 px) it will lie under the heading and lede, and it reaches up behind the header nav link. ux.md says pink and red never sit under text. Contrast still passes (black text stays above 15:1), so this is a rule breach, not a WCAG failure. | none (project rule, ux.md) | Anchor the glow so it never overlaps the h1, lede or nav, or hide it below `breakpoint.sm`. Look C already hides it. | No |
| F-07 | Info | All looks. Accent as text colour is not used, which is correct: 3.87:1 on surface fails 4.5:1 for body text. | 1.4.3 | Write a rule: accent is never a text colour, only a fill under `color.text`, a ring, or an underline. Large text (24 px, or 19 px bold) would pass at 3:1, but avoid it. | No |
| F-08 | Pass | All looks. Focus ring is `medium` (3 px) `color.accent`, offset 3 px, via `:focus-visible` and `:focus-within` for the date input. 3.87 to 4.04:1 against the page and card. No sticky header or overlay exists, so nothing obscures focus. The skip link is first and visible on focus. Rings follow the radius, so on A and C the ring around a 2.4 px input is square, on B rounded. | 2.4.7, 2.4.11 | None. Recheck focus not obscured once the real page gets a sticky header or the upgrade dialog. | No |
| F-09 | Pass | All looks. Disabled fields and button at opacity .5 (about 2:1) are exempt from contrast, and the reasons are given in words. The error banner and field errors use icon, bold text, "Error:" for screen readers and a thick input border, so colour is never the only signal. Badges say "Eat first" and "Expired" in words. | 1.4.1, 1.4.3, 3.3.1, 1.4.11 | None. | No |
| F-10 | Pass | All looks. Targets: buttons, nav links and inputs are 44 px high (24 + 2 x 10). The checkbox is 24 x 24 with a 44 px high label that is clickable, which meets 2.5.8 (24 px). Inline links (error summary, "Upgrade to Household") are exempt as inline. Spacing between row buttons is 10 px. | 2.5.8 | None. The 44 px aim in ux.md is met except the bare checkbox (24 px). | No |
| F-11 | Low | All looks, K2 and K1. When two or more errors exist, the summary has `role="alert"` but nothing moves focus to it, and in K1 the Add button's top margin is a calc that sits about 4 px off the input row. | 3.3.1, 2.4.3 (focus order); cosmetic for the margin | In the build, move focus to the summary heading when there are 2 or more errors, and to the field when there is one (matches ux.md). Fix the button offset by aligning the grid to the input row instead of a calc. | No |
| F-12 | Low | All looks. Required fields are not marked. Only "Display name" says "(optional)", so the others are implied required. | 3.3.2 Labels or Instructions | Acceptable as is. Optionally add "required" to the labels or `aria-required`. | No |
| F-13 | Low | All looks. Heading structure in the state gallery: error summary `h3` appears inside a section already headed by `h3` "State: Error"; h1 and h2 are the same size below 768 px. This only affects the demo pages. | 1.3.1 | In the real app use h1 then h2, and a summary heading at the same level as the form's section heading. | No |
| F-14 | Low | All looks. Native date input at 600 px: the "mm/dd/yyyy" text and picker icon fit in the narrow third column in the render, but the column is the tightest point. Not seen to clip at 600 or 768 px. The native picker icon is smaller than 24 px but is part of the user-agent control. | 1.4.10 Reflow, 2.5.8 | Keep the add form single column below 600 px as built. Recheck at 320 px with text zoom. | No |
| F-15 | Info | Looks A and C vs B. Radius differs: A and C 2.4 px controls, B 10 px controls and 24 px cards. B's large corners make the focus ring and 1 px input border look softer but do not change contrast. Small radii are still `to-confirm` in the tokens, and B uses `space-md` and `space-sm` values as radii. | none | Director decision (not an a11y issue). If radius values come from the space scale, record it. | No |

## Items checked with no finding

- 1.4.1 link identification: links use black text with a 3 px accent underline (4:1 against the background), so they are not colour alone.
- 1.3.5 and 4.1.2: inputs carry labels, `autocomplete`, `aria-invalid` and `aria-describedby`; remove buttons carry names that contain the visible word, which is fine for 2.5.3.
- 2.3.3 and motion: the spinner stops under `prefers-reduced-motion`.
- Language and viewport: `lang="en"`, zoom not disabled.
- No horizontal scroll at 600 and 768 px (matches `report.md`).

## Verdicts

- **Look A: pass with changes.** Fix F-01, F-04, F-05 and the glow in F-06 before design-approved.
- **Look B: pass with changes.** Same list as A (F-01, F-04, F-05, F-06). The large radii cause no extra problem.
- **Look C: pass with changes.** Same list minus F-06 (no gradient, no glow). It is the lowest risk against the "pink and red never under text" rule.
