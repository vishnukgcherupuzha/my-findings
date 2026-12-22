# Handoff B: passport photo maker + passport photo sizes reference

Branch `topic/picmend-b` (from fb63291). Changes are applied in the worktree (uncommitted, see report). Every value comes from `handoff/B-passport-rules.md`, stored once in `src/lib/image/passport/presets.js`.

## Owned files (new)
- `src/lib/image/passport/{presets,geometry,checks,jfif,render}.js`
- `src/components/tools/image/passport-photo-maker/{PassportMaker.jsx,passport.css,SizesTable.astro}`
- `src/pages/tools/image/passport-photo-maker.astro`, `src/pages/tools/image/passport-photo-size.astro` (now table only, no ResizeImage)
- `src/assets/tool-icons/passport-photo-maker.svg`
- `tests/passport.spec.js`, `tests/unit/passport-photo-maker.test.js`

## Shared-file changes for the lead (exact patch below, already applied here)
1. `src/tools.js`: new `ALL_TOOLS` entry `passport-photo-maker` (icon `id-card`), inserted after `convert-image`. FAQ answers for the US and India use the verified values (F's `[B]` placeholders filled).
2. `src/picmendVariants.js`:
   - `passport-photo-size` rewritten as a reference page: `tool: "passport-photo-maker"` (breadcrumb Image tools > Passport photo maker > Passport photo sizes), F's 2.6 copy with B values, `preset: {}`, siblings `compress-image-to-50kb, compress-image-to-20kb, crop-image`.
   - New optional variant fields `schema: "article"` and `modified`. `variantSeo` emits `Article` (not `WebApplication`) when `schema === "article"`. HowTo, Breadcrumb and FAQPage are unchanged.
   - `VARIANT_SHOTS["passport-photo-size"]` removed (it showed the resize UI). No maker screenshot yet.
   - `TOOL_GUIDES["passport-photo-maker"] = ["uk-passport-photo-size", "compress-image-to-100kb"]`.
3. `src/components/LucideIcon.jsx`: adds `IdCard` as `"id-card"` (used by the OG card and lists).
4. `src/lib/image/editor/faces.js`: `detectFaces` boxes now also carry `keypoints` (BlazeFace eyes, nose, mouth, ears, in canvas pixels). Additive; the editor and blur-face ignore it. The maker uses the eyes for tilt and Straighten.
5. `tests/unit/image-core.test.js`: the image category list now ends with `passport-photo-maker` (other agents' new tools will also need adding there).
6. No ToolLayout change needed: the sizes page uses `<ToolLayout slug="passport-photo-maker" variant="passport-photo-size">` with `<SizesTable />` in the slot.

## For the lead / F
- Visual baselines: the new tool shifts the image tool nav, so `visual.spec.js` desktop shots for pages with the tool nav (for example `/tools/everyday/qr-code-generator`) and the new `/tools/image/passport-photo-maker` need regenerating at integration. `/articles light` also differed in my run (height 3154 -> 3131), probably not from this branch.
- Still F's: resize-image keywords/FAQ, the four article edits listed in F 2.5/2.6, nav section, hub chips, the `uk-passport-photo-size` article title ("how to resize it correctly").
- The sizes page intro and the maker FAQ repeat the verified numbers in prose. If `presets.js` changes, update those strings too (the table is generated).
- The hex values in `background[]` are not published. They are our sample colours for the background check; the code comment and the unit test say so.

## Patch
```diff
diff --git a/src/components/LucideIcon.jsx b/src/components/LucideIcon.jsx
index 3fa9445..e8a84f2 100644
--- a/src/components/LucideIcon.jsx
+++ b/src/components/LucideIcon.jsx
@@ -4,7 +4,7 @@ import {
   FilePen, FileImage, Images, FileArchive, FileCode, FileText, FlaskConical, Newspaper, Wrench,
   Share2, Link, Check, ThumbsUp, ThumbsDown, MessageSquare, X, Send, Mail, ArrowRight,
   Shield, ShieldCheck, Sparkles, MapPinOff, EyeOff, QrCode, Film, Image, Clapperboard, Scissors, Smartphone, Combine, Split, LayoutGrid, Type, ImagePlus, Highlighter, Eraser, Download, ListOrdered, Stamp, Lock, LockOpen, ImageMinus, Scaling, RefreshCw,
-  KeyRound, FileLock, ScanEye, SquareDashed,
+  KeyRound, FileLock, ScanEye, SquareDashed, IdCard,
 } from "lucide-react";
 
 const ICONS = {
@@ -17,7 +17,7 @@ const ICONS = {
   film: Film, image: Image, clapperboard: Clapperboard, scissors: Scissors, smartphone: Smartphone,
   combine: Combine, split: Split, "layout-grid": LayoutGrid,
   type: Type, "image-plus": ImagePlus, highlighter: Highlighter, eraser: Eraser, download: Download, "list-ordered": ListOrdered, stamp: Stamp, lock: Lock, "lock-open": LockOpen,
-  "image-minus": ImageMinus, scaling: Scaling, refresh: RefreshCw,
+  "image-minus": ImageMinus, scaling: Scaling, refresh: RefreshCw, "id-card": IdCard,
 };
 
 /** @param {{ name: string, size?: number, strokeWidth?: number, className?: string }} props */
diff --git a/src/lib/image/editor/faces.js b/src/lib/image/editor/faces.js
index f3b7410..f17d7a2 100644
--- a/src/lib/image/editor/faces.js
+++ b/src/lib/image/editor/faces.js
@@ -46,7 +46,9 @@ export async function detectFaces(canvas, getModel) {
         const m = 2, cut = (b.originX < m && ox > 0) || (b.originY < m && oy > 0) || (b.originX + b.width > img.width - m && ox + img.width < W) || (b.originY + b.height > img.height - m && oy + img.height < H);
         if (cut || b.width > img.width * 0.4) continue;
       }
-      found.push({ x: b.originX + ox, y: b.originY + oy, w: b.width, h: b.height, score: d.categories?.[0]?.score ?? 0 });
+      // keypoints (BlazeFace: eyes, nose tip, mouth, ears) in canvas pixels; the passport maker uses the eyes for tilt.
+      const keypoints = (d.keypoints || []).map((k) => ({ x: k.x * img.width + ox, y: k.y * img.height + oy }));
+      found.push({ x: b.originX + ox, y: b.originY + oy, w: b.width, h: b.height, score: d.categories?.[0]?.score ?? 0, keypoints });
     }
   };
   run(canvas, 0, 0);
diff --git a/src/pages/tools/image/passport-photo-size.astro b/src/pages/tools/image/passport-photo-size.astro
index 25de23e..567dbe2 100644
--- a/src/pages/tools/image/passport-photo-size.astro
+++ b/src/pages/tools/image/passport-photo-size.astro
@@ -1,14 +1,9 @@
 ---
-// Picmend landing page: copy, FAQ and SEO live in src/picmendVariants.js ("passport-photo-size").
-import { getVariant } from "../../../picmendVariants.js";
+// Passport photo sizes: a reference page (no tool on it). Copy, FAQ and SEO live in src/picmendVariants.js
+// ("passport-photo-size"); the table is built from the passport maker's presets.
 import ToolLayout from "../../../layouts/ToolLayout.astro";
-import ResizeImage from "../../../components/tools/image/ResizeImage.jsx";
-import "../../../components/ui/ui.css";
-import "../../../components/tools/pdf/stage.css";
-import "../../../components/tools/kit.css";
-import "../../../components/tools/image/image.css";
-import "../../../components/tools/picmend.css";
+import SizesTable from "../../../components/tools/image/passport-photo-maker/SizesTable.astro";
 ---
-<ToolLayout slug="resize-image" variant="passport-photo-size">
-  <ResizeImage client:only="react" preset={getVariant("passport-photo-size").preset} />
+<ToolLayout slug="passport-photo-maker" variant="passport-photo-size">
+  <SizesTable />
 </ToolLayout>
diff --git a/src/picmendVariants.js b/src/picmendVariants.js
index d62e2da..42973ea 100644
--- a/src/picmendVariants.js
+++ b/src/picmendVariants.js
@@ -8,7 +8,7 @@ import { getTool, getCategory, breadcrumbLd, faqLd } from "./tools.js";
 /**
  * @typedef {{ slug: string, tool: string, name: string, title: string, description: string, h1: string, sub: string,
  *   intro: string[], steps: string[], faq: [string, string][], siblings: string[], article?: string, keywords: string[],
- *   preset: Record<string, any>, sources?: { title: string, url: string }[], limits?: string[] }} Variant
+ *   preset: Record<string, any>, sources?: { title: string, url: string }[], limits?: string[], schema?: "article", modified?: string }} Variant
  */
 
 /** @type {Variant[]} */
@@ -154,29 +154,37 @@ export const VARIANTS = [
     preset: { kb: 20 },
   },
   {
-    slug: "passport-photo-size", tool: "resize-image", name: "UK passport photo size",
-    title: "UK passport photo size: resize your photo free",
-    description: "Resize a photo to the UK printed passport size, 35 mm by 45 mm, or check it meets the digital rules. Free, private, in your browser. Always check gov.uk.",
-    h1: "UK passport photo size",
-    sub: "Crop a photo to 35 × 45 mm for printing, at 827 × 1063 pixels. Read the rules for online applications below.",
+    // Reference page (no tool on it): the table is built from src/lib/image/passport/presets.js by SizesTable.astro.
+    slug: "passport-photo-size", tool: "passport-photo-maker", name: "Passport photo sizes", schema: "article", modified: "2026-12-22",
+    title: "Passport Photo Sizes: UK, US and India",
+    description: "Passport photo sizes for the UK, US and India in one table: print size, pixels, head height and background, each with its official source and date checked.",
+    h1: "Passport photo sizes: UK, US and India",
+    sub: "The size, head height and background each country asks for, with links to the official pages. Ready to make one? Use the passport photo maker.",
     intro: [
-      "The UK has two sets of rules. For a paper application you need two identical printed photos that measure 45 mm high by 35 mm wide. For an online application you need a digital photo that is at least 600 pixels wide and 750 pixels tall, and between 50 KB and 10 MB.",
-      "This page is preset to the printed size: 827 × 1063 pixels, which is 35 × 45 mm at 600 dpi. Drop your photo, move the crop so your head is centred, and download a JPG ready to print. For online applications, GOV.UK says not to crop a photo taken on your own device, because their service crops it for you. Just make sure it's big enough and in focus.",
-      "GOV.UK is the authority on these rules and they can change. Check the official page before you apply. Your photo is processed in your browser and never uploaded.",
+      "UK: printed photos are 45 mm high by 35 mm wide, with 29 to 34 mm from chin to crown, on a plain cream or light grey background. For an online application GOV.UK asks for a photo of at least 600 × 750 pixels, between 50 KB and 10 MB, and says not to crop it, because the service crops it for you.",
+      "US: the printed photo is 2 × 2 inches (51 × 51 mm), with the head 1 to 1⅜ inches (25 to 35 mm) from the bottom of the chin to the top of the head, on white or off-white. The 600 × 600 pixel rule you may have seen is for US visas, not passports.",
+      "India: a printed photo is 4.5 × 3.5 cm (45 × 35 mm) on plain white, and only some collection centres ask for one, because a Passport Seva Kendra takes your photo at the counter. Applications made abroad through an Indian embassy or consulate use a 630 × 810 pixel photo on white, with the face taking up 80 to 85% of the photo.",
+      "Every value in the table comes from the official page linked beside it, on the date shown. Where a page does not give a value, the table says \"not published\" rather than guessing.",
     ],
-    steps: ["Drop a recent photo taken against a plain, light background.", "The size is preset to 827 × 1063 px (35 × 45 mm). Choose Crop so the photo fills the frame.", "Download the JPG and print it at 35 × 45 mm, or use the original for an online application."],
+    steps: ["Find your country and whether you need a printed or digital photo.", "Open the passport photo maker and pick the same preset.", "Line your head up with the guides, then download or print at 100%."],
+    limits: ["This page lists published rules and doesn't check your photo.", "Rules change, so the official link wins over this table.", "Only the UK, US and India are covered."],
     faq: [
-      ["What size is a UK passport photo?", "Printed photos must be 45 mm high by 35 mm wide. Digital photos for online applications must be at least 600 pixels wide and 750 pixels tall, and between 50 KB and 10 MB."],
-      ["Should I crop my photo for an online passport application?", "GOV.UK says not to crop a photo taken on your own device, because it will be cropped for you. Include your head, shoulders and upper body."],
-      ["How big should my head be in a printed photo?", "From the crown of your head to your chin should be between 29 mm and 34 mm high, according to GOV.UK."],
-      ["Can I edit the photo, for example to smooth skin?", "No. GOV.UK says the photo must be unaltered by computer software. Resizing and cropping a printed copy is fine, but don't retouch or filter it."],
-      ["Is this an official passport photo service?", "No. It's a free resizer. GOV.UK is the authority on the rules, so always check its passport photo page before you apply."],
+      ["What size is a UK passport photo?", "45 mm high by 35 mm wide for printed photos. Digital photos must be at least 600 × 750 pixels and between 50 KB and 10 MB, according to GOV.UK."],
+      ["What size is a US passport photo?", "2 × 2 inches (51 × 51 mm), with the head 1 to 1⅜ inches (25 to 35 mm) from the bottom of the chin to the top of the head, according to travel.state.gov."],
+      ["What size is an Indian passport photo?", "A printed photo is 4.5 × 3.5 cm (45 × 35 mm) on a plain white background, according to Passport Seva. For applications made abroad, the digital photo is 630 × 810 pixels on white. At a Passport Seva Kendra in India, the photo is taken at the counter."],
+      ["Is 35 × 45 mm the same as 2 × 2 inches?", "No. 35 × 45 mm is taller than it is wide. 2 × 2 inches is square and bigger (51 × 51 mm)."],
+      ["How many pixels is 35 × 45 mm?", "413 × 531 pixels at 300 dpi, or 827 × 1063 at 600 dpi."],
+      ["Where can I make one?", "With the passport photo maker, which uses these exact sizes and prints a sheet at true size."],
     ],
-    siblings: ["instagram-image-size", "compress-image-to-100kb", "white-background"],
+    siblings: ["compress-image-to-50kb", "compress-image-to-20kb", "crop-image"],
     article: "uk-passport-photo-size",
-    keywords: ["uk passport photo size", "passport photo size", "35x45mm photo", "resize photo for passport"],
-    preset: { preset: "passport-uk" },
-    sources: [{ title: "GOV.UK: Get a passport photo", url: "https://www.gov.uk/photos-for-passports" }],
+    keywords: ["passport photo size", "us passport photo size", "india passport photo size in pixels", "35x45 mm photo", "2x2 inch photo", "uk passport photo size"],
+    preset: {},
+    sources: [
+      { title: "GOV.UK: Photos for passports", url: "https://www.gov.uk/photos-for-passports" },
+      { title: "U.S. Department of State: Passport photos", url: "https://travel.state.gov/en/passports/apply/help/photos.html" },
+      { title: "Passport Seva: application form instruction booklet (PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/ApplicationformInstructionBooklet-V3.0.pdf" },
+    ],
   },
   {
     slug: "instagram-image-size", tool: "resize-image", name: "Instagram image size",
@@ -395,6 +403,7 @@ export const TOOL_GUIDES = {
   "compress-image": ["compress-image-to-100kb", "tinypng-alternative", "jpg-vs-png-vs-webp-vs-avif"],
   "resize-image": ["uk-passport-photo-size", "social-media-image-sizes", "compress-image-to-100kb"],
   "convert-image": ["convert-heic-to-jpg", "jpg-vs-png-vs-webp-vs-avif"],
+  "passport-photo-maker": ["uk-passport-photo-size", "compress-image-to-100kb"],
 };
 
 // ---- SEO for variant pages (kept here, not in tools.js, to avoid a circular import) ----
@@ -425,7 +434,20 @@ export function variantSeo(/** @type {string} */ slug) {
     image,
     imageAlt: `${v.h1}: ${v.sub}`,
     jsonLd: [
-      {
+      // Reference pages (no tool on the page) are Articles, so the schema matches what is visible.
+      v.schema === "article" ? {
+        "@context": "https://schema.org",
+        "@type": "Article",
+        headline: v.h1,
+        description: v.description,
+        image: new URL(image, SITE.url).href,
+        ...(v.modified ? { dateModified: new Date(v.modified).toISOString() } : {}),
+        keywords: v.keywords.join(", "),
+        author: { "@type": "Person", "@id": `${SITE.url}/#person`, name: SITE.author, url: `${SITE.url}/about` },
+        publisher: { "@type": "Person", name: SITE.author },
+        mainEntityOfPage: url,
+        ...(v.sources?.length ? { citation: v.sources.map((s) => s.url) } : {}),
+      } : {
         "@context": "https://schema.org",
         "@type": "WebApplication",
         name: `Picmend ${v.name}`,
@@ -471,5 +493,4 @@ export const VARIANT_SHOTS = {
   "remove-object-from-photo": { src: "/picmend/shots/ed-erase-pair.webp", w: 912, h: 339, alt: "A beach photo before and after the Eraser: the two people walking along the shore are gone and the sand and waves filled in" },
   "upscale-image": { src: "/picmend/shots/ed-upscale-compare.webp", w: 912, h: 340, alt: "The same small beach photo made twice as big, zoomed in on the surfers: plain resizing on the left looks soft, Upscale 2x on the right has crisper edges" },
   "white-background": { src: "/picmend/shots/bg-white.webp", w: 912, h: 765, alt: "Headphones photo with the yellow background replaced by pure white, before and after" },
-  "passport-photo-size": { src: "/picmend/shots/passport.webp", w: 912, h: 355, alt: "Resize tool on the Passport UK/EU 35×45 mm preset with a portrait photo cropped to 827×1063 pixels" },
 };
diff --git a/src/tools.js b/src/tools.js
index 8913a5e..88a1fc3 100644
--- a/src/tools.js
+++ b/src/tools.js
@@ -841,6 +841,43 @@ export const ALL_TOOLS = [
       ["Why is AVIF missing?", "Some browsers can't save AVIF yet. If yours can't, the option is hidden."],
     ],
   },
+  {
+    slug: "passport-photo-maker", category: "image", status: "live", icon: "id-card",
+    name: "Passport photo maker", navName: "Passport photo",
+    h1: "Passport photo maker",
+    title: "Passport Photo Maker: UK, US and India Sizes",
+    description: "Make a passport photo at home: crop to UK, US or India size with head guides, then print a 4x6 or A4 sheet at true size. Free, runs on your device.",
+    related: ["compress-image", "resize-image", "remove-background"],
+    blurb: "Crop to UK, US or India passport size with head guides, then print a 4x6 or A4 sheet at true size.",
+    promise: "Take a photo against a plain wall, line your head up with the guides, and print a sheet at true size. Checked against published size rules.",
+    tag: "New",
+    keywords: ["passport photo maker", "make passport photo at home", "passport photo online free", "passport photo print 4x6", "us passport photo maker", "india passport photo online"],
+    features: ["UK print and online, US print, India print and online upload presets", "Each preset links its official source and the date we last checked it", "Face finder on your device suggests the crop", "Draggable crown and chin guides with the allowed band shaded", "Checks head size, tilt, sharpness, shadows, resolution and background", "Exact pixels, with 300 dpi written into the JPG", "4 × 6 in and A4 print sheets as JPG or true-size PDF, with cut guides"],
+    steps: [
+      "Pick the document: UK print or online, US print, or India print or online upload.",
+      "Drop a recent photo taken straight on, against a plain light wall, with no shadows.",
+      "The face finder suggests a crop. Drag and zoom until the top of your head and your chin sit on the guides.",
+      "Read the checks (head size, tilt, sharpness, shadows, background, resolution) and retake the photo if any say so.",
+      "Download the single photo, or a 4 × 6 in or A4 print sheet. Print at 100% (\"actual size\"), not \"fit to page\".",
+    ],
+    limits: [
+      "It can't promise acceptance. The passport office decides, and the rules can change. Each preset shows its official source and the date we last checked it.",
+      "The checks are on-device estimates. They can miss things a person would spot, such as glasses glare, a slight smile, or hair covering your eyes.",
+      "The default mode only crops, rotates and scales. It never retouches your face. The separate background mode changes pixels, and some passport offices, including the UK's, don't allow edited photos.",
+      "For a UK online application, GOV.UK says not to crop a photo you took yourself. The UK online preset keeps your whole photo and only checks its size.",
+      "Print shops and printers that scale to fit will print it the wrong size. Measure the printed photo with a ruler.",
+      "Only the UK, US and India are included. Visa photos and other countries' rules differ.",
+    ],
+    faq: [
+      ["Can I make a passport photo at home?", "Yes, for printed photos and many online forms. You need a plain light background, even light, and someone else to take the photo straight on. The maker crops it to size and prints a sheet you can cut out."],
+      ["What size is a UK passport photo?", "45 mm high by 35 mm wide, with 29 to 34 mm from chin to crown, according to GOV.UK. Every size is in the passport photo sizes table."],
+      ["What size is a US passport photo?", "2 × 2 inches (51 × 51 mm), with your head 1 to 1⅜ inches (25 to 35 mm) from the bottom of the chin to the top of the head, on a white or off-white background, according to travel.state.gov."],
+      ["What does India's online passport application need?", "For applications made abroad through an Indian embassy or consulate, the photo is 630 × 810 pixels on a white background, with the face taking up 80 to 85% of the photo, according to the Consulate General of India in New York. No file size limit is published there. If you apply at a Passport Seva Kendra in India, your photo is taken at the counter."],
+      ["How do I print it at the right size?", "Download the 4 × 6 in or A4 sheet and print it at 100% or \"actual size\". Turn off \"fit to page\". Then measure one photo with a ruler before you cut."],
+      ["Can it change my background to white?", "There's a separate mode for CV, ID badge and other non-official photos that can, and it warns you first. Many passport offices, including HM Passport Office, ask for unedited photos, so retaking against a plain wall is safer."],
+      ["Is my photo uploaded?", "No. Face detection and cropping run on your device, and the downloaded files carry no location or camera details."],
+    ],
+  },
   // Coming soon: listed for later sessions, never rendered or listed.
   { slug: "video-to-gif", category: "video", status: "coming-soon", icon: "film", name: "Video to GIF" },
   { slug: "trim-video", category: "video", status: "coming-soon", icon: "scissors", name: "Trim video" },
diff --git a/tests/unit/image-core.test.js b/tests/unit/image-core.test.js
index 9cd7131..62630b0 100644
--- a/tests/unit/image-core.test.js
+++ b/tests/unit/image-core.test.js
@@ -44,8 +44,8 @@ describe("Picmend brand", () => {
     expect(isPicmendPath("/tools/images")).toBe(false);
     expect(picmendTitle("X")).toBe("X · Picmend");
   });
-  it("image category is live with the editor, 4 tools and heic short URL", () => {
-    expect(getCategory("image").tools.map((t) => t.slug)).toEqual(["image-editor", "remove-background", "compress-image", "resize-image", "convert-image"]);
+  it("image category is live with the editor, its tools and heic short URL", () => {
+    expect(getCategory("image").tools.map((t) => t.slug)).toEqual(["image-editor", "remove-background", "compress-image", "resize-image", "convert-image", "passport-photo-maker"]);
     // /tools/image/heic-to-jpg is now a landing page (src/picmendVariants.js); the short URL points at it.
     expect(REDIRECTS).toContainEqual({ from: "/heic-to-jpg", to: "/tools/image/heic-to-jpg" });
     expect(REDIRECTS.some((r) => r.from === "/tools/image/heic-to-jpg")).toBe(false);
```
