# F: SEO research for the Picmend expansion

Research only. Nothing in `src/` was changed. Copy is UK English, plain, with no "guaranteed", no fake numbers and no keyword stuffing. Anything that depends on how a tool ends up working is marked **[confirm: X]**, with X the owning agent. The copy gets finalised once each tool works.

**Title rule.** Base.astro adds " · Picmend" (10 characters) to every `/tools/image/*` title through `picmendTitle`. So the `title` field must be **50 characters or fewer** to stay within 60. Every title below was counted with the suffix included (see the lengths column). Meta descriptions were counted too, and all are 155 characters or fewer.

---

## 1. Intent map

### 1a. One primary query per page

| Page `/tools/image/…` | Kind after change | Primary intent (query cluster) | Secondary queries | Searcher |
|---|---|---|---|---|
| (hub) `/tools/image` | hub | **picmend / free image tools no upload** (brand + umbrella) | online image editor no upload, private image tools | Wants a toolbox |
| image-editor | tool | **photo editor online free** | image editor, edit photo online, photo editor no upload | One photo, many manual edits |
| remove-background | tool | **remove background from image** | background remover, remove bg, transparent background | Cut-out |
| white-background | variant | **make background white** | white background photo, product photo white background | Sellers |
| compress-image | tool | **compress image** | reduce image size, image compressor, compress jpg | File too big |
| compress-image-to-100kb | variant | **compress image to 100kb** | photo under 100kb | Form limit |
| compress-image-to-50kb | variant | **compress image to 50kb** | signature 50kb | Form limit |
| compress-image-to-20kb | variant | **compress image to 20kb** | signature 20kb, photo 10–20 kb | Form limit |
| resize-image | tool | **resize image** | resize photo, image resizer, resize to pixels | Exact pixels |
| instagram-image-size | variant | **instagram image size** | instagram post size, 1080x1350, story size | Social |
| youtube-thumbnail-size | variant | **youtube thumbnail size** | 1280x720 | Creator |
| crop-image | variant | **crop image** | crop photo online, crop to square | Crop only |
| add-text-to-photo | variant | **add text to photo** | write on photo, caption photo | Caption |
| remove-object-from-photo | variant | **remove object from photo** | magic eraser, remove person from photo | Clean-up |
| convert-image | tool | **image converter** (general, any format to any format) | convert image format, jpg to png, png to webp, avif converter | Needs a format the other pages don't cover |
| heic-to-jpg | variant | **heic to jpg** | heic to jpg converter, convert iphone photos to jpg, heic to jpeg, open heic on windows | iPhone owner |
| webp-to-jpg | variant | **webp to jpg** | convert webp to jpg, save webp as jpg, webp to jpeg | Saved an image from a website |
| png-to-jpg | variant | **png to jpg** | png to jpg with white background, png to jpg transparent background colour, png to jpeg | Screenshots, logos, big PNGs |
| passport-photo-maker | **new tool** | **passport photo maker** | make passport photo at home, passport photo online free, passport photo print 4x6, us passport photo maker, india passport photo online | Wants a usable photo |
| passport-photo-size | variant → **reference page** | **passport photo size** (informational, several countries) | us passport photo size, india passport photo size in pixels, 35x45 mm, 2x2 inch photo | Wants the numbers |
| blur-face | **rebuilt tool** (same URL) | **blur face in photo** | blur faces automatically, blur number plate, pixelate face, censor face in photo, hide face in photo | Sharing a photo of people or cars |
| image-to-text | **new tool** | **image to text** | extract text from image, ocr online, photo to text, screenshot to text, jpg to text, copy text from picture | Wants editable text |
| watermark-image | **new tool** | **add watermark to photo** | watermark photos free, add logo to photo, batch watermark images | Photographers, sellers |
| photo-collage | **new tool** | **photo collage maker** | combine photos into one, put two photos side by side, photo grid | Social, family |
| favicon-generator | **new tool** | **favicon generator** | favicon ico, png to ico, apple touch icon, site.webmanifest icons | Site owners, developers |
| upscale-image | **rebuilt tool** (same URL) | **upscale image** | ai image upscaler, increase image resolution, enlarge photo, upscale image 4x | Small or soft photo |
| ai-privacy | info page | **is picmend ai private** (brand info) | on-device ai models | Careful users |

Neighbours in other categories that must not compete: `/tools/pdf/watermark-pdf` (**watermark pdf**), `/tools/pdf/image-to-pdf` (**jpg to pdf**), `/tools/privacy/screenshot-scrubber` (**redact screenshot**), `/tools/privacy/remove-photo-metadata` (**remove exif / location from photo**).

**Uniqueness check.** No two rows share a primary query once the fixes in 1b are made. Three existing places break this today: `convert-image` (title and keywords "HEIC to JPG"), `resize-image` (keyword "passport photo size") and the `uk-passport-photo-size` article. 1b covers all three.

### 1b. Cannibalisation risks and how each pair is split

| Pair | Risk today | Fix: title/H1 angle | Internal anchor text rule |
|---|---|---|---|
| **convert-image vs heic-to-jpg** | **High.** The convert-image title is "HEIC to JPG and Image Converter", its first keyword is `heic to jpg`, and its description and promise lead with HEIC. | convert-image becomes the general page: title "Image Converter: JPG, PNG, WebP, AVIF and HEIC", H1 "Image converter". Remove `heic to jpg`, `convert heic to jpg` and `png to jpg` from its keywords and keep `image converter`, `convert image format`, `jpg to png`, `webp to png`, `png to webp`, `avif converter`. Its blurb/promise should open with "Change any photo to JPG, PNG, WebP or AVIF" and mention HEIC second, with a link. | Link text "HEIC to JPG" goes **only** to `/heic-to-jpg`. Link text "image converter" or "convert image" goes only to `/convert-image`. The hub bullet "A photo won't open…" keeps both links (already correct). |
| heic-to-jpg vs article `convert-heic-to-jpg` | Medium. Both target "convert heic to jpg". | The page is the converter ("HEIC to JPG converter"). The article is the device how-to ("How to convert HEIC to JPG on any device": iPhone settings, Mac Preview, Windows Photos). | The article's first link already points to the page. The page's `article` field already points back. Keep as is. |
| webp-to-jpg / png-to-jpg vs convert-image | Low once the convert-image fix is in. | Each variant names its source format and its user in the H1 sub. | Fine. |
| **passport-photo-size vs passport-photo-maker** | **High.** "passport photo size" and "passport photo maker" sit close together, and the size page is currently itself a tool (resize preset). | Size page = **reference**: H1 "Passport photo sizes: UK, US and India", built around a table and sources. It has no tool on the page, only a clear button "Make one with the passport photo maker". Maker = **tool**: H1 "Passport photo maker", with the tool first. The maker's FAQ gives the size briefly and links to the size page for full details. | "passport photo sizes"/"size rules" → size page. "make a passport photo"/"passport photo maker" → maker. Never use "passport photo size" as anchor text for the maker. |
| passport-photo-size vs article `uk-passport-photo-size` | Medium. Both target "uk passport photo size". | After the change the reference page covers several countries (plural "sizes"). The article stays the UK deep-dive (printed vs digital, head size, common rejections). | The reference page's UK row links "Full UK guide" → article. The article links "make one" → maker and "other countries" → size page. |
| passport-photo-maker vs resize-image | Medium. resize-image has the keyword `passport photo size`, a FAQ "What size is a UK passport photo?" and a "passport" preset in its description. | Remove `passport photo size` from resize-image keywords. Change its description to "…presets for Instagram, YouTube thumbnails and LinkedIn…" and drop "passport". Keep the preset in the tool (it is useful), but the resize FAQ answer should end "To make a passport photo with head guides and a print sheet, use the passport photo maker." | resize → "exact pixels". maker → "passport photo". |
| passport-photo-maker vs white-background / remove-background | Low, but a rules risk. | The maker's non-official background mode must not use the anchor "white background passport photo". The white-background FAQ already warns about ID photos. Add a link from there: "For passport photos, use the passport photo maker, which warns you about background rules." | — |
| **blur-face vs image-editor** | **Medium.** The editor's description and features mention "blur faces with on-device AI", and its keywords have `blur image`. Once blur-face is no longer a variant of the editor, both are tools with overlapping words. | blur-face H1 "Blur faces and number plates in a photo": detection first, editable boxes, a check step. The editor keeps "blur" as one feature among many. Remove `blur image` from the editor keywords (the editor ranks for "photo editor"). Keep `blur part of image` on blur-face, because manual boxes do exactly that. | "blur faces"/"hide faces"/"blur a number plate" → blur-face. "photo editor"/"edit photos" → editor. The editor FAQ answer that names "automatic face blur" should link "blur faces" → `/blur-face`. |
| blur-face vs screenshot-scrubber (Veilmend) | Low. Different object: a photo of people versus a screenshot of text. | blur-face sub mentions photos of people and cars. The scrubber page is about text in screenshots. | Cross-link both ways: from blur-face, "Hiding text in a screenshot? Use the screenshot scrubber"; from the scrubber, "Hiding faces in a photo? Use Blur faces". |
| **upscale-image vs image-editor** | **Medium.** Today upscale-image is an editor variant. After the rebuild both are tools, and the editor's description says "upscale". | Upscale H1 "Upscale an image 2x or 4x": a single-purpose tool with batch-free, before/after and size info. The editor keeps "2x upscale" as a feature. No editor keyword mentions upscale (true today). | "upscale"/"make a photo bigger"/"increase resolution" → upscale-image. |
| upscale-image vs resize-image | Medium for **"enlarge photo"** and **"increase image size"**. resize does percentages up to 200%. | Give **enlarge photo / increase image resolution** to upscale. Resize's H1 sub should stay "exact pixels or a percentage". Add a line in resize's FAQ: "Making a small photo bigger? Plain resizing looks soft. Try Upscale image." | "make it bigger/sharper" → upscale. "exact size" → resize. |
| upscale-image vs article `upscale-image-free` | Low. The article is a how-to and comparison. | Keep. The article needs rewriting (section 4). | — |
| image-to-text vs screenshot-scrubber | Low. The scrubber reads text in order to hide it, not to give it to you. | H1 "Image to text (OCR)": the copy-and-download angle. | The scrubber FAQ can link "Need the text itself? Use Image to text". |
| image-to-text vs pdf tools | Low. "pdf to text" and "ocr pdf" are not served (PDFs are not accepted). | Say this plainly in the limits. pdf-scrubber's FAQ ("doesn't do OCR") can add: "For a photo of a page, try Image to text." | — |
| watermark-image vs watermark-pdf | Low. Different file type, and search engines treat "pdf" as a strong modifier. | H1 "Add a watermark to photos". | Cross-link both ways with "watermark a PDF" / "watermark photos". |
| photo-collage vs image-to-pdf | Low to medium for "combine photos into one". | Collage H1: "one picture". image-to-pdf: "one PDF, one photo per page". | Collage limits: "Want each photo on its own page? Use JPG to PDF." |
| favicon-generator vs convert-image | Low for "png to ico". | Keep `png to ico` as a secondary for favicon only. Do **not** add ICO output to convert-image keywords. | — |
| crop-image vs passport-photo-maker | Low. | — | crop-image can link to the maker in one FAQ: "Cropping for a passport photo? The passport photo maker adds head guides." |

### 1c. Sibling and registry side effects (lead)
- `VariantAbout` drops sibling slugs that aren't variants without any warning (`.filter(Boolean)`). Once `blur-face` and `upscale-image` move from `VARIANTS` to `ALL_TOOLS`, the sibling links on **crop-image, youtube-thumbnail-size, add-text-to-photo** (to blur-face) and **remove-object-from-photo** (to blur-face and upscale-image) disappear without an error. Either let `siblings` resolve to tools as well, or replace them (suggested replacements in section 2).
- `LinemendCallout` falls back to `getTool`, so article callouts with `slugs={["blur-face", …]}` or `["upscale-image", …]` keep working once they are tools. No change is needed.
- `VARIANT_SHOTS["blur-face"]`, `["upscale-image"]` and `["passport-photo-size"]` show the editor or resize UI. They need new screenshots, or removal, once the pages change.
- `TOOL_GUIDES` needs new keys (section 3).
- Nav: `ToolNav` `PICMEND_SECTIONS` currently only has Edit/AI/Optimise/Convert. Proposal: **Edit** [image-editor, blur-face, watermark-image, photo-collage] · **AI** [remove-background, upscale-image, image-to-text] · **Optimise** [compress-image, resize-image] · **Convert** [convert-image, favicon-generator] · **ID and documents** [passport-photo-maker]. (Alternatively, put passport-photo-maker under Edit to avoid a section with one item.)
- Home band: `BAND_TOOLS = 8` and the slice follows `ALL_TOOLS` order, so whichever new tools come first get shown. Suggested order after image-editor: remove-background, compress-image, resize-image, convert-image, passport-photo-maker, blur-face, image-to-text, upscale-image (then watermark, collage, favicon).

---

## 2. Copy for each new or rebuilt page

The steps, limits and FAQs below are the visible content, and they feed HowTo, FAQPage and WebApplication JSON-LD unchanged. `variantFaq` adds "Is X on Picmend free?" for variants, and tools get an equivalent from `tools.js` line ~972. So no FAQ below repeats "is it free".

### 2.1 heic-to-jpg (variant of convert-image) **[confirm: A]**
- **Title** (55): `HEIC to JPG: Convert iPhone Photos, No Upload`
- **Meta** (148): Turn iPhone HEIC photos into JPGs that open on Windows, websites and forms. Convert a whole album, download a ZIP. Free, in your browser, no upload.
- **H1:** HEIC to JPG converter
- **Sub:** Turn iPhone photos into JPGs that open on any computer, website or form.
- **Angle:** iPhone and some Android owners. Sharing with Windows users, upload forms, printing kiosks. Keep the existing intro paragraphs, which are good, and add: "Each JPG comes out the right way up, and location, camera details and other metadata are removed."
- **Steps:**
  1. Drop your .heic or .heif photos, or choose them from Files or Photos.
  2. Leave the format on JPG. Lower the quality only if you need smaller files.
  3. Download each JPG, or press Download all for a ZIP.
- **Limits:**
  - Live Photos become a still JPG. The short video part is not kept.
  - HEIC burst photos or several images in one file: only the main image is converted. **[confirm: A]**
  - Location, date-taken and camera details are removed, so photo apps may sort the JPGs by the date you converted them rather than the date you took them. **[confirm: A that the date taken is not kept]**
  - Very large batches on an older phone can be slow, because each photo is decoded on your device.
  - HDR and wide-colour detail from newer iPhones is flattened to standard JPG colour.
- **FAQs:**
  1. *Why won't my HEIC photo open on Windows?* Windows needs an extra extension from the Microsoft Store to read HEIC, and many websites can't read it at all. A JPG copy opens everywhere.
  2. *Can I stop my iPhone saving HEIC?* Yes. In Settings > Camera > Formats, choose Most Compatible and new photos are saved as JPG. Photos you've already taken stay HEIC, so convert those here. **[verify the iOS menu names, as the article does]**
  3. *Can I convert lots of HEIC photos at once?* Yes. Drop as many as you like and download them all as one ZIP.
  4. *Does converting HEIC to JPG lose quality?* Very little. The width and height stay the same, and at the default quality the difference is hard to see.
  5. *Does the JPG keep the photo's location?* No. Location, camera details and other metadata are removed, and the photo is turned the right way up first.
  6. *Are my iPhone photos uploaded?* No. The conversion runs in your browser, so the photos never leave your phone or computer.
- **Related:** convert-image, compress-image-to-100kb, remove-photo-metadata (privacy), image-to-pdf (pdf)
- **Siblings:** webp-to-jpg, png-to-jpg, compress-image-to-100kb
- **Articles linking here:** `convert-heic-to-jpg.mdx` (already), `jpg-vs-png-vs-webp-vs-avif.mdx` (already), `remove-location-from-photos.mdx` (already), `compress-image-to-100kb.mdx` (already). Add one to **`how-to-convert-images-to-pdf.mdx`**: "If your iPhone photos are HEIC and a form wants JPG, [convert HEIC to JPG](/tools/image/heic-to-jpg) first."

### 2.2 webp-to-jpg (variant of convert-image) **[confirm: A]**
- **Title** (53): `WebP to JPG: Convert Saved Web Images, Free`
- **Meta** (141): Saved an image from a website and got a .webp? Convert it to JPG so any app or form accepts it. Batch convert, ZIP download. Free, no upload.
- **H1:** WebP to JPG converter
- **Sub:** Saved an image from a website and it's a .webp? Turn it into a JPG that every app understands.
- **Angle:** images saved from web pages, Google Images or shops, which then fail in an older app, a form, Word or a print shop. Animated WebP. Transparent stickers.
- **Steps:**
  1. Drop one or more .webp images, for example ones you saved from a web page.
  2. Keep JPG selected. If an image has see-through parts, pick the colour to fill them, or switch to PNG to keep them. **[confirm: A whether the WebP preset gets the fill picker; if not, write "they become white"]**
  3. Download the JPGs one by one or as a ZIP.
- **Limits:**
  - Animated WebP: only the first frame is kept, and the page warns you.
  - JPG can't store transparency, so see-through areas get a solid colour. Choose PNG to keep them.
  - A small web image stays small. Converting doesn't add detail, so a 400 px image is still 400 px.
  - Converting someone else's image doesn't change who owns it. Check you're allowed to reuse it.
- **FAQs:**
  1. *Why do websites use WebP?* WebP files are usually smaller than JPG or PNG at similar quality, so pages load faster. Browsers show them, but some desktop apps and upload forms still refuse them.
  2. *Why did my saved image turn into a .webp?* The website served it as WebP. "Save image as" keeps the format the site sent.
  3. *What happens to an animated WebP?* Only the first frame is converted, so you get a still JPG.
  4. *What happens to a transparent WebP?* JPG has no transparency, so transparent areas are filled with a colour. Choose PNG as the output to keep them see-through.
  5. *Is WebP to JPG lossless?* Not quite, because JPG compresses the image again. At the default quality the difference is very hard to see.
  6. *Are the images uploaded?* No. Your browser decodes and re-saves them on your device.
- **Related:** convert-image, upscale-image (for tiny web images), compress-image, remove-background
- **Siblings:** heic-to-jpg, png-to-jpg, compress-image-to-50kb
- **Articles linking here:** `convert-heic-to-jpg.mdx` (already), `jpg-vs-png-vs-webp-vs-avif.mdx` (already). Add one to **`best-free-image-editor.mdx`** where it lists convert: "…or turn a [WebP saved from a website into a JPG](/tools/image/webp-to-jpg)."

### 2.3 png-to-jpg (variant of convert-image, fill picker) **[confirm: A]**
- **Title** (50): `PNG to JPG, Choose the Background Colour`
- **Meta** (147): Convert PNG screenshots, logos and photos to smaller JPGs. Pick the colour that fills transparent areas: white, black or your own. Free, no upload.
- **H1:** PNG to JPG converter
- **Sub:** Make big PNG screenshots and photos smaller as JPG, and choose what colour fills any transparent background.
- **Angle:** screenshots, logos and cut-outs with transparency. The fill colour is the reason to use this page over others.
- **Steps:**
  1. Drop your PNG files.
  2. Keep JPG and set the quality. If a PNG has a transparent background, pick the fill colour: white, black, grey or your own.
  3. Download the JPGs, or all of them as a ZIP.
- **Limits:**
  - JPG can't store transparency. The colour you pick becomes part of the image.
  - Screenshots with small text can look fuzzy at low quality. Keep it high (around 90%) for text.
  - Flat graphics and logos are often smaller as PNG than as JPG, so converting them may not save space.
  - Soft or semi-transparent edges, such as shadows or anti-aliased logo edges, are blended with your fill colour. Pick the colour of the page where the image will sit.
- **FAQs:**
  1. *What happens to the transparent background?* It's filled with the colour you choose. White is the default. Pick the colour of the page or slide the image is going on, so the edges blend in.
  2. *Will PNG to JPG make my file smaller?* For photos and big screenshots, usually a lot smaller. For simple logos with flat colours, the PNG may already be small.
  3. *Which quality should I pick?* 90% looks the same to most people. For photos you can go down to 75–80%. Keep screenshots with text high.
  4. *Why does my logo have a white box around it now?* JPG has no see-through parts. If you need the logo on different colours, keep the PNG, or use WebP, which keeps transparency.
  5. *Are my screenshots uploaded?* No. They're converted in your browser, and metadata is removed from the new files.
- **Related:** convert-image, compress-image, remove-background, favicon-generator
- **Siblings:** webp-to-jpg, heic-to-jpg, compress-image-to-100kb
- **Articles linking here:** `convert-heic-to-jpg.mdx` (already, wording needs changing: section 4), `jpg-vs-png-vs-webp-vs-avif.mdx` (already; add near line 119: "On the [PNG to JPG](/tools/image/png-to-jpg) page you choose the colour that replaces them."), `tinypng-alternative.mdx` troubleshooting "My transparent background turned white": add "To pick a different colour, use [PNG to JPG](/tools/image/png-to-jpg)."

### 2.4 convert-image (general page, existing tool)
- **Title** (56): `Image Converter: JPG, PNG, WebP, AVIF and HEIC`
- **Meta** (151): Convert images between JPG, PNG, WebP and AVIF, and open iPhone HEIC photos. Batch convert with a ZIP download. Runs in your browser, nothing uploaded.
- **H1:** Image converter (check ToolLayout: it may use `name`, "Convert image", which is fine)
- **Blurb/promise:** "Change photos to JPG, PNG, WebP or AVIF in a batch. iPhone HEIC works too." Popular presets on the page (the existing `variantsForTool`) link to the three converter pages. That covers the "linked both ways" requirement, with each variant also linking back through its breadcrumb.
- **Keywords:** image converter, convert image format, jpg to png, png to webp, webp to png, avif converter
- **Add to FAQ:** *Which format should I choose?* JPG for photos you're sending or uploading, PNG for screenshots and anything that needs transparency, WebP for websites. See [JPG vs PNG vs WebP vs AVIF](/articles/jpg-vs-png-vs-webp-vs-avif).

### 2.5 passport-photo-maker (new tool) **[confirm: B, every number comes from `presets.js` and nothing is typed in here]**
- **Title** (54): `Passport Photo Maker: UK, US and India Sizes`
- **Meta** (147): Make a passport photo at home: crop to UK, US or India size with head guides, then print a 4x6 or A4 sheet at true size. Free, runs on your device.
- **H1:** Passport photo maker
- **Sub:** Take a photo against a plain wall, line your head up with the guides, and print a sheet at true size. Checked against published size rules.
- **Wording rules (brief):** never "approved", "compliant", "accepted" or "guaranteed". Use "checked against published size rules" and "the official page decides".
- **Steps:**
  1. Pick the document: UK print, US print or India online upload.
  2. Drop a recent photo taken straight on, against a plain light wall, with no shadows.
  3. The face finder suggests a crop. Drag and zoom until the top of your head and your chin sit on the guides.
  4. Read the checks (head size, tilt, sharpness, shadows, background, resolution) and retake the photo if any say so.
  5. Download the single photo, or a 4x6 in or A4 print sheet. Print at 100% ("actual size"), not "fit to page".
- **Limits:**
  - It can't promise acceptance. The passport office decides, and the rules can change. Each preset shows its official source and the date we last checked it.
  - The checks are on-device estimates. They can miss things a person would spot, such as glasses glare, a slight smile, or hair covering your eyes.
  - The default mode only crops, rotates and scales. It never retouches your face. The separate background mode changes pixels, and some passport offices, including the UK's, don't allow edited photos.
  - For a UK online application, GOV.UK says not to crop a photo you took yourself. Use the original and let the service crop it. This maker is for printed UK photos.
  - Print shops and printers that scale to fit will print it the wrong size. Measure the printed photo with a ruler.
  - Only UK, US and India are included. Visa and other countries' rules differ.
- **FAQs:**
  1. *Can I make a passport photo at home?* Yes, for printed photos and many online forms. You need a plain light background, even light, and someone else to take the photo straight on. The maker crops it to size and prints a sheet you can cut out.
  2. *What size is a UK passport photo?* 45 mm high by 35 mm wide, with 29 to 34 mm from chin to crown, according to GOV.UK. Every size is in the [passport photo sizes](/tools/image/passport-photo-size) table.
  3. *What size is a US passport photo?* **[B: from presets.js, e.g. "2 × 2 inches (51 × 51 mm), head 1 to 1⅜ inches from chin to top of head, per travel.state.gov", only once verified]**
  4. *What does India's online passport application need?* **[B: pixel size, file size and format from Passport Seva, only once verified. Otherwise drop the India preset and this FAQ.]**
  5. *How do I print it at the right size?* Download the 4x6 in or A4 sheet and print it at 100% or "actual size". Turn off "fit to page". Then measure one photo with a ruler before you cut.
  6. *Can it change my background to white?* There's a separate background mode, and the page warns you before you use it. Many passport offices, including HM Passport Office, ask for unedited photos, so retaking against a plain wall is safer.
  7. *Is my photo uploaded?* No. Face detection and cropping run on your device, and the downloaded files carry no location or camera details.
- **Related:** passport-photo-size (variant link), compress-image-to-50kb, remove-background, resize-image
- **Articles linking here:** `uk-passport-photo-size.mdx` (replace step 2 "Open the UK passport photo resizer" with "Open the [passport photo maker](/tools/image/passport-photo-maker) and choose UK print"; add to the summary: "To make one with head guides and a print sheet, use the [passport photo maker](/tools/image/passport-photo-maker)"), `compress-image-to-100kb.mdx` (line ~80 currently links passport-photo-size for photo size; change to "To make the photo itself first, use the [passport photo maker](/tools/image/passport-photo-maker), then compress it here if the form has a KB limit"), `remove-background-from-photo-free.mdx` (line ~112 links passport-photo-size; change to "For passport photos, use the [passport photo maker](/tools/image/passport-photo-maker) instead. Many passport offices don't accept edited backgrounds."), `white-background-product-photo.mdx` (add the same warning with the link).

### 2.6 passport-photo-size (reference page, existing URL) **[confirm: B]**
- **Title** (48): `Passport Photo Sizes: UK, US and India`
- **Meta** (155): Passport photo sizes for the UK, US and India in one table: print size, pixels, head height and background, each with its official source and date checked.
- **H1:** Passport photo sizes: UK, US and India
- **Sub:** The size, head height and background each country asks for, with links to the official pages. Ready to make one? Use the passport photo maker.
- **Body:** a table generated from `presets.js` (so it can't drift from the tool) with these columns: Country and use | Size | Pixels (at 300 or 600 dpi, or the stated digital size) | Head height | Background | File size and format (digital) | Source | Last checked. Below it, one short paragraph per country and a prominent button linking to the maker.
- **Steps (HowTo, "how to get the right size"):**
  1. Find your country and whether you need a printed or digital photo.
  2. Open the passport photo maker and pick the same preset.
  3. Line your head up with the guides, then download or print at 100%.
- **Limits:** this page lists published rules and doesn't check your photo. Rules change, so the official link wins over this table. Only UK, US and India are covered.
- **FAQs:**
  1. *What size is a UK passport photo?* 45 mm high by 35 mm wide for printed photos. Digital photos must be at least 600 × 750 pixels and between 50 KB and 10 MB, according to GOV.UK.
  2. *What size is a US passport photo?* **[B]**
  3. *What size is an Indian passport photo?* **[B]**
  4. *Is 35 × 45 mm the same as 2 × 2 inches?* No. 35 × 45 mm is taller than it is wide. 2 × 2 inches is square and bigger (about 51 × 51 mm). **[B: confirm the US value first]**
  5. *How many pixels is 35 × 45 mm?* 413 × 531 pixels at 300 dpi, or 827 × 1063 at 600 dpi.
  6. *Where can I make one?* With the [passport photo maker](/tools/image/passport-photo-maker), which uses these exact sizes and prints a sheet at true size.
- **Note to lead:** `variantSeo` currently emits WebApplication for every variant. A reference page with no tool should either keep a "Make one" tool block, or emit `Article` instead of `WebApplication` so the schema matches what's on the page. Also replace the `VARIANT_SHOTS` screenshot (the resize UI), and swap the siblings from `instagram-image-size, compress-image-to-100kb, white-background` to `compress-image-to-50kb, compress-image-to-20kb, crop-image` (the form-upload crowd).
- **Articles linking here:** `uk-passport-photo-size.mdx` (line 121 "Visa and foreign passport photos…": add "For the US and India, see [passport photo sizes](/tools/image/passport-photo-size)"), `compress-image-to-100kb.mdx` (keep one size link), and the 20 KB/100 KB variant siblings (already).

### 2.7 blur-face (rebuilt in place as its own tool) **[confirm: C]**
- **Title** (54): `Blur Faces and Number Plates in Photos, Free`
- **Meta** (149): Find faces in a photo on your device, then cover them and number plates with blur, pixelation or a solid box. Edit every box. Free, nothing uploaded.
- **H1:** Blur faces and number plates in a photo
- **Sub:** Faces are found for you. Add boxes for plates, names and anything it missed, check the result, then download.
- **Steps:**
  1. Drop or choose a photo. Faces are found on your device and each gets a box.
  2. Add a box over any face it missed, and over number plates, names or house numbers. Move, resize or delete any box.
  3. Choose solid cover (recommended), blur or pixelate.
  4. Check the whole photo, tick "I've checked it", and download.
- **Limits:**
  - Small, side-on, covered or blurred faces can be missed. You must check the result.
  - Number plates are not found automatically. Draw a box over each one. **[C: change if a permissive plate model is adopted]**
  - Blur and pixelation on short text, such as a plate or card number, can sometimes be partly read back. Use solid cover for text.
  - It doesn't find reflections, tattoos, name badges or other details that could identify someone.
  - It works on photos, not videos.
- **FAQs:**
  1. *Can it blur faces automatically?* It finds faces on your device and puts a box over each one. Small, side-on or covered faces can be missed, so check the photo and add a box over any it skipped.
  2. *How do I blur a number plate?* Draw a box over the plate and choose solid cover. A plate has few possible characters, so a solid box is safer than blur.
  3. *Which is safest: blur, pixelate or solid cover?* Solid cover. It leaves nothing to recover. Strong blur or pixelation is usually enough for faces, but not for text.
  4. *Can someone undo the blur?* Not from the saved file. The effect is baked into the pixels and the original isn't inside it. Weak blur over short text can sometimes be guessed, which is why solid cover is the default for text.
  5. *Is my photo uploaded to find the faces?* No. The face finder runs on your device and is loaded from this site. Your photo never leaves your device.
  6. *Does the saved photo keep its location?* No. Location, camera details and other metadata are removed.
- **Related:** screenshot-scrubber (privacy), remove-photo-metadata (privacy), image-editor, crop-image (variant)
- **Replace sibling links** on crop-image, youtube-thumbnail-size, add-text-to-photo and remove-object-from-photo (see 1c). Suggested: crop-image → [instagram-image-size, remove-object-from-photo, add-text-to-photo]. youtube-thumbnail-size → [instagram-image-size, add-text-to-photo, crop-image]. add-text-to-photo → [youtube-thumbnail-size, crop-image, instagram-image-size]. remove-object-from-photo → [crop-image, white-background, add-text-to-photo]. Better still, let siblings resolve to tools so these links can stay.
- **Articles linking here:** `blur-faces-in-photo.mdx` (already, but it needs rewriting: section 4), `remove-location-from-photos.mdx` (already), `private-photo-editor-alternative.mdx` (already), `remove-object-from-photo-free.mdx` (already), `remove-background-from-photo-free.mdx` (already). **New:** `redact-screenshot-before-sharing.mdx` near line 49 ("Faces, pictures, codes and handwriting are on you."): add "For photos of people or cars, [Blur faces and number plates](/tools/image/blur-face) finds faces for you."

### 2.8 image-to-text (new tool) **[confirm: D]**
- **Title** (53): `Image to Text (OCR): Copy Text from a Photo`
- **Meta** (149): Copy the text out of a photo, screenshot or scan. OCR runs on your device, shows words it is unsure of, and saves a TXT. Free, no upload, no sign up.
- **H1:** Image to text (OCR)
- **Sub:** Drop, paste or snap a picture of text and copy it out. Words it's unsure of are highlighted, so you know what to check.
- **Steps:**
  1. Paste a screenshot, drop images, or take a photo with your camera.
  2. Pick the language of the text. The language file downloads once, from this site.
  3. Wait while it reads the text on your device. Words it's unsure of are highlighted.
  4. Fix any highlighted words, then copy the text or download a TXT.
- **Limits:**
  - Handwriting is mostly not recognised. It's built for printed and on-screen text.
  - Small, blurry, curved, low-contrast or stylised text gets misread. Check the highlighted words.
  - Tables and columns come out as plain lines of text, without the layout.
  - Languages: English **[D: "plus Hindi and Malayalam" only if they pass the quality bar]**. Text in other languages comes out as nonsense.
  - It reads images, not PDFs. Turn PDF pages into images first with [PDF to images](/tools/pdf/pdf-to-images).
- **FAQs:**
  1. *How do I copy text from a picture?* Drop or paste the picture here, wait a few seconds, then press Copy. Check the highlighted words first.
  2. *Is my image uploaded?* No. The text reader runs in your browser. Neither the image nor the text it finds leaves your device.
  3. *Can it read handwriting?* Not reliably. It's built for printed and on-screen text. Neat block capitals sometimes work.
  4. *Why are some words highlighted?* The reader is less sure about those words. They're often right, but check them against the picture.
  5. *Which languages does it read?* English **[D: + Hindi and Malayalam]**. Each language downloads once from this site, the first time you choose it.
  6. *Can I do several images at once?* Yes. Drop them together, and you can copy each one's text or download it all as TXT. **[confirm: D on the batch output shape]**
- **Related:** screenshot-scrubber (privacy), pdf-to-images (pdf), compress-image, text-scrubber (privacy)
- **Articles linking here:** `redact-screenshot-before-sharing.mdx` (after line 31 about the text reader: "The same on-device reader powers [Image to text](/tools/image/image-to-text) if you need to copy the words out instead."), `how-to-search-a-pdf-for-a-word.mdx` (in the "search finds nothing" / scanned PDF part: "If the PDF is a scan, turn a page into an image with [PDF to images](/tools/pdf/pdf-to-images) and copy its words with [Image to text](/tools/image/image-to-text)."), `best-free-image-editor.mdx` (the convert/compress line: optional).

### 2.9 watermark-image (new tool) **[confirm: E]**
- **Title** (52): `Add a Watermark to Photos, Free, No Upload`
- **Meta** (146): Add your name, website or logo as a watermark to one photo or a whole batch. Set position, size and opacity, then download a ZIP. Free, no upload.
- **H1:** Add a watermark to photos
- **Sub:** Text or your logo, on one photo or a whole batch, placed where you want and as faint as you like.
- **Steps:**
  1. Drop one or more photos.
  2. Type your text or choose a logo (a PNG with a transparent background looks best).
  3. Set the position, size, opacity and angle, or tile it across the photo.
  4. Download each photo, or all of them as a ZIP.
- **Limits:**
  - A watermark puts people off copying. It doesn't stop them. It can be cropped out or painted over.
  - In a batch, the same settings apply to every photo. Very different shapes may need a second pass.
  - Saving re-encodes the photo. Location, camera details and other metadata are removed.
  - It doesn't add invisible or digital watermarks.
- **FAQs:**
  1. *How do I watermark photos for free?* Drop the photos here, type your name or add a logo, set the opacity, and download. There's no sign up and Picmend adds no watermark of its own.
  2. *Can I watermark lots of photos at once?* Yes. Drop them together. The same watermark goes on each, sized to each photo, and you download a ZIP. **[confirm: E, relative sizing]**
  3. *Where should I put a watermark?* Over part of the subject, faint enough to see through. A watermark in an empty corner is the easiest to crop off.
  4. *Can someone remove my watermark?* Sometimes, with editing tools or AI erasers. A large, tiled, faint watermark is harder to remove than a small corner one.
  5. *Are my photos uploaded?* No. Everything happens in your browser.
- **Related:** watermark-pdf (pdf), photo-collage, compress-image, resize-image
- **Articles linking here:** `white-background-product-photo.mdx` (sellers: "Want your shop name on the photos too? [Add a watermark](/tools/image/watermark-image)."), `best-free-image-editor.mdx` (add it to the list of single-job tools). Also the `watermark-pdf` tool `related` array: add `watermark-image`.

### 2.10 photo-collage (new tool) **[confirm: E]**
- **Title** (46): `Photo Collage Maker, Free, No Upload`
- **Meta** (151): Put several photos into one picture: pick a grid, drag photos into place, set the gaps and background, then save. Free, no watermark, nothing uploaded.
- **H1:** Photo collage maker
- **Sub:** Two photos side by side, a 2 × 2 grid or more, in one picture, sized for Instagram or anything else.
- **Steps:**
  1. Drop your photos.
  2. Pick a layout and a shape, such as square, 4:5 or 16:9.
  3. Drag photos between cells, and move or zoom each one inside its cell.
  4. Set the gap and background colour, then save as JPG or PNG.
- **Limits:**
  - Layouts are grids. There are no freeform, overlapping or heart-shaped collages. **[confirm: E]**
  - No text, stickers or frames. Add text afterwards with [Add text to photo](/tools/image/add-text-to-photo).
  - Each photo is cropped to fit its cell. Move it inside the cell to choose what shows.
  - Very large output sizes can run out of memory on a phone. **[confirm: E on the cap]**
- **FAQs:**
  1. *How do I put two photos side by side?* Drop both, pick the two-photo layout, then save. Choose the shape first if it's for a particular app.
  2. *What size should a collage for Instagram be?* 1080 × 1350 (4:5) or 1080 × 1080 (square). Pick that shape before you arrange the photos.
  3. *Does it add a watermark?* No. Picmend never adds a watermark.
  4. *Can I make a PDF with one photo per page instead?* Yes, with [JPG to PDF](/tools/pdf/image-to-pdf).
  5. *Are my photos uploaded?* No. The collage is built in your browser.
- **Related:** instagram-image-size (variant), add-text-to-photo (variant), image-to-pdf (pdf), compress-image
- **Articles linking here:** `social-media-image-sizes.mdx` (after the Instagram rows: "To fit several photos into one post, use the [photo collage maker](/tools/image/photo-collage)."), `how-to-convert-images-to-pdf.mdx` (an "If you want one picture rather than pages" line linking the collage maker).

### 2.11 favicon-generator (new tool) **[confirm: E]**
- **Title** (50): `Favicon Generator: ICO, PNG and Manifest`
- **Meta** (146): Turn a logo or image into a favicon.ico, Apple touch icon, Android icons and site.webmanifest, plus the HTML to paste. Free, runs in your browser.
- **H1:** Favicon generator
- **Sub:** One square image in, every icon a browser and phone asks for out: favicon.ico, Apple touch icon, Android icons and a manifest, in one ZIP.
- **Steps:**
  1. Drop a square logo or image, ideally 512 × 512 px or larger. An SVG or PNG with transparency works best.
  2. Check the previews at 16, 32 and 180 px. Add padding or a background colour if it's hard to see.
  3. Download the ZIP and put the files in your site's root folder.
  4. Paste the HTML snippet into your page's `<head>`.
- **Limits:**
  - At 16 × 16 pixels fine detail disappears. Simple shapes and one or two letters read best.
  - A non-square image is padded or cropped to a square.
  - It makes no SVG favicon or dark-mode version. **[confirm: E]**
  - It doesn't upload anything to your website for you, and it doesn't check your live site.
  - Browsers keep old favicons in their cache for a long time. Hard-refresh to see the new one.
- **FAQs:**
  1. *What sizes does a favicon need?* A favicon.ico with 16, 32 and 48 px inside it for browsers, a 180 px Apple touch icon for iPhone home screens, and 192 and 512 px PNGs in a web manifest for Android. This makes all of them.
  2. *How do I add a favicon to my website?* Upload the files to your site's root folder and paste the HTML snippet into the `<head>` of your pages.
  3. *Can I make an ICO from a PNG?* Yes. Drop the PNG, and favicon.ico is in the ZIP.
  4. *Why don't I see my new favicon?* Browsers cache favicons hard. Do a hard refresh, open the site in a private window, or wait a day.
  5. *Is my logo uploaded?* No. The icons are made in your browser.
- **Related:** resize-image, remove-background, png-to-jpg (variant, reversed angle) or convert-image, compress-image
- **Articles linking here:** none fit well today. `jpg-vs-png-vs-webp-vs-avif.mdx` could add one line under PNG: "For site icons, the [favicon generator](/tools/image/favicon-generator) makes ICO and PNG sizes from one image." Consider writing a "favicon sizes" article later.

### 2.12 upscale-image (rebuilt in place as its own tool) **[confirm: E, the go/no-go measurement]**
- **Title** (51): `Upscale Image 2x or 4x with AI, No Upload`
- **Meta** (146): Make a small photo two or four times bigger with AI that runs on your device. Sharper than plain stretching. Free, no watermark, nothing uploaded.
- **H1:** Upscale an image
- **Sub:** Make a small or soft photo 2x or 4x bigger, with sharper edges than plain resizing. The AI runs on your device.
- **Steps:**
  1. Drop a photo. The page shows its size now and after, and the largest size your device can handle.
  2. Choose 2x or 4x. The first time, the AI model downloads once from this site (about 8 MB).
  3. Wait while it works through the photo in tiles. You can cancel at any time.
  4. Compare before and after, then download.
- **Limits:**
  - It can't invent detail that was never captured. A badly out-of-focus photo still looks soft.
  - Faces and text can come out smooth or slightly odd. Check them closely.
  - 4x is two 2x passes, so it takes about four times longer than 2x and sharpens less than a true 4x model would.
  - There's a size limit that depends on your device's memory. The page tells you before you start. **[confirm: E, exact behaviour]**
  - Large photos can take minutes on a phone. **[E: replace with the measured figure, or drop it]**
- **FAQs:**
  1. *How much bigger does it make my photo?* 2x doubles the width and height, so a 1000 × 750 photo becomes 2000 × 1500. 4x makes it 4000 × 3000.
  2. *Can it make a blurry photo sharp?* Partly. It restores sharp edges and some texture, but it can't recover detail the camera never caught.
  3. *How long does it take?* It depends on the photo's size and your device. The page shows an estimate before you start, and you can cancel at any time.
  4. *Why is 4x slower?* It runs the 2x model twice, and the second pass works on a photo four times as big.
  5. *Is upscaling the same as resizing?* No. [Resize image](/tools/image/resize-image) stretches the pixels you have, which looks soft when you go bigger. Upscaling uses AI to rebuild edges and texture.
  6. *Is my photo uploaded?* No. The AI runs in your browser. Only the model itself downloads, once, from this site.
- **Related:** image-editor, resize-image, compress-image, remove-object-from-photo (variant)
- **Articles linking here:** `upscale-image-free.mdx` (already, needs rewriting: section 4), `best-free-image-editor.mdx` (already), `private-photo-editor-alternative.mdx` (already), `remove-bg-alternative.mdx` (already). **New:** `social-media-image-sizes.mdx` ("If your photo is smaller than 1080 px wide, [upscale it](/tools/image/upscale-image) before resizing."), `white-background-product-photo.mdx` (small product photos for marketplaces).

---

## 3. Hub, home, registry and article link spots

### Hub `/tools/image` (`src/tools.js` category `image` + `[category].astro`)
- **Description** (150): "Picmend: free image tools in your browser. Edit, remove backgrounds, convert HEIC, make passport photos, blur faces, copy text from images. No upload." The title stays the same (59).
- **Intro:** add "make passport photos, blur faces and number plates, copy text out of a picture" to the existing sentence.
- **"Which tool do I need?" list:** add bullets for
  - **A form wants a passport photo** → passport photo maker (and "sizes" → passport-photo-size).
  - **Hide faces or number plates before posting** → Blur faces.
  - **You need the words in a picture** → Image to text.
  - **Protect or brand your photos** → Add a watermark. **Several photos in one picture** → Photo collage maker.
  - **A small photo needs to be bigger** → Upscale image.
  - **Your website needs icons** → Favicon generator.
- **"How Picmend works", paragraph 2:** "your browser downloads an open-source model once and keeps it" stays true. Add "from this site", and add image-to-text and the passport face finder to the list of AI tools.
- **Hub FAQ:** "Do I need to install anything?… The AI background remover downloads its model once": change to "The AI tools download their model once, from this site, the first time you use them."
- **Chips ("Popular jobs"):** generated from `VARIANTS`, so blur-face and upscale-image drop out automatically once they're tools (they'll appear as cards instead). Fine.
- **TOOL_GUIDES:** add `"blur-face": ["blur-faces-in-photo", "redact-screenshot-before-sharing", "remove-location-from-photos"]` and `"upscale-image": ["upscale-image-free"]`, and remove both from the `image-editor` list (leave `private-photo-editor-alternative`, `best-free-image-editor`, `remove-object-from-photo-free`, `remove-location-from-photos`). Add `"passport-photo-maker": ["uk-passport-photo-size", "compress-image-to-100kb"]`, `"image-to-text": ["redact-screenshot-before-sharing"]`, `"watermark-image": []`, `"photo-collage": ["social-media-image-sizes"]` and `"favicon-generator": ["jpg-vs-png-vs-webp-vs-avif"]`.

### Home (`src/components/Home.astro`)
- Picmend band text: "Crop, fix light and colour, blur faces and add text. Remove backgrounds with AI on your device, make passport photos, then compress, resize or convert." (Keep it short. It currently names only the editor features.)
- Band tool order: see 1c.

### Registry fields
- `image-editor`: remove `blur image` from keywords. In the FAQ answer that names "automatic face blur", link to `/tools/image/blur-face`. Remove "from Hugging Face"-style wording if any is added later. Related: swap `convert-image` for `blur-face` or `upscale-image`.
- `resize-image`: remove the `passport photo size` keyword and "passport photos" from the description. Point the passport FAQ at the maker.
- `remove-background` related: add `passport-photo-maker`? No. Keep them apart (rules risk). Add `upscale-image`.
- `watermark-pdf` related: add `watermark-image` (cross-category).
- `screenshot-scrubber` related: add `blur-face` and `image-to-text`.
- `remove-photo-metadata` related: add `blur-face`.
- `pdf-scrubber` FAQ on scans: optional link to image-to-text.

### Articles (file → link to add)
| Article | Add link to | Suggested sentence |
|---|---|---|
| `uk-passport-photo-size.mdx` | passport-photo-maker; passport-photo-size | Step 2 becomes "Open the [passport photo maker](/tools/image/passport-photo-maker) and choose UK print." The "other countries" paragraph gets "see [passport photo sizes](/tools/image/passport-photo-size)". Change the image at line 86 (resize UI). FAQ "Is Picmend an official…" → "No. Picmend is a free passport photo maker…". |
| `compress-image-to-100kb.mdx` | passport-photo-maker | "To make the photo itself first, use the [passport photo maker](/tools/image/passport-photo-maker), then compress it here if the form has a KB limit." |
| `remove-background-from-photo-free.mdx` | passport-photo-maker | Replace the passport-photo-size link: "For passport photos, use the [passport photo maker](/tools/image/passport-photo-maker). Many passport offices don't accept edited backgrounds." |
| `white-background-product-photo.mdx` | watermark-image, upscale-image | "Want your shop name on every photo? [Add a watermark](/tools/image/watermark-image)." / "Small phone crops can be [upscaled](/tools/image/upscale-image) first." |
| `blur-faces-in-photo.mdx` | blur-face (rewrite) | See section 4. |
| `redact-screenshot-before-sharing.mdx` | blur-face, image-to-text | See 2.7 and 2.8. |
| `remove-location-from-photos.mdx` | heic-to-jpg (already), blur-face (already) | Change line ~64, which lists editor/compress/convert/resize as stripping metadata, to also mention the converter pages "say so on the page". |
| `upscale-image-free.mdx` | upscale-image (rewrite) | See section 4. |
| `social-media-image-sizes.mdx` | photo-collage, upscale-image | See 2.10 and 2.12. |
| `jpg-vs-png-vs-webp-vs-avif.mdx` | png-to-jpg (fill colour), favicon-generator | See 2.3 and 2.11. |
| `convert-heic-to-jpg.mdx` | png-to-jpg wording | See section 4. |
| `tinypng-alternative.mdx` | png-to-jpg | Troubleshooting line: "To pick a different colour, use [PNG to JPG](/tools/image/png-to-jpg)." |
| `how-to-convert-images-to-pdf.mdx` | heic-to-jpg, photo-collage | See 2.1 and 2.10. |
| `how-to-search-a-pdf-for-a-word.mdx` | image-to-text | See 2.8. |
| `best-free-image-editor.mdx` | webp-to-jpg, watermark-image, blur-face | In the "single-job tools" passage (line ~59/65): "…[blur faces](/tools/image/blur-face), [add a watermark](/tools/image/watermark-image)…". |
| `private-photo-editor-alternative.mdx` | photo-collage | "Canva-style collages: try the [photo collage maker](/tools/image/photo-collage)." |
| `how-browser-ai-background-removal-works.mdx` | upscale-image, blur-face, image-to-text | In the table "The other AI tools", link each tool name to its own page, and add rows for OCR and the passport face finder. |

---

## 4. Copy that becomes untrue after the changes

### Models downloading from Hugging Face or jsDelivr (self-hosting under `/ai/*`)
| Where | Current text | Change to |
|---|---|---|
| `src/pages/tools/image/ai-privacy.astro` FAQ "Where does the AI model come from?" (line 18) | "downloads the model file from Hugging Face… The AI runtime (ONNX Runtime) comes from jsDelivr" | "Your browser downloads the model and the AI runtime from this site. We host copies of the open-source files, so no request goes to another server. Each model's original source and licence is listed below." |
| same page, "What happens" step 2 (line 53) | same claim | Same fix. |
| same page, step 4 (line ~55) | "The eraser, upscaler and face finder always use your processor." | "The eraser and face finder use your processor. The upscaler uses your graphics chip when that's faster, otherwise your processor." **[E]** |
| same page, FAQ "Does it work offline?" | "The AI runtime and the face finder engine sit in the browser's normal cache" | Check this against the design: models go into Cache Storage `transformers-cache`. Is ORT there too? Rewrite to match. **[lead]** |
| `ai-privacy` `updated` date and JSON-LD `dateModified` | 21 Dec 2026 | Change to the date this ships. |
| `src/components/tools/image-editor/Ai.jsx` line 38 | default text "from Hugging Face" | "from this site". |
| `src/lib/image/editor/ai.js` faces `from:` (line 48) | "the 0.2 MB model from Hugging Face and the face finder engine from this site" | "the 0.2 MB model and the face finder engine, both from this site". (The `source`/`licenceUrl` links to HF model cards can stay. They're attribution, not where the file comes from.) |
| `how-browser-ai-background-removal-works.mdx` line 96 (table) | "A small model from Hugging Face, plus a face finder engine from our own site" | "About 0.2 MB, plus a face finder engine, both from this site". |
| same article, line 141 | "The downloads are the model (from Hugging Face) and the AI runtime, ONNX Runtime (from jsDelivr)." | "The downloads are the model and the AI runtime, ONNX Runtime, both served from Picmend's own site." Line 62 ("Transformers.js, an open-source library from Hugging Face") stays true. The `sources` frontmatter links stay. |
| same article, line ~99 | "The eraser and the upscaler run on your processor… upscaling… a large photo can take several minutes" | Match the new upscaler (WebGPU/WASM, 2x/4x). **[E]** |
| `remove-object-from-photo-free.mdx` line 122 | "The model comes from Hugging Face, so some work or school networks may block it." | "Check your connection and try again. The model comes from this site, so if the page loads, the model usually can too." |
| Code comments in `bg.worker.js`, `erase.worker.js`, `upscale.worker.js`, `fetch-model.js` | "downloaded from Hugging Face" / "load it from jsDelivr" | Not user-facing, but they'll be stale. Whoever repoints the workers should update them. |

### Converters
| Where | Current text | Change to |
|---|---|---|
| `picmendVariants.js` png-to-jpg intro and FAQ | "Any transparent areas are filled with white" / "It becomes white." | "…filled with the colour you choose (white by default)". See 2.3. |
| `picmendVariants.js` webp-to-jpg intro and FAQ | "the transparent parts become white" | Keep if the WebP preset fixes white. Otherwise use the picker wording. **[A]** |
| `picmendVariants.js` heic-to-jpg FAQ "Does the JPG keep the photo's location?" and the others | "not copied across" | Fine, but match the new on-page line: "Location, camera details and other metadata are removed." Also check "converted two at a time" against BatchTool. **[A]** |
| `convert-heic-to-jpg.mdx` line 115 | "any transparent areas are filled with white" | "…are filled with white, or a colour you pick on the PNG to JPG page." |
| `jpg-vs-png-vs-webp-vs-avif.mdx` lines 56 and 119 | "transparent areas turn white" / "become white" | "are filled with a solid colour, usually white". The general statement stays true. |
| `tools.js` convert-image title, description, keywords and promise | HEIC-led | See 1b and 2.4. |
| `tools.js` compress-image FAQ, `compress-image-to-100kb.mdx` line 112, `tinypng-alternative.mdx` line 117 | "JPG fills transparent areas with white" | **Still true** (compress has no picker). Leave it. Optionally link png-to-jpg. |

### blur-face (no longer an editor preset)
- `picmendVariants.js` blur-face entry: the whole entry moves to `ALL_TOOLS`. Its text "This page opens the Picmend editor with the blur tool already selected", "Press Hide faces automatically", "Find and blur faces in the Faces tool" and "Only you can undo it, inside the editor" no longer describes the page.
- `blur-faces-in-photo.mdx`: lines 11, 17, 23, 29–33, 49–77 and 113 describe the editor flow ("The blur tool is already selected", "Hide faces automatically", "Blur panel", "Steps in the Picmend editor", the editor screenshots `ed-faces.webp` and `ed-blur.webp`). Rewrite them to the new tool's steps, button names **[C]** and the "check the result" tick. Keep the sections on why solid cover beats blur and on number plates, which stay true. Rename the H2 "Steps in the Picmend editor" to "Step by step". A short line can mention that the full editor also has a blur tool.
- `VARIANT_SHOTS["blur-face"]` (editor screenshot) → a new screenshot of the tool.

### upscale-image (no longer an editor preset, now 2x/4x)
- `picmendVariants.js` upscale-image entry: "Open a photo with Upscale ready", "Press Upscale 2x", "2048 px" cap, "runs on your device's processor", "about 6 minutes" all go. The entry moves to `ALL_TOOLS`.
- `upscale-image-free.mdx` is out of date in many places:
  - The FAQ at lines 11, 15 and 17: "press Upscale 2x", "up to 2048 pixels", "runs on your device's processor… about 6 minutes".
  - Lines 25, 31 and 34: "**Upscale** is already selected", "the editor asks".
  - The comparison table (line 70): "Exactly 2x" → "2x or 4x".
  - The section "Steps in the Picmend editor" (lines 76–102): this is editor UI. Rewrite it for the tool, and keep one line saying the editor also has Upscale 2x.
  - Line 93 ("1920 × 1389 takes about 6 minutes… processor"), the tip at line 116 ("Upscale once… running it again doubles"; now 4x is a built-in option, so reword it as "4x is two passes; for most photos 2x is enough"), and the troubleshooting at lines 122 and 124 (the "already large" message and the 2048 px limit).
  - Line 108: "The model is Swin2SR (lightweight, 2x)…": still true. Add "4x runs it twice."
- `how-browser-ai-background-removal-works.mdx` table row "Upscale | Doubles the width and height": "Makes a photo 2x or 4x bigger".
- `tools.js` image-editor features "Magic eraser, 2x upscale and automatic face blur": still true for the editor. Keep.

### passport-photo-size (now a reference page)
- `picmendVariants.js` passport-photo-size entry: its title ("resize your photo free"), description ("Resize a photo…"), sub, intro ("This page is preset to the printed size… Drop your photo"), steps, FAQ "Is this an official passport photo service? No. It's a free resizer", `preset` and `tool: "resize-image"` all describe a resizer. Rewrite to 2.6. Decide its parent: as a variant it needs a `tool`. Suggest `tool: "passport-photo-maker"` so the breadcrumb reads Image tools › Passport photo maker › Passport photo sizes.
- `uk-passport-photo-size.mdx`: line 3 ("Resize and crop your photo free"), line 26 (FAQ "Picmend is a free resizer"), lines 78–86 ("Step by step: resize a photo to 35 × 45 mm", "Open the UK passport photo resizer… already set to 827 × 1063", screenshot of the resize tool). Point them at the maker. The GOV.UK facts stay.
- `compress-image-to-100kb.mdx` line 80 and `remove-background-from-photo-free.mdx` line 112: link text that implies the size page is a tool. See section 3.

### Hub and home
- Hub prose "The AI tools (background remover, magic eraser, upscale and face blur)": add text recognition and the passport face finder. Hub FAQ "The AI background remover downloads its model once": generalise it (section 3).
- Hub "Which tool do I need?": "blur a face: use the image editor" → link blur-face.

### Separate from this task, but worth a check
- `tools.js` remove-background FAQ: "remove.bg closed in December 2026." This is a dated factual claim about a third party, and the remove-bg-alternative article probably repeats it. Re-verify it before the SEO push, because it will be in the HTML of a page we're asking Google to recrawl.
