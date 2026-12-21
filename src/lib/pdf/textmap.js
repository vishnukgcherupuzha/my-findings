// Text with positions from a PDF, page by page, so matches found in the text can be drawn (and redacted) on the page.
// PDF.js in the browser; nothing leaves the device. Coordinates are PDF points relative to the page box,
// origin bottom-left, unrotated (the same space pdf-lib uses when the page box starts at 0,0).
//
// Fail safe: rectsFor (used for redaction) covers every text run a match touches WHOLE, plus a margin. Over-covering
// is fine; under-covering is not. highlightRectsFor is a tighter, glyph-estimated box for on-screen highlights only.

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect
 * @typedef {{ ox: number, oy: number, ax: number, ay: number, ux: number, uy: number, size: number, adv: number,
 *   vertical: boolean, whole: boolean, located: boolean, family: string }} RunBox
 * @typedef {{ str: string, start: number, end: number, rect: Rect, box: RunBox | null, annot?: string }} TextItem
 * @typedef {{ index: number, width: number, height: number, rotate: number, text: string, items: TextItem[] }} PageText
 */

const ASCENT = 0.95, DESCENT = 0.25; // of the font size, generous so boxes cover accents and descenders
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const ok = (n) => Number.isFinite(n);
const margin = (b) => Math.max(1, 0.2 * b.size);

/** Axis-aligned bounding box of corners origin + d·t + c·s (d = advance direction, c = cross direction). */
function quad(b, t0, t1, s0, s1) {
  const [dx, dy, cx, cy] = b.vertical ? [-b.ux, -b.uy, b.ax, b.ay] : [b.ax, b.ay, b.ux, b.uy];
  const xs = [], ys = [];
  for (const t of [t0, t1]) for (const s of [s0, s1]) { xs.push(b.ox + dx * t + cx * s); ys.push(b.oy + dy * t + cy * s); }
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Cross-axis extent: descent..ascent for horizontal runs, ±size for vertical ones. */
const cross = (b) => (b.vertical ? [-b.size, b.size] : [-DESCENT * b.size, ASCENT * b.size]);

/** The whole run plus a margin on every side. Never zero area. */
function runRect(b, view) {
  if (!b.located) return { x: 0, y: 0, w: view[2] - view[0], h: view[3] - view[1] }; // can't place it: the whole page
  const m = margin(b), [s0, s1] = cross(b);
  return quad(b, -m, b.adv + m, s0 - m, s1 + m);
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
      const [a, b, c, d, e, f] = it.transform || [];
      const located = [a, b, c, d, e, f].every(ok);
      const an = Math.hypot(a, b), un = Math.hypot(c, d);
      const size = located && un > 0 ? un : ok(it.height) && it.height > 0 ? it.height : 12;
      const st = styles[it.fontName] || {};
      const vertical = !!st.vertical;
      const len = [...it.str].length;
      const given = vertical ? it.height : it.width;
      const box = {
        ox: (e || 0) - vx, oy: (f || 0) - vy,
        ax: an > 0 ? a / an : 1, ay: an > 0 ? b / an : 0, ux: un > 0 ? c / un : 0, uy: un > 0 ? d / un : 1,
        size, adv: ok(given) && given > 0 ? given : len * size, // unknown advance: a full em per character
        vertical, whole: vertical || it.dir === "rtl" || RTL.test(it.str), located, family: st.fontFamily || "sans-serif",
      };
      if (prev && !text.endsWith("\n")) {
        // Distance along the previous run's "up" axis tells whether we're still on the same line.
        const dy = (box.ox - prev.ox) * prev.ux + (box.oy - prev.oy) * prev.uy;
        const dx = (box.ox - prev.ox) * prev.ax + (box.oy - prev.oy) * prev.ay - prev.adv;
        if (vertical || prev.vertical || Math.abs(dy) > Math.max(size, prev.size) * 0.5) text += "\n";
        else if (dx > Math.max(size, prev.size) * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += " ";
      }
      const start = text.length;
      text += it.str;
      items.push({ str: it.str, start, end: text.length, rect: runRect(box, view), box });
      prev = box;
    }
    if (it.hasEOL && text && !text.endsWith("\n")) text += "\n";
  }
  return { text: text.replace(/\n$/, ""), items };
}

const KIND = { Widget: "Form field", Link: "Link" };

/**
 * Append annotation text (comment contents and authors, form field values, link URLs) after the page text, one
 * labelled line each, so it's checked like everything else. Each value is an item whose rect is the annotation's
 * whole rectangle (plus a margin), tagged with `annot` (its kind). Labels aren't items, so they're never redacted.
 * @param {{ text: string, items: TextItem[] }} mapped
 * @param {any[]} annots `page.getAnnotations()`
 * @param {number[]} view
 */
export function addAnnotations({ text, items }, annots, view) {
  const [vx, vy] = view;
  const out = [...items];
  for (const a of annots || []) {
    const fv = a.fieldValue;
    const values = [a.contentsObj?.str, a.titleObj?.str, ...(Array.isArray(fv) ? fv : [fv]), a.url]
      .filter((v) => typeof v === "string" && v.trim());
    if (!values.length) continue;
    const [x1, y1, x2, y2] = (a.rect || []).map(Number);
    const located = [x1, y1, x2, y2].every(ok);
    const rect = located
      ? { x: Math.min(x1, x2) - vx - 2, y: Math.min(y1, y2) - vy - 2, w: Math.abs(x2 - x1) + 4, h: Math.abs(y2 - y1) + 4 }
      : { x: 0, y: 0, w: view[2] - view[0], h: view[3] - view[1] };
    const kind = KIND[a.subtype] || "Comment";
    for (const v of [...new Set(values)]) {
      text += `${text ? "\n" : ""}[${kind}] `;
      const start = text.length;
      text += v;
      out.push({ str: v, start, end: text.length, rect, box: null, annot: kind });
    }
  }
  return { text, items: out };
}

/**
 * Read the text of an already opened PDF.js document, one page at a time.
 * @param {import("pdfjs-dist").PDFDocumentProxy} pdf
 * @param {{ onPage?: (page: PageText, done: number, total: number) => void, signal?: AbortSignal, annotations?: boolean }} [opts]
 *   annotations (default true): also read comments, form field values and link URLs (see addAnnotations)
 * @returns {Promise<{ pages: PageText[] }>}
 */
export async function extractText(pdf, { onPage, signal, annotations = true } = {}) {
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const view = page.view;
    const mapped = mapItems(content.items, view, content.styles);
    const { text, items } = annotations ? addAnnotations(mapped, await page.getAnnotations().catch(() => []), view) : mapped;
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
 * Redaction rectangles for characters start..end of a page's text: every run the range touches, covered WHOLE
 * plus a margin. Use this for anything that removes content.
 * @param {PageText} page
 * @returns {Rect[]}
 */
export function rectsFor(page, start, end) {
  return page.items.filter((it) => it.end > start && it.start < end).map((it) => it.rect);
}

/** Relative advance of a character in a Helvetica-like font. Only the ratios matter (scaled to the run width). */
function estWidth(ch) {
  if (/[iIjl.,:;'|!`]/.test(ch)) return 0.25;
  if (/[ frt()[\]\-/\\"]/.test(ch)) return 0.33;
  if (/[WMmw@%]/.test(ch)) return 0.9;
  if (/[A-Z&]/.test(ch)) return 0.68;
  return 0.55;
}

/**
 * On-screen highlight only, NEVER for export: a tighter box placed by estimated glyph widths.
 * Falls back to the whole run for vertical, right-to-left or unplaceable runs.
 * @param {PageText} page
 * @returns {Rect[]}
 */
export function highlightRectsFor(page, start, end) {
  const out = [];
  for (const it of page.items) {
    if (it.end <= start || it.start >= end) continue;
    const b = it.box;
    const s = Math.max(start, it.start) - it.start, e = Math.min(end, it.end) - it.start;
    if (!b?.located || b.whole || (s === 0 && e === it.str.length)) { out.push(it.rect); continue; }
    const pos = [0];
    let acc = 0;
    for (const c of it.str) { acc += estWidth(c); for (let k = 0; k < c.length; k++) pos.push(acc); }
    const k = b.adv / acc, [s0, s1] = cross(b);
    out.push(quad(b, Math.max(0, pos[s] * k - b.size / 4), Math.min(b.adv, pos[e] * k + b.size / 4), s0, s1));
  }
  return out;
}

/** True when a page has (almost) no extractable text, e.g. a scan. */
export const isTextless = (page) => page.items.filter((i) => !i.annot).reduce((n, i) => n + i.str.replace(/\s/g, "").length, 0) < 3;

/**
 * rectsFor() boxes are relative to the page's view box (its origin subtracted). Redaction code that paints in PDF
 * user space (redact.js) needs them absolute: add each page's view origin back. Pages whose CropBox starts at 0,0
 * are unchanged.
 * @param {{ getPage: (n: number) => Promise<{ view: number[] }> }} pdf PDF.js document
 * @param {{ page: number, rects: { x: number, y: number, w: number, h: number }[] }[]} redactions page is 0-based
 */
export async function toUserSpace(pdf, redactions) {
  return Promise.all(redactions.map(async (r) => {
    const [vx, vy] = (await pdf.getPage(r.page + 1)).view;
    return { ...r, rects: r.rects.map((q) => ({ ...q, x: q.x + vx, y: q.y + vy })) };
  }));
}
