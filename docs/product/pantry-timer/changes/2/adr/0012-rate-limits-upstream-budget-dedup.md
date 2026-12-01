# ADR-0012: Per-person limits on the server clock, a global upstream budget on real time, and one upstream call per code in flight

## Context
Lookups spend a third party's capacity whose limit we could not verify (spike.md). Change 1 has in-memory sliding-window limiters on the injected clock (`createWindowLimiter`, Rule 57), purged by the tick, keyed by user, email or IP, never trusting `X-Forwarded-For`. Tests pin the server clock with `PT_NOW` and move it with `/__test/clock`. ux.md AC-J32 needs a reachable 429 and "after 1 minute it works again"; brief question 6 proposes 20 per user per minute and 1 upstream request per second.

## Options
1. **Per-user limit only.** Simple; but many accounts (sign-up allows 50 per IP per hour) multiply upstream load without bound.
2. **Per-user plus a global upstream budget on the injected clock.** Consistent with Rule 34, but with `PT_NOW` pinned the bucket never refills: the sixth distinct lookup in any acceptance file would fail forever.
3. **Per-user and per-household on the injected clock; a global token bucket, in-flight cap and cool-down on real monotonic time; joining identical in-flight requests.** Each limit lives on the time base that matches its purpose: people's quotas are testable with `/__test/clock`; politeness to a real host follows real seconds.
4. **Queue requests when the budget is empty.** Smoother for bursts, but adds waiting on top of a 3 s timeout, and a queue is unbounded work under abuse.

## Decision
Option 3.
- 20 lookups per user per 60 s and 40 per household per 60 s, every validated request counted (cache hits included, so the limit is reachable and cache probing costs quota); 429 `rate_limited` with `Retry-After`.
- Global token bucket: 5 tokens, refill 1 per second; at most 4 upstream requests in flight; no queue: an empty bucket answers 503 Lookup failed at once.
- Cool-down: upstream 429/503 stops upstream calls for `Retry-After` (max 300 s) or 60 s; three failures in a row pause 30 s; cache hits still answer during a pause.
- `clock.monotonicMs()` (performance.now, in `server/clock.js`, so the Rule 34 scan holds) drives the bucket and cool-downs.
- An in-flight map joins identical keys: one upstream request and one token per key at a time.

## Consequences
- Positive: upstream sees at most 60 requests a minute from the whole server whatever the number of accounts; one person or household cannot exhaust the shared budget; tests can drive per-person limits deterministically; bursts of real use (five products in a row) never wait.
- Negative: limits reset on restart and do not work across instances (as change 1, ADR-0004); a busy server may answer 503 while the bucket refills (the person types the name); two time bases to understand, documented in design.md C12.
- The numbers are owner-adjustable constants (`LOOKUP` in `server/services/lookup.js`).

## Door
Two-way.

## Status
Proposed (architect, change 2). Numbers are Open question 2.

## Date
2026-12-01
