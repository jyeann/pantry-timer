# ADR-0017: Lookups are logged as outcomes and reason codes, never with the barcode or the product name

## Context
Rule 60 logs one JSON line per request (method, route pattern, status, duration, request id, user id) and never bodies or query strings. The lookup route's digits travel in the body, so the request line already omits them. Operating an outbound dependency needs some visibility: timeouts, upstream errors, cool-downs, refusals. A barcode next to a user id and a time is a purchase record: it can reveal health, diet or religion (medical foods, kosher, halal, baby formula) and outlives the cache in log files.

## Options
1. **Log the full barcode and outcome per lookup.** Easiest debugging of a specific bad product; creates a per-user purchase history in logs.
2. **Log a truncated or hashed barcode.** A 13-digit GTIN space is small and structured: a hash is reversible by enumeration of known products, and a prefix still identifies the manufacturer.
3. **Log only outcome, reason code, upstream status and duration per upstream call, and a reason per refusal; nothing per cache hit.**

## Decision
Option 3. `log.lookup(f)` writes only `{t, lookup:'upstream', outcome, reason?, upstreamStatus?, ms}` per upstream call and `{t, lookup:'refused', reason}` per refusal (`budget`, `inflight`, `cooldown`, `off`, `no_upstream`), plus one fixed warning when a cool-down starts. No barcode, key, name, body, upstream header or body, user or household id. A test runs every outcome and asserts that no line contains the fixture digits, the product name or the fixture port.

## Consequences
- Positive: logs reveal nothing about what anyone bought; upstream health is still visible (status codes, timeouts, durations, refusals); the request line's status (200, 429, 502, 503) gives per-user volume as change 1 already does.
- Negative: a bad product cannot be found from logs; the operator reproduces it by typing the number on the scan page or queries the `product_names` table.

## Door
Two-way.

## Status
Proposed (architect, change 2).

## Date
2026-12-01
