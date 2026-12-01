# ADR-0001: Design tokens as data, CSS generated and checked

**Date**: 2026-12-01
**Status**: proposed (becomes accepted at spec-approved)
**Deciders**: LEAD; owner at the spec gate

## Context
Look A is specified as tokens (the director's file plus measured proposals). The approved demo pages were generated from them and checked for raw colours, pixel sizes and shadows. The product's stylesheet must keep to the same rule or the look drifts page by page.

## Decision
Keep the token files in the product repository. A small script with no dependencies generates `tokens.css`. `app.css` uses only `var(--token)`. Tests fail on a raw value or a stale `tokens.css`.

## Alternatives considered
- Hand-written CSS with the values copied in: simple, but drift is invisible.
- A CSS framework or preprocessor: adds a dependency and a build step for no gain.

## Consequences
- One place to change a token; the test says what else must change.
- The director's token file is copied in as a snapshot; it must be re-copied if the director edits it.
