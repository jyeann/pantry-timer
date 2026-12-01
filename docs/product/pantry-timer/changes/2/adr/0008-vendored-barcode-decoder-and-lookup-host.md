# ADR-0008: Vendored barcode decoder and one outbound product-lookup host

Status: owner answers 2026-12-01; spike done 2026-12-01 (see ../spike.md). Proposed library: barcode-detector 3.2.5 + zxing-wasm 3.1.8 (MIT). Proposed host: world.openfoodfacts.org. Owner CONFIRMED both on 2026-12-01 (User-Agent: app name only).
Door: one-way (first runtime dependency; first outbound host).

## Context
CR-A (issue #2) adds a barcode scanner. ADR-0003 chose zero runtime dependencies. The browser's built-in barcode detector is missing in some browsers (notably iOS Safari).

## Decision (owner)
- Ship a vendored decoding library as a fallback when the native detector is absent. It is pinned, copied into the repo (no CDN, no npm runtime `dependencies` entry resolved at run time), licence-checked and reviewed. This replaces the zero-dependency rule of ADR-0003 for this one library only.
- The SERVER looks up product names in one open food database (fixed host, no user-supplied URL), with a local cache, a rate limit, and a typed-name fallback. The browser still talks only to its own origin.
- Only the validated barcode number goes to our server; camera frames never leave the device.

## Spike result
Both work against their real targets; details, hashes and the findings that shape the design are in ../spike.md. Open: owner confirms the pair, the User-Agent contact, and the licence/attribution point.

## Consequences
Supply-chain review is needed for the vendored file; the README "no runtime dependencies" line changes; the four frozen base modules stay byte-identical.
