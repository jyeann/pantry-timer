# Retro (change 1)
Agent: harness-improver (read-only), 33.1k tokens. Proposal, NOT applied (the owner has not asked to change claude-setup this time).

Change: .claude/agents/ux-designer.md, end of step 6 (UI acceptance checks), add: "Each journey starts at the product's entry page (signed in where needed) and reaches every screen by clicking visible links or buttons, including the way back; a check opens a URL directly only for the entry page or a link the person was given (an email link, a pasted invite link, opened in a fresh tab exactly as copied)."
Evidence: reviews.md row 1 (HIGH: settings pages unreachable by clicking; all 67 scripted acceptance tests went straight to /settings/*) and the AMEND on ux.md. Second run in a row where the independent QA walk found what the tests could not.
Measure: count page.goto calls in acceptance/ to anything other than the entry page or a received link (target 0); QA defects of the kind 'unreachable by clicking' or 'link unusable when pasted' (target 0, against 2 of 3 non-LOW findings this run).
Other candidates: (1) test author rules: no two visible tests may make conflicting assertions about the same text or element (J23:89 vs J10:82 led a builder to remove a screen-reader announcement); (2) spec-reviewer: user-facing docs (README, CHANGELOG) must describe the changed product; (3) ux-designer step 3: every action that moves ownership, deletes or cannot be undone gets a confirmation state.
Not proposed: a stub-server check so tests can be proven before the server exists (needs harness work, a human decision).
