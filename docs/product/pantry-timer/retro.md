# Retro (phase 9)
Agent: harness-improver (read-only). Proposal, NOT applied (owner has not approved changes to claude-setup).

Change: .claude/agents/ux-designer.md line 24, append: "Every error, warning or data-loss state has visible text on screen; a message placed only in a visually hidden or live region does not count as seen (use both when screen readers must hear it too)."
Evidence: qa.md defect 2; decisions.md Phase 7 triage and the AMEND on ux.md.
Measure: re-run phase 2 on brief.md without the fix and check that "Saved data unreadable" gets visible text; count qa.md defects with this cause over the next 3 runs (target 0).
Other candidates: independent agent for the re-walk after a QA fix; pass builder file paths instead of a paraphrase; a check that each state message is visible in a browser test (needs harness work).
Note: single run, not a trend. KPI roll-up (agents-kpi.js) not run: no harness traces in this sandbox; token figures are in real-run-full-report.md.
