// Changes text inside a PDF page's own drawing commands: the commands behind an edited line are taken out
// of the content stream and, when the PDF's font can draw it, the new text goes in at the same place.
// Old text is never covered up.
//
// PDF.js knows what every character code means and how wide it is; the raw content stream (contentStream.js)
// says where each command is. The two are paired command by command and every pairing is checked. Anything
// that doesn't line up exactly is reported as unsafe, never guessed, and nothing on the page is changed.

import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFString, decodePDFRawStream } from "pdf-lib";
import { ContentError, parseContent, splice } from "./contentStream.js";
import { CSS_SCALE, r2, runBox } from "./textRuns.js";

const IDENTITY = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [ // n applied first
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const N = (s) => PDFName.of(s);
const MAX_FORM_DEPTH = 12;
// Scripts whose letters join or reorder: drawing them one code at a time would be wrong.
const NEEDS_SHAPING = /[\p{M}\u0590-\u08ff\u0900-\u109f\u1780-\u18af\u1a00-\u1cff\ua800-\uabff\ufb1d-\ufdff\ufe70-\ufeff]/u;
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const STANDARD_FONT = /^(Helvetica|Courier)(-Bold|-Oblique|-BoldOblique)?$|^Times-(Roman|Bold|Italic|BoldItalic)$/;

export class UnsafePage extends Error {
  /** @param {string} reason short code @param {string} [detail] */
  constructor(reason, detail) { super(detail ? `${reason}: ${detail}` : reason); this.reason = reason; }
}

/* ---------- PDF.js side ---------- */

/** Every text command PDF.js sees, in drawing order, with its font. */
async function pdfjsShows(page, { OPS, AnnotationMode }) {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: AnnotationMode.DISABLE });
  const shows = [], stack = [], fonts = new Map();
  let font = null;
  for (let i = 0; i < fnArray.length; i++) {
    const args = argsArray[i];
    switch (fnArray[i]) {
      case OPS.save: case OPS.paintFormXObjectBegin: case OPS.beginGroup: stack.push(font); break;
      case OPS.restore: case OPS.paintFormXObjectEnd: case OPS.endGroup: if (stack.length) font = stack.pop(); break;
      case OPS.setFont: font = args[0]; break;
      case OPS.setGState: for (const [k, v] of args[0]) if (k === "Font") font = v[0]; break;
      case OPS.showText: shows.push({ glyphs: args[0], font }); break;
    }
  }
  for (const { font: f } of shows) {
    if (f && !fonts.has(f)) fonts.set(f, await new Promise((done) => page.commonObjs.get(f, done)));
  }
  return { shows, fonts };
}

/* ---------- content stream side ---------- */

function decode(stream) {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  if (stream instanceof PDFStream) return stream.getUnencodedContents();
  throw new UnsafePage("content", "not a stream");
}

function pageBytes(doc, page) {
  const c = doc.context.lookup(page.node.get(N("Contents")));
  if (!c) return new Uint8Array();
  const streams = c instanceof PDFArray ? c.asArray().map((r) => doc.context.lookup(r)) : [c];
  const parts = streams.map(decode);
  const out = new Uint8Array(parts.reduce((t, p) => t + p.length + 1, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; out[o++] = 10; }
  return out;
}

const nums = (op, count) => {
  const v = op.args.slice(-count).map((a) => a.v);
  if (v.length !== count || op.args.slice(-count).some((a) => a.k !== "num")) throw new UnsafePage("operands", op.op);
  return v;
};
const matrixOf = (dict) => {
  const m = dict.lookup(N("Matrix"));
  return m instanceof PDFArray && m.size() === 6 ? m.asArray().map((_, i) => m.lookup(i, PDFNumber).asNumber()) : IDENTITY;
};
const sub = (res, kind) => { const d = res?.lookup(N(kind)); return d instanceof PDFDict ? d : undefined; };

/**
 * Divide one string into character codes: `glyphs[at...]` is what PDF.js read from it, so every code must
 * match its bytes. Returns null when it doesn't.
 */
function splitCodes(bytes, glyphs, at, composite) {
  const read = (lengths) => {
    const out = [];
    let o = 0;
    for (let i = at; o < bytes.length; i++) {
      const g = glyphs[i];
      if (g === undefined || typeof g === "number") return null;
      if (g.originalCharCode === undefined) throw new UnsafePage("pdfjs-options", "open the file with fontExtraProperties");
      const fits = lengths.filter((l) => o + l <= bytes.length && bytes.subarray(o, o + l).reduce((v, b) => v * 256 + b, 0) === g.originalCharCode);
      if (fits.length !== 1) return null;
      out.push(bytes.subarray(o, o += fits[0]));
    }
    return out;
  };
  return composite ? read([2]) ?? read([1, 2, 3, 4]) : read([1]);
}

/** Bounding box, on the page, of points given in the current coordinates. */
function boxOf(ctm, points) {
  const at = points.map(([x, y]) => mul(ctm, [1, 0, 0, 1, x, y]));
  const xs = at.map((m) => m[4]), ys = at.map((m) => m[5]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
const overlap = (a, b) => (a ? [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])] : b);
/** Is anything about this graphics state see-through? Then the fill colour alone doesn't say how text looks. */
const isDim = (d) => {
  const n = (k) => d.lookup(N(k)), alpha = n("ca"), blend = n("BM"), mask = n("SMask");
  return (alpha instanceof PDFNumber && alpha.asNumber() < 1) || (blend && blend !== N("Normal") && blend !== N("Compatible")) || mask instanceof PDFDict;
};
const cornersOf = (x, y, w, h) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];

/** Replays a page's content and pairs each text command with what PDF.js reported for it. */
function replay(doc, page, pdfjs) {
  const shows = [], ctxs = [];
  const walk = (ctx, gs, depth) => {
    if (depth > MAX_FORM_DEPTH) throw new UnsafePage("form-depth");
    ctxs.push(ctx);
    ctx.ops = parseContent(ctx.bytes);
    ctx.edits = [];
    const stack = [], marked = [];
    let tm = IDENTITY, tlm = IDENTITY, inText = false, oddText = false, path = [], clipping = false;
    const nextLine = (x, y) => { tlm = mul(tlm, [1, 0, 0, 1, x, y]); tm = tlm; };

    const enterForm = (op, name, ref, form, mask) => {
      const own = form.dict.lookup(N("Resources")), ctm = mul(gs.ctm, matrixOf(form.dict)), bbox = form.dict.lookup(N("BBox"));
      const [a, b, c, d] = bbox instanceof PDFArray && bbox.size() === 4 ? bbox.asArray().map((_, i) => bbox.lookup(i, PDFNumber).asNumber()) : [];
      const clip = a === undefined ? gs.clip : overlap(gs.clip, boxOf(ctm, cornersOf(a, b, c - a, d - b)));
      walk({
        parent: ctx, op, name, ref, form, mask, marked: [...marked],
        res: own instanceof PDFDict ? own : ctx.res, bytes: decode(form),
      }, { ...gs, ctm, clip }, depth + 1);
    };

    const show = (op, arg) => {
      const from = pdfjs.shows[shows.length];
      if (!from) throw new UnsafePage("count", "more text commands than PDF.js found");
      const font = pdfjs.fonts.get(from.font);
      if (!font || !(gs.font instanceof PDFDict)) throw new UnsafePage("font", "text without a font");
      const parts = arg.k === "arr" ? arg.v.filter((a) => a.k === "str" || a.k === "num") : [arg];
      const els = [], fm = font.fontMatrix?.[0] ?? 0.001;
      const rec = { ctx, op, els, gs: { ...gs }, font, fontId: from.font, marked: [...marked], oddText, inText };
      const [dx, dy] = mul(gs.ctm, tm), length = Math.hypot(dx, dy) || 1;
      rec.dir = [(dx / length) * Math.sign(gs.scale || 1), (dy / length) * Math.sign(gs.scale || 1)]; // which way the text runs
      rec.unit = length * Math.abs(gs.scale || 1); // page units per unit of text space
      rec.matrix = mul(gs.ctm, tm);
      let at = 0;
      const advance = (units) => { tm = mul(tm, [1, 0, 0, 1, units * gs.scale, 0]); };
      for (const p of parts) {
        if (p.k === "num") {
          if (!(Math.abs(from.glyphs[at++] - p.v) < 1e-3)) throw new UnsafePage("pairing", "spacing differs");
          els.push({ n: p.v });
          advance((-p.v / 1000) * gs.size);
          continue;
        }
        const codes = splitCodes(p.v, from.glyphs, at, gs.font.lookup(N("Subtype")) === N("Type0"));
        if (!codes) throw new UnsafePage("pairing", "character codes differ");
        codes.forEach((code, i) => {
          const g = from.glyphs[at + i];
          const o = mul(gs.ctm, mul(tm, [1, 0, 0, 1, 0, gs.rise]));
          const adv = g.width * fm * gs.size + gs.tc + (g.isSpace ? gs.tw : 0);
          els.push({ g, code, x: o[4], y: o[5], adv, rec });
          advance(adv);
        });
        at += codes.length;
      }
      if (at !== from.glyphs.length) throw new UnsafePage("pairing", "text left over");
      for (const m of marked) m.shows.push(rec);
      shows.push(rec);
    };

    for (const op of ctx.ops) {
      switch (op.op) {
        case "q": stack.push(gs); gs = { ...gs }; if (inText) oddText = true; break;
        case "Q": if (stack.length) gs = stack.pop(); if (inText) oddText = true; break;
        case "cm": gs.ctm = mul(gs.ctm, nums(op, 6)); if (inText) oddText = true; break;
        case "m": case "l": path.push(nums(op, 2)); break;
        case "c": case "v": case "y": { const v = nums(op, op.op === "c" ? 6 : 4); for (let i = 0; i < v.length; i += 2) path.push([v[i], v[i + 1]]); break; }
        case "re": path.push(...cornersOf(...nums(op, 4))); break;
        case "W": case "W*": clipping = true; break;
        case "n": case "f": case "F": case "f*": case "S": case "s": case "B": case "B*": case "b": case "b*":
          if (clipping && path.length) gs.clip = overlap(gs.clip, boxOf(gs.ctm, path));
          path = [];
          clipping = false;
          break;
        case "w": [gs.lineWidth] = nums(op, 1); break;
        // Only plain colours can be repeated elsewhere; `null` means the editor's own colour has to do.
        case "g": case "rg": case "k": gs.fill = `${nums(op, { g: 1, rg: 3, k: 4 }[op.op]).join(" ")} ${op.op}`; break;
        case "cs": case "sc": case "scn": gs.fill = null; break;
        case "BT": tm = tlm = IDENTITY; inText = true; oddText = false; break;
        case "ET": inText = false; break;
        case "Tc": [gs.tc] = nums(op, 1); break;
        case "Tw": [gs.tw] = nums(op, 1); break;
        case "Tz": gs.scale = nums(op, 1)[0] / 100; break;
        case "TL": [gs.leading] = nums(op, 1); break;
        case "Ts": [gs.rise] = nums(op, 1); break;
        case "Tr": [gs.mode] = nums(op, 1); break;
        case "Tf": {
          const [f, size] = op.args.slice(-2);
          if (f?.k !== "name" || size?.k !== "num") throw new UnsafePage("operands", "Tf");
          gs.font = sub(ctx.res, "Font")?.lookup(N(f.v));
          gs.fontName = f.v;
          gs.size = size.v;
          break;
        }
        case "Td": nextLine(...nums(op, 2)); break;
        case "TD": { const [x, y] = nums(op, 2); gs.leading = -y; nextLine(x, y); break; }
        case "Tm": tm = tlm = nums(op, 6); break;
        case "T*": nextLine(0, -gs.leading); break;
        case "Tj": case "TJ": case "'": case '"': {
          const arg = op.args.at(-1);
          if (arg?.k !== (op.op === "TJ" ? "arr" : "str")) throw new UnsafePage("operands", op.op);
          if (op.op === '"') {
            if (op.args.length < 3) throw new UnsafePage("operands", op.op);
            gs.tw = op.args.at(-3).v; gs.tc = op.args.at(-2).v;
          }
          if (op.op === "'" || op.op === '"') nextLine(0, -gs.leading);
          show(op, arg);
          break;
        }
        case "gs": {
          const d = sub(ctx.res, "ExtGState")?.lookup(N(op.args.at(-1)?.v ?? ""));
          const f = d instanceof PDFDict ? d.lookup(N("Font")) : undefined;
          if (d instanceof PDFDict && isDim(d)) gs.dim = true;
          if (f instanceof PDFArray) { gs.font = f.lookup(0); gs.fontName = null; gs.size = f.lookup(1, PDFNumber).asNumber(); }
          // PDF.js lists a soft mask's text here too. It isn't part of the page's text, but it can show it.
          const mask = d instanceof PDFDict ? d.lookup(N("SMask")) : undefined;
          const group = mask instanceof PDFDict ? mask.lookup(N("G")) : undefined;
          if (group instanceof PDFStream) enterForm(op, null, mask.get(N("G")), group, true);
          break;
        }
        case "BMC": case "BDC": marked.push({ ctx, op, shows: [], props: op.op === "BDC" ? op.args.at(-1) : null }); break;
        case "EMC": marked.pop(); break;
        case "Do": {
          const name = op.args.at(-1)?.v ?? "";
          const xobjects = sub(ctx.res, "XObject");
          const form = xobjects?.lookup(N(name));
          if (!(form instanceof PDFStream) || form.dict.lookup(N("Subtype")) !== N("Form")) break;
          enterForm(op, name, xobjects.get(N(name)), form, ctx.mask);
          break;
        }
      }
    }
  };
  const res = page.node.Resources();
  const root = { parent: null, page, res, bytes: pageBytes(doc, page) };
  walk(root, { ctm: IDENTITY, font: null, size: 0, tc: 0, tw: 0, scale: 1, leading: 0, rise: 0, mode: 0, clip: null, fill: "0 g", lineWidth: 1, dim: false }, 0);
  if (shows.length !== pdfjs.shows.length) throw new UnsafePage("count", `${shows.length} text commands, PDF.js found ${pdfjs.shows.length}`);
  return { shows, ctxs };
}

/* ---------- lines ---------- */

const letters = (s) => s.normalize("NFKD").replace(/\s|\p{Cf}/gu, "");
const isInk = (el) => letters(el.g.unicode) !== "";

/** Ties each PDF.js text item to the glyphs it was made from. Every item must account for its glyphs, in order. */
function alignRuns(shows, text, view, pageView, Util) {
  const glyphs = shows.filter((s) => !s.ctx.mask).flatMap((s) => s.els.filter((e) => e.g));
  const [x0, y0, x1, y1] = [Math.min(pageView[0], pageView[2]), Math.min(pageView[1], pageView[3]), Math.max(pageView[0], pageView[2]), Math.max(pageView[1], pageView[3])];
  const offPage = (e) => e.x > x1 || e.y < y0 || e.y > y1 || e.x + e.g.width * (e.rec.font.fontMatrix?.[0] ?? 0.001) * e.rec.gs.size < x0; // PDF.js's own test
  const runs = [];
  let c = 0;
  for (const item of text.items) {
    if (!("str" in item)) continue;
    const want = letters(item.str);
    if (!want) continue;
    const start = item.transform, near = (e) => Math.abs(e.x - start[4]) < 0.05 && Math.abs(e.y - start[5]) < 0.05;
    while (c < glyphs.length && (!isInk(glyphs[c]) || (offPage(glyphs[c]) && !near(glyphs[c])))) c++;
    const first = c;
    let got = "";
    while (c < glyphs.length && got.length < want.length) got += letters(glyphs[c++].g.unicode);
    const same = got === want || (RTL.test(want) && [...got].sort().join() === [...want].sort().join());
    if (!same) throw new UnsafePage("alignment", "text order differs from PDF.js");
    // An invisible mark such as a soft hyphen can still be drawn: it belongs to the line it ends.
    while (c < glyphs.length && glyphs[c].rec === glyphs[c - 1].rec && /^\p{Cf}+$/u.test(glyphs[c].g.unicode)) c++;
    const box = runBox(item, text.styles[item.fontName] || {}, view.transform, Util);
    if (box) runs.push({ ...box, letters: want, from: first, to: c, placed: near(glyphs[first]) });
  }
  return { runs, glyphs };
}

/** The runs behind one of the editor's lines (see mergeRuns). */
function findLine(runs, item, taken) {
  const want = letters(item.text), close = (a, b) => Math.abs(r2(a) - b) < 0.011;
  const hits = [];
  runs.forEach((r, i) => {
    if (!close(r.x, item.x) || !close(r.y, item.y) || !close(r.size, item.size)) return;
    let got = "", j = i;
    while (j < runs.length && got.length < want.length) got += runs[j++].letters;
    if (got !== want) return;
    const last = runs[j - 1];
    if (!close(j - i === 1 ? r.tw : last.x + last.tw - r.x, item.tw)) return;
    hits.push([i, j]);
  });
  if (!hits.length) throw new UnsafePage("not-found", "line is not in the page content");
  const free = hits.filter(([i]) => !taken.has(i));
  // Identical text drawn twice in the same place: fine only if every copy is being changed.
  if (!free.length) throw new UnsafePage("ambiguous");
  const [i, j] = free[0];
  for (let k = i; k < j; k++) { if (taken.has(k)) throw new UnsafePage("ambiguous"); taken.add(k); }
  return { runs: runs.slice(i, j), copies: hits.map(([k]) => k) };
}

/* ---------- drawing with the PDF's own font ---------- */

const isBuiltInName = (dict) => {
  const base = dict.lookup(N("BaseFont")), enc = dict.lookup(N("Encoding"));
  return base instanceof PDFName && STANDARD_FONT.test(base.decodeText()) && (!enc || enc === N("WinAnsiEncoding"));
};
const isBuiltIn = (font, dict) => font.missingFile && isBuiltInName(dict);

const PUNCTUATION = { " ": "space", ".": "period", ",": "comma", ":": "colon", ";": "semicolon", "-": "hyphen", "/": "slash", "(": "parenleft", ")": "parenright", "!": "exclam", "?": "question", "'": "quotesingle", '"': "quotedbl", "%": "percent", "$": "dollar", "&": "ampersand", "@": "at", "#": "numbersign", "+": "plus", "=": "equal", "_": "underscore", "*": "asterisk" };
const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const mapped = new WeakMap();

/** Codes that a font's ToUnicode table really lists, as [from, to] pairs. */
function mappedCodes(stream) {
  if (!mapped.has(stream)) {
    const text = Array.from(decode(stream), (c) => String.fromCharCode(c)).join(""), out = [];
    for (let at = text.indexOf("beginbf"), end; at >= 0 && (end = text.indexOf("endbf", at)) >= 0; at = text.indexOf("beginbf", end)) {
      const items = [], step = text.startsWith("char", at + 7) ? 2 : 3;
      for (let i = at; i < end; i++) {
        const close = text[i] === "[" ? "]" : text[i] === "<" ? ">" : "";
        if (!close) continue;
        const to = text.indexOf(close, i);
        if (to < 0 || to > end) break;
        items.push(close === ">" ? parseInt(text.slice(i + 1, to).replace(/\s/g, ""), 16) : NaN);
        i = to;
      }
      for (let i = 0; i + step <= items.length; i += step) out.push([items[i], items[i + step - 2]]);
    }
    mapped.set(stream, out);
  }
  return mapped.get(stream);
}

/**
 * Does this code really stand for the character PDF.js reports? Without an entry PDF.js falls back to the code's
 * own number, which would draw the wrong letter.
 */
function isTrusted(dict, { originalCharCode: code, unicode }) {
  const table = dict.lookup(N("ToUnicode"));
  if (table instanceof PDFStream) return mappedCodes(table).some(([a, b]) => code >= a && code <= b);
  if (table || dict.lookup(N("Subtype")) === N("Type0")) return false;
  if (isBuiltInName(dict)) return true;
  const enc = dict.lookup(N("Encoding"));
  if (enc instanceof PDFName) return true;
  const list = enc instanceof PDFDict ? enc.lookup(N("Differences")) : null;
  let at = 0, name = null;
  for (let i = 0; list instanceof PDFArray && i < list.size(); i++) {
    const v = list.lookup(i);
    if (v instanceof PDFNumber) at = v.asNumber();
    else if (at++ === code) name = v.decodeText();
  }
  if (name === null) return enc instanceof PDFDict && enc.has(N("BaseEncoding"));
  return name === (/^[A-Za-z]$/.test(unicode) ? unicode : DIGITS[unicode] ?? PUNCTUATION[unicode]);
}

const family = (font) => (font.name || "").replace(/^[A-Z]{6}\+/, "");

/**
 * How `font` draws `text`: one entry per character, or the characters it can't draw. Only characters already
 * seen working are used. Browsers split one font into several small ones, so any part of it used in this
 * stream will do.
 */
function encodeText(text, line, style, shows) {
  const { font, fontId, gs, ctx } = style;
  const known = new Map();
  const learn = (e) => {
    const { rec, g, code } = e, u = g.unicode.normalize("NFC");
    if (known.has(u) || !(g.isInFont || rec.font.missingFile) || !isTrusted(rec.gs.font, g)) return;
    const from = rec.fontId === fontId ? style : rec;
    if (from === style || (rec.ctx === ctx && rec.gs.fontName && gs.fontName)) known.set(u, { u, code, width: g.width, isSpace: g.isSpace, from });
  };
  const alike = shows.filter((s) => !s.font.vertical && family(s.font) === family(font));
  const own = (s) => s.fontId === fontId;
  line.filter((e) => alike.includes(e.rec)).sort((a, b) => own(b.rec) - own(a.rec)).forEach(learn);
  for (const s of [...alike.filter(own), ...alike]) for (const e of s.els) if (e.g) learn(e);
  if (isBuiltIn(font, gs.font)) {
    // A built-in font that isn't embedded has the whole alphabet, not just what the page uses.
    for (let c = 32; c < 127; c++) {
      const u = String.fromCharCode(c), width = font.widths?.[c];
      if (known.has(u) || !width || (!gs.font.has(N("Encoding")) && (c === 39 || c === 96))) continue;
      known.set(u, { u, code: Uint8Array.of(c), width, isSpace: c === 32, from: style });
    }
  }
  const hits = Array.from(text, (ch) => known.get(ch) ?? (/\s/.test(ch) ? known.get(" ") ?? known.get("\u00a0") ?? { isGap: true } : ch));
  const missing = [...new Set(hits.filter((h) => typeof h === "string"))];
  return missing.length ? { missing } : { hits };
}

const scaleOf = (font) => font.fontMatrix?.[0] ?? 0.001;
const median = (list) => list.sort((a, b) => a - b)[list.length >> 1];

/** Where each glyph of a line sits in its text, as [start, end) in characters. Null if the two don't run together. */
function glyphSpans(line, chars) {
  const out = [];
  let at = 0;
  for (const e of line) {
    const want = letters(e.g.unicode);
    while (want && at < chars.length && !letters(chars[at])) at++;
    const start = at;
    let got = "";
    while (got.length < want.length && at < chars.length) got += letters(chars[at++]);
    if (got !== want) return null;
    out.push([start, at]);
  }
  return out;
}

/**
 * Plan the change from `before` to `after` within one line. Glyphs ahead of the first difference stay as they
 * are, and the ones behind the last difference are drawn again exactly as they were, only moved along. So a word
 * can change without disturbing bold words, kerning or characters the font could not draw afresh.
 * `free`: the line will be drawn elsewhere, so the area it shows in now doesn't matter.
 * @returns {{removed:any[], insert?:any, added?:string, reason?:string, missing?:string[]}}
 */
function planLine(line, before, after, shows, free = false) {
  const old = Array.from(before), now = Array.from(after), spans = glyphSpans(line, old);
  const refuse = (reason, more) => ({ removed: line, reason, ...more });
  let head = 0, tail = 0;
  if (spans) {
    while (head < old.length && head < now.length && old[head] === now[head]) head++;
    while (tail < Math.min(old.length, now.length) - head && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  }
  // `keep`: how many glyphs stay. `rest`: where the redrawn end of the line starts.
  let keep = 0, rest = line.length;
  for (let i = 0; spans && i < line.length && spans[i][1] <= head; i++) if (isInk(line[i])) keep = i + 1;
  while (spans && rest > keep && spans[rest - 1][0] >= old.length - tail) rest--;
  while (rest < line.length && !isInk(line[rest])) rest++;
  if (keep === line.length) { // only adding at the end: redraw the last letter with it
    keep = line.slice(0, line.findLastIndex(isInk)).findLastIndex(isInk) + 1;
    rest = line.length;
  }
  const at = line[keep], { rec } = at, { gs } = rec;
  const along = (a, b) => ((b.x - a.x) * rec.dir[0] + (b.y - a.y) * rec.dir[1]) / rec.unit;
  const ratio = (r) => { const v = r.unit / rec.unit; return Math.abs(v - 1) < 1e-4 ? 1 : v; };
  const alike = (r) => r === rec || (r.ctx === rec.ctx && r.gs.fontName && gs.fontName && r.gs.scale === gs.scale && r.gs.rise === gs.rise && r.gs.mode === gs.mode
    && Math.abs(r.dir[0] - rec.dir[0]) + Math.abs(r.dir[1] - rec.dir[1]) < 1e-3);
  const level = (e) => Math.abs((e.y - at.y) * rec.dir[0] - (e.x - at.x) * rec.dir[1]) < 0.02 * Math.abs(gs.size) * rec.unit;
  if (!line.slice(rest).every((e) => alike(e.rec) && level(e))) rest = line.length;

  const from = keep ? spans[keep - 1][1] : 0, to = rest < line.length ? spans[rest][0] : old.length;
  const middle = now.slice(from, now.length - (old.length - to)).join("").normalize("NFC");
  if (NEEDS_SHAPING.test((now[from - 1] ?? "") + middle + (old[to] ?? ""))) return refuse("needs-shaping");

  // The new letters look like the ones they replace, or like the letter before them.
  const votes = new Map();
  for (const e of [...line.slice(keep, rest).filter(isInk), ...line.slice(Math.max(0, keep - 1), keep), at]) if (alike(e.rec)) votes.set(e.rec, (votes.get(e.rec) || 0) + 1);
  const style = [...votes].sort((a, b) => b[1] - a[1])[0][0];
  const { hits, missing } = encodeText(middle, line, style, shows);
  if (!hits) return refuse("missing-characters", { missing });

  // Letter and word spacing as actually drawn: producers mix several ways of setting it.
  const size = style.gs.size * ratio(style), letterGaps = [], wordGaps = [], ink = line.flatMap((e, i) => (isInk(e) ? [i] : []));
  for (let k = 1; spans && k < ink.length; k++) {
    const a = line[ink[k - 1]], b = line[ink[k]], gap = along(a, b) - a.g.width * scaleOf(a.rec.font) * a.rec.gs.size * ratio(a.rec);
    if (Math.abs(gap) < 2 * Math.abs(size)) (spans[ink[k - 1]][1] === spans[ink[k]][0] ? letterGaps : wordGaps).push(gap);
  }
  const spacing = letterGaps.length > 2 ? median(letterGaps) : style.gs.tc * ratio(style);
  const wordGap = wordGaps.length ? median(wordGaps) - spacing : null;
  const again = (e, next) => {
    const natural = e.g.width * scaleOf(e.rec.font) * e.rec.gs.size * ratio(e.rec);
    return { code: e.code, u: e.g.unicode, natural, isSpace: e.g.isSpace, step: next ? along(e, next) : natural + spacing, fontName: e.rec.gs.fontName, size: e.rec.gs.size * ratio(e.rec) };
  };
  const els = hits.map((h) => {
    if (h.isGap) return { step: wordGap ?? 0.28 * size };
    const natural = h.width * scaleOf(h.from.font) * size, isBlank = h.isSpace && wordGap !== null;
    return { code: h.code, u: h.u, natural, isSpace: h.isSpace, step: isBlank ? wordGap : natural + spacing + (h.isSpace ? style.gs.tw * ratio(style) : 0), fontName: h.from.gs.fontName, size };
  });
  els.push(...line.slice(rest).map((e, i, list) => again(e, list[i + 1])));
  // Start right after the last glyph that stays, not where the first removed one happened to be.
  const last = line[keep - 1];
  const start = last ? along(at, last) + last.g.width * scaleOf(last.rec.font) * last.rec.gs.size * ratio(last.rec) + spacing : 0;
  // Longer text can run out of the area the page lets this line show in (a column or table cell).
  const travel = (start + els.reduce((t, g) => t + g.step, 0)) * rec.unit, was = along(at, line.at(-1)) * rec.unit, slack = 0.1 * Math.abs(gs.size) * rec.unit;
  const end = [at.x + travel * rec.dir[0], at.y + travel * rec.dir[1]], { clip } = gs;
  if (!free && travel > was && clip && (end[0] < clip[0] - slack || end[0] > clip[2] + slack || end[1] < clip[1] - slack || end[1] > clip[3] + slack)) return refuse("clipped");

  const spell = (glyphs) => glyphs.map((e) => e.g.unicode).join(""), added = middle + spell(line.slice(rest));
  if (letters(spell(line.slice(0, keep)) + added) !== letters(after)) throw new UnsafePage("plan", "the new line would not read as typed");
  return { removed: line.slice(keep), insert: { at, els, start }, added };
}

/* ---------- editing ---------- */

const num = (n) => { const s = n.toFixed(4).replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };
const nameText = (s) => s.replace(/[^!-~]|[#()<>[\]{}/%]/g, (c) => `#${c.charCodeAt(0).toString(16).padStart(2, "0")}`);
const hexOf = (codes) => `<${codes.map((c) => Array.from(c, (b) => b.toString(16).padStart(2, "0")).join("")).join("")}>`;

/** A TJ that keeps `rec`'s other text exactly where it was. `inserts`: new glyphs, drawn relative to glyph `at`. */
function rewriteShow(rec, removed, inserts = []) {
  const { gs, op } = rec;
  if (!gs.size) throw new UnsafePage("zero-size");
  const out = [];
  let list = [], codes = [], move = 0, now = gs; // move: distance still to travel, in text space
  const flushCodes = () => { if (codes.length) list.push(hexOf(codes)); codes = []; };
  const flushMove = () => {
    const n = (-move * 1000) / now.size; // TJ numbers go backwards, in thousandths of the size
    if (Math.abs(n) > 5e-5) { flushCodes(); list.push(num(n)); }
    move = 0;
  };
  const flush = () => { flushMove(); flushCodes(); if (list.length) out.push(`[${list.join(" ")}] TJ`); list = []; };
  const setFont = (next) => {
    if (next.fontName === now.fontName && next.size === now.size) return;
    flush();
    out.push(`/${nameText(next.fontName)} ${num(next.size)} Tf`);
    now = next;
  };
  for (const e of rec.els) {
    if (!e.g) { move -= (e.n * gs.size) / 1000; continue; }
    if (!removed.has(e)) { flushMove(); codes.push(e.code); continue; }
    const insert = inserts.find((x) => x.at === e);
    if (insert) {
      move += insert.start;
      let travelled = insert.start;
      for (const g of insert.els) {
        travelled += g.step;
        if (!g.code) { move += g.step; continue; }
        setFont(g);
        flushMove();
        codes.push(g.code);
        move += g.step - (g.natural + gs.tc + (g.isSpace ? gs.tw : 0));
      }
      setFont(gs);
      move -= travelled;
    }
    move += e.adv;
  }
  flush();
  const before = op.op === "'" ? "T* " : op.op === '"' ? `${num(gs.tw)} Tw ${num(gs.tc)} Tc T* ` : "";
  return before + out.join(" ");
}

const textOf = (o) => (o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : null);
const SPOKEN = ["ActualText", "Alt", "E"];

function parentTreeEntry(doc, key) {
  const root = doc.catalog.lookup(N("StructTreeRoot"));
  let node = root instanceof PDFDict ? root.lookup(N("ParentTree")) : null;
  for (let d = 0; node instanceof PDFDict && d < 20; d++) {
    const list = node.lookup(N("Nums"));
    if (list instanceof PDFArray) {
      for (let i = 0; i + 1 < list.size(); i += 2) if (list.lookup(i, PDFNumber).asNumber() === key) return list.lookup(i + 1);
      return null;
    }
    const kids = node.lookup(N("Kids"));
    node = kids instanceof PDFArray ? kids.asArray().map((_, i) => kids.lookup(i, PDFDict)).find((k) => {
      const lim = k.lookup(N("Limits"));
      return lim instanceof PDFArray && lim.lookup(0, PDFNumber).asNumber() <= key && key <= lim.lookup(1, PDFNumber).asNumber();
    }) : null;
  }
  return null;
}

/** Screen-reader copies of the text (ActualText and friends) would keep the old words: drop them, or refuse. */
function planSpokenText(doc, removed, oldTexts) {
  const jobs = [], seen = new Set(), holds = (t) => oldTexts.some((o) => letters(t).includes(letters(o)));
  for (const rec of new Set([...removed].map((e) => e.rec))) {
    const chain = [];
    for (let c = rec.ctx, m = rec.marked; c; m = c.marked, c = c.parent) chain.push(...(m || []));
    for (const m of chain) {
      if (seen.has(m) || !m.props) continue;
      seen.add(m);
      const emptied = m.shows.every((s) => s.els.every((e) => !e.g || !isInk(e) || removed.has(e)));
      const inline = m.props.k === "dict" ? m.props.v : null;
      const props = inline ? null : sub(m.ctx.res, "Properties")?.lookup(N(m.props.v));
      if (props instanceof PDFDict && SPOKEN.some((k) => props.has(N(k)))) throw new UnsafePage("actual-text", "shared properties");
      let mcid = props instanceof PDFDict ? props.lookup(N("MCID"))?.asNumber?.() : undefined;
      for (let i = 0; inline && i + 1 < inline.length; i += 2) {
        if (inline[i].v === "MCID") mcid = inline[i + 1].v;
        if (!SPOKEN.includes(inline[i].v)) continue;
        if (!emptied) throw new UnsafePage("actual-text", "covers other text too");
        jobs.push(() => m.ctx.edits.push({ s: inline[i].s, e: inline[i + 1].e, text: "" }));
      }
      if (mcid === undefined) continue;
      const owner = m.ctx.parent ? m.ctx.form.dict : m.ctx.page.node;
      const list = parentTreeEntry(doc, owner.lookup(N("StructParents"))?.asNumber?.());
      let elem = list instanceof PDFArray && mcid < list.size() ? list.lookup(mcid) : null;
      for (let d = 0; elem instanceof PDFDict && d < 50; d++, elem = elem.lookup(N("P"))) {
        const at = elem;
        for (const k of SPOKEN) {
          const t = textOf(at.lookup(N(k)));
          if (t === null) continue;
          const kids = at.lookup(N("K"));
          if (d === 0 && emptied && (!(kids instanceof PDFArray) || kids.size() === 1)) jobs.push(() => at.delete(N(k)));
          else if (k === "ActualText" || holds(t)) throw new UnsafePage("actual-text", "in the document structure");
        }
      }
    }
  }
  return jobs;
}

/** Is this form drawn by anything except the invocations already accounted for on this page? "unsure": something can't be read. */
function usedElsewhere(doc, page, ref) {
  const { context } = doc, seen = new Set();
  let unsure = false;
  const draws = (res, bytes) => { try { return drawn(res, bytes); } catch { unsure = true; return false; } };
  const drawn = (res, bytes) => {
    const x = sub(res, "XObject");
    if (!x) return false;
    const names = new Map(x.entries().map(([k, v]) => [k.decodeText(), v]));
    const reaches = (d, visited = new Set()) => { // cheap check on resources before reading any content
      const xo = sub(d, "XObject");
      if (!xo || visited.has(xo)) return false;
      visited.add(xo);
      return xo.values().some((v) => v === ref || (context.lookup(v) instanceof PDFStream && reaches(context.lookup(v).dict.lookup(N("Resources")), visited)));
    };
    if (!reaches(res)) return false;
    return parseContent(bytes()).some((op) => {
      if (op.op !== "Do") return false;
      const v = names.get(op.args.at(-1)?.v);
      if (v === ref) return true;
      const f = v && context.lookup(v);
      if (!(f instanceof PDFStream) || f.dict.lookup(N("Subtype")) !== N("Form") || seen.has(f)) return false;
      seen.add(f);
      return draws(f.dict.lookup(N("Resources")) ?? res, () => decode(f));
    });
  };
  for (const p of doc.getPages()) {
    if (p.ref !== page.ref && draws(p.node.Resources(), () => pageBytes(doc, p))) return true;
    const annots = p.node.lookup(N("Annots"));
    for (let i = 0; annots instanceof PDFArray && i < annots.size(); i++) {
      const a = annots.lookup(i), ap = a instanceof PDFDict ? a.lookup(N("AP")) : null;
      for (const state of ap instanceof PDFDict ? ap.values() : []) {
        const s = context.lookup(state);
        const refs = s instanceof PDFDict ? s.values() : [state];
        if (refs.includes(ref)) return true;
        for (const r of refs) { const f = context.lookup(r); if (f instanceof PDFStream && draws(f.dict.lookup(N("Resources")), () => decode(f))) return true; }
      }
    }
  }
  return unsure && "unsure";
}

/** Writes the edited streams back. Forms that are also drawn elsewhere are copied first. */
function writeBack(doc, page, ctxs) {
  const { context } = doc;
  const dirty = new Set();
  for (const c of ctxs) if (c.edits.length) for (let x = c; x; x = x.parent) dirty.add(x);
  const left = new Map(); // form ref -> placements on this page that stay as they are
  for (const c of ctxs) if (c.parent && !dirty.has(c)) left.set(c.ref, (left.get(c.ref) || 0) + 1);
  const claimed = new Set();
  let n = 0, unsure = false;
  // Children come after their parents in `ctxs`, so go backwards.
  for (const ctx of [...ctxs].reverse()) {
    if (!dirty.has(ctx)) continue;
    let res = ctx.res;
    if (ctx.added) {
      res = res.clone(context);
      const x = sub(res, "XObject").clone(context);
      for (const [k, r] of ctx.added) x.set(N(k), r);
      const still = new Set(ctx.ops.filter((o) => o.op === "Do" && !ctx.added.some(([, , op]) => op === o)).map((o) => o.args.at(-1)?.v));
      for (const [, , op] of ctx.added) if (!still.has(op.args.at(-1).v)) x.delete(N(op.args.at(-1).v));
      res.set(N("XObject"), x);
    }
    const bytes = splice(ctx.bytes, ctx.edits);
    if (!ctx.parent) {
      page.node.set(N("Contents"), context.register(context.flateStream(bytes)));
      if (ctx.added) page.node.set(N("Resources"), res);
      continue;
    }
    const dict = {};
    for (const [k, v] of ctx.form.dict.entries()) if (!["Length", "Filter", "DecodeParms", "PieceInfo"].includes(k.decodeText())) dict[k.decodeText()] = v;
    dict.Resources = ctx.added || !ctx.form.dict.has(N("Resources")) ? res : ctx.form.dict.get(N("Resources"));
    const stream = context.flateStream(bytes, dict);
    if (ctx.ref instanceof PDFRef && !claimed.has(ctx.ref) && !left.get(ctx.ref)) {
      const used = usedElsewhere(doc, page, ctx.ref);
      if (!used) {
        claimed.add(ctx.ref);
        context.assign(ctx.ref, stream);
        continue;
      }
      if (used === "unsure") unsure = true;
    }
    if (ctx.ref instanceof PDFRef) claimed.add(ctx.ref);
    const taken = sub(ctx.parent.res, "XObject");
    let name;
    do name = `Edited${++n}`; while (taken.has(N(name)));
    (ctx.parent.added ||= []).push([name, context.register(stream), ctx.op]);
    ctx.parent.edits.push({ s: ctx.op.s, e: ctx.op.e, text: `/${name} Do` });
  }
  return unsure;
}

const unsafe = (e) => (e instanceof UnsafePage ? e : new UnsafePage(e instanceof ContentError ? "syntax" : "unreadable", e?.message));
/** Whatever goes wrong in `fn` means that the page can't be changed safely, not that the export has to stop. */
const guarded = (fn) => (...args) => { try { return fn(...args); } catch (e) { throw unsafe(e); } };

/** Reads a page: `lines` can be matched to editor items. Throws UnsafePage. */
async function readPage(doc, page, pdfjsPage, pdfjs) {
  try {
    const [shown, text] = await Promise.all([pdfjsShows(pdfjsPage, pdfjs), pdfjsPage.getTextContent()]);
    const { shows, ctxs } = replay(doc, page, shown);
    return { shows, ctxs, text };
  } catch (e) {
    throw unsafe(e);
  }
}

const trace = (e) => ({ u: e.g.unicode, code: e.g.originalCharCode, x: e.x, y: e.y });

/** What is needed to draw a line somewhere else with the PDF's own font. Positions are in px from the line's own corner. */
function liftLine(line, item, shows, viewTransform) {
  const ink = line.filter(isInk), [first] = ink;
  if (!first) return null;
  const { rec } = first, { gs } = rec;
  if (ink.some((e) => e.rec.font.vertical)) return null;
  const turn = (-(item.angle || 0) * Math.PI) / 180, back = [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0];
  const toLocal = mul(back, mul([1, 0, 0, 1, -item.x, -item.y], viewTransform));
  const spot = (x, y) => { const m = mul(toLocal, [1, 0, 0, 1, x, y]); return { x: m[4], y: m[5] }; };
  const shape = (r, size) => mul(toLocal, mul(r.matrix, [size * r.gs.scale, 0, 0, size, 0, 0])).slice(0, 4);
  const fontOf = (r, name) => sub(r.ctx.res, "Font")?.get(N(name ?? ""));
  const asDrawn = (e) => ({ font: fontOf(e.rec, e.rec.gs.fontName), code: e.code, u: e.g.unicode, em: e.g.width * scaleOf(e.rec.font), m: shape(e.rec, e.rec.gs.size), ...spot(e.x, e.y) });
  const usable = (glyphs) => (glyphs.length && glyphs.every((g) => g.font && Math.abs(g.m[0] * g.m[3] - g.m[1] * g.m[2]) > 1e-6) ? glyphs : null);
  /** Glyphs planned by planLine: `els` run on from glyph `at`. */
  const planned = ({ at, els, start }, r = at.rec) => {
    const out = [];
    let t = start;
    for (const g of els) {
      if (g.code) {
        out.push({ font: fontOf(r, g.fontName), code: g.code, u: g.u, em: g.natural / g.size, m: shape(r, g.size), ...spot(at.x + t * r.unit * r.dir[0], at.y + t * r.unit * r.dir[1]) });
      }
      t += g.step;
    }
    return out;
  };
  const plain = ink.every((e) => e.rec.gs.fill === gs.fill && !e.rec.gs.dim && e.rec.gs.mode === gs.mode) && (gs.mode === 0 || gs.mode === 2);
  return {
    baseline: spot(first.x, first.y).y,
    invisible: ink.every((e) => e.rec.gs.mode === 3),
    /** Letters made of drawings (Type 3) can't be made bolder. */
    fixedWeight: ink.some((e) => e.rec.gs.font.lookup(N("Subtype")) === N("Type3")),
    fill: plain ? gs.fill : null,
    outline: gs.mode === 2 ? gs.lineWidth * Math.hypot(gs.ctm[0], gs.ctm[1]) * Math.hypot(viewTransform[0], viewTransform[1]) : 0,
    /** The line as it is drawn now, or with new words in it. Null when the font can't. */
    glyphs(text = item.text) {
      if (text === item.text) return usable(ink.map(asDrawn));
      let plan;
      try { plan = planLine(line, item.text, text, shows, true); } catch (e) { if (e instanceof UnsafePage) return null; throw e; }
      return plan.insert ? usable([...line.filter((e) => !plan.removed.includes(e) && isInk(e)).map(asDrawn), ...planned(plan.insert)]) : null;
    },
    /** Any other text in this line's font, starting at 0, 0. Null when the font can't. */
    write(text) {
      const now = text.normalize("NFC");
      if (NEEDS_SHAPING.test(now)) return null;
      const { hits } = encodeText(now, line, rec, shows);
      if (!hits || hits.some((h) => h.isGap)) return null;
      const els = hits.map((h) => { const natural = h.width * scaleOf(h.from.font) * gs.size; return { code: h.code, u: h.u, natural, step: natural, fontName: h.from.gs.fontName, size: gs.size }; });
      const out = planned({ at: first, els, start: 0 });
      const [o] = out;
      return usable(out.map((g) => ({ ...g, x: g.x - o.x, y: g.y - o.y })));
    },
  };
}

/**
 * Read one page of the original. Throws UnsafePage when its text can't be followed.
 * @param {{ doc: import("pdf-lib").PDFDocument, page: import("pdf-lib").PDFPage, pdfjsPage: any, pdfjs: any }} o
 *   pdfjsPage: the same, unedited page in PDF.js, opened with the options extractPdf uses
 */
export async function openPageText({ doc, page, pdfjsPage, pdfjs }) {
  const { shows, ctxs, text } = await readPage(doc, page, pdfjsPage, pdfjs);
  const view = pdfjsPage.getViewport({ scale: CSS_SCALE });
  const { runs, glyphs } = guarded(() => alignRuns(shows, text, view, pdfjsPage.view, pdfjs.Util))();
  const lineOf = (item, taken) => {
    const hit = findLine(runs, item, taken);
    if (hit.runs.some((r) => !r.placed)) throw new UnsafePage("position", "position differs from PDF.js");
    const own = new Set(hit.runs.flatMap((r) => glyphs.slice(r.from, r.to)));
    // The spaces between its runs go too.
    return { copies: hit.copies, line: glyphs.slice(hit.runs[0].from, hit.runs.at(-1).to).filter((e) => own.has(e) || !isInk(e)) };
  };
  return {
    /** How to draw one of the page's lines elsewhere, or null. Changes nothing. */
    lift(item) {
      try { return liftLine(lineOf(item, new Set()).line, item, shows, view.transform); } catch { return null; }
    },
    /** See editPageText. A page can be changed once. */
    edit: guarded((changes) => {
      const taken = new Set(), copies = [], touched = new Set(), removed = new Set(), inserts = new Map();
      const lines = changes.map(({ item }) => {
        const hit = lineOf(item, taken);
        copies.push(...hit.copies);
        return hit.line;
      });
      if (copies.some((i) => !taken.has(i))) throw new UnsafePage("ambiguous", "the same text is drawn twice in one place");
      lines.forEach((line, i) => {
        const { invisible, hides } = changes[i];
        for (const e of line) {
          const { font, gs, inText, oddText } = e.rec;
          if (font.vertical) throw new UnsafePage("vertical-text");
          if (gs.mode === 3 && !invisible) throw new UnsafePage("invisible-text");
          if (gs.mode > 3) throw new UnsafePage("clipping-text");
          if (!inText || oddText) throw new UnsafePage("text-state");
          // The middle of the letter: across its width, and a third of the way up.
          const mid = 0.5 * e.g.width * scaleOf(font) * gs.size, up = mul(e.rec.matrix, [1, 0, 0, 1, 0, 0.3 * gs.size]);
          e.covered = hides?.(e.x + mid * e.rec.unit * e.rec.dir[0] + up[4] - e.rec.matrix[4], e.y + mid * e.rec.unit * e.rec.dir[1] + up[5] - e.rec.matrix[5]);
          if (!hides || e.covered) touched.add(e);
        }
      });
      // Text used as a mask (gradient headings) shows the same words again, and isn't in the editor's items.
      const masks = shows.filter((s) => s.ctx.mask).flatMap((s) => s.els.filter((e) => e.g).map((e) => letters(e.g.unicode))).join("");
      if (masks && lines.some((l) => masks.includes(l.map((e) => letters(e.g.unicode)).join("")))) throw new UnsafePage("masked-text");

      const jobs = planSpokenText(doc, touched, changes.map((c) => c.item.text));
      const results = lines.map((line, i) => {
        const { item, text: wanted, hides } = changes[i], oldCodes = line.map((e) => e.code);
        const plan = hides ? { removed: line.filter((e) => e.covered), added: "" }
          : wanted?.trim() ? planLine(line, item.text, wanted, shows) : { removed: line, added: "" };
        for (const e of plan.removed) removed.add(e);
        if (plan.insert) inserts.set(plan.insert.at.rec, [...(inserts.get(plan.insert.at.rec) || []), plan.insert]);
        const { added, reason, missing } = plan;
        return { drawn: !reason, oldCodes, ...(reason ? { reason, missing } : { added }) };
      });

      const edits = [...new Set([...removed].map((e) => e.rec))].map((rec) => [rec, rewriteShow(rec, removed, inserts.get(rec))]);
      const expected = shows.flatMap((s) => s.els.filter((e) => e.g && !removed.has(e) && isInk(e)).map(trace));
      for (const job of jobs) job();
      for (const [rec, t] of edits) rec.ctx.edits.push({ s: rec.op.s, e: rec.op.e, text: t });
      const unsure = writeBack(doc, page, ctxs);
      return { ok: true, results, expected, unsure };
    }),
  };
}

/**
 * Replace or delete lines of text on one page. All or nothing: if any line can't be handled safely, the
 * document is left untouched and `ok` is false.
 *
 * @param {object} o
 * @param {import("pdf-lib").PDFDocument} o.doc
 * @param {import("pdf-lib").PDFPage} o.page
 * @param {any} o.pdfjsPage  the same, unedited page in PDF.js, opened with the options extractPdf uses
 * @param {any} o.pdfjs  the PDF.js module
 * @param {{item:{text:string,x:number,y:number,size:number,tw:number}, text:string|null, invisible?:boolean, hides?:(x:number, y:number)=>boolean}[]} o.changes
 *   `item`: a line exactly as extractPdf returned it. `text`: the new text, or null to delete the line.
 *   `invisible`: the line may be invisible (a scan's recognised words). `hides`: delete only the letters whose middle
 *   (in page units) it returns true for.
 * @returns {Promise<{ok:boolean, reason?:string, detail?:string, results?:{drawn:boolean, added?:string, reason?:string, missing?:string[], oldCodes:Uint8Array[]}[], expected?:any[]}>}
 *   `results[i].drawn` false: the old text is gone but the font can't draw the new text; the caller must.
 *   `oldCodes`: the line's old character codes, to search the saved file for.
 */
export async function editPageText({ doc, page, pdfjsPage, pdfjs, changes }) {
  if (!changes.length) return { ok: true, results: [], expected: [] };
  try {
    return (await openPageText({ doc, page, pdfjsPage, pdfjs })).edit(changes);
  } catch (e) {
    if (e instanceof UnsafePage) return { ok: false, reason: e.reason, detail: e.message };
    throw e;
  }
}

/**
 * Second check, on the saved file: every character that wasn't edited is still there, in place, and the only
 * other ones are the new text. `result` is what editPageText returned; the rest is the saved file. Text inside the
 * form called `skip` is the exporter's own and isn't counted.
 */
export async function verifyPageText({ doc, page, pdfjsPage, pdfjs, result: { expected, results }, skip = null }) {
  const added = results.map((r) => r.added ?? "");
  try {
    const { shows } = await readPage(doc, page, pdfjsPage, pdfjs);
    const ours = (c) => !!c && ((skip && c.name === skip) || ours(c.parent));
    const now = shows.filter((s) => !ours(s.ctx)).flatMap((s) => s.els.filter((e) => e.g && isInk(e)).map(trace));
    const extra = [];
    let i = 0;
    for (const g of now) {
      const e = expected[i];
      if (e && e.code === g.code && e.u === g.u && Math.abs(e.x - g.x) < 0.1 && Math.abs(e.y - g.y) < 0.1) i++;
      else extra.push(letters(g.u));
    }
    const sorted = (a) => a.sort().join("\n");
    return i === expected.length && extra.join("").length === letters(added.join("")).length
      && sorted([...extra.join("")]) === sorted([...letters(added.join(""))]);
  } catch (e) {
    if (e instanceof UnsafePage) return false;
    throw e;
  }
}

/** How many saved states a page's own content leaves open (`open`) or closes too often (`extra`). Null: it can't be read. */
export function stateBalance(doc, page) {
  let depth = 0, low = 0;
  try {
    for (const { op } of parseContent(pageBytes(doc, page))) {
      if (op === "q") depth++;
      else if (op === "Q") low = Math.min(low, --depth);
    }
  } catch { return null; }
  return { open: depth - low, extra: -low };
}

/**
 * A copy of a form without its text, and without the copies of it for screen readers (`null` if it can't be read).
 * @param {any} doc @param {any} form
 * @param {{ made: Map<any, any>, left: number }} [state] forms already copied, and how many bytes may still be read: forms can
 *   use each other so often that following every path would never end. Share it between calls.
 * @returns {any}
 */
export function withoutText(doc, form, state = { made: new Map(), left: 3e7 }, depth = 0) {
  if (!(form instanceof PDFStream) || depth > MAX_FORM_DEPTH || state.left <= 0) return null;
  if (state.made.has(form)) return state.made.get(form);
  state.made.set(form, null); // a form that draws itself
  try {
    const { context } = doc, bytes = decode(form), dict = {};
    state.left -= bytes.length;
    for (const [k, v] of form.dict.entries()) if (!["Length", "Filter", "DecodeParms", "PieceInfo", "StructParent", "StructParents"].includes(k.decodeText())) dict[k.decodeText()] = v;
    const res = form.dict.lookup(N("Resources")), xobjects = sub(res, "XObject"), properties = sub(res, "Properties"), own = xobjects || properties ? res.clone(context) : null;
    if (own) dict.Resources = own;
    if (properties) { // only what turns layers on and off is still used
      const layers = properties.clone(context);
      for (const [k, v] of properties.entries()) { const d = context.lookup(v); if (!(d instanceof PDFDict) || ![N("OCG"), N("OCMD")].includes(d.lookup(N("Type")))) layers.delete(k); }
      own.set(N("Properties"), layers);
    }
    if (xobjects) {
      const list = xobjects.clone(context);
      for (const [k, v] of xobjects.entries()) {
        const x = context.lookup(v);
        if (!(x instanceof PDFStream) || x.dict.lookup(N("Subtype")) !== N("Form")) continue;
        const copy = withoutText(doc, x, state, depth + 1);
        if (copy) list.set(k, copy); else list.delete(k);
      }
      own.set(N("XObject"), list);
    }
    const cuts = [];
    for (const { op, args, s, e } of parseContent(bytes)) {
      if (["Tj", "TJ", "'", '"', "DP"].includes(op)) cuts.push({ s, e, text: "" });
      else if (op === "BDC" && !(args[0]?.v === "OC" && args[1]?.k === "name")) cuts.push({ s, e, text: "/Span BMC" });
    }
    const copy = context.register(context.flateStream(splice(bytes, cuts), { Type: "XObject", Subtype: "Form", ...dict }));
    state.made.set(form, copy);
    return copy;
  } catch { return null; }
}
