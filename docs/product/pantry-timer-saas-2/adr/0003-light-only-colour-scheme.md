# ADR-0003: Light look only in this run

**Date**: 2026-12-01
**Status**: proposed (owner decision at the spec gate)
**Deciders**: owner

## Context
The product today follows the device's light or dark setting, and one acceptance test checks accessibility in both. The approved look A has light tokens only; no dark colours were designed or measured, and the reference screenshot shows none.

## Decision (recommended)
Ship light only. Remove the dark rules and change the dark half of that acceptance test, with an `AMEND:` line explaining why.

## Alternatives considered
- Invent dark tokens now: dark would ship without a director's approval, which the design gate exists to prevent.
- Design dark as a separate design step first: the right way to keep dark, but it adds a design gate before this run can build.

## Consequences
- People who use dark mode lose it until a dark look is designed and approved.
- The change is cheap to reverse later by adding dark tokens.
