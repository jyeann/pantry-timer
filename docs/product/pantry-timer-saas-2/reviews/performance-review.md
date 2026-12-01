# Performance review: look A restyle (ffce3e9 to HEAD)

Role: performance-optimizer. Scope: page-load cost of `public/tokens.css`, the rewritten `public/app.css` and the three self-hosted Inter woff2 files. No product file, test or doc was edited. Hard requirements checked: `changes/1/ux.md` ("nothing loaded from another host") and `changes/1/design.md` (own-origin only, small static pages, Rule 93 `Cache-Control: no-store`).

## Method

- Server: `startServer` as `acceptance/change-1/helpers.js startApp` does (test env, pinned clock). Before: git worktree `/tmp/claude-0/wt` at ffce3e9. After: `/home/user/pantry-timer` at HEAD.
- Chromium via Playwright, no clock faking. A fresh browser context per cold run. Warm run = second navigation in the same context. Bytes are `encodedDataLength` from CDP (headers included, no compression is sent by the server).
- Two network profiles: `fast` (localhost, no throttle) and `slow` (CDP emulation: 150 ms latency, 1.6 Mbit/s down, "slow 4G"). Localhost numbers are close to noise; the slow profile is the one that shows cost.
- CLS: `PerformanceObserver('layout-shift')` buffered, read 600 ms after `document.fonts.ready`.
- Signed-in list: 3 items for load metrics. 200 items (via `/__test/seed-items`) for the paint test.
- Scripts (scratch, not product): `/tmp/claude-0/perf/measure.mjs`, `paint.mjs`, `trace.mjs`, `cov.mjs`; raw JSON beside them.

## Before and after

Requests and bytes (cold; warm is identical, see F1).

| Page | Requests before | Requests after | Bytes before | Bytes after | Delta |
|---|---|---|---|---|---|
| Landing `/` | 8 | 12 | 53,476 | 202,886 | +149,410 (+279%) |
| Sign-in `/signin` | 11 | 15 | 66,279 | 215,605 | +149,326 (+225%) |
| Signed-in list `/app` | 27 | 31 | 124,446 | 273,782 | +149,336 (+120%) |

The delta is the same on every page: `tokens.css` 2,980 + `app.css` growth 13,915 (10,854 to 24,769) + fonts 45,295 + 41,927 + 45,091 (132,313). Per-request bytes for the new files: tokens.css 2,980; app.css 24,769; Inter-Regular 41,927; Inter-Medium 45,091; Inter-SemiBold 45,295. Other requests (HTML, JS modules) changed by under 200 bytes each. All 416 recorded requests across both trees went to `127.0.0.1`; zero to another host.

Timing (slow profile, ms; fast profile in brackets).

| Page | FCP before | FCP after | Load before | Load after | CLS before | CLS after |
|---|---|---|---|---|---|---|
| Landing, cold | 432 [72] | 508 [64] | 1170 [81] | 1618 [75] | 0 | 0 |
| Landing, warm | 432 [56] | 504 [72] | 1165 [59] | 1612 [89] | 0 | 0 |
| Sign-in, cold | 440 [52] | 520 [80] | 1104 [56] | 1493 [71] | 0 | 0 |
| Sign-in, warm | 436 [48] | 516 [72] | 1104 [51] | 1493 [87] | 0 | 0 |
| List, cold | 480 [68] | 612 [80] | 1367 [68] | 2067 [93] | 0.120 [0.158] | 0.066 [0.117] |
| List, warm | 460 [52] | 608 [72] | 1355 [62] | 2057 [88] | 0.120 [0.158] | 0.066 [0.117] |

Other measurements.

| Item | Before | After |
|---|---|---|
| Render-blocking requests | 1 (`app.css`) | 2 (`tokens.css`, `app.css`), both `blocking` in Resource Timing |
| Blocking CSS bytes (raw / gzip, gzip computed offline) | 10,178 / 2,896 | 27,198 / 5,478 (tokens 2,305 + app.css 24,093; gzip of the concatenation 5,371) |
| Fonts | system stack, 0 files | 3 woff2, all `font-display: swap`, all non-blocking, all loaded on every page |
| Font effect on first paint | n/a | none: text paints in fallback first (FCP 508 ms, fonts finish 1.4 s on slow) |
| Cache-Control on css, fonts, js, html | `no-store` | `no-store` (unchanged) |
| ETag / compression on static files | none / none | none / none (unchanged) |
| 200-item scroll trace, median of 5 (40 scroll steps) | Paint 25.9 ms, Raster 75.8 ms, doc height 40,727 px | Paint 31.8 ms, Raster 94.7 ms, doc height 24,238 px |
| CSS rules actually matched over 10 routes | n/a (not measured) | tokens.css 75%, app.css 18% |

Font weights computed on text nodes (counts of text-bearing elements): landing 400 x10, 480 x10, 600 x14; sign-in 400 x1, 480 x14, 600 x3; list 400 x11, 480 x32, 600 x17. Family resolves to Inter because "Camera Plain Variable" is not installed or served. Weight 480 is matched to the 500 file. Before the restyle the pages used 400/600/700 of a system font. All three woff2 files are used on all three pages.

## Findings

| Id | Severity | Finding | Evidence | Fix |
|---|---|---|---|---|
| P1 | HIGH | The 132 KB of fonts (and 27 KB of CSS) are re-downloaded on every navigation. Cold equals warm. | Every response carries `Cache-Control: no-store` (114 of 114 recorded static responses; `server/http/security.js` line 14, design Rule 93), no ETag. Warm run bytes equal cold run bytes on all three pages. Unchanged policy, but it turns a 53 KB page into 203 KB per page view, and a 5-page journey into about 1 MB. Not a regression in the header; a regression in what the header costs. | Send `Cache-Control: public, max-age=31536000, immutable` on `/fonts/*` only (static, versioned by file name, never user data). For css and js use `no-cache` plus a strong ETag from the in-memory static table, so a warm load is a 304. Keep `no-store` on HTML and `/api`. Needs a design-owner decision because Rule 93 says no-store on every response; then `security-reviewer` for the header change. |
| P2 | MEDIUM | No compression. `app.css` is 24 KB on the wire for 4.7 KB gzip. | `content-length: 24093`, no `content-encoding` (response headers, `/app.css`). gzip 4,702 B, brotli 4,153 B; tokens.css 776 / 661 B. `copy.js` (24 KB) and the other JS are in the same state. FCP on slow rose 76 to 132 ms, mostly from blocking CSS growing from 10.9 KB to 27.7 KB. | gzip (or brotli) the static table once at start and serve it when `Accept-Encoding` allows; skip woff2 (already compressed). Expected: blocking CSS about 5.5 KB, FCP back near before. |
| P3 | MEDIUM | Fonts are found late. The browser only requests them after `app.css` and `tokens.css` are parsed, and the three requests then compete with the page's JS modules. | Resource Timing, slow profile: CSS ends at 357/476 ms, fonts start at 481-486 ms and end at 1,421-1,481 ms; load event moves from 1,170 to 1,618 ms (+38%) and the list page from 1,367 to 2,067 ms (+51%). FCP is not blocked (swap), and CLS stays 0 on landing and sign-in after the swap. | Add `<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Inter-Regular.woff2">` (and SemiBold) in the HTML heads. The CSP `font-src 'self'` already allows it. Do not preload Medium unless P4 is declined. Note a preload still costs the same bytes; it only moves them earlier. |
| P4 | MEDIUM | Three weights where two would cover the design. The UI weight (480) is a third 45 KB file. | `--weight-ui: 480` is the most common computed weight (list page 32 elements, sign-in 14) and resolves to Inter-Medium 500. 400 and 600 are used for body and headings. Medium is 34% of font bytes. | Design decision, not a code fix: map `--weight-ui` to 400 or 600, or one variable woff2 (typically about 60-90 KB for the Latin subset with a weight axis). Saves about 45 KB per cold page. Keep three weights if the look needs the distinction; then rely on P1 so it is paid once. |
| P5 | LOW | Two render-blocking stylesheets where one would do. | `tokens.css` 2,980 B and `app.css` are both `renderBlockingStatus: blocking` and load in parallel, so the cost is one extra request and header (about 0.6 KB), not a serial chain (CSS ends at 476 ms vs 402 ms before, almost all of it bytes). | Fold `tokens.css` into the build output of `app.css` (the generator `scripts/build-tokens.js` already produces it), or `@import` is worse and must not be used. Gain is small; do it with P2, not instead of it. |
| P6 | LOW | `app.css` is 24 KB for 288 lines and 18% of it matched in a 10-route crawl. | CSS coverage over `/`, `/signin`, `/signup`, `/app`, 4 settings pages, `/terms`, `/privacy`: app.css 4,380 of 24,093 bytes used (18%), tokens.css 1,720 of 2,305 (75%). The crawl does not open dialogs, banners, error and checkout states, so the real unused share is lower than 82%. Long repeated `font-family/size/line-height/weight` quartets per rule inflate it; rule count is not the issue. | After P2 the cost is about 4.7 KB; a per-page split is not worth the extra requests. Optionally emit `font:` shorthand tokens from the generator. |
| P7 | LOW | Paint cost per scrolled pixel is about 25% higher, absolute cost still small. | 200 rows, 40-step scroll, median of 5, three repeat sets: Paint 25.9 to 31.8 ms (+23%), RasterTask 75.8 to 94.7 ms (+25%; second and third sets +27% and +34%), while the document is 40% shorter (24,238 vs 40,727 px), so cost per pixel is about double. Layout and style: 0 ms in both. The float shadow (`0 24px 48px -12px`) is used on `.plan`, `main>form`, `.empty`, `.import-panel`, `.dialog` only; rows use `--shadow-card` (two blurs of 6 px and 3 px, a 0.5 px ring, one inset). The 48 px blur is not on the list. | No change required. If the list grows past a few hundred rows, add `content-visibility: auto; contain-intrinsic-size: auto 72px` on `#list li`. Do not add the float shadow to rows. |
| P8 | LOW | Selector cost is fine. | No `:has()`, no universal or deep descendant selectors, no `@import`. Heaviest is `nav a:not(.btn):not(.btn-quiet)`. Style recalculation measured 0 ms on the 200-row page. | None. |
| P9 | LOW | The signed-in list still shifts layout on load (CLS 0.066 after, 0.120 before on slow; 0.117 vs 0.158 fast). Below the 0.1 target on slow, over it on localhost. | Not caused by the font swap: landing and sign-in show CLS 0 on the slow profile where fonts arrive about 1 s after first paint. The list is built by `app.js` after `/api` calls (pre-existing; improved by the restyle). | Out of restyle scope. If wanted, reserve space for the list and household header before the API answers. |

Checks that passed: no request to another host (0 of 416); fonts do not block first paint (`font-display: swap`, FCP unaffected); no layout shift on font swap for landing and sign-in; weights 400/500/600 are all used, so no file is dead; no external font or CDN; CSP change is limited to `font-src 'self'` (design.md for saas-2 line 78).

Open: CRITICAL 0, HIGH 1, MEDIUM 3, LOW 5
