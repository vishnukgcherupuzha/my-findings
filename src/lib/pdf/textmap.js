// Text with positions from a PDF, page by page, so matches found in the text can be drawn (and redacted) on the page.
// PDF.js in the browser; nothing leaves the device. Coordinates are PDF points relative to the page box,
// origin bottom-left, unrotated (the same space pdf-lib uses when the page box starts at 0,0).
//
// Redaction relies on these rectangles, so they err on the side of covering too much, never too little:
// partial matches are placed by estimated glyph widths and padded; vertical and right-to-left runs are covered whole.

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect
 * @typedef {{ ox: number, oy: number, ax: number, ay: number, ux: number, uy: number, size: number, width: number,
 *   length: number, vertical: boolean, whole: boolean, family: string }} RunBox
 * @typedef {{ str: string, start: number, end: number, rect: Rect, box: RunBox }} TextItem
 * @typedef {{ index: number, width: number, height: number, rotate: number, text: string, items: TextItem[] }} PageText
 */

const ASCENT = 0.95, DESCENT = 0.25; // of the font size, generous so boxes cover accents and descenders
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

/** Bounding box of a horizontal-ish run between t0..t1 points along its baseline. */
function spanRect(b, t0, t1) {
  const xs = [], ys = [];
  for (const t of [t0, t1]) {
    for (const s of [-DESCENT * b.size, ASCENT * b.size]) { xs.push(b.ox + b.ax * t + b.ux * s); ys.push(b.oy + b.ay * t + b.uy * s); }
  }
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Whole run. Vertical runs go down the page from the origin; cover a full em either side, plus one past each end. */
function runRect(b) {
  if (!b.vertical) return spanRect(b, 0, b.width);
  return { x: b.ox - b.size, y: b.oy - b.length - b.size, w: 2 * b.size, h: b.length + 2 * b.size };
}

/**
 * Relative advance of a character in a typical proportional font (Helvetica-like, 1 = 1 em). Used only when no
 * canvas is available; the result is scaled to the run's real width, so only the ratios between characters matter.
 */
function estWidth(ch) {
  if (/[iIjl.,:;'|!`]/.test(ch)) return 0.25;
  if (/[ frt()[\]\-/\\"]/.test(ch)) return 0.33;
  if (/[WMmw@%]/.test(ch)) return 0.9;
  if (/[A-Z&]/.test(ch)) return 0.68;
  if (/[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch)) return 1;
  return 0.55;
}

let ctx2d;
function measurer() {
  if (ctx2d !== undefined) return ctx2d;
  try {
    const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : typeof document !== "undefined" ? document.createElement("canvas") : null;
    ctx2d = c?.getContext("2d") || null;
  } catch { ctx2d = null; }
  return ctx2d;
}

/** Cumulative advance of each character boundary in a run, in points, scaled so the last one equals the run width. */
function advances(str, family, width) {
  const chars = [...str];
  const ctx = measurer();
  let w;
  if (ctx) {
    ctx.font = `100px ${family || "sans-serif"}`;
    w = chars.map((c) => ctx.measureText(c).width);
  } else w = chars.map(estWidth);
  // Map UTF-16 offsets to positions: chars like emoji span two code units.
  const pos = [0];
  let acc = 0;
  chars.forEach((c, i) => { acc += w[i]; for (let k = 0; k < c.length; k++) pos.push(acc); });
  const k = acc ? width / acc : 0;
  return pos.map((p) => p * k);
}

/**
 * Turn PDF.js text content into one string per page plus the position of every run in it.
 * Runs on one line are joined (with a space when there's a visible gap); a new line starts a new line of text.
 * @param {Array<any>} raw `getTextContent().items`
 * @param {number[]} view page.view [x0, y0, x1, y1]
 * @param {Record<string, { fontFamily?: string, vertical?: boolean }>} [styles] `getTextContent().styles`
 * @returns {{ text: string, items: TextItem[] }}
 */
export function mapItems(raw, view = [0, 0, 0, 0], styles = {}) {
  const [vx, vy] = view;
  let text = "", prev = null;
  const items = [];
  for (const it of raw) {
    if (typeof it?.str !== "string") continue; // marked-content markers
    if (it.str) {
      const [a, b, c, d, e, f] = it.transform;
      const size = Math.hypot(c, d) || it.height || 1;
      const an = Math.hypot(a, b) || 1, un = Math.hypot(c, d) || 1;
      const st = styles[it.fontName] || {};
      const vertical = !!st.vertical;
      const box = {
        ox: e - vx, oy: f - vy, ax: a / an, ay: b / an, ux: c / un, uy: d / un, size, width: it.width || 0,
        length: vertical ? it.height || it.str.length * size : it.width || 0,
        vertical, whole: vertical || it.dir === "rtl" || RTL.test(it.str), family: st.fontFamily || "sans-serif",
      };
      if (prev && !text.endsWith("\n")) {
        // Distance along the previous run's "up" axis tells whether we're still on the same line.
        const dy = (box.ox - prev.ox) * prev.ux + (box.oy - prev.oy) * prev.uy;
        const dx = (box.ox - prev.ox) * prev.ax + (box.oy - prev.oy) * prev.ay - prev.width;
        if (vertical || prev.vertical || Math.abs(dy) > Math.max(size, prev.size) * 0.5) text += "\n";
        else if (dx > Math.max(size, prev.size) * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += " ";
      }
      const start = text.length;
      text += it.str;
      items.push({ str: it.str, start, end: text.length, rect: runRect(box), box });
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
    const { text, items } = mapItems(content.items, view, content.styles);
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
 * A run that's fully inside the match is covered whole. A partial run is placed by estimated glyph widths and
 * padded by at least one average glyph (or a third of an em) each side, clamped to the run. Vertical and
 * right-to-left runs are always covered whole, since their glyph order on the page isn't the text order.
 * @param {PageText} page
 * @returns {Rect[]}
 */
export function rectsFor(page, start, end) {
  const out = [];
  for (const it of page.items) {
    if (it.end <= start || it.start >= end) continue;
    const b = it.box;
    const s = Math.max(start, it.start) - it.start, e = Math.min(end, it.end) - it.start, len = it.end - it.start;
    if (!b || b.whole || (s === 0 && e === len) || !(b.width > 0)) { out.push(b ? runRect(b) : it.rect); continue; }
    const pos = advances(it.str, b.family, b.width);
    const pad = Math.max(b.width / len, b.size / 3);
    out.push(spanRect(b, Math.max(0, pos[s] - pad), Math.min(b.width, pos[e] + pad)));
  }
  return out;
}

/** True when a page has (almost) no extractable text, e.g. a scan. */
export const isTextless = (page) => page.text.replace(/\s/g, "").length < 3;
