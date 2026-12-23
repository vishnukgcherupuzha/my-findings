// The editor's Download PDF: puts the edits into the original file. Pages nobody touched stay exactly as they were,
// form fields, bookmarks and links included. Changed words are taken out of the page and written again, never covered.
// A page whose content can't be followed safely gets the editor's picture of it as its background instead.
//
// The parts: pageTree.js (order of pages and all that refers to them), contentEdit.js (text in the original),
// itemLayout.js (where letters go) and drawItems.js (drawing what is new, moved or restyled).
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFStream, PDFString, StandardFonts, decodePDFRawStream } from "pdf-lib";
import { rotateModel } from "../../components/tools/pdf-editor/rotate.js";
import { UnsafePage, openPageText, stateBalance, verifyPageText, withoutText } from "./contentEdit.js";
import { Layer, Shelf, parseColor } from "./drawItems.js";
import { layoutItem, standardFont } from "./itemLayout.js";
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
/** The eraser: what it covers is meant to be gone, not just out of sight. */
const isEraser = (it) => it.type === "rect" && it.kind === "whiteout" && (it.opacity ?? 1) === 1 && parseColor(it.fill)?.a === 1 && !it.radius;
const inItem = (it) => {
  const a = (-(it.angle || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return (x, y) => { const dx = x - it.x, dy = y - it.y, u = dx * cos - dy * sin, v = dx * sin + dy * cos; return u >= 0 && v >= 0 && u <= it.w && v <= it.h; };
};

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
    e.gone = !!e.o && e.change !== "text" && erasers.some((x) => !x.angle && within(e.area, [x.x, x.y, x.x + x.w, x.y + x.h]));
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
const stringOf = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : "");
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
  return { encrypted, signed: signatures(doc).length > 0 };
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

/* ---------- removed words that may live on elsewhere ---------- */

const plain = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
/** The words of `before` that are no longer in `after`. */
function lostWords(before, after = "") {
  const a = plain(before).split(" "), b = plain(after).split(" ");
  while (a.length && b.length && a[0] === b[0]) { a.shift(); b.shift(); }
  while (a.length && b.length && a.at(-1) === b.at(-1)) { a.pop(); b.pop(); }
  return a.join(" ");
}

const metadata = (doc) => {
  const meta = doc.catalog.lookup(N("Metadata"));
  try { return meta instanceof PDFStream ? new TextDecoder().decode(decodePDFRawStream(/** @type {any} */ (meta)).decode()) : ""; } catch { return ""; }
};
const xml = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

/** Files keep their title in two places. */
function retitle(doc, title) {
  doc.setTitle(title);
  const old = metadata(doc);
  if (!old) return;
  const now = old.replace(/<dc:title\b[^>]*?(?:\/>|>[\s\S]*?<\/dc:title>)/g, () => `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xml(title)}</rdf:li></rdf:Alt></dc:title>`)
    .replace(/\bdc:title=(["'])[\s\S]*?\1/g, () => `dc:title="${xml(title).replace(/"/g, "&quot;")}"`);
  if (now !== old) doc.catalog.set(N("Metadata"), doc.context.register(doc.context.stream(new TextEncoder().encode(now), { Type: "Metadata", Subtype: "XML" })));
}

/** Places the editor doesn't change that still hold words the user removed. `title`: the one the user has just given, if any. */
function wordsKept(doc, lost, title) {
  const wanted = lost.filter((w) => w.length > 3 || /\d/.test(w));
  if (!wanted.length) return [];
  const { catalog, context } = doc, holds = (s) => { const t = plain(s); return !!t && wanted.some((w) => t.includes(w) || (t.length > 3 && w.includes(t))); };
  const out = [], seen = new Set();
  const marks = (ref) => {
    for (let o = context.lookup(ref); o instanceof PDFDict && !seen.has(o); o = o.lookup(N("Next"))) {
      seen.add(o);
      if (holds(stringOf(o.lookup(N("Title")))) || (o.get(N("First")) && marks(o.get(N("First"))))) return true;
    }
    return false;
  };
  const root = catalog.lookup(N("Outlines"));
  if (root instanceof PDFDict && root.get(N("First")) && marks(root.get(N("First")))) out.push("bookmarks");
  const info = context.lookup(context.trailerInfo.Info);
  const about = [...metadata(doc).matchAll(/<rdf:li[^>]*>([^<]*)<|<pdf:Keywords>([^<]*)</g)].map((m) => m[1] ?? m[2]).filter((s) => title === undefined || s !== xml(title));
  if (["Title", "Subject", "Keywords"].some((k) => (k !== "Title" || title === undefined) && info instanceof PDFDict && holds(stringOf(info.lookup(N(k))))) || about.some(holds)) out.push("title");
  if (doc.getPages().some((p) => { const a = p.node.lookup(N("Annots")); return a instanceof PDFArray && a.asArray().some((r) => { const d = context.lookup(r); return d instanceof PDFDict && holds(stringOf(d.lookup(N("Contents")))); }); })) out.push("comments");
  if (fieldsOf(doc).some(({ f }) => holds(stringOf(f.lookup(N("V")))))) out.push("form fields");
  return out;
}

/* ---------- drawing ---------- */

/** Draws items on a layer, choosing how each piece of text is best kept. */
class Painter {
  constructor(layer, { shelf, renderText, liftFor, penFor, notes, asPicture }) {
    Object.assign(this, { layer, shelf, renderText, liftFor, penFor, notes, asPicture });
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
      this.notes.pictureText++;
      body.push(await layer.picture(pic.png, dx + pic.x, dy + pic.y, pic.w, pic.h), ...layer.ghost(cell, lines));
    }
    const stroke = line > 0 && parseColor(it.stroke || "#1C1F16");
    if (stroke) body.push(`q ${stroke.a < 1 ? `${layer.alpha(stroke.a)} ` : ""}${real(stroke.rgb)} RG ${line} w ${cells.map((c) => Layer.box(c.x, c.y, c.w, c.h)).join(" ")} S Q`);
    layer.place(it, body);
  }

  /** The editor's picture of the page without its text. Reflowed pages show it in slices. */
  async background(p) {
    if (!p.bg) return;
    const { layer } = this, out = [];
    if (!p.slices) out.push(await layer.picture(p.bg, 0, 0, p.w, p.h));
    for (const s of [...(p.slices || [])].sort((a, b) => Number(!!a.fixed) - Number(!!b.fixed))) {
      const pic = s.fill ? await layer.picture(s.fill, 0, s.y, p.w, s.h) : await layer.picture(p.bg, 0, s.y - s.sy, p.w, p.h);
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
    this.notes = { pictureText: 0, picturePages: [], keptWords: [] };
    this.doc = bytes ? await PDFDocument.load(bytes, LOAD) : await PDFDocument.create({ updateMetadata: false });
    this.ctx = this.doc.context;
    this.shelf = new Shelf(this.doc, this.convertImage);
    this.tree = bytes ? new PageTree(this.doc) : null;
    this.checks = []; this.lost = []; this.readers = new Map(); this.lifts = new Map();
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
    if (this.tree) {
      const form = this.doc.catalog.lookup(N("AcroForm"));
      if (form instanceof PDFDict) form.delete(N("XFA")); // a second copy of the form, with the old pages and values
      dropSignatures(this.doc);
      const title = model.renamed ? (model.title || "").trim() : undefined;
      if (title !== undefined) retitle(this.doc, title);
      this.notes.keptWords = wordsKept(this.doc, this.lost, title);
    }
    pruneObjects(this.doc);
    return this.doc.save({ useObjectStreams: true, updateFieldAppearances: false });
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
    for (const e of plan.items) if (e.change === "text" || (e.lifted && e.o)) this.lost.push(lostWords(e.o.text, e.it.text));
    for (const o of plan.removed) this.lost.push(lostWords(o.text));
    if (this.usesPicture(p, i)) return this.picturePage(p, plan, page, i);
    if (!plan.touched) return;
    if (!await this.editPage(p, plan, page, i)) return this.picturePage(p, plan, page, i);
  }

  /** Change the page itself. False if that isn't safe; the page is then as it was. */
  async editPage(p, plan, page, i) {
    const { typed } = plan, gone = new Set(), changes = [], waiting = [];
    // A typed-on note is one annotation: if one of its lines changes, all of them are drawn on the page instead.
    const altered = (e) => e.lifted || e.gone || e.erasers || e.change !== "none";
    for (const e of plan.items) if (e.o && typed.has(e.o) && altered(e)) gone.add(typed.get(e.o));
    for (const o of plan.removed) if (typed.has(o)) gone.add(typed.get(o)); else changes.push({ item: o, text: null, invisible: true });
    const notes = await this.noteRefs(page, gone, p.src.index);
    if (!notes) return false;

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
      } catch (e) {
        if (e instanceof UnsafePage) return false;
        throw e;
      }
      for (const w of waiting) if (!result.results[w.at].drawn) draws.push(w);
    }
    const layer = new Layer(this.shelf, p.w, p.h), painter = this.painter(layer, false);
    for (const { e } of draws.sort((a, b) => a.z - b.z)) await painter.draw(e.it, e.o && !typed.has(e.o) ? e.o : undefined, e.change, e.erasers);
    const under = notes.length ? this.flatten(page, notes) : [];
    const skip = this.attach(page, layer, await this.spaceOf(p), under);
    this.tidy(page);
    if (result) this.checks.push({ i, result, skip });
    return true;
  }

  painter(layer, asPicture) {
    return new Painter(layer, { shelf: this.shelf, renderText: this.renderText, notes: this.notes, asPicture, liftFor: (o) => (this.origin.has(keyOf(o)) ? this.liftOf(o) : null), penFor: (it) => this.penOf(it) });
  }

  /** The annotations behind PDF.js's ids, on this page (which can be a copy). Null if one can't be told apart. */
  async noteRefs(page, ids, index) {
    if (!ids.size) return [];
    const from = this.sources[index].node.lookup(N("Annots")), here = page.node.lookup(N("Annots"));
    if (!(from instanceof PDFArray) || !(here instanceof PDFArray)) return null;
    const wanted = [...ids].map((id) => { const m = /^(\d+)R(\d*)$/.exec(id); return m && PDFRef.of(+m[1], +(m[2] || 0)); });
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
      const a = this.ctx.lookup(ref), ap = a.lookup(N("AP")), form = ap instanceof PDFDict ? ap.lookup(N("N")) : null, copy = withoutText(this.doc, form);
      const rect = numbers(a.lookup(N("Rect"))), box = form instanceof PDFStream ? numbers(form.dict.lookup(N("BBox"))) : [];
      if (!copy || rect.length !== 4 || box.length !== 4 || [...rect, ...box].some(Number.isNaN)) continue;
      const own = numbers(/** @type {any} */ (form).dict.lookup(N("Matrix"))), m = own.length === 6 ? own : [1, 0, 0, 1, 0, 0];
      const b = bound([[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]].map(([x, y]) => apply(m, x, y))), r = bound([[rect[0], rect[1]], [rect[2], rect[3]]]);
      const sx = b[2] > b[0] ? (r[2] - r[0]) / (b[2] - b[0]) : 1, sy = b[3] > b[1] ? (r[3] - r[1]) / (b[3] - b[1]) : 1;
      out.push({ ref: copy, m: [sx, 0, 0, sy, r[0] - b[0] * sx, r[1] - b[1] * sy] });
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
    const { open, extra } = stateBalance(this.doc, page), now = node.get(N("Contents")), list = ctx.lookup(now);
    const own = list instanceof PDFArray ? list.asArray() : now ? [now] : [];
    node.set(N("Contents"), ctx.obj([stream(`${"q ".repeat(extra + 1)}\n`), ...own, stream(`\n${"Q ".repeat(open + 1)}\n${body}`)]));
    return name;
  }

  /** Other copies of what the page used to look like. */
  tidy(page) { for (const k of ["Thumb", "PieceInfo"]) page.node.delete(N(k)); }

  /** Draw the whole page anew, on the editor's picture of it. */
  async picturePage(p, plan, page, i) {
    const layer = new Layer(this.shelf, p.w, p.h), painter = this.painter(layer, true), space = await this.spaceOf(p);
    this.notes.picturePages.push(i + 1);
    await painter.background(p);
    for (const e of plan.items) if (!e.gone) await painter.draw(e.it, e.o ?? this.origin.get(e.it.oid)?.o, e.change, e.erasers);
    this.attach(page, layer, space, [], true);
    this.tidy(page);
    page.node.delete(N("Group"));
    this.tree.emptied.add(page.ref);
    if (isReflowed(p)) return; // see placeAnnots
    // The picture already shows the page's notes: typed-on text is drawn above, and see-through marks would show twice.
    this.tree.dropAnnots(page.node, (a) => subtype(a) === "FreeText" || subtype(a) === "Highlight" || (a.lookup(N("CA"))?.asNumber?.() ?? 1) < 1);
  }

  /** A page that isn't in the original: blank, from a picture, or a continuation of a reflowed one. */
  async added(p, page, i) {
    const layer = new Layer(this.shelf, p.w, p.h), painter = this.painter(layer, true);
    if (p.bg) this.notes.picturePages.push(i + 1);
    await painter.background(p);
    const { items } = planPage({ ...p, src: { rot: 0, items: [] } });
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
      const page = pages[i], annots = page.node.lookup(N("Annots")), all = annots instanceof PDFArray ? annots.asArray() : [], stay = [], away = new Set();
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
            const dy = s.y - s.sy, m = j === i ? back : [PT, 0, 0, -PT, 0, q.h * PT];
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
 * @param {(done: number, total: number) => void} [o.onProgress]
 * @param {any} [o.pdfjs] @param {string} [o.wasmUrl]  only needed outside the browser
 * @returns {Promise<{ bytes: Uint8Array, notes: { pictureText: number, picturePages: number[], keptWords: string[], unlocked: boolean, signatureBroken: boolean } }>}
 *   keptWords: where removed words may still be ("bookmarks", "title", "comments", "form fields")
 */
export async function exportPdf({ model, source, password, renderText, convertImage = toPng, onProgress, pdfjs, wasmUrl }) {
  const common = { model, renderText, convertImage, onProgress }, pictures = new Set();
  wasmUrl ??= await qpdfUrl();
  /** Write the file again from nothing, so that no trace of the old content stays. The file is already right without it. */
  const rewritten = async (bytes) => { try { return await rewritePdf(bytes, { wasmUrl }); } catch { return bytes; } };
  if (!source) {
    const build = new Build({ ...common, pictures });
    return { bytes: await rewritten(await build.run()), notes: { ...build.notes, picturePages: [], unlocked: false, signatureBroken: false } };
  }

  const locked = isEncrypted(source), bytes = await unlocked(source, password, wasmUrl);
  const before = await PDFDocument.load(bytes, LOAD), signed = signatures(before).length > 0, count = before.getPageCount();
  const untouched = !model.renamed && model.pages.length === count && model.pages.every((p, i) => p.src?.index === i && !turned(p.src.rot) && !isReflowed(p) && !planPage(p).touched);
  if (untouched) return { bytes, notes: { pictureText: 0, picturePages: [], keptWords: [], unlocked: locked, signatureBroken: signed && locked } };

  pdfjs ??= await (await import("./engine/pdfjs.js")).loadPdfjs();
  const open = (data) => pdfjs.getDocument({ data: data.slice(), fontExtraProperties: true, isEvalSupported: false, verbosity: 0 }); // as in extractPdf
  const task = open(bytes), pdf = await task.promise;
  try {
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
  if (!checks.length) return [];
  const task = open(bytes), bad = [];
  try {
    const pdf = await task.promise, doc = await PDFDocument.load(bytes, LOAD);
    if (doc.getPageCount() !== model.pages.length) throw new Error("The new file has the wrong number of pages");
    for (const { i, result, skip } of checks) {
      if (!await verifyPageText({ doc, page: doc.getPage(i), pdfjsPage: await pdf.getPage(i + 1), pdfjs, result, skip })) bad.push(i);
    }
  } finally {
    await task.destroy();
  }
  return bad;
}
