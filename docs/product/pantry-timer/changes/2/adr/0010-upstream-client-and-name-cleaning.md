# ADR-0010: One hard-coded upstream request with built-in fetch, strict limits, and a cleaned product name

## Context
The server makes its first outbound request (ADR-0008, owner confirmed `world.openfoodfacts.org`). The spike (spike.md) found: unknown codes answer HTTP 404 with `status: 0`; invalid codes answer 200 with `status: 0`; an existing product can have `product_name: ""`; UPC-A comes back as 13 digits; community names can be wrong; typical latency 0.4 s; no published rate limit found. Names must end up valid for the frozen `validateInput` (100 code points after `normaliseName`). Server code may import only `node:` modules (Rule 33). Tests must never touch the internet.

## Options
1. **`node:https` request.** Full control, never follows redirects, no cookies. But production uses HTTPS and the test fixture is plain HTTP on 127.0.0.1, so two modules or a protocol switch; timeouts and size caps are hand-written per socket event.
2. **Node 22 global `fetch` (undici, built in).** One code path for `https:` and `http:`; `redirect: 'manual'`, `credentials: 'omit'`, `AbortSignal.timeout`, streamed body with early cancel. No import needed. Does not honour proxy environment variables by default (a deployment behind a mandatory egress proxy fails to look up; it falls back to typing).
3. **Ask for more fields (brands, quantity) and build a richer name.** Longer, sometimes better names ("Ferrero Nutella 400 g"), but more third-party data handled and stored, and brief question 5's default is "product name only".

## Decision
Option 2, requesting only `fields=code,product_name`.
- URL `https://world.openfoodfacts.org/api/v2/product/<key>.json?fields=code,product_name`; the key is 8 or 13 digits, re-checked by regex before the URL is built; the built URL's protocol and host are compared with the constant before sending.
- Headers `User-Agent: PantryTimer/0.3 (local prototype)` (owner's literal string) and `Accept: application/json`; nothing about the user.
- 3,000 ms for the whole exchange; body cap 16,384 bytes; 200 must be `application/json`; redirects are failures.
- Interpretation (design.md Rule 108): 404 or `status !== 1` is unknown; an empty cleaned name is unknown; a returned `code` that differs from ours (after padding to 13) is a failure; everything unexpected is a failure. Only `status`, `code` and `product.product_name` are read.
- Name cleaning (Rule 109): NFC, remove control and bidirectional/invisible format characters, collapse whitespace, then the frozen `normaliseName` (trim, 100 code points). HTML entities are left as text.
- `server/lookup/off-client.js` is the only server file allowed to call `fetch(` (safety scan).

## Consequences
- Positive: small, auditable surface; identical behaviour against the fixture and the real host; no redirect, cookie or header leaks; the name always passes the existing item validation or counts as unknown.
- Negative: product names only in the database's main language, without brand; a name cut at 100 code points can split a grapheme cluster (the person can edit it); proxy-only networks get no lookups (design.md R6).
- Upstream errors never reach the client or the logs as text, only as reason codes.

## Door
Two-way (the host itself is the owner's one-way decision in ADR-0008).

## Status
Proposed (architect, change 2).

## Date
2026-12-01
