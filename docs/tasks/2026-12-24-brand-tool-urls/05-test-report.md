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

# Draft move (step 8), 24 December 2026

**Result: FAIL, back to the coder.** Branch `topic/brand-draft-move`, uncommitted, on `fe2a013`. Loop 1 of 3.

| Check | Result |
|---|---|
| Lint, typecheck, `npm run build` | Pass (lint: warnings only) |
| Unit tests | 1351 passed |
| Playwright, 4 browsers | 1666 passed, 13 failed, 33 skipped |

11 of the 13 are the known failures and also fail on `fe2a013`. The other 2 are defect 2.

## Must fix

**1. Work done in an old tab after the move can't be reached any more** (`src/lib/draftMove.js:37`, `:45`, `:62`)
1. With the brand on, keep an editor tab from before the switch open at the old address, with a draft.
2. Open the editor at the new address. The draft moves and `done` is stored.
3. Edit again in the old tab. It autosaves at the old address. Close it.
4. The new address shows the version without those edits. Once it is empty and reopened, it doesn't ask again.

The old address redirects, so the work is on the device with no way to open it. The same happens if the first visit found nothing and the old tab was used later. Seen with both editors in Chromium and Firefox. `done` must not be final.

**2. A visible change on a live page with the switches off** (`src/pages/draft-bridge.astro:5`)
- On touch screens, "Take a photo" on `/tools/image/image-to-text` turns from a plain button into a filled blue one with a shadow. `visual.spec.js:16` fails on mobile, light and dark, every time; both pass on `fe2a013`.
- Cause: importing `index.css` a second time makes Astro split the shared CSS into another file, which loads after `picmend.css`. In a scratch copy without that import, the page's stylesheets and computed styles match `fe2a013` again.
- Computed styles of 138 pages, phone and desktop: no other page differs, apart from random passwords. Only each page's first screen was compared.

## Smaller, for the user or coder to decide

**3. Three failed tries and the old draft can't be reached** (`draftMove.js:62`, `:77`). Full storage, or a bridge that doesn't load, on three visits: nothing is asked again, even once the cause is gone. The design says three tries; the old copy is never deleted.
**4. A finished draft can come back.** Closing the tab after the save but before the editor opens leaves both copies. The old one isn't cleaned up while the new one exists, and returns as unfinished work once the new one is finished.
**5. Popup blocked: "Look for it" does nothing visible** (`draftMove.js:120`). The draft stays safe.

## Attempts to lose, overwrite or leak a draft

| Attempt | Result |
|---|---|
| Closed or reloaded at 24 moments, both editors, Chromium and Firefox | Always at least one copy; opened on the next visit |
| Small window or editor closed or reloaded mid-move, 12 moments, both editors, Chromium and WebKit | Always at least one copy |
| Two tabs at once, 5 rounds, both editors, Chromium and Firefox | Both open the draft; one move |
| Storage full (Chromium) | Nothing half-written; old copy stays |
| Draft arrives after the 10 s limit (Chromium) | Ignored; old copy stays |
| Another file opened here while the small window moves | New file kept; old copy stays |
| Newer draft here; old draft changed mid-move | Pass (existing specs) |
| Images handed over while an old draft waits | Asks first; "Keep editing" keeps the draft |
| Corrupt drafts, 6 kinds (Chromium) | 4: a copy is still stored; 2 (original missing, no time saved) open normally. A PDF draft with no pages crashes the editor, and its old copy is deleted after an identical one is stored |
| 30 MB; 150 MB photo | Move whole |
| Outside site frames the editor, poses as the small window, or asks the bridge; wrong app; sandboxed frame | No draft given |

## Switches, headers, offline

- Committed switches: no page has `data-draft-from`, the editors don't look for a draft, and the bridge allows nobody. Defect 2 is the visible exception.
- Real Worker, local: `/draft-bridge` has `frame-ancestors 'none'` when off and exactly the two brand origins when on, with `no-cache`, also for HEAD and 304. Other spellings redirect to it or are 404. Not in the sitemap.
- Images to PDF offline handoff: pass at the old and short addresses.
- Safari line: shows, works through the small window, stops after three visits.

## Not proven

- Real iPhone or Safari, and in-app browsers. The live site over HTTPS, where the addresses are truly one site.
- A 150 MB PDF: Chromium refused to store the test file. Full storage in Firefox and WebKit.
- WebKit photo popup-blocked probe: the test profile can't store photos.
- Later screens of each tool were only checked by the existing specs for defect 2.

## Real iPhone, once a brand is on

1. Before switching on: in Safari, open the old editor, make an edit, wait for it to save, close the tab.
2. After: open the editor at the new address. Tap "Look for it", then "Move it".
3. The draft opens with the edit and the window closes. Reload: it is still there.
4. On a phone with no old draft: the line shows on three visits, then stops.
5. Repeat step 2 from a link opened inside another app.
