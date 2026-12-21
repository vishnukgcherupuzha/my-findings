# Design: Picmend SEO follow-up fixes

Approved with the plan (02-plan.md). This file fixes the exact strings and the shot list.

## Titles (src/tools.js, before the " · Picmend" suffix)
- image-editor: `Free Photo Editor Online, No Upload`
- remove-background: `Remove Background from Image Free, No Upload`
- resize-image: `Resize Image Online in Pixels or Percent, Free`
- convert-image: `HEIC to JPG and Image Converter, Free, No Upload`

## Descriptions (≤ 160)
- image-editor: `Edit photos in your browser: crop, adjust light and colour, add text, draw and blur. Remove backgrounds with on-device AI. Nothing is uploaded.`
- remove-background: `Remove the background from any photo with AI that runs in your browser. Get a transparent PNG or a new colour. No upload, no sign up, no watermark.`
- compress-image: `Shrink JPG, PNG and WebP photos to a size like 100 KB or 200 KB, or pick a quality. Batch compress with a ZIP download. Nothing is uploaded.`

## Base.astro
`fullTitle` for `type === "article"`: bare title if `${title} · ${SITE.name}`.length > 60. Only the `<title>` changes.

## Legal.astro
New optional props: `seoTitle?: string` (title tag only; H1 stays `title`), `jsonLd?: object[]`, `crumbs?: [string, string][]` (renders `Breadcrumbs` above the H1). Defaults leave Privacy, Terms, Contact byte-identical apart from nothing.

## AI privacy page
- seoTitle: `Is Picmend's AI Private? On-Device Models Explained`
- FAQ as a `[q, a][]` const, rendered in a `<section id="faq">` (h2 "Frequently asked questions", dl like the hub) and passed to `faqLd`. Answers must be true to `src/lib/image/editor/ai.js` and the existing page copy; model sizes come from `AI_MODELS`, not hard-coded.
- JSON-LD: breadcrumbLd (Home, Tools, Image tools, How Picmend AI works), Article (headline, description, dateModified 2026-12-21, author/publisher as in articles/[slug].astro), faqLd.

## Metadata remover links
- `related` on image-editor: remove-background, compress-image, resize-image, convert-image, remove-photo-metadata.
- `related` on convert-image: compress-image, resize-image, image-editor, remove-photo-metadata.
  (Check how many items ToolAbout/ToolAside render so the remover is actually shown.)
- Hub: bullet in "Which tool do I need?" and an entry in `listed`.

## Article images
Reuse: best-free-image-editor → ed-text.webp; compress-image-to-100kb → compress.webp; convert-heic-to-jpg → convert.webp. Alt text written for the article, not copied.

New (public/picmend/shots, 912px wide WebP, via scripts/picmend-shots.mjs on the built site):
- `bg-product.webp` or similar: second background-removal before/after → remove-background-from-photo-free (near the top).
- `ai-card.webp`: AI model card with name, size, licence → how-browser-ai-background-removal-works.
- `metadata.webp`: metadata remover listing GPS/camera data on a sample photo with dummy GPS → remove-location-from-photos.
- `passport.webp`: resize tool on the passport preset → uk-passport-photo-size (+ VARIANT_SHOTS["passport-photo-size"]).
- `formats.webp`: one photo converted to JPG, PNG, WebP, AVIF with sizes → jpg-vs-png-vs-webp-vs-avif.

Sample photos: freely licensed only, no real personal location data. If a shot cannot be captured truthfully, leave that article without a new image and report it rather than faking one.

## Nav.astro (default nav)
After the "Tools" link: `Image tools` → /tools/image, `PDF tools` → /tools/pdf, class `nav-link nav-prod`, hidden at ≤ 760px.

## Addendum: Picmend install (mirror Linemend)
- Icons: `scripts/picmend-icons.mjs` from `src/assets/brand/picmend-logo.svg` → `public/picmend/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (apple-touch-icon and favicon exist; don't change them).
- Manifest: `public/tools/image/manifest.webmanifest`, id and start_url `/tools/image/image-editor`, scope `/tools/image/`, name Picmend, same colours as Linemend unless Picmend's brand colours differ, shortcuts to editor, remove background, compress. File handlers for common image types opening the editor only if the editor already accepts launch files; otherwise leave out.
- Service worker: generalise `scripts/linemend-sw.mjs` into one function taking `{ base, name, cachePrefix, fallback, icons }`, keep `writeLinemendSw` output byte-compatible (same cache name scheme "linemend-<hash>", same file), add Picmend → `dist/tools/image/sw.js`, cache prefix "picmend-". Wire in `astro.config.mjs` next to the Linemend call. Third-party AI model downloads (Hugging Face) stay outside the worker, as cross-origin requests already do.
- `Base.astro`: Picmend pages get the manifest link, `apple-mobile-web-app-title` Picmend, `mobile-web-app-capable`, and the install script.
- Install script: make `LinemendInstall.astro` serve both (prop for base path) or add a sibling; register `/tools/image/sw.js` with scope `/tools/image/`.
- `ToolEngage.astro`: Install button and iOS hint for image tools too, wording "Install Picmend". Class names can stay.
- Copy must not promise AI works offline before a model has been downloaded once.
