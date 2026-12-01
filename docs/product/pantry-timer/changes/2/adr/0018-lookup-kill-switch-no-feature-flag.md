# ADR-0018: No feature flag for the scanner; one runtime switch, PT_LOOKUP=off, for the outbound lookup

## Context
The scanner is additive: one page reached by one link, one API route, one table. The one-way parts are the outbound host and the vendored code (ADR-0008). Two owner/legal questions are open: whether the name cache is an ODbL derived database, and the provider's real rate limit. Change 1 has no feature flags; its switches are environment variables checked at start (Rules 31, 89, 97).

## Options
1. **No flag, no switch.** Least code; stopping outbound calls needs a code change and a release.
2. **A feature flag hiding the whole scanner** (link, page, route). Lets the owner ship dark; but it doubles the paths to test (flag on and off for every journey), and the typed-number path, which is the accessible, privacy-neutral part, would be hidden too.
3. **No flag; one switch `PT_LOOKUP=on|off` that stops all outbound calls and the cache, leaving the page usable by typing names.**

## Decision
Option 3. `PT_LOOKUP` defaults to `on`; `off` makes every valid lookup answer 503 Lookup failed without reading or writing `product_names` and without contacting upstream, in every mode; any other value is a ConfigError (exit 1). The page, camera and decoding still work; the person types the name (ux.md Lookup failed state). Rollback of the whole feature is a revert (design.md Migration plan).

## Consequences
- Positive: the owner or a legal answer can stop the outbound host with a restart, no code change; one extra test pair (on, off) instead of a flag matrix.
- Negative: with the switch off, every lookup shows "Could not look up ... just now", which is accurate but does not say lookups are disabled (no new copy invented; owner may ask for a specific text later). Existing cache rows stay on disk until deleted.

## Door
Two-way.

## Status
Proposed (architect, change 2).

## Date
2026-12-01
