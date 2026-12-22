# E: watermark-image, photo-collage, favicon-generator, upscale-image (go/no-go)

Branch `topic/picmend-e` (from fb63291). Changes are **uncommitted** in the worktree: the coder role here may not commit (AGENTS.md rule 4 and the agent instructions), so the lead commits.

## Built (3 new tools)
| Tool | Files |
|---|---|
| watermark-image | `src/components/tools/image/watermark-image/{WatermarkImage.jsx,watermark.css}`, `src/lib/image/watermark-image/watermark.js`, page, icon, `tests/watermark-image.spec.js`, `tests/unit/watermark-image.test.js` |
| photo-collage | `src/components/tools/image/photo-collage/{PhotoCollage.jsx,collage.css}`, `src/lib/image/photo-collage/layout.js`, page, icon, `tests/photo-collage.spec.js`, `tests/unit/photo-collage.test.js` |
| favicon-generator | `src/components/tools/image/favicon-generator/{FaviconGenerator.jsx,favicon.css}`, `src/lib/image/favicon-generator/{ico.js,favicon.js}`, page, icon, `tests/favicon-generator.spec.js`, `tests/unit/favicon-generator.test.js` |

What differs from F's draft: collage limits name the real export cap (8192 px "Full detail", Safari 16.7 MP) and the "Add text" limit points at the image editor in plain text (related arrays only take tool slugs, so F's variant links `instagram-image-size`/`add-text-to-photo` are not in `related`). Watermark "related" is tools only. Favicon also takes a letter/emoji, so step 1 says so.

## Upscale: NO-GO (existing editor variant left untouched)
Setup: production build, `tests/serve.mjs`, Playwright Chromium headless, Pixel 7 emulation, 512×512 PNG at 2x through the current worker (`upscale.worker.js`, Swin2SR x2 fp32, wasm, 256 px tiles → 9 tiles). Host: Apple Silicon Mac.
| Run | Result |
|---|---|
| CPU throttle 1x | 59.1 s total (≈6.5 s per tile) |
| CDP `Emulation.setCPUThrottlingRate` 4x (page) | 61.1 s: the throttle does not reach the worker |
| 4x sent to the worker target over raw CDP | refused: "Operation is only supported for pages, not workers" (59.1 s) |
| Estimated 4x throttled | ≈ 59 × 4 ≈ **235 s**, far over the 90 s limit (the work is all in the worker) |
| One-tile probe, wasm | model load 6.6 s; tiles 8.9 / 8.5 / 6.0 s; 1 thread (`crossOriginIsolated` false, so no wasm threads) |
| One-tile probe, WebGPU | adapter was SwiftShader (software); no tile finished in 300 s. WebGPU does not beat wasm, matching the 60-85x finding of 2026-12-21 |
| Memory | `performance.memory.usedJSHeapSize` of the page ≤ 9.5 MB (worker heap not visible); no crash |

Even unthrottled on a fast laptop, 2x on 512×512 takes about a minute; a mid-range phone would take several minutes. So the dedicated page is not shipped: `src/pages/tools/image/upscale-image.astro` and the `upscale-image` variant are unchanged. The temporary probe page and worker were deleted and never built into a shipped dist.
Ideas if revisited: cross-origin isolation (COOP/COEP) for multi-threaded wasm, an int8/fp16 model, or a smaller tile overlap.
Copy consequences: do **not** apply F's ai-privacy row "The upscaler uses your graphics chip when that's faster"; the upscaler stays processor-only. F §4 "upscale-image" rewrites (2x/4x) do not apply.

## Shared-file snippets (applied in this worktree so the build passes)
### `src/tools.js`: add to ALL_TOOLS, before `// Coming soon`
```js
  {
    slug: "watermark-image", category: "image", status: "live", icon: "stamp",
    name: "Add a watermark", navName: "Watermark",
    title: "Add a Watermark to Photos, Free, No Upload",
    description: "Add your name, website or logo as a watermark to one photo or a whole batch. Set position, size and opacity, then download a ZIP. Free, no upload.",
    h1: "Add a watermark to photos",
    blurb: "Text or your logo on one photo or a whole batch. Corner or tiled, ZIP download.",
    promise: "Text or your logo, on one photo or a whole batch, placed where you want and as faint as you like.",
    tag: "New",
    related: ["watermark-pdf", "photo-collage", "compress-image", "resize-image"],
    keywords: ["add watermark to photo", "watermark photos free", "add logo to photo", "batch watermark images", "watermark image online"],
    features: ["Text in the site's fonts, or your own logo (PNG, WebP, JPG or SVG)", "Nine positions plus a nudge, or tiled at any angle", "Size relative to each photo's width, opacity and angle", "Live preview on the first photo", "Batch with ZIP download, same format out as in"],
    steps: ["Drop one or more photos.", "Type your text or choose a logo (a PNG with a transparent background looks best).", "Set the position, size, opacity and angle, or tile it across the photo.", "Download each photo, or all of them as a ZIP."],
    limits: [
      "A watermark puts people off copying. It doesn't stop them. It can be cropped out or painted over.",
      "In a batch, the same settings apply to every photo. Very different shapes may need a second pass.",
      "Saving re-encodes the photo. Location, camera details and other metadata are removed. HEIC, GIF and BMP are saved as JPG or PNG.",
      "It doesn't add invisible or digital watermarks.",
    ],
    faq: [
      ["How do I watermark photos for free?", "Drop the photos here, type your name or add a logo, set the opacity, and download. There's no sign up and Picmend adds no watermark of its own."],
      ["Can I watermark lots of photos at once?", "Yes. Drop them together. The same watermark goes on each, sized to each photo's width, and you download a ZIP."],
      ["Where should I put a watermark?", "Over part of the subject, faint enough to see through. A watermark in an empty corner is the easiest to crop off."],
      ["Can someone remove my watermark?", "Sometimes, with editing tools or AI erasers. A large, tiled, faint watermark is harder to remove than a small corner one."],
      ["Are my photos uploaded?", "No. Everything happens in your browser."],
    ],
  },
  {
    slug: "photo-collage", category: "image", status: "live", icon: "layout-grid",
    name: "Photo collage maker", navName: "Collage",
    title: "Photo Collage Maker, Free, No Upload",
    description: "Put several photos into one picture: pick a grid, drag photos into place, set the gaps and background, then save. Free, no watermark, nothing uploaded.",
    h1: "Photo collage maker",
    blurb: "2 to 9 photos in one picture: grids, shapes for Instagram and more, high-res JPG or PNG.",
    promise: "Two photos side by side, a 2 × 2 grid or more, in one picture, sized for Instagram or anything else.",
    tag: "New",
    related: ["image-to-pdf", "compress-image", "resize-image", "watermark-image"],
    keywords: ["photo collage maker", "combine photos into one", "put two photos side by side", "photo grid", "collage maker free"],
    features: ["2 to 9 photos, 15 grid layouts", "Square, 4:5, 9:16, 16:9, 3:2 and A4 shapes", "Drag to swap cells, move and zoom each photo in its cell", "Gap, border, rounded corners and background colour", "Save as JPG or PNG at 2048 px, 4096 px or full detail"],
    steps: ["Drop your photos.", "Pick a layout and a shape, such as square, 4:5 or 16:9.", "Drag photos between cells, and move or zoom each one inside its cell.", "Set the gap and background colour, then save as JPG or PNG."],
    limits: [
      "Layouts are grids. There are no freeform, overlapping or heart-shaped collages.",
      "No text, stickers or frames. Add text afterwards in the image editor.",
      "Each photo is cropped to fit its cell. Move it inside the cell to choose what shows.",
      "Full detail goes up to 8192 px on the long side. If the browser can't make a picture that big (iPhone and iPad Safari stop at about 16.7 megapixels), it saves the largest it can and tells you the size.",
    ],
    faq: [
      ["How do I put two photos side by side?", "Drop both, pick the side by side layout, then save. Choose the shape first if it's for a particular app."],
      ["What size should a collage for Instagram be?", "1080 × 1350 (4:5) or 1080 × 1080 (square). Pick that shape before you arrange the photos. 2048 px is plenty for Instagram."],
      ["Does it add a watermark?", "No. Picmend never adds a watermark."],
      ["Can I make a PDF with one photo per page instead?", "Yes, with JPG to PDF in the PDF tools."],
      ["Are my photos uploaded?", "No. The collage is built in your browser."],
    ],
  },
  {
    slug: "favicon-generator", category: "image", status: "live", icon: "image-plus",
    name: "Favicon generator", navName: "Favicon",
    title: "Favicon Generator: ICO, PNG and Manifest",
    description: "Turn a logo or image into a favicon.ico, Apple touch icon, Android icons and site.webmanifest, plus the HTML to paste. Free, runs in your browser.",
    h1: "Favicon generator",
    blurb: "favicon.ico, Apple touch icon, Android icons and a manifest from one image or a letter, in one ZIP.",
    promise: "One square image in, every icon a browser and phone asks for out: favicon.ico, Apple touch icon, Android icons and a manifest, in one ZIP.",
    tag: "New",
    related: ["resize-image", "remove-background", "convert-image", "compress-image"],
    keywords: ["favicon generator", "favicon ico", "png to ico", "apple touch icon", "site.webmanifest icons"],
    features: ["favicon.ico with 16, 32 and 48 px inside", "16 and 32 px PNGs, 180 px Apple touch icon, 192 and 512 px Android icons", "From a PNG, JPG, WebP, SVG or HEIC, or a letter or emoji on a colour", "Fit with padding or crop to square, background colour and shape", "site.webmanifest and an HTML snippet to copy"],
    steps: ["Drop a square logo or image, ideally 512 × 512 px or larger. An SVG or PNG with transparency works best. Or type a letter or emoji.", "Check the previews at 16, 32, 48 and 180 px. Add padding or a background colour if it's hard to see.", "Download the ZIP and put the files in your site's root folder.", "Paste the HTML snippet into your page's <head>."],
    limits: [
      "At 16 × 16 pixels fine detail disappears. Simple shapes and one or two letters read best.",
      "A non-square image is padded or cropped to a square.",
      "It makes no SVG favicon or dark-mode version.",
      "It doesn't upload anything to your website for you, and it doesn't check your live site.",
      "Browsers keep old favicons in their cache for a long time. Hard-refresh to see the new one.",
    ],
    faq: [
      ["What sizes does a favicon need?", "A favicon.ico with 16, 32 and 48 px inside it for browsers, a 180 px Apple touch icon for iPhone home screens, and 192 and 512 px PNGs in a web manifest for Android. This makes all of them."],
      ["How do I add a favicon to my website?", "Upload the files to your site's root folder and paste the HTML snippet into the <head> of your pages."],
      ["Can I make an ICO from a PNG?", "Yes. Drop the PNG, and favicon.ico is in the ZIP."],
      ["Why don't I see my new favicon?", "Browsers cache favicons hard. Do a hard refresh, open the site in a private window, or wait a day."],
      ["Is my logo uploaded?", "No. The icons are made in your browser."],
    ],
  },
```
Icons use lucide names already in `LucideIcon.jsx` (`stamp`, `layout-grid`, `image-plus`), so that file is unchanged.

### `src/picmendVariants.js` `TOOL_GUIDES` (from F; not applied, optional)
```js
"watermark-image": [], "photo-collage": ["social-media-image-sizes"], "favicon-generator": ["jpg-vs-png-vs-webp-vs-avif"],
```
### `watermark-pdf` related (F): add `"watermark-image"`.

### `tests/unit/image-core.test.js` (applied): the image category test listed exactly 5 tools; it now checks the first 5 and that the new slugs are present.

### Visual baselines
`tests/visual.spec.js` covers every tool URL, so the 3 new pages need baselines, and the image hub and every image tool page change (tool sidebar). Refresh once all agents are merged (`npm run test:e2e:update`, desktop + mobile).

## Checks (this worktree)
- `npm run lint`: 0 errors (warnings match existing patterns). `npx vitest run`: 548 passed. `npm run build`: OK.
- Playwright, my 3 specs + tools/tool-nav/tool-layout, desktop/mobile/firefox/webkit: 412 passed. One earlier WebKit run timed out waiting for the batch ZIP download (BatchTool `downloadAll`), then passed 3/3 on repeat and in the full run: possible flake in the shared shell.
