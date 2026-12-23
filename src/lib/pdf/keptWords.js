// Words the user removed from the pages can live on in places the editor doesn't show: bookmarks, the document's details,
// comments, link addresses, attached files. This finds them, so that the user can be told.
//
// Words are compared one by one, not line by line: "Dear Jane Doe," is on the page, "Letter to Jane Doe" in the title.
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFRef, PDFStream, PDFString, decodePDFRawStream } from "pdf-lib";

const N = (s) => PDFName.of(s);

/* ---------- words ---------- */

// Say nothing about whom or what a document is about. Never worth a warning on their own.
const COMMON = new Set(`a about after all also am an and any are as at be been before but by can could dear did do does each for from had has have he her here
his how i if in into is it its may me more mr mrs ms my new no not now of on one only or other our out over please page she should so some such than that the
their them then there these they this those to two under up us was we were what when where which who will with would yes you your
com www http https mailto org net
au aux avec ce ces dans de des du elle en est et il la le les leur ne nous ou par pas pour qui sa se ses son sur un une vous
al como con del el ella es esta las lo los o para pero por que si sin su sus y
am auf aus bei das dem den der die ein eine einer einen er es für ich im ist mit nicht oder sich sie sind und uns von vor war wie wir zu zum zur
da do dos das e em na no nas nos não os ao com uma che di gli nel non per sono het een van voor met niet op te aan`.split(/\s+/));
// Written without spaces between the words: compared in overlapping pairs of characters.
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const HAN = /^\p{Script=Han}+$/u;

// Long, but in every second document. (Other words of seven letters or more count alone.)
const COMMON_LONG = new Set(`according account address against already although another because between company contact contract contents control current customer
date december details different document documents during english example february following general however important include included includes including information
january language manager message minutes month months monthly november number numbers october original payment payments perhaps please possible present previous
problem product products program project provide provided question questions reading received reference related report reports required result results section
september service services several signature special standard started subject summary support system systems therefore through together towards version website
whether without working written yourself chapter appendix introduction overview figure annual invoice agreement available business`.split(/\s+/));

/** Compatible forms and accents made equal ("Zo\u00eb" is "Zoe"), invisible characters gone. */
const plain = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f\u00ad\u200b-\u200d\u2060\ufeff]/g, "").normalize("NFC");

/** @returns {{ w: string, raw: string, glued?: boolean }[]} glued: only an apostrophe or hyphen before it, as in O'Brien */
function tokens(s) {
  const out = [], text = plain(s);
  let end = -1;
  for (const { 0: raw, index } of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const glued = index === end + 1 && /['\u2019\u02bc-]/.test(text[end]);
    end = index + raw.length;
    const chars = DENSE.test(raw) ? Array.from(raw) : [];
    if (chars.length > 2) for (let i = 0; i + 1 < chars.length; i++) out.push({ w: chars[i] + chars[i + 1], raw: chars[i] + chars[i + 1] });
    else out.push({ w: raw.toLowerCase(), raw, glued });
  }
  return out;
}
const pairKey = (a, b) => `${a} ${b}`;

/** Does this word say something by itself? `few`: it was one of only a few that were removed there. */
function telling({ w, raw }, few) {
  if (COMMON.has(w)) return false;
  if (/^\p{N}+$/u.test(w)) return w.length > (few ? 2 : 3);
  if (/\p{N}/u.test(w)) return w.length > 2;
  if (DENSE.test(w)) return few || HAN.test(w);
  if (raw.length < 2) return false;
  if (raw[0].toLowerCase() === raw[0].toUpperCase()) return few || w.length > 3; // a script without capitals
  return raw[0] !== raw[0].toLowerCase() || (few && w.length > 2);
}

/* Numbers and codes are written with and without gaps: +44 7700 900123, tel:+447700900123, DE89 3704 0044. */
const MIN = 7; // characters from which one number may be a part of the other; shorter ones, from 5 digits, have to be equal
const bare = (s) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const unzero = (s) => s.replace(/^0+/, ""); // 07700 900123 is +44 7700 900123
/**
 * The numbers and codes in a text, without their gaps. `parts`: also the longer pieces of each, as other numbers can stand next to it.
 * @returns {string[]}
 */
function codes(s, parts) {
  const text = plain(s), out = new Set();
  for (const [pattern, isCode] of /** @type {[RegExp, boolean][]} */ ([[/\d+(?:[\s.,()/+-]{1,3}\d+)*/g, false], [/[A-Z\d]+(?:[\s./-]{1,2}[A-Z\d]+)*/g, true]])) {
    for (const [run] of text.matchAll(pattern)) {
      const groups = (run.match(/[A-Z\d]+/g) ?? []).slice(0, 200), all = groups.reduce((t, g) => t + g.length, 0);
      for (let i = 0; i < groups.length; i++) {
        let joined = "";
        for (let j = i; j < groups.length && j < i + 12 && joined.length < 40; j++) {
          joined += groups[j];
          if (!parts && i !== j && !(i === 0 && j === groups.length - 1)) continue;
          if (i !== j && joined.length * 2 <= all) continue;
          const digits = joined.replace(/\D/g, "").length;
          if (isCode ? digits >= 3 && digits < joined.length && joined.length >= MIN : digits >= 5) out.add(isCode ? joined.toLowerCase() : unzero(joined));
        }
      }
    }
  }
  return [...out].filter((c) => c.length >= 5);
}
/** Finds which of many strings are in a text, in one pass. */
class Within {
  constructor(list) { this.by = new Map(); for (const c of list) { const k = c.slice(0, 5); if (!this.by.has(k)) this.by.set(k, []); this.by.get(k).push(c); } }
  in(text) { for (let i = 0; this.by.size && i + 5 <= text.length; i++) if (this.by.get(text.slice(i, i + 5))?.some((c) => text.startsWith(c, i))) return true; return false; }
}

/* Addresses count as a whole, or by the name before the @: "example" in jane@example.com says nothing by itself. */
const ADDRESS = /(?:([\p{L}\p{N}._%+-]{1,64})@|:\/\/(?:www\.)?|\bwww\.)((?:[\p{L}\p{N}-]+\.)+\p{L}{2,24})/gu;
/** @returns {{ rest: string, found: string[] }} the text without the hosts, and the addresses in it */
function addresses(s) {
  const found = [];
  return { rest: plain(s).replace(ADDRESS, (_, name, host) => { found.push((name ? `${name}@${host}` : host).toLowerCase()); return ` ${name ?? ""} `; }), found };
}
/** Without the dots and @ signs at both ends. Not a pattern: on a long row of dots that takes minutes. */
function trimmed(s) {
  let from = 0, to = s.length;
  while (from < to && (s[from] === "." || s[from] === "@")) from++;
  while (to > from && (s[to - 1] === "." || s[to - 1] === "@")) to--;
  return s.slice(from, to);
}
/** Everything in a text that could be a web or email address, in small letters. */
const dotted = (s) => (plain(s).toLowerCase().match(/[\p{L}\p{N}._%+@-]+/gu) ?? []).filter((x) => x.includes(".")).map(trimmed);
const isAt = (x, address) => x === address || x.endsWith(`.${address}`);

/**
 * What was removed and can't be seen in the result any more.
 * @param {{ text: string, piece?: string, page?: boolean }[]} removed lines that are gone or changed; `piece`: the part of the
 *   line that is gone; `page`: it went with its whole page, so nobody picked these very words
 * @param {string[]} visible the text that is still on the pages
 * @returns {((s: string, long?: boolean) => boolean)|null} does a text hold any of it? Null when there is nothing to look for.
 *   `long`: a long text, in which one ordinary word proves nothing
 */
export function removedWords(removed, visible) {
  const seen = new Set(), pairs = new Set(), lost = new Set(), weak = new Set(), numbers = new Set(), whole = new Set(), places = new Set(), shown = new Set();
  for (const s of visible) {
    tokens(s).forEach(({ w }, i, all) => { seen.add(w); if (i) { seen.add(pairKey(all[i - 1].w, w)); seen.add(all[i - 1].w + w); } });
    for (const c of codes(s, true)) seen.add(c);
    for (const a of dotted(s)) shown.add(a);
  }
  for (const { text, piece = text, page } of removed) {
    const part = tokens(addresses(piece).rest), { rest, found } = addresses(text), few = (!page && part.length < 4) || /@|:\/\/|www\./.test(piece);
    for (const t of part) {
      if (seen.has(t.w)) continue;
      if (telling(t, few)) lost.add(t.w); else if (/^\p{L}{7,}$/u.test(t.w) && !DENSE.test(t.w) && !COMMON_LONG.has(t.w)) weak.add(t.w);
    }
    for (const a of found) if (![...shown].some((x) => isAt(x, a))) places.add(a);
    for (const c of codes(text, true)) if (!seen.has(c)) numbers.add(c);
    for (const c of codes(text, false)) if (!seen.has(c) && c.length >= MIN) whole.add(c);
    tokens(rest).forEach(({ w, glued }, i, all) => {
      const before = all[i - 1]?.w;
      if (glued && w.length + before.length > 3 && !seen.has(before + w)) lost.add(before + w); // O'Brien, obrien
      if (!i || COMMON.has(w) || COMMON.has(before) || seen.has(pairKey(before, w)) || (w.length < 2 && before.length < 2)) return;
      pairs.add(pairKey(before, w));
      if (w.length + before.length >= 5 && !seen.has(before + w)) lost.add(before + w); // "janedoe"
    });
  }
  if (!lost.size && !pairs.size && !weak.size && !numbers.size && !places.size) return null;
  const parts = new Within([...numbers].filter((c) => c.length >= MIN)), all = [...whole].join(" ");
  return (s, long = false) => {
    let last = "";
    if (tokens(s).some(({ w }) => { const hit = lost.has(w) || pairs.has(pairKey(last, w)) || (last && last.length + w.length > 3 && lost.has(last + w)) || (!long && weak.has(w)); last = w; return hit; })) return true;
    if (places.size && dotted(s).some((x) => [...places].some((a) => isAt(x, a)))) return true;
    if (!numbers.size || !/\d/.test(s)) return false;
    return codes(s, true).some((c) => numbers.has(c)) || parts.in(bare(s)) || codes(s, false).some((c) => c.length >= MIN && all.includes(c));
  };
}

/** The part of `before` that is no longer in `after`: both ends that are the same are left out. */
export function lostPiece(before, after) {
  const a = before.trim().split(/\s+/), b = after.trim().split(/\s+/);
  let from = 0, to = 0;
  while (from < a.length && from < b.length && a[from] === b[from]) from++;
  while (to < a.length - from && to < b.length - from && a.at(-1 - to) === b.at(-1 - to)) to++;
  return a.slice(from, a.length - to).join(" ");
}

/* ---------- XMP: the details kept as XML. Read by hand, once through, so that a broken file can't make it slow ---------- */

/** Unpacked, but no further than `max`: a small file can hold gigabytes. */
const bytesOf = (stream, max) => /** @type {any} */ (decodePDFRawStream(/** @type {any} */ (stream))).getBytes(max + 1);
const MAX_XMP = 2e7;
const isXmp = (o) => o instanceof PDFStream && (o.dict.lookup(N("Type")) === N("Metadata") || o.dict.lookup(N("Subtype")) === N("XML"));
/** Its text; null when it is far too long to be real. */
export function xmpOf(stream) {
  if (!(stream instanceof PDFStream)) return "";
  try {
    const b = bytesOf(stream, MAX_XMP);
    if (b.length > MAX_XMP) return null;
    const wide = b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 60 && b[1] === 0) ? "utf-16le" : b[0] === 0 && b[1] === 60 ? "utf-16be" : "utf-8";
    return new TextDecoder(wide).decode(b);
  } catch { return ""; }
}

/**
 * Cut an element out of XMP, wherever it is, and put `instead` in its place.
 * @returns {{ rest: string, cut: string[] }|null} null when the XML is broken there
 */
export function cutElement(s, name, instead = "") {
  const parts = [], cut = [];
  if (s === null) return null;
  let at = 0;
  for (let i = s.indexOf(name); i >= 0; i = s.indexOf(name, Math.max(i + name.length, at))) {
    if (i < at || !/[\s/>]/.test(s[i + name.length] ?? "")) continue;
    let from = i - 1;
    while (i - from < 40 && /[\w.:-]/.test(s[from] ?? "")) from--;
    if (s[from] !== "<") continue;
    const tag = s.slice(from + 1, i + name.length), open = s.indexOf(">", i);
    const close = open < 0 || s[open - 1] === "/" ? open : s.indexOf(`</${tag}>`, open);
    if (close < 0) return null;
    const end = close === open ? open + 1 : close + tag.length + 3;
    parts.push(s.slice(at, from), instead);
    cut.push(s.slice(from, end));
    at = end;
  }
  return { rest: parts.join("") + s.slice(at), cut };
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (s) => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (all, hex, dec, word) => {
  if (word) return ENTITIES[word.toLowerCase()];
  const code = hex ? parseInt(hex, 16) : +dec;
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
});
/** The texts and attribute values of an XML document, without its tag names and namespaces. */
function xmlTexts(s) {
  const out = [];
  for (let i = 0; i < s.length;) {
    const open = s.indexOf("<", i), text = s.slice(i, open < 0 ? undefined : open);
    if (text.trim()) out.push(unescape(text));
    if (open < 0) break;
    const close = s.indexOf(">", open), tag = s.slice(open + 1, close < 0 ? undefined : close);
    for (let q = 0, from = 0; q < tag.length; q++) {
      if (tag[q] !== '"' && tag[q] !== "'") continue;
      const end = tag.indexOf(tag[q], q + 1);
      if (end < 0) break;
      if (!/xmlns|xmptk|rdf:about|xml:lang|CreatorTool|Producer|softwareAgent/.test(tag.slice(from, q))) out.push(unescape(tag.slice(q + 1, end)));
      q = end; from = end + 1;
    }
    if (close < 0) break;
    i = close + 1;
  }
  return out;
}

/* ---------- the rest of the file ---------- */

/** The text of a PDF string; null for anything else. */
function textOf(v) {
  if (!(v instanceof PDFString || v instanceof PDFHexString)) return null;
  try {
    const b = v.asBytes();
    return b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? new TextDecoder().decode(b) : v.decodeText();
  } catch { return ""; }
}
// Dates and identifiers: their digits would match the numbers people delete.
const isStamp = (s) => /^(D:\d{4,14}|\d{4}-\d\d(-\d\d)?)([T ][\d:.]+)?([Z+-][\d:'Z]*)?$/.test(s.trim()) || /^(uuid|xmp\.[a-z]+|adobe):\S+$/i.test(s.trim());
const MARKUP = new Set("Text FreeText Line Square Circle Polygon PolyLine Highlight Underline Squiggly StrikeOut Stamp Caret Ink Popup FileAttachment Sound Movie Redact Screen Watermark 3D RichMedia".split(" "));
const SPOKEN = new Set(["T", "Alt", "ActualText", "E"]);
// Strings that only the software reads.
const TECHNICAL = new Set("Producer Creator DA DS ID Registry Ordering CharSet FontFamily Panose Lang NM CreationDate ModDate M LastModified Trapped CheckSum OutputCondition OutputConditionIdentifier RegistryName".split(" "));
const MAX_ATTACHED = 5e6;

/** Where the string under `key` of dictionary `d` belongs. */
function kindOf(d, key, info) {
  if (d === info) return key === "Title" ? "title" : "details";
  const type = d.lookup(N("Subtype"))?.decodeText?.();
  if (key === "URI" || key === "Dest") return "links";
  if (type === "Link") return "links";
  if (MARKUP.has(type) && d.has(N("Rect"))) return "comments";
  if (type === "Widget" || d.has(N("FT")) || (d.has(N("T")) && d.has(N("Kids")))) return "form fields";
  if (key === "Title") return "bookmarks";
  if (SPOKEN.has(key) && (d.has(N("S")) || d.has(N("K")) || d.has(N("MCID")) || key === "ActualText")) return "screen reader text";
  if (d.has(N("EF"))) return "attached files";
  if (key === "Names") { // the list that names the attached files, or one of the document's other lists
    const list = d.lookup(N("Names")), first = list instanceof PDFArray && list.size() > 1 ? list.lookup(1) : null;
    if (first instanceof PDFDict && first.has(N("EF"))) return "attached files";
  }
  if (d.has(N("Parent")) && key === "V") return "form fields";
  return "details";
}

/** An attached file: can words be looked up in it, and are they there? What can't be read may hold them. */
function attached(stream, holds) {
  try {
    const b = bytesOf(stream, MAX_ATTACHED);
    if (b.length > MAX_ATTACHED || b.includes(0)) return true;
    return holds(unescape(new TextDecoder("utf-8", { fatal: true }).decode(b)), true);
  } catch { return true; }
}

export const KINDS = ["bookmarks", "title", "details", "comments", "form fields", "links", "screen reader text", "attached files"];

/** Address with its %20s undone. */
export const readable = (url) => { try { return decodeURIComponent(url); } catch { return url; } };

/**
 * Which kinds of hidden places still hold removed words. Call it on the finished document, after `pruneObjects`.
 * @param {import("pdf-lib").PDFDocument} doc @param {(s: string) => boolean} holds see removedWords
 * @param {boolean} renamed the user has just chosen the title
 */
export function keptWords(doc, holds, renamed) {
  const { context } = doc, info = context.lookup(context.trailerInfo.Info), found = new Set(), seen = new Set(), files = new Set();
  const tell = (kind, s) => { if (!found.has(kind) && !(renamed && kind === "title") && !isStamp(s) && holds(kind === "links" ? readable(s) : s)) found.add(kind); };
  const todo = context.enumerateIndirectObjects().map(([, o]) => /** @type {any[]} */ ([o, null, ""]));
  while (todo.length) {
    const [o, owner, key] = todo.pop();
    const s = textOf(o);
    if (s !== null) { if (owner && !TECHNICAL.has(key)) tell(kindOf(owner, key, info), s); continue; }
    if (o instanceof PDFStream) {
      if (isXmp(o)) {
        // The names of the programs that made the file aren't the user's words.
        const xmp = ["CreatorTool", "Producer", "softwareAgent"].reduce((t, k) => cutElement(t, k)?.rest ?? t, xmpOf(o) ?? ""), titles = cutElement(xmp, "dc:title");
        for (const t of titles?.cut ?? []) for (const x of xmlTexts(t)) tell("title", x);
        for (const x of xmlTexts(titles?.rest ?? xmp)) tell("details", x);
      }
      todo.push([o.dict, null, ""]);
      continue;
    }
    if (!(o instanceof PDFDict || o instanceof PDFArray) || seen.has(o)) continue;
    // A list can be an object of its own: wait for the dictionary it belongs to.
    if (o instanceof PDFArray && (!owner || o.get(0) === N("Indexed"))) continue; // or a list of colours
    seen.add(o);
    const next = (v, d, k) => { const x = v instanceof PDFRef ? context.lookup(v) : v; if (!(v instanceof PDFRef) || textOf(x) !== null || x instanceof PDFArray) todo.push([x, d, k]); };
    if (o instanceof PDFArray) { for (const v of o.asArray()) next(v, owner, key); continue; }
    for (const [k, v] of o.entries()) next(v, o, k.decodeText());
    const ef = o.lookup(N("EF"));
    if (ef instanceof PDFDict) for (const v of ef.values()) { const f = context.lookup(v); if (f instanceof PDFStream) files.add(f); }
    // Long values may be kept as a stream.
    for (const k of ["V", "RV", "RC"]) { const v = o.lookup(N(k)); if (v instanceof PDFStream && attached(v, holds)) found.add(k === "RC" ? "comments" : "form fields"); }
  }
  for (const f of files) if (!found.has("attached files") && attached(f, holds)) found.add("attached files");
  return KINDS.filter((k) => found.has(k));
}

/** Private copies that other programs keep in the file: small pictures of the pages, and their own data. */
export function dropPrivateCopies(doc) {
  const { context } = doc, seen = new Set();
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (isXmp(obj)) {
      const now = cutElement(xmpOf(obj), "Thumbnails");
      if (!now) context.delete(ref); else if (now.cut.length) context.assign(ref, xmpStream(doc, now.rest));
    }
    const todo = [obj];
    while (todo.length) {
      let o = todo.pop();
      if (o instanceof PDFStream) o = o.dict;
      if (!(o instanceof PDFDict || o instanceof PDFArray) || seen.has(o)) continue;
      seen.add(o);
      if (o instanceof PDFDict) o.delete(N("PieceInfo"));
      for (const v of o instanceof PDFDict ? o.values() : o.asArray()) if (!(v instanceof PDFRef)) todo.push(v);
    }
  }
}
export const xmpStream = (doc, s) => doc.context.stream(new TextEncoder().encode(s), { Type: "Metadata", Subtype: "XML" });
