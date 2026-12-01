# ADR-0002: localStorage, one versioned JSON document, fail-safe load

## Context
The list must survive reloads (SC9) on one device with no server (brief hard limits). Saved data can be corrupt, written by a future version, blocked by browser settings, or over quota. Losing the user's list silently is the main product risk.

## Decision
One key, `pantry-timer`, holds `{"version":1,"nextId":n,"items":[{id,name,expiry}]}`, with expiry as `YYYY-MM-DD`. Load validates the whole document strictly. If it is unreadable, the app starts empty, tells the user, and copies the raw value once to `pantry-timer.corrupt` before anything overwrites it. Blocked or failing storage drops to memory-only with the ux.md "not letting the page save" note. Every change re-reads the key before writing, so two tabs do not clobber each other.

## Consequences
- Positive: synchronous read before first paint (no loading state), easy to inspect, a clear migration hook (`version`), and no silent data loss on a bad read.
- Negative: about 5 MB quota and no cross-device sync (both out of scope). Safari can evict the data (SC12 tells the user). Another open tab is stale until it acts or reloads.
- Alternatives: IndexedDB (asynchronous, which would need a loading state, and is overkill for tens of rows); one key per item (no atomic write, harder ordering); keeping valid items from a partly corrupt list (more logic, and it conflicts with the ux.md "starts empty" copy).

## Status
Accepted (dark run, LEAD decision; owner not asked)

## Date
2026-11-30
