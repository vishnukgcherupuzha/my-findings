# Test report: visibility fixes

2026-12-23, Node 24.24.0, uncommitted work on `topic/visibility-fixes` (base 93d46a7).

**Result: one plan item fails (F1, article sources), so this goes back to stage 4 (loop 1).** Everything else that could be tested locally passes.

## Findings
- **F1, fail: four articles have no sources.** The plan (A1) says to add sources to all comparisons. `remove-bg-alternative`, `tinypng-alternative`, `private-photo-editor-alternative` and `best-free-image-editor` have no `sources:` block. Add them, or the user agrees to drop that for these four.
- **F2, decision: two baselines still fail.** `/tools/privacy/secret-checker` on mobile, light and dark. Besides the new link, two sentences were reworded ("Nothing is stored or sent" became "Your text is never stored or sent", and the matching FAQ answer). It looks intended (plan item 6), but it isn't solely the link, so it was not refreshed.
- **F3, not from this change:** `image-editor.spec.js:18` fails in WebKit at line 59: the photo isn't restored after a reload. It fails 12 of 12 on this work and 12 of 12 on a build of 93d46a7. Cause not investigated, so whether real Safari is affected is unknown.

## Checks
| Check | Result |
|---|---|
| Lint, typecheck, build | Pass (lint warnings only, 0 type errors, 139 pages) |
| Unit tests | Pass, 1043 of 1043 |
| Affected Playwright specs, repo's browser projects | 341 pass, 1 fails (F3) |
| `visual.spec.js`, desktop and mobile, after refresh | 242 pass, 2 fail (F2) |

Specs run: finished-tasks, tool-engage, legal-pages, image-to-text, image-editor, privacy-tools, secret-checker, pdf-scrubber, tool-layout, tools, linemend-pwa, rss, jwt-decoder. The full suite was not run.

## Criteria
| Criterion | Result | Evidence |
|---|---|---|
| Articles: corrections, disclosure line, updated date | Pass | All 8 return 200, show the line and "Updated 23 Dec 2026", no raw markdown, no sideways scroll at 1440, 412 and 320 px |
| Articles: sources | **Fail** | F1. The 4 PDF articles have 2 or 3 each |
| Internal links | Pass | 4,183 links on the 8 articles, /privacy and all tool pages: none broken, anchors exist |
| Sitemap contents | Pass | 118 addresses, no /tags/ or /admin |
| Sitemap dates | Pass | 23 different values, none in the future; articles use their own date. 9 pages have none: /articles, the 4 tool hubs, and the tutorial pages |
| Build from `--depth 1` with this work applied | Pass | History was fetched and the sitemap matches the full build |
| Same, history fetch fails | Pass | Build succeeds with a warning; only articles are dated |
| Tag pages noindex | Pass | All 18 tag pages; no article or tool page |
| Tag Manager on the live address only | Pass | Chromium, Firefox, WebKit |
| Counter: once per page load, empty, no file name or text, off under automation and on localhost | Pass | Chromium, Firefox, WebKit |
| Copy in image to text, PDF to HTML, image editor | Pass | Refused copy: 0 requests. Two tries, second works: 1 request, no "Done!" box. All three browsers |
| Counter offline, and with a server error | Pass | Compress PDF still downloads, no error shown; nothing sent after reconnecting and reloading. All three browsers |
| Service worker doesn't queue it | Pass | Checked with the worker in control in Chromium and Firefox |
| Real local Worker | Pass | POST done-merge-pdf returns 1, then 2; bad name 400; stats without login 401. A real download in each browser added exactly 1 |
| /admin | Pass | Seen in light and dark, desktop and mobile. 19 page views and "Finished tasks (3)" shown separately; "Most viewed" has no done- rows |
| Privacy section and link under each tool | Pass | 56 tool pages at 1440, 412 and 320 px: one link each, 44 px tall on mobile, no overflow. Section fits from 320 to 1440 px, light and dark |

## Test and baseline changes
- `tests/finished-tasks.spec.js`: 3 new tests for the added Copy buttons. They use a stand-in clipboard.
- 86 baselines refreshed in `tests/__screenshots__/visual.spec.js/`:
  - `privacy` light and dark, desktop and mobile (4).
  - Mobile light and dark for all 41 tool pages except secret-checker (82). Each was compared pixel by pixel: 44 px taller at the link, a full stop after "Send feedback", and at most 7 stray edge pixels elsewhere.

## Not tested
- The live site, Cloudflare's build and whether it can fetch the git history there.
- WebKit with a service worker: it wasn't available on the local test address.
- Real Safari and real phones: only Playwright's browsers and phone emulation.
- Whether the articles' claims about other companies are true. The new iLovePDF and Smallpdf source links open; Adobe's returned 403 to the script.

The Worker ran on a temporary database with a throwaway admin, both deleted. The project's local database was not used.
