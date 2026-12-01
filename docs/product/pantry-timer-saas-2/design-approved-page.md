# Design-approved page: Pantry Timer (pantry-timer-saas-2)

Spec issue: jyeann/pantry-timer#1. Reference: lovable.dev, taken as a look only (no logo, copy, images or font file). Inputs: `design/direction.md`, `design/tokens.json` and `design/refs/lovable.dev/DESIGN.md` from `claude-setup` at commit 15f3077.

**No look is chosen.** The owner decides. The pick below is a recommendation by the lead agent, **uncalibrated**: an agent vote never passes a design gate (department-scope.md, section 4). The label `design-approved` is the owner's to add.

## Look variations

Each look has two key screens. Each file shows the screen filled, then the five other states one under the other: empty, loading, error, disabled, focus. Open the files in a browser; narrow the window to 600 px and 768 px to compare.

| Look | What sets it apart | Household list | Sign up |
|---|---|---|---|
| A | Strictest to the reference: the token font stack (Camera Plain Variable, then Inter), the token corner sizes (2.4 px controls, 4 px cards), pink and red gradient accents | [screens/look-a-household-list.html](screens/look-a-household-list.html) | [screens/look-a-sign-up.html](screens/look-a-sign-up.html) |
| B | Inter, and larger corners (24 px cards, 10 px controls), with the same gradient accents | [screens/look-b-household-list.html](screens/look-b-household-list.html) | [screens/look-b-sign-up.html](screens/look-b-sign-up.html) |
| C | Same font and corners as A, with no pink or red anywhere | [screens/look-c-household-list.html](screens/look-c-household-list.html) | [screens/look-c-sign-up.html](screens/look-c-sign-up.html) |

Screenshots at 600 px and 768 px, full page: `screens/checks/look-<a|b|c>-<household-list|sign-up>-<600|768>.png`.

What you will not see: Camera Plain Variable. It is licensed and not available here, so A and C are drawn in the next font in the stack, Inter. Until it is licensed, A and B differ in corner size and not in font.

## The chosen look

Not chosen. Waiting for the owner.

**Recommendation, uncalibrated: B**, with C as the fallback if you reject pink and red.

Pairwise comparison (side by side, not scored):
- **A against B: B.** The direction describes a "rounded feel", and its own notes say the 2.4 px and 4 px corners look too small. In A the cards and fields look square; in B they look like the reference. B also uses a font we can ship without a licence decision.
- **B against C: B, narrowly.** The gradients are a thin bar, a short underline and a soft glow, all away from text, so they add brand feel without hurting readability. C is the safest on the "pink and red are decoration only" rule, but its top bar turns black, which is heavier than the reference. If the director dislikes pink and red, C loses little.
- **A against C: C.** The only difference is the gradients, and C avoids the unconfirmed colours.

Why this may be wrong: an agent tends to prefer a polished, generic default. The taste profile in `direction.md` is still empty (the "Liked" and "Disliked" rows say "add"), so there is no rubric to judge against. Treat this as a prompt for your own look.

## Key screens

Chosen as the key screens in `ux.md`: the household list is where people spend time; sign up is the first form they meet. Landing and pricing are not designed in this gate.

- Household list (J2, J3, J4): the shared list, soonest first, word badges "Expired" and "Eat first", add form, free-limit message. Files in the table above.
- Sign up (J1): email, password, display name, terms, error summary, in-flight and locked states. Files in the table above.

The automated checks all pass on the final files: `screens/checks/report.md` (123 checks).
- Tokens only: no raw hex, px size or shadow outside `tokens.json`, in all 6 files.
- Layouts at 600 px and 768 px: no horizontal scroll.
- Targets 44 px or larger, a visible keyboard focus ring on every tab stop.
- axe WCAG 2.2 AA: 0 violations at both widths.
- Text contrast computed on every text run: lowest 5.10 to 1.
- Every state drawn, no placeholder copy.

Accessibility review (`a11y-architect` role): `screens/checks/a11y-review.md`. No look fails AA; its fixes F-01, F-03, F-04, F-05 and F-06 are applied. It also lists F-11 (focus does not move to the error summary yet), F-13 (heading levels in the state gallery) and F-12 (required fields not marked), still open and cheap. The review did not run axe, and it did not render looks B and C or the 768 px width itself. The automated checks cover those.

## Needs director decision

Every `to-confirm` token I used, and what I did with it:

| Token | Used in | What you decide |
|---|---|---|
| `font.family.sans` (Camera Plain Variable, Inter) | A and C (stack as given); B (Inter only) | Licence Camera Plain Variable, or ship Inter |
| `radius.md` 2.4 px | A and C: fields | Real corner size for fields |
| `radius.lg` 4 px | A and C: cards | Real corner size for cards |
| `radius.sm` 0.5 px | not used | Drop it, as it looks like a hairline |
| Larger corners for B | B: cards 24 px, fields 10 px | These reuse `space.md` and `space.sm`. They are not radius tokens; confirm or give real values |
| `color.brand-pink` | A and B: top bar, underline, soft glow | Keep as decoration, or drop (look C) |
| `color.brand-red` | A and B: same | Same |
| Spacing scale 4/8/12/16/32/48/64 | not used | I built every gap from the confirmed 6, 10 and 24 px (multiples and halves, e.g. 3, 12, 44, 48). Confirm that, or approve the proposed scale |

## What we're unsure about

Tokens I had to leave out or could not satisfy, and what I did instead:
1. **Accent as text colour.** `#4B73FF` on the page background is 3.87 to 1 and on white 4.04 to 1, both under the 4.5 needed for normal text. So the token role "links" cannot be met: links are near-black with an accent underline. White text on accent fails the same way, so accent-filled buttons carry near-black text (5.10 to 1).
2. **Primary button colour.** Direction rule 2 says buttons are `color.card` (white). I made the primary action accent-filled (the token's own role "primary highlight") so it stands out; other buttons are white. Confirm or overrule.
3. **Error state.** Rule 3 forbids pink or red for state, and there is no error colour. Errors use an icon, bold text, a thick field border and the word "Error" for screen readers. Colour is never the signal.
4. **Disabled and muted.** There is no muted or disabled colour token. Disabled controls use half opacity (not a token) with the reason written beside them, and text hierarchy uses size and weight only.
5. **Field and button edges.** The `shadow.card` ring is about 1.1 to 1 against the page, under the 3 needed for controls (WCAG 1.4.11). Fields and white buttons got a thin near-black border, which conflicts with rule 5 (no flat border). Needs your call.
6. **Loading placeholders.** Grey bars would need a new token (the surface-on-white bars were nearly invisible), so loading shows only the words "Loading your list...".
7. **Not in `tokens.json`:** opacity (disabled .5, glow .25), the 600 px and 768 px media-query numbers (taken from `breakpoint.*`), and widths in `ch` and `%`.
8. **Look C's top bar** is near-black (the text colour), since pink and red are removed.
9. **Not done:** landing and pricing screens, dark mode, widths under 600 px, motion, real content length. The taste profile in `direction.md` is empty.
10. **How this was made:** `brief.md` and `ux.md` were written by the lead agent in a cut-down form, not by `product-scoper` and `ux-designer`, and are not owner-approved. The `a11y-architect` agent is not registered in this session, so a general-purpose agent did the review from its role file.
