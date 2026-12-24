// Picmend landing pages for specific searches ("heic to jpg", "compress image to 100kb", ...).
// Each one reuses a parent tool component with a preset, plus its own copy, FAQ and links.
// Routes: src/pages/tools/image/<slug>.astro -> <ToolLayout variant="<slug>">. Sitemap picks them up automatically.
// `title` gets " · Picmend" appended by Base.astro (src/picmend.js), so keep it under ~50 characters here.
import { SITE } from "./site.js";
import { publicUrl } from "./brands.js";
import { getTool, getCategory, breadcrumbLd, faqLd } from "./tools.js";

/**
 * @typedef {{ slug: string, tool: string, name: string, title: string, description: string, h1: string, sub: string,
 *   intro: string[], steps: string[], faq: [string, string][], siblings: string[], article?: string, keywords: string[],
 *   preset: Record<string, any>, sources?: { title: string, url: string }[], limits?: string[], schema?: "article", modified?: string }} Variant
 */

/** @type {Variant[]} */
export const VARIANTS = [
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
    // Reference page (no tool on it): the table is built from src/lib/image/passport/presets.js by SizesTable.astro.
    slug: "passport-photo-size", tool: "passport-photo-maker", name: "Passport photo sizes", schema: "article", modified: "2026-12-22",
    title: "Passport photo sizes: UK, US and India",
    description: "Passport photo sizes for the UK, US and India in one table: print size, pixels, head height and background, each with its official source and date checked.",
    h1: "Passport photo sizes: UK, US and India",
    sub: "The size, head height and background each country asks for, with links to the official pages. Ready to make one? Use the passport photo maker.",
    intro: [
      "UK: printed photos are 45 mm high by 35 mm wide, with 29 to 34 mm from chin to crown, on a plain cream or light grey background. For an online application GOV.UK asks for a photo of at least 600 × 750 pixels, between 50 KB and 10 MB, and says not to crop it, because the service crops it for you.",
      "US: the printed photo is 2 × 2 inches (51 × 51 mm), with the head 1 to 1⅜ inches (25 to 35 mm) from the bottom of the chin to the top of the head, on white or off-white. The 600 × 600 pixel rule you may have seen is for US visas, not passports.",
      "India: a printed photo is 4.5 × 3.5 cm (45 × 35 mm) on plain white, and only some collection centres ask for one, because a Passport Seva Kendra takes your photo at the counter. Applications made abroad through an Indian embassy or consulate use a 630 × 810 pixel photo on white, with the face taking up 80 to 85% of the photo.",
      "Every value in the table comes from the official page linked beside it, on the date shown. Where a page does not give a value, the table says \"not published\" rather than guessing.",
    ],
    steps: ["Find your country and whether you need a printed or digital photo.", "Open the passport photo maker and pick the same preset.", "Line your head up with the guides, then download or print at 100%."],
    limits: ["This page lists published rules and doesn't check your photo.", "Rules change, so the official link wins over this table.", "Only the UK, US and India are covered."],
    faq: [
      ["What size is a UK passport photo?", "45 mm high by 35 mm wide for printed photos. Digital photos must be at least 600 × 750 pixels and between 50 KB and 10 MB, according to GOV.UK."],
      ["What size is a US passport photo?", "2 × 2 inches (51 × 51 mm), with the head 1 to 1⅜ inches (25 to 35 mm) from the bottom of the chin to the top of the head, according to travel.state.gov."],
      ["What size is an Indian passport photo?", "A printed photo is 4.5 × 3.5 cm (45 × 35 mm) on a plain white background, according to Passport Seva. For applications made abroad, the digital photo is 630 × 810 pixels on white. At a Passport Seva Kendra in India, the photo is taken at the counter."],
      ["Is 35 × 45 mm the same as 2 × 2 inches?", "No. 35 × 45 mm is taller than it is wide. 2 × 2 inches is square and bigger (51 × 51 mm)."],
      ["How many pixels is 35 × 45 mm?", "413 × 531 pixels at 300 dpi, or 827 × 1063 at 600 dpi."],
      ["Where can I make one?", "With the passport photo maker, which uses these exact sizes and prints a sheet at true size."],
    ],
    siblings: ["compress-image-to-50kb", "compress-image-to-20kb", "crop-image"],
    article: "uk-passport-photo-size",
    keywords: ["passport photo size", "us passport photo size", "india passport photo size in pixels", "35x45 mm photo", "2x2 inch photo", "uk passport photo size"],
    preset: {},
    sources: [
      { title: "GOV.UK: Photos for passports", url: "https://www.gov.uk/photos-for-passports" },
      { title: "U.S. Department of State: Passport photos", url: "https://travel.state.gov/en/passports/apply/help/photos.html" },
      { title: "Passport Seva: application form instruction booklet (PDF)", url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/ApplicationformInstructionBooklet-V3.0.pdf" },
    ],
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
    siblings: ["instagram-image-size", "add-text-to-photo", "crop-image"],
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
    siblings: ["instagram-image-size", "remove-object-from-photo", "add-text-to-photo"],
    article: "remove-background-from-photo-free",
    keywords: ["crop image", "crop photo online", "crop picture", "crop image free", "crop image to square"],
    preset: { tool: "crop" },
  },
  {
    slug: "add-text-to-photo", tool: "image-editor", name: "Add text to photo",
    title: "Add text to a photo online, free",
    description: "Add text and captions to a photo in your browser. Pick a font, size and colour, add an outline or background, and save. Free, no upload, no watermark.",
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
    siblings: ["youtube-thumbnail-size", "crop-image", "instagram-image-size"],
    article: "social-media-image-sizes",
    keywords: ["add text to photo", "add text to image", "write on photo", "caption photo online", "text on picture"],
    preset: { tool: "text" },
  },
  {
    slug: "remove-object-from-photo", tool: "image-editor", name: "Remove object from photo",
    title: "Remove objects from a photo, free, no upload",
    description: "Paint over a person, wire or blemish and AI fills the gap with what should be behind it. Runs on your device, so nothing is uploaded. Free, no sign up.",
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
    siblings: ["upscale-image", "crop-image", "white-background"],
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
      ["Does it work for people as well as products?", "Yes. It works on people, pets and objects with a clear subject. For ID or passport photos, check the official rules, because some don't allow edited backgrounds. For passport photos, use the passport photo maker, which crops without changing the background."],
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
export const variantAbs = (/** @type {string} */ slug) => publicUrl(variantUrl(slug));

/**
 * Picmend guide articles per tool (first = main guide). Only articles that exist and aren't drafts are linked,
 * so this list can name articles before they're written.
 * @type {Record<string, string[]>}
 */
export const TOOL_GUIDES = {
  "image-editor": ["remove-object-from-photo-free", "upscale-image-free", "private-photo-editor-alternative", "best-free-image-editor", "remove-location-from-photos"],
  "remove-background": ["remove-background-from-photo-free", "white-background-product-photo", "remove-bg-alternative", "how-browser-ai-background-removal-works"],
  "compress-image": ["compress-image-to-100kb", "tinypng-alternative", "jpg-vs-png-vs-webp-vs-avif"],
  "resize-image": ["social-media-image-sizes", "compress-image-to-100kb"],
  "convert-image": ["convert-heic-to-jpg", "jpg-vs-png-vs-webp-vs-avif"],
  "blur-face": ["blur-faces-in-photo", "redact-screenshot-before-sharing", "remove-location-from-photos"],
  "passport-photo-maker": ["uk-passport-photo-size", "compress-image-to-100kb"],
  "image-to-text": ["redact-screenshot-before-sharing"],
  "photo-collage": ["social-media-image-sizes"],
  "favicon-generator": ["jpg-vs-png-vs-webp-vs-avif"],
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

/** Props for <Base> on a variant page. The OG image is its own card (/og/variant-<slug>.png, parent tool's icon). */
export function variantSeo(/** @type {string} */ slug) {
  const v = getVariant(slug);
  const url = variantAbs(slug);
  const image = `/og/variant-${v.slug}.png`;
  return {
    title: v.title,
    shareTitle: v.h1,
    description: v.description,
    image,
    imageAlt: `${v.h1}: ${v.sub}`,
    jsonLd: [
      // Reference pages (no tool on the page) are Articles, so the schema matches what is visible.
      v.schema === "article" ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: v.h1,
        description: v.description,
        image: new URL(image, SITE.url).href,
        ...(v.modified ? { dateModified: new Date(v.modified).toISOString() } : {}),
        keywords: v.keywords.join(", "),
        author: { "@type": "Person", "@id": `${SITE.url}/#person`, name: SITE.author, url: `${SITE.url}/about` },
        publisher: { "@type": "Person", name: SITE.author },
        mainEntityOfPage: url,
        ...(v.sources?.length ? { citation: v.sources.map((s) => s.url) } : {}),
      } : {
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
  "compress-image-to-20kb": { src: "/picmend/shots/compress-20kb.webp", w: 912, h: 331, alt: "A 4.7 MB phone photo compressed to 20 KB, now 454 by 340 pixels" },
  "remove-object-from-photo": { src: "/picmend/shots/ed-erase-pair.webp", w: 912, h: 339, alt: "A beach photo before and after the Eraser: the two people walking along the shore are gone and the sand and waves filled in" },
  "upscale-image": { src: "/picmend/shots/ed-upscale-compare.webp", w: 912, h: 340, alt: "The same small beach photo made twice as big, zoomed in on the surfers: plain resizing on the left looks soft, Upscale 2x on the right has crisper edges" },
  "white-background": { src: "/picmend/shots/bg-white.webp", w: 912, h: 765, alt: "Headphones photo with the yellow background replaced by pure white, before and after" },
};
