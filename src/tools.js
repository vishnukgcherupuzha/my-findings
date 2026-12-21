// Single source of truth for the browser tools: categories, listing cards, URLs, page <head> SEO, social images,
// JSON-LD, redirects from old URLs, sitemap and llms.txt.
//
// Adding a tool: add an entry to ALL_TOOLS with status "live" and create src/pages/tools/<category>/<slug>.astro
// using <ToolLayout slug="...">. Tools with status "coming-soon" are kept here but never rendered or listed,
// and a category only appears once it has at least one live tool.
import { SITE } from "./site.js";

/**
 * @typedef {{ h1?: string, brand?: string, id: string, name: string, short: string, icon: string, tagline: string, status?: "coming-soon",
 *   title?: string, description?: string, intro?: string, faq?: [string, string][] }} CategoryDef
 * @typedef {{ slug: string, category: string, status: "live" | "coming-soon", icon: string, name: string, oldSlug?: string, aliases?: string[], related?: string[],
 *   title?: string, description?: string, blurb?: string, promise?: string, tag?: string, keywords?: string[],
 *   features?: string[], steps?: string[], faq?: [string, string][], faqOnly?: boolean, h1?: string, productName?: string, guide?: string, navName?: string,
 *   limits?: string[], startTool?: "select" | "text" | "rect" | "highlight" | "whiteout" | "image", demo?: { src: string, poster: string, width: number, height: number, alt: string } }} ToolDef
 * @typedef {Required<Omit<ToolDef, "oldSlug" | "aliases" | "related" | "faq" | "tag" | "faqOnly" | "h1" | "productName" | "limits" | "demo" | "startTool" | "guide" | "navName">> & Pick<ToolDef, "faqOnly" | "h1" | "productName" | "limits" | "demo" | "startTool" | "guide" | "navName"> & { oldSlug?: string, aliases?: string[], related?: string[], faq?: [string, string][], tag?: string, url: string }} Tool
 * @typedef {Required<Omit<CategoryDef, "status" | "h1" | "brand">> & Pick<CategoryDef, "h1" | "brand"> & { url: string, tools: Tool[] }} Category
 */

/** @type {CategoryDef[]} */
export const ALL_CATEGORIES = [
  {
    id: "pdf", name: "PDF tools", brand: "Linemend", short: "PDF", icon: "file-pen",
    tagline: "Edit, merge, split, convert and shrink PDFs.",
    title: "Free PDF Tools, No Upload",
    h1: "Linemend — private PDF tools in your browser",
    description: "Linemend: free PDF tools in your browser. Edit existing text and keep the layout, merge, split, compress and convert. Nothing uploaded, works offline.",
    intro: "Linemend edits the PDF you already have: click any existing line, retype it, and the layout stays put. Merge, split, organise, compress and convert too. Everything runs in your browser, so nothing is uploaded, and once installed the tools keep working offline.",
    faq: [
      ["Are my PDFs uploaded?", "No. The PDF tools run entirely in your browser. Your files are never sent to a server."],
      ["Do the tools add a watermark?", "No. There's no watermark, no sign up and no limit on how often you use them."],
      ["What is Linemend?", "Linemend is the name of the free PDF tools on vshnoooooo.uk. The editor's main trick is changing existing lines of text in place, not just adding text boxes on top."],
      ["Can I use Linemend offline?", "Yes, after your first visit. Install it from the button on any PDF tool page (or Add to Home Screen on iPhone) and the tools open without a connection."],
      ["Do they work with password-protected PDFs?", "Most do: you'll be asked for the password, and it's only used in your browser. Merge, Split and Organise rebuild the file, so they need a copy saved without the password."],
    ],
  },
  {
    id: "image", name: "Image tools", brand: "Picmend", short: "Image", icon: "image",
    tagline: "Remove backgrounds, compress, resize and convert.",
    // Full <title> is "{title} · Picmend" (see src/picmend.js), 59 characters.
    title: "Free Image Editor & Background Remover, No Upload",
    h1: "Picmend: free online image editor, no upload",
    description: "Picmend is a free online image editor and AI background remover. Compress, resize and convert HEIC to JPG in your browser. No upload, no watermark, no sign up.",
    intro: "Picmend fixes pictures privately, in your browser, without sending them anywhere. Edit and crop photos, remove a background with AI that runs on your own device, shrink photos for email, resize for Instagram or a passport form, and turn iPhone HEIC photos into JPG.",
    faq: [
      ["Are my photos uploaded?", "No. Every Picmend tool runs in your browser, including the AI background remover. Your photos never leave your device."],
      ["Is it really free?", "Yes. No watermark, no credits, no sign up and no limit on how many images you process."],
      ["What is Picmend?", "Picmend is the name of the free image tools on vshnoooooo.uk, the sibling of Linemend, our PDF tools."],
      ["Is there a remove.bg alternative here?", "Yes. Remove background gives you a transparent PNG for free, with the AI running on your device instead of a server."],
      ["Do I need to install anything?", "No. Picmend works in any modern browser on a phone, tablet or computer. The AI background remover downloads its model once, the first time you use it."],
    ],
  },
  {
    id: "privacy", name: "Privacy tools", brand: "Veilmend", short: "Privacy", icon: "shield",
    tagline: "Clean it before you share it.",
    // Full <title> is "{title} · Veilmend" (see src/veilmend.js).
    title: "Free Privacy Tools: Hide Personal Info Online",
    h1: "Veilmend: free privacy tools, no upload",
    description: "Veilmend: free privacy tools in your browser. Strip photo location data, hide personal details before you paste into AI, and check code for keys. No upload.",
    intro: "Veilmend finds the personal details hiding in what you're about to share and helps you remove them. Strip the location from a photo, hide names and numbers before you paste into an AI chatbot, and check a PDF or a screenshot first. Everything runs in your browser, nothing is uploaded, and you review every match before anything changes.",
    faq: [
      ["Are my files or text uploaded?", "No. Veilmend reads and cleans your photos, PDFs, text and code in your browser. Nothing you open is sent to a server, and nothing is kept after you close the page."],
      ["Does it catch everything?", "No tool can promise that. Veilmend looks for common patterns like emails, phone numbers, card numbers, postcodes and API keys, but it can miss an unusual name or format. Every tool shows you what it found so you can check the result before you share it."],
      ["What is Veilmend?", "Veilmend is the name of the free privacy tools on vshnoooooo.uk, the sister of Linemend (PDF tools) and Picmend (image tools)."],
      ["Is blurring text enough to hide it?", "Not always. Light blur or pixelation over short text, like a card number, can sometimes be guessed back. Use a solid box for text, and for PDFs use a redaction tool that removes the words rather than covering them."],
      ["Is it free?", "Yes. No sign up, no watermark and no limit on how often you use it."],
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
  { id: "creator", name: "Creator tools", short: "Creator", icon: "clapperboard", tagline: "Get posts right first time.", status: "coming-soon" },
];

/** @type {ToolDef[]} */
export const ALL_TOOLS = [
  {
    slug: "pdf-editor", oldSlug: "pdf-editor", category: "pdf", status: "live",
    guide: "/articles/how-to-edit-a-pdf",
    related: ["add-text-to-pdf", "add-image-to-pdf", "highlight-pdf", "whiteout-pdf", "merge-pdf", "compress-pdf"],
    icon: "file-pen",
    name: "PDF editor",
    productName: "Linemend PDF Editor",
    title: "Free PDF Editor: Edit PDF Online, No Upload",
    h1: "Edit PDF text online",
    promise: "Change any line and keep the layout. Free, and your file never leaves your device.",
    description: "Free online PDF editor: click any line to edit PDF text and keep the layout, then fill, sign and save. No upload, no sign up, no watermark. Works in your browser.",
    blurb: "Click any line of a PDF to change it and keep the layout. Add text, boxes, highlights and images, then save as a PDF.",
    tag: "New · Beta",
    keywords: ["pdf editor", "pdf editor free", "free pdf editor", "edit pdf", "edit pdf online", "edit pdf online free", "online pdf editor", "edit pdf text", "add image to pdf", "pdf editor no sign up no watermark", "edit pdf without uploading", "offline pdf editor", "private pdf editor in browser"],
    features: [
      "Edit existing lines of text in place, using the PDF's own embedded fonts",
      "Add text, headings, paragraph boxes and simple tables",
      "Add boxes, highlights and white eraser patches",
      "Add images and logos by picking, dropping or pasting them",
      "Move, resize, duplicate, delete and layer anything on the page",
      "Add, duplicate and delete pages",
      "Undo and redo, and a command palette (Ctrl or Cmd K)",
      "Opens password-protected PDFs",
      "Save as PDF through your browser's print dialog, or download as HTML",
      "Runs in your browser: nothing is uploaded",
    ],
    steps: [
      "Drop a PDF on the page or choose one. It opens in your browser; nothing is uploaded.",
      "Click any line to change its wording, or add text, boxes, highlights and images and drag them into place.",
      "Choose Save as PDF and pick \"Save as PDF\" in your browser's print dialog.",
    ],
    limits: [
      "Scanned PDFs have no text layer, so there is nothing to edit in place. You can still cover areas and add new text and images on top.",
      "PDFs often embed only the letters they use, so a character the original font never had may show in a fallback font.",
      "Eraser patches cover content visually. They are not secure redaction, so don't rely on them to hide sensitive information.",
      "Saving goes through the print dialog, so form fields, bookmarks and other interactive parts of the original are not kept in the saved PDF.",
      "Files up to 50 MB.",
    ],
    demo: { src: "/linemend/pdf-editor-demo.webm", poster: "/linemend/pdf-editor-demo.webp", width: 1280, height: 720, alt: "Clicking a line in a PDF, retyping it, and the rest of the page staying in place" },
    faqOnly: true,
    faq: [
      ["Can I edit existing text in a PDF?", "Yes. Open the PDF, click any line and type. Linemend edits the original line in place rather than putting a new text box on top, so the rest of the page stays where it was."],
      ["Will the fonts and layout change?", "Lines keep their position, size and colour, and use the font embedded in the PDF. PDFs often include only the letters they use, so a character the original never had may appear in a fallback font. You can pick a different font for any line."],
      ["Can I edit a scanned PDF?", "Not the text itself. A scan is a picture of a page with no text layer, so there are no lines to change. You can still cover parts of it with an eraser patch and add new text, boxes and images on top."],
      ["How do I white out or replace text?", "To change wording, click the line and retype it. To hide something, use the eraser (E) to draw a white patch over it, then add new text on top if you need to. Patches only cover content, so they are not a secure way to redact."],
      ["Does it work on iPhone and Android?", "Yes. It runs in Safari, Chrome and other modern mobile browsers. Tools sit in a bottom bar, and side panels open as sheets. A computer is more comfortable for long documents."],
      ["Is it safe for bank statements, payslips and contracts?", "Your file is opened and edited inside your browser and is never uploaded to a server, which is safer than editors that upload your document. The latest file is kept in this browser so you can pick up where you left off, until you clear it with \"Close and clear from this browser\"."],
      ["Can I fill and sign a PDF?", "Yes. Click into a line or add a text box to fill in your details, then add your signature as an image (pick, drop or paste a photo or PNG of it) and drag it into place. Save as PDF when you're done."],
      ["How do I sign a PDF without printing it?", "Take a photo of your signature on white paper, or draw it in any app and save it as a PNG. In the editor press I, choose the image, and drag it onto the signature line. No printer or scanner needed."],
      ["Can I edit a PDF without uploading it?", "Yes, that is how this editor works. It is a private PDF editor that runs in your browser, so your file stays on your device. Once the page has loaded it keeps working even if your connection drops, much like an offline PDF editor."],
      ["Is it really free, with no watermark?", "Yes. No sign up, no watermark, no page limits and no trial."],
      ["Is anything uploaded?", "No. The PDF is read and edited by code running in your browser. Nothing you open, type or add is sent anywhere."],
      ["How do I save the edited PDF?", "Choose Save as PDF (Ctrl or Cmd P). Your browser's print dialog opens; pick \"Save as PDF\" as the destination. You can also download the result as an HTML file."],
      ["Which browsers are supported?", "Current versions of Chrome, Edge, Firefox and Safari on Windows, Mac, Linux, Android and iOS. JavaScript must be turned on."],
    ],
  },
  // Intent pages: the same editor, opened with the matching tool selected (startTool). Each has its own copy and FAQ.
  {
    slug: "add-text-to-pdf", category: "pdf", status: "live", startTool: "text", faqOnly: true,
    guide: "/articles/how-to-edit-a-pdf",
    related: ["pdf-editor", "add-image-to-pdf", "highlight-pdf", "whiteout-pdf"],
    icon: "type",
    name: "Add text to PDF",
    title: "Add Text to a PDF Online, Free",
    h1: "Add text to a PDF",
    promise: "Type anywhere on the page: fill in a form by hand, add a note or a date. Free, nothing uploaded.",
    description: "Add text anywhere on a PDF: type onto flat forms, add notes, dates and headings, pick a font and colour. Free, no upload, no sign-up, in your browser.",
    blurb: "Type anywhere on a PDF page. Fill in a flat form, add a note, a date or a heading.",
    tag: "Editor",
    keywords: [],
    features: ["Click anywhere to type", "Headings and wrapping paragraph boxes", "Seven fonts, bold, italic, size and colour", "Type into table cells drawn in the PDF", "Paste text straight from your clipboard"],
    steps: [
      "Open the PDF. The text tool is already selected.",
      "Click where the words should go and start typing. Drag the box to line it up with the form's lines.",
      "Save as PDF from your browser's print dialog.",
    ],
    faq: [
      ["Can I fill in a PDF form that has no fields?", "Yes. Many forms are just printed lines. Click above a line and type, then drag the text so it sits on the line. Linemend doesn't fill interactive form fields, so this is for flat forms."],
      ["Can I type inside a table in the PDF?", "Yes. When the text tool is on, Linemend spots the cell under your click from the table's lines and places your text inside it, so it lines up."],
      ["Which fonts can I use?", "Inter, Fraunces, Helvetica or Arial, Georgia, Times, Courier and JetBrains Mono, with bold, italic, size and colour. When you change an existing line you can also keep the font from the PDF."],
      ["How do I add a paragraph that wraps?", "Press Ctrl or Cmd K and choose Paragraph box. Text wraps inside the box and you can drag its edge to make it wider or narrower."],
      ["Can I paste text?", "Yes. Copy text from anywhere and paste it with Ctrl or Cmd V. Long text comes in as a wrapping box."],
    ],
  },
  {
    slug: "add-image-to-pdf", category: "pdf", status: "live", startTool: "image", faqOnly: true,
    guide: "/articles/how-to-edit-a-pdf",
    related: ["pdf-editor", "add-text-to-pdf", "image-to-pdf", "whiteout-pdf"],
    icon: "image-plus",
    name: "Add image to PDF",
    title: "Add an Image or Logo to a PDF, Free",
    h1: "Add an image to a PDF",
    promise: "Put a photo, logo or picture of your signature on any page and size it to fit. Your files stay on your device.",
    description: "Add a JPG or PNG to any PDF page: place a logo, photo or picture of your signature, then move and resize it. Free, nothing uploaded, no sign-up.",
    blurb: "Place a logo, photo or picture of your signature on any page, then move and resize it.",
    tag: "Editor",
    keywords: [],
    features: ["JPG, PNG and other images your browser can open", "Pick, drag and drop, or paste an image", "Move, resize and layer images", "Images stay on your device"],
    steps: [
      "Open the PDF. The image tool is already selected.",
      "Click the spot on the page where the picture should go and choose an image, or drop one onto the page.",
      "Drag the corners to size it, then save as PDF.",
    ],
    faq: [
      ["Which image formats work?", "Anything your browser can open, which covers JPG, PNG, WebP and GIF. HEIC photos from an iPhone usually work in Safari; elsewhere, export them as JPG first."],
      ["Can I add a signature?", "You can add a picture of your signature: sign on white paper, take a photo, and place it on the page. This is a visual signature, not a certified digital signature."],
      ["Can I paste a screenshot?", "Yes. Copy an image or take a screenshot to your clipboard, then press Ctrl or Cmd V while the PDF is open."],
      ["Can I put the image behind the text?", "Yes. Select it and choose Send to back (Ctrl or Cmd [). Bring to front works the other way."],
      ["Will a big photo make the PDF huge?", "It can, because the image is kept at the quality you added. If the saved file is too large, run it through Compress PDF afterwards."],
    ],
  },
  {
    slug: "highlight-pdf", category: "pdf", status: "live", startTool: "highlight", faqOnly: true,
    guide: "/articles/how-to-edit-a-pdf",
    related: ["pdf-editor", "add-text-to-pdf", "whiteout-pdf", "pdf-to-images"],
    icon: "highlighter",
    name: "Highlight PDF",
    title: "Highlight a PDF Online, Free",
    h1: "Highlight a PDF",
    promise: "Mark the lines that matter in a highlighter colour, then save a copy to share. Nothing is uploaded.",
    description: "Highlight text in a PDF in your browser: drag over any line, pick a colour, add a note beside it, then save as PDF. Free, no upload, no sign-up.",
    blurb: "Drag over the lines that matter, pick a colour, then save a highlighted copy.",
    tag: "Editor",
    keywords: [],
    features: ["Drag to highlight", "Several highlighter colours", "See-through, so the text stays readable", "Add notes and boxes beside highlights"],
    steps: [
      "Open the PDF. The highlighter is already selected.",
      "Drag across the words you want to mark. Change the colour in the side panel.",
      "Add a note with the text tool if you like, then save as PDF.",
    ],
    faq: [
      ["Can I change the highlight colour?", "Yes. Select a highlight and pick another colour in the side panel. Highlights blend with the page, so the text underneath stays readable."],
      ["Does it highlight word by word?", "No. You drag a highlight band over the area you want, like a real highlighter pen. You can resize it afterwards to fit the words exactly."],
      ["Can I add a comment to a highlight?", "You can add a text note or a box next to it. These become part of the page, not pop-up PDF comments."],
      ["Can I remove a highlight?", "Yes. Click it and press Delete, or undo with Ctrl or Cmd Z."],
      ["Is this good for revision notes and contracts?", "Yes. Highlight the key clauses or definitions and save a copy to share, without sending the file to an online service."],
    ],
  },
  {
    slug: "whiteout-pdf", category: "pdf", status: "live", startTool: "whiteout", faqOnly: true,
    guide: "/articles/how-to-edit-a-pdf",
    related: ["pdf-editor", "add-text-to-pdf", "highlight-pdf", "add-image-to-pdf"],
    icon: "eraser",
    name: "Whiteout PDF",
    title: "White Out or Replace Text in a PDF, Free",
    h1: "White out or replace text in a PDF",
    promise: "Cover a mistake with a white patch, or retype the line itself. Free, and the file never leaves your device.",
    description: "White out parts of a PDF or replace the wording: cover areas with a white patch, or click a line and retype it. Free, no upload. Not for redaction.",
    blurb: "Cover a mistake with a white patch, or click the line and retype it.",
    tag: "Editor",
    keywords: [],
    features: ["Drag to draw a white patch", "Change the patch colour to match a tinted page", "Retype existing lines instead of covering them", "Add new text on top of a patch"],
    steps: [
      "Open the PDF. The eraser is already selected.",
      "Drag over what you want to hide. To change wording instead, click the line and retype it.",
      "Type the replacement on top if needed, then save as PDF.",
    ],
    faq: [
      ["Should I white out or retype?", "If the PDF has real text, retyping is cleaner: click the line and change it, and the old words are replaced. Use a white patch for pictures, logos, stamps, or scanned pages with no text layer."],
      ["Is whiting out the same as redacting?", "No. A white patch hides content on screen and in print, but anything underneath it, such as an image or a scanned page, can still be in the saved file. For sensitive information use a proper redaction tool."],
      ["What if the page isn't white?", "Select the patch and change its fill colour in the side panel. The colour picker can sample a colour straight from the page."],
      ["Can I white out text on a scanned PDF?", "Yes. Drag a patch over the area, then add new text on top. The scan underneath is not changed."],
      ["Can I undo a patch?", "Yes. Select it and press Delete, or undo with Ctrl or Cmd Z, any time before you save."],
    ],
  },
  {
    slug: "merge-pdf", category: "pdf", status: "live",
    guide: "/articles/how-to-merge-pdf-files",
    related: ["split-pdf", "organise-pdf", "compress-pdf", "pdf-editor", "image-to-pdf"],
    icon: "combine",
    name: "Merge PDF",
    title: "Merge PDF Files Online Free",
    description: "Merge PDF files free in your browser: combine PDFs into one, drag to reorder and pick pages from each file. No upload, no sign up, no watermark.",
    blurb: "Combine several PDFs into one. Drag them into order, pick pages from each and download a single PDF.",
    promise: "Combine PDFs into one file. Drag them into order, pick pages from each, then download.",
    tag: "New",
    keywords: ["merge pdf", "merge pdf files free", "merge pdfs free", "combine pdf", "join pdf files", "merge pdf online free", "combine pdf files into one"],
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
    guide: "/articles/how-to-split-a-pdf",
    related: ["merge-pdf", "organise-pdf", "pdf-to-images", "compress-pdf", "pdf-editor"],
    icon: "split",
    name: "Split PDF",
    title: "Split PDF Online Free",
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
    guide: "/articles/free-pdf-tools-guide",
    related: ["rotate-pdf", "delete-pdf-pages", "merge-pdf", "split-pdf", "pdf-editor"],
    icon: "layout-grid",
    name: "Organise PDF",
    title: "Organise PDF: Rotate, Reorder, Delete Pages",
    description: "Organise (or organize) PDF pages in your browser: drag to reorder, rotate, delete, duplicate, add blank pages or pages from another PDF. Undo anything. No upload.",
    blurb: "Reorder, rotate, delete and duplicate pages, add blank pages or pages from another PDF. Undo anything.",
    promise: "See every page, then drag to reorder, rotate, delete, duplicate or add pages. Undo anything.",
    tag: "New",
    keywords: ["organise pdf", "organize pdf", "reorder pdf pages", "rearrange pdf pages", "rearrange pdf"],
    features: ["Drag to reorder, or use the keyboard", "Rotate without losing quality", "Delete, duplicate and select many pages at once", "Add blank pages or pages from another PDF", "Undo and redo with Ctrl/Cmd+Z"],
    steps: ["Drop a PDF on the page.", "Drag pages into order, and rotate, delete or add pages.", "Download the organised PDF."],
    faq: [
      ["How do I rotate a PDF?", "Drop the PDF here, select the pages you want to turn (or all of them) and press R or the rotate button. Then download. The rotation is saved in the file, so it opens the right way up everywhere."],
      ["How do I delete pages from a PDF?", "Select the pages and press Delete, or use the bin button. Undo with Ctrl/Cmd+Z if you change your mind, then download the shorter PDF."],
      ["Does rotating lower the quality?", "No. Rotation just changes the page's direction setting. Nothing is redrawn, so text stays sharp and selectable."],
      ["Can I use the keyboard?", "Yes. Arrow keys move between pages, Alt+arrow moves a page, Space selects, R rotates, Delete removes, and Ctrl/Cmd+Z undoes."],
      ["Does it work with big PDFs?", "Yes. Previews load as you scroll, so even a few hundred pages stays smooth."],
    ],
  },
  // Intent pages for the two biggest Organise searches: same tool, own copy and FAQ.
  {
    slug: "rotate-pdf", category: "pdf", status: "live",
    guide: "/articles/free-pdf-tools-guide",
    related: ["organise-pdf", "delete-pdf-pages", "split-pdf", "merge-pdf"],
    icon: "rotate-cw",
    name: "Rotate PDF",
    h1: "Rotate PDF pages",
    title: "Rotate PDF Pages Online Free, No Upload",
    description: "Rotate PDF pages in your browser: turn one page, a few, or the whole PDF left or right and save it. No quality loss, no upload, no sign up, no watermark.",
    blurb: "Turn sideways or upside-down pages the right way up, one page or all of them, and save the PDF.",
    promise: "Turn one page or the whole PDF the right way up, then download. Nothing is re-drawn, so nothing gets blurry.",
    tag: "New",
    keywords: ["rotate pdf", "rotate pdf pages", "rotate pdf online free", "rotate pdf and save", "turn pdf sideways", "rotate one page in pdf"],
    features: ["Rotate one page, a few, or all of them", "Left or right, in 90 degree steps", "No quality loss: pages are never turned into images", "Rotation is saved in the file, so it opens the right way everywhere", "Reorder or delete pages while you're there"],
    steps: ["Drop a PDF on the page.", "Select the pages to turn (or Select all) and press R or the rotate buttons.", "Download the rotated PDF."],
    faq: [
      ["How do I rotate just one page?", "Hover the page and use its rotate left or rotate right button. Only that page turns."],
      ["How do I rotate the whole PDF?", "Choose Select all, then press R (or the rotate button in the toolbar) until the pages are the right way up."],
      ["Will the rotation stay when I open it elsewhere?", "Yes. The rotation is written into the PDF, so it opens the right way up in Adobe Reader, Preview, Chrome and on phones."],
      ["Does rotating lower the quality?", "No. Only the page's direction setting changes. Text stays sharp and selectable."],
    ],
  },
  {
    slug: "delete-pdf-pages", category: "pdf", status: "live",
    guide: "/articles/free-pdf-tools-guide",
    related: ["organise-pdf", "split-pdf", "rotate-pdf", "merge-pdf"],
    icon: "trash-2",
    name: "Delete PDF pages",
    h1: "Delete pages from a PDF",
    title: "Delete Pages from PDF Online Free",
    description: "Delete pages from a PDF in your browser: tap the pages you don't want, remove them and download the shorter PDF. Undo anything. No upload, no sign up.",
    blurb: "Remove blank, duplicate or unwanted pages from a PDF and download the shorter file.",
    promise: "Pick the pages you don't want, remove them, and download the shorter PDF. Undo if you change your mind.",
    tag: "New",
    keywords: ["delete pages from pdf", "remove pages from pdf", "delete pdf pages", "remove a page from pdf", "pdf page remover"],
    features: ["Select many pages at once with Shift+click", "Delete with one key or the bin button", "Undo and redo", "Text, links and form fields on the kept pages stay as they were"],
    steps: ["Drop a PDF on the page.", "Select the pages you don't want and press Delete.", "Download the shorter PDF."],
    faq: [
      ["How do I delete several pages at once?", "Tick the first page, then Shift+click the last to select a range, or Ctrl/Cmd+click to pick pages one by one. Press Delete."],
      ["Can I get a deleted page back?", "Yes, until you close the page. Press Ctrl/Cmd+Z to undo."],
      ["Is the original file changed?", "No. You download a new copy without those pages. The original stays as it was."],
      ["What if I only want to keep a few pages?", "Split PDF is quicker for that: type the pages to keep, like 1-3, 7, and download them as a new PDF."],
    ],
  },
  // Sign: the editor opened with the image tool, with signing copy.
  {
    slug: "sign-pdf", category: "pdf", status: "live", startTool: "image", faqOnly: true,
    guide: "/articles/how-to-sign-a-pdf",
    related: ["fill-pdf", "pdf-editor", "add-text-to-pdf", "add-image-to-pdf"],
    icon: "signature",
    name: "Sign PDF",
    h1: "Sign a PDF",
    title: "Sign PDF Online Free, No Printing",
    description: "Sign a PDF without printing: add a picture of your signature, type your name and the date, then save. Free, no upload, no sign up, no watermark.",
    blurb: "Put your signature on a PDF without printing or scanning, then add your name and the date.",
    promise: "Add your signature, name and date to a PDF without printing it. Your file never leaves your device.",
    tag: "New",
    keywords: ["sign pdf", "sign pdf online free", "sign a pdf without printing", "add signature to pdf", "e-sign pdf free", "electronic signature pdf"],
    features: ["Add a photo or PNG of your signature", "Resize and drag it onto the signature line", "Type your name and the date next to it", "Reuse the same signature on several pages", "No printer or scanner needed"],
    steps: [
      "Sign on white paper and take a photo, or save your signature as a PNG.",
      "Open the PDF. The image tool is ready: click the signature line and choose your signature image.",
      "Resize it, add your name and date with the text tool (T), then Save as PDF.",
    ],
    faq: [
      ["How do I sign a PDF without printing it?", "Take a photo of your signature on white paper, open the PDF here, click the signature line and choose the photo. Drag the corners to size it, then save. No printer or scanner needed."],
      ["Is this a legal electronic signature?", "In the UK, EU and US a typed or pictured signature is usually accepted for everyday documents like letters, forms and tenancy paperwork. It is not a certified digital signature, so for contracts that require one, use a dedicated e-signature service."],
      ["How do I make the signature background see-through?", "Sign with a dark pen on plain white paper and take the photo in good light, so the background is almost white. A PNG with a transparent background looks best of all."],
      ["Can I add the date and my name?", "Yes. Press T for the text tool, click next to the signature and type. Pick a handwriting-style font if you like."],
      ["Does it work on iPhone?", "Yes. Open the PDF in Safari, tap the signature line and pick the photo from your library."],
      ["Is my signature uploaded?", "No. The PDF and your signature image are handled in your browser and never sent to a server."],
      ["The PDF has form fields. Can I fill them in too?", "Yes. Use Fill PDF form to type into the fields first, download it, then open that copy here to sign."],
    ],
  },
  {
    slug: "fill-pdf", category: "pdf", status: "live",
    guide: "/articles/how-to-sign-a-pdf",
    related: ["sign-pdf", "add-text-to-pdf", "pdf-editor", "protect-pdf"],
    icon: "clipboard-pen-line",
    name: "Fill PDF form",
    h1: "Fill in a PDF form",
    title: "Fill PDF Forms Online Free, No Upload",
    description: "Fill in PDF forms in your browser: type into text boxes, tick checkboxes, pick options and download the completed PDF. Optional flatten. No upload, no sign up.",
    blurb: "Type into a PDF form's boxes, tick its checkboxes and pick its options, then download the filled PDF.",
    promise: "Fill in every box, tick and dropdown in a PDF form, then download it. Your answers stay on your device.",
    tag: "New",
    keywords: ["fill pdf", "fill pdf form", "fill pdf online free", "fillable pdf", "fill out pdf form", "complete pdf form online"],
    features: ["Text boxes, checkboxes, radio buttons and dropdowns", "Fields listed in page order with their labels", "Optional flatten, so answers can't be changed", "Forms without fields: type on them in the editor", "Your answers never leave your device"],
    steps: ["Drop a PDF form on the page.", "Fill in the fields shown in the list.", "Download the completed PDF."],
    faq: [
      ["What if my PDF has no fillable fields?", "Many forms are just printed lines. Open it in Add text to PDF instead, click on each line and type. The tool tells you when a PDF has no fields."],
      ["What does flatten mean?", "Flattening turns your answers into normal page content, so they can't be edited and look the same in every app. Leave it off if someone else still needs to fill in parts."],
      ["Will my answers show in Adobe Reader and on phones?", "Yes. Values are saved into the form fields with their appearance, so they show in Adobe Reader, Preview, Chrome and mobile viewers."],
      ["Can I sign the form too?", "Yes. Download the filled form, then open it in Sign PDF to add your signature."],
      ["Does it work with password-protected forms?", "Remove the password with Unlock PDF first, fill the form, then protect it again if you need to."],
    ],
  },
  {
    slug: "image-to-pdf", oldSlug: "image-to-pdf", category: "pdf", status: "live",
    guide: "/articles/how-to-convert-images-to-pdf",
    related: ["merge-pdf", "organise-pdf", "compress-pdf", "pdf-editor"],
    icon: "file-image",
    name: "Image to PDF",
    h1: "JPG to PDF converter",
    title: "JPG and PNG to PDF Converter",
    description: "Turn JPG, PNG and other images into one PDF in your browser, one page per image. Download straight away, or crop and arrange pages first. No upload.",
    blurb: "Turn one or more images into a PDF, one page each. Download it straight away, or crop, resize and rearrange in the PDF editor first.",
    promise: "Convert JPG, PNG and other images to PDF. Pick one or more and get a PDF with one page per image. Want to crop or rearrange first? Open them in the PDF editor.",
    tag: "New · Beta",
    keywords: ["jpg to pdf", "image to pdf", "png to pdf", "convert jpg to pdf free", "convert images to pdf", "photo to pdf", "screenshot to pdf"],
    features: ["JPG, PNG, WebP and more", "One page per image", "Combine many images into one PDF", "Crop and rearrange in the PDF editor"],
    steps: ["Drop your images on the page.", "Pick a page size, orientation and margin.", "Download the PDF."],
    faq: [
      ["How do I save a screenshot as a PDF?", "Take the screenshot as usual (it saves as a PNG), drop it on this page and download the PDF. Several screenshots become one PDF with a page each."],
      ["Can I convert JPG to PDF for free?", "Yes. It is free with no sign up, no watermark and no limit on images. Photos from your phone camera work too."],
    ],
  },
  {
    slug: "compress-pdf", oldSlug: "compress-pdf", category: "pdf", status: "live",
    guide: "/articles/how-to-compress-a-pdf",
    related: ["merge-pdf", "split-pdf", "organise-pdf", "pdf-editor"],
    icon: "file-archive",
    name: "Compress PDF",
    title: "Compress PDF Online Free, Reduce File Size",
    description: "Compress PDF online free and reduce PDF file size for email, WhatsApp or upload forms, without uploading it. Text stays sharp. Runs in your browser.",
    blurb: "Make a PDF smaller for email or upload. Images are shrunk, text stays sharp and selectable. Your file never leaves your browser.",
    promise: "Shrink a PDF for email or upload. Images are resized and recompressed, text stays sharp and selectable.",
    tag: "New · Beta",
    keywords: ["compress pdf", "compress pdf online free", "reduce pdf file size", "compress pdf without upload", "compress pdf for email", "compress pdf to 1mb", "compress pdf to 500kb", "compress pdf to 200kb", "compress pdf to 100kb", "shrink pdf", "pdf compressor"],
    features: ["Several compression levels", "Images resized and recompressed", "Text stays sharp and selectable", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Pick how much to compress it.", "Download the smaller PDF."],
    faq: [
      ["How do I compress a PDF to 100 KB, 200 KB, 500 KB or 1 MB?", "Start with Balanced and check the new size. If it is still too big, pick Strong, then Max. Photo-heavy PDFs shrink the most. A long PDF that is mostly text may not reach 100 KB, so split it first and send only the pages you need."],
      ["How do I compress a PDF for email?", "Most email services cap attachments at about 20 to 25 MB. Balanced is usually enough to get under that and still look good on screen."],
      ["How do I compress a PDF for WhatsApp?", "WhatsApp accepts large documents, but smaller files send faster on mobile data. Use Strong for a quick send, or Max if the recipient only needs to read it."],
      ["Can I compress a PDF without uploading it?", "Yes. Compression runs in your browser, so the file never leaves your device. That makes it safe for payslips, bank statements and ID documents."],
    ],
  },
  {
    slug: "pdf-to-images", oldSlug: "pdf-to-images", category: "pdf", status: "live",
    guide: "/articles/how-to-convert-pdf-to-images",
    related: ["split-pdf", "organise-pdf", "image-to-pdf", "compress-pdf"],
    icon: "images",
    name: "PDF to images",
    h1: "PDF to JPG, PNG or WebP",
    title: "PDF to JPG, PNG or WebP Images",
    description: "Turn PDF pages into PNG, JPG or WebP images in your browser. Pick pages and resolution, download one image or a ZIP. No upload, no sign up.",
    blurb: "PDF to JPG, PNG or WebP: turn PDF pages into images. Pick the pages and resolution, then download one image or a ZIP. Your file never leaves your browser.",
    promise: "Convert PDF to JPG, PNG or WebP images. Pick pages and resolution, download one image or a ZIP.",
    tag: "New · Beta",
    keywords: ["pdf to jpg", "pdf to png", "convert pdf to png", "pdf to image", "save pdf as jpeg", "pdf to jpg without upload", "convert pdf to images", "pdf to webp"],
    features: ["PNG, JPG and WebP", "72, 150 or 300 DPI", "Pick pages or a range", "One image or a ZIP of all pages"],
    steps: ["Drop a PDF on the page.", "Pick the format, resolution and pages.", "Download one image or a ZIP."],
    faq: [
      ["How do I save a PDF as a JPEG?", "Pick JPG as the format, choose the pages and download. JPG and JPEG are the same format."],
      ["Should I convert my PDF to PNG or JPG?", "PNG keeps text and diagrams crisp. JPG makes smaller files for photos. WebP is smaller still and works in all modern browsers."],
    ],
  },
  {
    slug: "pdf-to-word", category: "pdf", status: "live",
    related: ["word-to-pdf", "pdf-to-html", "pdf-editor", "pdf-to-images"],
    icon: "file-text",
    name: "PDF to Word",
    title: "PDF to Word, Keeps the Layout",
    description: "Convert a PDF into an editable Word (.docx) file that keeps its layout, fonts, colours and images. Runs in your browser, so your file is never uploaded.",
    blurb: "Turn a PDF into an editable Word document that looks like the original. Runs in your browser, so your file is never uploaded.",
    promise: "Turn a PDF into a Word file that looks the same, with editable text. Download it as a .docx.",
    tag: "New · Beta",
    keywords: ["pdf to word", "convert pdf to word", "pdf to docx", "pdf to word converter free"],
    features: ["Keeps layout, fonts and colours", "Editable text in Word", "Downloads as .docx", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Wait a few seconds.", "Download the Word file."],
  },
  {
    slug: "word-to-pdf", category: "pdf", status: "live",
    related: ["pdf-to-word", "merge-pdf", "compress-pdf", "protect-pdf"],
    icon: "file-output",
    name: "Word to PDF",
    h1: "Word to PDF converter",
    title: "Word to PDF Converter Free, No Upload",
    description: "Convert Word (.docx) to PDF in your browser: preview the document, then save it as a PDF. Free, no upload, no sign up, no watermark.",
    blurb: "Turn a Word .docx file into a PDF. Check the preview, then save it as a PDF from your browser.",
    promise: "Turn a Word document into a PDF. Preview it, then save. Your file never leaves your device.",
    tag: "New · Beta",
    keywords: ["word to pdf", "convert word to pdf", "docx to pdf", "word to pdf converter free", "doc to pdf", "convert docx to pdf without upload"],
    features: ["Reads .docx from Word, Google Docs and LibreOffice", "Keeps headings, fonts, colours, tables, lists and images", "Page size and margins from the document", "Selectable text in the PDF", "File never leaves your device"],
    steps: ["Drop a .docx file on the page.", "Check the preview.", "Choose Save as PDF and pick \"Save as PDF\" in your browser's print dialog."],
    limits: [
      "Only .docx. Old .doc files need saving as .docx first (File, Save As in Word).",
      "Layout is close to Word's but not identical: complex text boxes, SmartArt and some headers and footers may shift.",
      "Saving goes through the print dialog, like the PDF editor.",
    ],
    faq: [
      ["Can it convert .doc files?", "Not old .doc files. Open the file in Word, Google Docs or LibreOffice and save it as .docx first, then drop that here."],
      ["Will it look exactly like Word?", "Close, but not pixel perfect. Text, headings, tables, lists and images come across well. Floating text boxes and SmartArt may move. Check the preview before you save."],
      ["How do I convert a Google Doc to PDF?", "In Google Docs choose File, Download, Microsoft Word (.docx), then drop that file here. Or use File, Download, PDF directly in Google Docs."],
      ["Is the text selectable in the PDF?", "Yes. It is real text, not a picture, so it can be searched and copied."],
    ],
  },
  {
    slug: "add-page-numbers", category: "pdf", status: "live",
    guide: "/articles/free-pdf-tools-guide",
    related: ["watermark-pdf", "merge-pdf", "organise-pdf", "pdf-editor"],
    icon: "list-ordered",
    name: "Add page numbers",
    title: "Add Page Numbers to PDF Online Free",
    description: "Add page numbers to a PDF in your browser. Pick the position and style, start at any number and skip the cover. No upload, no sign up, no watermark.",
    blurb: "Number every page of a PDF. Pick the position and style, start at any number and skip the cover page.",
    promise: "Number every page. Pick where the numbers go and how they look, then download.",
    tag: "New",
    keywords: ["add page numbers to pdf", "number pdf pages", "pdf page numbering", "insert page numbers in pdf"],
    features: ["Six positions: top or bottom, left, centre or right", "Styles: 1, Page 1, or 1 of 10", "Start at any number", "Skip the cover page", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Pick the position, style and starting number.", "Download the numbered PDF."],
    faq: [
      ["Can I skip the cover page?", "Yes. Tick \"Skip the first page\" and numbering starts on page 2, beginning at the number you choose."],
      ["Does it change the rest of the page?", "No. The numbers are drawn on top. Text stays sharp and selectable and nothing is re-rendered."],
      ["Do rotated pages work?", "Yes. Numbers are placed as you see the page, so they read the right way up on landscape and rotated pages."],
    ],
  },
  {
    slug: "watermark-pdf", category: "pdf", status: "live",
    guide: "/articles/free-pdf-tools-guide",
    related: ["add-page-numbers", "pdf-editor", "compress-pdf", "merge-pdf"],
    icon: "stamp",
    name: "Watermark PDF",
    title: "Watermark PDF Online Free, No Upload",
    description: "Add a text watermark like DRAFT or CONFIDENTIAL, or your logo, to every page of a PDF. Preview it live and set the opacity. Runs in your browser, no upload.",
    blurb: "Stamp DRAFT, CONFIDENTIAL or your logo on every page of a PDF. See it live as you set the opacity.",
    promise: "Add text or your logo to every page. Adjust it on a live preview, then download.",
    tag: "New",
    keywords: ["watermark pdf", "add watermark to pdf", "pdf watermark free", "add logo to pdf", "image watermark pdf", "confidential watermark pdf", "draft watermark pdf"],
    features: ["Any text, like DRAFT or CONFIDENTIAL", "Or your logo: PNG transparency is kept", "Live preview on every page", "Adjustable opacity, size and position", "File never leaves your device"],
    steps: ["Drop a PDF on the page.", "Type the text or choose a logo, then adjust it on the preview.", "Download the watermarked PDF."],
    faq: [
      ["Can someone remove the watermark?", "A text watermark is a deterrent, not protection. Someone with a PDF editor could delete it. For anything sensitive, share as few copies as possible."],
      ["Can I add my logo as a watermark?", "Yes. Choose Image, pick your logo, then set its size, position and opacity on the live preview. A PNG with a transparent background looks best. The logo is stored once in the PDF, so the file barely grows."],
      ["Will the watermark hide my text?", "No. It is semi-transparent and drawn on top, so the page underneath stays readable and selectable."],
    ],
  },
  {
    slug: "protect-pdf", category: "pdf", status: "live",
    guide: "/articles/how-to-password-protect-a-pdf",
    related: ["unlock-pdf", "watermark-pdf", "compress-pdf", "pdf-editor"],
    icon: "lock",
    name: "Protect PDF",
    title: "Password Protect PDF Online Free, No Upload",
    description: "Password protect a PDF with AES-256 encryption in your browser. Optionally block printing and copying. Your file and password are never uploaded.",
    blurb: "Add a password to a PDF with AES-256 encryption. Optionally block printing and copying.",
    promise: "Add a password so only people who know it can open the PDF.",
    tag: "New",
    keywords: ["password protect pdf", "how to password protect a pdf document", "encrypt pdf", "lock pdf", "add password to pdf"],
    features: ["AES-256 encryption", "Optionally block printing or copying text", "Works in any PDF reader", "File and password never leave your device"],
    steps: ["Drop a PDF on the page.", "Type a password twice.", "Download the protected PDF."],
    faq: [
      ["How strong is the protection?", "It uses AES-256, the strongest encryption in the PDF standard. A long password (12 or more characters, or a few random words) makes it very hard to break."],
      ["What if I forget the password?", "There is no way to recover it, here or anywhere else. Keep an unprotected copy somewhere safe."],
      ["Is my password sent anywhere?", "No. Encryption happens in your browser with qpdf compiled to WebAssembly. Neither the file nor the password leaves your device."],
    ],
  },
  {
    slug: "unlock-pdf", category: "pdf", status: "live",
    guide: "/articles/how-to-password-protect-a-pdf",
    related: ["protect-pdf", "pdf-editor", "merge-pdf", "compress-pdf"],
    icon: "lock-open",
    name: "Unlock PDF",
    title: "Unlock PDF: Remove a PDF Password Free",
    description: "Remove the password from a PDF you can open, so you don't have to type it every time. Runs in your browser: your file and password are never uploaded.",
    blurb: "Remove the password from a PDF you know the password for, so it opens without one.",
    promise: "Type the password once and get a copy that opens without it.",
    tag: "New",
    keywords: ["unlock pdf", "remove password from pdf", "pdf password remover", "decrypt pdf"],
    features: ["Removes open passwords and print or copy limits", "Text, images and links stay as they were", "File and password never leave your device"],
    steps: ["Drop a password-protected PDF on the page.", "Type its password.", "Download the unlocked PDF."],
    faq: [
      ["Can it unlock a PDF if I don't know the password?", "No. You need the password. This tool removes a password you already have, it doesn't guess or crack it."],
      ["Why unlock a PDF?", "Bank statements and payslips often arrive with a password. Removing it means you don't type it every time, and other tools like Merge and Compress can open the file."],
      ["Is it safe?", "Yes. The file is decrypted in your browser and nothing is uploaded, so the password and the contents stay on your device."],
    ],
  },
  {
    slug: "pdf-to-html", oldSlug: "pdf-to-html", category: "pdf", status: "live",
    guide: "/articles/how-to-convert-pdf-to-html",
    related: ["pdf-editor", "split-pdf", "merge-pdf", "pdf-to-images"],
    icon: "file-code",
    name: "PDF to HTML",
    title: "PDF to HTML, Keeps Layout and Fonts",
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
    related: ["screenshot-scrubber", "text-scrubber", "pdf-scrubber"],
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
    related: ["pdf-scrubber", "secret-checker", "screenshot-scrubber", "remove-photo-metadata"],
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
  // Veilmend tools being built (topic/veilmend). Each owner flips its own entry to "live" and fills the copy.
  {
    slug: "pdf-scrubber", category: "privacy", status: "live",
    related: ["text-scrubber", "secret-checker", "screenshot-scrubber"],
    icon: "file-lock",
    name: "PDF scrubber for AI",
    title: "Remove Personal Info from PDF Before Using AI",
    description: "Find emails, phone numbers, card numbers, names and keys in a PDF, review each match, then export clean text or a clean PDF for ChatGPT, Claude or Gemini. Runs in your browser.",
    blurb: "Find personal details in a PDF, review each one, then export clean text or a clean PDF before you share it with AI.",
    promise: "Open a PDF, check what it gives away, and get a clean copy to paste or upload into ChatGPT, Claude or Gemini.",
    tag: "New",
    keywords: ["remove personal info from pdf", "redact pdf for chatgpt", "anonymise pdf", "pdf pii scrubber", "ai privacy pdf"],
    features: ["Emails, phones, cards, IBANs, NI numbers, postcodes and keys", "Review every match in context, keep or hide it", "Your own custom words", "Clean text with placeholders or blocks", "Clean PDF with the hidden text removed"],
    steps: ["Open a PDF. It's read on your device.", "Review the matches, add any names, and keep anything that isn't private.", "Copy the clean text or download a clean PDF, then check it before you share."],
    faq: [
      ["Is my PDF uploaded?", "No. The file is read in your browser and never leaves your device. Close the tab and it's gone."],
      ["Does it catch everything?", "No tool can promise that. It finds common patterns, but it can't know every name or read text inside pictures. Add your own words and check the result before sharing."],
      ["How is the clean PDF made?", "Every page is turned into an image with the hidden details painted out, so the hidden text is removed rather than covered and the pages can't be searched or selected. Document details like title and author are removed too."],
      ["What about scanned PDFs?", "Scans are pictures of text with no text layer, and this tool doesn't do OCR, so it can't find anything in them. It tells you when a page has no text."],
    ],
  },
  {
    slug: "screenshot-scrubber", category: "privacy", status: "live",
    related: ["remove-photo-metadata", "text-scrubber", "pdf-scrubber"],
    icon: "scan-eye",
    name: "Screenshot scrubber",
    title: "Hide Personal Info in Screenshots Free",
    description: "Cover emails, phone numbers, card numbers and other personal details in a screenshot before you share it. Text is found on your device, you check every box, and the saved copy has no hidden metadata.",
    blurb: "Find and cover emails, phone numbers and card numbers in a screenshot, check each box, then save a clean copy.",
    promise: "Drop a screenshot. Personal details are found on your device and covered with solid boxes. Check them, add your own, save a clean copy.",
    tag: "New",
    keywords: ["hide personal info in screenshot", "redact screenshot", "blur text in screenshot", "remove personal details from image", "screenshot redaction tool"],
    features: ["Reads text on your device, nothing uploaded", "Emails, phone numbers, cards, IBANs, NI numbers, postcodes, keys", "Solid boxes for text, blur or pixelate if you choose", "Draw, move, resize and delete boxes", "Saved copy has no location, camera or other metadata"],
    steps: ["Drop, paste or choose a screenshot or photo.", "Check each suggested box, turn off any you don't need and draw boxes over anything that was missed.", "Download the clean copy as PNG or JPEG."],
    faq: [
      ["Is my screenshot uploaded?", "No. The picture is read and covered in your browser. The text reader is downloaded from this site the first time you use it, and nothing you open is sent anywhere."],
      ["Why solid boxes instead of blur?", "Blurred or pixelated text can sometimes be worked out again, especially short things like numbers. A solid box replaces the pixels completely, so it's the default for text. Blur is fine for faces and backgrounds."],
      ["Does it find everything?", "No tool can promise that. Small, faint, stylised or handwritten text can be misread, and names are hard to spot automatically. Add names in the words box, look over the whole picture and draw boxes over anything that was missed."],
      ["What happens to the photo's metadata?", "The clean copy is drawn again from scratch, so location, camera, date and other hidden data in the original are not carried over. The file is checked for leftover metadata before it's saved."],
    ],
  },
  {
    slug: "secret-checker", category: "privacy", status: "live",
    related: ["text-scrubber", "pdf-scrubber", "screenshot-scrubber", "remove-photo-metadata"],
    icon: "key-round",
    name: "Secret checker",
    title: "Check Code and Logs for Leaked API Keys Free",
    description: "Paste code, logs or a .env file, or drop a text file, to find API keys, tokens, passwords and private keys. Secrets are shown masked. Copy a redacted version. Runs in your browser.",
    blurb: "Find API keys, tokens and private keys in code, logs and config files, then copy a redacted version.",
    promise: "Paste code or logs, or drop a file. See every key and token by line, masked, then copy a redacted version.",
    tag: "New",
    keywords: ["check code for api keys", "find leaked secrets", "secret scanner online", "detect api keys in logs", "redact api keys"],
    features: ["API keys and tokens: OpenAI, Anthropic, AWS, GitHub, GitLab, Google, Slack, Stripe", "Private key blocks, JWTs and keys in links", "Passwords and secrets in config files", "Type, severity, line and column for each", "Secrets always shown masked", "Copy or download a redacted version"],
    steps: ["Paste code, logs or config, or drop a text file up to 10 MB.", "Check each finding: select it to see the line, with the secret masked.", "Copy or download the redacted version, then rotate any real key that was exposed."],
    faq: [
      ["Is my text uploaded?", "No. The check runs in your browser, in this tab. Nothing is stored or sent, and refreshing the page clears it."],
      ["Does it find every secret?", "No tool can. It looks for common key and token formats and for values named like secrets in config files. It can miss unusual keys and flag harmless strings, so always read the result."],
      ["Why are the secrets masked?", "So the results never show a full key on screen, in a screenshot or in a screen share. You see enough of the start and end to recognise it."],
      ["I found a real key. Is redacting enough?", "No. Rotate or revoke the key with the provider. If it was ever committed, shared or logged, it's still in history and copies, so treat it as exposed."],
    ],
  },
  {
    slug: "redact-pdf", category: "pdf", status: "live", crossList: ["privacy"],
    related: ["pdf-scrubber", "whiteout-pdf", "compress-pdf", "protect-pdf"],
    icon: "square-dashed",
    name: "Redact PDF",
    h1: "Redact a PDF",
    title: "Redact PDF Online Free, No Upload",
    description: "Black out names, numbers and addresses in a PDF so the text underneath is removed, not just covered. Search, find personal details, review, download. No upload.",
    blurb: "Black out text in a PDF and remove what's underneath, not just cover it. Search, review every box, then download a flattened copy.",
    promise: "Black out text and remove what's underneath. Every page is rebuilt as an image, so the hidden words are gone from the file.",
    tag: "New · Beta",
    keywords: ["redact pdf", "redact pdf free", "redact pdf online", "black out text in pdf", "remove text from pdf permanently", "redact pdf without acrobat", "redact pdf without upload"],
    features: ["Draw boxes, search a word, or find personal details", "Review every box before saving", "Every page is rebuilt as an image, so the text underneath is removed", "Metadata, attachments, scripts, hidden layers and form data are not carried over"],
    steps: [
      "Open the PDF. It stays on your device.",
      "Draw boxes over what to hide, search for a word, or let it find personal details. Review the list.",
      "Download the redacted PDF and check it before you share it.",
    ],
    faq: [
      ["Is the text under the black box really gone?", "Yes. Every page is rendered to an image with the black boxes painted in, and a new PDF is built from those images only. The original text, fonts and other content are not copied, so nothing is left under the boxes. The trade-off is that text in the result can't be selected or searched."],
      ["What else is removed?", "Everything except the page images: document metadata such as title and author, attachments, JavaScript, hidden layers, bookmarks, links, comments and form fields. Filled-in form values stay visible as part of the image."],
      ["Will it find every name and number?", "No tool can promise that. The finder catches common formats such as emails, phone numbers, card numbers and National Insurance numbers, but it can miss things, especially names and scanned text. Review every page before you share the file."],
      ["How is this different from whiting out?", "A white or black patch drawn on top leaves the original text in the file, where it can be copied out. Redaction here removes it by rebuilding the page as an image."],
      ["Does it work on password-protected PDFs?", "Yes, if you know the password. The result is saved without a password, so protect it again if you need to."],
      ["Why can't I select the text afterwards?", "Because the result is made of images of your pages. Keeping real text would mean copying parts of the original file, and that is how hidden content slips through. If you need searchable text, keep an unredacted copy for yourself."],
      ["Is my PDF uploaded?", "No. Everything runs in your browser and the file never leaves your device."],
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
  {
    slug: "image-editor", category: "image", status: "live", icon: "image",
    name: "Image editor", navName: "Image editor",
    aliases: ["/tools/image/photo-editor", "/photo-editor"],
    title: "Free Photo Editor Online, No Upload",
    description: "Edit photos in your browser: crop, adjust, add text and blur. Remove backgrounds and objects, upscale and blur faces with on-device AI. Nothing uploaded.",
    related: ["remove-background", "compress-image", "resize-image", "convert-image", "remove-photo-metadata"],
    blurb: "Crop, adjust, filters, text, arrows, blur and on-device AI in one private editor.",
    promise: "A full photo editor that runs on your device. Crop, fix the light, add text or blur private bits, then save. Nothing is uploaded.",
    tag: "New",
    keywords: ["photo editor", "image editor", "free photo editor", "online photo editor", "edit photo online", "crop image", "add text to photo", "blur image", "photo editor no upload", "private photo editor"],
    features: ["Crop with presets, straighten, rotate and flip", "Light and colour sliders with one-tap Auto", "Filters with a strength slider", "Text, drawing, arrows and shapes", "Blur, pixelate or block out private details", "Remove background with on-device AI", "Magic eraser, 2x upscale and automatic face blur, also on your device", "Undo everything, saved on this device as you go", "Save as JPG, PNG, WebP or AVIF"],
    steps: ["Drop, paste or choose a photo.", "Pick a tool on the left. Tweak, add text, blur or remove the background.", "Press Save, choose a format and size, and download."],
    faq: [
      ["Is my photo uploaded?", "No. The editor runs entirely in your browser. Even the AI tools run on your device. Only the AI model itself is downloaded, once, and we tell you before it is."],
      ["What does the AI do and where does it run?", "Remove background, the magic eraser, Upscale 2x and automatic face blur each use an open-source model (ORMBG, MI-GAN, Swin2SR and BlazeFace) that runs on your device (background removal can use your graphics chip; the others use your processor). We show its name, size and licence before it downloads. See How Picmend AI works for every model."],
      ["Does it work on my phone, Mac or Windows PC?", "Yes. It works in any modern browser on Windows, Mac, Linux, Android and iPhone, with nothing to install. On phones the tools sit in a bar at the bottom and options slide up above it. Pinch to zoom, drag to move things."],
      ["Will I lose my edits if I close the tab?", "No. Your photo and edits are kept on this device and come back next time, until you open another photo or clear them."],
      ["Does it keep location data?", "No. Saved images don't include GPS location or camera details."],
    ],
  },
  {
    slug: "remove-background", category: "image", status: "live", icon: "eraser",
    name: "Remove background", navName: "Remove background",
    title: "Remove Background from Image Free, No Upload",
    description: "Remove the background from any photo with AI that runs in your browser. Get a transparent PNG or a new colour. No upload, no sign up, no watermark.",
    blurb: "Cut out people, products and pets with AI on your device. Transparent PNG or a new background colour.",
    promise: "Drop a photo, get a clean cut-out. The AI runs on your device, so nothing is uploaded and there's no watermark.",
    tag: "New",
    keywords: ["remove background", "background remover", "remove bg", "remove.bg alternative", "transparent background", "remove background from image free"],
    features: ["AI runs on your device", "Transparent PNG at full resolution", "Swap in white, black or any colour", "Before and after slider", "No watermark, no credits"],
    steps: ["Drop a photo (JPG, PNG, WebP or HEIC).", "Wait a few seconds while the AI finds the subject. The first run downloads the model once.", "Download a transparent PNG, or pick a background colour first."],
    faq: [
      ["Is this a free remove.bg alternative?", "Yes. remove.bg closed in December 2026. This works the same way but the AI runs in your browser, so it's free, unlimited and private."],
      ["Why is the first run slower?", "Your browser downloads the AI model once (44 MB, or 25 MB for the people-only Quick model) and keeps it, so later photos are quick, even offline."],
      ["What works best?", "People, pets and products with a clear subject. Very busy scenes or fine hair on a similar-coloured background can leave rough edges."],
      ["Is the output full size?", "Yes. The cut-out keeps your photo's original width and height."],
    ],
  },
  {
    slug: "compress-image", category: "image", status: "live", icon: "image-minus",
    name: "Compress image", navName: "Compress",
    title: "Compress image to KB online: JPG, PNG, WebP, free",
    description: "Shrink JPG, PNG and WebP photos to a size like 100 KB or 200 KB, or pick a quality. Batch compress with a ZIP download. Nothing is uploaded.",
    blurb: "Shrink photos to a size like 100 KB for forms and email. Batch with ZIP download.",
    promise: "Make photos small enough for forms, email and websites. Pick a target size in KB or a quality level.",
    tag: "New",
    keywords: ["compress image", "compress jpg", "reduce image size", "compress image to 100kb", "image compressor"],
    features: ["Target size in KB, or a quality slider", "JPG, PNG and WebP", "Optional max width to shrink further", "Batch with ZIP download", "Shows the saving per photo"],
    steps: ["Drop one or more photos.", "Choose a target size like 100 KB, or a quality.", "Download each photo or all of them as a ZIP."],
    faq: [
      ["How do I get a photo under 100 KB?", "Choose Target size, type 100 and drop your photo. We try qualities until it fits, and shrink the dimensions too if that's not enough."],
      ["Does it remove location data?", "Yes. Re-encoding drops EXIF, including GPS location."],
      ["What about transparent PNGs?", "Choose WebP or PNG to keep transparency. JPG fills transparent areas with white."],
    ],
  },
  {
    slug: "resize-image", category: "image", status: "live", icon: "scaling",
    name: "Resize image", navName: "Resize",
    title: "Resize Image Online in Pixels or Percent, Free",
    description: "Resize photos to exact pixels or a percentage, or use presets for Instagram, YouTube thumbnails, LinkedIn and passport photos. Crop to fit or pad. No upload.",
    blurb: "Exact pixels, a percentage, or presets for Instagram, YouTube and passport photos.",
    promise: "Get the exact size a site or form asks for. Type pixels, pick a percentage or tap a preset.",
    tag: "New",
    keywords: ["resize image", "resize photo", "image resizer", "resize image to 1080x1080", "passport photo size"],
    features: ["Pixels or percentage, lock aspect ratio", "Presets: Instagram, YouTube, LinkedIn, passport", "Fit, crop to fill or pad with colour", "JPG, PNG or WebP output", "Batch with ZIP download"],
    steps: ["Drop one or more photos.", "Type a size or tap a preset, then choose fit, crop or pad.", "Download the resized photos."],
    faq: [
      ["What's the difference between crop and pad?", "Crop fills the whole size and trims the edges. Pad keeps the whole photo and fills the gaps with a colour."],
      ["What size is a UK passport photo?", "35 × 45 mm. The preset makes it 827 × 1063 pixels, which is 600 dpi."],
    ],
  },
  {
    slug: "convert-image", category: "image", status: "live", icon: "refresh",
    name: "Convert image", navName: "Convert",
    aliases: [],
    title: "HEIC to JPG and Image Converter, Free, No Upload",
    description: "Convert iPhone HEIC photos to JPG, and switch between PNG, JPG, WebP and AVIF. Batch convert with ZIP download. Runs in your browser, nothing uploaded.",
    related: ["compress-image", "resize-image", "image-editor", "remove-photo-metadata"],
    blurb: "Turn iPhone HEIC photos into JPG, or convert between PNG, JPG, WebP and AVIF.",
    promise: "Open iPhone HEIC photos anywhere by turning them into JPG, or switch between PNG, JPG, WebP and AVIF.",
    tag: "New",
    keywords: ["heic to jpg", "convert heic to jpg", "png to jpg", "webp to png", "jpg to png", "image converter"],
    features: ["HEIC and HEIF from iPhone", "PNG, JPG, WebP and AVIF out", "Keeps full resolution", "Quality control for JPG and WebP", "Batch with ZIP download"],
    steps: ["Drop your photos, including iPhone HEIC.", "Pick the format you need.", "Download one by one or as a ZIP."],
    faq: [
      ["Why can't I open HEIC photos?", "iPhones save photos as HEIC to save space, but many Windows apps and websites can't open them. JPG works everywhere."],
      ["Will I lose quality?", "At the default 92% quality the difference is invisible. Choose PNG if you need it lossless."],
      ["Why is AVIF missing?", "Some browsers can't save AVIF yet. If yours can't, the option is hidden."],
    ],
  },
  // Coming soon: listed for later sessions, never rendered or listed.
  { slug: "video-to-gif", category: "video", status: "coming-soon", icon: "film", name: "Video to GIF" },
  { slug: "trim-video", category: "video", status: "coming-soon", icon: "scissors", name: "Trim video" },
  { slug: "compress-video", category: "video", status: "coming-soon", icon: "file-archive", name: "Compress video" },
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
  // Short URL for the Picmend HEIC landing page (was an alias of convert-image before the page existed).
  { from: "/heic-to-jpg", to: "/tools/image/heic-to-jpg" },
  // Linemend short URLs.
  { from: "/pdf", to: "/tools/pdf" },
  { from: "/pdf/edit", to: "/tools/pdf/pdf-editor" },
  { from: "/pdf/tutorials", to: "/tools/pdf/tutorials" },
  // robots.txt points at sitemap-index.xml, but people and some crawlers still try the usual name.
  // Picmend short URLs.
  { from: "/image", to: "/tools/image" },
  { from: "/remove-bg", to: "/tools/image/remove-background" },
  { from: "/sitemap.xml", to: "/sitemap-index.xml" },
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
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: t.productName ?? (t.category === "pdf" ? `Linemend ${t.name}` : t.name),
        url,
        description: t.description,
        image: new URL(image, SITE.url).href,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
        featureList: t.features,
        keywords: t.keywords.join(", "),
        author: { "@type": "Person", name: SITE.name, url: `${SITE.url}/about` },
        publisher: { "@type": "Person", name: SITE.name, url: SITE.url },
      },
      breadcrumbLd([["Home", ""], ...toolCrumbs(slug)]),
      faqLd(toolFaq(t)),
    ],
  };
}

/** @param {Tool} t @returns {[string, string][]} */
export function toolFaq(t) {
  if (t.faqOnly) return t.faq || [];
  // Skip the generic privacy question when the tool already answers its own version of it.
  const ownPrivacy = t.faq?.some(([q]) => /upload|saved|sent anywhere|leave/i.test(q));
  // Skip the generic device question when the tool already answers it (avoids two "works on my phone?" entries).
  const ownDevice = t.faq?.some(([q]) => /phone|mobile|mac|windows/i.test(q));
  return [
    ...(t.faq || []),
    [`Is ${t.name} free?`, `Yes. ${t.name} is free to use with no sign up, no watermark and no limits on how often you use it.`],
    ...(ownPrivacy ? [] : [["Is anything uploaded?", "No. Everything runs inside your browser, so nothing you add ever leaves your device or is stored on a server."]]),
    ...(ownDevice ? [] : [["Does it work on phone and Mac/Windows?", "Yes. It works in any modern browser on Windows, Mac, Linux, Android and iOS. Nothing to install."]]),
  ];
}

/** Features minus "never leaves your device" lines: the "Stays on your device" badge already says that on every page.
 * @param {Tool} t @returns {string[]} */
export const toolFeatures = (t) => (t.features || []).filter((f) => !/never leaves? your device|stays? on your device|nothing is uploaded/i.test(f));

/** Live tools grouped by category for the tool sidebar. */
export const toolGroups = () => CATEGORIES.map((c) => ({ name: c.short, id: c.id, url: c.url, tools: c.tools }));
