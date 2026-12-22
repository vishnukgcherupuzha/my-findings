// Finds every link in pasted text, including bare names, "defanged" ones (hxxp, [.]) and links broken up by characters
// you can't see. Plain string work: nothing here opens or looks up a link.
import { parse } from "tldts";

export const MAX_TEXT = 50_000; // characters read from one paste
export const MAX_LINKS = 50;

// Characters that take no space or change the reading direction.
export const HIDDEN = new RegExp(["\\u00AD", "\\u034F", "\\u061C", "[\\u115F\\u1160]", "[\\u17B4\\u17B5]", "[\\u180B-\\u180E]", "[\\u200B-\\u200F]", "[\\u202A-\\u202E]", "[\\u2060-\\u206F]", "\\u3164",
  "[\\uFE00-\\uFE0F]", "\\uFEFF", "\\uFFA0", "\\uDB40[\\uDC00-\\uDFFF]"].join("|"), "gu");
export const BIDI = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const RESERVED = new Set(["example", "test", "invalid", "localhost"]);
const FILE_ENDINGS = /\.(?:md|py|sh|zip|mov|rs|pl|ps|cc|so|java|app)$/i; // also real domain endings: a bare "notes.md" is a file

/** @typedef {{ text: string, shown: string, hidden: number[], defanged: boolean }} Found
 *  text: the link as a browser would read it; shown: as pasted, hidden characters included; hidden: where they sat in text */

/** Undo the usual ways of writing a link so it can't be tapped. @param {string} s */
const refang = (s) => s.replace(/h(?:xx|XX|\*\*)p(s?)(?=\[?:)/gi, "http$1").replace(/\[:\]/g, ":").replace(/\[:\/\/\]/g, "://").replace(/[[({](?:\.|dot)[\])}]/gi, ".");

/** Is this a name that could exist on the web? @param {string} host */
export function realEnding(host) {
  const r = parse(host, { allowPrivateDomains: true, extractHostname: false, validateHostname: false });
  return !!(r.isIcann || r.isPrivate || RESERVED.has(r.publicSuffix ?? ""));
}

/** Drop punctuation that belongs to the sentence, keeping brackets that pair up inside the link. @param {string} s */
function trimEnd(s) {
  /** @type {Record<string, string>} */
  const pairs = { ")": "(", "]": "[", "}": "{" };
  /** @type {Record<string, number>} */
  const n = { "(": 0, ")": 0, "[": 0, "]": 0, "{": 0, "}": 0 };
  for (const c of s) if (c in n) n[c]++; // counted once, so a long run of brackets can't stall it
  let end = s.length;
  for (; end; end--) {
    const c = s[end - 1], open = pairs[c];
    if (open && n[c] > n[open]) n[c]--;
    else if (!/[.,;:!?'"*~\u2026\u3002]/.test(c)) break;
  }
  return s.slice(0, end);
}

const SCHEME = /(?<![\p{L}\p{N}+.-])(?:(?:https?|ftp):(?=[\\/\p{L}\p{N}])|javascript:(?=\S)|vbscript:(?=\S)|data:(?=[a-z]+\/|[;,])|file:(?=\/)|blob:(?=\S))/iu;
/** The start of a link that opens an app and not a website: any "name://" that isn't a web one, and the ones known to work
 *  without the slashes. Email, phone and text links are left out: they are ordinary in messages. */
export const APP = /(?<![\p{L}\p{N}+.-])(?!(?:https?|ftp|file|javascript|vbscript|data|blob|mailto|tel|smsto|sms):)(?:[a-z][a-z0-9+-]{1,30}:\/\/(?=\S)|(?:ms-[a-z-]{2,24}|itms(?:-[a-z]+)?|search-ms|view-source|intent|microsoft-edge|x-safari-https?):(?=\S{0,200}?[/|&=]))/iu;
const BARE = /(?<![\p{L}\p{N}\p{M}@._/\\%-])(?:[\p{L}\p{N}\p{M}_-]{1,63}[.\u3002\uFF0E\uFF61]){1,30}[\p{L}\p{N}\p{M}-]{2,63}(?![\p{L}\p{N}\p{M}_-])/gu;
const IP = /(?<![\p{L}\p{N}@._/-])(?:0x[\da-f]{1,8}|\d{1,10})(?:\.(?:0x[\da-f]{1,8}|\d{1,10})){0,3}(?=[:/])/iu;

/** Links in one run of text without spaces or hidden characters. @param {string} s @param {boolean} alone @returns {[number, number][]} */
function linksIn(s, alone) {
  /** @type {[number, number][]} */
  const out = [];
  const add = (/** @type {number} */ from, /** @type {string} */ raw) => { const t = trimEnd(raw); if (t) out.push([from, from + t.length]); };
  const app = APP.exec(s), web = SCHEME.exec(s);
  const scheme = app && (!web || app.index < web.index) ? app : web; // an app link is kept whole, with any web address inside it
  const before = scheme ? s.slice(0, scheme.index) : s;
  BARE.lastIndex = 0;
  for (let m; (m = BARE.exec(before));) {
    const host = m[0], from = m.index, end = from + host.length;
    const next = s[end] ?? "";
    const tail = /[:/\\?#]/.test(next) && s.length > end + 1;
    const asEmail = next === "@";
    if (asEmail) {
      // "name@site" is an email address, unless the name is itself a web address or a path follows: then it is the @ trick.
      if (!realEnding(host.toLowerCase()) || !(/^www\./i.test(host) || /[/\\?]/.test(s.slice(end)))) continue;
      add(from, s.slice(from));
      return out;
    }
    const last = host.split(/[.\u3002\uFF0E\uFF61]/).at(-1) ?? "";
    if (/^\d+$/.test(last)) continue;
    if (!realEnding(host.normalize("NFKC").toLowerCase().replace(/\u3002/g, "."))) continue;
    if (!alone && !tail && !/^www\./i.test(host)) {
      if (FILE_ENDINGS.test(host)) continue;
      if (/^\p{Lu}\p{Ll}/u.test(last) && host !== host.toUpperCase()) continue; // "Thanks.It" with no space
    }
    if (next === ":" && /^:(?!\d)/.test(s.slice(end))) { out.push([from, end]); continue; }
    if (tail) { add(from, s.slice(from)); return out; }
    out.push([from, end]);
  }
  if (scheme) { add(scheme.index, s.slice(scheme.index)); return out; }
  if (!out.length) {
    const ip = IP.exec(s);
    const isIp = ip && (ip[0].includes(".") ? ip[0].split(".").length === 4 : alone) && /[/:]./.test(s.slice(ip.index + ip[0].length));
    if (ip && isIp) add(ip.index, s.slice(ip.index));
    else if (alone && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(s)) out.push([0, s.length]);
  }
  return out;
}

/** @param {string} input @returns {{ links: Found[], cut: boolean, more: boolean }} cut: text was too long; more: too many links */
export function extractLinks(input) {
  const cut = input.length > MAX_TEXT;
  const text = input.slice(0, MAX_TEXT);
  /** @type {Map<string, Found>} */
  const found = new Map();
  let more = false;
  // Not \s: that includes U+FEFF, which hides inside words.
  const parts = text.split(/[ \t\r\n\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000<>"\u201C\u201D\u2018\u2019\u00AB\u00BB`]+|\]\(|[,;](?=h(?:tt|xx|\*\*)ps?:(?![^ \t\r\n\f\v\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000/\\?#]*@))/i).filter(Boolean)
    .flatMap((p) => (APP.test(p.replace(HIDDEN, "")) ? [p] : p.split("|").filter(Boolean))); // "ms-word:ofe|u|https://..." is one link
  outer: for (const part of parts) {
    const token = refang(part);
    // Map each visible character back to where it was, so hidden ones can be reported.
    let clean = "";
    const at = [];
    HIDDEN.lastIndex = 0;
    let from = 0;
    for (const m of token.matchAll(HIDDEN)) { for (let i = from; i < m.index; i++) at.push(i); clean += token.slice(from, m.index); from = m.index + m[0].length; }
    for (let i = from; i < token.length; i++) at.push(i);
    clean += token.slice(from);
    if (!clean) continue;
    for (const [s, e] of linksIn(clean, parts.length === 1)) {
      const link = clean.slice(s, e);
      if (found.has(link)) continue;
      if (found.size >= MAX_LINKS) { more = true; break outer; }
      const hidden = [];
      for (let i = s + 1; i < e; i++) if (at[i] - at[i - 1] > 1) hidden.push(i - s);
      found.set(link, { text: link, shown: token.slice(at[s], at[e - 1] + 1), hidden, defanged: token !== part });
    }
  }
  return { links: [...found.values()], cut, more };
}
