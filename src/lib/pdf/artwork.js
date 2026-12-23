// Is there a picture or a drawing under the eraser? Text there is taken out of the file, but pictures and drawings are only
// covered, so the user has to be told. Boxes, rules and table borders say nothing by themselves and don't count. What does:
// pictures, colour gradients, curved or slanted lines (logos, signatures, outlined letters), and many small blocks together
// (QR codes, barcodes).
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFStream, decodePDFRawStream } from "pdf-lib";
import { parseContent } from "./contentStream.js";

const N = (s) => PDFName.of(s);
const ALL = [-Infinity, -Infinity, Infinity, Infinity], IDENTITY = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const boxOf = (m, [x1, y1, x2, y2]) => {
  if (![x1, y1, x2, y2].every(Number.isFinite)) return ALL;
  const xs = [], ys = [];
  for (const [x, y] of [[x1, y1], [x2, y1], [x1, y2], [x2, y2]]) { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const cut = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const touch = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const grow = (b, d) => [b[0] - d, b[1] - d, b[2] + d, b[3] + d];
const NEAR = 40; // points around the eraser that are looked at to recognise a pattern of small blocks
const MAX_MARKS = 200_000;
const FAR = 1e6; // no page reaches this far, and much further out adding 1 to a number no longer changes it

/** Does a straight line pass through the box? */
function crosses([x0, y0, x1, y1], b) {
  let from = 0, to = 1;
  for (const [d, lo, hi] of [[x1 - x0, b[0] - x0, b[2] - x0], [y1 - y0, b[1] - y0, b[3] - y0]]) {
    if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) return false; continue; }
    const p = lo / d, q = hi / d;
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
  }
  return from <= to;
}

/** Looks at what is painted, piece by piece, all in the page's units. `found` once something is under one of the boxes. */
class Finder {
  /** @param {number[][]} targets */
  constructor(targets) { this.targets = targets; this.near = targets.map((t) => grow(t, NEAR)); this.marks = []; this.found = false; }

  hit(box) { if (this.targets.some((t) => touch(t, box))) this.found = true; }

  /**
   * @param {ArrayLike<number>} d 0 x y: move, 1 x y: line, 2 and three points: curve, 3 and two points: curve, 4: close
   * @param {{ m: number[], clip: number[] }} at @param {boolean} filled @param {number} width of a line, in the path's units
   */
  path(d, { m, clip }, filled, width) {
    const w = filled ? 0 : (width * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))) / 2, targets = this.targets.map((t) => cut(t, grow(clip, 0.01))).filter((t) => t[0] < t[2] && t[1] < t[3]);
    const wide = targets.map((t) => grow(t, w)), near = this.near.map((t) => cut(t, clip)), parts = [];
    let part = null, x0 = 0, y0 = 0, art = false;
    const start = () => { part = { from: [x0, y0], box: [x0, y0, x0, y0], lines: 0, slanted: false, hit: false, curves: [], edges: [] }; parts.push(part); };
    const reach = (x, y) => { const b = part.box; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
    const line = (x, y) => {
      if (!part) start();
      const dx = Math.abs(x - x0), dy = Math.abs(y - y0), low = Math.min(dx, dy);
      if (dx + dy < 1e-6) return;
      part.lines++;
      const slanted = low > 0.05 && low > 0.02 * Math.max(dx, dy);
      if (slanted) part.slanted = true;
      if (wide.some((t) => crosses([x0, y0, x, y], t))) { part.hit = true; if (slanted) art = true; }
      if (!filled) part.edges.push([Math.min(x0, x) - w, Math.min(y0, y) - w, Math.max(x0, x) + w, Math.max(y0, y) + w]);
      reach(x, y);
      x0 = x; y0 = y;
    };
    for (let i = 0; i < d.length && !art;) {
      const op = d[i++], count = [1, 1, 3, 2, 0][op];
      if (count === undefined) { this.hit(clip); return; } // not a path as we know it
      const pts = [];
      for (let k = 0; k < count; k++, i += 2) pts.push(m[0] * d[i] + m[2] * d[i + 1] + m[4], m[1] * d[i] + m[3] * d[i + 1] + m[5]);
      if (op === 0) { [x0, y0] = pts; part = null; continue; }
      if (op === 1) { line(pts[0], pts[1]); continue; }
      if (op === 4) { if (part) { line(...part.from); part = null; } continue; }
      if (!part) start();
      const xs = [x0], ys = [y0];
      for (let k = 0; k < pts.length; k += 2) { xs.push(pts[k]); ys.push(pts[k + 1]); reach(pts[k], pts[k + 1]); }
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      part.curves.push([x0, y0, pts.at(-2), pts.at(-1), wide.some((t) => touch(t, box))]);
      [x0, y0] = pts.slice(-2);
    }
    if (art || (parts.some((p) => p.curves.some((c) => c[4])) && !this.rounded(parts))) { this.found = true; return; }
    for (const p of parts) {
      if (p.slanted || p.curves.length) continue;
      if (filled && p.lines > 12) { if (p.hit) { this.found = true; return; } continue; } // blocks joined into one outline
      for (const b of filled ? [p.box] : p.edges) if (this.marks.length < MAX_MARKS && near.some((t) => touch(t, grow(b, 0.01)))) { const mark = cut(b, clip); if (mark.every((v) => Math.abs(v) <= FAR)) this.marks.push(mark); }
    }
  }

  /** One box with round corners, or two that make a frame: every curve goes from one side of the box to the next. */
  rounded(parts) {
    const small = (b) => Math.min(b[2] - b[0], b[3] - b[1]);
    if (parts.length > 2 || (parts.length === 2 && parts.some((p) => small(p.box) < 24))) return false;
    return parts.every((p) => {
      const b = p.box, e = 0.02 * Math.max(b[2] - b[0], b[3] - b[1]) + 0.01, side = (x, y) => [Math.min(Math.abs(x - b[0]), Math.abs(x - b[2])) < e, Math.min(Math.abs(y - b[1]), Math.abs(y - b[3])) < e];
      return !p.slanted && p.curves.length <= 8 && (p.curves.length > 3 || p.lines > 1) && p.curves.every(([ax, ay, bx, by]) => { const [s, t] = [side(ax, ay), side(bx, by)]; return (s[0] && t[1]) || (s[1] && t[0]); });
    });
  }

  /** After everything was looked at: do small blocks under the eraser belong to a code? */
  done() {
    if (this.found || this.marks.length < 6) return this.found;
    const touched = (list) => list.some((b) => this.targets.some((t) => touch(t, grow(b, 0.01))));
    const cells = (size, marks) => {
      const out = new Map();
      for (const b of marks) {
        for (let i = Math.floor(b[0] / size); i <= Math.floor(b[2] / size); i++) {
          for (let j = Math.floor(b[1] / size); j <= Math.floor(b[3] / size); j++) { const k = `${i} ${j}`; if (!out.has(k)) out.set(k, []); out.get(k).push(b); }
        }
      }
      return [...out.values()].filter(touched);
    };
    /** Along lines through the middle of the blocks: how many separate blocks are crossed, and how long are they across? */
    const runs = (list, a) => {
      const seen = new Set(), out = [];
      for (const b of list) {
        const at = (b[1 - a] + b[3 - a]) / 2, key = Math.round(at / 0.8);
        if (seen.has(key) || seen.size > 60) continue;
        seen.add(key);
        const on = list.filter((x) => x[1 - a] <= at && x[3 - a] >= at).sort((x, y) => x[a] - y[a]);
        let count = 0, end = -Infinity;
        for (const x of on) { if (x[a] > end + 0.1) count++; end = Math.max(end, x[a + 2]); }
        out.push({ count, long: on.reduce((t, x) => Math.min(t, x[3 - a] - x[1 - a]), Infinity) });
      }
      return out;
    };
    const small = (b) => Math.min(b[2] - b[0], b[3] - b[1]), large = (b) => Math.max(b[2] - b[0], b[3] - b[1]);
    const code = cells(36, this.marks.filter((b) => small(b) <= 12 && large(b) <= 200)).some((list) => {
      if (list.length < 6) return false;
      const [across, down] = [runs(list, 0), runs(list, 1)];
      const bars = (r) => r.some((x) => x.count >= 6 && x.long >= 5), rows = (r) => r.filter((x) => x.count >= 4).length >= 3;
      return bars(across) || bars(down) || (rows(across) && rows(down));
    });
    this.found = code || cells(100, this.marks.filter((b) => small(b) >= 3 && small(b) <= 14 && large(b) <= 60 && large(b) <= 8 * small(b))).some((list) => list.length >= 30);
    return this.found;
  }
}

/**
 * Is a picture or drawing on the page, as PDF.js reads it, under one of the boxes?
 * @param {{ fnArray: number[], argsArray: any[] }} list the page's operator list
 * @param {any} OPS @param {number[][]} targets in the page's units @param {Map<string, any>} fonts of the page, by PDF.js's name
 */
export function artUnder(list, OPS, targets, fonts = new Map()) {
  const finder = new Finder(targets), tiles = new Map();
  const pictures = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
  const many = new Set([OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat, OPS.paintImageMaskXObjectGroup, OPS.paintInlineImageXObjectGroup, OPS.shadingFill]);
  const plain = new Set([OPS.setFillRGBColor, OPS.setFillGray, OPS.setFillCMYKColor, OPS.setFillColor, OPS.setFillTransparent]);
  const filling = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke, OPS.rawFillPath]);
  const stroking = new Set([OPS.stroke, OPS.closeStroke]);
  /** Does a pattern's tile, or a letter made of drawings, hold anything but plain boxes? */
  const holdsArt = (ops) => {
    if (!tiles.has(ops)) {
      tiles.set(ops, false); // one that uses itself
      const inner = new Finder([ALL]);
      walk(ops, inner, true);
      tiles.set(ops, inner.done());
    }
    return tiles.get(ops);
  };
  function walk({ fnArray, argsArray }, out, inside) {
    const stack = [];
    let s = { m: IDENTITY, clip: ALL, width: 1, fill: null, font: null }, clips = false;
    for (let i = 0; i < fnArray.length && !out.found; i++) {
      const fn = fnArray[i], args = argsArray[i];
      if (fn === OPS.save || fn === OPS.beginGroup) stack.push(s);
      else if (fn === OPS.restore || fn === OPS.endGroup || fn === OPS.paintFormXObjectEnd) s = stack.pop() ?? s;
      else if (fn === OPS.transform) s = { ...s, m: mul(s.m, args) };
      else if (fn === OPS.setLineWidth) s = { ...s, width: args[0] };
      else if (fn === OPS.paintFormXObjectBegin) {
        stack.push(s);
        const m = args[0] ? mul(s.m, args[0]) : s.m;
        s = { ...s, m, clip: args[1] ? cut(s.clip, boxOf(m, args[1])) : s.clip };
      } else if (fn === OPS.clip || fn === OPS.eoClip) clips = true;
      else if (plain.has(fn)) s = { ...s, fill: null };
      else if (fn === OPS.setFillColorN) s = { ...s, fill: args[0] === "TilingPattern" ? args[2] : args[0] === "Shading" ? "shading" : null };
      else if (many.has(fn)) out.hit(s.clip);
      else if (pictures.has(fn)) { if (!(args[1] <= 1 && args[2] <= 1)) out.hit(cut(s.clip, boxOf(s.m, [0, 0, 1, 1]))); } // one pixel is a plain box
      else if (fn === OPS.setFont) s = { ...s, font: args[0] };
      else if (fn === OPS.showText) {
        // Letters are taken out with the text. That leaves drawn ones that stand for no text, and the ones in patterns.
        const drawn = fonts.get(s.font)?.charProcOperatorList;
        if (inside) out.hit(ALL);
        else if (drawn && args[0].some((g) => g?.operatorListId && !g.unicode?.trim() && drawn[g.operatorListId] && holdsArt(drawn[g.operatorListId]))) out.hit(s.clip);
      } else if (fn === OPS.constructPath) {
        const [op, [data], bounds] = args, fill = filling.has(op);
        if (bounds && (fill || stroking.has(op))) {
          const box = cut(boxOf(s.m, bounds), grow(s.clip, 0.01)), room = 0.01 + s.width * Math.hypot(s.m[0], s.m[1], s.m[2], s.m[3]);
          if (typeof data?.length !== "number") out.hit(box);
          else if (out.near.some((t) => touch(t, grow(box, room)))) {
            if (fill && s.fill && (s.fill === "shading" || holdsArt(s.fill))) out.hit(box);
            out.path(data, s, fill, s.width);
          }
        }
        if (clips) { clips = false; if (bounds) s = { ...s, clip: cut(s.clip, boxOf(s.m, bounds)) }; }
      }
    }
  }
  walk(list, finder, false);
  return finder.done();
}

const numbers = (a) => (a instanceof PDFArray ? a.asArray().map((_, i) => a.lookup(i)).map((v) => (v instanceof PDFNumber ? v.asNumber() : NaN)) : []);
const bytesOf = (form) => ("getUnencodedContents" in form ? form.getUnencodedContents() : decodePDFRawStream(form).decode());

/**
 * What a form, with the ones that it uses, paints besides text.
 * @returns {{ any: boolean, art: boolean }} art: a picture or a drawing. What can't be read counts as one
 */
export function formLook(form) {
  let any = false;
  const finder = new Finder([ALL]), seen = new Set();
  const walk = (f, base, res0) => {
    if (!(f instanceof PDFStream) || seen.has(f) || finder.found) return;
    seen.add(f);
    const own = numbers(f.dict.lookup(N("Matrix"))), res = f.dict.lookup(N("Resources")) ?? res0, stack = [];
    const xobject = (name) => { const d = res instanceof PDFDict ? res.lookup(N("XObject")) : null; return d instanceof PDFDict && name ? d.lookup(N(name)) : null; };
    let s = { m: own.length === 6 ? mul(base, own) : base, clip: ALL, width: 1, pattern: false }, d = [], at = [0, 0];
    const add = (k, ...p) => { d.push(k, ...p); if (p.length) at = p.slice(-2); };
    const paint = (fill) => { any ||= d.length > 0; if (fill && s.pattern && d.length) finder.found = true; finder.path(d, s, fill, s.width); d = []; };
    for (const { op, args } of parseContent(bytesOf(f))) {
      if (finder.found) return;
      const v = args.map((a) => a.v);
      switch (op) {
        case "q": stack.push(s); break;
        case "Q": s = stack.pop() ?? s; break;
        case "cm": s = { ...s, m: mul(s.m, v) }; break;
        case "w": s = { ...s, width: v[0] }; break;
        case "m": add(0, ...v); break;
        case "l": add(1, ...v); break;
        case "c": add(2, ...v); break;
        case "v": add(2, ...at, ...v); break;
        case "y": add(2, ...v, v[2], v[3]); break;
        case "h": add(4); break;
        case "re": { const [x, y, w, h] = v; d.push(0, x, y, 1, x + w, y, 1, x + w, y + h, 1, x, y + h, 4); at = [x, y]; break; }
        case "s": d.push(4); paint(false); break;
        case "S": paint(false); break;
        case "f": case "F": case "f*": case "B": case "B*": paint(true); break;
        case "b": case "b*": d.push(4); paint(true); break;
        case "n": d = []; break;
        case "scn": s = { ...s, pattern: args.at(-1)?.k === "name" }; break;
        case "sc": case "g": case "rg": case "k": case "cs": s = { ...s, pattern: false }; break;
        case "sh": case "BI": finder.found = true; break;
        case "Do": {
          const x = xobject(v.at(-1));
          if (x instanceof PDFStream && x.dict.lookup(N("Subtype")) === N("Image")) finder.found = true; else walk(x, s.m, res);
          break;
        }
      }
    }
  };
  try { walk(form, IDENTITY, null); const art = finder.done(); return { any: any || art, art }; } catch { return { any: true, art: true }; }
}
