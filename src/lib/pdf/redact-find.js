// Text positions and matches for Redact PDF. Same shape as the shared textmap contract (src/lib/pdf/textmap.js),
// so the tool can switch to it with an import change. Detection uses the shared engine (src/lib/detect).
import { detect } from "../detect/index.js";

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect PDF user space, points, origin bottom-left
 * @typedef {{ str: string, start: number, end: number, rect: Rect }} TextItem
 * @typedef {{ index: number, width: number, height: number, text: string, items: TextItem[] }} TextPage
 * @typedef {{ id: string, page: number, start: number, end: number, value: string, label: string, kind: "search"|"detect", rects: Rect[] }} Match
 */

/** Text and item boxes for every page of an open PDF.js document. @returns {Promise<{ pages: TextPage[] }>} */
export async function textFromDoc(pdf, { signal } = {}) {
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    if (signal?.aborted) break;
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    let text = "";
    const items = [];
    for (const it of tc.items) {
      if (typeof it.str !== "string") continue;
      const [a, b, c, d, e, f] = it.transform;
      const size = Math.hypot(c, d) || Math.hypot(a, b) || it.height || 10;
      const start = text.length;
      text += it.str;
      if (it.str) {
        // Box from the baseline down to the descender and up to the ascender, in the text's own direction.
        const ux = a / (Math.hypot(a, b) || 1), uy = b / (Math.hypot(a, b) || 1);
        const corners = [[0, -0.25], [it.width, -0.25], [0, 1.0], [it.width, 1.0]].map(([dx, dy]) => [e + ux * dx - uy * dy * size, f + uy * dx + ux * dy * size]);
        const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
        const x = Math.min(...xs), y = Math.min(...ys);
        items.push({ str: it.str, start, end: text.length, rect: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } });
      }
      if (it.hasEOL) text += "\n";
    }
    pages.push({ index: n - 1, width: vp.width, height: vp.height, text, items });
    page.cleanup();
  }
  return { pages };
}

/** Boxes covering characters start..end of a page's text. Fail safe: any text run that is even partly matched
 * is covered whole, because character widths inside a run are not known exactly. */
export function rectsFor(page, start, end) {
  return page.items.filter((it) => it.end > start && it.start < end).map((it) => ({ ...it.rect }));
}

const norm = (s) => s.toLowerCase();

/** Every case-insensitive occurrence of `query` on every page. */
export function searchText(map, query) {
  const q = norm(query.trim());
  if (!q) return [];
  const out = [];
  for (const p of map.pages) {
    const t = norm(p.text);
    for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) {
      out.push({ id: `s${p.index}:${i}`, page: p.index, start: i, end: i + q.length, value: p.text.slice(i, i + q.length), label: "Search match", kind: "search", rects: rectsFor(p, i, i + q.length) });
    }
  }
  return out;
}

/** Personal details found by the detection engine, with their boxes. `custom` adds names or words to look for. */
export function findPersonal(map, { custom = [] } = {}) {
  const out = [];
  for (const p of map.pages) {
    for (const f of detect(p.text, { custom })) {
      out.push({ id: `d${p.index}:${f.start}`, page: p.index, start: f.start, end: f.end, value: f.value, label: f.label, kind: "detect", rects: rectsFor(p, f.start, f.end) });
    }
  }
  return out;
}
