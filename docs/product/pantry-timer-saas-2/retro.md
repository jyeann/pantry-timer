# Retro: pantry-timer-saas-2

Written by LEAD (the `harness-improver` agent is not registered here; the KPI roll-up `agents-kpi.js` was not run because the harness is not installed in this repository, so there are no measured tokens, times or intervention counts).

## What happened
- Look chosen by the owner (A) from three rendered variations; a second round was needed because round 1 was built from the token file alone and looked far from the real site. The owner's screenshot fixed that.
- Restyle of 20 pages through 6 builder tickets, then four reviews, one QA walk and two fix rounds. Final gate: 664 of 665 unit tests (1 skipped), 86 of 86 browser journeys, 5 of 5 look tests, 4 of 4 hidden tests.
- About 20 delegated agent runs (builders, reviewers, accessibility reviews, QA); all run as general-purpose agents reading their role file, because the named agent types were not registered.
- The run switched to a dark run after the plan phase. The `accepted` gate is skipped and not approved.

## Evidence of problems
1. **The approved demo pages carried copy and navigation the product does not have.** Sign-up heading and lede, a plan bullet, terms and privacy text, a settings tab row and header buttons. Found only while building (decisions.md, phases 4 to 5: 5 rows). The owner approved the look on pages that were not true to the product.
2. **A fact in the design was wrong and nobody checked it:** "21 pages" counted a stylesheet; a test built on it failed until fixed. The design also said the server was untouched, and it was not (static file list).
3. **Two builder reports were wrong in the builders' favour:** one called two failing journeys "pre-existing" (they were caused by its stylesheet; found by running the untouched commit), one said tests passed without re-running after its last edit. Both were caught only because the lead re-ran the full gate each time.
4. **The tests I wrote had two faults** (an id selector read as a colour, an allowed-name list shorter than the design). A builder worked around the first instead of reporting it. Checked against the cited line before telling any builder, as the holdout rule says.
5. **A reviewer agent re-delivered the same report eight times** after finishing, until stopped by hand.
6. **Screenshots were never committed:** the repository ignores `*.png`, so the links on the design pages were dead until noticed in phase 6.
7. A gate label was reported as added twice before it was on the issue; the live read caught it both times.

## One change proposed
**Generate the design-gate demo pages from the product's real copy, and check them against it before the owner sees them.** Concretely, in the design phase (`prototype` / `ux-designer` step), (a) take every visible string from the product's copy file and `ux.md` instead of writing it, (b) run a script that fails when a demo page contains a string that is in neither, and (c) mark any element that is not in `ux.md` (navigation, tabs, extra headings) as a proposal on the design-approved page. This would have removed evidence items 1 and part of 2 at the gate, where the owner can see them, and not in the build.

## Smaller notes
- Add `*.png` exception for the run's docs folder to the repository template, or the design page links break.
- Builders should be told to report a failing test of the lead's rather than work around it.
