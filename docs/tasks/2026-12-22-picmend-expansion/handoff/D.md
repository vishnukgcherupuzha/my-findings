# Handoff D: image-to-text

Branch `topic/picmend-d` (from fb63291), local commit only.

## Built
- `/tools/image/image-to-text`: paste (Ctrl/⌘+V), drop, file picker (multiple), camera input (`accept="image/*" capture="environment"`, button shown on coarse-pointer devices). Queue read one at a time with progress and Cancel ("Read the rest" resumes). Errors per row from `errors.js` (`checkFile`, `checkPixels`, `explainDecodeError`); decode via `core.js` `decode` (HEIC).
- Output per picture: editable textarea (with `lang`), Copy (button turns "Copied", polite live region), Download TXT (`<name>.txt`), "Download all as TXT" (`image-text.txt`, `===== <file name> =====` header per picture). "Check words" view marks words with confidence < 60 (legend), plus a list "N words may be wrong" whose buttons jump to and focus each word.
- Engine: `src/lib/privacy/ocr.js` gained `recognise(img, { lang })` (default `"eng"`) and `LANG_PATHS`; switching language starts a fresh worker. Screenshot scrubber unchanged in behaviour (calls without `lang`).
- Pure helpers + unit tests: `src/lib/image/image-to-text/text.js`, `tests/unit/image-to-text.test.js`. Malayalam output is normalised to atomic chillus (tesseract emits consonant+virama+ZWJ and a word-final ZWNJ).

## Languages (all three ship)
tessdata_fast, Apache-2.0, repo HEAD 8741641, gzipped `-9 -n`, NOTICE in each folder.

| Lang | Raw bytes | Gzipped | sha256 (raw) |
|---|---|---|---|
| hin | 1,122,751 | 923,147 | 4c73ffc5…12271825 |
| mal | 5,275,996 | 2,154,808 | bd05cbf1…d707cdb4 |

Accuracy (character accuracy = 1 − edit distance / length, clean printed canvas text, Playwright Chromium on macOS, real system fonts confirmed visually):
- English (Arial, Georgia; 20/28/40 px): 100% in all 6.
- Hindi, 4 lines (Kohinoor Devanagari, Devanagari Sangam MN, ITF Devanagari; 20/28/40 px): 99.4–100%, mean 99.9%.
- Malayalam, 4 lines (Malayalam Sangam MN, Malayalam MN; 20/28/40 px): 98.4–100% after chillu normalisation (96.2% before it; every raw miss was an encoding variant, not a wrong letter).
Limits: synthetic clean text only; no photos of real print, so real-world scans will be lower. Linux CI may lack Devanagari/Malayalam fonts; the spec does not assert Hindi text content, only the request order and `lang`.

## Privacy
- No dataLayer/gtag pushes with tool data anywhere in `src/` (only GTM bootstrap in Base.astro). The tool keeps text out of URLs, `document.title` and forms; TXT downloads use blob URLs (no `.txt` path for GA enhanced-measurement file_download). `tool:done` carries the TXT name to the local modal only.
- Spec asserts `expectNoUserDataLeaves` with file names and extracted text, only `eng.traineddata.gz` fetched for English, and `hin.traineddata.gz` only after choosing Hindi.

## Checks (2026-12-22)
- `npm run lint` exit 0 (only pre-existing warnings), `npm run typecheck` 0 errors, `npx vitest run` 538 passed, `npm run build` OK.
- `tests/image-to-text.spec.js` (7 tests): desktop 7/7, mobile 7/7, firefox 7/7, webkit 7/7.
- `tests/screenshot-scrubber.spec.js`: desktop, mobile, firefox all pass; webkit 4/5 (the known blur failure below).

## Shared-file snippets (applied in this worktree)
1. `src/tools.js`: new entry after `convert-image` (copy from F 2.8, languages filled in, plus a scrubber FAQ), and `screenshot-scrubber.related` gains `"image-to-text"`. Exact diff below.
2. `src/components/LucideIcon.jsx`: import `ScanText`, map `"scan-text": ScanText`.
3. `tests/unit/image-core.test.js`: category list now ends `"convert-image", "image-to-text"` (lead: merge with the other new slugs in final ALL_TOOLS order).

## Not applied (lead decision)
- **Service worker size**: `scripts/linemend-sw.mjs` precaches every `/_astro/` file reachable from `/tools/image/*` pages under 8 MB. This page makes it pull both tesseract cores (3.9 MB each) into the Picmend precache for every visitor. Suggest skipping them (they are fetched on first read anyway):
  `if (u.startsWith("/_astro/") && !/^\/_astro\/tesseract-core-/.test(u) && !assets.has(u) && …`
  Language data under `/ocr/` is not precached (only `/_astro/` is traced).
- Nav/home placement per F 1c (AI section), F's article links (`redact-screenshot-before-sharing.mdx`, `how-to-search-a-pdf-for-a-word.mdx`) and the pdf-scrubber FAQ line.
- Pre-existing: `screenshot-scrubber.spec.js` blur test fails in WebKit (5.6% pixels kept), as already recorded in STATUS. Unrelated to OCR.

## Exact diff of shared files
```diff
diff --git a/src/components/LucideIcon.jsx b/src/components/LucideIcon.jsx
index 3fa9445..b8ce788 100644
--- a/src/components/LucideIcon.jsx
+++ b/src/components/LucideIcon.jsx
@@ -5,6 +5,7 @@ import {
   Share2, Link, Check, ThumbsUp, ThumbsDown, MessageSquare, X, Send, Mail, ArrowRight,
   Shield, ShieldCheck, Sparkles, MapPinOff, EyeOff, QrCode, Film, Image, Clapperboard, Scissors, Smartphone, Combine, Split, LayoutGrid, Type, ImagePlus, Highlighter, Eraser, Download, ListOrdered, Stamp, Lock, LockOpen, ImageMinus, Scaling, RefreshCw,
   KeyRound, FileLock, ScanEye, SquareDashed,
+  ScanText,
 } from "lucide-react";
 
 const ICONS = {
@@ -18,6 +19,7 @@ const ICONS = {
   combine: Combine, split: Split, "layout-grid": LayoutGrid,
   type: Type, "image-plus": ImagePlus, highlighter: Highlighter, eraser: Eraser, download: Download, "list-ordered": ListOrdered, stamp: Stamp, lock: Lock, "lock-open": LockOpen,
   "image-minus": ImageMinus, scaling: Scaling, refresh: RefreshCw,
+  "scan-text": ScanText,
 };
 
 /** @param {{ name: string, size?: number, strokeWidth?: number, className?: string }} props */
diff --git a/src/tools.js b/src/tools.js
index 8913a5e..8491e2a 100644
--- a/src/tools.js
+++ b/src/tools.js
@@ -666,7 +666,7 @@ export const ALL_TOOLS = [
   },
   {
     slug: "screenshot-scrubber", category: "privacy", status: "live",
-    related: ["remove-photo-metadata", "text-scrubber", "pdf-scrubber"],
+    related: ["remove-photo-metadata", "text-scrubber", "pdf-scrubber", "image-to-text"],
     icon: "scan-eye",
     name: "Screenshot scrubber",
     title: "Hide Personal Info in Screenshots Free",
@@ -841,6 +841,41 @@ export const ALL_TOOLS = [
       ["Why is AVIF missing?", "Some browsers can't save AVIF yet. If yours can't, the option is hidden."],
     ],
   },
+  {
+    slug: "image-to-text", category: "image", status: "live", icon: "scan-text",
+    name: "Image to text", navName: "Image to text",
+    h1: "Image to text (OCR)",
+    title: "Image to Text (OCR): Copy Text from a Photo",
+    description: "Copy the text out of a photo, screenshot or scan. OCR runs on your device, shows words it is unsure of, and saves a TXT. Free, no upload, no sign up.",
+    related: ["screenshot-scrubber", "pdf-to-images", "compress-image", "text-scrubber"],
+    blurb: "Copy the text out of a photo, screenshot or scan. Unsure words are highlighted.",
+    promise: "Drop, paste or snap a picture of text and copy it out. Words it's unsure of are highlighted, so you know what to check.",
+    tag: "New",
+    keywords: ["image to text", "extract text from image", "ocr online", "photo to text", "screenshot to text", "jpg to text", "copy text from picture"],
+    features: ["Reads text on your device, nothing uploaded", "Paste, drop, choose or take a photo", "Several pictures at once, read one after another", "Words it's unsure of are highlighted and listed", "Edit, copy, or download as TXT", "English, Hindi and Malayalam"],
+    steps: [
+      "Paste a screenshot, drop images, or take a photo with your camera.",
+      "Pick the language of the text. The language file downloads once, from this site.",
+      "Wait while it reads the text on your device. Words it's unsure of are highlighted.",
+      "Fix any highlighted words, then copy the text or download a TXT.",
+    ],
+    limits: [
+      "Handwriting is mostly not recognised. It's built for printed and on-screen text.",
+      "Small, blurry, curved, low-contrast or stylised text gets misread. Check the highlighted words.",
+      "Tables and columns come out as plain lines of text, without the layout.",
+      "Languages: English, Hindi and Malayalam. Text in other languages comes out as nonsense.",
+      "It reads images, not PDFs. Turn PDF pages into images first with PDF to images.",
+    ],
+    faq: [
+      ["How do I copy text from a picture?", "Drop or paste the picture here, wait a few seconds, then press Copy. Check the highlighted words first."],
+      ["Is my image uploaded?", "No. The text reader runs in your browser. Neither the image nor the text it finds leaves your device."],
+      ["Can it read handwriting?", "Not reliably. It's built for printed and on-screen text. Neat block capitals sometimes work."],
+      ["Why are some words highlighted?", "The reader is less sure about those words. They're often right, but check them against the picture."],
+      ["Which languages does it read?", "English, Hindi and Malayalam. Each language downloads once from this site, the first time you choose it."],
+      ["Can I do several images at once?", "Yes. Drop them together and they're read one after another. Copy each one's text, or download it all as one TXT with each file's name as a heading."],
+      ["Can I hide text in a screenshot instead?", "Yes. The Screenshot scrubber uses the same on-device reader to find personal details and cover them before you share."],
+    ],
+  },
   // Coming soon: listed for later sessions, never rendered or listed.
   { slug: "video-to-gif", category: "video", status: "coming-soon", icon: "film", name: "Video to GIF" },
   { slug: "trim-video", category: "video", status: "coming-soon", icon: "scissors", name: "Trim video" },
diff --git a/tests/unit/image-core.test.js b/tests/unit/image-core.test.js
index 9cd7131..eefe344 100644
--- a/tests/unit/image-core.test.js
+++ b/tests/unit/image-core.test.js
@@ -45,7 +45,7 @@ describe("Picmend brand", () => {
     expect(picmendTitle("X")).toBe("X · Picmend");
   });
   it("image category is live with the editor, 4 tools and heic short URL", () => {
-    expect(getCategory("image").tools.map((t) => t.slug)).toEqual(["image-editor", "remove-background", "compress-image", "resize-image", "convert-image"]);
+    expect(getCategory("image").tools.map((t) => t.slug)).toEqual(["image-editor", "remove-background", "compress-image", "resize-image", "convert-image", "image-to-text"]);
     // /tools/image/heic-to-jpg is now a landing page (src/picmendVariants.js); the short URL points at it.
     expect(REDIRECTS).toContainEqual({ from: "/heic-to-jpg", to: "/tools/image/heic-to-jpg" });
     expect(REDIRECTS.some((r) => r.from === "/tools/image/heic-to-jpg")).toBe(false);
```
