// Linemend video tutorials (YouTube). Add new videos to TUTORIALS (newest first).
// /tools/pdf/tutorials shows them as a grid, /tools/pdf/tutorials/<slug> is one video with chapters, shortcuts and tips.

export const TUTORIALS_URL = "/tools/pdf/tutorials";

/** "1:11" -> 71 */
export const toSeconds = (ts) => ts.split(":").reduce((acc, n) => acc * 60 + Number(n), 0);

export const TUTORIALS = [
  {
    slug: "full-pdf-editor-tutorial",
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
      "Save as PDF opens your browser's print dialog. Set the destination to \"Save as PDF\" and switch on \"Background graphics\".",
      "Your work is saved in your browser as you go. On a shared computer, choose \"Close and clear\" from the command menu when you finish.",
    ],
  },
];

/** @param {{ slug: string }} t */
export const tutorialUrl = (t) => `${TUTORIALS_URL}/${t.slug}`;
export const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
/** "4:16" style label from an ISO duration like PT4M30S. */
export const durationLabel = (iso) => { const m = /PT(?:(\d+)M)?(?:(\d+)S)?/.exec(iso) || []; return `${m[1] || 0}:${String(m[2] || 0).padStart(2, "0")}`; };
