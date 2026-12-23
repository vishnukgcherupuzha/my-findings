// Reads PDF content streams into operators with exact byte ranges, so that one operator can be replaced
// while every other byte stays as it was. Pure: no DOM, no PDF library.

const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([..."()<>[]{}/%"].map((c) => c.charCodeAt(0)));
const OPERATORS = "w J j M d ri i gs q Q cm m l c v y h re S s f F f* B B* b b* n W W* BT ET Tc Tw Tz TL Tf Tr Ts Td TD Tm T* Tj TJ ' \" d0 d1 CS cs SC SCN sc scn G g RG rg K k sh BI ID EI Do MP DP BMC BDC EMC BX EX".split(" ");
const KNOWN = new Set([...OPERATORS, "true", "false", "null"]);
// Every prefix of an operator, so run-together ones ("ETBT") split the way PDF.js splits them.
const PREFIX = new Set([...KNOWN].flatMap((o) => Array.from(o, (_, i) => o.slice(0, i + 1))));

const MAX_NESTING = 200, MAX_NUMBER = 400; // arrays in arrays, and characters in one number: real files stay far below

export class ContentError extends Error {}

const isRegular = (c) => c !== undefined && !WS.has(c) && !DELIM.has(c);
const hexVal = (c) => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);

/**
 * @typedef {{k:"num"|"str"|"name"|"arr"|"dict"|"word", v:any, s:number, e:number}} Arg  s/e: byte range
 * @typedef {{op:string, args:Arg[], s:number, e:number}} Op  s: start of the first operand
 * @param {Uint8Array} b
 * @returns {Op[]}
 */
export function parseContent(b) {
  const n = b.length;
  let i = 0;

  const skip = () => {
    for (; i < n; i++) {
      if (b[i] === 37) while (i < n && b[i] !== 10 && b[i] !== 13) i++; // % comment
      if (!WS.has(b[i])) break;
    }
  };

  function literal() {
    const out = [];
    let depth = 1;
    for (i++; i < n; i++) {
      let c = b[i];
      if (c === 40) depth++;
      else if (c === 41 && --depth === 0) { i++; return Uint8Array.from(out); }
      else if (c === 13) { if (b[i + 1] === 10) i++; c = 10; }
      else if (c === 92) {
        c = b[++i];
        if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let d = 0; d < 2 && b[i + 1] >= 48 && b[i + 1] <= 55; d++) v = v * 8 + b[++i] - 48;
          c = v & 255;
        } else if (c === 13) { if (b[i + 1] === 10) i++; continue; }
        else if (c === 10) continue;
        else c = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c] ?? c;
      }
      out.push(c);
    }
    throw new ContentError("unterminated string");
  }

  function hex() {
    const out = [];
    let hi = -1;
    for (i++; i < n; i++) {
      if (b[i] === 62) { i++; if (hi >= 0) out.push(hi * 16); return Uint8Array.from(out); }
      const v = hexVal(b[i]);
      if (v < 0) continue;
      if (hi < 0) hi = v; else { out.push(hi * 16 + v); hi = -1; }
    }
    throw new ContentError("unterminated hex string");
  }

  function name() {
    let s = "";
    for (i++; isRegular(b[i]); i++) {
      if (b[i] === 35 && hexVal(b[i + 1]) >= 0 && hexVal(b[i + 2]) >= 0) { s += String.fromCharCode(hexVal(b[i + 1]) * 16 + hexVal(b[i + 2])); i += 2; }
      else s += String.fromCharCode(b[i]);
    }
    return s;
  }

  /** One object or bare word. @returns {Arg|null} */
  function next(depth = 0) {
    if (depth > MAX_NESTING) throw new ContentError("nested too deeply");
    skip();
    if (i >= n) return null;
    const s = i, c = b[i];
    const done = (k, v) => ({ k, v, s, e: i });
    if (c === 40) return done("str", literal());
    if (c === 47) return done("name", name());
    if (c === 60 && b[i + 1] !== 60) return done("str", hex());
    if (c === 60 || c === 91) {
      const dict = c === 60, items = [];
      i += dict ? 2 : 1;
      for (;;) {
        skip();
        if (i >= n) throw new ContentError("unterminated array or dictionary");
        if (dict ? b[i] === 62 && b[i + 1] === 62 : b[i] === 93) { i += dict ? 2 : 1; break; }
        items.push(next(depth + 1));
      }
      return done(dict ? "dict" : "arr", items);
    }
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
      const start = i;
      while (b[i] === 43 || b[i] === 45) i++;
      const digits = i;
      while ((b[i] >= 48 && b[i] <= 57) || b[i] === 46) i++;
      if (i - digits > MAX_NUMBER) throw new ContentError("impossible number");
      const t = String.fromCharCode(...b.subarray(digits, i));
      while (b[i] === 45) while ((b[i] >= 48 && b[i] <= 57) || b[i] === 45) i++; // "12-34" reads as 12
      return done("num", (b[start] === 45 ? -1 : 1) * (parseFloat(t) || 0));
    }
    if (!isRegular(c)) throw new ContentError(`unexpected byte ${c}`);
    let w = "";
    while (isRegular(b[i])) {
      const longer = w + String.fromCharCode(b[i]);
      if (KNOWN.has(w) && !PREFIX.has(longer)) break;
      w = longer;
      i++;
    }
    return done("word", w);
  }

  function inlineImage() {
    const dict = {};
    for (;;) {
      const key = next();
      if (!key) throw new ContentError("unterminated inline image");
      if (key.k === "word" && key.v === "ID") break;
      dict[key.v] = next();
    }
    i++; // the single whitespace byte after ID
    const get = (...ks) => ks.map((k) => dict[k]).find(Boolean);
    const cs = get("CS", "ColorSpace"), mask = get("IM", "ImageMask")?.v === "true";
    const comps = mask ? 1 : { G: 1, DeviceGray: 1, RGB: 3, DeviceRGB: 3, CMYK: 4, DeviceCMYK: 4 }[cs?.v];
    if (!get("F", "Filter") && comps) {
      const bits = mask ? 1 : get("BPC", "BitsPerComponent")?.v ?? 8, w = get("W", "Width")?.v, h = get("H", "Height")?.v;
      const size = [w, h, bits].every((v) => Number.isSafeInteger(v) && v >= 0) ? Math.ceil((w * comps * bits) / 8) * h : NaN;
      if (!(size <= n - i)) throw new ContentError("inline image with an impossible size");
      i += size;
    }
    for (; i < n; i++) {
      if (b[i] !== 69 || b[i + 1] !== 73 || isRegular(b[i + 2]) || !WS.has(b[i - 1])) continue;
      // "EI" can occur inside image data: what follows must look like text.
      if (b.subarray(i + 2, i + 17).every((c) => (c >= 32 && c < 127) || WS.has(c))) { i += 2; return; }
    }
    throw new ContentError("unterminated inline image");
  }

  const ops = [];
  let args = [];
  for (;;) {
    const from = i, t = next();
    if (!t) break;
    if (i <= from) throw new ContentError("no progress"); // never read the same bytes twice
    if (t.k !== "word" || t.v === "true" || t.v === "false" || t.v === "null") { args.push(t); continue; }
    if (t.v === "BI") inlineImage();
    ops.push({ op: t.v, args, s: args[0]?.s ?? t.s, e: i });
    args = [];
  }
  return ops;
}

const latin = new TextEncoder();

/** Replace byte ranges. Everything between them is copied verbatim. @param {{s:number,e:number,text:string}[]} edits */
export function splice(bytes, edits) {
  const parts = [];
  let at = 0;
  for (const { s, e, text } of [...edits].sort((a, b) => a.s - b.s)) {
    if (s < at) throw new ContentError("overlapping edits");
    parts.push(bytes.subarray(at, s), latin.encode(` ${text} `));
    at = e;
  }
  parts.push(bytes.subarray(at));
  const out = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
