# ADR-0006: Sync by polling every 10 s with a household version counter and ETag

## Context
SC9 requires another browser in the same household to see changes within 10 seconds. The brief chose polling over live connections (open question 5). The server is one local process. Browser tests fake timers with `page.clock`.

## Decision
- `households.version` goes up in the same transaction as every change visible in the list: items, import, members, ownership, subscription.
- `GET /api/items` returns the whole live list with `ETag: W/"<householdId>.<version>.<role>.<effectivePlan>"` and answers 304 when it matches.
- The client polls every 10 s while visible, at once on becoming visible, and never while hidden. It diffs against its own state, ignores changes it made itself, and announces others' changes through a 30 s batching announcer.

## Consequences
- **Positive:**
  - No WebSocket or SSE code, which would complicate CSP, proxies and tests.
  - 304s are cheap.
  - Timers are injectable, so the behaviour is deterministic under `page.clock`.
  - Whole-list responses avoid delta bugs (at most 1,000 items).
- **Negative:**
  - Up to 10 s of delay.
  - Each visible tab makes 6 requests a minute.
  - Sending the whole list on each change costs bandwidth at the 1,000-item cap.
  - Removals by others cannot be attributed to a person.
- **Alternatives considered:**
  - Server-Sent Events: live, but long-lived connections and harder tests.
  - WebSockets: more moving parts.
  - Delta sync with tombstones: smaller payloads, but more logic than this size needs (soft-deleted rows would allow it later).

## Status
Accepted (dark run, LEAD decision; owner not asked)

## Date
2026-12-01
