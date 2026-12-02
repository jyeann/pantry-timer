# Design-approved page: Pantry Timer (pantry-timer-saas-2), look A, all pages

Spec issue: jyeann/pantry-timer#1. Reference: lovable.dev, taken as a look only (no logo, copy, images or font file). Inputs: `design/direction.md`, `design/tokens.json` and `design/refs/lovable.dev/DESIGN.md` from `claude-setup` at 15f3077, the owner's screenshot of the lovable.dev home page, and `docs/product/pantry-timer/changes/1/ux.md` for the pages and their copy.

**The owner picked look A** in the session on 2026-12-01 ("pick a"). The lead agent's own recommendation was also A, uncalibrated, so this is not an agent vote passing the gate. The label `design-approved` is still the owner's to add; it has not been added.

History: round 1 (tokens only) and round 2 (measured from the screenshot, three looks) are kept as `design-approved-page.round2.md` and `screens/round2/`; the unchosen looks B and C stay there for the record.

## Look variations

| Look | What sets it apart | Household list | Sign up |
|---|---|---|---|
| A (chosen) | Closest to the measured reference: card corners 28 px, fields 16 px, black pill primary, soft float shadow, gradient round mark | [list](screens/round2/look-a-household-list.html) | [sign up](screens/round2/look-a-sign-up.html) |
| B | Inter, rounder than the reference (40 px and 24 px) | [list](screens/round2/look-b-household-list.html) | [sign up](screens/round2/look-b-sign-up.html) |
| C | Same as A with no pink or red | [list](screens/round2/look-c-household-list.html) | [sign up](screens/round2/look-c-sign-up.html) |

Side by side with the reference: [side-by-side-reference-a-b-c.png](screens/round2/checks/side-by-side-reference-a-b-c.png). Camera Plain Variable is not available (licensed), so A is drawn in Inter, the next font in the stack.

## The chosen look

**A**, chosen by the owner. Measured from the reference: near-black pill for the main action, white pill with a grey edge for the others, 28 px card corners, a soft downward shadow, muted grey for secondary text, a centred heading. The pink and red appear only in the small round mark beside the name.

## Key screens

The two key screens, from round 2, in look A: [household list](screens/round2/look-a-household-list.html) and [sign up](screens/round2/look-a-sign-up.html).

## All product pages

Asked for by the owner after the pick. Every page of `changes/1/ux.md` in look A. Each file shows the main screen, then its states one under the other. Copy comes from `ux.md`.

| Page | Route in ux.md | States drawn | File |
|---|---|---|---|
| Landing and pricing | `/` | main, focus | [look-a-landing.html](screens/all-pages/look-a-landing.html) |
| Sign in | `/signin` | main (signed-out notice), error, disabled (rate limit), loading, focus | [look-a-sign-in.html](screens/all-pages/look-a-sign-in.html) |
| Forgot password | `/forgot` | main, error, sent, loading, focus | [look-a-forgot-password.html](screens/all-pages/look-a-forgot-password.html) |
| Reset password | `/reset` | main, error, too short, expired link, loading, focus | [look-a-reset-password.html](screens/all-pages/look-a-reset-password.html) |
| List: edit, undo, import, limit, offline | `/app` | main (import panel, add form, list with Edit and Remove), edit, undo, limit, offline, import over the limit, focus | [look-a-household-list-more.html](screens/all-pages/look-a-household-list-more.html) |
| Household settings | `/settings/household` | main, free, full (disabled), only member, leave, remove-member dialog, loading, error, focus | [look-a-settings-household.html](screens/all-pages/look-a-settings-household.html) |
| Join | `/join/<code>` | main, invalid, full, already in another household, loading, focus | [look-a-join.html](screens/all-pages/look-a-join.html) |
| No household | `/no-household` | main, loading, focus | [look-a-no-household.html](screens/all-pages/look-a-no-household.html) |
| Plan | `/settings/plan` | free, active, cancelled, after end, cancel dialog, loading, focus | [look-a-settings-plan.html](screens/all-pages/look-a-settings-plan.html) |
| Checkout (test mode) | `/checkout` | main, loading, error, focus | [look-a-checkout.html](screens/all-pages/look-a-checkout.html) |
| Reminders | `/settings/reminders` | on, off, free (locked), saved, error, loading, turned off by email link, focus | [look-a-settings-reminders.html](screens/all-pages/look-a-settings-reminders.html) |
| Account | `/settings/account` | main, error, saved, free, delete mismatch, loading, focus | [look-a-settings-account.html](screens/all-pages/look-a-settings-account.html) |
| Outbox (dev only) | `/dev/outbox` | main, empty, job ran, focus | [look-a-dev-outbox.html](screens/all-pages/look-a-dev-outbox.html) |
| Terms (draft) | `/terms` | main, focus | [look-a-terms.html](screens/all-pages/look-a-terms.html) |
| Privacy (draft) | `/privacy` | main, focus | [look-a-privacy.html](screens/all-pages/look-a-privacy.html) |
| Not found and shared states | J12 and shared states | not found, loading, server down, save failed, retry exhausted, session expired, server error, long content, focus | [look-a-shared-states.html](screens/all-pages/look-a-shared-states.html) |

Screenshots at 375, 600 and 768 px are in `screens/all-pages/checks/`.

## Checks

Automated, all pass on the final files: 305 checks (`screens/all-pages/checks/report.md`).
- Tokens only (the confirmed tokens plus the round 2 proposals); no raw hex, px size or shadow outside them.
- 600 px and 768 px layouts with no horizontal scroll; no sideways scroll either at text-only 200% from 320 to 768 px.
- axe WCAG 2.2 AA: 0 violations.
- Computed text contrast on every text run, targets 44 px or larger, a keyboard focus ring on every tab stop.
- Every declared state drawn, with Focus on every page; no placeholder copy (the draft legal pages and "placeholder price" are the spec's own words).

Independent accessibility review of all 16 pages (`a11y-architect` role, run as a general-purpose agent because that type is not registered here): [a11y-review.md](screens/all-pages/checks/a11y-review.md). 48 renders viewed, axe 0 violations in 64 runs, no High findings, verdict pass with changes. I fixed after it: the "Make owner" button name (2.5.3), the invite-code reading, dialog description and modal, reasons linked to disabled buttons, standalone link size, the Try again control, the dev-bar landmark, the landing title, and the Leave household, Edit, add-form and too-short-password states that `ux.md` asks for.

After the review I fixed the open items and re-checked (305 checks pass; axe including best-practice rules: 0 violations in all 16 files):
- One live status region per page; the state galleries no longer repeat status, test-mode or section landmarks, and no status sits inside a busy region (AP-06, AP-09, R2-04).
- The members table switches to the card list by the width of its box measured in text units, so large text gets the cards and not a sideways scroll; the extra tab stop is gone (AP-10).
- Busy buttons keep full-strength text (AP-11); `main` can take focus from the skip link (AP-15); outbox headings are in order.
- Added what `ux.md` asked for and the first review found missing: an account menu button and its open state, "Back to the list" on settings pages, the exact free-limit message, and the Make-owner dialog (its wording is mine).

Still open, and cannot be closed in static files: dialog focus, Esc, live announcements, timers and typed-confirmation behaviour need the built product. Not checked: a real screen reader, other browsers, forced colours, touch devices, Camera Plain metrics.

Deviations from `ux.md` still in the pages: the landing lacks the "Choose your Eat first window" line, the invite link is a path and not a full address, and the offline message is shortened (the source text is cut off in `ux.md`).

## Needs director decision

`design/tokens.json` is unchanged. Look A uses these proposals from `design-tools/tokens.round2.json` and these to-confirm tokens:

| Token | Status | Used for | What you decide |
|---|---|---|---|
| `color.text-muted` #636363 | proposed, measured | tagline, hints, meta, grey edges and field borders (6.0 to 1) | Add a muted text colour |
| `radius.card` 28 px | proposed, measured | big cards | Replace `radius.md` and `radius.lg`, now unused |
| `radius.control` 16 px | proposed, estimate | fields, list rows | Not measured; confirm |
| `shadow.float` | proposed, fitted to the measured profile | big cards | Add next to `shadow.card` |
| Primary fill = `color.text` | existing token | black pill buttons | The screenshot reads #191918, the tokens #030303; confirm the real value |
| `font.family.sans` | to-confirm | stack as given | Licence Camera Plain Variable, or ship Inter |
| `color.brand-pink`, `color.brand-red` | to-confirm | the round mark only | Keep as a mark, or drop |
| `color.hairline` | proposed | not used (grey edges use `text-muted` for AA) | Keep or remove |
| Spacing scale 4/8/12/16/32/48/64 | proposed in direction.md | not used | Every gap is built from 6, 10 and 24 px; confirm or approve the scale |
| `radius.card-lg`, `radius.control-lg` | proposed | look B only, now unused | Drop |

## What we're unsure about

1. **Fidelity.** One screenshot of one screen. Not seen: the hero below the fold, pricing and the app on the real site, hover and focus looks, dark mode. The 15 new pages follow the look by rule, not by a reference screen.
2. **Touch size.** Buttons are 44 px high; the reference's are about 32 px.
3. **Accent blue.** Not on the measured screen. Used for the focus ring and the "Eat first" badge only. Blue as text fails AA (3.87 to 1).
4. **No error or danger colour,** and rule 3 forbids red for state. Errors use an icon, bold text and a thick border; the delete section uses a thick near-black border, an icon and its heading.
5. **Field edges.** A thin muted-grey border for WCAG 1.4.11, which the reference's card does not show.
6. **Copy written by me.** Where `ux.md` gave none, short text (the terms and privacy sections, some state lines) is mine and needs a human read.
7. **Not done:** dark mode, widths under 320 px, motion, real long content, the built product. `brief.md` and `ux.md` for this slug were written by the lead agent in a cut-down form and are not owner-approved.
