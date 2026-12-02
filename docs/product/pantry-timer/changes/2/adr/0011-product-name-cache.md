# ADR-0011: A shared SQLite cache of barcode to name, 30 days for found, 1 day for unknown, no failures

## Context
Owner decision 1 asks for a local cache. The provider's rate limit is unpublished, so the cache is also our main politeness measure. Brief question 2 proposes 30 days, names only; the ODbL question (is the cache a derived database?) is open for owner/legal. Change 1 keeps all state in one SQLite file with numbered migrations (ADR-0003) and a 60 s scheduler tick that already purges expired rows of other tables.

## Options
1. **In-memory map.** Simple, nothing on disk, no legal footprint after restart; but lost on every restart, so repeated upstream calls, and no size control beyond process memory.
2. **SQLite table shared by all households.** Survives restarts; one upstream call per product per TTL for the whole server; size capped by the tick. A household could infer by timing that someone on the server looked up a code recently.
3. **SQLite table keyed by household.** No cross-household timing signal; but up to one upstream call per product per household, and the same public data stored many times.
4. **Cache failures too (short TTL).** Shields upstream during outages; but a transient failure would hide a real product for a while, and the budget's cool-down already protects upstream.

## Decision
Option 2 without failure caching. Table `product_names(code PK, name NULL|1..100, fetched_at, expires_at)` STRICT, migration 3. Found: 30 days. Unknown: `name = NULL`, 1 day (products get added to the database; a person can retry tomorrow). Failures: never stored. The tick deletes expired rows and then trims to 10,000 rows, oldest `fetched_at` first. No user, household, brand, quantity, image or raw response is stored; the barcode is never stored on items (owner answer 3). Responses carry no cache-hit signal.

## Consequences
- Positive: the common case (re-buying the same products) never leaves the machine; bounded size (about 1.5 MB at the cap); restart-safe; easy to wipe (`DELETE FROM product_names`).
- Negative: cross-household timing inference (accepted: public product data, no household named, documented in design.md Security notes); a wrong community name can be served for up to 30 days (the person edits before saving; operator can delete the row); the cache's legal status is still open (design.md Open question 1), with `PT_LOOKUP=off` (ADR-0018) as the stop.
- Rollback: old code ignores the table.

## Door
Two-way: the table can be dropped and TTLs changed; the legal answer may shorten or remove it.

## Status
Proposed (architect, change 2). TTL of 30 days follows the brief's default, still awaiting the owner.

## Date
2026-12-01
