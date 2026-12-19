// Single source of truth for the browser tools: listing cards, page <head> SEO, social images, JSON-LD and llms.txt.
import { SITE } from "./site.js";

// category: groups tools in the sidebar (ToolNav). Add a new name to TOOL_CATEGORIES to control its order.
export const TOOL_CATEGORIES = ["PDF"];

export const TOOLS = [
  {
    slug: "pdf-editor",
    category: "PDF",
    icon: "file-pen",
    name: "PDF editor",
    title: "Free online PDF editor: edit text, add images and highlights",
    description: "Edit a PDF in your browser like a design file: change any line of text, add text, boxes, highlights and images, then save as PDF. No upload, no sign up.",
    blurb: "Edit a PDF like a design file. Change any line of text, add text, boxes, highlights and images, then save it as a PDF.",
    tag: "New · Beta",
    keywords: ["pdf editor", "edit pdf online", "edit pdf text", "free pdf editor", "add image to pdf"],
    features: ["Change any existing line of text", "Add text, boxes, highlights and images", "Move, resize and delete elements", "Save the result as a normal PDF"],
  },
  {
    slug: "image-to-pdf",
    category: "PDF",
    icon: "file-image",
    name: "Image to PDF",
    title: "Image to PDF converter: JPG and PNG to PDF, free",
    description: "Turn JPG, PNG and other images into one PDF in your browser, one page per image. Download straight away, or crop and arrange pages first. No upload.",
    blurb: "Turn one or more images into a PDF, one page each. Download it straight away, or crop, resize and rearrange in the PDF editor first.",
    tag: "New · Beta",
    keywords: ["image to pdf", "jpg to pdf", "png to pdf", "convert images to pdf", "photo to pdf"],
    features: ["JPG, PNG, WebP and more", "One page per image", "Combine many images into one PDF", "Crop and rearrange in the PDF editor"],
  },
  {
    slug: "compress-pdf",
    category: "PDF",
    icon: "file-archive",
    name: "Compress PDF",
    title: "Compress PDF: reduce PDF file size online, free",
    description: "Make a PDF smaller for email or upload without uploading it anywhere. Images are shrunk, text stays sharp and selectable. Runs in your browser.",
    blurb: "Make a PDF smaller for email or upload. Images are shrunk, text stays sharp and selectable. Your file never leaves your browser.",
    tag: "New · Beta",
    keywords: ["compress pdf", "reduce pdf size", "shrink pdf", "pdf compressor", "make pdf smaller"],
    features: ["Several compression levels", "Images resized and recompressed", "Text stays sharp and selectable", "File never leaves your device"],
  },
  {
    slug: "pdf-to-images",
    category: "PDF",
    icon: "images",
    name: "PDF to images",
    title: "PDF to images: convert PDF pages to PNG, JPG or WebP, free",
    description: "Turn PDF pages into PNG, JPG or WebP images in your browser. Pick pages and resolution, download one image or a ZIP. No upload, no sign up.",
    blurb: "Turn PDF pages into PNG, JPG or WebP images. Pick the pages and resolution, then download one image or a ZIP. Your file never leaves your browser.",
    tag: "New · Beta",
    keywords: ["pdf to image", "pdf to jpg", "pdf to png", "convert pdf to images", "pdf to webp"],
    features: ["PNG, JPG and WebP", "72, 150 or 300 DPI", "Pick pages or a range", "One image or a ZIP of all pages"],
  },
  {
    slug: "pdf-to-html",
    category: "PDF",
    icon: "file-code",
    name: "PDF to HTML",
    title: "PDF to HTML converter that keeps layout, fonts and colours",
    description: "Convert a PDF into a single HTML page that keeps its layout, fonts, colours, images and links. Runs in your browser, so your file is never uploaded.",
    blurb: "Turn any PDF into an HTML page that keeps its layout, fonts, colours, images and links. Runs in your browser, so your file is never uploaded.",
    tag: "New · Beta",
    keywords: ["pdf to html", "convert pdf to html", "pdf to web page", "pdf to html converter"],
    features: ["Keeps layout, fonts and colours", "Images and links preserved", "Downloads as one HTML file", "File never leaves your device"],
  },
];

export const getTool = (slug) => {
  const t = TOOLS.find((x) => x.slug === slug);
  if (!t) throw new Error(`Unknown tool: ${slug}`);
  return t;
};

// Props for <Base> on a tool page: tool-specific title, description, social image and structured data.
export function toolSeo(slug) {
  const t = getTool(slug);
  const url = `${SITE.url}/tools/${t.slug}`;
  const image = `/og/tool-${t.slug}.png`;
  const faq = toolFaq(t);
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
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: t.features,
        keywords: t.keywords.join(", "),
        author: { "@type": "Person", name: SITE.author, url: `${SITE.url}/about` },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE.name, item: SITE.url },
          { "@type": "ListItem", position: 2, name: "Tools", item: `${SITE.url}/tools` },
          { "@type": "ListItem", position: 3, name: t.name, item: url },
        ],
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
      },
    ],
  };
}

export function toolFaq(t) {
  return [
    [`Is ${t.name} free?`, `Yes. ${t.name} is free to use with no sign up, no watermark and no limits on how often you use it.`],
    ["Are my files uploaded?", "No. Everything runs inside your browser, so your files never leave your device and are never stored on a server."],
    ["Does it work on phone and Mac/Windows?", "Yes. It works in any modern browser on Windows, Mac, Linux, Android and iOS. Nothing to install."],
  ];
}

/** Tools grouped by category for the tool sidebar. Unknown categories are appended in first-seen order. */
export function toolGroups() {
  const order = [...TOOL_CATEGORIES, ...TOOLS.map((t) => t.category || "Other").filter((c) => !TOOL_CATEGORIES.includes(c))];
  return [...new Set(order)].map((name) => ({ name, tools: TOOLS.filter((t) => (t.category || "Other") === name) })).filter((g) => g.tools.length);
}
