# F: SEO and content (final pass)

Lead tree, branch `topic/picmend-expansion`. Nothing is committed. Upscale-image is a NO-GO, so its variant page and copy are untouched.

## Titles, descriptions and H1s (image pages; title includes " · Picmend")
| Page `/tools/image/…` | Title (chars) | Desc | H1 |
|---|---|---|---|
| (hub) | Free Image Editor & Background Remover, No Upload (59) | 150 | Picmend: free online image editor, no upload |
| image-editor | Free Photo Editor Online, No Upload (45) | 153 | Image editor |
| remove-background | Remove Background from Image Free, No Upload (54) | 147 | Remove background |
| compress-image | Compress image to KB online: JPG, PNG, WebP, free (59) | 140 | Compress image |
| resize-image | Resize Image Online in Pixels or Percent, Free (56) | 154* | Resize image |
| convert-image | Image Converter: JPG, PNG, WebP, AVIF and HEIC (56)* | 151* | Image converter* |
| blur-face | Blur Faces and Number Plates in Photos, Free (54) | 149 | Blur faces and number plates in a photo |
| image-to-text | Image to Text (OCR): Copy Text from a Photo (53) | 149 | Image to text (OCR) |
| passport-photo-maker | Passport Photo Maker: UK, US and India Sizes (54) | 147 | Passport photo maker |
| watermark-image | Add a Watermark to Photos, Free, No Upload (52) | 146 | Add a watermark to photos |
| photo-collage | Photo Collage Maker, Free, No Upload (46) | 151 | Photo collage maker |
| favicon-generator | Favicon Generator: ICO, PNG and Manifest (50) | 146 | Favicon generator |
| heic-to-jpg | HEIC to JPG: convert iPhone photos, no upload (55) | 148 | HEIC to JPG converter |
| webp-to-jpg | WebP to JPG: convert saved web images, free (53) | 141 | WebP to JPG converter |
| png-to-jpg | PNG to JPG, choose the background colour (50) | 147 | PNG to JPG converter |
| passport-photo-size | Passport photo sizes: UK, US and India (48)* | 155 | Passport photo sizes: UK, US and India |
| add-text-to-photo | (unchanged) | 150* | Add text to a photo |
| remove-object-from-photo | (unchanged) | 151* | Remove an object from a photo |

\* changed by F. All titles ≤60, descriptions ≤155, titles/descriptions/H1s unique (scripted check).

## Intent map (final)
Primary queries as in F-seo-research.md 1a, with these fixes applied: convert-image is the general "image converter" (HEIC keywords removed, HEIC second); resize-image lost "passport photo size" (keyword, description, blurb, FAQ now points to the maker; preset kept); image-editor lost "blur image"; passport-photo-size = reference (Article schema), maker = tool. upscale-image stays an editor variant (E no-go).

## Copy changes
- tools.js: hub description/intro/FAQ ("from this site"); convert-image title/h1/description/blurb/promise/keywords/features + "Which format" FAQ; resize description/blurb/keywords/FAQ; image-editor keywords and related (blur-face); blur-face steps use real labels (Add box, Add number plate, Check the result, 14 MB one-off download); image-to-text steps (Check words, Edit text, Copy, Download TXT); pdf-scrubber FAQ points to Image to text; related: remove-photo-metadata +blur-face, screenshot-scrubber +blur-face, watermark-pdf +watermark-image. E's three entries reviewed: kept as is.
- picmendVariants.js: passport-photo-size title to sentence case; white-background FAQ points passport users to the maker; two over-long descriptions trimmed; TOOL_GUIDES: resize-image drops the passport article, adds image-to-text, photo-collage, favicon-generator.
- ToolNav PICMEND_SECTIONS: Edit [image-editor, blur-face, watermark-image, photo-collage] · AI [remove-background, image-to-text] · Optimise [compress, resize] · Convert [convert-image, favicon-generator] · ID photos [passport-photo-maker].
- Hub: AI paragraph names the face finder, text reader and "from this site"; "Which tool" adds blur-face, passport maker + sizes, image-to-text, watermark, collage, favicon; resize bullet drops passport. Home band text updated (markup only).
- ai-privacy: two FAQs (shared face finder; Tesseract text reader and language files from this site), step 2 wording, date 22 Dec 2026.

## Article links and rewrites
- Rewritten for the real UI: blur-faces-in-photo (steps, FAQ, lede; editor screenshot kept only under "the full editor also has…"), uk-passport-photo-size (title "UK passport photo size: printed and digital rules", steps use the maker, resize screenshot removed, US/India → sizes page, no "approved"). Both get `updated: 2026-12-22`.
- Hugging Face/jsDelivr claims fixed: how-browser-ai-background-removal-works (table row, privacy list, new paragraph linking blur-face, passport maker, image-to-text), remove-object-from-photo-free.
- "Transparent becomes white" fixed: convert-heic-to-jpg, jpg-vs-png-vs-webp-vs-avif (x2, links png-to-jpg), tinypng-alternative (links png-to-jpg).
- New links: compress-image-to-100kb, remove-background-from-photo-free, white-background-product-photo → passport maker (+ watermark); redact-screenshot-before-sharing → blur-face, image-to-text; how-to-search-a-pdf-for-a-word → image-to-text; how-to-convert-images-to-pdf → heic-to-jpg, photo-collage; best-free-image-editor → webp-to-jpg, blur-face, passport maker, watermark, collage, image-to-text; private-photo-editor-alternative → blur-face (no longer called an editor shortcut); social-media-image-sizes → photo-collage; jpg-vs-png → favicon-generator; remove-location-from-photos → heic-to-jpg.

## SEO checks (dist after `npm run build`)
For blur-face, image-to-text, passport-photo-maker, watermark-image, photo-collage, favicon-generator, convert-image, resize-image, image-editor, heic/webp/png-to-jpg, passport-photo-size: self canonical, BreadcrumbList, WebApplication (Article for passport-photo-size), FAQPage whose every Q/A is in the visible HTML, no rating/review; H1, promise/intro, steps and limits in the static HTML; OG files exist (/og/tool-<slug>.png, /og/variant-<slug>.png).

## Redirects
`tests/redirects.spec.js`: every REDIRECTS entry and its `.html` form is one 301 to `to`, `to` answers 200, no target is itself a redirect, plus /tools/pdf-editor. All pass.
Trailing slash (`/tools/pdf-editor/`, `/heic-to-jpg/`, `/image/`) gives **404** with tests/serve.mjs, because `_redirects` lists exact paths. Cloudflare behaviour not verified. Not changed (routing is out of scope).

## Left for the lead
- `VeilmendHub.astro` line 29 still says "Find and blur every face automatically" (C suggests "Find faces, cover them and number plates").
- `/picmend/shots/ai-card.webp` (in how-browser-ai…) shows "download from Hugging Face"; the image needs reshooting, and its alt says the same.
- `Home.astro` BAND_TOOLS = 8 shows the first 8 of 10 non-flagship image tools in ALL_TOOLS order, so collage and favicon are not in the band.
- GOV.UK print rule "Not a cut-down version of a larger picture" (in B's presets notes) sits uneasily with cropping a home photo for UK print; B/lead should confirm the maker's UK print wording.

## URLs for Search Console (request indexing)
New: /tools/image/blur-face (rebuilt), /tools/image/image-to-text, /tools/image/passport-photo-maker, /tools/image/watermark-image, /tools/image/photo-collage, /tools/image/favicon-generator.
Changed: /tools/image, /, /tools/image/convert-image, /tools/image/resize-image, /tools/image/image-editor, /tools/image/heic-to-jpg, /tools/image/webp-to-jpg, /tools/image/png-to-jpg, /tools/image/passport-photo-size, /tools/image/white-background, /tools/image/ai-privacy, /articles/blur-faces-in-photo, /articles/uk-passport-photo-size, /articles/how-browser-ai-background-removal-works, /articles/remove-object-from-photo-free, /articles/jpg-vs-png-vs-webp-vs-avif.
