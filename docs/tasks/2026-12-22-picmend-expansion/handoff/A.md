# A: converter pages (heic-to-jpg, webp-to-jpg, png-to-jpg)

Branch `topic/picmend-a`. Own files: `src/lib/image/convert/{webp-anim,orient}.js`, `tests/convert-pages.spec.js`,
`tests/unit/webp-anim.test.js`, `tests/fixtures/{heic-to-jpg,webp-to-jpg}/`, `tests/__screenshots__/convert-pages.spec.js/`.
The three page `.astro` files needed no change. The variant entries below are already applied in `src/picmendVariants.js` on this branch.

## Shared patches for the lead (not applied on this branch)

Each was applied temporarily and verified: with patches 1 and 2 in place, `tests/convert-pages.spec.js` passed 40/40
functional tests on desktop, mobile, firefox and webkit, and vitest passed 543/543. After applying them, remove the two `test.fixme` in the spec.

### Patch 1: per-file animated WebP note (`ConvertImage.jsx`)
```diff
 import { canEncodeAvif, draw, encode, EXT, layout, outName } from "../../../lib/image/core.js";
+import { webpNote } from "../../../lib/image/convert/webp-anim.js";
@@ process
     const blob = await encode(src, { mime: opts.format, quality: opts.quality / 100, bg: jpg ? opts.bg : undefined });
-    return { blob, w: src.width, h: src.height, outName: outName(file.name, EXT[opts.format]), hasAlpha: a, note: a ? "transparency filled" : undefined };
+    const note = [await webpNote(file), a && "transparency filled"].filter(Boolean).join(" · ") || undefined;
+    return { blob, w: src.width, h: src.height, outName: outName(file.name, EXT[opts.format]), hasAlpha: a, note };
```

### Patch 2: WebP orientation in every browser (`src/lib/image/core.js`)
Finding: Chrome and Firefox ignore EXIF orientation in WebP, even with `imageOrientation: "from-image"` and in `<img>`.
Safari applies it. So the same WebP came out sideways in Chrome and Firefox and upright in Safari. `uprightWebp` checks
once with a 2×1 probe image whether the browser rotates, and rotates the bitmap itself only when it did not. Putting it in
`decode` fixes the thumbnails and the compress and resize tools too.
```diff
 // Everything runs in the browser with canvas. Nothing is uploaded.
+import { uprightWebp } from "./convert/orient.js";
@@ decode
   try {
-    return await createImageBitmap(blob, { imageOrientation: "from-image" });
+    return await uprightWebp(await createImageBitmap(blob, { imageOrientation: "from-image" }), file);
   } catch {
```

### Patch 3: the fill picker is broken by a CSS class clash (visible bug on png-to-jpg)
`image.css` line 76 `.pm-sw { all: unset; width: 28px; height: 28px; border-radius: 50% … }` (the BgRemover round swatch)
also hits the ConvertImage fill labels (`.pm-sw` at line 62). As a result the labels squash together ("WhiteBlackLight grey Custom")
and the colour chips are not visible (see `tests/__screenshots__/convert-pages.spec.js/desktop/png-to-jpg-light.png`).
Fix: rename the ConvertImage classes, for example `pm-sw` → `pm-fsw` and `pm-sw-c` → `pm-fsw-c`, in `ConvertImage.jsx`, `image.css` lines 62–64
and `picmend.css` lines 90–91. Then refresh the png-to-jpg baselines:
`PORT=4501 npx playwright test tests/convert-pages.spec.js -g "look" --project=desktop --project=mobile --update-snapshots`.

### Patch 4 (suggested): hero facts per preset (`ConvertImage.jsx`)
The hero always says "HEIC to JPG. Open iPhone photos on any computer.", including on the PNG and WebP pages. Suggestion:
when `from` is set, use facts like `[["Full resolution.", "Same width and height, turned the right way up."], ["Batch.", "Convert many at once and download a ZIP."]]`.
This changes the look baselines of all three pages.

## Fixture bug (shared, lead-owned)
`tests/fixtures/photo-rot6.webp` cannot be decoded by any browser or by libwebp, because it has two VP8X chunks.
`make-fixtures.mjs` `webpWithMeta` assumes canvas WebP is plain VP8, but Chromium now returns VP8X+ICCP. The fix is to strip an existing
VP8X header before wrapping it. The privacy tests only read its bytes, so they don't notice. I use my own `tests/fixtures/webp-to-jpg/photo-rot6.webp`
(sharp, 96×48, orientation 6).

## Fixtures (new)
- `heic-to-jpg/photo-120x80.heic`: a real HEVC HEIC made with macOS `sips` from a synthetic gradient. The shared `photo.heic` is a 24-byte stub,
  so it is used as the "damaged HEIC" case.
- `webp-to-jpg/animated-64x40.webp` (2 frames, red then blue), `still-64x40.webp`, `photo-rot6.webp`, made with sharp.

## Copy decisions
- WebP has no forced picker: the Background control appears on its own when a file has transparency (tested). The copy says so.
- png-to-jpg `article` changed from `convert-heic-to-jpg` to `jpg-vs-png-vs-webp-vs-avif`, which fits PNG users better.
- Titles are F's, in sentence case to match the rest of the file. All titles are 50 characters or fewer, and all descriptions 155 or fewer.
- "Date taken is removed" was checked: the output is a canvas re-encode, so no EXIF is written. Burst/multi-image HEIC: heic2any without
  `multiple` and Safari both return the primary image.
- The link to convert-image is the parent-tool card in "More from Picmend" plus a sentence in each intro. convert-image links back
  through its Popular presets (tested both ways).

## Variant entries (replace the three existing entries in `src/picmendVariants.js`)
```js
  {
    slug: "heic-to-jpg", tool: "convert-image", name: "HEIC to JPG",
    title: "HEIC to JPG: convert iPhone photos, no upload",
    description: "Turn iPhone HEIC photos into JPGs that open on Windows, websites and forms. Convert a whole album, download a ZIP. Free, in your browser, no upload.",
    h1: "HEIC to JPG converter",
    sub: "Turn iPhone photos into JPGs that open on any computer, website or form.",
    intro: [
      "iPhones, and many newer Android phones, save photos as HEIC (also called HEIF). The files are small, but a lot of Windows PCs, older apps, print kiosks and upload forms won't open them. You find out when a friend on Windows says the photos you sent are blank, or a form rejects the file.",
      "Drop your HEIC photos below and each one comes out as a JPG at the same width and height, the right way up. Drop one photo or a whole album, then save them one by one or as a single ZIP. Safari reads HEIC itself. Other browsers load a small decoder from this site first, so your photos are never sent anywhere.",
      "The quality starts at 90%, which looks the same as the original on screen. Location, camera details and other metadata are removed from the JPGs. For other formats, such as JPG to PNG or WebP to AVIF, use the full image converter.",
    ],
    steps: ["Drop your .heic or .heif photos on the page, or choose them from Files or Photos.", "Leave the format on JPG. Lower the quality only if you need smaller files.", "Download each JPG, or press Download all as ZIP."],
    faq: [
      ["Why won't my HEIC photo open on Windows?", "Windows needs extra extensions from the Microsoft Store to read HEIC, and many websites can't read it at all. A JPG copy opens everywhere."],
      ["Can I stop my iPhone saving HEIC?", "Yes. In Settings, then Camera, then Formats, choose Most Compatible and new photos are saved as JPG. Photos you've already taken stay HEIC, so convert those here."],
      ["Can I convert a whole album at once?", "Yes. Drop as many photos as you like and download them all as one ZIP. On an older phone a big batch takes a while, because every photo is decoded on the phone itself."],
      ["Does converting HEIC to JPG lose quality?", "Very little. The width and height stay the same, and at the default 90% quality the difference is hard to see. JPG files are bigger than HEIC, so expect each photo to grow."],
      ["Does the JPG keep the photo's location and date?", "No. Location, the date taken, camera details and other metadata are removed, and the photo is turned the right way up first. Photo apps may sort the JPGs by the day you converted them."],
      ["Are my iPhone photos uploaded?", "No. The conversion runs in your browser, so the photos never leave your phone or computer."],
    ],
    limits: [
      "Live Photos become a still JPG. The short video part is a separate file and isn't converted.",
      "If one HEIC file holds several images, such as a burst, only the main image is converted.",
      "The date taken is removed with the rest of the metadata, so photo apps may sort the JPGs by the day you converted them.",
      "HDR and wide-colour detail from newer iPhones is flattened to standard JPG colour.",
      "Big batches can be slow on an older phone, because every photo is decoded on the device.",
    ],
    siblings: ["webp-to-jpg", "png-to-jpg", "compress-image-to-100kb"],
    article: "convert-heic-to-jpg",
    keywords: ["heic to jpg", "convert heic to jpg", "heic to jpg converter", "heic to jpeg", "convert iphone photos to jpg", "open heic on windows"],
    preset: { format: "image/jpeg", quality: 90, from: ["image/heic", "image/heif"], metaNote: true },
  },
  {
    slug: "webp-to-jpg", tool: "convert-image", name: "WebP to JPG",
    title: "WebP to JPG: convert saved web images, free",
    description: "Saved an image from a website and got a .webp? Convert it to JPG so any app or form accepts it. Batch convert, ZIP download. Free, no upload.",
    h1: "WebP to JPG converter",
    sub: "Saved an image from a website and it's a .webp? Turn it into a JPG that every app understands.",
    intro: [
      "Most websites now send their pictures as WebP because the files are small and pages load faster. When you right-click and save one, you get a .webp file, and then an older photo app, Word, a print shop or an upload form refuses it.",
      "Drop the .webp files below and each one is saved again as a JPG at the same pixel size. If an image has see-through parts, such as a sticker or a logo, a Background choice appears so you can pick the colour that fills them. White is the default. Switch the format to PNG if you need to keep them see-through.",
      "Animated WebP files become a still JPG of the first frame, and the row tells you when that happens. Your browser does the work on your device, so nothing is uploaded. For other formats, use the full image converter.",
    ],
    steps: ["Drop one or more .webp images, for example ones you saved from a web page.", "Keep JPG selected. If an image has see-through parts, pick the fill colour, or switch to PNG to keep them.", "Download the JPGs one by one or as a ZIP."],
    faq: [
      ["Why did my saved image turn into a .webp?", "The website sent it as WebP. Save image as keeps the format the site sent, even if the page showed it like any other picture."],
      ["Why do websites use WebP?", "WebP files are usually smaller than JPG or PNG at similar quality, so pages load faster. Browsers show them, but some desktop apps and upload forms still refuse them."],
      ["What happens to an animated WebP?", "Only the first frame is converted, so you get a still JPG. The row for that file says so."],
      ["What happens to a transparent WebP?", "JPG has no transparency, so see-through areas are filled with a colour, white unless you pick another. Choose PNG as the output to keep them see-through."],
      ["Is WebP to JPG lossless?", "Not quite, because JPG compresses the image again. At the default 90% quality the difference is very hard to see."],
      ["Are the images uploaded?", "No. Your browser decodes and re-saves them on your device."],
    ],
    limits: [
      "Animated WebP: only the first frame is kept, and the page tells you.",
      "JPG can't store transparency, so see-through areas get a solid colour. Choose PNG to keep them.",
      "A small web image stays small. Converting doesn't add detail, so a 400 px image is still 400 px.",
      "Converting someone else's image doesn't change who owns it. Check you're allowed to reuse it.",
    ],
    siblings: ["heic-to-jpg", "png-to-jpg", "compress-image-to-50kb"],
    article: "convert-heic-to-jpg",
    keywords: ["webp to jpg", "convert webp to jpg", "webp to jpeg", "save webp as jpg", "webp converter"],
    preset: { format: "image/jpeg", quality: 90, from: ["image/webp"], metaNote: true },
  },
  {
    slug: "png-to-jpg", tool: "convert-image", name: "PNG to JPG",
    title: "PNG to JPG, choose the background colour",
    description: "Convert PNG screenshots, logos and photos to smaller JPGs. Pick the colour that fills transparent areas: white, black or your own. Free, no upload.",
    h1: "PNG to JPG converter",
    sub: "Make big PNG screenshots and photos smaller as JPG, and choose what colour fills any transparent background.",
    intro: [
      "PNG is the format for screenshots, logos and cut-outs. It keeps every pixel and can have a see-through background, but a photo or a full-screen screenshot saved as PNG is often several megabytes. When an email bounces or a form says the file is too big, a JPG usually fixes it.",
      "JPG can't be see-through, so something has to fill the transparent parts. On this page you choose: white, black, light grey or any colour you like. Pick the colour of the page, slide or document the image is going on, so soft edges and shadows blend in rather than showing a halo.",
      "The quality starts at 92%. Keep it high for screenshots with small text, and go lower for photos. Everything is converted in your browser and nothing is uploaded. For other formats, such as PNG to WebP, use the full image converter.",
    ],
    steps: ["Drop your PNG files.", "Keep JPG and pick the background colour for transparent areas: white, black, grey or your own.", "Set the quality if you need smaller files, then download the JPGs or all of them as a ZIP."],
    faq: [
      ["What happens to the transparent background?", "It's filled with the colour you choose. White is the default. Pick the colour of the page or slide the image is going on, so the edges blend in."],
      ["Why does my logo have a box around it now?", "JPG has no see-through parts, so the background colour becomes part of the image. If you need the logo on different colours, keep the PNG, or convert to WebP, which keeps transparency."],
      ["Will PNG to JPG make my file smaller?", "For photos and big screenshots, usually a lot smaller. For simple logos with a few flat colours, the PNG may already be smaller than any JPG."],
      ["Which quality should I pick for screenshots?", "Leave it at 92% or higher, because JPG can blur small text at low settings. For photos you can go down to 75 to 80%."],
      ["Are my screenshots uploaded?", "No. They're converted in your browser, and metadata is removed from the new files."],
    ],
    limits: [
      "JPG can't store transparency. The colour you pick becomes part of the image.",
      "Soft or half-transparent edges, such as shadows or smoothed logo edges, are blended with your colour.",
      "Screenshots with small text can look fuzzy at low quality. Keep it around 90% or higher for text.",
      "Flat graphics and logos are often smaller as PNG than as JPG, so converting them may not save space.",
    ],
    siblings: ["webp-to-jpg", "heic-to-jpg", "compress-image-to-100kb"],
    article: "jpg-vs-png-vs-webp-vs-avif",
    keywords: ["png to jpg", "convert png to jpg", "png to jpeg", "png to jpg white background", "png to jpg transparent background"],
    preset: { format: "image/jpeg", quality: 92, from: ["image/png"], fill: "picker", metaNote: true },
  },
```
