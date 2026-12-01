# TASKS change 1 (hand-written from the planner run; the harness would generate this from GitHub sub-issues)
T1 base freeze + no-dependency scans (R101,R33) | T2 config/modes/clock (R31,34,35,36,97) | T3 DB + migrations (R36,95)
T4 HTTP pipeline, static allowlist, landing/legal/404 shells (R32,37,62,93,94,96,98,100; SC1,22,23)
T5 sign-up, session, CSRF, empty /app (R38,39,48-55,59,61; SC2,3) | T6 sign-in/out + rate limit (R53,56,57,60; SC4) | T7 forgot/reset/outbox (R57,58,59,90,96; SC5)
T8 items API + list + add (R41-44,67,71,72,75; SC6) | T9 remove + Undo (R73) | T10 edit, 410, drafts (R74,78; SC7) | T11 isolation (R41,62; SC12)
T12 invites/join (R39,40,64,65; SC10) | T13 members/leave/transfer (R40,45,47,80; SC11) | T14 plans+limits (R66,68,70; SC13) | T15 stub provider, checkout, webhook (R81-84,86; SC14) | T16 cancel/resume/tick/dev clock (R85,63,35,65; SC15)
T17 account settings (R69,71; SC18) | T18 reminders (R87-90; SC16,17) | T19 export (R91,92; SC19) | T20 account deletion (R46,85; SC20) | T21 import (R79; SC8) | T22 polling/announcer/offline (R76,77,43; SC9)
T23 hardening: width, axe, keyboard, legal, own origin (SC21-23) | T24 archive base acceptance ac-j01..j11 UNCHANGED to acceptance/base-0.1.0/ (git mv): decided by LEAD in the dark run, logged in decisions.md
Builder runs: 1 = T1-T4 (AC-J1) | 2 = T5-T7 (+J2,J3,J5) | 3 = T8-T11 (+J4,J6,J7,J12) | 4 = T12-T16 (+J10,J11,J13,J14,J15) | 5 = T17-T22 (+J8,J9,J16-J20) | 6 = T23 (+J21-J23, full suite)
Test packages: H0 helpers | A1 AC-J1..8 | A2 AC-J9..15 | A3 AC-J16..23 | hidden HA (auth, sessions, CSRF, rate limits, HTTP) | HB (data, households, items, limits) | HC (billing, reminders, export, deletion, sync)
All tickets afk. No hitl: nothing real is built (stubs only).
