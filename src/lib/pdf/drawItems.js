// Draws editor items (text, boxes, pictures, tables) as PDF commands. One Layer per page: a form of its own, so its
// names can't clash with the page's. Everything is in the editor's units: px from the top left corner, y down.
import { PDFDict, PDFName } from "pdf-lib";
import { solid } from "./eraser.js";
import { standardFont } from "./itemLayout.js";

const N = (s) => PDFName.of(s);
const n = (v) => { const s = (Math.round(v * 1e5) / 1e5).toFixed(5).replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const HIDDEN = /[\p{Cf}\p{Cc}]/gu; // joiners, soft hyphens and the like have no letter of their own
const SKEW = 0.25; // how far browsers lean letters when a font has no italic
const heavier = (size) => size * (size <= 9 ? 1 / 24 : size >= 36 ? 1 / 32 : 1 / 24 + ((size - 9) / 27) * (1 / 32 - 1 / 24)); // and how much they thicken them for bold

/** CSS colour -> { rgb: [r, g, b] from 0 to 1, a }, or null when nothing would be drawn. */
export function parseColor(css) {
  const s = String(css ?? "").trim().toLowerCase();
  if (!s || s === "transparent" || s === "none") return null;
  const named = { white: "#ffffff", black: "#000000", red: "#ff0000" }[s] ?? s;
  let m = /^#([0-9a-f]{3,8})$/.exec(named);
  if (m) {
    const h = m[1].length < 6 ? [...m[1]].map((c) => c + c).join("") : m[1];
    const v = h.match(/../g).map((x) => parseInt(x, 16) / 255);
    return v[3] === 0 ? null : { rgb: v.slice(0, 3), a: v[3] ?? 1 };
  }
  m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) {
    const v = m[1].split(/[\s,/]+/).filter(Boolean).map((x, i) => (x.endsWith("%") ? parseFloat(x) / 100 : i < 3 ? parseFloat(x) / 255 : parseFloat(x)));
    if (v.length >= 3 && v.every(Number.isFinite)) return v[3] === 0 ? null : { rgb: v.slice(0, 3), a: v[3] ?? 1 };
  }
  return { rgb: [0, 0, 0], a: 1 };
}

const rgbOp = ({ rgb }, op) => `${rgb.map(n).join(" ")} ${op}`;
const BLEND = { multiply: "Multiply", screen: "Screen", overlay: "Overlay", darken: "Darken", lighten: "Lighten" };

/** Orientation written in a photo by the camera, 1 when there is none. Browsers turn the picture; PDF readers don't. */
function orientationOf(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let p = 2; p + 10 < b.length && b[p] === 0xff && b[p + 1] !== 0xda; p += 2 + v.getUint16(p + 2)) {
    if (b[p + 1] !== 0xe1 || v.getUint32(p + 4) !== 0x45786966) continue;
    const t = p + 10, le = v.getUint16(t) === 0x4949, ifd = t + v.getUint32(t + 4, le);
    if (ifd + 2 > b.length) return 1;
    for (let i = 0; i < v.getUint16(ifd, le) && ifd + 14 + i * 12 <= b.length; i++) {
      if (v.getUint16(ifd + 2 + i * 12, le) === 0x112) { const o = v.getUint16(ifd + 10 + i * 12, le); return o >= 1 && o <= 8 ? o : 1; }
    }
  }
  return 1;
}
// Where the picture's own right and up directions go, in a box of one by one with y up.
const TURNS = { 1: [1, 0, 0, 1, 0, 0], 2: [-1, 0, 0, 1, 1, 0], 3: [-1, 0, 0, -1, 1, 1], 4: [1, 0, 0, -1, 0, 1], 5: [0, -1, -1, 0, 1, 1], 6: [0, -1, 1, 0, 0, 1], 7: [0, 1, 1, 0, 0, 0], 8: [0, 1, -1, 0, 1, 0] };

/** Fonts and pictures used by the whole document, so each is stored once. */
export class Shelf {
  /** @param {import("pdf-lib").PDFDocument} doc @param {(src: string) => Promise<Uint8Array>} convertImage any other picture -> PNG */
  constructor(doc, convertImage) { this.doc = doc; this.convertImage = convertImage; this.fonts = new Map(); this.images = new Map(); this.ghosts = []; }

  /** Load the standard fonts items may need, so that drawing doesn't have to wait. @param {string} name */
  async font(name) {
    if (!this.fonts.has(name)) this.fonts.set(name, await this.doc.embedFont(name));
    return this.fonts.get(name);
  }

  /** @param {string|Uint8Array} src data URL or PNG bytes */
  image(src) {
    if (!this.images.has(src)) this.images.set(src, this.embed(src));
    return this.images.get(src);
  }

  async embed(src) {
    const load = async (bytes) => {
      if (bytes[0] === 0xff && bytes[1] === 0xd8) return { ref: (await this.doc.embedJpg(bytes)).ref, turn: TURNS[orientationOf(bytes)] };
      if (bytes[0] === 0x89 && bytes[1] === 0x50) return { ref: (await this.doc.embedPng(bytes)).ref, turn: TURNS[1] };
      throw new Error("Not a PNG or JPEG");
    };
    if (src instanceof Uint8Array) return load(src);
    try {
      const m = /^data:image\/(?:png|jpe?g)[^,]*;base64,/i.exec(src);
      if (m) return await load(Uint8Array.from(atob(src.slice(m[0].length)), (c) => c.charCodeAt(0)));
    } catch { /* damaged or unusual: let the browser read it */ }
    return load(await this.convertImage(src));
  }

  /**
   * An invisible font for any character: it lets people select and search text that is shown as a picture.
   * @returns {{ ref: any, code: number }[]}
   */
  ghost(chars) {
    return chars.map((ch) => {
      let f = this.ghosts.find((g) => g.codes.has(ch)) ?? this.ghosts.at(-1);
      if (!f || (!f.codes.has(ch) && f.codes.size === 255)) this.ghosts.push(f = { ref: this.doc.context.nextRef(), codes: new Map() });
      if (!f.codes.has(ch)) f.codes.set(ch, f.codes.size + 1);
      return { ref: f.ref, code: f.codes.get(ch) };
    });
  }

  /** Write the invisible fonts, once every character is known, and the letter widths of the built-in ones: some readers have their own. */
  async finish() {
    const { context } = this.doc;
    await this.doc.flush();
    for (const font of this.fonts.values()) {
      const dict = context.lookup(font.ref), widths = Array(224).fill(0);
      if (!(dict instanceof PDFDict)) continue;
      for (const u of font.getCharacterSet()) {
        const ch = String.fromCodePoint(u), code = parseInt(font.encodeText(ch).asString(), 16);
        if (code >= 32) widths[code - 32] = Math.round(font.widthOfTextAtSize(ch, 1000));
      }
      for (const [k, v] of Object.entries({ FirstChar: 32, LastChar: 255, Widths: widths })) dict.set(N(k), context.obj(v));
    }
    for (const { ref, codes } of this.ghosts) {
      const all = [...codes], maps = [];
      for (let i = 0; i < all.length; i += 100) {
        const part = all.slice(i, i + 100);
        maps.push(`${part.length} beginbfchar\n${part.map(([ch, c]) => `<${hex([c])}> <${Array.from({ length: ch.length }, (_, k) => ch.charCodeAt(k).toString(16).padStart(4, "0")).join("")}>`).join("\n")}\nendbfchar`);
      }
      const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Hidden def /CMapType 2 def\n1 begincodespacerange <00> <ff> endcodespacerange\n${maps.join("\n")}\nendcmap end end`;
      context.assign(ref, context.obj({
        Type: "Font", Subtype: "Type3", FontBBox: [0, 0, 500, 1000], FontMatrix: [0.001, 0, 0, 0.001, 0, 0], FirstChar: 1, LastChar: all.length,
        Widths: all.map(() => 500), CharProcs: { blank: context.register(context.stream("500 0 d0")) },
        Encoding: { Type: "Encoding", Differences: [1, ...all.map(() => "blank")] }, Resources: {}, ToUnicode: context.register(context.flateStream(cmap)),
      }));
    }
  }
}

export class Layer {
  /** @param {Shelf} shelf @param {number} w @param {number} h page size in px */
  constructor(shelf, w, h) {
    this.shelf = shelf; this.w = w; this.h = h;
    this.ctx = shelf.doc.context;
    this.out = [];
    this.res = { Font: new Map(), XObject: new Map(), ExtGState: new Map() };
  }

  get empty() { return !this.out.length; }
  name(kind, key, value = key) {
    const m = this.res[kind];
    if (!m.has(key)) m.set(key, { name: `${kind[0]}${m.size + 1}`, value });
    return m.get(key).name;
  }

  resources() {
    const out = this.ctx.obj({});
    for (const [kind, m] of Object.entries(this.res)) {
      if (!m.size) continue;
      const d = this.ctx.obj({});
      for (const { name, value } of m.values()) d.set(N(name), value);
      out.set(N(kind), d);
    }
    return out;
  }

  /** @param {string} content @param {any} [more] */
  form(content, more = {}) {
    // Turned items can stick out of the page, so leave plenty of room; the page itself cuts them off.
    const m = 4 * Math.max(this.w, this.h);
    return this.ctx.register(this.ctx.flateStream(content, { Type: "XObject", Subtype: "Form", BBox: [-m, -m, m, m], Resources: this.ref ??= this.ctx.nextRef(), ...more }));
  }

  /** The finished layer. */
  finish() {
    const form = this.form(this.out.join("\n"));
    this.ctx.assign(this.ref, this.resources());
    return form;
  }

  alpha(a, blend) {
    const mode = BLEND[blend] ?? "Normal";
    return `/${this.name("ExtGState", `${n(a)} ${mode}`, this.ctx.obj({ ca: a, CA: a, BM: mode }))} gs`;
  }

  /** Draw with an item's position, angle and stretch. Parts of a see-through item don't show through each other. */
  place(it, body, stretch = 1) {
    if (!body.length) return;
    const a = ((it.angle || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    let inner = body.join("\n");
    if ((it.opacity ?? 1) < 1 || BLEND[it.blend]) {
      const g = this.form(inner, { Group: { S: "Transparency" } });
      inner = `${this.alpha(it.opacity ?? 1, it.blend)} /${this.name("XObject", g)} Do`;
    }
    this.out.push(`q ${n(cos * stretch)} ${n(sin * stretch)} ${n(-sin)} ${n(cos)} ${n(it.x)} ${n(it.y)} cm\n${inner}\nQ`);
  }

  fill(color, path, op = "f") {
    const c = parseColor(color);
    if (!c) return [];
    return [`q ${c.a < 1 ? `${this.alpha(c.a)} ` : ""}${rgbOp(c, "rg")} ${path} ${op} Q`];
  }

  static box(x, y, w, h, r = 0) {
    r = Math.min(r, w / 2, h / 2);
    if (!(r > 0)) return `${n(x)} ${n(y)} ${n(w)} ${n(h)} re`;
    const k = r * 0.44772, p = (...v) => v.map(n).join(" "), X = x + w, Y = y + h;
    return [`${p(x + r, y)} m ${p(X - r, y)} l ${p(X - k, y, X, y + k, X, y + r)} c ${p(X, Y - r)} l ${p(X, Y - k, X - k, Y, X - r, Y)} c`,
      `${p(x + r, Y)} l ${p(x + k, Y, x, Y - k, x, Y - r)} c ${p(x, y + r)} l ${p(x, y + k, x + k, y, x + r, y)} c h`].join(" ");
  }

  /** @param {any} it */
  rect(item) {
    const it = solid(item);
    const b = it.stroke && it.strokeWidth ? Math.min(it.strokeWidth, it.w / 2, it.h / 2) : 0, r = it.radius || 0, outer = Layer.box(0, 0, it.w, it.h, r);
    const body = this.fill(it.fill, outer);
    if (b) body.push(...this.fill(it.stroke, `${outer} ${Layer.box(b, b, it.w - 2 * b, it.h - 2 * b, Math.max(0, Math.min(r, it.w / 2, it.h / 2) - b))}`, "f*"));
    this.place(it, body);
  }

  async picture(src, x, y, w, h) {
    const { ref, turn } = await this.shelf.image(src);
    return `q ${n(w)} 0 0 ${n(-h)} ${n(x)} ${n(y + h)} cm ${turn.join(" ")} cm /${this.name("XObject", ref)} Do Q`;
  }

  /** @param {any} it */
  async image(it) {
    const { l = 0, t = 0, r = 0, b = 0 } = it.crop || {}, w = it.w / (1 - l - r), h = it.h / (1 - t - b), pic = await this.picture(it.src, -l * w, -t * h, w, h);
    this.place(it, [l + t + r + b > 0 ? `q ${Layer.box(0, 0, it.w, it.h)} W n ${pic} Q` : pic]);
  }

  /** Text in one of the PDF's built-in fonts, each line as wide as it was laid out. Null when it lacks a character. */
  async standard(it, lines) {
    const name = standardFont(it);
    if (!name) return null;
    const font = await this.shelf.font(name), color = parseColor(it.color), out = [];
    for (const l of lines) {
      const text = l.text.normalize("NFC").replace(/\t/g, " ").replace(HIDDEN, "");
      if (!text) continue;
      let codes;
      try { codes = font.encodeText(text).asString(); } catch { return null; }
      const width = font.widthOfTextAtSize(text.trimEnd(), it.size), stretch = width && l.w ? Math.min(2, Math.max(0.5, l.w / width)) : 1;
      out.push(`BT /${this.name("Font", font.ref)} ${n(it.size)} Tf ${n(stretch * 100)} Tz 1 0 0 -1 ${n(l.x)} ${n(l.y)} Tm <${codes}> Tj ET`);
    }
    return color ? [`q ${color.a < 1 ? `${this.alpha(color.a)} ` : ""}${rgbOp(color, "rg")}`, ...out, "Q"] : [];
  }

  /**
   * Text in the PDF's own font (see liftLine in contentEdit.js).
   * @param {any[]} glyphs @param {{ k?: number, fill?: string|null, outline?: number, color?: string, bold?: boolean, italic?: boolean, size: number }} o  k: times larger
   */
  own(glyphs, { k = 1, fill, outline = 0, color, bold, italic, size }) {
    const c = fill ? null : parseColor(color);
    if (!fill && !c) return [];
    const paint = fill ?? rgbOp(c, "rg"), thick = outline * k + (bold ? heavier(size) : 0);
    const out = [`q ${c?.a < 1 ? `${this.alpha(c.a)} ` : ""}${paint}${thick ? ` ${paint.replace(/[a-z]+$/, (op) => op.toUpperCase())} 1 j ${n(thick)} w` : ""} BT ${thick ? "2 Tr" : ""}`];
    let run = null;
    const flush = () => { if (run) out.push(`${run.start} [${run.list.join("")}] TJ`); run = null; };
    for (const g of glyphs) {
      let [a, b, cc, d] = g.m.map((v) => v * k);
      if (italic) { cc += SKEW * a; d += SKEW * b; }
      const x = g.x * k, y = g.y * k, len = a * a + b * b;
      if (run && run.font === g.font && [a, b, cc, d].every((v, i) => Math.abs(v - run.m[i]) < 1e-3)) {
        const dx = x - run.x, dy = y - run.y, along = (dx * a + dy * b) / len, off = Math.abs(dx * b - dy * a) / len;
        if (off < 0.002 && Math.abs(along) < 20) {
          const gap = Math.round((run.em - along) * 1e4) / 10; // how far the font's own spacing is off, in thousandths
          run.list.push(Math.abs(gap) > 0.4 ? `${n(gap)} <${hex(g.code)}>` : `<${hex(g.code)}>`);
          Object.assign(run, { x, y, em: g.em });
          continue;
        }
      }
      flush();
      run = { font: g.font, m: [a, b, cc, d], x, y, em: g.em, start: `/${this.name("Font", g.font)} 1 Tf ${[a, b, cc, d].map((v) => v.toFixed(6)).join(" ")} ${n(x)} ${n(y)} Tm`, list: [`<${hex(g.code)}>`] };
    }
    flush();
    out.push("ET Q");
    return [out.join("\n")];
  }

  /** Invisible letters over a picture of text. */
  ghost(it, lines) {
    return lines.flatMap((l) => {
      const chars = Array.from(l.text.normalize("NFC").replace(/\t/g, " "));
      if (!chars.length) return [];
      const stretch = l.w ? (l.w / (0.5 * it.size * chars.length)) * 100 : 100;
      const out = [`BT 3 Tr ${n(stretch)} Tz`];
      let last = null, codes = [];
      const flush = () => { if (codes.length) out.push(`<${hex(codes)}> Tj`); codes = []; };
      for (const { ref, code } of this.shelf.ghost(chars)) {
        if (ref !== last) { flush(); out.push(`/${this.name("Font", ref)} ${n(it.size)} Tf`); if (!last) out.push(`1 0 0 -1 ${n(l.x)} ${n(l.y)} Tm`); last = ref; }
        codes.push(code);
      }
      flush();
      return [`q ${out.join(" ")} ET Q`];
    });
  }

  underline(it, lines, color = it.color) {
    return it.underline ? lines.flatMap((l) => this.fill(color, Layer.box(l.x, l.y + it.size * 0.1, l.w, Math.max(it.size * 0.06, 0.5)))) : [];
  }
}

