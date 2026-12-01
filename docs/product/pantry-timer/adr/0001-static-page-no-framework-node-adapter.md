# ADR-0001: Static page with native ES modules, no framework, on the `node` adapter

## Context
Pantry Timer is one screen: a two-field form, a sorted list and a status region. It has no server and makes no network requests after load (SC10). The harness catalogue offers `node` (proven), `vitest-stryker` (experimental, Vite + React + TypeScript) and `junit` (experimental). In the sandbox we have Node 22, npm, and Playwright with Chromium preinstalled at `/opt/pw-browsers`. verify.js is not available.

## Decision
Plain HTML, CSS and native ES modules with no build step and no runtime dependencies. Pure logic goes in `src/dates.js`, `src/status.js`, `src/items.js` and `src/storage.js`, unit-tested with `node:test`. The DOM code in `src/view.js` and `src/main.js` is tested by Playwright acceptance journeys run from `node:test`. Adapter: node (proven).

## Consequences
- Positive: nothing to build or bundle. A strict `'self'` CSP is easy to keep. The deploy is three paths (`index.html`, `app.css`, `src/`). It uses the proven adapter and the same journeys pattern as its fixture.
- Negative: the DOM modules are not counted by unit coverage. Without verify.js, mutation, test-quality, replicates and the type check do not run here (weaker gate, recorded in decisions.md). No JSX and no components, which is fine at this size.
- Alternatives: `vitest-stryker` (every check, mutation runnable locally, but React and a bundler for one form, plus the TypeScript 6 pin). `junit` with Playwright as the main runner (loses coverage and test-quality, and is unproven).

## Status
Accepted (dark run, LEAD decision; owner not asked)

## Date
2026-11-30
