# ADR-0008: Vendored barcode decoder and one outbound product-lookup host

Status: proposed by owner answers 2026-12-01; the exact library and host are proven in a spike before any code depends on them.
Door: one-way (first runtime dependency; first outbound host).

## Context
CR-A (issue #2) adds a barcode scanner. ADR-0003 chose zero runtime dependencies. The browser's built-in barcode detector is missing in some browsers (notably iOS Safari).

## Decision (owner)
- Ship a vendored decoding library as a fallback when the native detector is absent. It is pinned, copied into the repo (no CDN, no npm runtime `dependencies` entry resolved at run time), licence-checked and reviewed. This replaces the zero-dependency rule of ADR-0003 for this one library only.
- The SERVER looks up product names in one open food database (fixed host, no user-supplied URL), with a local cache, a rate limit, and a typed-name fallback. The browser still talks only to its own origin.
- Only the validated barcode number goes to our server; camera frames never leave the device.

## To prove in the spike (not yet done)
Which library (size, licence, maintenance, works in Chromium fake-camera tests); which host and its terms of use and rate limits; real response shape against the real endpoint.

## Consequences
Supply-chain review is needed for the vendored file; the README "no runtime dependencies" line changes; the four frozen base modules stay byte-identical.
