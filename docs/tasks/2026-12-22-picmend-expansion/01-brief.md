# 01 Brief: Picmend expansion

Source: the user's brief from 2026-12-22. The full text is in the conversation and is summarised here. This file is the source of truth.

## Goal
Add new tools and SEO landing pages to Picmend (/tools/image). Reuse the existing engines: no second converter, no second background remover, no second canvas exporter. Keep the promise: free, no sign-up, no watermark, files never leave the device.

## Pages
- Converters, at their existing URLs: heic-to-jpg, webp-to-jpg, png-to-jpg (with a fill colour for transparency). Batch, quality and ZIP. Orientation is preserved. Each page says plainly that metadata is removed. Each has its own copy. convert-image stays the general page, linked both ways.
- passport-photo-maker (new). Presets UK print, US print and India online upload, each with an official source and a "last checked" date. Every value is re-verified, and nothing is guessed. The default mode does crop, rotate and scale only. Face detection runs on the device and suggests a crop, with adjustable head guides. It warns about head size, tilt, blur, shadows, resolution and background ("retake" if the background is wrong). Print sheets at 300 DPI: 4x6 in and A4, true size, cut guides, and a "print at 100%" note. A separate non-official mode can change the background, with a warning. It never says "guaranteed", "approved" or "compliant"; it says "checked against published size rules".
- blur-face, rebuilt at its existing URL (the brief named /blur-faces; decision: keep the live URL). Detection on the device. Users can add, move, resize and remove boxes. Effects: blur, pixelate and solid cover, with solid cover recommended. The effect is baked into the pixels and metadata is stripped. The user must check the result. Plates are manual boxes unless a permissively licensed model is good enough. Reuses the editor's blur. Cross-links to the Veilmend screenshot scrubber and metadata remover.
- image-to-text (new). OCR in a worker, with language data loaded on demand: English, then Hindi and Malayalam if their quality is acceptable. Paste, drop, camera and batch. Copy, or download as TXT. Low-confidence words are shown. Reuses Veilmend's OCR engine, self-hosted.
- watermark-image, photo-collage and favicon-generator (new). upscale-image, rebuilt at its existing URL, built last: 2x and 4x, WebGPU with a fallback, memory limits and cancel. It is dropped with a reason if it is too slow on a mid-range phone.
- SEO: one intent per page. Each page has a title, meta description, H1, steps, limits, FAQs, related tools and an OG image; a self-canonical; BreadcrumbList and WebApplication schema matching the visible content; no fake ratings. Main content is pre-rendered. Hub, home, sitemap and article links are updated. No existing URL changes. Old URLs return a single 301. British English.

## Rules
No image, text or file name leaves the device, and a network test proves it. All models and WASM are self-hosted and lazy-loaded. Existing design, icons, light and dark themes and mobile layout. Keyboard and screen-reader accessible. Clear errors for corrupt, huge and unsupported files. Permissive licences only, recorded. GA is blocked in every automated test, crawl and Lighthouse run.

## Decisions (user, 2026-12-22)
1. Self-host the models and WASM of new and existing tools. Files over 25 MiB go in R2, served same-origin under /ai/*.
2. One combined approval for brief, plan and design. Commit, push and deploy still need an explicit yes.
3. One push/deploy request at the end, after all waves.
4. The upscaler reuses the editor's Swin2SR x2; 4x is two passes.
5. blur-face is rebuilt in place. passport-photo-size becomes a reference page linking to the maker. upscale-image is rebuilt in place.

## Acceptance
Lint, typecheck, unit tests, build and Playwright (desktop, mobile, firefox, webkit) all pass. A network test for each tool shows no user data leaves and every model or WASM request is same-origin. The fresh reviewer has no blocking findings. Final report: what was built, reused and left out, test results, new URLs, and the list of pages to submit in Search Console.
