// Text with positions from a PDF, page by page, so matches found in the text can be drawn (and redacted) on the page.
// PDF.js in the browser; nothing leaves the device. Coordinates are PDF points relative to the page box,
// origin bottom-left, unrotated (the same space pdf-lib uses when the page box starts at 0,0).

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect
 * @typedef {{ str: string, start: number, end: number, rect: Rect,
 *   box: { ox: number, oy: number, ax: number, ay: number, ux: number, uy: number, size: number, width: number } }} TextItem
 * @typedef {{ index: number, width: number, height: number, rotate: number, text: string, items: TextItem[] }} PageText
 */

const ASCENT = 0.95, DESCENT = 0.25; // of the font size, generous so boxes cover accents and descenders

/** Bounding box of the part of a text run between character fractions f0..f1. */
function boxRect(b, f0 = 0, f1 = 1) {
  const pts = [];
  for (const t of [b.width * f0, b.width * f1]) {
    for (const s of [-DESCENT * b.size, ASCENT * b.size]) pts.push([b.ox + b.ax * t + b.ux * s, b.oy + b.ay * t + b.uy * s]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * Turn PDF.js text content into one string per page plus the position of every run in it.
 * Runs on one line are joined (with a space when there's a visible gap); a new line starts a new line of text.
 * @param {Array<any>} raw `getTextContent().items`
 * @param {number[]} view page.view [x0, y0, x1, y1]
 * @returns {{ text: string, items: TextItem[] }}
 */
export function mapItems(raw, view = [0, 0, 0, 0]) {
  const [vx, vy] = view;
  let text = "", prev = null;
  const items = [];
  for (const it of raw) {
    if (typeof it?.str !== "string") continue; // marked-content markers
    if (it.str) {
      const [a, b, c, d, e, f] = it.transform;
      const size = Math.hypot(c, d) || it.height || 1;
      const an = Math.hypot(a, b) || 1, un = Math.hypot(c, d) || 1;
      const box = { ox: e - vx, oy: f - vy, ax: a / an, ay: b / an, ux: c / un, uy: d / un, size, width: it.width || 0 };
      if (prev && !text.endsWith("\n")) {
        // Distance along the previous run's "up" axis tells whether we're still on the same line.
        const dy = (box.ox - prev.ox) * prev.ux + (box.oy - prev.oy) * prev.uy;
        const dx = (box.ox - prev.ox) * prev.ax + (box.oy - prev.oy) * prev.ay - prev.width;
        if (Math.abs(dy) > Math.max(size, prev.size) * 0.5) text += "\n";
        else if (dx > Math.max(size, prev.size) * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += " ";
      }
      const start = text.length;
      text += it.str;
      items.push({ str: it.str, start, end: text.length, rect: boxRect(box), box });
      prev = box;
    }
    if (it.hasEOL && text && !text.endsWith("\n")) text += "\n";
  }
  return { text: text.replace(/\n$/, ""), items };
}

/**
 * Read the text of an already opened PDF.js document, one page at a time.
 * @param {import("pdfjs-dist").PDFDocumentProxy} pdf
 * @param {{ onPage?: (page: PageText, done: number, total: number) => void, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ pages: PageText[] }>}
 */
export async function extractText(pdf, { onPage, signal } = {}) {
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const view = page.view;
    const { text, items } = mapItems(content.items, view);
    const p = { index: n - 1, width: view[2] - view[0], height: view[3] - view[1], rotate: page.rotate || 0, text, items };
    pages.push(p);
    page.cleanup();
    onPage?.(p, n, pdf.numPages);
  }
  return { pages };
}

/**
 * Open a PDF and read the text of every page.
 * @param {ArrayBuffer|Uint8Array} bytes
 * @param {{ password?: string, onPage?: (page: PageText, done: number, total: number) => void, signal?: AbortSignal,
 *   open?: (data: ArrayBuffer|Uint8Array, password?: string) => Promise<{ pdf: any, close: () => any }> }} [opts]
 *   `open` defaults to the site's PDF.js loader (tests pass their own).
 * @returns {Promise<{ pages: PageText[] }>} rejects with a PasswordException when a (different) password is needed
 */
export async function loadPdfText(bytes, { password, onPage, signal, open } = {}) {
  const opener = open || (await import("./engine/pdfjs.js")).openPdf;
  const { pdf, close } = await opener(bytes, password);
  try { return await extractText(pdf, { onPage, signal }); } finally { await close(); }
}

/**
 * Rectangles covering characters start..end of a page's text (one per text run touched).
 * Partial runs are split by character count, which is close enough for proportional fonts at this size.
 * @param {PageText} page
 * @returns {Rect[]}
 */
export function rectsFor(page, start, end) {
  const out = [];
  for (const it of page.items) {
    if (it.end <= start || it.start >= end) continue;
    const len = it.end - it.start || 1;
    const f0 = (Math.max(start, it.start) - it.start) / len, f1 = (Math.min(end, it.end) - it.start) / len;
    out.push(it.box ? boxRect(it.box, f0, f1) : { ...it.rect, x: it.rect.x + it.rect.w * f0, w: it.rect.w * (f1 - f0) });
  }
  return out;
}

/** True when a page has (almost) no extractable text, e.g. a scan. */
export const isTextless = (page) => page.text.replace(/\s/g, "").length < 3;
