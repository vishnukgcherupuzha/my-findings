# STATUS: Picmend expansion

Branch: `topic/picmend-expansion` (local only, nothing pushed).
Stage: Phase 0 done (shared pieces, local base commit). Phase 1 agents next. Brief, plan and design were approved together on 2026-12-22.

## Running now
- S1 DONE: every model and the ORT WASM come from /ai/* (Worker → R2 `picmend-ai`; locally `.ai-assets/` via `npm run ai:fetch`). That is 234.6 MB in 15 files, ORT under a versioned path. A browser run showed no requests to huggingface.co or jsdelivr. Building needs Node 24 (nvm).
- S2 DONE: errors.js (checkFile/checkPixels/explainDecodeError, 200 MB / 100 MP), BatchTool accept/maxBytes/maxPixels, zip safeName/uniqueNames, ConvertImage preset {format,quality,from,fill,metaNote} + hasAlpha + fill picker, ModelGate.jsx, limits block in ToolAbout/VariantAbout, /og/variant-<slug>.png. Lint and vitest (529) pass. Not built yet.
- S3 DONE: tests/fixtures.js (GA blocked for every spec), GTM skipped under webdriver, watchRequests/expectNoUserDataLeaves/makeBigJpeg in helpers, firefox and webkit projects (installed), fixtures transparent.png, corrupt.jpg and not-an-image.jpg. Lint and vitest (510) pass. Playwright not run yet. There are no face photos in the fixtures.
- Research: B (passport rules in a browser), C (plate model licences), F (SEO intent map). Output goes to handoff/.

## Decisions made during work
- Plates are manual boxes (handoff/C-plate-models.md). 13 candidates were checked. None has a permissive licence on code, weights and data at ≤10 MB with global plates. The nearest is open-image-models YOLOv9-t, but it was trained with a GPL fork on web-scraped data, so it is excluded. The page says plates are added by hand.
- Passport values were verified in Chrome (handoff/B-passport-rules.md).
  - UK print: 35×45 mm, head 29–34 mm, cream or light grey.
  - UK digital: ≥600×750 px, 50 KB–10 MB, no head proportion published.
  - US print: 2×2 in, head 25–35 mm, white or off-white. No pixel rule for the passport; 600×600 is the visa rule and is not used.
  - India online: 630×810 px, face 80–85%, white. This applies to applications made abroad, per the NY consulate PDF on gov.in; the embassy.passportindia original did not load. The page must label it that way.
  - India print: 35×45 mm, white. PSK applicants are photographed at the counter.
  - The UK digital and India print presets are added because they are verified.
- F research done (handoff/F-seo-research.md).
  - convert-image is retitled to drop the HEIC focus.
  - resize-image loses the "passport photo size" keyword.
  - The passport-photo-size reference page uses Article schema.
  - Sibling links to blur-face and upscale-image need replacements once they stop being variants.
  - About 10 "Hugging Face/jsDelivr" copy spots and the "transparent becomes white" claims are fixed after S1.
  - To ask the user: the remove-background FAQ claims "remove.bg closed in December 2026", which is unverified and outside this task.

## Phase 1 (started 2026-12-22, base fb63291)
Agents A to E run in worktrees on branches topic/picmend-a…e. Playwright ports: A 4501, B 4502, C 4503, D 4504, E 4505. Shared-file patches go to handoff/<X>.md.
F writes the final copy once the tools work.

## Open issues
- The R2 bucket and uploads happen only at delivery, after the user says yes.
- The user approved the remove-bg-alternative rewrite (2026-12-22). A content agent is doing it in this tree; the tools.js FAQ line is updated to "closed on 1 December 2026 and now redirects to Canva".

## Phase 0 checks (2026-12-22)
- Lint OK, typecheck 0 errors, vitest 529 passed, build OK.
- Playwright desktop and mobile all pass after refreshing the convert-image baselines (it now shows the metadata line).
- Firefox and WebKit run the Picmend and Veilmend specs (CROSS_BROWSER in playwright.config.js): 230 passed, 2 failed in WebKit:
  1. screenshot-scrubber blur keeps 5.6% of the original pixels in WebKit. Canvas `ctx.filter` blur is missing or weaker there, so the fallback is weak. This is a privacy bug. Agent C builds a filter-free blur module (`src/lib/image/blur-face/blur.js`), and the lead wires it into `render.js` and `privacy/paint.js`.
  2. Image editor: in WebKit the canvas does not come back after a reload (session restore). The lead looks at this during review.
- Linemend PDF specs fail in Firefox/WebKit (pdf-editor-reflow, redact-pdf, contact clipboard permission, tool-engage pill). These problems already existed and are outside this task; they run in Chromium only for now.
- remove.bg: the claim was checked (closed 1 Dec 2026, redirects to Canva). The `remove-bg-alternative.mdx` article still treats it as live. I offered the user a rewrite and am waiting for the answer.

## Phase 2 integration (lead tree, uncommitted)
- A (converters): merged. Shared patches applied:
  - WebP orientation in `core.decode` (Chrome and Firefox ignore EXIF in WebP; Safari applies it).
  - Animated WebP note.
  - Fill-picker CSS clash fixed (`pm-sw` → `pm-fsw`).
  - Per-preset hero facts.
  - Converter baselines refreshed with `--update-snapshots=all`. The hero change was only about 4k px, right at the threshold, so plain update kept the old images.
- C (blur-face): merged. It is now its own tool.
  - `effects.js` is wired into `privacy/paint.js` and `editor/render.js`, which fixes the WebKit blur privacy bug.
  - Variant removed and siblings replaced.
  - faces-adapter is NOT wired yet: it needs a ModelGate first, otherwise the scrubber downloads 14 MB with no notice.
- D (image-to-text): merged from 9bf1dd1. English, Hindi and Malayalam ship (98–100% on clean synthetic text). The Picmend SW no longer precaches the tesseract cores.
- `image-core.test` category check is order-insensitive now.
- Agents A and C did not commit: AGENTS.md says no commit without the user's explicit permission. Integration therefore copies their files into this tree. The user has been asked whether local, unpushed commits on topic branches are allowed.
- Fixture bugs (lead to fix): `tests/fixtures/photo-rot6.webp` has two VP8X chunks; `photo.heic` is a 24-byte stub. A added real fixtures under `tests/fixtures/{heic,webp}-to-jpg/`.
- B (passport): merged.
  - The maker covers UK print/digital, US print, India online (abroad) and India print.
  - passport-photo-size is now an Article-schema reference page.
  - faces.js now also returns keypoints.
  - Icon and guide conflicts were resolved by keeping both sides.
  - The face tests use a synthetic face drawn on a canvas.
- Visual baselines must be refreshed with `--update-snapshots=all`. A plain update skips diffs under the 0.2% threshold, such as one new sidebar item, and leaves stale images.
- Flaky: in `convert-pages` png-to-jpg the ZIP click sometimes gives no download (1 in 16 runs). This goes to the review stage.
- E: merged watermark-image, photo-collage and favicon-generator (files plus tools.js entries).
  - Upscaler: NO-GO. A 512 px image at 2x takes 59 s unthrottled on Pixel 7 emulation and an estimated ~235 s at 4x CPU throttle, against a 90 s limit. WebGPU could not be measured headless.
  - /tools/image/upscale-image stays as the existing editor variant page. Numbers are in handoff/E.md.
- F (SEO and content) is working in the lead tree. Then: refresh all baselines with `=all`, run the full suite, then the fresh reviewer.
- F (SEO/content): done in the lead tree (handoff/F.md). Intent fixes, nav sections (Edit/AI/Optimise/Convert/ID photos incl. E's tools), hub, home band, ai-privacy, 19 articles, tests/redirects.spec.js. Lint OK, vitest 636, build OK, Playwright redirects+seo-gaps+tools+tool-nav desktop 99/99. Trailing-slash old URLs 404 locally (reported, not changed). Visual baselines not refreshed.

## Stage 6 review (2026-12-22)
06-review.md: 0 blocking, 3 should-fix, 4 nits.
- S1: the pure-JS blur in the editor's `redact()` re-runs every frame. A big box costs about 0.5 s per frame.
- S2: visual baselines are not green. qr-code-generator on desktop fails 8/8 (sidebar scrollIntoView timing). /articles on desktop varies by 23 px.
- S3: verify the GTM container has no click-text triggers on tool pages.
- The png-to-jpg ZIP flake was not reproduced in 200 runs. The WebKit editor restore bug is confirmed pre-existing (it also fails on main).
Next: the user decides whether S1–S3 go back to the coder, or goes straight to stage 7 (needs an explicit "yes, commit and push").

## Stage 4 loop 1 (review fixes, 2026-12-22)
- S1: effects.js blur runs its box-blur passes on a small grid (8 samples per cell), fuses composite+shrink, inline xorshift noise. 2000×1500 box: 459 → 53 ms (400×300: 21 → 2.6 ms). editor/render.js caches each redaction per tone canvas + object id (key: whole-pixel rect, mode, amount), drawn unclipped. New large-box unit test.
- S2: ToolNav sets scrollLeft/scrollTop on its own scrollers (no window scroll), now and after fonts.ready. openStable forces content-visibility:visible (the /articles height depended on capture timing). Baselines refreshed with =all (22 PNGs: /articles + mobile pill-row offsets).
- ZIP: BatchTool preloads zip.js after the first finished item. The png-to-jpg ZIP flake still shows about 1 in 20 under load (click done, no download, no page error); cause not found.
- Nits: worker URIError → 404; core.js closes the bitmap on failure and lazy-loads orient.js only for WebP; passport and collage close bitmaps; ocr.js swallows the orphaned rejection after a cancel.
Next: stage 5/6 re-check, then stage 7 needs the user's explicit "yes, commit and push".

## Delivered 2026-12-22
- The user approved all five steps. R2 had to be enabled in the dashboard first; the user did that.
- R2 bucket `picmend-ai` created. 15 files (234.6 MB) uploaded; every one was read back and its sha256 matched.
- `topic/picmend-expansion` pushed and merged into main (64e7078).
- Deployed as Worker version 882839db. The AI_ASSETS binding is live.
- Live checks:
  - All 12 Picmend pages return 200, and the sitemap returns 200.
  - `/ai/` serves BlazeFace and the 26.9 MB ORT wasm from R2 with immutable cache and CORP same-origin.
  - Pages no longer reference huggingface.co or jsDelivr.
  - Redirects are a single 301.
- Open:
  - `/heic-to-jpg/` with a trailing slash returns 404. Page URLs with a trailing slash 307 to the no-slash URL.
  - `ai-card.webp` still shows a Hugging Face download and needs retaking.
  - The png-to-jpg ZIP test is flaky, failing about 1 in 20 runs under load.
  - WebKit editor restore after reload fails; this bug was already there.
  - The user should check the GTM container for click-text triggers on `/tools/image/*`.
