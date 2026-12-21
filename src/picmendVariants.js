// Picmend landing pages for specific searches ("heic to jpg", "compress image to 100kb", ...).
// Each one reuses a parent tool component with a preset, plus its own copy, FAQ and links.
// Routes: src/pages/tools/image/<slug>.astro -> <ToolLayout variant="<slug>">. Sitemap picks them up automatically.
// `title` gets " · Picmend" appended by Base.astro (src/picmend.js), so keep it under ~50 characters here.
import { SITE } from "./site.js";
import { getTool, getCategory, breadcrumbLd, faqLd } from "./tools.js";

/**
 * @typedef {{ slug: string, tool: string, name: string, title: string, description: string, h1: string, sub: string,
 *   intro: string[], steps: string[], faq: [string, string][], siblings: string[], article?: string, keywords: string[],
 *   preset: Record<string, any>, sources?: { title: string, url: string }[] }} Variant
 */

/** @type {Variant[]} */
export const VARIANTS = [
  {
    slug: "heic-to-jpg", tool: "convert-image", name: "HEIC to JPG",
    title: "HEIC to JPG converter, free, no upload",
    description: "Convert iPhone HEIC photos to JPG in your browser. Batch convert a whole album and download a ZIP. Free, no upload, no sign up, full resolution kept.",
    h1: "HEIC to JPG converter",
    sub: "Turn iPhone photos into JPGs that open on any computer, website or form. Your photos stay on your device.",
    intro: [
      "iPhones and many newer Android phones save photos as HEIC (also called HEIF). It keeps files roughly half the size of a JPG, but plenty of Windows apps, older software and upload forms refuse to open it. Converting to JPG fixes that in one step.",
      "Drop your HEIC files below and they come out as JPGs at the same width and height. You can drop one photo or a few hundred, then download them one by one or as a single ZIP. The conversion runs inside your browser. In Safari it uses the built-in HEIC support, and in other browsers it loads a small decoder, so the photos themselves are never sent to a server.",
      "The default quality is 92%, which looks the same as the original to the eye. Move the slider down if you also want smaller files.",
    ],
    steps: ["Drop your .heic or .heif photos on the page, or choose them from Files or Photos.", "Leave the format on JPG. Lower the quality slider only if you need smaller files.", "Download each JPG, or press Download all for a ZIP."],
    faq: [
      ["Why won't my HEIC photo open on Windows?", "Windows needs an extra extension from the Microsoft Store to read HEIC, and many websites can't read it at all. A JPG copy opens everywhere."],
      ["Can I convert lots of HEIC photos at once?", "Yes. Drop as many as you like. They are converted two at a time and you can download everything as one ZIP."],
      ["Does converting HEIC to JPG lose quality?", "Very little. JPG is a lossy format, but at the default 92% quality you won't see a difference. The width and height stay the same."],
      ["Are my iPhone photos uploaded?", "No. The conversion runs in your browser, so the photos never leave your phone or computer."],
      ["Does the JPG keep the photo's location?", "No. The JPG is a fresh image, so GPS location and camera details from the HEIC file are not copied across."],
    ],
    siblings: ["webp-to-jpg", "png-to-jpg", "compress-image-to-100kb"],
    article: "convert-heic-to-jpg",
    keywords: ["heic to jpg", "convert heic to jpg", "heic to jpg converter", "heic to jpeg", "iphone photo to jpg"],
    preset: { format: "image/jpeg" },
  },
  {
    slug: "webp-to-jpg", tool: "convert-image", name: "WebP to JPG",
    title: "WebP to JPG converter, free, no upload",
    description: "Convert WebP images to JPG in your browser so they open in any app or upload form. Batch convert with ZIP download. Free, no upload, no sign up.",
    h1: "WebP to JPG converter",
    sub: "Saved an image from a website and it's a .webp? Turn it into a JPG that every app understands.",
    intro: [
      "WebP is the format many websites use to load images quickly. That's great in a browser, but when you save one and try to open it in an older photo app, attach it to a form or print it, you often hit a wall. JPG is the safe, universal choice.",
      "Drop your .webp files below and they are re-saved as JPGs at the same pixel size. If a WebP has a transparent background, the transparent parts become white, because JPG can't store transparency. If you need to keep the see-through areas, switch the format to PNG instead.",
      "Everything happens on your device. The images are decoded and re-encoded by your own browser, so nothing is uploaded, and there's no limit on how many you convert.",
    ],
    steps: ["Drop one or more .webp images on the page.", "Keep JPG selected, or pick PNG if you need transparency.", "Download the JPGs one by one or as a ZIP."],
    faq: [
      ["Why do websites use WebP?", "WebP files are usually smaller than JPG or PNG at similar quality, so pages load faster. Every modern browser shows them, but some desktop apps and upload forms still don't accept them."],
      ["What happens to a transparent WebP?", "JPG has no transparency, so transparent areas are filled with white. Choose PNG as the output if you want to keep them see-through."],
      ["Is WebP to JPG lossless?", "Not quite, because JPG compresses the image again. At the default 92% quality the difference is very hard to see."],
      ["Can I convert animated WebP?", "Only the first frame is converted. Animated WebP files become a single still JPG."],
    ],
    siblings: ["heic-to-jpg", "png-to-jpg", "compress-image-to-50kb"],
    article: "convert-heic-to-jpg",
    keywords: ["webp to jpg", "convert webp to jpg", "webp to jpeg", "webp converter", "save webp as jpg"],
    preset: { format: "image/jpeg" },
  },
  {
    slug: "png-to-jpg", tool: "convert-image", name: "PNG to JPG",
    title: "PNG to JPG converter, free, no upload",
    description: "Convert PNG to JPG in your browser and make big screenshots and photos much smaller. Choose the quality, batch convert, download a ZIP. No upload.",
    h1: "PNG to JPG converter",
    sub: "Shrink big PNG screenshots and photos by saving them as JPG. Pick the quality, convert a batch, done.",
    intro: [
      "PNG is lossless, which is perfect for logos and sharp graphics but wasteful for photos. A phone photo saved as PNG can easily be several times bigger than the same photo as a JPG. If an email bounces or a form says the file is too big, converting to JPG is often all you need.",
      "Drop your PNGs below and pick a quality. Around 80 to 92% keeps photos looking the same while cutting the size a lot. Any transparent areas are filled with white, since JPG can't store transparency.",
      "For screenshots full of text, keep the quality high, because JPG can blur sharp edges at low settings. Your images are converted on your own device and never uploaded.",
    ],
    steps: ["Drop your PNG files on the page.", "Check that JPG is selected and set the quality (92% is a good start).", "Download the JPGs, or all of them as a ZIP."],
    faq: [
      ["Will PNG to JPG make my file smaller?", "For photos, usually a lot smaller. For simple graphics with flat colours, a PNG can already be small, and JPG may not help much."],
      ["What happens to the transparent background?", "It becomes white. If you need transparency, keep the PNG, or try WebP, which supports it and is still small."],
      ["Which quality should I pick?", "92% looks identical to most people. Drop to 75 to 80% for smaller files. Go lower only for photos, not for screenshots with text."],
      ["Do I need to sign up?", "No. There's no account, no watermark and no limit."],
    ],
    siblings: ["webp-to-jpg", "heic-to-jpg", "compress-image-to-100kb"],
    article: "convert-heic-to-jpg",
    keywords: ["png to jpg", "convert png to jpg", "png to jpeg", "png to jpg converter"],
    preset: { format: "image/jpeg" },
  },
  {
    slug: "compress-image-to-100kb", tool: "compress-image", name: "Compress to 100 KB",
    title: "Compress image to 100 KB online, free",
    description: "Compress a photo to under 100 KB for job portals, exam forms and email. Set the target, drop the image, download. Runs in your browser, nothing uploaded.",
    h1: "Compress an image to 100 KB",
    sub: "The target is already set to 100 KB. Drop a photo and download a JPG that fits the limit.",
    intro: [
      "100 KB is one of the most common upload limits on application portals, council and university forms, and recruitment sites. A photo straight from a phone camera is usually 2 to 5 MB, so it needs to shrink by 95% or more.",
      "This page starts with the target set to 100 KB. When you drop a photo, Picmend tries a range of JPG quality levels and keeps the best-looking one that fits under the limit. If even the lowest sensible quality is too big, it reduces the width and height step by step until the file fits. You see the final size next to each photo before you download.",
      "Because it runs in your browser, nothing is uploaded, and location data from your camera is dropped from the new file.",
    ],
    steps: ["Drop your photo. The target is already 100 KB.", "Check the new size next to the photo. It should read under 100 KB.", "Download it, or download a ZIP if you dropped several."],
    faq: [
      ["How do I get a photo under 100 KB?", "Drop it on this page. The target is preset to 100 KB, and the tool lowers quality, then size, until the file fits."],
      ["Will my photo look blurry at 100 KB?", "A normal photo usually still looks fine on screen at 100 KB. If it looks soft, set Max side to 1280 or 1024 px yourself. A smaller image at higher quality often looks sharper than a big one squeezed hard."],
      ["Why does the form say my file is still too big?", "Some forms count 1 KB as 1,000 bytes rather than 1,024. Type 95 in the KB box to leave a small margin."],
      ["Can I keep it as PNG?", "You can, but PNG has no quality setting, so only the dimensions shrink. JPG almost always gets a photo to 100 KB with better results."],
      ["Can I compress several photos to 100 KB at once?", "Yes. Drop them all, and each one is compressed to under 100 KB. Download them as a ZIP."],
    ],
    siblings: ["compress-image-to-50kb", "compress-image-to-20kb", "passport-photo-size"],
    article: "compress-image-to-100kb",
    keywords: ["compress image to 100kb", "reduce image size to 100kb", "photo under 100kb", "compress jpg to 100kb"],
    preset: { kb: 100 },
  },
  {
    slug: "compress-image-to-50kb", tool: "compress-image", name: "Compress to 50 KB",
    title: "Compress image to 50 KB online, free",
    description: "Make a photo or scanned document smaller than 50 KB for exam and job application forms. Target is preset, runs in your browser, nothing is uploaded.",
    h1: "Compress an image to 50 KB",
    sub: "Preset to 50 KB for exam, job and visa forms. Drop a photo or a scanned document and download a file that fits.",
    intro: [
      "Forms that ask for a 50 KB limit are usually after a small photo or a scanned signature, ID card or certificate. At that size the image has to be quite small, so the trick is getting the balance right between pixel size and quality.",
      "This page is preset to 50 KB. Picmend searches for the highest JPG quality that fits. If that's not enough, it scales the image down a little at a time until it does. A typical phone photo ends up around 800 to 1000 pixels wide, which is still clear on screen.",
      "For scanned documents, crop away blank margins first in the image editor, so the space goes on the text rather than on empty paper. Everything runs on your device and nothing is uploaded.",
    ],
    steps: ["Drop a photo or scanned page. The target is 50 KB.", "Check the size and the preview. If text looks soft, crop the margins in the editor first and try again.", "Download the compressed file."],
    faq: [
      ["What can I fit in 50 KB?", "A clear head-and-shoulders photo, a signature or a single scanned page as a JPG, usually at around 600 to 1000 pixels wide."],
      ["My scanned document is unreadable at 50 KB. What can I do?", "Crop the blank borders first, then compress. If it's still hard to read, try the Mono filter in the image editor, which often keeps text crisper at small sizes."],
      ["Does it work for signatures?", "Yes. A signature on white paper compresses very well, often far below 50 KB."],
      ["Is there a file size limit for what I drop?", "No fixed limit. Very large photos just take a few more seconds."],
    ],
    siblings: ["compress-image-to-100kb", "compress-image-to-20kb", "crop-image"],
    article: "compress-image-to-100kb",
    keywords: ["compress image to 50kb", "reduce photo size to 50kb", "image under 50kb", "compress jpg to 50kb"],
    preset: { kb: 50 },
  },
  {
    slug: "compress-image-to-20kb", tool: "compress-image", name: "Compress to 20 KB",
    title: "Compress image to 20 KB online, free",
    description: "Shrink a photo or signature to under 20 KB for strict online forms. The tool lowers quality, then size, until it fits. Free, in your browser, no upload.",
    h1: "Compress an image to 20 KB",
    sub: "For the strictest forms: photo and signature uploads capped at 20 KB. Preset and ready.",
    intro: [
      "Some government and exam portals cap photo or signature uploads at 20 KB, and occasionally ask for a minimum size too, such as 10 KB. That's tiny: about 1% of a normal phone photo. Getting there means making the image small in pixels as well as compressing it hard.",
      "This page starts at 20 KB. Picmend first lowers the JPG quality, then reduces the width and height until the file fits, and shows the final size and dimensions next to each image. For a passport-style photo, the result is usually a few hundred pixels wide, which is what these portals expect anyway.",
      "If the form also gives exact pixel dimensions, resize to those first, then compress. Everything is processed on your device, so your photo and signature are never uploaded.",
    ],
    steps: ["If the form gives pixel dimensions, resize to them first.", "Drop the photo or signature here. The target is 20 KB.", "Check the size, then download."],
    faq: [
      ["Can every photo get under 20 KB?", "Almost always, because the tool keeps shrinking the dimensions until it fits. The trade-off is a smaller picture."],
      ["The form says my file must be between 10 KB and 20 KB. Will this work?", "Usually, yes. Check the size shown after compression. If it falls under 10 KB, type a higher target such as 18 in the KB box."],
      ["What format should I use for 20 KB?", "JPG. PNG can't reduce quality, so it rarely reaches 20 KB for a photo."],
      ["Is my signature uploaded anywhere?", "No. Compression happens in your browser and nothing leaves your device."],
    ],
    siblings: ["compress-image-to-50kb", "compress-image-to-100kb", "passport-photo-size"],
    article: "compress-image-to-100kb",
    keywords: ["compress image to 20kb", "photo under 20kb", "signature 20kb", "reduce image size to 20kb"],
    preset: { kb: 20 },
  },
  {
    slug: "passport-photo-size", tool: "resize-image", name: "UK passport photo size",
    title: "UK passport photo size: resize your photo free",
    description: "Resize a photo to the UK printed passport size, 35 mm by 45 mm, or check it meets the digital rules. Free, private, in your browser. Always check gov.uk.",
    h1: "UK passport photo size",
    sub: "Crop a photo to 35 × 45 mm for printing, at 827 × 1063 pixels. Read the rules for online applications below.",
    intro: [
      "The UK has two sets of rules. For a paper application you need two identical printed photos that measure 45 mm high by 35 mm wide. For an online application you need a digital photo that is at least 600 pixels wide and 750 pixels tall, and between 50 KB and 10 MB.",
      "This page is preset to the printed size: 827 × 1063 pixels, which is 35 × 45 mm at 600 dpi. Drop your photo, move the crop so your head is centred, and download a JPG ready to print. For online applications, GOV.UK says not to crop a photo taken on your own device, because their service crops it for you. Just make sure it's big enough and in focus.",
      "GOV.UK is the authority on these rules and they can change. Check the official page before you apply. Your photo is processed in your browser and never uploaded.",
    ],
    steps: ["Drop a recent photo taken against a plain, light background.", "The size is preset to 827 × 1063 px (35 × 45 mm). Choose Crop so the photo fills the frame.", "Download the JPG and print it at 35 × 45 mm, or use the original for an online application."],
    faq: [
      ["What size is a UK passport photo?", "Printed photos must be 45 mm high by 35 mm wide. Digital photos for online applications must be at least 600 pixels wide and 750 pixels tall, and between 50 KB and 10 MB."],
      ["Should I crop my photo for an online passport application?", "GOV.UK says not to crop a photo taken on your own device, because it will be cropped for you. Include your head, shoulders and upper body."],
      ["How big should my head be in a printed photo?", "From the crown of your head to your chin should be between 29 mm and 34 mm high, according to GOV.UK."],
      ["Can I edit the photo, for example to smooth skin?", "No. GOV.UK says the photo must be unaltered by computer software. Resizing and cropping a printed copy is fine, but don't retouch or filter it."],
      ["Is this an official passport photo service?", "No. It's a free resizer. GOV.UK is the authority on the rules, so always check its passport photo page before you apply."],
    ],
    siblings: ["instagram-image-size", "compress-image-to-100kb", "white-background"],
    article: "uk-passport-photo-size",
    keywords: ["uk passport photo size", "passport photo size", "35x45mm photo", "resize photo for passport"],
    preset: { preset: "passport-uk" },
    sources: [{ title: "GOV.UK: Get a passport photo", url: "https://www.gov.uk/photos-for-passports" }],
  },
  {
    slug: "instagram-image-size", tool: "resize-image", name: "Instagram image size",
    title: "Instagram image size: post, story, reel",
    description: "Resize photos for Instagram posts (1080 × 1350 or 1080 × 1080) and stories or reels (1080 × 1920). Crop or pad without stretching. Free, no upload.",
    h1: "Resize an image for Instagram",
    sub: "Presets for posts (1080 × 1080, 1080 × 1350) and stories and reels (1080 × 1920). Crop to fill or pad with a colour.",
    intro: [
      "Instagram stores feed photos up to 1080 pixels wide. Its Help Center says photos keep their original resolution when the shape is between 1.91:1 (wide) and 3:4 (tall). Anything outside that range is cropped by the app, sometimes cutting off a head or a caption.",
      "Pick a preset below and drop your photos. Square posts are 1080 × 1080, portrait posts are 1080 × 1350 (4:5), and stories and reels are 1080 × 1920 (9:16). Choose Crop to fill the frame and trim the edges, or Pad to keep the whole photo and add a coloured border. Pad is handy for a wide group photo you want in a story without losing anyone.",
      "You can resize a whole carousel at once and download a ZIP. Photos are resized on your device and never uploaded.",
    ],
    steps: ["Pick a preset: Instagram post, Instagram portrait or Story / Reel.", "Drop your photos and choose Crop (fill the frame) or Pad (keep everything, add a border).", "Download them, or download a ZIP for a carousel."],
    faq: [
      ["What size should an Instagram post be?", "1080 pixels wide. Use 1080 × 1080 for square or 1080 × 1350 for portrait (4:5). Instagram's Help Center supports shapes from 1.91:1 to 3:4."],
      ["What size is an Instagram story or reel?", "1080 × 1920 pixels, a 9:16 shape that fills a phone screen."],
      ["Why does Instagram crop my photo?", "If the shape is outside the supported range, the app crops it to fit. Resize to a supported shape first, or use Pad to keep the whole photo."],
      ["Will uploading a bigger photo look sharper?", "No. Instagram scales wider photos down to 1080 pixels, so 1080 wide is enough."],
    ],
    siblings: ["youtube-thumbnail-size", "add-text-to-photo", "crop-image"],
    article: "social-media-image-sizes",
    keywords: ["instagram image size", "resize image for instagram", "instagram post size", "instagram story size", "1080x1350"],
    preset: { preset: "ig-portrait", only: ["ig-square", "ig-portrait", "story"] },
    sources: [{ title: "Instagram Help Center: image resolution of photos you share", url: "https://help.instagram.com/1631821640426723" }],
  },
  {
    slug: "youtube-thumbnail-size", tool: "resize-image", name: "YouTube thumbnail size",
    title: "YouTube thumbnail size: 1280×720, free",
    description: "Resize any image to a 1280 × 720 YouTube thumbnail with the right 16:9 shape. Crop or pad, save as JPG or PNG. Free, runs in your browser, no upload.",
    h1: "YouTube thumbnail size: 1280 × 720",
    sub: "Preset to 1280 × 720 (16:9). Drop a screenshot or photo and get a thumbnail that isn't stretched or squashed.",
    intro: [
      "YouTube recommends a 16:9 shape for video thumbnails, uploaded as JPG or PNG, with a minimum width of 640 pixels. 1280 × 720 is the long-standing popular choice: big enough to look sharp, small enough to upload quickly. YouTube's own help page currently suggests going as large as 3840 × 2160 if you have it.",
      "This page is preset to 1280 × 720. Drop a still from your video, a screenshot or a photo, and choose Crop to fill the frame or Pad to keep everything with a coloured border. Then add a title in the image editor if you want one.",
      "For Shorts, YouTube suggests a 9:16 thumbnail instead. Choose the Story / Reel preset (1080 × 1920) for that. Your image is resized on your device and never uploaded.",
    ],
    steps: ["Drop a screenshot, video still or photo. The size is set to 1280 × 720.", "Choose Crop to fill the frame, or Pad to keep the whole image.", "Download, then upload it in YouTube Studio under Thumbnail."],
    faq: [
      ["What size is a YouTube thumbnail?", "Use a 16:9 image at least 640 pixels wide. 1280 × 720 is the common choice. YouTube's help page recommends up to 3840 × 2160 for the sharpest result."],
      ["What format should a YouTube thumbnail be?", "JPG or PNG, according to YouTube's help page. JPG keeps the file small for photos."],
      ["What about Shorts thumbnails?", "YouTube recommends a 9:16 shape for Shorts. Use the Story / Reel preset, 1080 × 1920."],
      ["Why can't I upload a custom thumbnail at all?", "YouTube only allows custom thumbnails on verified accounts. Verify your account in YouTube Studio first."],
    ],
    siblings: ["instagram-image-size", "add-text-to-photo", "blur-face"],
    article: "social-media-image-sizes",
    keywords: ["youtube thumbnail size", "1280x720", "resize youtube thumbnail", "youtube thumbnail maker size"],
    preset: { preset: "yt" },
    sources: [{ title: "YouTube Help: Add customised thumbnails", url: "https://support.google.com/youtube/answer/72431?hl=en-GB" }],
  },
  {
    slug: "crop-image", tool: "image-editor", name: "Crop image",
    title: "Crop image online, free, no upload",
    description: "Crop a photo in your browser: drag the frame, pick a ratio like 1:1, 4:5 or 16:9, straighten and rotate. Save as JPG, PNG or WebP. Free, nothing uploaded.",
    h1: "Crop an image online",
    sub: "Open a photo and the crop tool is ready. Drag the frame, pick a ratio, straighten, save.",
    intro: [
      "Cropping is the quickest way to improve a photo: cut out a stranger in the background, tighten a portrait, or fit a picture to a square or widescreen frame. This page opens the Picmend editor with the crop tool already selected, so you can start straight away.",
      "Drag the corners of the frame, or pick a preset ratio such as square, 4:5 or 16:9 to lock the shape. The straighten slider fixes a wonky horizon, and rotate and flip buttons sit right next to it. When you're happy, press Save and choose JPG, PNG, WebP or AVIF where your browser supports it.",
      "The whole editor runs in your browser, so your photo is never uploaded. Your work is saved on this device as you go, so closing the tab by mistake doesn't lose it.",
    ],
    steps: ["Drop, paste or choose a photo. The crop tool opens automatically.", "Drag the frame or tap a ratio. Use the straighten slider if the horizon is tilted.", "Press Save, pick a format and download."],
    faq: [
      ["How do I crop a photo to a square?", "Choose the 1:1 ratio in the crop panel, drag the frame to the part you want, and save."],
      ["Does cropping reduce quality?", "No. Cropping only removes pixels from the edges. The pixels you keep are untouched until you save, and you can save as PNG for no compression at all."],
      ["Can I undo a crop?", "Yes. Every step can be undone, even after you've moved on to other tools."],
      ["Can I crop to an exact pixel size?", "The crop tool works in ratios. For exact pixel sizes, such as 1080 × 1350, use Resize image and choose Crop."],
    ],
    siblings: ["instagram-image-size", "blur-face", "remove-object-from-photo"],
    article: "remove-background-from-photo-free",
    keywords: ["crop image", "crop photo online", "crop picture", "crop image free", "crop image to square"],
    preset: { tool: "crop" },
  },
  {
    slug: "blur-face", tool: "image-editor", name: "Blur faces",
    title: "Blur faces in a photo automatically, free",
    description: "Find and blur every face in a photo with AI that runs on your device, then hide number plates and names with a box. Blur, pixelate or solid. No upload.",
    h1: "Blur faces in a photo automatically",
    sub: "Open a photo with the blur tool ready. Press Hide faces automatically, then box over plates, names or anything it missed.",
    intro: [
      "Before you post a photo of a school event, a street or a car, it's worth hiding the things that identify people: children's faces, number plates, house numbers, names on lanyards, or the barcode on a ticket. This page opens the Picmend editor with the blur tool already selected.",
      "Press Hide faces automatically and the AI finds the faces in your photo and puts a blur box over each one. Every box can be moved, resized or deleted, and you can switch between blur, pixelate and a solid box. Small, side-on or covered faces can be missed, so always check the whole picture.",
      "For number plates, addresses, names and codes, drag a box over them yourself. The solid box is the safest choice for text, because it leaves nothing behind to recover.",
      "The face finder runs on your device. The first time, your browser downloads it once and keeps it. The original, unblurred photo never leaves your device, and saved images don't include GPS location or camera details.",
    ],
    steps: ["Drop or choose a photo. The blur tool opens automatically.", "Press Hide faces automatically. The first time, the face finder downloads once. Each face gets its own blur box.", "Drag a box over any face it missed and over number plates or names, then press Save and download."],
    faq: [
      ["Can I blur faces automatically?", "Yes. Press Hide faces automatically in the blur tool, or Find and blur faces in the Faces tool. It adds a blur box over each face it finds. Small or side-on faces can be missed, so check the photo and draw a box over any it skipped."],
      ["Is my photo uploaded to find the faces?", "No. The face finder runs in your browser on your own device. Only the AI model is downloaded, once, and your photo stays with you."],
      ["Which is safest: blur, pixelate or a solid box?", "A solid box. Light blur and large-block pixelation on text can sometimes be partly reversed. For faces, a strong blur or pixelation is usually enough."],
      ["Does it keep the photo's location?", "No. The saved image doesn't include GPS location or camera details."],
      ["Can someone undo the blur on my saved photo?", "No. The blur is baked into the pixels of the saved image. Only you can undo it, inside the editor, before saving."],
    ],
    siblings: ["remove-object-from-photo", "crop-image", "add-text-to-photo"],
    article: "blur-faces-in-photo",
    keywords: ["blur face in photo", "blur faces automatically", "blur number plate", "pixelate face", "hide face in photo", "blur part of image"],
    preset: { tool: "redact" },
  },
  {
    slug: "add-text-to-photo", tool: "image-editor", name: "Add text to photo",
    title: "Add text to a photo online, free",
    description: "Add text, captions and labels to a photo in your browser. Pick a font, size and colour, add an outline or background, and save. Free, no upload, no watermark.",
    h1: "Add text to a photo",
    sub: "Open a photo with the text tool ready. Click to type, then pick a font, colour and size.",
    intro: [
      "Adding a caption, a price, a date or a quick label is one of the most common photo edits, and it shouldn't need a design app or an account. This page opens the Picmend editor with the text tool already selected.",
      "Click on the photo and start typing. You can change the font, size, colour and alignment, and add an outline or background so the text stays readable on a busy picture. Drag the text to move it, drag a corner to resize it, and add as many text boxes as you like. Arrows and shapes are one click away if you want to point at something.",
      "There's no watermark and nothing to install. The editor runs in your browser, so your photo is never uploaded, and your edits are kept on this device until you start a new photo.",
    ],
    steps: ["Drop or choose a photo. The text tool opens automatically.", "Click where you want the text and type. Pick a font, colour and size, and add an outline if it's hard to read.", "Drag it into place, then press Save and download."],
    faq: [
      ["Can I add text without a watermark?", "Yes. Picmend never adds a watermark."],
      ["How do I make text readable on a busy photo?", "Add an outline or a background box behind the text, or pick a colour with strong contrast, such as white text with a dark outline."],
      ["Can I edit the text after I've added it?", "Yes, until you save. Click the text to select it and change the words, font or colour. After saving, the text becomes part of the image."],
      ["Can I make a YouTube thumbnail with text?", "Yes. Resize your image to 1280 × 720 first, then open it here and add your title."],
    ],
    siblings: ["youtube-thumbnail-size", "crop-image", "blur-face"],
    article: "social-media-image-sizes",
    keywords: ["add text to photo", "add text to image", "write on photo", "caption photo online", "text on picture"],
    preset: { tool: "text" },
  },
  {
    slug: "remove-object-from-photo", tool: "image-editor", name: "Remove object from photo",
    title: "Remove objects from a photo, free, no upload",
    description: "Paint over a person, wire or blemish and AI fills the gap with what should be behind it. Runs on your device, so your photo is never uploaded. Free, no sign up.",
    h1: "Remove an object from a photo",
    sub: "Open a photo with the eraser ready. Paint over what you want gone, press Erase, and the gap is filled in.",
    intro: [
      "A stranger in the background, a bin, a power line or a spot on someone's chin can spoil an otherwise good photo. This page opens the Picmend editor with the eraser already selected, so you can paint it out straight away.",
      "Paint over the thing you want gone, a little past its edges, then press Erase. The AI looks at the pixels around it and fills the gap with what should be behind it. Only the area you painted changes. If the first try isn't quite right, undo it and paint a slightly bigger area, or erase it in two smaller parts.",
      "It works best on small and medium objects against a fairly plain or repeating background, such as sky, grass, a wall or sand. Large areas, or objects in front of detailed things like faces and text, can come out smudged.",
      "The AI runs on your own device. The first time, your browser downloads the model once (about 27 MB) and keeps it, so later edits start quickly. Your photo is never uploaded, there's no watermark, and you can undo an erase like any other edit.",
    ],
    steps: ["Drop or choose a photo. The eraser opens automatically.", "Set the brush size and paint over the object, a little past its edges.", "Press Erase. The first time, the AI model downloads once. Check the result, then press Save and download."],
    faq: [
      ["What can I remove from a photo?", "People in the background, cars, bins, wires, signs, stray hairs, spots and small marks. It works best on small and medium objects. Large areas can look smudged."],
      ["Is my photo uploaded?", "No. The AI runs in your browser on your own device. Only the AI model and its runtime are downloaded, once, and kept for next time."],
      ["Why does the filled area look blurry?", "The AI guesses what was behind the object from the pixels around it. On busy or detailed backgrounds the guess can be soft. Paint a little past the edges, or erase a big object in smaller parts."],
      ["Can I undo an erase?", "Yes. Each erase is a normal step you can undo, and your edited photo is kept on this device if you close the tab."],
      ["Does it add a watermark?", "No. Picmend never adds a watermark, and the saved image doesn't include GPS location or camera details."],
    ],
    siblings: ["blur-face", "upscale-image", "crop-image"],
    article: "remove-object-from-photo-free",
    keywords: ["remove object from photo", "magic eraser", "remove person from photo", "erase object from image", "remove unwanted objects from photo free"],
    preset: { tool: "eraser" },
  },
  {
    slug: "upscale-image", tool: "image-editor", name: "Upscale image",
    title: "Upscale an image 2x online, free, no upload",
    description: "Double the width and height of a small or soft photo with AI that runs in your browser. For photos up to 2048 px. Free, no watermark, nothing uploaded.",
    h1: "Upscale an image",
    sub: "Open a photo with Upscale ready. Press Upscale 2x to make it twice as wide and twice as tall.",
    intro: [
      "A small photo looks blocky when you print it or show it full screen. Upscaling makes it bigger and restores some of the sharpness that plain stretching loses. This page opens the Picmend editor with Upscale already selected.",
      "Press Upscale 2x and the AI doubles the width and height, so a 1000 × 750 photo becomes 2000 × 1500. It works on photos up to 2048 px on the longest side, so the result is at most 4096 px. It sharpens edges and textures, but it can't invent detail that was never there, and faces can come out a little smooth.",
      "The AI runs on your own device's processor. A small photo takes under a minute, and a large one can take several minutes. The editor shows an estimate before you start, and you can cancel at any time.",
      "The first time, your browser downloads the model once (about 8 MB) and keeps it. Your photo is never uploaded, and you can undo the upscale like any other edit.",
    ],
    steps: ["Drop or choose a photo up to 2048 px on the longest side. Upscale opens automatically.", "Press Upscale 2x. The first time, the AI model downloads once. Wait for it to finish, or cancel.", "Check the result, then press Save, pick a format and download."],
    faq: [
      ["How much bigger does it make my photo?", "Twice as wide and twice as tall, so four times as many pixels. A 1024 × 768 photo becomes 2048 × 1536."],
      ["Can it make a blurry photo sharp?", "Partly. It restores sharp edges and some texture, but it can't recover detail that was never captured. A badly out-of-focus photo will still look soft."],
      ["How long does it take?", "The AI runs on your processor. A small photo takes under a minute, and a large one, such as 1920 × 1389, can take about 6 minutes. The editor tells you roughly how long before you start, and you can cancel at any time."],
      ["Is there a size limit?", "Yes. It works on photos up to 2048 px on the longest side. For a bigger photo, make it smaller first with Resize image."],
      ["Is my photo uploaded?", "No. The AI runs in your browser on your own device. Only the AI model and its runtime are downloaded, once."],
    ],
    siblings: ["remove-object-from-photo", "crop-image", "compress-image-to-100kb"],
    article: "upscale-image-free",
    keywords: ["upscale image", "ai image upscaler", "increase image resolution", "enlarge photo", "upscale image free"],
    preset: { tool: "upscale" },
  },
  {
    slug: "white-background", tool: "remove-background", name: "White background",
    title: "Make a photo background white, free",
    description: "Make a photo's background pure white in one step. AI finds the subject on your device and fills the rest with white. Great for product photos. No upload.",
    h1: "Make a photo background white",
    sub: "Drop a photo and the background turns white. The AI runs on your device, so nothing is uploaded.",
    intro: [
      "A clean white background makes a product stand out, keeps an online shop looking consistent, and is often what marketplaces ask for in the main listing photo. Shooting against a perfect white backdrop is hard at home. Fixing it afterwards is easy.",
      "This page opens the background remover with a white fill already chosen. Drop a photo and the AI picks out the subject, whether that's a mug, a trainer or a person, and replaces everything else with pure white (#FFFFFF). You can compare before and after with the slider, pick a different colour, or switch to a transparent PNG.",
      "The AI model runs on your own device. The first time, your browser downloads it once and keeps it, so later photos are quick. Your photos are never uploaded, and there's no watermark.",
    ],
    steps: ["Drop a photo of your product or subject. The first run downloads the AI model once.", "Wait a few seconds. The background is replaced with white.", "Check the edges with the before and after slider, then download as JPG or PNG."],
    faq: [
      ["Is the background pure white?", "Yes, it's filled with #FFFFFF, which is the pure white most marketplaces ask for."],
      ["Does it work for people as well as products?", "Yes. It works on people, pets and objects with a clear subject. For ID or passport photos, check the official rules, because some don't allow edited backgrounds."],
      ["What about shadows under the product?", "The AI usually removes the shadow along with the background, so the product can look like it's floating. Shooting in soft, even light gives the most natural result."],
      ["Can I choose a different colour?", "Yes. Pick black, light grey or any colour with the colour picker, or choose Transparent for a PNG cut-out."],
      ["Is there a limit on how many photos I can do?", "No. It's free with no credits and no sign up."],
    ],
    siblings: ["remove-object-from-photo", "compress-image-to-100kb", "crop-image"],
    article: "white-background-product-photo",
    keywords: ["white background", "make background white", "white background photo", "product photo white background", "change background to white"],
    preset: { bg: { type: "color", color: "#ffffff" } },
  },
];

/** @param {string} slug */
export const getVariant = (slug) => {
  const v = VARIANTS.find((x) => x.slug === slug);
  if (!v) throw new Error(`Unknown Picmend variant: ${slug}`);
  return v;
};
export const variantUrl = (/** @type {string} */ slug) => `/tools/image/${slug}`;
/** Variants that use a given tool, for "Popular presets" links on tool pages. */
export const variantsForTool = (/** @type {string} */ tool) => VARIANTS.filter((v) => v.tool === tool);
export const variantAbs = (/** @type {string} */ slug) => `${SITE.url}${variantUrl(slug)}`;

/**
 * Picmend guide articles per tool (first = main guide). Only articles that exist and aren't drafts are linked,
 * so this list can name articles before they're written.
 * @type {Record<string, string[]>}
 */
export const TOOL_GUIDES = {
  "image-editor": ["blur-faces-in-photo", "remove-object-from-photo-free", "upscale-image-free", "private-photo-editor-alternative", "best-free-image-editor", "remove-location-from-photos"],
  "remove-background": ["remove-background-from-photo-free", "white-background-product-photo", "remove-bg-alternative", "how-browser-ai-background-removal-works"],
  "compress-image": ["compress-image-to-100kb", "tinypng-alternative", "jpg-vs-png-vs-webp-vs-avif"],
  "resize-image": ["uk-passport-photo-size", "social-media-image-sizes", "compress-image-to-100kb"],
  "convert-image": ["convert-heic-to-jpg", "jpg-vs-png-vs-webp-vs-avif"],
};

// ---- SEO for variant pages (kept here, not in tools.js, to avoid a circular import) ----

/** Visible FAQ for a variant, plus a "free" answer. JSON-LD uses exactly this list. */
export const variantFaq = (/** @type {Variant} */ v) => [
  ...v.faq,
  [`Is ${v.name} on Picmend free?`, "Yes. It's free with no sign up, no watermark and no limit on how often you use it."],
];

/** @param {string} slug @returns {[string, string][]} */
export function variantCrumbs(slug) {
  const v = getVariant(slug);
  const t = getTool(v.tool);
  const c = getCategory(t.category);
  return [["Tools", "/tools"], [c.name, c.url], [t.name, t.url], [v.name, variantUrl(slug)]];
}

/** Props for <Base> on a variant page. The OG image reuses the parent tool's card. */
export function variantSeo(/** @type {string} */ slug) {
  const v = getVariant(slug);
  const t = getTool(v.tool);
  const url = variantAbs(slug);
  const image = `/og/tool-${t.slug}.png`;
  return {
    title: v.title,
    shareTitle: v.h1,
    description: v.description,
    image,
    imageAlt: `${v.h1}: ${v.sub}`,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: `Picmend ${v.name}`,
        url,
        description: v.description,
        image: new URL(image, SITE.url).href,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
        keywords: v.keywords.join(", "),
        author: { "@id": `${SITE.url}/#person` },
        publisher: { "@id": `${SITE.url}/#person` },
      },
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: v.h1,
        step: v.steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
      },
      breadcrumbLd([["Home", ""], ...variantCrumbs(slug)]),
      faqLd(variantFaq(v)),
    ],
  };
}

/**
 * Real before/after screenshots of each Picmend tool (public/picmend/shots, captured from the live tools with
 * Unsplash-licensed or public-domain Wikimedia Commons sample photos).
 * @type {Record<string, { src: string, w: number, h: number, alt: string }>}
 */
export const TOOL_SHOTS = {
  "remove-background": { src: "/picmend/shots/bg-portrait.webp", w: 912, h: 819, alt: "Portrait photo with the background removed, shown half before and half after as a transparent PNG" },
  "compress-image": { src: "/picmend/shots/compress.webp", w: 912, h: 480, alt: "Three photos compressed to under 100 KB each, from 878 KB, 431 KB and 144 KB" },
  "resize-image": { src: "/picmend/shots/resize.webp", w: 912, h: 404, alt: "Two photos resized to the Instagram portrait size of 1080 by 1350 pixels" },
  "image-editor": { src: "/picmend/shots/ed-text.webp", w: 912, h: 910, alt: "Picmend editor with a text label and a red arrow added to a city street photo" },
  "convert-image": { src: "/picmend/shots/convert.webp", w: 912, h: 335, alt: "Photos converted to JPG at full resolution, ready to download as a ZIP" },
};
/** Variant pages can show their own shot. */
export const VARIANT_SHOTS = {
  "blur-face": { src: "/picmend/shots/ed-faces.webp", w: 912, h: 612, alt: "The 1927 Solvay conference group photo after Hide faces automatically: 27 faces blurred, two at the back still to cover by hand" },
  "remove-object-from-photo": { src: "/picmend/shots/ed-erase-pair.webp", w: 912, h: 339, alt: "A beach photo before and after the Eraser: the two people walking along the shore are gone and the sand and waves filled in" },
  "upscale-image": { src: "/picmend/shots/ed-upscale-compare.webp", w: 912, h: 340, alt: "The same small beach photo made twice as big, zoomed in on the surfers: plain resizing on the left looks soft, Upscale 2x on the right has crisper edges" },
  "white-background": { src: "/picmend/shots/bg-white.webp", w: 912, h: 765, alt: "Headphones photo with the yellow background replaced by pure white, before and after" },
  "passport-photo-size": { src: "/picmend/shots/passport.webp", w: 912, h: 355, alt: "Resize tool on the Passport UK/EU 35×45 mm preset with a portrait photo cropped to 827×1063 pixels" },
};
