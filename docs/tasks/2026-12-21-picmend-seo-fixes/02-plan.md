# Picmend SEO follow-up fixes

## Context

An SEO audit of the live Picmend pages confirmed the last round of work and left a short "still to fix" list: one broken link, titles and descriptions that Google will cut off, a thin AI privacy page, 8 image articles with no pictures, and the metadata remover not being reachable from Picmend. This plan closes that list.

Decisions already made with the user:
- Article titles: drop the site suffix automatically when the full title would pass 60 characters.
- Article images: reuse existing screenshots where they fit, capture about 5 new real ones.
- Main menu: add both "Image tools" and "PDF tools".

Two things the repo shows that the audit got slightly wrong:
- Article titles end in " · vshnoooooo" (13 chars), not " · Picmend". That suffix is why they run to 64–72.
- `resize-image` (73) and `convert-image` (69) titles and the `compress-image` description (164) are also over the limits, so they are included.

## Workflow

Per `AGENTS.md`: task folder `docs/tasks/2026-12-21-picmend-seo-fixes/`, branch `topic/picmend-seo-fixes`. The audit plus the three answers above are the brief (`01-brief.md`); this plan becomes `02-plan.md`; a short `03-design.md` records the final title/description strings and the shot list. Then coder → tester → reviewer. No commit, push or deploy without an explicit yes.

## Changes

### 1. Broken link
`src/content/articles/how-browser-ai-background-removal-works.mdx:86`: `/ai-privacy` → `/tools/image/ai-privacy`.

### 2. Titles and descriptions (`src/tools.js`, image category entries)
Target: title + " · Picmend" ≤ 60, description ≤ 160.

| Tool | New title (before suffix) | Full length |
|---|---|---|
| image-editor | Free Photo Editor Online, No Upload | 45 |
| remove-background | Remove Background from Image Free, No Upload | 54 |
| resize-image | shorten to ≤ 50, keep "resize image" + "pixels/KB" intent | ≤ 60 |
| convert-image | HEIC to JPG and Image Converter, Free, No Upload | 58 |

Trim descriptions for image-editor (171), remove-background (170) and compress-image (164) to ≤ 160, keeping the main keyword and "nothing is uploaded". The 13 variant pages and the hub are already within limits; leave them.

### 3. Article title suffix (`src/layouts/Base.astro`, `fullTitle`)
For `type === "article"`, use the bare title when `${title} · ${SITE.name}` is longer than 60 characters. H1s, `og:title` and JSON-LD headline are unchanged. Applies to PDF articles too.

### 4. AI privacy page (`src/pages/tools/image/ai-privacy.astro`, `src/layouts/Legal.astro`)
- `Legal.astro`: add optional `jsonLd`, `seoTitle` and `crumbs` props and pass them to `Base` / render `Breadcrumbs`. Defaults keep Privacy, Terms and Contact unchanged.
- Title tag: `Is Picmend's AI Private? On-Device Models Explained` (60 with suffix). H1 stays "How Picmend AI works", so in-app link text still matches.
- Add a visible FAQ section (5–6 questions: is my photo uploaded, where does the model come from, does it work offline, how big is the download, can I delete models, are photos used for training) and add it to the `toc`.
- JSON-LD: `breadcrumbLd([["Home",""],["Tools","/tools"],["Image tools","/tools/image"],["How Picmend AI works","/tools/image/ai-privacy"]])`, `faqLd(faq)` (both from `src/tools.js`), plus an `Article` object shaped like the one in `src/pages/articles/[slug].astro`.

### 5. Metadata remover linked from Picmend
- `src/tools.js`: add `related` to `image-editor` and `convert-image` with `remove-photo-metadata` first, then the other image tools (`relatedTools()` already supports cross-category picks).
- `src/pages/tools/[category].astro` (image hub only): add a "Which tool do I need?" bullet ("Remove location and camera data without editing the photo") linking to `/tools/privacy/remove-photo-metadata`, and add it to the `listed` array so it appears in the ItemList JSON-LD, the same way the AI privacy page is added. The tool keeps its URL under `/tools/privacy`.

### 6. Images for the 8 articles
Pattern already used in `blur-faces-in-photo.mdx`: a plain `<img src width height alt loading="lazy" decoding="async" />` in the MDX body, placed after the first how-to section.

| Article | Image |
|---|---|
| remove-background-from-photo-free | **new** before/after (different subject from `bg-portrait`), placed near the top |
| how-browser-ai-background-removal-works | **new** AI model card (name, size, licence) |
| remove-location-from-photos | **new** metadata remover showing GPS/camera data found |
| uk-passport-photo-size | **new** resize tool on the passport preset |
| jpg-vs-png-vs-webp-vs-avif | **new** same photo converted to the four formats with file sizes |
| best-free-image-editor | reuse `ed-text.webp` |
| compress-image-to-100kb | reuse `compress.webp` |
| convert-heic-to-jpg | reuse `convert.webp` |

New shots go in `public/picmend/shots/` as 912px-wide WebP, captured from the built site with Playwright following `scripts/guide-shots.mjs` (add a small `scripts/picmend-shots.mjs`), using freely licensed sample photos. The location shot must use a sample photo with dummy GPS data, never a real personal location. Add the new entries to `TOOL_SHOTS` / `VARIANT_SHOTS` in `src/picmendVariants.js` where a tool or variant page can use them too (e.g. `passport-photo-size`). Each alt text describes what is on screen.

### 7. Main menu (`src/components/Nav.astro`, default nav branch)
After "Tools", add "Image tools" → `/tools/image` and "PDF tools" → `/tools/pdf`. On narrow screens hide these two (same approach as `.lm-tool` at ≤ 760px) so the menu doesn't wrap; "Tools" still reaches both.

## Verification
1. `npm run lint` and `npm run build` pass.
2. Script over `dist/`: every `/tools/image/**` page and every article has `<title>` ≤ 60 and meta description ≤ 160; print any that fail.
3. Internal link check over `dist/` for all `href="/..."` in image pages and image articles: no 404s (confirms the `/ai-privacy` fix).
4. `dist/tools/image/ai-privacy/index.html`: one H1, new title, visible FAQ, and BreadcrumbList + Article + FAQPage JSON-LD that parses and matches the visible FAQ.
5. Each of the 8 articles has an `<img>` with alt, width and height, and the file exists in `public/picmend/shots/`.
6. `npm run dev:all` and look in the browser: hub shows the metadata remover link; image editor and convert pages list it under Related tools; main menu shows both new links on desktop and stays on one line at phone width, in light and dark themes; Privacy/Terms/Contact look unchanged.
7. After deploy (with permission): re-check the live URLs from the audit.
