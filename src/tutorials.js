// Videos (YouTube) for Linemend, Picmend and Veilmend. Add new videos to TUTORIALS (newest first).
// /tools/<category>/tutorials/<slug> is one video with chapters and tips. The home page shows the newest ones, the image
// and privacy hubs show their own, and /tools/pdf/tutorials is the grid of Linemend tutorials.

export const TUTORIALS_URL = "/tools/pdf/tutorials";

/** "1:11" -> 71 */
export const toSeconds = (ts) => ts.split(":").reduce((acc, n) => acc * 60 + Number(n), 0);

/**
 * @typedef {{ slug: string, category: string, brand: string, cta: { label: string, url: string }, id: string, name: string,
 *   summary: string, title: string, uploadDate: string, duration: string, description: string, chapters: string[][],
 *   shortcuts?: string[][], tips: string[] }} Tutorial
 */

/** @type {Tutorial[]} */
export const TUTORIALS = [
  {
    slug: "stop-pasting-private-details-into-chatgpt",
    category: "privacy",
    brand: "Veilmend",
    cta: { label: "Open the privacy tools", url: "/tools/privacy" },
    id: "oDfUu1u-cAE",
    name: "Stop pasting your private details into ChatGPT",
    summary: "How Veilmend swaps your private details for placeholders before you paste into AI, then puts them back into the answer.",
    title: "Stop Pasting Your Private Details Into ChatGPT",
    uploadDate: "2026-12-22T07:27:08-08:00",
    duration: "PT2M22S",
    description:
      "You paste an email into AI to fix the wording. Your name, phone number, address and bank details go with it. Veilmend swaps those details for placeholders before you paste, then puts them back into the answer. You can also cover a copy of your ID, hide details in a screenshot and remove hidden data from photos. It runs in your browser, it is free and you don't need an account.",
    chapters: [
      ["0:00", "What you paste without noticing"],
      ["0:28", "Nearly 8 in 10 workers"],
      ["0:40", "How Veilmend works"],
      ["0:59", "Your details go back in"],
      ["1:11", "Sending a copy of your ID"],
      ["1:24", "Hiding details in a screenshot"],
      ["1:35", "Four more tools, all in your browser"],
      ["1:55", "Will it catch everything?"],
    ],
    tips: [
      "No tool catches everything, so always check the result before you share it.",
      "Your text, ID and screenshots are not sent to our server.",
      "All names, numbers and the ID card in this video are made up. The voice is an AI version of my own voice.",
      "The survey in the video is by Zapier: 1,005 US workers at companies with 500 or more staff, July 2026.",
    ],
  },
  {
    slug: "why-we-built-picmend",
    category: "image",
    brand: "Picmend",
    cta: { label: "Open the image tools", url: "/tools/image" },
    id: "p4Zc4G57jhc",
    name: "Why we built Picmend, a tiny photo editor",
    summary: "AI photo tools are faster and smarter than ours. Here is why we still built one that keeps your photo on your device.",
    title: "AI Edits Photos Better. So Why Did We Build This?",
    uploadDate: "2026-12-22T05:47:16-08:00",
    duration: "PT2M19S",
    description:
      "AI photo tools are faster and smarter than ours. So why build another photo editor? Because of what can happen to your photo after you press upload, and the hidden details that can travel with it. Picmend is a free photo editor that runs in your browser. Your photo stays on your device, even when it uses AI.",
    chapters: [
      ["0:00", "AI is better. So why?"],
      ["0:11", "Let's be fair to AI"],
      ["0:26", "What happens when you upload"],
      ["0:53", "What your photo gives away"],
      ["1:07", "The tool comes to your photo"],
      ["1:20", "AI in your browser, Wi-Fi off"],
      ["1:38", "Eleven free tools"],
      ["1:51", "Where it won't win"],
    ],
    tips: [
      "You can remove a background, crop, compress, resize, convert, blur faces and number plates, make a passport photo and copy text from a picture.",
      "What an app does with your photos depends on the app, your plan and your settings, so check the privacy settings of the ones you use.",
    ],
  },
  {
    slug: "full-pdf-editor-tutorial",
    category: "pdf",
    brand: "Linemend",
    cta: { label: "Open the PDF editor", url: "/tools/pdf/pdf-editor" },
    id: "yrERNJ8ZUlg",
    name: "Linemend PDF editor: full tutorial",
    summary: "Every tool in five minutes: change and add text, shapes, images, tables, find and replace, pages, layers and saving.",
    title: "How to Edit PDF Text for Free: Linemend PDF Editor Full Tutorial (No Upload)",
    uploadDate: "2026-12-21T14:00:00+00:00",
    duration: "PT4M30S",
    description:
      "The complete guide to Linemend. Click any line in your PDF, retype it, and the layout stays put. In five minutes you'll know every tool: changing text, adding text, shapes, images, tables, find and replace, pages, layers and saving. Linemend runs entirely in your browser. Your PDF is never uploaded, so nobody else sees your file.",
    chapters: [
      ["0:00", "Intro"],
      ["0:08", "Open your PDF"],
      ["0:34", "Change text"],
      ["1:11", "Add text"],
      ["1:26", "Box, highlight, erase"],
      ["1:59", "Images"],
      ["2:22", "Tables"],
      ["2:53", "Find and replace"],
      ["3:16", "Pages and layers"],
      ["3:39", "Select, undo, zoom"],
      ["4:05", "Command menu"],
      ["4:16", "Save your work"],
    ],
    shortcuts: [
      ["V", "Select"],
      ["T", "Text"],
      ["R", "Box"],
      ["H", "Highlight"],
      ["E", "Eraser"],
      ["I", "Image"],
      ["/", "Command menu (also Ctrl+K or Cmd+K)"],
      ["Ctrl+Z or Cmd+Z", "Undo"],
      ["+ and -", "Zoom"],
    ],
    tips: [
      "Double-click any line to edit it. The original font is kept.",
      "The eraser only covers things. To truly remove a line of original text, select it and press Delete.",
      "To add a signature, add it as an image (press I, or drag the picture onto the page).",
      "The video shows the older Save as PDF button. It is now called Download PDF and saves the file straight away, with no print dialog.",
      "Your work is saved in your browser as you go. On a shared computer, choose \"Close and clear\" from the command menu when you finish.",
    ],
  },
];

/** Videos for one tool category ("pdf", "image" or "privacy"), newest first. @param {string} category */
export const tutorialsFor = (category) => TUTORIALS.filter((t) => t.category === category);

/** @param {{ category: string, slug: string }} t */
export const tutorialUrl = (t) => `/tools/${t.category}/tutorials/${t.slug}`;
export const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
/** "4:16" style label from an ISO duration like PT4M30S. */
export const durationLabel = (iso) => { const m = /PT(?:(\d+)M)?(?:(\d+)S)?/.exec(iso) || []; return `${m[1] || 0}:${String(m[2] || 0).padStart(2, "0")}`; };
