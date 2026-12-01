# ADR-0002: Self-host Inter and allow fonts from the own origin

**Date**: 2026-12-01
**Status**: proposed (owner decision at the spec gate)
**Deciders**: owner

## Context
The token font stack starts with Camera Plain Variable, which is licensed and not available, then Inter, then system fonts. Most devices do not have Inter installed, so without a font file they show the system font and the approved pages (drawn in Inter) would look different. The current policy forbids all fonts.

## Decision (recommended)
Ship Inter under its open licence from the product's own server and change the font rule of the policy from none to the own origin.

## Alternatives considered
- System fonts only: no policy change and no file, but the look is not the approved one.
- Licence Camera Plain Variable: the closest look; a spend and legal decision for the owner.

## Consequences
- One font file and a licence file in the repository; one changed security header.
- No request leaves the own origin, so SC23 holds.
- If Camera is licensed later it is added in front of Inter in the stack.
