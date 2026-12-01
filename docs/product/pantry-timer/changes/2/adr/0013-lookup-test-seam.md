# ADR-0013: A lookup base-URL override honoured only in test mode, loopback only, and no upstream at all in tests without it

## Context
Owner decision: the lookup host is fixed in code; no user-supplied URL or host. Tests must never touch the internet (ux.md setup, decisions.md spike note), yet acceptance checks AC-J25..AC-J38 need found, unknown, failed and slow answers. Change 1's test-only switches (`PT_NOW`, `/__test/*`) are gated on `PT_ENV=test`, and `PT_NOW` outside test makes the server exit 1 (Rule 31). The owner's instruction for this seam is that development and production must ignore it.

## Options
1. **Inject a fake upstream object only in unit tests.** No configuration surface at all; but acceptance and hidden tests run the real server through `startServer` and the real HTTP code path would go untested end to end.
2. **An environment variable honoured in every mode.** Convenient for local experiments; but it is exactly the configurable host the owner ruled out, and an SSRF lever if the environment is ever influenced.
3. **`PT_LOOKUP_BASE_URL` honoured only with `PT_ENV=test`, restricted to `http://127.0.0.1:<port>`; ignored (with a warning) in development and production; in test mode without it, no upstream at all.**

## Decision
Option 3.
- `PT_LOOKUP_BASE_URL` / `startServer({lookupBaseUrl})` is read only when the mode is `test` and must match `^http://127\.0\.0\.1:[0-9]{1,5}$`; a malformed value in test is a ConfigError (exit 1), so a test can never silently fall through to the real host.
- In development and production the value is ignored and the server logs one fixed warning at start; the host is the constant `https://world.openfoodfacts.org`. This differs from `PT_NOW` (exit 1) on purpose, because the owner said "ignore" (design.md Conflict C11).
- Test mode without the variable has no upstream: misses answer 503 Lookup failed and nothing leaves the machine.
- `tests/fixtures/off-fixture.js` stands in for the provider with the ux.md fixture table plus failure cases (redirect, oversize, wrong type, bad JSON, 429, mismatch); it records every request so tests assert the exact path, query and headers, and that no cookie is sent.

## Consequences
- Positive: the real client code (fetch, timeout, size cap, redirect handling) runs in tests against loopback; production cannot be pointed anywhere else by configuration; tests are hermetic by default.
- Negative: one more configuration name; the warning path in development and production needs its own test.

## Door
Two-way.

## Status
Proposed (architect, change 2), following the owner's binding instruction.

## Date
2026-12-01
