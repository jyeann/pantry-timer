# ADR-0003: One local Node server on node:http and node:sqlite, with no runtime dependencies

## Context
Change 1 turns the single-device page into an accounts-based product: shared household lists, plans, reminders and export. It needs a server and a database. Owner constraints:
- everything runs on 127.0.0.1;
- external services are stubs;
- no real secrets;
- the node adapter (proven);
- zero runtime npm dependencies if at all possible;
- the tested base modules are reused unchanged.

`node:sqlite`, `node:http`, `node:crypto` scrypt and `node:test` are verified on Node 22.23 with `--no-warnings`.

## Decision
- **Server.** One process (`server/main.js`, started by `scripts/serve.js`). `node:http` with a small hand-written router and a fixed security pipeline: Host, headers, limits, Origin and CSRF, session, rate limit.
- **Database.** One SQLite file through `node:sqlite` `DatabaseSync`: STRICT tables, WAL, `foreign_keys = ON`, numbered migrations applied in one transaction at start, prepared statements only.
- **Pages.** Static HTML shells from `public/` and ES modules from `src/`. Data comes only from the JSON API and is rendered with `textContent`.
- **Shared code.** The base `src/dates.js`, `status.js`, `items.js` and `storage.js` stay byte-identical and are imported by both server and client. New pure code goes in `src/shared/`.
- **Dependencies.** No `dependencies` in package.json. Dev dependencies stay Playwright and axe.

## Consequences
- **Positive:**
  - no supply chain at runtime;
  - one process and one file to back up;
  - the same validation code in browser and server;
  - the adapter's tests, coverage and journeys work as before;
  - the server can be started in-process on a free port with a temporary database, so tests are fast and isolated.
- **Negative:**
  - `DatabaseSync` blocks the event loop during queries. That is fine at household scale, but it limits throughput and rules out several instances.
  - `node:sqlite` is still marked experimental in Node 22, hence `--no-warnings`.
  - A hand-written router and validation are our own code to test and review.
  - SQLite on one disk is not a production database plan (owner decision for launch).
- **Alternatives considered:**
  - Fastify or Express with `better-sqlite3`: mature, but adds runtime and native dependencies.
  - PostgreSQL: needs a service and a driver, against "local only".
  - A JSON file store: no transactions or constraints.
  - The `vitest-stryker` React stack: needs a build and rewrites the client.

## Status
Accepted (dark run, LEAD decision; owner not asked)

## Date
2026-12-01
