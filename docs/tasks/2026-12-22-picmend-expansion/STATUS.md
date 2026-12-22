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
