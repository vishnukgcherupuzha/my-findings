# 06 Review: Picmend expansion

Reviewer: fresh stage-6 agent, 2026-12-22. Scope: `git diff main...HEAD` (fb63291..59edaf1, incl. c471232). No code changed.

## Verdict
**No BLOCKING findings.** 3 SHOULD-FIX, 4 NIT. The pass is clean only if the user accepts the two test-suite items (S2) as known. Otherwise they go back to the coder.

## SHOULD-FIX
**S1. The JS blur is slow on large boxes in the image editor (perf regression)**: `src/lib/image/editor/render.js:67-79`, `src/lib/image/blur-face/effects.js:160-176`.
- `redact()` now runs the pure-JS blur on every `renderFinal`. That happens on every doc change: each pointermove while you drag or resize any object (ImageEditor.jsx:246).
- Measured in Node with `applyEffectData`: 400×300 takes 39 ms, 1000×700 takes 119 ms, 2000×1500 takes 479 ms. The old code used a GPU canvas filter.
- Failure: a big blur box on the 2048 px preview means about 0.5 s per frame on desktop and seconds on a phone. Pixelate is fine (5–27 ms).
- Fix: do the box-blur passes on the shrunk sw×sh grid, then upscale and add noise. Or cache each redaction's pixels keyed on rect, amount and tone. Keep the "no original pixel" tests.

**S2. Visual tests are not green (stale or unstable baselines, not product bugs)**
- `qr-code-generator` light/dark on desktop failed 8/8 runs (about 9.3k px each). The diff is only in the sidebar's scroll offset. The cause is `ToolNav.astro:52`: `scrollIntoView({block:"nearest"})` runs before layout and fonts settle, and the list is now longer. Fix: run it after `document.fonts.ready`, or have `openStable` set `.tool-nav` scrollTop. Then refresh with `=all`.
- `/articles` on desktop failed 4/8 runs. Height is 3131 vs 3154 (23 px). The gap sits above the "Show more" button under the Picmend group, so it is a layout-timing variation in the collapsed card list. Fix: wait for the list to settle, or mask that block.

**S3. The privacy proof skips analytics requests**: `tests/helpers.js` `expectNoUserDataLeaves` skips ANALYTICS URLs, and GA is aborted in tests.
- No new code calls gtag or dataLayer (grep is clean).
- But the GTM container is configured remotely. An all-elements click trigger would send "Click Text" from tool pages, for example OCR text in image-to-text.
- Fix: before release, check that the GTM container has no click, element-visibility or form triggers on `/tools/image/*`. Optionally, have the helper assert that no analytics request was *attempted* with the needles.

## NIT
- N1 `worker/index.js:33`: a malformed `%` in the path makes `decodeURIComponent` throw, which gives a 500 instead of a 404. Wrap it in try/catch.
- N2 `src/lib/image/core.js:28`: if `uprightWebp` throws, the decoded bitmap is never closed. Separately, `core` now pulls in `metadata/strip.js` for every Picmend tool (+4.4 KB raw on compress-image). Lazy-import `orient.js` only for WebP.
- N3 `PassportMaker.jsx:125-128`: the previous `photo.src` bitmap is not closed when a new photo opens, and `src` is not closed on the too-big path. `PhotoCollage.jsx:154`: a removed photo's bitmap is not closed. GC reclaims these, but slowly.
- N4 `src/lib/privacy/ocr.js:69-74`: after an abort, the `run` promise rejects with nobody handling it. You get an unhandled rejection in the console with no user data.

## Known open items
- **png-to-jpg ZIP flake** (convert-pages.spec.js:146): could not reproduce. 200 runs passed: 40 on desktop, then 40 each on desktop, mobile, firefox and webkit with 12 workers. The done-modal is ruled out (`hideDoneModal` is set).
  - The only plausible cause: `downloadAll` awaits a dynamic import plus `makeZip` before `a.click()`. Under heavy load this can outlive Chrome's user activation, and the "multiple downloads" block then drops the download.
  - Fix if it recurs: preload `zip.js` once `ok.length > 1`.
  - Also pre-existing: `work()` is called inside a `setItems` updater (BatchTool.jsx:83), which is a side effect in an updater.
- **WebKit image-editor restore after reload**: confirmed as a pre-existing bug. It fails the same way when HEAD's spec runs against main's build. It is not part of this task.

## Verified clean (what I ran)
- Lint OK. Vitest 636/636.
- Playwright: blur-face, convert-pages, favicon, image-to-text, passport, collage, watermark, redirects, screenshot-scrubber and privacy-tools all pass in desktop and webkit (138/138). This includes the "blur/pixelate leaves no original pixels" checks in WebKit.
- Privacy:
  - grep of the new code: no fetch, sendBeacon, XHR, gtag or console calls carrying user data.
  - Models and WASM: same-origin only. That means `/ai/*` (assets.js), MediaPipe and tesseract via `?url` under `/_astro/`, and lang data under `/ocr/`. SlimSAM is `status: "soon"` and is not loaded.
  - Every new spec calls `expectNoUserDataLeaves`.
  - Blur: effects.js flattens the box onto an opaque average, writes every pixel with alpha 255 and adds noise. Exports are re-encoded with `toBlob` and passed through `cleanExport`.
- Passport:
  - The words "guaranteed", "approved" and "compliant" never appear in visible text. "Compliant" only appears inside the India source PDF URL.
  - Values match B-passport-rules: UK 35×45 mm with head 29–34 mm; UK online ≥600×750 px, 50 KB–10 MB; US 2×2 in with head 25–35 mm; India online 630×810 px with face 80–85%; India print.
  - The UK print scope warns that the photo must not be cut down from a larger picture (presets.js:33).
- Accessibility (axe is not installed, so I inspected the markup):
  - Blur boxes: arrow keys move, Shift resizes, Space toggles, Delete removes.
  - Collage: Shift+arrow swaps cells, and swaps are bounds-checked.
  - Passport guides: `role=slider` with value text and arrow keys.
  - Inputs are labelled, and progress is in live regions or a progressbar.
- SEO (script over dist):
  - All 12 pages have 1 H1, a unique title and description, and a self canonical.
  - JSON-LD has BreadcrumbList, WebApplication (Article for passport-photo-size) and FAQPage. Every FAQ question and answer is visible on the page. No ratings.
  - All pages are in the sitemap, and no internal /tools, /articles or /og link is broken.

## First-load JS (raw bytes, HTML scripts + static import graph; main → HEAD)
| Route | main | HEAD |
|---|---|---|
| / | 2,401 (+4,886 inline) | 2,401 (+5,031) |
| /tools | 2,401 (+6,553) | 2,401 (+7,407) |
| /tools/image | 2,401 (+5,772) | 2,401 (+6,630) |
| /tools/image/compress-image | 391,452 | 400,263 (+8.8 KB: errors.js, strip.js, core) |
| /tools/pdf/merge-pdf | 254,600 | 254,653 |
| /articles/remove-bg-alternative | 2,401 (+6,136) | 2,401 (+6,721) |

Gate: reviewer pass, with no blocking findings. Next is stage 7 delivery, which needs the user's explicit "yes, commit and push" (and permission for the R2 bucket, uploads and deploy).
