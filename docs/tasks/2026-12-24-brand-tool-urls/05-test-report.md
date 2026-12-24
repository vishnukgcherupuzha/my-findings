# Test report: push A (steps 1 to 7, every tools switch 0)

**Result: PASS.** No new failure found. Node 24.24.0, 24 December 2026, uncommitted changes on `topic/brand-tool-urls` against `de692bd`.

| Check | Result |
|---|---|
| `npm test` | Pass: 1,340 tests, 51 files |
| `npm run lint`, `typecheck`, `build` | Pass (lint has warnings only; typecheck 0 errors; 141 pages) |
| Playwright, all projects | 1,503 passed, 13 failed, 30 skipped. `de692bd`: 1,419 passed, 11 failed, 26 skipped |
| New brand specs | 86 passed, 4 skipped (two tests, Firefox and WebKit) |
| Real Worker (`wrangler dev`), switches off | Pass: 8,352 checks |
| Real Worker, `BRAND_TOOLS=302` | Pass: 8,425 checks |
| Switches-off HTML against `de692bd` | Pass: all 141 pages compared |

## Acceptance criteria

| Criterion | Result |
|---|---|
| Short addresses open; old ones redirect in one hop | Pass: 65 pages at 302, query kept, every target 200. Off: old addresses still serve, short ones answer 200 |
| Canonicals, sitemap, links use the new address once on | Pass: 65 canonicals; 120 sitemap addresses answer 200 with no redirect. No old brand address left in any structured data in the 302 build |
| Veilmend keeps its strict policy | Pass, see below |
| Install, offline, feedback, finished-task count | Pass in the local Playwright specs, not on the real Worker |
| Saved drafts | Not built (step 8, after push A) |

## Playwright failures: none new

| Test | On `de692bd` |
|---|---|
| 6 mobile `convert-pages` screenshots, 44 px taller | Fail too, same sizes and pixel counts. Coder's claim confirmed |
| `protect-id-photo.spec.js:287`, 4 projects | Fails too, all 4 |
| `image-editor.spec.js:18`, WebKit | Fails too |
| `/articles light`, mobile | Passed in the full run, but flaky: alternating runs failed 26 of 60 there, 21 of 60 here. Built page is identical |
| `password-generator.spec.js:98`, Firefox | Passed in the full run, but flaky: 16 of 30 failed on each |

The causes were not investigated. `protect-id-photo:287` covers "nothing is saved if a page changes during the save", so it deserves its own look.

## Veilmend policy (real Worker)

- 8 tool pages, short, old and on two other hosts: exactly one policy, hashes equal to the inline scripts in the body served.
- Bypass attempts (encoding, slashes, case, `.html`, dot segments, 9 host forms, HEAD, Range, conditional requests): 880 pages served off, 720 on, all with one policy. No 500s.
- Chromium: 16 page loads off and 8 short pages on, no console errors.

## Other routes

- `sw.js`, manifests, `/heic-to-jpg`, unknown slugs (404) and 120 open-redirect attempts per build: pass.
- 75 main-site pages served exactly as built; `/_astro` sample, robots.txt and sitemap fine.

## Differences with switches off

Visible text, canonicals, links, structured data and `_redirects` are the same. What differs:
- 62 brand pages: the install script also recognises brand subdomains. The Veilmend hashes in `_headers` and the three service worker cache names change with it, so installed apps refresh their cache once.
- New `dist/_brand/` files, publicly readable by design.
- Per-build noise: image version numbers, tooltip ids, RSS build date.

## Not tested

- Production Cloudflare: policies, `run_worker_first` matching and the Workers Builds bundle need the design's `curl` checks after push A.
- `/ai/*` with real files (local R2 is empty; only the 404 was checked) and `/api/*` beyond its 404.
- 301 mode and mixed switches on the real Worker (unit tests only).
- With switches on, old to short redirects in a browser on the real Worker: local `wrangler dev` has no HTTPS. Followed with HTTP requests instead.
- Real iPhone, installed apps, `TURNSTILE_SECRET`.
