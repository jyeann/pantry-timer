# Design-approved page: Pantry Timer (pantry-timer-saas-2), round 2

Spec issue: jyeann/pantry-timer#1. Reference: lovable.dev, taken as a look only (no logo, copy, images or font file). Inputs: `design/direction.md`, `design/tokens.json` and `design/refs/lovable.dev/DESIGN.md` from `claude-setup` at 15f3077, plus the owner's screenshot of the lovable.dev home page.

**No look is chosen.** The owner decides. The pick below is a recommendation by the lead agent, **uncalibrated**: an agent vote never passes a design gate (department-scope.md, section 4). The label `design-approved` is the owner's to add.

**Why round 2.** Round 1 was built from the tokens alone and sat a long way from the real site. Round 1 is kept as `design-approved-page.round1.md` and `screens/` (superseded, not for review). Round 2 was measured from your screenshot: [measurements](refs/measurements.md). lovable.dev answers scripted requests with a Cloudflare challenge, so I could not fetch it myself and did not try to get around it. Everything measured comes from one screen (the home page hero), so shapes seen only elsewhere on the site (pricing, app screens, the hero below the fold) are not covered.

## Look variations

Each look has the two key screens. Each file shows the screen filled, then the five other states one under the other: empty, loading, error, disabled, focus.

| Look | What sets it apart | Household list | Sign up |
|---|---|---|---|
| A | Closest to the measured reference: token font stack, card corners 28 px (measured), fields 16 px (my estimate), gradient round mark beside the name | [look-a-household-list.html](screens/round2/look-a-household-list.html) | [look-a-sign-up.html](screens/round2/look-a-sign-up.html) |
| B | Inter, and rounder than the reference (cards 40 px, fields 24 px), same gradient mark | [look-b-household-list.html](screens/round2/look-b-household-list.html) | [look-b-sign-up.html](screens/round2/look-b-sign-up.html) |
| C | Same font and corners as A, with no pink or red: the mark is near-black | [look-c-household-list.html](screens/round2/look-c-household-list.html) | [look-c-sign-up.html](screens/round2/look-c-sign-up.html) |

Edges on white buttons and fields are a muted grey, not the reference's hairline (see below). Side by side with the reference (top left), then A, B, C: [side-by-side-reference-a-b-c.png](screens/round2/checks/side-by-side-reference-a-b-c.png). Screenshots at 600 px and 768 px are in `screens/round2/checks/`.

What changed from round 1, all taken from the screenshot: primary button is a near-black pill with white text and secondary buttons are white pills with a light hairline edge (round 1 had accent-blue); big rounded cards with a soft, mostly downward shadow; muted grey for tagline and meta text; a centred heading and tagline; plain nav with a pill on the right; the gradient is only in a small mark, not a bar, underline or glow.

What you will not see: Camera Plain Variable (licensed, not available here). A and C are drawn in the next font in the stack, Inter. The three looks now differ only a little: corner size (B), and the mark (C).

## The chosen look

Not chosen. Waiting for the owner.

**Recommendation, uncalibrated: A**, with C if you reject pink and red, and B only if you want it softer than the real site.

Pairwise comparison, done against the screenshot and not scored:
- **A against B: A.** A's corners are the measured ones. B overshoots: its 40 px cards are rounder than the reference's card.
- **A against C: A, narrowly.** The only difference is the gradient mark. The reference logo carries the gradient, so A keeps that touch. C is the safe choice if pink and red stay unconfirmed.
- **B against C: C.** B departs from the reference in corner size, C only in colour.

Why this may be wrong: an agent tends to prefer a polished, generic default, the taste profile in `direction.md` is still empty, and the measurements come from one screenshot.

Checked against the reference numerically: the card's shadow at the sides, above and 20 px or more below matches within one or two brightness steps; just under the card edge mine is slightly lighter (C8 against C0 at 1 px). The corner radius is measured at about 26 to 28 px and used as 28 px.

## Key screens

Household list and sign up, as in `ux.md`. Landing and pricing are not designed in this gate. Files in the table above.

Automated checks, all pass on the final files (115 checks, `screens/round2/checks/report.md`): tokens only (every colour, px size and shadow is a value from `tokens.json` or the round 2 proposals), 600 px and 768 px layouts with no horizontal scroll, axe WCAG 2.2 AA with 0 violations, computed text contrast on every text run (lowest 5.10 to 1), targets 44 px or larger, keyboard focus ring on every tab stop, every state drawn, no placeholder copy.

Accessibility review of round 2 (`a11y-architect` role, run by a general-purpose agent because that type is not registered here): [a11y-review.md](screens/round2/checks/a11y-review.md). It covered all six files at 600, 768 and 375 px (18 renders, all viewed), reflow at 320 px, axe on 24 runs (0 violations), contrast computed by hand, keyboard on every file, and the round 1 findings one by one. No look fails AA. After the review I fixed the cheap items and re-ran all checks (115 pass):
- R2-01 button edge: white pill buttons now have a muted-grey edge (6.0 to 1) instead of the hairline (1.7 to 1). This moves a little away from the reference, which has the lighter hairline; the `color.hairline` proposal is now unused.
- R2-02 large text: with text at 200% the add form no longer squeezes or scrolls sideways at 320, 375, 600 or 768 px (24 runs, 0 failures).
- R2-03 disabled button: it stays focusable (`aria-disabled`) and its reason is linked; the sign-up lockout message is a status region.
- R2-05 error-summary links are 24 px high.

Still open, cheap, build-time items: R2-04 (no status message for add and remove results), R2-06 (heading levels in the state gallery, demo only), F-11 (focus should move to the error summary), F-12 (required fields not marked). Not checked: forced-colours mode, a real screen reader, Firefox and WebKit, touch devices, and real Camera Plain Variable metrics.

## Needs director decision

`design/tokens.json` is unchanged. Round 2 adds proposals in `design-tools/tokens.round2.json`. Every proposal and every `to-confirm` token used:

| Token | Status | Used in | What you decide |
|---|---|---|---|
| `color.text-muted` #636363 | proposed, measured | tagline, hints, meta text (6.0 to 1 on white) | Add a muted text colour. The reference has one and the tokens have none |
| `color.hairline` #C5C5C5 | proposed, measured | not used after the review | The reference's button edge. It is 1.7 to 1, under the 3 to 1 for control edges, so buttons use `color.text-muted` instead. Your call: keep AA-safe, or take the reference's lighter edge (a reviewer judged the label enough, arguably) |
| `radius.card` 28 px | proposed, measured | big form cards, all looks | Replace `radius.md` 2.4 px and `radius.lg` 4 px, which are now unused. `radius.sm` is also unused |
| `radius.control` 16 px | proposed, estimate | fields and list rows | Not measured; confirm or give a value |
| `radius.card-lg` 40 px, `radius.control-lg` 24 px | proposed, estimate | look B only | Confirm or drop B |
| `shadow.float` | proposed, fitted to the measured profile | big form cards | Add it next to `shadow.card`, which describes only a small card |
| Primary button fill | uses `color.text` #030303 | all looks | The screenshot reads #191918 and the heading #1B1B1B, against #030303 in the tokens. Screenshots are colour-managed, so this may be a rendering difference; confirm the real value |
| `font.family.sans` | to-confirm | A, C (stack); B (Inter) | Licence Camera Plain Variable, or ship Inter |
| `color.brand-pink`, `color.brand-red` | to-confirm | A and B: the small mark only | Keep as a mark, or drop (look C) |
| Spacing scale 4/8/12/16/32/48/64 | proposed in direction.md | not used | Every gap is built from the confirmed 6, 10 and 24 px (multiples and halves). Confirm, or approve the scale |

## What we're unsure about

1. **Fidelity.** One screenshot, one screen. Not seen: the hero below the fold (a gradient wash may be there), pricing, the app itself, hover and focus looks on the real site, dark mode.
2. **Touch size.** The reference's buttons are about 32 px high. Mine are 44 px (WCAG 2.2 target size and comfortable on a phone), so they look a little bigger than the reference.
3. **Accent blue.** It does not appear on the measured screen. I kept it only for the focus ring and the "Eat first" badge (near-black text on blue, 5.10 to 1). Blue as link or button text fails AA (3.87 to 1 on the page, 4.04 on white), so the token role "links" cannot be met.
4. **Errors, disabled.** There is still no error colour, and rule 3 forbids red for state. Errors use an icon, bold text and a thick border; disabled controls use half opacity (not a token) with the reason written beside them.
5. **Field edges.** Fields use a thin muted-grey border (6.0 to 1), which the reference does not show on its card. It is there for WCAG 1.4.11; the reference itself would fail it. Your call.
6. **Not tokenised:** opacity (disabled .5), the 600 px and 768 px media-query numbers (taken from `breakpoint.*`), widths in `ch` and `%`.
7. **Not done:** landing and pricing screens, widths under 600 px, motion, long real content. The taste profile in `direction.md` is empty.
8. **Process.** `brief.md` and `ux.md` were written by the lead agent in a cut-down form and are not owner-approved.
