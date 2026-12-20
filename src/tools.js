// Single source of truth for the browser tools: categories, listing cards, URLs, page <head> SEO, social images,
// JSON-LD, redirects from old URLs, sitemap and llms.txt.
//
// Adding a tool: add an entry to ALL_TOOLS with status "live" and create src/pages/tools/<category>/<slug>.astro
// using <ToolLayout slug="...">. Tools with status "coming-soon" are kept here but never rendered or listed,
// and a category only appears once it has at least one live tool.
import { SITE } from "./site.js";

/**
 * @typedef {{ id: string, name: string, short: string, icon: string, tagline: string, status?: "coming-soon",
 *   title?: string, description?: string, intro?: string, faq?: [string, string][] }} CategoryDef
 * @typedef {{ slug: string, category: string, status: "live" | "coming-soon", icon: string, name: string, oldSlug?: string, aliases?: string[], related?: string[],
 *   title?: string, description?: string, blurb?: string, promise?: string, tag?: string, keywords?: string[],
 *   features?: string[], steps?: string[], faq?: [string, string][] }} ToolDef
 * @typedef {Required<Omit<ToolDef, "oldSlug" | "aliases" | "related" | "faq" | "tag">> & { oldSlug?: string, aliases?: string[], related?: string[], faq?: [string, string][], tag?: string, url: string }} Tool
 * @typedef {Required<Omit<CategoryDef, "status">> & { url: string, tools: Tool[] }} Category
 */

/** @type {CategoryDef[]} */
export const ALL_CATEGORIES = [
  {
    id: "pdf", name: "PDF tools", short: "PDF", icon: "file-pen",
    tagline: "Edit, merge, split, convert and shrink PDFs.",
    title: "Free PDF tools: edit, merge, split, organise and compress PDFs",
    description: "Free PDF tools that run in your browser: edit, merge, split and organise PDFs, turn images into a PDF, compress a PDF, and convert pages to images or HTML. No upload.",
    intro: "Edit, merge, split, organise, convert and shrink PDFs without uploading them anywhere. Every tool here runs in your browser, so your files stay on your device.",
    faq: [
      ["Are my PDFs uploaded?", "No. The PDF tools run entirely in your browser. Your files are never sent to a server."],
      ["Do the tools add a watermark?", "No. There's no watermark, no sign up and no limit on how often you use them."],
      ["Do they work with password-protected PDFs?", "Most do: you'll be asked for the password, and it's only used in your browser. Merge, Split and Organise rebuild the file, so they need a copy saved without the password."],
    ],
  },
  {
    id: "privacy", name: "Privacy tools", short: "Privacy", icon: "shield",
    tagline: "Clean it before you share it.",
    title: "Free privacy tools: remove photo metadata and hide personal info",
    description: "Clean it before you share it. Strip GPS location and camera data from photos, and hide names, emails and card numbers before pasting text into AI chatbots.",
    intro: "Clean it before you share it. Photos carry hidden location data and text you paste into AI chatbots often has more personal detail than it needs. These tools fix both, right in your browser.",
    faq: [
      ["Why does this matter?", "Photos often hide the exact place they were taken, and anything you paste into an AI chatbot may be stored or used for training. Removing what isn't needed is the simplest way to stay safe."],
      ["Is anything uploaded?", "No. Your photos and text are processed in your browser and never sent anywhere."],
      ["Is it free?", "Yes. No sign up, no limits and no watermark."],
    ],
  },
  {
    id: "everyday", name: "Everyday tools", short: "Everyday", icon: "sparkles",
    tagline: "Small jobs, done quickly.",
    title: "Free everyday tools: QR code generator and more",
    description: "Small free tools for everyday jobs, like making a QR code for a link, Wi-Fi network or contact card. Runs in your browser, no sign up.",
    intro: "Small tools for everyday jobs. Quick to use, free, and nothing you type leaves your device.",
    faq: [
      ["Is it free?", "Yes. No sign up, no watermark and no limits."],
      ["Is what I type sent anywhere?", "No. Everything is made in your browser."],
    ],
  },
  { id: "video", name: "Video tools", short: "Video", icon: "film", tagline: "Trim, shrink and convert video.", status: "coming-soon" },
  { id: "image", name: "Image tools", short: "Image", icon: "image", tagline: "Convert and fix images.", status: "coming-soon" },
  { id: "creator", name: "Creator tools", short: "Creator", icon: "clapperboard", tagline: "Get posts right first time.", status: "coming-soon" },
];

/** @type {ToolDef[]} */
export const ALL_TOOLS = [
  {
    slug: "pdf-editor", oldSlug: "pdf-editor", category: "pdf", status: "live",
    related: ["merge-pdf", "split-pdf", "organise-pdf", "compress-pdf", "image-to-pdf"],
    icon: "file-pen",
    name: "PDF editor",
    title: "Free online PDF editor: edit text, add images and highlights",
    description: "Edit a PDF in your browser like a design file: change any line of text, add text, boxes, highlights and images, then save as PDF. No upload, no sign up.",
    blurb: "Edit a PDF like a design file. Change any line of text, add text, boxes, highlights and images, then save it as a PDF.",
    promise: "Open a PDF and edit it in place. Change any line, move things around, add text, highlights and images, then save it as a PDF again.",
    tag: "New · Beta",
    keywords: ["pdf editor", "edit pdf online", "edit pdf text", "free pdf editor", "add image to pdf"],
    features: ["Change any existing line of text", "Add text, boxes, highlights and images", "Move, resize and delete elements", "Save the result as a normal PDF"],
    steps: ["Drop a PDF on the page, or start a new one.", "Click any text to change it, or add text, boxes, highlights and images.", "Save it as a PDF."],
  },
  {
    slug: "merge-pdf", category: "pdf", status: "live",
    related: ["split-pdf", "organise-pdf", "compress-pdf", "pdf-editor", "image-to-pdf"],
    icon: "combine",
    name: "Merge PDF",
    title: "Merge PDF: combine PDF files into one, free and private",
    description: "Combine several PDFs into one in your browser. Drag to reorder, pick pages from each file and name the result. No upload, no sign up, no watermark.",
    blurb: "Combine several PDFs into one. Drag them into order, pick pages from each and download a single PDF.",
    promise: "Combine PDFs into one file. Drag them into order, pick pages from each, then download.",
    tag: "New",
    keywords: ["merge pdf", "combine pdf", "join pdf files", "merge pdf online free", "combine pdf files into one"],
    features: ["Combine as many PDFs as you like", "Drag to reorder, or use Move up and Move down", "Pick pages from each file, like 1-3, 7", "Text stays selectable and form fields stay fillable", "File never leaves your device"],
    steps: ["Drop your PDFs on the page, and add more any time.", "Drag them into order and pick pages if you only need some.", "Name the file and download the merged PDF."],
    faq: [
      ["Is there a limit on how many files I can merge?", "No set limit. It depends on your device's memory, and most phones and laptops handle hundreds of pages easily."],
      ["Will bookmarks and form fields carry across?", "Form fields stay fillable and links to websites keep working. Bookmarks and links that jump to another page in the file aren't carried across."],
      ["What about password-protected PDFs?", "They're skipped with a clear message, because they can't be rebuilt without removing the password. Save a copy without the password and add that instead."],
    ],
  },
  {
    slug: "split-pdf", category: "pdf", status: "live",
    related: ["merge-pdf", "organise-pdf", "pdf-to-images", "compress-pdf", "pdf-editor"],
    icon: "split",
    name: "Split PDF",
    title: "Split PDF: extract pages or split a PDF into files, free",
    description: "Split a PDF in your browser: extract pages into a new PDF, split by ranges, every few pages or into single pages. Several files download as a ZIP. No upload.",
    blurb: "Pull pages out of a PDF, or split it by ranges, every few pages or into single pages. Several files come as one ZIP.",
    promise: "Pull out the pages you need, or split a PDF into several files. Several files come as one ZIP.",
    tag: "New",
    keywords: ["split pdf", "extract pages from pdf", "separate pdf pages", "split pdf online free", "pdf splitter"],
    features: ["Extract pages by tapping them or typing ranges", "Split by ranges, like 1-3, 4-8", "Split every N pages, or into single pages", "Clear file names like report_pages-1-3.pdf", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Choose how to split: pick pages, ranges, every N pages or single pages.", "Download one PDF, or a ZIP with all of them."],
    faq: [
      ["How do I type page ranges?", "Use commas between parts: 1-3, 7, 10-12. \"10-\" means page 10 to the end."],
      ["Does splitting lower the quality?", "No. Pages are copied as they are, so text, images and fonts stay exactly the same."],
      ["What about password-protected PDFs?", "They can't be split here without removing the password first. Save a copy without the password, then open that."],
    ],
  },
  {
    slug: "organise-pdf", category: "pdf", status: "live", aliases: ["/tools/pdf/organize-pdf"],
    related: ["merge-pdf", "split-pdf", "pdf-editor", "compress-pdf", "pdf-to-images"],
    icon: "layout-grid",
    name: "Organise PDF",
    title: "Organise PDF pages: reorder, rotate, delete and add pages, free",
    description: "Organise (or organize) PDF pages in your browser: drag to reorder, rotate, delete, duplicate, add blank pages or pages from another PDF. Undo anything. No upload.",
    blurb: "Reorder, rotate, delete and duplicate pages, add blank pages or pages from another PDF. Undo anything.",
    promise: "See every page, then drag to reorder, rotate, delete, duplicate or add pages. Undo anything.",
    tag: "New",
    keywords: ["organise pdf", "organize pdf", "reorder pdf pages", "rotate pdf pages", "delete pages from pdf", "rearrange pdf"],
    features: ["Drag to reorder, or use the keyboard", "Rotate without losing quality", "Delete, duplicate and select many pages at once", "Add blank pages or pages from another PDF", "Undo and redo with Ctrl/Cmd+Z"],
    steps: ["Drop a PDF on the page.", "Drag pages into order, and rotate, delete or add pages.", "Download the organised PDF."],
    faq: [
      ["Does rotating lower the quality?", "No. Rotation just changes the page's direction setting. Nothing is redrawn, so text stays sharp and selectable."],
      ["Can I use the keyboard?", "Yes. Arrow keys move between pages, Alt+arrow moves a page, Space selects, R rotates, Delete removes, and Ctrl/Cmd+Z undoes."],
      ["Does it work with big PDFs?", "Yes. Previews load as you scroll, so even a few hundred pages stays smooth."],
    ],
  },
  {
    slug: "image-to-pdf", oldSlug: "image-to-pdf", category: "pdf", status: "live",
    related: ["merge-pdf", "organise-pdf", "compress-pdf", "pdf-editor"],
    icon: "file-image",
    name: "Image to PDF",
    title: "Image to PDF converter: JPG and PNG to PDF, free",
    description: "Turn JPG, PNG and other images into one PDF in your browser, one page per image. Download straight away, or crop and arrange pages first. No upload.",
    blurb: "Turn one or more images into a PDF, one page each. Download it straight away, or crop, resize and rearrange in the PDF editor first.",
    promise: "Pick one or more images and get a PDF with one page per image. Want to crop or rearrange first? Open them in the PDF editor.",
    tag: "New · Beta",
    keywords: ["image to pdf", "jpg to pdf", "png to pdf", "convert images to pdf", "photo to pdf"],
    features: ["JPG, PNG, WebP and more", "One page per image", "Combine many images into one PDF", "Crop and rearrange in the PDF editor"],
    steps: ["Drop your images on the page.", "Pick a page size, orientation and margin.", "Download the PDF."],
  },
  {
    slug: "compress-pdf", oldSlug: "compress-pdf", category: "pdf", status: "live",
    related: ["merge-pdf", "split-pdf", "organise-pdf", "pdf-editor"],
    icon: "file-archive",
    name: "Compress PDF",
    title: "Compress PDF: reduce PDF file size online, free",
    description: "Make a PDF smaller for email or upload without uploading it anywhere. Images are shrunk, text stays sharp and selectable. Runs in your browser.",
    blurb: "Make a PDF smaller for email or upload. Images are shrunk, text stays sharp and selectable. Your file never leaves your browser.",
    promise: "Shrink a PDF for email or upload. Images are resized and recompressed, text stays sharp and selectable.",
    tag: "New · Beta",
    keywords: ["compress pdf", "reduce pdf size", "shrink pdf", "pdf compressor", "make pdf smaller"],
    features: ["Several compression levels", "Images resized and recompressed", "Text stays sharp and selectable", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Pick how much to compress it.", "Download the smaller PDF."],
  },
  {
    slug: "pdf-to-images", oldSlug: "pdf-to-images", category: "pdf", status: "live",
    related: ["split-pdf", "organise-pdf", "image-to-pdf", "compress-pdf"],
    icon: "images",
    name: "PDF to images",
    title: "PDF to images: convert PDF pages to PNG, JPG or WebP, free",
    description: "Turn PDF pages into PNG, JPG or WebP images in your browser. Pick pages and resolution, download one image or a ZIP. No upload, no sign up.",
    blurb: "Turn PDF pages into PNG, JPG or WebP images. Pick the pages and resolution, then download one image or a ZIP. Your file never leaves your browser.",
    promise: "Turn PDF pages into PNG, JPG or WebP images. Pick pages and resolution, download one image or a ZIP.",
    tag: "New · Beta",
    keywords: ["pdf to image", "pdf to jpg", "pdf to png", "convert pdf to images", "pdf to webp"],
    features: ["PNG, JPG and WebP", "72, 150 or 300 DPI", "Pick pages or a range", "One image or a ZIP of all pages"],
    steps: ["Drop a PDF on the page.", "Pick the format, resolution and pages.", "Download one image or a ZIP."],
  },
  {
    slug: "pdf-to-html", oldSlug: "pdf-to-html", category: "pdf", status: "live",
    related: ["pdf-editor", "split-pdf", "merge-pdf", "pdf-to-images"],
    icon: "file-code",
    name: "PDF to HTML",
    title: "PDF to HTML converter that keeps layout, fonts and colours",
    description: "Convert a PDF into a single HTML page that keeps its layout, fonts, colours, images and links. Runs in your browser, so your file is never uploaded.",
    blurb: "Turn any PDF into an HTML page that keeps its layout, fonts, colours, images and links. Runs in your browser, so your file is never uploaded.",
    promise: "Turn a PDF into a web page that looks the same: same fonts, colours, images and links. Download it as one HTML file.",
    tag: "New · Beta",
    keywords: ["pdf to html", "convert pdf to html", "pdf to web page", "pdf to html converter"],
    features: ["Keeps layout, fonts and colours", "Images and links preserved", "Downloads as one HTML file", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Check the preview.", "Download the HTML file."],
  },
  {
    slug: "remove-photo-metadata", category: "privacy", status: "live",
    icon: "map-pin-off",
    name: "Photo metadata remover",
    title: "Remove photo metadata: strip GPS location and EXIF, free",
    description: "Strip hidden GPS location, camera, date and XMP data from JPEG, PNG and WebP photos before you share them. No re-compression, no upload, runs in your browser.",
    blurb: "See and strip the hidden location, camera and date data in your photos before you post or share them. No quality loss.",
    promise: "See what your photos give away, then strip the location, camera and date data without touching the picture.",
    tag: "New",
    keywords: ["remove exif", "remove photo metadata", "remove gps from photo", "strip exif data", "exif remover"],
    features: ["Shows GPS location, camera and date before removing", "JPEG, PNG and WebP", "No re-compression, so no quality loss", "Keeps photos the right way up", "Batch with ZIP download"],
    steps: ["Drop one or more photos on the page.", "Check what each photo was giving away.", "Download the clean copies, one by one or as a ZIP."],
    faq: [
      ["What does it remove?", "EXIF (GPS, camera, date, software), XMP, IPTC and comments. It keeps the colour profile so colours look the same."],
      ["Does it lower the quality?", "No. The picture data is copied byte for byte. Only the hidden metadata is cut out."],
      ["Will my portrait photo turn sideways?", "No. Phones store rotation in the metadata, so we keep that one tag and remove everything else."],
      ["What about HEIC photos from iPhone?", "HEIC isn't supported yet. Share the photo as JPEG (most apps do this automatically) and drop that in."],
    ],
  },
  {
    slug: "text-scrubber", category: "privacy", status: "live",
    icon: "eye-off",
    name: "Text scrubber for AI",
    title: "Text scrubber for AI: hide personal info before using ChatGPT",
    description: "Hide emails, phone numbers, card numbers, names and API keys before pasting text into ChatGPT, Claude or Gemini, then put them back in the reply. Runs in your browser.",
    blurb: "Hide emails, phone numbers, card numbers, names and keys before pasting into an AI chatbot, then put them back in its reply.",
    promise: "Swap personal details for placeholders before you paste into ChatGPT, Claude or Gemini, then swap them back in the answer.",
    tag: "New",
    keywords: ["redact text for chatgpt", "anonymise text", "remove personal data from text", "pii scrubber", "ai privacy"],
    features: ["Emails, phones, cards, IBANs, NI numbers, postcodes and more", "API keys and secret tokens", "Your own custom words", "Restore originals in the AI's reply", "Nothing stored, ever"],
    steps: ["Paste your text and add any names to hide.", "Tap anything that isn't private to keep it, then copy the safe text into the AI.", "Paste the AI's reply into step 2 to put your details back."],
    faq: [
      ["Is my text saved anywhere?", "No. The text and the list of swaps only live in this page's memory. Close or refresh the page and they're gone."],
      ["Does it catch everything?", "It catches common patterns, but it can't know every name. Add names and company names in the custom words box, and always read the result before sharing."],
      ["Why numbered placeholders?", "So the AI can still tell people and details apart, and so the tool can put the right value back in its reply."],
    ],
  },
  {
    slug: "qr-code-generator", category: "everyday", status: "live",
    icon: "qr-code",
    name: "QR code generator",
    title: "Free QR code generator: links, Wi-Fi, contact cards, with logo",
    description: "Make a QR code for a link, text, Wi-Fi network, email, phone, SMS or contact card. Pick colours, add a logo, download PNG or SVG. Free, no sign up, no tracking.",
    blurb: "Make a QR code for a link, Wi-Fi, contact card and more. Pick colours, add a logo, download PNG or SVG.",
    promise: "Make a QR code for a link, Wi-Fi network or contact card. Style it, add a logo, download PNG or SVG.",
    tag: "New",
    keywords: ["qr code generator", "free qr code", "wifi qr code", "qr code with logo", "vcard qr code"],
    features: ["URL, text, Wi-Fi, email, phone, SMS and vCard", "Custom colours, size and margin", "Optional logo in the middle", "Scan-safety warnings", "PNG and SVG download"],
    steps: ["Pick what the QR code is for and fill in the details.", "Choose colours, style and an optional logo.", "Download it as PNG or SVG."],
    faq: [
      ["Do the QR codes expire?", "No. The content is stored in the code itself, not on a server, so it works forever."],
      ["Is there tracking?", "No. There are no redirect links or scan counters. The code points straight to what you typed."],
      ["Why does it warn me about colours?", "Scanners need strong contrast. Dark on light works best, and very similar colours may not scan."],
    ],
  },
  // Coming soon: listed for later sessions, never rendered or listed.
  { slug: "video-to-gif", category: "video", status: "coming-soon", icon: "film", name: "Video to GIF" },
  { slug: "trim-video", category: "video", status: "coming-soon", icon: "scissors", name: "Trim video" },
  { slug: "compress-video", category: "video", status: "coming-soon", icon: "file-archive", name: "Compress video" },
  { slug: "heic-to-jpg", category: "image", status: "coming-soon", icon: "image", name: "HEIC to JPG" },
  { slug: "reels-safe-zone-checker", category: "creator", status: "coming-soon", icon: "smartphone", name: "Reels safe-zone checker" },
];

/** Live tools only, each with its canonical `url` path. */
export const TOOLS = /** @type {Tool[]} */ (ALL_TOOLS.filter((t) => t.status === "live").map((t) => ({ ...t, url: `/tools/${t.category}/${t.slug}` })));

/** Categories that have at least one live tool, in config order, with their live tools. */
export const CATEGORIES = /** @type {Category[]} */ (ALL_CATEGORIES
  .map((c) => ({ ...c, url: `/tools/${c.id}`, tools: TOOLS.filter((t) => t.category === c.id) }))
  .filter((c) => c.status !== "coming-soon" && c.tools.length > 0));

/** Old flat URL -> new URL, for permanent redirects. */
export const REDIRECTS = [
  ...TOOLS.filter((t) => t.oldSlug).map((t) => ({ from: `/tools/${t.oldSlug}`, to: t.url })),
  ...TOOLS.flatMap((t) => (t.aliases || []).map((from) => ({ from, to: t.url }))),
];

/** @param {string} slug */
export const toolUrl = (slug) => getTool(slug).url;

/** @param {string} slug @returns {Tool} */
export const getTool = (slug) => {
  const t = TOOLS.find((x) => x.slug === slug);
  if (!t) throw new Error(`Unknown or hidden tool: ${slug}`);
  return t;
};

/** @param {string} id @returns {Category} */
export const getCategory = (id) => {
  const c = CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown or hidden category: ${id}`);
  return c;
};

/** Hand-picked related tools first (t.related), then the same category, then the rest. */
/** @param {string} slug */
export function relatedTools(slug, n = 4) {
  const t = getTool(slug);
  const picked = (t.related || []).map((s) => TOOLS.find((o) => o.slug === s)).filter((o) => !!o);
  const rest = [...TOOLS.filter((o) => o.category === t.category), ...TOOLS.filter((o) => o.category !== t.category)];
  const out = [...new Set([...picked, ...rest])].filter((o) => o.slug !== slug);
  return out.slice(0, Math.max(n, picked.length));
}

/** @param {[string, string][]} items [name, path] */
export function breadcrumbLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE.url}${path}` })),
  };
}

/** @param {[string, string][]} faq */
export const faqLd = (faq) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

/** Breadcrumb trail for a tool page: Tools › Category › Tool. */
/** @param {string} slug @returns {[string, string][]} */
export function toolCrumbs(slug) {
  const t = getTool(slug);
  const c = getCategory(t.category);
  return [["Tools", "/tools"], [c.name, c.url], [t.name, t.url]];
}

// Props for <Base> on a tool page: tool-specific title, description, social image and structured data.
/** @param {string} slug */
export function toolSeo(slug) {
  const t = getTool(slug);
  const url = `${SITE.url}${t.url}`;
  const image = `/og/tool-${t.slug}.png`;
  return {
    title: t.title,
    shareTitle: t.name,
    description: t.description,
    image,
    imageAlt: `${t.name}: ${t.blurb}`,
    keywords: t.keywords,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: t.name,
        url,
        description: t.description,
        image: new URL(image, SITE.url).href,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any (runs in the browser)",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
        featureList: t.features,
        keywords: t.keywords.join(", "),
        author: { "@type": "Person", name: SITE.author, url: `${SITE.url}/about` },
      },
      breadcrumbLd([["Home", ""], ...toolCrumbs(slug)]),
      faqLd(toolFaq(t)),
    ],
  };
}

/** @param {Tool} t @returns {[string, string][]} */
export function toolFaq(t) {
  return [
    ...(t.faq || []),
    [`Is ${t.name} free?`, `Yes. ${t.name} is free to use with no sign up, no watermark and no limits on how often you use it.`],
    ...(t.faq?.some(([q]) => /uploaded|saved/i.test(q)) ? [] : [["Is anything uploaded?", "No. Everything runs inside your browser, so nothing you add ever leaves your device or is stored on a server."]]),
    ["Does it work on phone and Mac/Windows?", "Yes. It works in any modern browser on Windows, Mac, Linux, Android and iOS. Nothing to install."],
  ];
}

/** Live tools grouped by category for the tool sidebar. */
export const toolGroups = () => CATEGORIES.map((c) => ({ name: c.short, id: c.id, url: c.url, tools: c.tools }));
