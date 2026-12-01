# Decisions: pantry-timer-saas-2

Spec issue: #1
Look: A (picked by the owner in chat, 2026-12-01; the design-approved label is still the owner's to add)

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Look | A strict reference / B Inter + larger corners / C no gradient accents | pending | Owner chooses (kickoff `look: me`; an agent vote never passes a design gate). Lead recommends B, labelled uncalibrated: A's 2.4 px and 4 px corners look square against the "rounded" reference; B's fonts need no licence; C is the fallback if pink and red are rejected | owner (not yet decided); recommendation by LEAD | one-way |
| Phases 1 and 2 form | full agent runs / cut-down by LEAD | cut-down brief.md and ux.md by LEAD | scoped to the look gate; `product-scoper` and `ux-designer` not run; owner has not approved the scope | LEAD | two-way |
| Key screens | household list, sign up, landing, pricing | household list and sign up | list is the main screen, sign up the first form; both have all six states | LEAD | two-way |
| Primary button fill | white (rule 2) / accent | accent with near-black text | accent is the token's primary highlight; white on accent fails AA (4.04) | LEAD; open for the director | two-way |

## Round 2 (2026-12-01)
Look: A (see Round 3).

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Redo the looks from the real site | keep round 1 / measure the reference and rebuild | rebuild (round 2) | owner pointed out the gap to the real site; round 1 was built from tokens alone | owner asked, LEAD did | two-way |
| Reference source | fetch lovable.dev / use the owner's screenshot | owner's screenshot | the site returns a Cloudflare challenge to scripts; no attempt made to bypass it | LEAD | two-way |
| Token changes | edit tokens.json / overlay file of proposals | overlay `tokens.round2.json`, status proposed | tokens.json is the director's; proposals need sign-off | LEAD; open for the director | two-way |
| Primary button | accent (round 1) / near-black pill | near-black pill, fill `color.text` | measured on the reference; also removes the white-on-accent contrast failure | LEAD; open for the director | two-way |
| Network | leave blocked / add lovable.dev | added lovable.dev and www.lovable.dev to the personal environment "Claude Setup" (approved by the user at the prompt) | needed to try fetching the reference; did not work around the bot challenge | LEAD, approved by the owner | two-way |
| Button edge | reference hairline #C5C5C5 (1.7 to 1) / muted grey #636363 (6.0 to 1) | muted grey | round 2 a11y review R2-01; WCAG 1.4.11 | LEAD; open for the director | two-way |
| Round 2 a11y review | sample / all six files at 600, 768, 375 | all six files, plus reflow at 320 and text-only 200% | owner asked for every page, not one | owner asked, LEAD ran | two-way |

## Round 3 (2026-12-01)
Look: A

| Decision | Options | Chosen | Why | Decided by | Door |
|---|---|---|---|---|---|
| Look | A measured reference / B Inter, rounder / C no gradient | A | owner's own pick in chat ("pick a"); it matches the lead's uncalibrated recommendation, but the owner decided. The gate label `design-approved` is not added | owner | one-way |
| Screens designed | key screens only / every page | every page of the product (16 pages with look A, plus the two key screens from round 2) | owner asked "Design all the product pages too"; changes the kickoff choice `design: key` to every screen | owner | two-way |
| Pages source | invent / `pantry-timer/changes/1/ux.md` | copy and states taken from changes/1 ux.md; where it gave none I wrote short copy and marked it in the page | no new product behaviour | LEAD | two-way |
| Delete-account section | red / heavy border and icon | thick near-black border, icon and heading | rule 3: no red for state | LEAD; open for the director | two-way |
| Members table | table at 600 px and up, cards below | as in ux.md J11, wrapped in a keyboard-scrollable region so large text does not scroll the page | WCAG 1.4.10 data-table exception | LEAD | two-way |
