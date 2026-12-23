// Where the letters of an editor item go: line breaks, baselines and table rows.
// In the browser the browser itself is asked, so the PDF breaks lines where the editor did. Without one (tests),
// the standard fonts' own widths are close enough.
import { StandardFonts } from "pdf-lib";

/**
 * @typedef {{ text: string, x: number, y: number, w: number }} Line  y: baseline, w: width as laid out. In px from the
 *   item's corner, before it is turned or stretched.
 * @typedef {{ w: number, h: number, lines: Line[], cells?: { x: number, y: number, w: number, h: number, head: boolean, lines: Line[] }[] }} Layout
 */

/** Which of the PDF's built-in fonts looks most like a CSS font. Null: none does (symbols, handwriting). */
export function standardFont({ font = "", psName = "", bold, italic }) {
  const names = `${psName} ${font.replace(/"pdf_[^"]*",?/g, "")}`;
  if (/symbol|dingbat|wingding|webding|emoji|icon|awesome|script|handwrit|brush|cursive|barcode|cmmi|cmsy|cmex/i.test(names)) return null;
  const heavy = bold || /bold|black|heavy|semibold|demi/i.test(psName), slanted = italic || /italic|oblique/i.test(psName);
  const generic = /monospace/i.test(font) ? "mono" : /sans-serif/i.test(font) ? "sans" : /serif/i.test(font) ? "serif" : "sans";
  const kind = /cour|mono|consol|menlo|typewriter/i.test(psName) ? "mono"
    : /helvet|arial|sans|roboto|inter|calibri|verdana|segoe|gothic|futura|avenir/i.test(psName) ? "sans"
      : /times|serif|georgia|garamond|palatino|cambria|book|roman|minion|caslon/i.test(psName) ? "serif" : generic;
  const style = `${heavy ? "Bold" : ""}${slanted ? (kind === "serif" ? "Italic" : "Oblique") : ""}`;
  return StandardFonts[{ mono: "Courier", sans: "Helvetica", serif: "TimesRoman" }[kind] + style];
}

/* ---------- in the browser ---------- */

/** @returns {Line[]} */
function linesOf(textNode, origin, baseline, justify) {
  const text = textNode.data, r = document.createRange(), out = [];
  let line = null;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") { line = null; continue; }
    r.setStart(textNode, i); r.setEnd(textNode, i + 1);
    const b = r.getClientRects()[0];
    if (b?.width && (!line || Math.abs(b.top - line.top) > b.height * 0.4)) out.push(line = { text: "", top: b.top, left: b.left, right: b.left });
    if (!line) continue;
    line.text += text[i];
    if (b?.width && text[i].trim()) { line.left = Math.min(line.left, b.left); line.right = Math.max(line.right, b.right); }
    if (justify && text[i] === " ") line = null; // the gaps between words are stretched: place each word
  }
  return out.filter((l) => l.text.trim()).map((l) => ({ text: l.text.replace(/\s+$/, justify ? " " : ""), x: l.left - origin.left, y: l.top + baseline - origin.top, w: l.right - l.left }));
}

/** Distance from the top of a line's letters to the baseline. An empty box placed in the text sits on the baseline. */
function baselineOf(el) {
  const p = document.createElement("span"), mark = document.createElement("i"), t = document.createTextNode("x");
  p.style.cssText = "position:absolute;white-space:pre;visibility:hidden";
  mark.style.cssText = "display:inline-block;width:0;height:0";
  p.append(mark, t);
  el.append(p);
  const r = document.createRange();
  r.selectNodeContents(t);
  const d = mark.getBoundingClientRect().bottom - r.getClientRects()[0].top;
  p.remove();
  return d;
}

/** @returns {Promise<Layout>} */
async function browserLayout(it) {
  const { itemCss, tableCellCss } = await import("./convert.js");
  const box = document.createElement("div"), css = itemCss({ ...it, x: 0, y: 0, angle: 0, sx: 1, opacity: 1 });
  box.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden";
  document.body.append(box);
  const make = (tag, style, parent) => { const el = document.createElement(tag); el.style.cssText = `box-sizing:border-box;${style}`; parent.append(el); return el; };
  try {
    const el = make("div", `position:absolute;white-space:pre;line-height:1;${css}`, box);
    await document.fonts.load(`${it.italic ? "italic " : ""}${it.bold ? 700 : 400} ${it.size}px ${it.font}`, it.text ?? it.cells.flat().join("")).catch(() => {});
    if (it.type === "table") {
      const table = make("table", "border-collapse:collapse;table-layout:fixed;width:100%;line-height:1.3", el), cols = make("colgroup", "", table), body = make("tbody", "", table);
      for (const w of it.cols) make("col", `width:${w}px`, cols);
      const tds = it.cells.map((row, r) => { const tr = make("tr", "", body); return row.map((c) => { const td = make("td", tableCellCss(it, r), tr); td.textContent = c; return td; }); });
      const o = table.getBoundingClientRect();
      const cells = tds.flatMap((row, r) => row.map((td) => {
        const b = td.getBoundingClientRect();
        return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height, head: !!it.header && r === 0, lines: td.firstChild ? linesOf(td.firstChild, o, baselineOf(td), false) : [] };
      }));
      return { w: o.width, h: o.height, lines: [], cells };
    }
    el.textContent = it.text;
    const o = el.getBoundingClientRect(), base = baselineOf(el);
    return { w: o.width, h: o.height, lines: linesOf(el.firstChild, o, base, !!it.w && it.align === "justify") };
  } finally { box.remove(); }
}

/* ---------- without a browser ---------- */

const METRICS = { Helvetica: [0.905, 0.212], Times: [0.891, 0.216], Courier: [0.833, 0.3] };

/** @param {(font: string, text: string, size: number) => number} widthOf @returns {Layout} */
function plainLayout(it, widthOf) {
  const lay = (text, { name, w, x0 = 0, y0 = 0, lh, align }) => {
    const width = (s) => widthOf(name, s, it.size), [up, down] = METRICS[name.split("-")[0]] ?? METRICS.Helvetica, rows = [];
    for (const par of text.split("\n")) {
      let line = "";
      for (const word of w ? par.split(/(?<=\s)/) : [par]) {
        if (line && width((line + word).trimEnd()) > w) { rows.push(line); line = ""; }
        line += word;
      }
      rows.push(line);
    }
    const step = lh * it.size, base = (step - (up + down) * it.size) / 2 + up * it.size;
    const lines = rows.map((t, i) => {
      const s = t.trimEnd(), tw = width(s);
      return { text: s, w: tw, x: x0 + (w && align === "right" ? w - tw : w && align === "center" ? (w - tw) / 2 : 0), y: y0 + i * step + base };
    });
    return { w: w || Math.max(...lines.map((l) => l.w)), h: rows.length * step, lines: lines.filter((l) => l.text.trim()) };
  };
  const nameOf = (o) => standardFont(o) ?? StandardFonts.Helvetica;
  if (it.type !== "table") return lay(it.text, { name: nameOf(it), w: it.w, lh: it.w ? 1.3 : 1, align: it.align });
  const pad = it.pad ?? 6, sw = it.strokeWidth ?? 1, total = it.cols.reduce((a, b) => a + b, 0), cells = [];
  let y = 0;
  it.cells.forEach((row, r) => {
    let x = 0;
    const head = !!it.header && r === 0, boxes = row.map((c, i) => {
      const at = x, w = it.cols[i];
      x += w;
      return { x: at, w, ...lay(c, { name: nameOf({ ...it, bold: head }), w: w - pad * 2 - sw, x0: at + pad + sw / 2, y0: y + pad + sw / 2, lh: 1.3 }) };
    });
    const h = Math.max(it.size * 1.3, ...boxes.map((b) => b.h)) + pad * 2 + sw;
    row.forEach((_, i) => cells.push({ x: boxes[i].x, y, w: it.cols[i], h, head, lines: boxes[i].lines }));
    y += h;
  });
  return { w: total, h: y, lines: [], cells };
}

/** @param {any} it @param {(font: string, text: string, size: number) => number} widthOf @returns {Promise<Layout>} */
export const layoutItem = async (it, widthOf) => (typeof document === "undefined" ? plainLayout(it, widthOf) : browserLayout(it));
