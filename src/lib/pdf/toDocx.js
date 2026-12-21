// PDF -> Word (.docx), entirely in the browser.
//
// v1 "exact look" mode. Each PDF page becomes one Word section of the same size with zero margins:
//   1. the page graphics (images, boxes, lines, shading) rendered without text, as a picture behind the text,
//   2. every text line as editable text in a floating text box pinned to the page, using the PDF's font name,
//      size and colour. Runs are horizontally scaled so each line keeps its original width.
// Lessons from the pdf2docx prototype (pdf2word/fix.py): no flow content that can spill onto extra pages.

import { extractPdf, MAX_BYTES, PasswordException } from "./convert.js";
import { buildTables, findRules } from "./tables.js";

export { MAX_BYTES, PasswordException };

const TWIP = 15; // CSS px (96 dpi) -> twips (1/1440 in)

// "ArialMT" -> {family:"Arial"}, "Arial-BoldItalicMT" -> bold+italic, "TimesNewRomanPSMT" -> "Times New Roman".
// Standard PDF base-14 / Mac fonts are mapped to metric-compatible fonts that every Word install has.
const KNOWN = {
  timesnewroman: "Times New Roman", times: "Times New Roman", timesroman: "Times New Roman",
  couriernew: "Courier New", courier: "Courier New", arialnarrow: "Arial Narrow",
  helvetica: "Arial", helveticaneue: "Arial", arialmt: "Arial", symbol: "Symbol", wingdings: "Wingdings",
  zapfdingbats: "Wingdings",
};
export function wordFont(psName, cssFallback = "") {
  let name = (psName || "").replace(/^[A-Z]{6}\+/, "");
  const [rawBase, rawStyle = ""] = name.split(/[-,]/);
  const style = (rawStyle + " " + name).toLowerCase();
  let base = rawBase.replace(/(PSMT|MT|PS)$/, "");
  const key = base.toLowerCase();
  if (KNOWN[key]) base = KNOWN[key];
  else base = base.replace(/([a-z])([A-Z])/g, "$1 $2");
  if (!base) base = /serif/.test(cssFallback) && !/sans/.test(cssFallback) ? "Times New Roman" : "Arial";
  return {
    family: base,
    bold: /bold|black|heavy|semibold|demi/.test(style),
    italic: /italic|oblique/.test(style),
  };
}

// First real family in a CSS font stack, skipping our embedded "pdf_*" faces and generic families.
const cssFamily = (stack = "") => stack.split(",").map((f) => f.trim().replace(/^["']|["']$/g, ""))
  .find((f) => f && !/^pdf_/.test(f) && !/^(serif|sans-serif|monospace|system-ui|cursive|fantasy|inherit)$/i.test(f)) || "";
// Any CSS colour -> RRGGBB.
const toHex = (c = "#000000") => {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.slice(1);
  if (/^#[0-9a-f]{3}$/i.test(c)) return c.slice(1).split("").map((x) => x + x).join("");
  const m = /rgba?\(([^)]+)\)/.exec(c);
  return m ? m[1].split(",").slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join("") : "000000";
};

const PUA = { 0xb7: "•", 0xa7: "▪", 0xd8: "➢", 0x76: "❖", 0xfc: "✓", 0x6e: "■", 0x71: "❑", 0x6f: "□", 0xa8: "□", 0x2d: "–" };

const dataUrlBytes = (u) => {
  const b = atob(u.slice(u.indexOf(",") + 1));
  const a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
};

// Group text runs into lines by baseline.
function groupLines(runs) {
  const lines = [];
  const short = (r) => r.text.trim().length <= 2; // bullets, symbols: often a different font with another baseline
  for (const r of [...runs].sort((a, b) => short(a) - short(b))) {
    const base = r.y + r.size;
    const tol = short(r) ? Math.max(3, r.size * 0.7) : Math.max(2, r.size * 0.3);
    let best = null;
    for (const l of lines) { const d = Math.abs(l.base - base); if (d < tol && (!best || d < best.d)) best = { l, d }; }
    if (best) best.l.runs.push(r); else lines.push({ base, runs: [r] });
  }
  return lines.sort((a, b) => a.base - b.base);
}

/**
 * Find ruled tables on a page and erase their lines from a copy of the background (Word draws the borders).
 * Returns the page (with the new background) and the tables, in CSS px.
 */
async function detectTables(p) {
  if (!p.bg) return { page: p, tables: [] };
  const img = await loadImg(p.bg);
  const S = img.width / p.w;
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height);
  const rules = findRules(px, S);
  const tables = buildTables(rules);
  if (!tables.length) return { page: p, tables };
  // Paint over each border with the colour just outside it (usually the page or cell fill).
  const near = (x, y) => { const i = (Math.round(Math.min(c.height - 1, Math.max(0, y))) * c.width + Math.round(Math.min(c.width - 1, Math.max(0, x)))) * 4; return `rgb(${px.data[i]},${px.data[i + 1]},${px.data[i + 2]})`; };
  const inT = (x, y) => tables.some((t) => x >= t.x - 4 && x <= t.x + t.w + 4 && y >= t.y - 4 && y <= t.y + t.h + 4);
  for (const h of rules.h) {
    if (!inT((h.x1 + h.x2) / 2, h.y)) continue;
    g.fillStyle = near(((h.x1 + h.x2) / 2) * S, (h.y + h.t / 2 + 1.5) * S);
    g.fillRect(h.x1 * S - 1, (h.y - h.t / 2) * S - 1.5, (h.x2 - h.x1) * S + 2, h.t * S + 3);
  }
  for (const v of rules.v) {
    if (!inT(v.x, (v.y1 + v.y2) / 2)) continue;
    g.fillStyle = near((v.x + v.t / 2 + 1.5) * S, ((v.y1 + v.y2) / 2) * S);
    g.fillRect((v.x - v.t / 2) * S - 1.5, v.y1 * S - 1, v.t * S + 3, (v.y2 - v.y1) * S + 2);
  }
  return { page: { ...p, bg: c.toDataURL("image/png") }, tables };
}

// Draw text that must stay where it is (e.g. labels beside a table) into the page background.
async function paintText(p, runs) {
  const img = await loadImg(p.bg);
  const S = img.width / p.w;
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  g.scale(S, S);
  g.textBaseline = "alphabetic";
  for (const r of runs) {
    g.font = `${r.f.italic ? "italic " : ""}${r.f.bold ? "bold " : ""}${r.size}px ${r.font || `"${r.f.family}"`}`;
    g.fillStyle = r.color || "#000";
    g.fillText(r.text, r.x, r.y + r.size * 0.8, r.tw || undefined);
  }
  p.bg = c.toDataURL("image/png");
}

/** Build a docx Blob from the page model returned by extractPdf. */
export async function modelToDocx(model) {
  const { Document, Packer, Paragraph, TextRun, ImageRun, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, LineRuleType, TabStopType, Tab, Table, TableRow, TableCell, WidthType, TableLayoutType, HeightRule, BorderStyle, VerticalAlignTable } = await import("docx");
  const mctx = document.createElement("canvas").getContext("2d");
  const fontCache = new Map();
  const hasFont = (fam) => {
    if (!fontCache.has(fam)) {
      // document.fonts.check() is true for unknown fonts in some browsers, so compare against two generic fallbacks.
      const probe = "mmmmmmmmmmlli1WQ";
      const w = (font) => { mctx.font = font; return mctx.measureText(probe).width; };
      fontCache.set(fam, w(`40px "${fam}", monospace`) !== w("40px monospace") || w(`40px "${fam}", serif`) !== w("40px serif"));
    }
    return fontCache.get(fam);
  };

  const sections = [];
  for (const p0 of model.pages) {
    // Ruled tables: detect grid lines in the background, erase them there (Word draws real borders instead).
    const { page: p, tables } = await detectTables(p0);
    const children = [];
    const bgRuns = () => p.bg ? [new ImageRun({
        type: "png",
        data: dataUrlBytes(p.bg),
        transformation: { width: p.w, height: p.h },
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
          behindDocument: true, allowOverlap: true, lockAnchor: true,
        },
      })] : [];

    // Text is ordinary flowing paragraphs (editable everywhere: Word, Google Docs, Pages, LibreOffice).
    // Runs on the same baseline become one paragraph: the first run is placed with a left indent, later runs with
    // left tab stops at their x. Vertical position comes from exact line heights plus "space before".
    const runs = [];
    let last = null;
    for (const it of [...p.items].sort((a, b) => a.y - b.y || a.x - b.x)) {
      if (it.type !== "text" || !it.text.trim() || it.angle) continue;
      let f = it.psName ? wordFont(it.psName, it.font) : it.origin && last && Math.abs(last.y - it.y) < it.size * 0.3 ? last.f : wordFont(cssFamily(it.font), it.font);
      if (it.bold || it.italic) f = { ...f, bold: f.bold || !!it.bold, italic: f.italic || !!it.italic };
      last = { y: it.y, f };
      mctx.font = `${f.italic ? "italic " : ""}${f.bold ? "bold " : ""}${it.size}px "${f.family}"`;
      const m = mctx.measureText(it.text).width;
      // Stretch to the PDF width when the font is installed. Without it, only ever condense (never widen), so a
      // wider substitute font can't wrap a line or push a table row taller.
      let scale = m > 0 && it.tw > 0 ? Math.round((it.tw / m) * 100) : 100;
      if (!hasFont(f.family) && scale > 100) scale = 100;
      if (scale < 60 || scale > 140 || Math.abs(scale - 100) < 2) scale = 100;
      // Symbol/Wingdings bullets arrive as private-use code points (U+F0xx): map to real Unicode in a common font.
      let text = it.text;
      if (/[\uF000-\uF0FF]/.test(text)) { text = text.replace(/[\uF000-\uF0FF]/g, (ch) => PUA[ch.charCodeAt(0) & 0xff] || "•"); f = { ...f, family: "Arial" }; scale = 100; }
      runs.push({ ...it, text, f, scale, w: it.tw || m, mw: (m * scale) / 100 });
    }
    // Text inside a table cell goes into that cell. Lines beside a table (same height, outside it) cannot sit next
    // to a Word table in normal flow, so they are kept as background pixels.
    const cellOf = (r) => {
      const cx = r.x + Math.min(r.w, 4), cy = r.y + r.size * 0.6;
      for (const t of tables) for (const c of t.cells) if (cx >= c.x - 1 && cx <= c.x + c.w && cy >= c.y && cy <= c.y + c.h) return c;
      return null;
    };
    const flowRuns = [], beside = [];
    for (const r of runs) {
      const c = cellOf(r);
      if (c) { (c.runs ||= []).push(r); continue; }
      const cy = r.y + r.size * 0.6;
      if (tables.some((t) => cy >= t.y && cy <= t.y + t.h)) beside.push(r); else flowRuns.push(r);
    }
    if (beside.length) await paintText(p, beside);
    // Group into lines by baseline.
    const lines = groupLines(flowRuns);
    const blocks = [...lines.map((l) => ({ y: l.base, line: l })), ...tables.map((t) => ({ y: t.y, table: t }))].sort((a, b) => a.y - b.y);
    const runsOut = (l) => {
      const kids = [], tabs = [];
      let endX = 0;
      l.runs.forEach((r, i) => {
        if (i > 0) {
          const gap = r.x - endX;
          if (gap < r.size * 0.6) {
            if (!/\s$/.test(kids.at(-1).text) && gap > r.size * 0.12) kids.at(-1).text += " ";
          } else { tabs.push(r.x); kids.push({ tab: true }); }
        }
        kids.push({ r, text: r.text });
        endX = r.x + r.w;
      });
      return { tabs, children: kids.map((k) => k.tab ? new TextRun({ children: [new Tab()] }) : textRun(k.r, k.text)) };
    };
    const textRun = (r, text) => new TextRun({
      text, font: r.f.family, bold: r.f.bold, italics: r.f.italic,
      size: Math.max(2, Math.round(r.size * 1.5)), color: toHex(r.color),
      ...(r.underline ? { underline: {} } : {}), ...(r.scale !== 100 ? { scale: r.scale } : {}),
    });
    const B = (b) => (b ? { style: BorderStyle.SINGLE, size: b.size, color: b.color } : { style: BorderStyle.NONE, size: 0, color: "FFFFFF" });
    const tableOut = (t) => {
      const R = t.ys.length - 1;
      const colTw = t.xs.slice(1).map((x, i) => Math.round((x - t.xs[i]) * TWIP));
      const rows = [];
      for (let r = 0; r < R; r++) {
        const cells = t.cells.filter((c) => c.r === r).map((c) => {
          const paras = [];
          let cur = 0;
          const pad = 1.5;
          for (const l of groupLines(c.runs || [])) {
            l.runs.sort((a, b) => a.x - b.x);
            const size = Math.max(...l.runs.map((q) => q.size));
            const lineTw = Math.round(size * 1.15 * TWIP);
            const top = Math.round((l.base - size * 0.93 - c.y - pad) * TWIP);
            const before = Math.max(0, top - cur);
            cur += before + lineTw;
            // Word wraps a line that is wider than the cell; condense it to fit (substitute fonts run wider).
            // Widths: browser measurement may use a fallback font, so trust the larger of it and the PDF width, and
            // keep a 4% safety margin for kerning differences between apps.
            const avail = (c.x + c.w - l.runs[0].x - pad * 2) * 0.96;
            const lastR = l.runs.at(-1);
            const need = lastR.x - l.runs[0].x + Math.max(lastR.mw, lastR.tw || 0);
            if (need > avail && avail > 0) {
              const k = avail / need;
              for (const q of l.runs) q.scale = Math.max(60, Math.floor(q.scale * k));
            }
            const { tabs, children: kids } = runsOut(l);
            paras.push(new Paragraph({
              indent: { left: Math.max(0, Math.round((l.runs[0].x - c.x - pad) * TWIP)) },
              spacing: { before, after: 0, line: lineTw, lineRule: LineRuleType.EXACT },
              tabStops: tabs.map((x) => ({ type: TabStopType.LEFT, position: Math.round((x - c.x - pad) * TWIP) })),
              children: kids,
            }));
          }
          if (!paras.length) paras.push(new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] }));
          return new TableCell({
            children: paras,
            columnSpan: c.cs > 1 ? c.cs : undefined,
            rowSpan: c.rs > 1 ? c.rs : undefined,
            width: { size: Math.round(c.w * TWIP), type: WidthType.DXA },
            margins: { top: Math.round(pad * TWIP), bottom: 0, left: Math.round(pad * TWIP), right: Math.round(pad * TWIP) },
            verticalAlign: VerticalAlignTable.TOP,
            borders: { top: B(c.borders.top), bottom: B(c.borders.bottom), left: B(c.borders.left), right: B(c.borders.right) },
          });
        });
        rows.push(new TableRow({
          children: cells,
          height: { value: Math.round((t.ys[r + 1] - t.ys[r]) * TWIP), rule: HeightRule.ATLEAST },
          cantSplit: true,
        }));
      }
      return new Table({
        rows, columnWidths: colTw, layout: TableLayoutType.FIXED,
        width: { size: colTw.reduce((a, b) => a + b, 0), type: WidthType.DXA },
        indent: { size: Math.round(t.x * TWIP), type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });
    };


    let cursor = 0; // twips used from top of page
    const maxH = Math.round(p.h * TWIP) - 300; // keep a margin so Word never pushes content to a new page
    for (const blk of blocks) {
      if (blk.table) {
        const t = blk.table;
        const before = Math.max(0, Math.round(t.y * TWIP) - cursor);
        // Spacer paragraph sets the table's top; exact tiny line so it adds no height of its own.
        children.push({ spacing: { before: Math.max(0, before - 20), after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] });
        children.push(tableOut(t));
        cursor = Math.round((t.y + t.h) * TWIP);
        continue;
      }
      const l = blk.line;
      l.runs.sort((a, b) => a.x - b.x);
      const size = Math.max(...l.runs.map((r) => r.size));
      const lineTw = Math.round(size * 1.15 * TWIP);
      const top = Math.round((l.base - size * 0.93) * TWIP); // baseline sits ~0.93em into an exact 1.15em line in Word
      if (cursor + lineTw > maxH) break;
      const before = Math.max(0, top - cursor);
      cursor += before + lineTw;
      const { tabs, children: kids } = runsOut(l);
      children.push({
        indent: { left: Math.round(l.runs[0].x * TWIP), right: 0, firstLine: 0 },
        spacing: { before, after: 0, line: lineTw, lineRule: LineRuleType.EXACT },
        tabStops: tabs.map((x) => ({ type: TabStopType.LEFT, position: Math.round(x * TWIP) })),
        widowControl: false,
        children: kids,
      });
    }
    // The background picture floats behind the text, anchored in the first paragraph.
    if (!children.length || children[0] instanceof Table) children.unshift({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] });
    children[0] = { ...children[0], children: [...bgRuns(), ...children[0].children] };
    // A Word section must not end with a table: close with a 1pt paragraph.
    if (children.at(-1) instanceof Table) children.push({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] });
    children.splice(0, children.length, ...children.map((o) => (o instanceof Table ? o : new Paragraph(o))));
    sections.push({
      properties: {
        page: {
          size: { width: Math.round(p.w * TWIP), height: Math.round(p.h * TWIP) },
          margin: { top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0, gutter: 0 },
        },
      },
      children,
    });
  }

  const doc = new Document({ title: model.title || undefined, creator: "Linemend", sections });
  return Packer.toBlob(doc);
}

const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });

/** PDF bytes -> {blob, pages, thumbs, warnings, title}. */
export async function convertPdfToDocx(data, opts = {}) {
  const model = await extractPdf(data, opts);
  const blob = await modelToDocx(model);
  return { blob, title: model.title, warnings: model.warnings, pages: model.pages.length, thumbs: model.pages.map((p) => p.thumb) };
}
