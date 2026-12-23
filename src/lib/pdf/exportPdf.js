// The editor's Download PDF: puts the edits into the original file. Pages nobody touched stay exactly as they were,
// form fields, bookmarks and links included. Changed words are taken out of the page and written again, never covered.
// A page whose content can't be followed safely gets the editor's picture of it as its background instead.
//
// The parts: pageTree.js (order of pages and all that refers to them), contentEdit.js (text in the original),
// itemLayout.js (where letters go) and drawItems.js (drawing what is new, moved or restyled).
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFStream, StandardFonts } from "pdf-lib";
import { rotateModel } from "../../components/tools/pdf-editor/rotate.js";
import { artUnder, formLook } from "./artwork.js";
import { UnsafePage, openPageText, stateBalance, verifyPageText, withoutText } from "./contentEdit.js";
import { Layer, Shelf, parseColor } from "./drawItems.js";
import { isEraser, solid } from "./eraser.js";
import { layoutItem, standardFont } from "./itemLayout.js";
import { cutElement, dropPrivateCopies, keptWords, lostPiece, removedWords, xmpOf, xmpStream } from "./keptWords.js";
import { PageTree } from "./pageTree.js";
import { pruneObjects } from "./pruneObjects.js";
import { isEncrypted, rewritePdf, unlockPdf } from "./qpdf.js";
import { CSS_SCALE, r2 } from "./textRuns.js";

const N = (s) => PDFName.of(s);
const inBrowser = typeof document !== "undefined";
const PT = 1 / CSS_SCALE;
const LOAD = { updateMetadata: false };

/* ---------- what changed ---------- */

const near = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.02;
const turned = (a) => (((a || 0) % 360) + 360) % 360;
const keyOf = (o) => o.oid ?? o.id;

/** Which drawn properties of a text line differ from the original's: "none", "text" (only its words) or "look". */
function changeOf(it, o) {
  const same = near(it.x, o.x) && near(it.y, o.y) && near(it.size, o.size) && Math.abs(turned(it.angle) - turned(o.angle)) < 0.02
    && Math.abs((it.sx || 1) - (o.sx || 1)) < 5e-4 && it.font === o.font && it.color === o.color && (it.opacity ?? 1) === (o.opacity ?? 1)
    && !it.bold === !o.bold && !it.italic === !o.italic && !it.underline === !o.underline && !it.w && !it.bg;
  return !same ? "look" : it.text === o.text ? "none" : it.text.includes("\n") ? "look" : "text";
}

/** Has reflow (reflow.js) moved, stretched or cut off part of the page's background? */
const isReflowed = (p) => !!p.slices && (p.slices.some((s) => s.fill || Math.abs(s.sy - s.y) > 0.05) || p.h - p.slices.reduce((t, s) => t + s.h, 0) > 1);

/** The page's original lines, turned the way the page is now. Pairs of [as it is on the page, as extractPdf returned it]. */
function originals({ w, h, src }) {
  const rot = turned(src.rot);
  let p = { items: src.items, links: [], w: rot % 180 ? h : w, h: rot % 180 ? w : h };
  for (let r = 0; r < rot; r += 90) p = rotateModel(p);
  return src.items.map((o, i) => [p.items[i], o]);
}

/** Corners -> bounding box. */
const bound = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
/** Roughly the area an item takes up, on the page. */
function areaOf(it, o) {
  let w = it.w, h = it.h;
  if (it.type === "text") {
    const chars = Math.max(1, ...it.text.split("\n").map((l) => l.length));
    w ||= o ? (o.tw * (it.size / o.size) * chars) / Math.max(1, o.text.length) : chars * it.size * 0.6;
    h = it.boxH ?? it.size * (it.w ? 1.3 * Math.ceil((chars * it.size * 0.6) / it.w) : 1) * it.text.split("\n").length;
  } else if (it.type === "table") { w = it.cols.reduce((a, b) => a + b, 0); h = 1e4; }
  const a = ((it.angle || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return bound([[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [it.x + x * cos - y * sin, it.y + x * sin + y * cos]));
}
const touch = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const within = (a, b) => a[0] >= b[0] - 1 && a[1] >= b[1] - 1 && a[2] <= b[2] + 1 && a[3] <= b[3] + 1;
/** Does the item hide what is under it? */
const hides = (it) => it.type !== "text" || !!it.bg;
const inItem = (it) => {
  const a = (-(it.angle || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return (x, y) => {
    const dx = x - it.x, dy = y - it.y, u = dx * cos - dy * sin, v = dx * sin + dy * cos, r = Math.min(it.radius || 0, it.w / 2, it.h / 2);
    if (u < 0 || v < 0 || u > it.w || v > it.h) return false;
    return !r || Math.hypot(Math.max(0, r - u, u - it.w + r), Math.max(0, r - v, v - it.h + r)) <= r; // round corners
  };
};

/** How much of a box the erasers cover: "whole", "part", or null when they touch no more than its edge. */
function coverage([x1, y1, x2, y2], erasers) {
  const inside = erasers.map(inItem), hit = (x, y) => inside.some((f) => f(x, y)), w = x2 - x1, h = y2 - y1, edge = Math.min(4, w * 0.2, h * 0.2);
  const spots = (inset, n) => Array.from({ length: n * n }, (_, i) => hit(x1 + inset + ((w - 2 * inset) * (i % n)) / (n - 1), y1 + inset + ((h - 2 * inset) * Math.floor(i / n)) / (n - 1)));
  if (spots(Math.min(1, edge), 12).every(Boolean)) return "whole";
  // A thin eraser can fit between the spots, so look at it from both sides.
  const inner = [x1 + edge, y1 + edge, x2 - edge, y2 - edge];
  return spots(edge, 24).some(Boolean) || erasers.some((e) => !e.angle && touch([e.x, e.y, e.x + e.w, e.y + e.h], inner)) ? "part" : null;
}

/** What has to happen to a page of the original. */
function planPage(p) {
  const pairs = originals(p), byId = new Map(pairs.map((pair) => [keyOf(pair[1]), pair])), used = new Set(), over = [];
  const items = p.items.filter((it) => !it.hidden).map((it) => {
    const pair = it.type === "text" && it.oid != null && !used.has(it.oid) ? byId.get(it.oid) : undefined;
    if (pair) used.add(it.oid);
    const area = areaOf(it, pair?.[0]), change = pair ? changeOf(it, pair[0]) : "new";
    // Text stays under whatever comes later. If something that comes earlier covers it, it has to be drawn again on top.
    const lifted = change === "look" || change === "new" || over.some((b) => touch(area, b));
    if (lifted && hides(it)) over.push(area);
    return { it, o: pair?.[1], change, lifted, area };
  });
  items.forEach((e, i) => {
    const erasers = items.slice(i + 1).filter((x) => isEraser(x.it) && touch(e.area, x.area)).map((x) => x.it);
    if (!erasers.length || (e.it.type !== "text" && e.it.type !== "table")) return;
    e.gone = !!e.o && e.change !== "text" && erasers.some((x) => !x.angle && !x.radius && within(e.area, [x.x, x.y, x.x + x.w, x.y + x.h]));
    e.erasers = erasers;
    if (e.change === "text") e.lifted = true;
  });
  const removed = pairs.filter(([, o]) => !used.has(keyOf(o))).map(([, o]) => o);
  return { items, removed, touched: removed.length > 0 || items.some((e) => e.lifted || e.change !== "none" || e.erasers) };
}

/* ---------- small PDF helpers ---------- */

const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const invert = ([a, b, c, d, e, f]) => { const k = a * d - b * c; return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]; };
const numbers = (a) => (a instanceof PDFArray ? a.asArray().map((_, i) => a.lookup(i)).map((v) => (v instanceof PDFNumber ? v.asNumber() : NaN)) : []);
const subtype = (a) => a.lookup(N("Subtype"))?.decodeText?.() ?? "";
const real = (v) => v.map((x) => x.toFixed(6).replace(/\.?0+$/, "")).join(" ");

/** Every form field, with the value of its nearest parent that has one. */
function fieldsOf(doc) {
  const form = doc.catalog.lookup(N("AcroForm")), out = [], seen = new Set();
  const walk = (list, type) => {
    for (let i = 0; list instanceof PDFArray && i < list.size(); i++) {
      const f = list.lookup(i);
      if (!(f instanceof PDFDict) || seen.has(f)) continue;
      seen.add(f);
      const t = f.lookup(N("FT")) ?? type;
      out.push({ f, type: t });
      walk(f.lookup(N("Kids")), t);
    }
  };
  if (form instanceof PDFDict) walk(form.lookup(N("Fields")));
  return out;
}
const signatures = (doc) => fieldsOf(doc).filter(({ f, type }) => type === N("Sig") && f.lookup(N("V")) instanceof PDFDict);

/** A changed file can't stay signed: take the signatures' data out, so that readers don't report damage. */
function dropSignatures(doc) {
  for (const { f } of signatures(doc)) f.delete(N("V"));
  doc.catalog.delete(N("Perms"));
  const form = doc.catalog.lookup(N("AcroForm"));
  if (form instanceof PDFDict) form.delete(N("SigFlags"));
}

async function unlocked(bytes, password, wasmUrl) {
  return isEncrypted(bytes) ? unlockPdf(bytes, { password: password || "", wasmUrl: wasmUrl ?? await qpdfUrl() }) : bytes;
}
const qpdfUrl = async () => (inBrowser ? (await import("@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url")).default : undefined);

/** What the user should know before downloading. Throws QpdfError "wrong-password". */
export async function inspectSource(/** @type {Uint8Array} */ bytes, /** @type {string} */ password, /** @type {string} */ wasmUrl) {
  const encrypted = isEncrypted(bytes), doc = await PDFDocument.load(await unlocked(bytes, password, wasmUrl), LOAD);
  return { encrypted, signed: signatures(doc).length > 0, pageCount: doc.getPageCount() };
}

/** Is the document still what was opened, so that the original can be passed on as it is? `count`: the original's pages. */
export const isUnchanged = (model, count) => !model.renamed && model.pages.length === count
  && model.pages.every((p, i) => p.src?.index === i && !turned(p.src.rot) && !isReflowed(p) && !planPage(p).touched);

const noNotes = () => ({ pictureText: 0, picturePages: [], keptWords: [], lostExtras: { pages: [], kinds: [] }, erasedExtras: { pages: [], kinds: [], outlined: [] }, coveredPages: [], filledFields: false });

/**
 * The editor numbers pages the way PDF.js finds them, the file is changed with pdf-lib. In damaged files they can see different
 * pages, or the same one twice: then the wrong page would be changed or deleted.
 */
async function samePages(doc, pdf) {
  const pages = doc.getPages();
  if (pages.length !== pdf.numPages || new Set(pages.map((p) => p.ref)).size !== pages.length) return false;
  for (const [i, { ref }] of pages.entries()) {
    const at = (await pdf.getPage(i + 1)).ref;
    if (at?.num !== ref.objectNumber || at.gen !== ref.generationNumber) return false;
  }
  return true;
}

/** Any picture the browser can show -> PNG. */
async function toPng(src) {
  if (!inBrowser) throw new Error("This picture needs a browser");
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || 1000; c.height = img.naturalHeight || 1000;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("A picture could not be read");
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Paint boxes over a picture, so that what was there is gone from it. `keep`: strips of it that are used; the rest is wiped too.
 * @param {string} src @param {{ w: number, h: number, boxes: any[], keep?: number[][] }} o in px, the picture being w by h
 */
async function paintOver(src, { w, h, boxes, keep }) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.scale(c.width / w, c.height / h);
  if (keep) { g.beginPath(); for (const [y, tall] of keep) g.rect(0, y, w, tall); g.clip(); }
  g.drawImage(img, 0, 0, w, h);
  for (const b of boxes) {
    g.save();
    if (b.strip) { g.beginPath(); g.rect(0, b.strip[0], w, b.strip[1]); g.clip(); }
    g.translate(b.x, b.y);
    g.rotate(((b.angle || 0) * Math.PI) / 180);
    g.fillStyle = b.fill;
    g.beginPath();
    g.roundRect(0, 0, b.w, b.h, Math.min(b.radius || 0, b.w / 2, b.h / 2));
    g.fill();
    g.restore();
  }
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("A picture could not be made");
  return new Uint8Array(await blob.arrayBuffer());
}

/* ---------- words that are gone, and words that are left ---------- */

/** The text of an item that isn't under an eraser, word by word. Where the letters are is only roughly known. */
function shownText({ it, o, gone, erasers }) {
  if (gone) return "";
  if (it.type === "table") return erasers ? "" : it.cells.flat().map((c) => (typeof c === "string" ? c : c?.text ?? "")).join("\n");
  if (it.type !== "text") return "";
  if (!erasers) return it.text;
  if (it.text.includes("\n") || it.w) return "";
  const inside = erasers.map(inItem), a = ((it.angle || 0) * Math.PI) / 180, chars = Math.max(1, it.text.length);
  const wide = (o ? (o.tw * it.size * chars) / (o.size * Math.max(1, o.text.length)) : chars * it.size * 0.6) / chars;
  const hidden = (i) => [0.2, 0.5, 0.8].some((v) => { const x = (i + 0.5) * wide, y = v * it.size; return inside.some((f) => f(it.x + x * Math.cos(a) - y * Math.sin(a), it.y + x * Math.sin(a) + y * Math.cos(a))); });
  return it.text.replace(/\S+/g, (w, at) => (Array.from(w, (_, i) => hidden(at + i)).some(Boolean) ? " " : w));
}

/** Files keep their title in two places. */
function retitle(doc, title) {
  doc.setTitle(title);
  const old = doc.catalog.lookup(N("Metadata")), xml = title.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  if (!old) return;
  const now = cutElement(xmpOf(old), "dc:title", `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xml}</rdf:li></rdf:Alt></dc:title>`);
  if (!now) { doc.catalog.delete(N("Metadata")); return; } // broken, and the old title can't be told from the rest
  const rest = now.rest.split(/\bdc:title=/).map((part, i) => {
    if (!i) return part;
    const end = part.indexOf(part[0], 1);
    return `dc:title="${xml}"${end < 0 ? part : part.slice(end + 1)}`;
  }).join("");
  if (now.cut.length || rest !== now.rest) doc.catalog.set(N("Metadata"), doc.context.register(xmpStream(doc, rest)));
}

/* ---------- drawing ---------- */

/** Draws items on a layer, choosing how each piece of text is best kept. */
class Painter {
  constructor(layer, { shelf, renderText, liftFor, penFor, notes, asPicture, onCovered }) {
    Object.assign(this, { layer, shelf, renderText, liftFor, penFor, notes, asPicture, onCovered });
    this.widthOf = (name, s, size) => { try { return this.shelf.fonts.get(name).widthOfTextAtSize(s, size); } catch { return s.length * size * 0.5; } };
  }

  async layout(it) {
    if (!inBrowser) for (const f of Object.values(StandardFonts)) if (!/Symbol|Zapf/.test(f)) await this.shelf.font(f);
    return layoutItem(it, this.widthOf);
  }

  /**
   * @param {any} it @param {any} [o] the original line it was @param {string} [change] see changeOf
   * @param {any[]} [erasers] drawn over it later: the letters they cover are left out
   */
  async draw(it, o, change, erasers) {
    this.covers = erasers?.length ? erasers.map(inItem) : null;
    if (it.type === "rect") return this.layer.rect(it);
    if (it.type === "image") return this.layer.image(it);
    if (it.type === "table") return this.table(it);
    if (it.text.trim() || it.bg) return this.text(it, o, change);
  }

  /** Is this point of an item (in px from its corner, before it is stretched) under the eraser? */
  covered(it, x, y, stretch) {
    const a = ((it.angle || 0) * Math.PI) / 180, u = x * stretch, px = it.x + u * Math.cos(a) - y * Math.sin(a), py = it.y + u * Math.sin(a) + y * Math.cos(a);
    return this.covers.some((f) => f(px, py));
  }

  /** The parts of each line that aren't under the eraser. */
  async uncovered(it, lines, stretch = 1) {
    if (!this.covers) return lines;
    const font = await this.shelf.font(standardFont(it) ?? StandardFonts.Helvetica), wide = (c) => { try { return font.widthOfTextAtSize(c, 1); } catch { return 0.6; } };
    return lines.flatMap((l) => {
      const chars = Array.from(l.text), widths = chars.map(wide), scale = l.w / (widths.reduce((a, b) => a + b, 0) || 1), out = [];
      let x = l.x, part = null;
      chars.forEach((c, i) => {
        const w = widths[i] * scale;
        if (this.covered(it, x + w / 2, l.y - 0.3 * it.size, stretch)) part = null;
        else { if (!part) out.push(part = { text: "", x, y: l.y, w: 0 }); part.text += c; part.w += w; }
        x += w;
      });
      return out.filter((p) => p.text.trim());
    });
  }

  async text(it, o, change) {
    const { layer } = this, lift = o ? await this.liftFor(o) : null, own = !!o && it.font === o.font && !(it.bold && lift?.fixedWeight);
    if (lift?.invisible && change === "none") { // recognised words of a scan: the picture shows them already
      const { lines } = await this.layout(it);
      return layer.place(it, layer.ghost(it, await this.uncovered(it, lines, it.sx || 1)), it.sx || 1);
    }
    // The page's own colour value where it is known. On the editor's picture, the colour the editor measured there is the safe one.
    const color = o && it.color === o.color && !this.asPicture ? lift?.fill : null, style = { fill: color, color: it.color, bold: it.bold, italic: it.italic, size: it.size };
    // 1. The PDF's own font, letter by letter where the original had them.
    if (own && lift && !lift.invisible && !it.w && !it.text.includes("\n")) {
      const k = it.size / o.size, glyphs = lift.glyphs(it.text);
      if (glyphs) {
        const end = glyphs.reduce((a, b) => (b.x + b.em * b.m[0] > a.x + a.em * a.m[0] ? b : a)), x = Math.min(...glyphs.map((g) => g.x)) * k;
        const line = { x, y: lift.baseline * k, w: (end.x + end.em * end.m[0]) * k - x };
        const across = (it.sx || 1) / (o.sx || 1), shown = this.covers ? glyphs.filter((g) => !this.covered(it, (g.x + (g.em * g.m[0]) / 2) * k, g.y * k - 0.3 * it.size, across)) : glyphs;
        const body = [...layer.fill(it.bg, Layer.box(0, 0, line.x + line.w, it.size)), ...layer.own(shown, { ...style, k, outline: lift.outline }), ...layer.underline(it, [line])];
        return layer.place(it, body, across);
      }
    }
    const { w, h, lines } = await this.layout(it);
    if (own && lift && !lift.invisible && lines.length === 1 && !it.w) lines[0].y = lift.baseline * (it.size / o.size);
    const back = layer.fill(it.bg, Layer.box(0, 0, w, h));
    const finish = (body, line = true) => layer.place(it, [...back, ...body, ...(line ? layer.underline(it, lines) : [])], it.sx || 1);
    if (!lines.length) return finish([]);
    // 2. The same font for text that was laid out anew.
    const pen = own && lift && !lift.invisible ? { lift, o } : it.font.startsWith('"pdf_') ? await this.penFor(it) : null;
    if (pen && !pen.lift.invisible && !(it.bold && pen.lift.fixedWeight)) {
      const k = it.size / pen.o.size, body = [];
      for (const l of lines) {
        const glyphs = pen.lift.write(l.text.trimEnd());
        if (!glyphs) { body.length = 0; break; }
        const end = glyphs.at(-1), wide = (end.x + end.em * end.m[0]) * k, stretch = wide > 0 && l.w ? Math.min(2, Math.max(0.5, l.w / wide)) : 1;
        const shown = this.covers ? glyphs.filter((g) => !this.covered(it, l.x + stretch * (g.x + (g.em * g.m[0]) / 2) * k, l.y - 0.3 * it.size, it.sx || 1)) : glyphs;
        body.push(`q ${real([stretch, 0, 0, 1, l.x, l.y])} cm`, ...layer.own(shown, { ...style, k, outline: pen.lift.outline }), "Q");
      }
      if (body.length) return finish(body);
    }
    // 3. A standard font. On a picture page the original's text is drawn as the browser shows it instead.
    const exact = this.asPicture && it.font.startsWith('"pdf_') && this.renderText;
    const shown = await this.uncovered(it, lines, it.sx || 1), body = exact ? null : await layer.standard(it, shown);
    if (body) return finish(body);
    // 4. A sharp picture, with invisible letters on top so that it can still be selected and searched.
    const pic = await this.renderText?.(it);
    if (!pic) throw new Error("Some text could not be drawn");
    if (this.covers) this.onCovered?.(); // the picture has all of the text
    if (!exact) this.notes.pictureText++;
    return finish([await layer.picture(pic.png, pic.x, pic.y, pic.w, pic.h), ...layer.ghost(it, shown)], false);
  }

  async table(it) {
    const { layer } = this, { cells = [] } = await this.layout(it), pad = it.pad ?? 6, line = it.strokeWidth ?? 1, body = [];
    const heads = cells.filter((c) => c.head).map((c) => Layer.box(c.x, c.y, c.w, c.h));
    if (heads.length) body.push(...layer.fill(it.headerFill || "#DFE5D3", heads.join(" ")));
    for (const c of cells) {
      if (!c.lines.length) continue;
      const cell = { type: "text", text: c.lines.map((l) => l.text).join("\n"), size: it.size, font: it.font, color: it.color, bold: c.head };
      const lines = await this.uncovered({ ...cell, x: it.x, y: it.y, angle: it.angle }, c.lines), std = await layer.standard(cell, lines);
      if (std) { body.push(...std); continue; }
      const dx = c.x + pad + line / 2, dy = c.y + pad + line / 2;
      const pic = await this.renderText?.({ ...cell, w: c.w - 2 * pad - line + 1, align: "left" });
      if (!pic) throw new Error("Some text could not be drawn");
      if (this.covers) this.onCovered?.();
      this.notes.pictureText++;
      body.push(await layer.picture(pic.png, dx + pic.x, dy + pic.y, pic.w, pic.h), ...layer.ghost(cell, lines));
    }
    const stroke = line > 0 && parseColor(it.stroke || "#1C1F16");
    if (stroke) body.push(`q ${stroke.a < 1 ? `${layer.alpha(stroke.a)} ` : ""}${real(stroke.rgb)} RG ${line} w ${cells.map((c) => Layer.box(c.x, c.y, c.w, c.h)).join(" ")} S Q`);
    layer.place(it, body);
  }

  /** The editor's picture of the page without its text. Reflowed pages show it in slices. */
  async background(p, /** @type {string|Uint8Array} */ bg) {
    if (!p.bg) return;
    const { layer } = this, out = [];
    if (!p.slices) out.push(await layer.picture(bg, 0, 0, p.w, p.h));
    for (const s of [...(p.slices || [])].sort((a, b) => Number(!!a.fixed) - Number(!!b.fixed))) {
      const pic = s.fill ? await layer.picture(s.fill, 0, s.y, p.w, s.h) : await layer.picture(bg, 0, s.y - s.sy, p.w, p.h);
      out.push(`q ${Layer.box(0, s.y, p.w, s.fill ? s.h : s.h + 0.5)} W n ${pic} Q`);
    }
    layer.out.push(...out);
  }
}

/* ---------- the export ---------- */

/** One attempt. `pictures`: model pages that must use the editor's picture as their background. */
class Build {
  constructor(o) { Object.assign(this, o); }

  async run() {
    const { model, bytes, onProgress } = this;
    this.notes = noNotes();
    this.doc = bytes ? await PDFDocument.load(bytes, LOAD) : await PDFDocument.create({ updateMetadata: false });
    this.ctx = this.doc.context;
    this.shelf = new Shelf(this.doc, this.convertImage);
    this.tree = bytes ? new PageTree(this.doc) : null;
    this.checks = []; this.unsure = false; this.erased = { words: [], fields: new Set() }; this.plainForms = { made: new Map(), left: 3e7 }; this.readers = new Map(); this.lifts = new Map();
    this.sources = this.tree ? [...this.tree.pages] : [];
    const isOriginal = (p) => !!p.src && p.src.index < this.sources.length;
    const plans = model.pages.map((p) => (isOriginal(p) ? planPage(p) : null));
    // Where every line came from: reflow moves lines on to other pages.
    this.origin = new Map();
    this.byFont = new Map();
    for (const p of model.pages) if (isOriginal(p)) for (const o of p.src.items) {
      if (!this.origin.has(keyOf(o))) this.origin.set(keyOf(o), { o, index: p.src.index });
      if (!this.byFont.has(o.font)) this.byFont.set(o.font, { o, index: p.src.index });
    }
    // Look everything up while the file is still as it was.
    for (const [i, p] of model.pages.entries()) await this.prepare(p, plans[i], i);

    const entries = model.pages.map((p) => (isOriginal(p) ? { index: p.src.index } : { size: /** @type {[number, number]} */ ([p.w * PT, p.h * PT]) }));
    let pages;
    if (this.tree) pages = this.tree.arrange(entries);
    else pages = entries.map((e) => this.doc.addPage(/** @type {any} */ (e).size));

    for (const [i, p] of model.pages.entries()) {
      if (isOriginal(p)) await this.original(p, plans[i], pages[i], i);
      else await this.added(p, pages[i], i);
      onProgress?.(i + 1, model.pages.length);
    }
    await this.placeAnnots(pages, isOriginal);
    await this.shelf.finish();
    if (!this.tree) this.doc.setTitle(model.title || "Document");
    this.tree?.finish();
    let renamed = false;
    if (this.tree) {
      const form = this.doc.catalog.lookup(N("AcroForm"));
      if (form instanceof PDFDict) form.delete(N("XFA")); // a second copy of the form, with the old pages and values
      dropSignatures(this.doc);
      const title = model.renamed ? (model.title || "").trim() : undefined;
      if (title !== undefined) retitle(this.doc, title);
      renamed = title !== undefined;
      dropPrivateCopies(this.doc);
    }
    pruneObjects(this.doc);
    if (this.tree) {
      const { removed, visible } = await this.words(plans), holds = removedWords(removed, visible);
      const fields = fieldsOf(this.doc), found = holds ? [...(this.unsure ? ["other pages"] : []), ...keptWords(this.doc, holds, renamed)] : [];
      // An erased field can be shown in other places too, and then keeps its value.
      if (fields.some(({ f }) => this.erased.fields.has(f)) && !found.includes("form fields")) found.push("form fields");
      this.notes.keptWords = found;
      this.notes.filledFields = fields.some(({ f, type }) => (type === N("Tx") || type === N("Ch")) && !!/** @type {any} */ (f.lookup(N("V")))?.decodeText?.().trim());
    }
    return this.doc.save({ useObjectStreams: true, updateFieldAppearances: false });
  }

  /** All text that the original had and the result doesn't show the same way, and all text it does show. */
  async words(plans) {
    const visible = [], now = new Map(), removed = [];
    this.model.pages.forEach((p, i) => {
      for (const e of (plans[i] ?? planPage({ ...p, src: { rot: 0, items: [] } })).items) {
        const s = shownText({ ...e, o: e.o ?? this.origin.get(e.it.oid)?.o });
        visible.push(s);
        if (e.it.type === "text" && e.it.oid != null) now.set(e.it.oid, [...(now.get(e.it.oid) ?? []), s]);
      }
    });
    const pages = new Set(this.model.pages.flatMap((p) => p.src?.index ?? []));
    for (const text of this.erased.words) removed.push({ text });
    for (const { o } of this.origin.values()) {
      const left = now.get(keyOf(o)) ?? [];
      if (!left.includes(o.text)) removed.push({ text: o.text, piece: left.length ? lostPiece(o.text, left[0]) : o.text });
    }
    for (let i = 0; i < this.sources.length; i++) {
      if (pages.has(i)) continue;
      // Not in the result, or only as a picture: the editor's lines of this page are gone, so read them again.
      try {
        const page = await this.jsPage(i), { items } = await page.getTextContent();
        const lines = [...items.map((t) => t.str + (t.hasEOL ? "\n" : "")).join("").split("\n"), ...(await page.getAnnotations()).flatMap((a) => (a.subtype === "FreeText" && a.textContent) || [])];
        for (const text of lines) if (text.trim()) removed.push({ text, page: true });
      } catch { /* its words can't be read by anyone */ }
    }
    return { removed, visible };
  }

  /** Is a picture that the user put on the page under an eraser? It is only covered. */
  coversItem(items) { return items.some((e, i) => e.it.type === "image" && items.slice(i + 1).some((x) => isEraser(x.it) && touch(x.area, e.area))); }

  /** Is a picture or a drawing of the original under an eraser? */
  async coversArt(p, items) {
    const erasers = items.filter((e) => isEraser(e.it));
    if (!erasers.length) return false;
    try {
      const page = await this.jsPage(p.src.index), { OPS, AnnotationMode } = this.pdfjs, back = await this.spaceOf(p);
      const list = await page.getOperatorList({ annotationMode: AnnotationMode.DISABLE }), fonts = new Map();
      for (const [i, fn] of list.fnArray.entries()) {
        const name = fn === OPS.setFont ? list.argsArray[i][0] : null;
        if (name && !fonts.has(name)) fonts.set(name, await new Promise((done, fail) => { page.commonObjs.get(name, done); setTimeout(fail, 5000); }));
      }
      return artUnder(list, OPS, erasers.map(({ area: [x1, y1, x2, y2] }) => bound([[x1, y1], [x2, y1], [x1, y2], [x2, y2]].map(([x, y]) => apply(back, x, y)))), fonts);
    } catch { return true; } // it can't be ruled out
  }

  /**
   * The editor's picture of a page, with what the eraser covers wiped from it. Pages that share one picture (reflow) each get
   * their own, with only the parts they show: otherwise the covered part, or a part whose page was deleted, would stay in it.
   */
  async wiped(p, i) {
    const boxes = p.items.filter((it) => !it.hidden && isEraser(it)).map(solid);
    let left = boxes.length > 0;
    if (!p.bg || (!left && !isReflowed(p))) return p.bg;
    if (this.paintOver) {
      try {
        const strips = p.slices?.filter((s) => !s.fill); // kept 2 px wider: viewers blend the edge, and white there shows as a line
        return await this.paintOver(p.bg, { w: p.w, h: p.h, ...(strips ? { keep: strips.map((s) => [s.sy - 2, s.h + 4]) } : {}),
          boxes: strips ? strips.flatMap((s) => boxes.map((b) => ({ ...b, y: b.y - (s.y - s.sy), strip: [s.sy, s.h + 0.5] }))) : boxes });
      } catch { left = true; } // tell the user instead
    }
    if (left) this.covered(i);
    return p.bg;
  }
  drop(page, refs) { if (refs.length) { const gone = new Set(refs); this.tree.dropAnnots(page.node, (_, raw) => gone.has(raw)); } }
  covered(i) { if (!this.notes.coveredPages.includes(i + 1)) this.notes.coveredPages.push(i + 1); }

  /** Links whose own text was deleted, and that would stay behind as an invisible spot. */
  deadLinks(p, plan, page, toPx) {
    const area = ([a, b, c, d]) => Math.max(0, c - a) * Math.max(0, d - b), shared = (a, b) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
    const pairs = originals(p), away = new Set([...plan.removed, ...plan.items.filter((e) => e.o && e.gone).map((e) => e.o)]);
    if (!away.size) return;
    const gone = pairs.filter(([, o]) => away.has(o)).map(([it, o]) => areaOf(it, it.angle ? undefined : o));
    const left = plan.items.filter((e) => !e.gone && !isEraser(e.it)).map((e) => e.area);
    this.tree.dropAnnots(page.node, (a) => {
      const rect = numbers(a.lookup(N("Rect")));
      if (subtype(a) !== "Link" || rect.length !== 4 || rect.some(Number.isNaN)) return false;
      const box = bound([apply(toPx, rect[0], rect[1]), apply(toPx, rect[2], rect[3])]), whole = area(box);
      return whole > 0 && gone.reduce((t, g) => t + shared(box, g), 0) > whole * 0.5 && !left.some((b) => shared(box, b) > whole * 0.05);
    });
  }

  /**
   * Form fields, stamps and comments are drawn above the page, so an eraser drawn on the page would not hide them. What it
   * covers whole has to go; what it covers in part becomes part of the page, as the editor shows it: without any words.
   * @param {Map<any, any>} notes typed-on notes whose lines are items of their own -> the original's
   * @returns {{ whole: any[], part: any[], typed: Set<any> }} as listed on the page; `typed`: those of `notes`, the original's
   */
  underEraser(plan, page, toPx, notes) {
    const erasers = plan.items.filter((e) => isEraser(e.it)).map((e) => e.it), list = page.node.lookup(N("Annots")), whole = [], part = [], typed = new Set();
    if (!erasers.length || !(list instanceof PDFArray)) return { whole, part, typed };
    for (const raw of list.asArray()) {
      const a = this.ctx.lookup(raw);
      if (!(a instanceof PDFDict) || subtype(a) === "Popup") continue;
      const rect = numbers(a.lookup(N("Rect")));
      if (rect.length !== 4 || rect.some(Number.isNaN)) continue;
      const how = coverage(bound([[rect[0], rect[1]], [rect[2], rect[1]], [rect[0], rect[3]], [rect[2], rect[3]]].map(([x, y]) => apply(toPx, x, y))), erasers);
      if (how && notes.has(raw)) typed.add(notes.get(raw));
      else if (how === "whole") whole.push(raw); else if (how === "part" && subtype(a) !== "Link") part.push(raw);
    }
    // Answers to a comment go with it.
    for (let more = true; more;) {
      more = false;
      for (const raw of list.asArray()) {
        const to = this.ctx.lookup(raw)?.get?.(N("IRT"));
        if (to && !whole.includes(raw) && !part.includes(raw) && (whole.includes(to) || part.includes(to))) { whole.push(raw); more = true; }
      }
    }
    return { whole, part, typed };
  }

  /** Before erased annotations go: remember their words, and the fields whose value may have to stay for another place. */
  noteErased(refs) {
    for (const raw of refs) {
      const a = this.ctx.lookup(raw);
      this.erased.words.push(...["Contents", "T", "Subj"].map((k) => a.lookup(N(k))).filter((v) => subtype(a) !== "Widget" && v?.decodeText).map((v) => v.decodeText()));
      if (subtype(a) !== "Widget") continue;
      for (let f = a, d = 0; f instanceof PDFDict && d < 50; f = f.lookup(N("Parent")), d++) {
        const v = f.lookup(N("V"));
        if (!v) continue;
        if (!(v instanceof PDFName)) this.erased.fields.add(f);
        for (const x of v instanceof PDFArray ? v.asArray().map((_, i) => v.lookup(i)) : [v]) if (!(x instanceof PDFName) && x?.decodeText) this.erased.words.push(x.decodeText());
        break;
      }
    }
  }

  /** Remember what a page that became a picture can't do any more. */
  lose(i, annots, { pages, kinds: known } = this.notes.lostExtras) {
    const kinds = annots.map((a) => ({ Widget: "form fields", Text: "sticky notes", Popup: "", Link: "", FreeText: "", Stamp: "stamps", FileAttachment: "attached files" })[subtype(a)] ?? (/** @type {any} */ (a.lookup(N("Contents")))?.decodeText?.().trim() ? "comments" : ""));
    if (!kinds.some(Boolean)) return;
    if (!pages.includes(i + 1)) pages.push(i + 1);
    for (const k of kinds) if (k && !known.includes(k)) known.push(k);
  }

  /** A page of the original in PDF.js. */
  jsPage(index) { return this.pdf.getPage(index + 1); }

  reader(index) {
    if (!this.readers.has(index)) {
      this.readers.set(index, this.jsPage(index).then((pdfjsPage) => openPageText({ doc: this.doc, page: this.sources[index], pdfjsPage, pdfjs: this.pdfjs }))
        .catch((e) => { if (e instanceof UnsafePage) return null; throw e; }));
    }
    return this.readers.get(index);
  }

  /** How an original line can be drawn somewhere else (null: it can't). Must first be asked before the file changes. */
  async liftOf(o) {
    const key = keyOf(o);
    if (!this.lifts.has(key)) this.lifts.set(key, this.reader(this.origin.get(key).index).then((r) => r?.lift(this.origin.get(key).o) ?? null));
    return this.lifts.get(key);
  }

  /** An original line in the same font as a new one. */
  async penOf(it) {
    const from = this.byFont.get(it.font);
    if (!from) return null;
    const lift = await this.liftOf(from.o);
    return lift ? { lift, o: from.o } : null;
  }

  usesPicture(p, i) { return this.pictures.has(i) || isReflowed(p); }

  async prepare(p, plan, i) {
    const visible = p.items.filter((it) => it.type === "text" && !it.hidden);
    if (!plan || this.usesPicture(p, i)) {
      for (const it of visible) if (this.origin.has(it.oid)) await this.liftOf(this.origin.get(it.oid).o); else await this.penOf(it);
      return;
    }
    if (!plan.touched) return;
    plan.typed = await this.typedOn(p.src);
    for (const e of plan.items) if (e.o && (e.lifted || e.change === "text")) await this.liftOf(e.o); else if (e.change === "new" && e.it.type === "text") await this.penOf(e.it);
  }

  /** Typed-on notes (FreeText) that extractPdf turned into lines: line -> annotation. Must match its sums exactly. */
  async typedOn(src) {
    const page = await this.jsPage(src.index), out = new Map(), view = page.getViewport({ scale: CSS_SCALE }), { Util } = this.pdfjs;
    const left = new Set(src.items);
    for (const a of await page.getAnnotations()) {
      if (a.subtype !== "FreeText" || !a.rect || !(a.textContent?.length || a.contentsObj?.str)) continue;
      const [x1, y1] = Util.normalizeRect([...view.convertToViewportPoint(a.rect[0], a.rect[1]), ...view.convertToViewportPoint(a.rect[2], a.rect[3])]);
      const da = /([\d.]+)\s+Tf/.exec(a.defaultAppearanceData?.fontSize ? "" : a.defaultAppearance || "");
      const size = (a.defaultAppearanceData?.fontSize || (da ? +da[1] : 0) || 12) * CSS_SCALE;
      (a.textContent?.length ? a.textContent : a.contentsObj.str.split(/\r\n?|\n/)).forEach((t, i) => {
        const o = [...left].find((it) => it.text === t && it.psName === "Helvetica" && near(it.x, r2(x1 + 2 * CSS_SCALE)) && near(it.y, r2(y1 + 2 * CSS_SCALE + i * size * 1.15)));
        if (o) { left.delete(o); out.set(o, a.id); }
      });
    }
    return out;
  }

  /** Page coordinates: from the editor's px to the PDF's own units. */
  async spaceOf(p) {
    const js = await this.jsPage(p.src.index);
    return invert(js.getViewport({ scale: CSS_SCALE, rotation: (js.rotate + turned(p.src.rot)) % 360 }).transform);
  }

  async original(p, plan, page, i) {
    if (p.src.rot) page.node.set(N("Rotate"), PDFNumber.of(turned(page.getRotation().angle + p.src.rot)));
    if (this.coversItem(plan.items)) this.covered(i);
    if (!isReflowed(p)) { // for those, see placeAnnots
      const toPx = invert(await this.spaceOf(p));
      this.deadLinks(p, plan, page, toPx);
      const ids = new Set(plan.typed?.values()), here = await this.noteRefs(page, ids, p.src.index) ?? [];
      plan.under = this.underEraser(plan, page, toPx, new Map(here.map((ref, k) => [ref, this.refOf([...ids][k])])));
      this.noteErased([...plan.under.whole, ...plan.under.part]);
      this.drop(page, plan.under.whole);
      this.lose(i, plan.under.part.map((x) => this.ctx.lookup(x)), this.notes.erasedExtras);
    }
    if (this.usesPicture(p, i)) return this.picturePage(p, plan, page, i);
    if (!plan.touched) return;
    if (!await this.editPage(p, plan, page, i)) return this.picturePage(p, plan, page, i);
  }

  /** Change the page itself. False if that isn't safe; the page is then as it was. */
  async editPage(p, plan, page, i) {
    if (!stateBalance(this.doc, page)) return false; // nobody can say where something added to it would end up
    const { typed } = plan, gone = new Set(), changes = [], waiting = [];
    // A typed-on note is one annotation: if one of its lines changes, all of them are drawn on the page instead.
    const altered = (e) => e.lifted || e.gone || e.erasers || e.change !== "none";
    for (const e of plan.items) if (e.o && typed.has(e.o) && altered(e)) gone.add(typed.get(e.o));
    for (const o of plan.removed) if (typed.has(o)) gone.add(typed.get(o)); else changes.push({ item: o, text: null, invisible: true });
    for (const id of typed.values()) if (plan.under.typed.has(this.refOf(id))) gone.add(id); // its frame is above the page too
    const notes = await this.noteRefs(page, gone, p.src.index);
    if (!notes) return false;
    notes.push(...plan.under.part);

    const draws = [];
    for (const [z, e] of plan.items.entries()) {
      const { it, o } = e;
      if (o && typed.has(o)) { if (gone.has(typed.get(o)) && !e.gone) draws.push({ z, e }); continue; }
      if (!o) { if (!e.gone) draws.push({ z, e }); continue; }
      const lift = e.lifted || e.change === "text" ? await this.liftOf(o) : null;
      if (e.lifted || e.gone || lift?.invisible) {
        changes.push({ item: o, text: null, invisible: true });
        if (!e.gone) draws.push({ z, e });
      } else if (e.change === "text") {
        waiting.push({ z, e, at: changes.length });
        changes.push({ item: o, text: it.text });
      } else if (e.erasers) {
        const inside = e.erasers.map(inItem), space = invert(await this.spaceOf(p));
        changes.push({ item: o, text: o.text, invisible: true, hides: (x, y) => { const at = apply(space, x, y); return inside.some((f) => f(at[0], at[1])); } });
      }
    }
    let result = null;
    if (changes.length) {
      try {
        const own = this.sources[p.src.index] === page, reader = own ? await this.reader(p.src.index)
          : await openPageText({ doc: this.doc, page, pdfjsPage: await this.jsPage(p.src.index), pdfjs: this.pdfjs });
        if (!reader) return false;
        result = reader.edit(changes);
        this.unsure ||= !!result.unsure;
      } catch (e) {
        if (e instanceof UnsafePage) return false;
        throw e;
      }
      for (const w of waiting) if (!result.results[w.at].drawn) draws.push(w);
    }
    const layer = new Layer(this.shelf, p.w, p.h), painter = this.painter(layer, false, i);
    for (const { e } of draws.sort((a, b) => a.z - b.z)) await painter.draw(e.it, e.o && !typed.has(e.o) ? e.o : undefined, e.change, e.erasers);
    const under = notes.length ? this.flatten(page, notes) : [];
    if (plan.under.part.length || plan.under.typed.size) {
      const looks = under.map((u) => ({ of: u.of, ...formLook(this.ctx.lookup(u.ref)) }));
      if (looks.some((x) => x.art)) this.covered(i);
      this.lose(i, looks.filter((x) => x.any && plan.under.part.includes(x.of)).map((x) => this.ctx.lookup(x.of)), { pages: [], kinds: this.notes.erasedExtras.outlined });
    }
    if (!this.notes.coveredPages.includes(i + 1) && await this.coversArt(p, plan.items)) this.covered(i);
    const skip = this.attach(page, layer, await this.spaceOf(p), under);
    this.tidy(page);
    if (result) this.checks.push({ i, result, skip });
    return true;
  }

  painter(layer, asPicture, i) {
    return new Painter(layer, { onCovered: () => this.covered(i), shelf: this.shelf, renderText: this.renderText, notes: this.notes, asPicture, liftFor: (o) => (this.origin.has(keyOf(o)) ? this.liftOf(o) : null), penFor: (it) => this.penOf(it) });
  }

  refOf(id) { const m = /^(\d+)R(\d*)$/.exec(id); return m && PDFRef.of(+m[1], +(m[2] || 0)); }

  /** The annotations behind PDF.js's ids, on this page (which can be a copy). Null if one can't be told apart. */
  async noteRefs(page, ids, index) {
    if (!ids.size) return [];
    const from = this.sources[index].node.lookup(N("Annots")), here = page.node.lookup(N("Annots"));
    if (!(from instanceof PDFArray) || !(here instanceof PDFArray)) return null;
    const wanted = [...ids].map((id) => this.refOf(id));
    const found = wanted.map((ref) => {
      if (!ref) return null;
      if (here.asArray().includes(ref)) return ref;
      const a = this.ctx.lookup(ref), same = here.asArray().filter((r) => { const b = this.ctx.lookup(r); return a instanceof PDFDict && b instanceof PDFDict && subtype(b) === "FreeText" && b.get(N("AP")) === a.get(N("AP")) && b.get(N("Rect")) === a.get(N("Rect")); });
      return same.length === 1 ? same[0] : null;
    });
    return found.some((r) => !r) ? null : found;
  }

  /** Take notes off the page, leaving their box and lines (without the words) drawn on it. */
  flatten(page, refs) {
    const out = [];
    for (const ref of refs) {
      const a = this.ctx.lookup(ref), ap = a.lookup(N("AP")), looks = ap instanceof PDFDict ? ap.lookup(N("N")) : null;
      if ((a.lookup(N("F"))?.asNumber?.() ?? 0) & 34) continue; // hidden, or only for print
      const form = looks instanceof PDFDict ? looks.lookup(a.lookup(N("AS")) ?? N("Off")) : looks, copy = withoutText(this.doc, form, this.plainForms);
      const rect = numbers(a.lookup(N("Rect"))), box = form instanceof PDFStream ? numbers(form.dict.lookup(N("BBox"))) : [];
      if (!copy || rect.length !== 4 || box.length !== 4 || [...rect, ...box].some(Number.isNaN)) continue;
      const own = numbers(/** @type {any} */ (form).dict.lookup(N("Matrix"))), m = own.length === 6 ? own : [1, 0, 0, 1, 0, 0];
      const b = bound([[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]].map(([x, y]) => apply(m, x, y))), r = bound([[rect[0], rect[1]], [rect[2], rect[3]]]);
      const sx = b[2] > b[0] ? (r[2] - r[0]) / (b[2] - b[0]) : 1, sy = b[3] > b[1] ? (r[3] - r[1]) / (b[3] - b[1]) : 1;
      out.push({ of: ref, ref: copy, m: [sx, 0, 0, sy, r[0] - b[0] * sx, r[1] - b[1] * sy] });
    }
    const gone = new Set(refs);
    this.tree.dropAnnots(page.node, (_, raw) => gone.has(raw));
    return out;
  }

  /** Put a finished layer on top of the page's own content (or in its place). Returns the layer's name on the page. */
  attach(page, layer, space, under = [], instead = false) {
    const { ctx } = this, { node } = page;
    if (layer.empty && !under.length && !instead) return null;
    const old = instead ? null : node.Resources(), res = old ? old.clone(ctx) : ctx.obj({}), had = res.lookup(N("XObject"));
    const xobjects = had instanceof PDFDict ? had.clone(ctx) : ctx.obj({});
    let id = 1;
    const add = (ref) => { while (xobjects.has(N(`Lm${id}`))) id++; xobjects.set(N(`Lm${id}`), ref); return `Lm${id}`; };
    const parts = under.map((u) => `q ${real(u.m)} cm /${add(u.ref)} Do Q`), name = layer.empty ? null : add(layer.finish());
    if (name) parts.push(`q ${real(space)} cm /${name} Do Q`);
    res.set(N("XObject"), xobjects);
    node.set(N("Resources"), res);
    const stream = (s) => ctx.register(ctx.flateStream(s)), body = parts.join("\n");
    if (instead) { node.set(N("Contents"), stream(body)); return name; }
    const balance = stateBalance(this.doc, page);
    if (!balance) throw new UnsafePage("syntax", "the page's content can't be read"); // editPage has checked
    const { open, extra } = balance, now = node.get(N("Contents")), list = ctx.lookup(now);
    const own = list instanceof PDFArray ? list.asArray() : now ? [now] : [];
    node.set(N("Contents"), ctx.obj([stream(`${"q ".repeat(extra + 1)}\n`), ...own, stream(`\n${"Q ".repeat(open + 1)}\n${body}`)]));
    return name;
  }

  /** Other copies of what the page used to look like. */
  tidy(page) { for (const k of ["Thumb", "PieceInfo"]) page.node.delete(N(k)); }

  /** Draw the whole page anew, on the editor's picture of it. */
  async picturePage(p, plan, page, i) {
    const layer = new Layer(this.shelf, p.w, p.h), painter = this.painter(layer, true, i), space = await this.spaceOf(p);
    this.notes.picturePages.push(i + 1);
    await painter.background(p, await this.wiped(p, i));
    for (const e of plan.items) if (!e.gone) await painter.draw(e.it, e.o ?? this.origin.get(e.it.oid)?.o, e.change, e.erasers);
    this.attach(page, layer, space, [], true);
    this.tidy(page);
    page.node.delete(N("Group"));
    this.tree.emptied.add(page.ref);
    if (isReflowed(p)) return; // see placeAnnots
    // The picture already shows the page's notes: typed-on text is drawn above, and see-through marks would show twice.
    this.drop(page, plan.under.part);
    const flat = [];
    this.tree.dropAnnots(page.node, (a) => {
      const drop = subtype(a) === "FreeText" || subtype(a) === "Highlight" || (a.lookup(N("CA"))?.asNumber?.() ?? 1) < 1;
      if (drop) flat.push(a);
      return drop;
    });
    this.lose(i, flat);
  }

  /** A page that isn't in the original: blank, from a picture, or a continuation of a reflowed one. */
  async added(p, page, i) {
    const layer = new Layer(this.shelf, p.w, p.h), painter = this.painter(layer, true, i);
    if (p.bg) this.notes.picturePages.push(i + 1);
    await painter.background(p, await this.wiped(p, i));
    const { items } = planPage({ ...p, src: { rot: 0, items: [] } });
    if (this.coversItem(items)) this.covered(i);
    const was = this.sources[p.from]?.node.lookup(N("Annots"));
    if (was instanceof PDFArray) this.lose(i, was.asArray().map((r) => this.ctx.lookup(r)).filter((a) => a instanceof PDFDict));
    for (const e of items) if (!e.gone) await painter.draw(e.it, e.it.type === "text" ? this.origin.get(e.it.oid)?.o : undefined, e.change, e.erasers);
    const space = [PT, 0, 0, -PT, 0, p.h * PT];
    this.attach(page, layer, space, [], true);
    if (p.links?.length) this.addLinks(page, p.links, space);
  }

  addLinks(page, links, space) {
    const { ctx } = this, now = page.node.lookup(N("Annots")), list = now instanceof PDFArray ? now.asArray() : [];
    const made = links.map((l) => {
      let url;
      try { url = new URL(l.url).href; } catch { url = encodeURI(l.url); }
      const uri = PDFHexString.of(Array.from(new TextEncoder().encode(url), (b) => b.toString(16).padStart(2, "0")).join(""));
      return ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: bound([apply(space, l.x, l.y), apply(space, l.x + l.w, l.y + l.h)]), Border: [0, 0, 0], P: page.ref, A: { S: "URI", URI: uri } }));
    });
    page.node.set(N("Annots"), ctx.obj([...list, ...made]));
  }

  /** On reflowed pages, form fields and links inside the document move with the part of the page they sat on. */
  async placeAnnots(pages, isOriginal) {
    const { model, ctx } = this;
    for (const [i, p] of model.pages.entries()) {
      if (!isOriginal(p) || !isReflowed(p)) continue;
      const page = pages[i], annots = page.node.lookup(N("Annots")), all = annots instanceof PDFArray ? annots.asArray() : [], stay = [], away = new Set(), erased = new Set();
      const back = await this.spaceOf(p), toPx = invert(back);
      for (const raw of all) {
        const a = ctx.lookup(raw);
        if (!(a instanceof PDFDict)) continue;
        const kind = subtype(a), act = a.lookup(N("A")), rect = numbers(a.lookup(N("Rect")));
        const moves = rect.length === 4 && !rect.some(Number.isNaN) && (kind === "Widget" || (kind === "Link" && !(act instanceof PDFDict && act.lookup(N("S")) === N("URI"))));
        let placed = false;
        if (moves) {
          const px = bound([apply(toPx, rect[0], rect[1]), apply(toPx, rect[2], rect[3])]), mid = (px[1] + px[3]) / 2;
          for (const [j, q] of model.pages.entries()) {
            if (j !== i && (q.contOf !== p.id || q.src || q.bg !== p.bg)) continue;
            const s = (q.slices || []).find((x) => !x.fill && mid >= x.sy && mid < x.sy + x.h);
            if (!s) continue;
            const dy = s.y - s.sy;
            const under = coverage([px[0], px[1] + dy, px[2], px[3] + dy], q.items.filter((it) => !it.hidden && isEraser(it)));
            if (under && !(under === "part" && kind === "Link")) {
              this.noteErased([raw]);
              if (under === "part") this.lose(j, [a], this.notes.erasedExtras);
              erased.add(raw);
              break;
            }
            const m = j === i ? back : [PT, 0, 0, -PT, 0, q.h * PT];
            a.set(N("Rect"), ctx.obj(bound([apply(m, px[0], px[1] + dy), apply(m, px[2], px[3] + dy)])));
            if (j === i) stay.push(raw);
            else {
              const to = pages[j].node, list = to.lookup(N("Annots"));
              to.set(N("Annots"), ctx.obj([...(list instanceof PDFArray ? list.asArray() : []), raw]));
              a.set(N("P"), pages[j].ref);
              a.delete(N("StructParent"));
            }
            placed = true;
            break;
          }
        }
        if (!placed) away.add(raw);
      }
      this.lose(i, [...away].filter((r) => !erased.has(r)).map((r) => ctx.lookup(r)));
      this.tree.dropAnnots(page.node, (_, raw) => away.has(raw));
      page.node.set(N("Annots"), ctx.obj(stay));
      if (p.links?.length) this.addLinks(page, p.links, back);
    }
  }
}

/**
 * Make the PDF.
 * @param {object} o
 * @param {any} o.model  the editor's document: { title, renamed, pages }
 * @param {Uint8Array|null} o.source  the file it was opened from, or null when there is none (pictures)
 * @param {string} [o.password]
 * @param {(item: any) => Promise<{ png: Uint8Array, x: number, y: number, w: number, h: number }|null>} [o.renderText]
 *   draws one text item as a picture; positions in px from the item's corner, before it is turned or stretched
 * @param {(src: string) => Promise<Uint8Array>} [o.convertImage]  any picture -> PNG
 * @param {typeof paintOver} [o.wipe]  paints boxes over a picture; without it, the user is told that it is only covered
 * @param {(done: number, total: number) => void} [o.onProgress]
 * @param {any} [o.pdfjs] @param {string} [o.wasmUrl]  only needed outside the browser
 * @returns {Promise<{ bytes: Uint8Array, notes: { pictureText: number, picturePages: number[], keptWords: string[], lostExtras: { pages: number[], kinds: string[] }, erasedExtras: { pages: number[], kinds: string[], outlined: string[] }, coveredPages: number[], filledFields: boolean, unlocked: boolean, signatureBroken: boolean } }>}
 *   keptWords: where removed words may still be, see KINDS in keptWords.js, or "other pages". lostExtras: what pages that became
 *   a picture lost. erasedExtras: what went because it was partly under the eraser; outlined: those with something still drawn there. filledFields: the result has form fields
 *   with a value, which the editor doesn't show. coveredPages: pages where the eraser hides part of a picture, which is still in the file
 */
export async function exportPdf({ model, source, password, renderText, convertImage = toPng, wipe = inBrowser ? paintOver : undefined, onProgress, pdfjs, wasmUrl }) {
  const common = { model, renderText, convertImage, paintOver: wipe, onProgress }, pictures = new Set();
  wasmUrl ??= await qpdfUrl();
  /** Write the file again from nothing, so that no trace of the old content stays. The file is already right without it. */
  const rewritten = async (bytes) => { try { return await rewritePdf(bytes, { wasmUrl }); } catch { return bytes; } };
  if (!source) {
    const build = new Build({ ...common, pictures }), bytes = await rewritten(await build.run());
    await countPages(bytes, model);
    return { bytes, notes: { ...build.notes, picturePages: [], unlocked: false, signatureBroken: false } };
  }

  const locked = isEncrypted(source), bytes = await unlocked(source, password, wasmUrl);
  pdfjs ??= await (await import("./engine/pdfjs.js")).loadPdfjs();
  const open = (data) => pdfjs.getDocument({ data: data.slice(), fontExtraProperties: true, isEvalSupported: false, verbosity: 0 }); // as in extractPdf
  const before = await PDFDocument.load(bytes, LOAD), signed = signatures(before).length > 0, task = open(bytes);
  try {
    const pdf = await task.promise;
    if (isUnchanged(model, pdf.numPages)) return { bytes, notes: { ...noNotes(), unlocked: locked, signatureBroken: signed && locked } };
    if (!await samePages(before, pdf) || model.pages.some((p) => p.src && !(p.src.index < pdf.numPages))) throw new Error("The pages of this file can't be told apart");
    for (;;) {
      const build = new Build({ ...common, bytes, pictures, pdf, pdfjs });
      const out = await rewritten(await build.run()), bad = await failures(out, build, open, pdfjs);
      if (!bad.length) return { bytes: out, notes: { ...build.notes, unlocked: locked, signatureBroken: signed } };
      for (const i of bad) pictures.add(i);
    }
  } finally {
    await task.destroy();
  }
}

/** Read the finished file again: every changed page must have exactly the words it should. Returns the pages that don't. */
async function failures(bytes, { checks, model }, open, pdfjs) {
  const task = open(bytes), bad = [];
  try {
    const pdf = await task.promise, doc = await countPages(bytes, model);
    if (!await samePages(doc, pdf)) throw new Error("The new file's pages can't be told apart");
    for (const { i, result, skip } of checks) {
      if (!await verifyPageText({ doc, page: doc.getPage(i), pdfjsPage: await pdf.getPage(i + 1), pdfjs, result, skip })) bad.push(i);
    }
  } finally {
    await task.destroy();
  }
  return bad;
}

async function countPages(bytes, model) {
  const doc = await PDFDocument.load(bytes, LOAD);
  if (doc.getPageCount() !== model.pages.length) throw new Error("The new file has the wrong number of pages");
  return doc;
}
