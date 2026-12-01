# ADR-0015: Native BarcodeDetector first, the vendored ponyfill loaded lazily on "Start camera", and scan logic in small testable modules

## Context
ux.md J26/J27: use the browser's `BarcodeDetector` when it exists and supports `ean_13`; otherwise fetch the vendored decoder from our origin on the first "Start camera" press, in parallel with the camera prompt, showing "Getting the scanner ready...". Nothing may load or start on arrival (J24.3). Chromium on Linux has no native detector, so the vendored path is what CI exercises; ux.md's `nativeDetector` helper defines `window.BarcodeDetector` to exercise the native path. Change 1 page modules (`src/client/pages/**`) are excluded from coverage, so logic placed there is untested by the unit suite. Rule 93 allows only `<script type="module" src="/src/...">` in HTML.

## Options
1. **Always use the ponyfill** (it implements the same API). One path; but every user downloads about 1 MB and runs wasm even where the platform detector is faster and free.
2. **Native first; ponyfill injected as a classic script on demand.** Matches ux.md; the ponyfill is an IIFE that sets `window.BarcodeDetectionAPI`, so a dynamically created `<script>` with constant `src` and `integrity` is the way to load it without violating Rule 93's HTML check.
3. **Ponyfill's ES module build via `import()`.** Would need the ES build, which imports `zxing-wasm` by bare specifier, so more vendored files and a different hash than the spike verified.

Structure sub-choice: one large page module (as change 1's `app.js`) or small modules with a thin page entry.

## Decision
Option 2, with small modules.
- `detector.js`: `pickDetector` checks `typeof BarcodeDetector === 'function'` and `getSupportedFormats()` includes `ean_13`; otherwise `loadVendored` injects the script once (memoised, retried after failure), calls `setZXingModuleOverrides({locateFile})` returning `/vendor/zxing-wasm-3.1.8/zxing_reader.wasm` before anything else, forces the wasm with `prepareZXingModule` (or a 1x1 `detect()` if the option names differ), with a 20 s limit; failure is the Decoder failed state.
- `camera.js` (getUserMedia, error-name mapping, `stopAll` on read, stop, error, add, hide, pagehide and any link click), `scan-loop.js` (200 ms detect timer, check-digit filter, 30 s hint), `scan-view.js` (pure: state to texts, the single announcement, focus id, Rule S1 roles, section visibility), `lookup-client.js` (status mapping), `barcode-field.js`, and `src/shared/barcode.js` shared with the server.
- `pages/app-scan.js` only wires DOM events to these.

## Consequences
- Positive: no download or wasm where the platform can decode; ux.md's exact state texts and focus rules live in one pure, unit-tested function; the native and vendored paths share the loop, the view and the camera code; AC-J24's "nothing on arrival" holds by construction.
- Negative: two decoder paths to test (ux.md covers both); a classic script adds one global (`BarcodeDetectionAPI`) to the scan page; the exact `prepareZXingModule` options are confirmed at implementation time (design.md R1).
- UPC-A read by the ponyfill arrives as a 13-digit `ean_13` with a leading 0 (spike); the page accepts any valid 8, 12 or 13 digits, so both paths work.

## Door
Two-way.

## Status
Proposed (architect, change 2).

## Date
2026-12-01
