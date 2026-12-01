# ADR-0009: Barcode lookup is POST /api/lookup with CSRF, and outcomes are data in a 200

## Context
The scan page needs the server to turn a barcode number into a product name (owner decision 1: the server looks it up, the browser talks only to its own origin). ux.md fixes the outcomes the page must show: Found, Unknown, Lookup failed, Rate limited, plus read-only (403, owner default) and session errors. ux.md's state table says "Unknown: 404". The change 1 pipeline (server/main.js) checks Origin, body limits and the CSRF token only for POST, PATCH, PUT and DELETE; logs record the route pattern, never the query or body (Rule 60).

## Options
1. **GET /api/products/:code.** Natural REST read; cacheable. But the digits sit in the URL path (the logged pattern hides them, but proxies and access logs elsewhere would not), there is no Origin or CSRF check on GET, and every call still spends a per-user quota and the shared upstream budget, which makes it more than a pure read. A 404 for "no such product" collides with "no such route": a typo in the client path would show as Unknown, silently.
2. **POST /api/lookup with `{"barcode": "..."}`, S+C, outcomes Found and Unknown as 200 with `result`, failures as 502/503, limits as 429.** Same Origin, CSRF and body-limit handling as other state-spending calls; digits only in the body; Unknown cannot be confused with a missing route; upstream trouble shows as 5xx in the request log, which logs status only.
3. **POST with every outcome as 200 and a `result` field (found, unknown, failed, rate_limited).** One shape for the client, but the request log could no longer tell upstream failures from successes, and 429 semantics (`Retry-After`) would be lost.

## Decision
Option 2. `POST /api/lookup`, auth S+C, membership and write permission (403 `read_only`, owner default), body at most 1,024 bytes, field `barcode`. 200 `{result:'found', barcode, name}` or `{result:'unknown', barcode}`; 502 `lookup_failed` for upstream trouble, 503 `lookup_failed` when we refuse to call upstream (budget, cool-down, switched off); 429 `rate_limited` with `Retry-After`; 400 field errors with the four ux.md texts. The client treats every status it does not expect, 404 included, as Lookup failed. ux.md's "404" is read as the upstream's 404, which maps to our 200 unknown (design.md Conflict C10).

## Consequences
- Positive: the same CSRF and Origin protections as other writes; no digits in URLs or logs; clear separation of "no product" from "broken"; failures visible in request logs by status.
- Negative: not cacheable by HTTP caches (we do not want that anyway: `Cache-Control: no-store` everywhere); the client needs the CSRF token first (it already loads `GET /api/me`).
- The response never says whether the cache answered.

## Door
Two-way: one route and one client module change together.

## Status
Proposed (architect, change 2). Owner not asked; follows ux.md and the owner's read-only default.

## Date
2026-12-01
