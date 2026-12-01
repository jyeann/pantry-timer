# Reviews: pantry-timer-saas-2 (phase 6, dark run)

Four independent reviewers read the restyle (commit ffce3e9 to HEAD) in parallel: code, security, accessibility, performance. Each was given `../pantry-timer/changes/1/ux.md` as the hard requirement list. The `code-reviewer`, `security-reviewer`, `a11y-architect` and `performance-optimizer` agent types are not registered in this session, so each ran as a general-purpose agent reading its role file from `claude-setup`. Full reports: `reviews/code-review.md`, `reviews/security-review.md`, `reviews/a11y-review.md`, `reviews/performance-review.md`.

Counts as reported: code 0 CRITICAL, 1 HIGH, 3 MEDIUM, 7 LOW; security 0, 0, 0, 4; accessibility 0, 1, 1, 8; performance 0, 1, 3, 5.

## What was done with each CRITICAL, HIGH and MEDIUM finding

| Id | Severity | Finding | What happened |
|---|---|---|---|
| a11y F-01 | HIGH | The alert dialogs (remove member, make owner, cancel plan) are cut off at 400 percent zoom; the buttons cannot be reached | **Fixed** in the stylesheet (the dialog now fits and scrolls inside the viewport). The same flaw was in the old stylesheet. Checked at 320x256 and 375x667: every button reachable by Tab and by scrolling |
| code R-01 | HIGH | Dark mode is gone; `ux.md` still says light and dark contrast | **Escalated, not applied.** ADR 0003, shown on the spec page you approved with the `spec-approved` label (no comment), chose light only. The dark half of AC-J21 still passes (the page stays light under a dark device setting) |
| perf P1 | HIGH | `Cache-Control: no-store` on everything means the fonts and CSS (about 150 KB) reload on every page | **Escalated, not applied.** Rule 93 of change 1's design mandates `no-store`; changing it is a security-header decision and needs its own review. The product runs on 127.0.0.1 only, so no real network cost today. A change request for a real launch |
| code R-03 / a11y F-07 | MEDIUM / LOW | CSS `order` shows the h1 above the TEST MODE and Dev-only banners (and mail "To" above its heading) while the markup order is the other way round | **Escalated.** Matches the approved pages; the markup order is what `ux.md` (J14) fixes. Tab order and ARIA are unchanged. Owner may choose either |
| code R-04 | MEDIUM | `.addrow` rules defined twice, one dead, layout relied on a margin hack | **Fixed** |
| code R-05 | MEDIUM | About 20 selectors match no markup | **Fixed**: removed after a grep of pages, client code, tests and acceptance tests (the reviewer's `.tag` was in use and was kept) |
| perf P2 | MEDIUM | No compression: the 24 KB stylesheet is 4.7 KB compressed | **Escalated**: a server change, outside a restyle |
| perf P3 | MEDIUM | Fonts discovered late | **Fixed**: preload links for Regular and SemiBold on all 20 pages |
| perf P4 | MEDIUM | The 480 UI weight pulls in a third 45 KB font file | **Escalated** to the director: dropping Medium would render labels in the Regular weight, a visible change from the approved look |
| a11y F-02 | MEDIUM | `ux.md` says focus goes to the h1 after navigation; it does on only 3 of 19 page loads | **Escalated.** Existing behaviour, not changed by the restyle; fixing it may clash with AC-J1.5 (first Tab reaches the skip link) |

## Logged and accepted (LOW)

Not fixed, with reasons in the reports: dialog has no scrim; reasons are not linked to `aria-disabled` buttons (adds ARIA, a behaviour change); faded busy and locked controls at 3.9 to 1 (inactive controls are exempt from the contrast rule); extra live regions in galleries and one doubled invalid-join announcement (pre-existing); words broken mid-letter by `overflow-wrap:anywhere` (required by `ux.md` for hostile names); h1 and h2 the same size under 768 px; the account menu uses `role="menu"` with Tab keys (fixed by `ux.md`, escalated, unchanged); the stylesheet and fonts are not compressed or versioned; `build-tokens.js` ignores unknown groups in the proposals file; navigation links lost their visual current-page cue; the font licence file is Debian's copyright file and is not served; two old documents of change 1 still say "system fonts only" and font-src none (frozen records); ADR statuses are still "proposed" (editing them would void the approved hashes).

A stray `public/fonts/.secret.woff2` that the code reviewer saw was the security reviewer's own probe file; it was deleted and is not in the repository.

Open: CRITICAL 0, HIGH 0, MEDIUM 0, LOW 21
Escalated to the owner and not applied: HIGH 2 (R-01, P1), MEDIUM 4 (R-03, P2, P4, F-02).

Not checked by anyone: a real screen reader, other browsers, forced-colours mode, touch and pinch zoom, the poll and announcement timing, the Undo timer pause, session-expiry draft restore, the end of the export, import, delete and leave flows.
