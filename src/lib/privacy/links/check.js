// The scam link checks. Everything is worked out from the text of the link: nothing is opened, fetched or looked up.
// Three results only, and none of them says a link is safe.
import { parse } from "tldts";
import { BRANDS } from "./brands.js";
import { APP, BIDI, HIDDEN, extractLinks, realEnding } from "./extract.js";
import { distance, fold, isLure, onlyLures, skeleton } from "./names.js";
import { toUnicode } from "./punycode.js";

/** @typedef {"strong"|"some"|"none"} Level */
/** @typedef {{ id: string, level: "strong"|"some"|"note", title: string, detail: string }} Sign */
/** @typedef {{ shown: string, site: string, siteAscii: string, host: string, kind: "site"|"ip"|"code"|"broken", level: Level, signs: Sign[], short: boolean, next: Result | null }} Result
 *  site: the part someone has to register; siteAscii: its xn-- form when different; next: a destination hidden inside the link */

export const VERDICT = { strong: "Strong warning signs", some: "Some warning signs", none: "No warning signs found" };
export const NOT_SAFE = "This does not mean the link is safe.";

const SHORTENERS = new Set(("bit.ly bitly.com j.mp tinyurl.com t.co goo.gl ow.ly is.gd v.gd buff.ly cutt.ly rebrand.ly rb.gy shorturl.at short.gy tiny.cc t.ly lnkd.in bl.ink s.id qrco.de adf.ly soo.gd " +
  "clck.ru x.gd urlz.fr shorte.st tr.ee trib.al dlvr.it smarturl.it shorturl.asia u.to surl.li kutt.it t2m.io snip.ly me2.do qr.ae tny.im 2no.co fb.me amzn.to amzn.eu a.co ebay.us apple.co msft.it aka.ms g.co forms.gle").split(" "));
// Services that wrap every link in a message, so the wrapper itself says nothing.
const WRAPPERS = /(?:^|\.)(?:safelinks\.protection\.outlook\.com|urldefense\.com|urldefense\.proofpoint\.com|slack-redir\.net|l\.facebook\.com|l\.instagram\.com|lm\.facebook\.com)$/;
// Real sites where anyone can publish a page or form.
const PUBLISH = new Set(["docs.google.com", "sites.google.com", "drive.google.com", "forms.office.com", "forms.cloud.microsoft", "storage.googleapis.com"]);
const REDIRECT_NAMES = /^(?:url|u|q|uri|link|to|go|goto|out|r|redir|redirect|redirect_?ur[il]|redirect_?to|next|target|dest|destination|continue|return|return_?(?:url|to)|returnurl|forward|location|page|adurl|service)$/i;
const PLAIN_ENDINGS = /^(?:com|org|net|info|biz|eu|[a-z]{2}|(?:co|com|org|net|ac|gov|ltd|plc|me)\.[a-z]{2})$/;

/** @param {string} host */
const under = (host, /** @type {string} */ domain) => host === domain || host.endsWith(`.${domain}`);
/** @param {string} host */
const suffixOf = (host) => parse(host, { allowPrivateDomains: true, extractHostname: false, validateHostname: false });
/** @param {string} s @param {number} n */
const clip = (s, n = 60) => (s.length > n ? `${s.slice(0, n)}…` : s);
/** Hidden characters written out, so what is shown is what is there. @param {string} s */
export const reveal = (s) => s.replace(HIDDEN, "[hidden]");

// Brand addresses as word lists, longest first: "royalmail.com" to ["royalmail", "com"].
const REAL = BRANDS.flatMap((b) => b.domains.map((d) => ({ brand: b, domain: d, words: d.split(/[.-]/) }))).sort((a, b) => b.words.length - a.words.length);
const NAMES = BRANDS.flatMap((b) => b.names.map((n) => ({ brand: b, name: n, folded: fold(n) }))).sort((a, b) => b.name.length - a.name.length);

// Real words that contain, or sit a letter or two from, a brand name. Found by running the rules over popular real sites.
const ORDINARY = new Set("cloud finance license licence lloyd revolution".split(" "));
// These turn up by accident inside other words once lookalike letters are folded ("schoolcloud", "reklama5").
const WHOLE_ONLY = new Set(["icloud", "klarna"]);

/** One slip away from the name (two in long names). In short names a changed letter usually makes a different real word
 *  (minted, testo, email), so there only a missing, extra or swapped letter counts. @param {string} w @param {string} name */
function nearMiss(w, name) {
  if (w.length < 5 || ORDINARY.has(w) || w === name) return false;
  const s = skeleton(w), max = name.length >= 10 ? 2 : 1;
  if (distance(s, name, max) > max) return false;
  return name.length >= 7 || s.length !== name.length || [...s].sort().join("") === [...name].sort().join("");
}

/** Say what was swapped: a foreign letter can look the same on screen, so it has to be named. @param {string} seen @param {string} name */
function swapNote(seen, name) {
  const odd = [...seen].find((c) => c > "\u007f");
  if (!odd) return `"${clip(seen)}" is not "${name}". Letters or numbers have been swapped for ones that look alike.`;
  const script = scriptsOf(odd)[0];
  return `It reads like "${name}", but the "${odd}" in it is ${script && script !== "Latin" ? `a ${script} letter` : "a different letter"}, so it's another site altogether.`;
}

/** @param {string[]} hay @param {string[]} needle */
const hasRun = (hay, needle) => hay.some((_, i) => i + needle.length <= hay.length && needle.every((w, j) => hay[i + j] === w));

/** Does this name borrow a brand's? @param {string[]} site registered name's words @param {string[]} subs words to the left of it @param {string} ending */
function brandSigns(site, subs, ending) {
  const words = [...site, ...subs];
  const joined = site.join("");
  const lure = words.some((w) => isLure(w) || onlyLures(w));
  /** @type {{ level: "strong"|"some", title: string, detail: string, id: string }[]} */
  const hits = [];
  for (const { brand, name, folded } of NAMES) {
    const where = clip(site.join("-"));
    // The brand's name, spelt correctly, in an address that isn't on its list.
    if (joined === name) {
      const plain = PLAIN_ENDINGS.test(ending);
      if (brand.common && plain) continue;
      hits.push({ id: "brand-elsewhere", level: plain || brand.common ? "some" : "strong", title: `Not an address we know for ${brand.name}`, detail: `It uses the name ${brand.name} but ends in .${ending}. The address we have listed is ${brand.domains[0]}. It could be a site they run for another country, or a copy.` });
      break;
    }
    const alone = words.includes(name);
    const glued = words.some((w) => (w.startsWith(name) && onlyLures(w.slice(name.length))) || (w.endsWith(name) && onlyLures(w.slice(0, -name.length))));
    const inside = !brand.common && name.length >= 6 && name !== "icloud" && [joined, ...subs].some((w) => w.replace("revolution", "").includes(name));
    if (alone || glued || inside) {
      const bait = lure || glued;
      if (brand.common && !bait) continue;
      hits.push({ id: "brand-inside", level: bait && !brand.common ? "strong" : "some", title: `Uses the name ${brand.name}, but isn't on their address`, detail: `The site is ${where}.${ending}. The address we have listed for ${brand.name} is ${brand.domains[0]}. Anyone can put a well-known name inside their own web address.` });
      break;
    }
    // Lookalike letters or digits: paypa1, arnazon, pаypal with a Cyrillic a.
    const seen = [joined, ...words].find((w) => w !== name && (fold(w) === folded || (!brand.common && name.length >= 6 && !WHOLE_ONLY.has(name) && !w.includes(name) && fold(w).includes(folded))));
    if (seen && name.length > 2 && !(brand.common && name.length < 5 && /^[a-z]+$/.test(seen))) {
      hits.push({ id: "lookalike", level: "strong", title: `Made to look like ${brand.name}`, detail: swapNote(seen, name) });
      break;
    }
    // Near-miss spelling. Everyday words are left out: too many real names sit one letter away.
    if ((!brand.common || brand.spell) && name.length >= 5 && !WHOLE_ONLY.has(name)) {
      const near = [joined, ...words].find((w) => nearMiss(w, name));
      if (near) {
        hits.push({ id: "misspelt", level: lure ? "strong" : "some", title: `Looks like a misspelling of ${brand.name}`, detail: `"${clip(near)}" is a letter or two away from "${name}". The address we have listed is ${brand.domains[0]}.` });
        break;
      }
    }
  }
  return hits;
}

/** Scripts used in a word, ignoring digits and marks. @param {string} w */
const SCRIPTS = ["Latin", "Cyrillic", "Greek", "Armenian", "Hebrew", "Arabic", "Han", "Hiragana", "Katakana", "Hangul", "Bopomofo", "Thai", "Devanagari", "Cherokee", "Georgian", "Lisu", "Coptic"]
  .map((s) => /** @type {[string, RegExp]} */ ([s, new RegExp(`\\p{Script=${s}}`, "u")]));
const scriptsOf = (/** @type {string} */ w) => SCRIPTS.filter(([, re]) => re.test(w)).map(([s]) => s);
const NORMAL_MIX = [["Han", "Hiragana", "Katakana", "Latin"], ["Han", "Hangul", "Latin"], ["Han", "Bopomofo", "Latin"]];

/** @param {string} hostUni @param {string} hostAscii @param {string} rawHost @returns {Sign[]} */
function letterSigns(hostUni, hostAscii, rawHost) {
  /** @type {Sign[]} */
  const out = [];
  const odd = hostUni.split(".").filter((l) => /[\u0080-\uffff]/.test(l));
  if (/(?:^|\.)xn--/.test(hostUni)) out.push({ id: "bad-code", level: "some", title: "Contains a coded name that can't be read", detail: "Part of the address starts with xn--, the code for international letters, but it doesn't decode to a real name." });
  if (!odd.length) {
    if (/[\u0080-\uffff]/.test(rawHost.normalize("NFC").replace(/[\u3002\uFF0E\uFF61]/g, "."))) out.push({ id: "dressed-up", level: "some", title: "Written in unusual letter shapes", detail: `The browser turns these characters into plain letters: ${clip(hostAscii)}. Genuine senders don't write addresses this way.` });
    return out;
  }
  const mixed = odd.find((l) => { const s = scriptsOf(l); return s.length > 1 && !NORMAL_MIX.some((ok) => s.every((x) => ok.includes(x))); });
  const copy = odd.find((l) => { const s = scriptsOf(l); return !s.includes("Latin") && /[a-z]$/.test(hostUni) && /^[a-z0-9-]+$/.test(skeleton(l)); });
  if (mixed) out.push({ id: "mixed-script", level: "strong", title: "Mixes letters from different alphabets", detail: `"${clip(mixed)}" combines ${scriptsOf(mixed).join(" and ")} letters. They can look identical but lead to a different site.` });
  else if (copy) out.push({ id: "copy-script", level: "some", title: "Uses foreign letters that look like English ones", detail: `"${clip(copy)}" is written in ${scriptsOf(copy)[0] ?? "another"} letters that read as "${clip(skeleton(copy))}" at a glance.` });
  else out.push({ id: "international", level: "note", title: "Uses international letters", detail: "That's normal for many languages. Check that it's the spelling you expect." });
  return out;
}

/** @param {string} host as the browser reads it @param {string} raw as written @returns {Sign[] | null} null when not an IP address */
function ipSigns(host, raw) {
  const v6 = host.startsWith("[");
  if (!v6 && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) return null;
  /** @type {Sign[]} */
  const out = [];
  const home = v6 ? /^\[(?:::1|f[cd]|fe[89ab])/i.test(host) : /^(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host);
  if (!v6 && raw !== host) out.push({ id: "ip-disguised", level: "strong", title: "Hides a number address", detail: `"${clip(raw)}" is another way of writing ${host}. There is no ordinary reason to do that in a message.` });
  if (home) out.push({ id: "ip-home", level: "some", title: "Points to a device on a local network", detail: "Addresses like this are used for things such as your own router. A company would never send you one." });
  else out.push({ id: "ip", level: "strong", title: "A number address instead of a name", detail: "Real organisations use a website name. A bare number hides who is behind the site." });
  return out;
}

/** The text at every stage of undoing its %-coding, first to last. Each one matters: a browser stops at one of them, and
 *  "bbc.co.uk%2F@evil.test" is evil.test before the last stage and bbc.co.uk after it. Every stage is shorter than the one before.
 *  @param {string} s */
function layers(s) {
  const all = [s];
  while (all.length < 40 && /%[0-9a-f]{2}/i.test(s)) {
    const was = s;
    try { s = decodeURIComponent(s); } catch { s = s.replace(/%([0-7][0-9a-f])/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); } // one bad code mustn't stop the rest
    if (s === was) break;
    all.push(s);
  }
  return all;
}
/** What a value's base64 holds, if that is a link. @param {string} s */
function fromBase64(s) {
  for (const t of /^a1/.test(s) ? [s, s.slice(2)] : [s]) { // Bing puts "a1" in front
    if (!/^[\w+/-]{12,}={0,2}$/.test(t)) continue;
    try { const b = atob(t.replace(/-/g, "+").replace(/_/g, "/")); if (/^(?:https?:)?\/\//i.test(b)) return b; } catch { /* not base64 */ }
  }
  return s;
}
/** @param {string} link */
const hostOf = (link) => { try { return new URL(link).host; } catch { return link; } };
/** Adds a destination unless an earlier stage of the same value already went to that site. @param {Set<string>} out @param {string[]} found */
function addNew(out, found) {
  const hosts = new Set();
  for (const f of found) { const h = hostOf(f); if (!hosts.has(h)) { hosts.add(h); out.add(f); } }
}

const RANK = { none: 0, some: 1, strong: 2 };
const MAX_PARTS = 200, MAX_INSIDE = 12, MAX_DEPTH = 3; // parts of an address looked through, and links inside it checked, per pasted link

/** What a browser does to an address before reading it: drops tabs and line breaks anywhere, and spaces and control
 *  characters at the ends (WHATWG URL standard). A leading "+" is a space in a web form value. @param {string} s */
// eslint-disable-next-line no-control-regex
const clean = (s) => s.replace(/[\t\r\n]/g, "").replace(/^[\u0000-\u0020+]+|[\u0000-\u0020]+$/g, "");

/** The address in a value, if a browser would read one there. The browser's own parser decides, not a pattern.
 *  @param {string} v already cleaned @param {boolean} bareName take "site.com" with nothing in front too @returns {string | null} */
function addressIn(v, bareName = false) {
  if (/^(?:javascript:|data:[a-z]*[/;,])/i.test(v) || APP.exec(v)?.index === 0) return v;
  const m = /^(https?:)?([\\/]*)(.*)$/is.exec(v);
  if (!m || (!m[1] && m[2].length < 2 && !(bareName && !m[2]))) return null;
  const link = `${m[1] ?? "https:"}//${m[3]}`;
  let host;
  try { host = new URL(link).hostname; } catch { return m[1] && m[2] ? link : null; } // broken, but written as an address: say so
  if (m[1] && m[2]) return link;
  const ip = host.startsWith("[") || /^\d+(?:\.\d+){3}$/.test(host);
  if (!m[1] && !m[2]) return /^[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+(?:[/?#:]|$)/u.test(v) && !/\.(?:html?|php|aspx?|jsp)$/i.test(v) && !ip && realEnding(host) ? link : null;
  return ip || realEnding(host) ? link : null;
}

/** A destination in one "name=value" part, or in the part as a whole. @param {string} p @param {Set<string>} out */
function fromPart(p, out) {
  const eq = p.indexOf("="), name = eq < 0 ? "" : p.slice(0, eq);
  for (const [text, bareName] of eq < 0 ? [[p, false]] : [[p.slice(eq + 1), REDIRECT_NAMES.test(name)], [p, false]]) {
    addNew(out, layers(/** @type {string} */ (text)).map((l) => addressIn(clean(fromBase64(clean(l))), !!bareName)).filter((l) => l !== null));
  }
}

/** Last look, at every stage of decoding: any web address the steps above didn't pick up, whatever separates it.
 *  One that comes after words is part of a message, not a destination: it is named, and counts if it has warning signs itself.
 *  @param {string} text @param {Set<string>} out @returns {string[]} the ones that come after words */
function sweep(text, out) {
  /** @param {string} s */
  const addresses = (s) => [...s.matchAll(/https?:[\\/]*[^\s\\/]/gi)].map((m) => ({ at: m.index, t: s.slice(m.index).split(/[\s&;|,"'<>]/)[0] })).filter(({ t }) => /^https?:[\\/]/i.test(t) || t.length > 2048 || addressIn(t));
  const said = [];
  // Whole addresses are compared: "https://a.test" isn't the "https://a.test.other.example" already found.
  const known = new Set([...out].flatMap((o) => layers(o).flatMap((d) => [d, ...addresses(d).map((x) => x.t)])));
  for (const s of layers(text)) {
    for (const { at, t } of addresses(s)) {
      if (known.has(t)) continue;
      known.add(t);
      const before = (layers(s.slice(Math.max(0, at - 200), at)).at(-1) ?? "").split(/[=&?#;|,/]/).at(-1) ?? "";
      if (/[\p{L}\p{N}].*[\s+]$/su.test(before)) said.push(t); else out.add(t);
      if (out.size + said.length > MAX_INSIDE) return said; // already more than will be checked, which is reported
    }
  }
  return said;
}

/** Every destination tucked inside the link: one harmless one must not stop the rest being read.
 *  @param {URL} url @returns {{ list: string[], said: string[], cut: boolean }} cut: there was more than we look through */
function hiddenTargets(url) {
  /** @type {Set<string>} */
  const out = new Set();
  const hash = url.hash.slice(1);
  const pairs = [hash, ...`${url.search.slice(1)}&${hash.replace(/^[^?]*\?/, "")}`.split(/[&;]/)].filter(Boolean);
  for (const p of pairs.slice(0, MAX_PARTS)) fromPart(p, out);
  const google = /(?:^|\.)google\.[a-z.]+$/.test(url.hostname);
  const inPath = [];
  for (const layer of layers(url.pathname)) {
    const path = clean(layer), at = path.search(/https?:[\\/]*[^\\/]/i);
    const inside = at > 0 ? addressIn(path.slice(at).replace(/__.*$/s, "")) : null;
    if (inside) inPath.push(inside);
    const amp = google ? /^\/amp\/(?:s\/)?([^/]+\.[^/]+.*)$/i.exec(path) : null; // Google's copy of someone else's page
    if (amp) inPath.push(`https://${amp[1]}`);
  }
  addNew(out, inPath);
  const said = sweep(url.pathname + url.search + url.hash, out);
  return { list: [...out], said, cut: pairs.length > MAX_PARTS };
}

/** Every web address an app link carries. @param {string} rest what follows "name:" @returns {{ list: string[], said: string[], cut: boolean }} */
function insideApp(rest) {
  /** @type {Set<string>} */
  const out = new Set();
  const parts = rest.split(/[?&|#;]/);
  for (const p of parts.slice(0, MAX_PARTS)) fromPart(p, out);
  const found = [];
  for (const layer of layers(rest)) {
    const inside = addressIn(`//${clean(layer).replace(/^[\\/]+/, "").split("|")[0]}`);
    if (inside) found.push(inside);
  }
  addNew(out, found);
  const said = sweep(rest, out);
  return { list: [...out], said, cut: parts.length > MAX_PARTS };
}

/** Check the addresses found inside a link. Anything not read is reported as missed, never passed over.
 *  @param {{ list: string[], said: string[], cut: boolean }} found @param {number} depth @param {{ n: number }} left
 *  @returns {{ results: Result[], named: string[], missed: boolean }} */
function checkInside({ list, said, cut }, depth, left) {
  /** @type {Result[]} */
  const results = [], /** @type {string[]} */ named = [];
  if (depth >= MAX_DEPTH) return { results, named, missed: cut || list.length + said.length > 0 };
  for (const [i, target] of [...list, ...said].entries()) {
    if (left.n <= 0) return { results, named, missed: true };
    left.n--;
    const r = checkLink(target, { depth: depth + 1, left });
    if (i < list.length || r.level !== "none") results.push(r); else named.push(r.site);
  }
  return { results, named, missed: cut };
}
/** @param {string[]} sites @returns {Sign} */
const mentions = (sites) => ({ id: "mentions", level: "note", title: "The text in it mentions an address", detail: `It's part of a message inside the link: ${[...new Set(sites)].join(", ")}. We checked the name too.` });
/** Every other address found, so none is left unnamed because a more worrying one was shown.
 *  @param {Sign[]} signs @param {Result[]} results @param {Result | null} shown @param {string} [own] */
function nameOthers(signs, results, shown, own = "") {
  const sites = [...new Set(results.map((r) => r.site))].filter((s) => s && s !== own && s !== shown?.site);
  if (sites.length) signs.push({ id: "also", level: "note", title: "More addresses inside it", detail: `It also holds ${sites.join(", ")}. The most worrying one is shown.` });
}
/** @returns {Sign} */
const crowded = () => ({ id: "crowded", level: "some", title: "Too many addresses packed inside", detail: "We stopped before reading them all. Ordinary links don't look like this." });

/** @param {Sign[]} signs @returns {Level} */
const levelOf = (signs) => (signs.some((s) => s.level === "strong") ? "strong" : signs.some((s) => s.level === "some") ? "some" : "none");

/** Check one link. @param {string} link @param {{ shown?: string, hidden?: number[], defanged?: boolean, depth?: number, left?: { n: number } }} [o] @returns {Result} */
export function checkLink(link, { shown = link, hidden = [], defanged = false, depth = 0, left = { n: MAX_INSIDE } } = {}) {
  /** @type {Sign[]} */
  const signs = [];
  /** @type {Result} */
  const out = { shown: reveal(shown), site: "", siteAscii: "", host: "", kind: "site", level: "none", signs, short: false, next: null };
  const done = () => {
    const order = { strong: 0, some: 1, note: 2 };
    signs.sort((a, b) => order[a.level] - order[b.level]);
    out.level = levelOf(signs);
    return out;
  };
  if (defanged) signs.push({ id: "defanged", level: "note", title: "Written so it can't be tapped", detail: "Someone replaced parts of the link, such as http with hxxp. We read it as the original link." });

  const scheme = (/^([a-z][a-z0-9+.-]*):/i.exec(link)?.[1] ?? "").toLowerCase();
  const hasScheme = /^(?:https?|ftp)$/.test(scheme);
  // Where the site name sits in the text, so hidden characters in it can be told from ones further along.
  const lead = hasScheme ? (/^[a-z]+:[\\/]*/i.exec(link)?.[0].length ?? 0) : 0;
  const authority = link.slice(lead).split(/[\\/?#]/)[0];
  if (hidden.length) {
    if (BIDI.test(shown)) signs.push({ id: "bidi", level: "strong", title: "Hidden characters change the reading direction", detail: "They can make an address or file name appear backwards, so you see something other than what's there." });
    else if (["javascript", "data"].includes(scheme) || hidden.some((i) => i <= lead + authority.length)) signs.push({ id: "invisible", level: "strong", title: "Invisible characters in the site name", detail: "They break up words so that filters, and people, don't spot them." });
    else signs.push({ id: "invisible", level: "some", title: "Invisible characters in the link", detail: "Some apps add these to long links. Scammers also use them to get past filters." });
  }

  if (/^(?:data|javascript|vbscript|file|blob)$/.test(scheme)) {
    out.kind = "code";
    const what = scheme === "file" ? ["Points to a file, not a website", "It tries to open something on a device or network. Never open one of these from a message."]
      : scheme === "data" || scheme === "blob" ? ["Carries a whole page inside the link", "There is no website behind it, so nothing shows who made it. It's a known way to show a fake sign-in page."]
        : ["Runs code instead of opening a website", "Pasting it into your browser could let someone act as you on the page you're on."];
    signs.push({ id: "scheme", level: "strong", title: what[0], detail: what[1] });
    return done();
  }

  const app = APP.exec(link);
  if (app?.index === 0) {
    out.kind = "code";
    const installs = /^(?:ms-|itms|search|view-source|intent)/i.test(link);
    signs.push({ id: "app", level: installs ? "strong" : "some", title: "Opens an app, not a website", detail: installs ? "Links like this can install something or open a file straight in a program. Companies don't send them in messages." : `It starts with "${clip(app[0], 34)}", which hands over to an app on your device. We can't tell what the app would do with it.` });
    const { results, named, missed } = checkInside(insideApp(link.slice(link.indexOf(":") + 1)), depth, left);
    out.next = [...results].sort((a, b) => RANK[b.level] - RANK[a.level])[0] ?? null;
    if (out.next?.level === "strong") signs.push({ id: "redirect", level: "strong", title: `Contains the address ${clip(out.next.site || "of something that isn't a website")}`, detail: "That address has strong warning signs of its own." });
    nameOthers(signs, results, out.next);
    if (named.length) signs.push(mentions(named));
    if (missed) signs.push(crowded());
    return done();
  }

  /** @type {URL} */
  let url;
  try { url = new URL(hasScheme ? link : `https://${link}`); } catch {
    out.kind = "broken";
    signs.push({ id: "broken", level: "some", title: "Not a complete web address", detail: "A browser couldn't open it as written. Part may be missing, or it was made to confuse filters." });
    return done();
  }
  const ascii = url.hostname.replace(/\.$/, "");
  if (authority.length > 1000 || ascii.length > 253) { // 253 is the longest name the web allows
    out.kind = "broken";
    signs.push({ id: "too-long", level: "some", title: "Too long to be a real web address", detail: "Website names stop at 253 characters. This may be damaged, or made to hide something at the end." });
    return done();
  }
  const uni = toUnicode(ascii);
  const rawHost = authority.slice(authority.lastIndexOf("@") + 1).replace(/(?<=[^:]|\]):\d*$/, "").replace(/\.$/, "").toLowerCase();
  out.host = uni;

  if (url.username || url.password) {
    const who = clip(authority.slice(0, authority.lastIndexOf("@")).replace(/%[0-9a-f]{2}/gi, (c) => { try { return decodeURIComponent(c); } catch { return c; } }));
    signs.push({ id: "at", level: "strong", title: "Uses the @ trick", detail: `Browsers ignore everything before the @, so "${who}" is only there to be read. The link really goes to ${clip(uni)}.` });
  }
  if (authority.length + lead < link.length && link.slice(0, lead + authority.length + 1).includes("\\")) signs.push({ id: "backslash", level: "some", title: "Uses backslashes in the address", detail: "Web addresses use forward slashes. Apps read backslashes differently, so what you see may not be where it goes." });
  if (url.port) signs.push({ id: "port", level: "some", title: `Uses an unusual port (${url.port})`, detail: "Websites for the public almost never need a number like this after the name." });

  const ip = ipSigns(ascii, rawHost);
  if (ip) {
    out.kind = "ip"; out.site = ascii;
    signs.push(...ip);
  } else {
    if (/[^a-z0-9._-]/.test(ascii)) signs.push({ id: "odd-host", level: "some", title: "Unexpected characters in the site name", detail: "Site names use letters, numbers, dots and hyphens. Two links may have run together: check each one on its own." });
    const s = suffixOf(uni), ending = s.publicSuffix ?? "";
    out.site = s.domain ?? uni;
    const count = out.site.split(".").length;
    const siteAscii = ascii.split(".").slice(-count).join(".");
    if (siteAscii !== out.site) out.siteAscii = siteAscii;
    if (/%[0-9a-f]{2}/i.test(rawHost)) signs.push({ id: "coded-host", level: "some", title: "Hides the site name in % codes", detail: `Written out, it reads ${clip(uni)}.` });
    signs.push(...letterSigns(uni, ascii, rawHost.replace(/%[0-9a-f]{2}/gi, "")));

    const owner = REAL.find((r) => under(ascii, r.domain));
    out.short = SHORTENERS.has(ascii.replace(/^www\./, ""));
    if (out.short) signs.push({ id: "short", level: "some", title: "A short link: the destination is hidden", detail: "We don't look it up, so we can't tell where it goes. Reach the organisation another way: type its address yourself or use its app." });
    else if (owner) {
      const names = [...new Set(REAL.filter((r) => r.domain === owner.domain).map((r) => r.brand.name))];
      signs.push({ id: "listed", level: "note", title: `On our list for ${names[0]}`, detail: `${owner.domain} is an address ${names[0]} uses. A real site can still be hacked or misused, so check what the message asks for.` });
      if (PUBLISH.has(ascii)) signs.push({ id: "publish", level: "note", title: "Anyone can publish here", detail: "This part of the site holds pages, files and forms made by its users, not by the company." });
    } else {
      const left = uni === ending ? "" : ending ? uni.slice(0, -ending.length - 1) : uni;
      const labels = left.split(".").filter((l) => l !== "www");
      const words = labels.flatMap((l) => l.split("-")).filter(Boolean);
      const fake = REAL.find((r) => r.words.length > 1 && r.domain !== "live.com" && hasRun(words, r.words));
      if (fake) {
        signs.push({ id: "fake-address", level: "strong", title: `Contains ${fake.domain}, but goes somewhere else`, detail: `Only the end of a site name counts. This one belongs to whoever registered ${clip(out.site)}, not ${fake.brand.name}.` });
      } else {
        const site = (labels.at(-1) ?? "").split("-").filter(Boolean), subs = labels.slice(0, -1).flatMap((l) => l.split("-")).filter(Boolean);
        signs.push(...brandSigns(site, subs, ending));
        const decoy = labels.slice(1).find((l, i) => /^(?:com|co|net|org|gov|uk)$/.test(l) ? i < labels.length - 2 : /^(?:com|co|net|org|gov|uk)-/.test(l));
        if (decoy) signs.push({ id: "decoy", level: "some", title: "Looks like one address placed inside another", detail: `The middle of the name reads like a full web address. The site itself is ${clip(out.site)}.` });
      }
      if (s.isPrivate) signs.push({ id: "hosted", level: "note", title: `Hosted on ${ending}`, detail: `Anyone can put a site there. It isn't run or checked by the owners of ${ending}.` });
    }
  }
  if (url.protocol === "http:" && scheme === "http") signs.push({ id: "http", level: "note", title: "Not encrypted (http)", detail: "Others on the network could read what you send. Don't type passwords or card details into a page like this." });

  // Destinations hidden inside the link: check them all and show the most worrying.
  const { results, named, missed } = checkInside(hiddenTargets(url), depth, left);
  const outer = REAL.find((r) => under(ascii, r.domain))?.brand, wrapped = WRAPPERS.test(ascii);
  const rank = { strong: 3, some: 2, note: 1 };
  /** @type {{ next: Result, level: "strong"|"some"|"note" } | null} */
  let worst = null;
  for (const next of results) {
    const same = next.site === out.site && next.kind === "site", inner = REAL.find((r) => under(next.host, r.domain));
    if ((same || (outer && inner && outer.domains.includes(inner.domain))) && next.level === "none") continue;
    const level = next.level === "strong" ? "strong" : next.level === "some" ? "some" : inner || wrapped ? "note" : "some";
    if (!worst || rank[level] > rank[worst.level]) worst = { next, level };
  }
  if (worst) {
    out.next = worst.next;
    const where = clip(worst.next.site || "something that isn't a website");
    signs.push({ id: "redirect", level: worst.level, title: `Sends you on to ${where}`, detail: wrapped ? "An email or chat service wrapped the original link. Judge it by where it goes next." : "The real destination is tucked inside the link, behind a different site's name." });
  }
  nameOthers(signs, results, out.next, out.site);
  if (named.length) signs.push(mentions(named));
  if (missed) signs.push(crowded());
  return done();
}

/** Check everything in a paste. @param {string} text */
export function checkText(text) {
  const { links, cut, more } = extractLinks(text);
  const results = links.map((l) => checkLink(l.text, l)).sort((a, b) => RANK[b.level] - RANK[a.level]);
  return { results, cut, more, level: /** @type {Level} */ (results[0]?.level ?? "none") };
}
