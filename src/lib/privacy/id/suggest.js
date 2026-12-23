// ID photo protector: which parts of the picture might need covering. Pure functions on what the text reader (ocr.js) and
// the code reader (codes.js) found, so they can be unit tested. These are suggestions only: the person checks every one.
import { detect } from "../../detect/index.js";
import { buildText, pad, union } from "../boxes.js";

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ text: string, bbox: Rect }} Word */
/** @typedef {"number"|"mrz"|"code"|"address"|"other"} Kind */
/** @typedef {Rect & { kind: Kind, label: string, why: string }} Suggestion */

const digits = (s) => (s.match(/\d/g) || []).length;
const DATE = /^(\d{1,2}[ ./-]\d{1,2}[ ./-]\d{2,4}|\d{4}[ ./-]\d{1,2}[ ./-]\d{1,2})$/;
const inside = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / (a.w * a.h) : 0;
};
const overlapX = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);

/** Letters and digits the text reader mixes up become the same character, so 0/O, 1/I, 5/S, 8/B and 2/Z compare equal. */
const same = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/[OQD]/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2");

/** Edit distance, for comparing a number with a slightly misread copy of it. */
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const alike = (a, b) => { const x = same(a), y = same(b); return x.length >= 6 && y.length >= 6 && distance(x, y) <= (Math.min(x.length, y.length) >= 8 ? 2 : 1); };

/** Is this line of text part of a machine-readable zone? The "<" fillers are the giveaway, even when half are misread. */
export function isMrzLine(text) {
  const t = text.replace(/[«‹]/g, "<<").replace(/\s/g, "");
  return t.length >= 24 && (t.match(/</g) || []).length >= 2;
}

/** Document number written in the machine-readable lines, or "". Passports: start of line 2. Cards: line 1 after the country. */
export function mrzNumber(rows) {
  const t = rows.map((r) => r.replace(/[«‹]/g, "<<").replace(/\s/g, "").toUpperCase());
  const first = t[0] ?? "";
  const raw = first.startsWith("P") ? (t[1] ?? "").slice(0, 9) : /^.?[A-Z<]/.test(first) && first.length <= 34 ? first.slice(5, 14) : "";
  const n = raw.replace(/<+$/, "").replace(/[^A-Z0-9]/g, "");
  return n.length >= 6 && digits(n) >= 3 ? n : "";
}

/** Split each line where there is a wide gap: ID cards print unrelated fields side by side. */
export function chunks(ocr) {
  const out = [];
  (ocr.lines || []).forEach((l, line) => {
    let cur = null;
    for (const wi of l.words) {
      const w = ocr.words[wi];
      if (!w?.text?.trim()) continue;
      const gap = cur ? w.bbox.x - (cur.last.x + cur.last.w) : 0;
      if (cur && gap < Math.max(12, 1.3 * Math.min(cur.last.h, w.bbox.h))) { cur.words.push(w); cur.last = w.bbox; }
      else { cur = { line, words: [w], last: w.bbox }; out.push(cur); }
    }
  });
  return out.map((c) => ({ line: c.line, words: c.words, text: c.words.map((w) => w.text).join(" "), box: union(c.words.map((w) => w.bbox)) }));
}

/** Runs of words in a chunk that look like one number: "X90417352", "123 456 789", "UTO85 730264 SM9XX". Never dates. */
export function numberRuns(words) {
  const out = [];
  let run = [];
  const end = () => {
    const text = run.map((w) => w.text).join(" "), flat = text.replace(/[^A-Za-z0-9]/g, "");
    if (flat.length >= 6 && digits(flat) >= 4 && !DATE.test(text.replace(/[,;:]$/, "")) && !/^\d{4} \d{1,2}$/.test(text)) out.push({ text, box: union(run.map((w) => w.bbox)) });
    run = [];
  };
  for (const w of words) {
    const t = w.text.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
    if (t.length >= 2 && digits(t) > 0 && /^[A-Z0-9][A-Z0-9\-/]*$/i.test(t) && !DATE.test(t)) run.push({ ...w, text: t });
    else end();
  }
  end();
  return out;
}

const NUMBER_LABEL = /\b(passport|document|doc|licen[cs]e|card|identity|id|permit|personal|national|insurance|social|security|tax|file|reference)\b[\s\w./]{0,14}?\b(no|nr|num|number|n°|nº)\b|\b(document|passport) ?(#|n[o°º])/i;
const ADDRESS_LABEL = /^(8\.?|(home |permanent |residential )?address)\b[:.]?/i;
const STREET = /\b\d{1,5}[a-z]?,?\s+([^\s\d][\p{L}'’.-]*\s+){1,4}(street|st|road|rd|avenue|ave|lane|ln|close|drive|dr|way|court|ct|place|pl|square|terrace|gardens|crescent|hill|row|mews|walk|park|boulevard|blvd|highway|nagar|marg|colony)\b/iu;
const STREET_NAME = /^\S{1,4}\s+\p{Lu}[\p{L}'’.-]+(\s+\p{Lu}[\p{L}'’.-]+){0,2}\s+(street|road|avenue|crescent|boulevard|terrace|gardens)$/iu; // house number misread
const FIELD_START = /^(\d{1,2}[a-d]?\.\s|surname|given|name|date|place|sex|nationality|authority|signature|holder|expiry|issued|document|passport|valid)/i;

/** Text under a label (same column, close by) or to its right on the same line. */
function near(label, all, { rows = 2 } = {}) {
  const h = label.box.h;
  return all.filter((c) => c !== label && c.box.y > label.box.y + h * 0.4 && c.box.y - (label.box.y + h) < h * 2.4 * rows && overlapX(c.box, { ...label.box, x: label.box.x - h * 2, w: label.box.w + h * 6 }) > 0);
}

function addresses(all) {
  const out = [];
  const detected = (c) => detect(c.text).some((f) => f.type === "POSTCODE" || f.type === "ADDRESS");
  const starts = all.filter((c) => STREET.test(c.text) || STREET_NAME.test(c.text) || detected(c));
  for (const c of all) {
    if (!ADDRESS_LABEL.test(c.text)) continue;
    if (c.text.replace(ADDRESS_LABEL, "").trim().length > 6) starts.push(c); // "8. 14 Some Street"
    else { const n = near(c, all, { rows: 1 })[0]; if (n) starts.push(n); }
  }
  for (const s of new Set(starts)) {
    // An address runs over a few lines in the same column. Follow it down until another field starts.
    const parts = [s];
    let last = s;
    for (let i = 0; i < 3 && !(i > 0 && detected(last)); i++) {
      const next = all.filter((c) => c.line > last.line && c.box.y > last.box.y + last.box.h * 0.5 && c.box.y - (last.box.y + last.box.h) < last.box.h * 1.1 && Math.abs(c.box.x - s.box.x) < s.box.h * 2.5)[0];
      if (!next || FIELD_START.test(next.text) || isMrzLine(next.text) || DATE.test(next.text)) break;
      parts.push(next); last = next;
    }
    out.push({ ...union(parts.map((p) => p.box)), h1: s.box.h });
  }
  return out;
}

/**
 * @param {{ ocr: { words: any[], lines: any[] }, codes?: { text: string, format: string, box: Rect }[], size: { w: number, h: number } }} p
 * @returns {Suggestion[]} in reading order within each kind
 */
export function suggest({ ocr, codes = [], size }) {
  /** @type {Suggestion[]} */
  const out = [];
  const grow = (r, by) => { const x = Math.max(0, r.x - by), y = Math.max(0, r.y - by); return { x, y, w: Math.min(size.w, r.x + r.w + by) - x, h: Math.min(size.h, r.y + r.h + by) - y }; };
  const add = (kind, label, why, r) => {
    const x = Math.floor(r.x), y = Math.floor(r.y), b = { x, y, w: Math.min(size.w, Math.ceil(r.x + r.w)) - x, h: Math.min(size.h, Math.ceil(r.y + r.h)) - y };
    if (b.w > 3 && b.h > 3 && !out.some((o) => inside(b, o) > 0.7)) out.push({ kind, label, why, ...b });
  };

  // Machine-readable lines: every line that looks like one, plus lines of the same shape right next to it.
  const lines = ocr.lines || [];
  const rows = new Set(lines.map((l, i) => (isMrzLine(l.text) ? i : -1)).filter((i) => i >= 0));
  // On a tilted photo the lines are read badly, but "<<" on a wide line still gives them away.
  const poor = !rows.size;
  if (poor) lines.forEach((l, i) => { if (/<\s*<|«/.test(l.text) && l.bbox.w > size.w * 0.4) rows.add(i); });
  for (const i of [...rows]) for (const j of poor ? [i - 2, i - 1, i + 1, i + 2] : [i - 1, i + 1]) {
    const a = lines[i], b = lines[j];
    if (b && (poor || b.text.replace(/\s/g, "").length >= 20) && b.bbox.w > a.bbox.w * 0.7 && Math.abs(b.bbox.y - a.bbox.y) < a.bbox.h * 3 + 20) rows.add(j);
  }
  const mrzRows = [...rows].sort((a, b) => a - b).map((i) => lines[i]);
  let mrzBox = null;
  if (mrzRows.length) {
    const u = union(mrzRows.map((l) => l.bbox)), one = u.h / mrzRows.length;
    // Only one line read? There are always two or three, so cover the space for its neighbours too.
    mrzBox = grow(mrzRows.length === 1 ? { ...u, y: u.y - one * 1.8, h: u.h + one * 3.6 } : u, one * 0.45);
    add("mrz", "Coded lines", "They repeat your number, name and date of birth", mrzBox);
  }

  for (const c of codes) add("code", /qr|matrix|aztec/i.test(c.format) ? "QR code" : "Barcode", "It can hold the same number", grow(c.box, Math.max(6, Math.min(c.box.w, c.box.h) * 0.08)));

  const all = chunks(ocr).filter((c) => !mrzBox || inside(c.box, mrzBox) < 0.5);
  const known = [mrzNumber(mrzRows.map((l) => l.text)), ...codes.map((c) => c.text)].filter(Boolean);
  const num = (why, r) => add("number", "Document number", why, pad(r, size, 0.3));
  const runs = all.flatMap((c) => numberRuns(c.words));
  for (const r of runs) {
    if (mrzRows.length && known[0] && alike(r.text, known[0])) num("The same number is in the coded lines", r.box);
    else if (known.some((k) => alike(r.text, k) || (same(r.text).length >= 6 && same(k).includes(same(r.text))))) num("The same number is in the barcode", r.box);
  }
  for (const c of all) {
    if (!NUMBER_LABEL.test(c.text)) continue;
    const right = all.filter((o) => o.line === c.line && o.box.x > c.box.x).slice(0, 1);
    for (const v of [c, ...right, ...near(c, all)]) for (const r of numberRuns(v.words)) num("Printed next to a number label", r.box);
  }

  for (const r of addresses(all)) add("address", "Address", "It looks like a street address", pad(r, size, Math.min(0.3, (0.3 * r.h1) / r.h)));

  // The general detector knows bank cards, National Insurance numbers, phone numbers and emails.
  const built = buildText({ words: all.flatMap((c) => c.words), lines: ((n) => all.map((c) => ({ text: c.text, bbox: c.box, words: c.words.map(() => n++) })))(0) });
  for (const f of detect(built.text)) {
    if (["POSTCODE", "ADDRESS", "NAME", "URL", "IP", "SECRET", "DOB", "NHS", "PASSPORT", "LICENCE", "EXPIRY"].includes(f.type)) continue;
    const ws = built.spans.filter((s) => s.start < f.end && s.end > f.start).map((s) => all.flatMap((c) => c.words)[s.word].bbox);
    if (!ws.length) continue;
    if (["PHONE", "EMAIL"].includes(f.type)) { if (!runs.some((r) => inside(union(ws), r.box) > 0.7)) add("other", f.label, "They may not need it", pad(union(ws), size, 0.3)); }
    else num("It looks like a personal number", union(ws));
  }
  for (const r of runs) num("It looks like a personal number", r.box);
  return out;
}

/**
 * Barcode readers report the strip they scanned, not the whole height of the bars. Grow the box up and down while the
 * rows still look like the bars (many dark/light changes in the same places).
 * @param {{ data: Uint8ClampedArray, width: number, height: number }} img @param {Rect} box
 */
export function growBarcode(img, box) {
  const x0 = Math.max(0, Math.floor(box.x)), x1 = Math.min(img.width, Math.ceil(box.x + box.w)), W = x1 - x0;
  if (W < 20) return box;
  const row = (y) => {
    const g = new Float32Array(W);
    let lo = 255, hi = 0;
    for (let i = 0; i < W; i++) { const o = (y * img.width + x0 + i) * 4, v = img.data[o] * 0.3 + img.data[o + 1] * 0.59 + img.data[o + 2] * 0.11; g[i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo < 40) return 0;
    const mid = (lo + hi) / 2;
    let n = 0;
    for (let i = 1; i < W; i++) if (g[i] > mid !== g[i - 1] > mid) n++;
    return n;
  };
  const cy = Math.min(img.height - 1, Math.max(0, Math.round(box.y + box.h / 2))), want = row(cy) * 0.6;
  if (want < 8) return box;
  let top = cy, bottom = cy, miss = 0;
  for (let y = cy, m = 0; y >= 0 && m < 4; y--) { if (row(y) >= want) { top = y; m = 0; } else m++; }
  for (let y = cy; y < img.height && miss < 4; y++) { if (row(y) >= want) { bottom = y; miss = 0; } else miss++; }
  const y0 = Math.min(top, box.y), y1 = Math.max(bottom + 1, box.y + box.h);
  return { x: box.x, y: y0, w: box.w, h: y1 - y0 };
}

/** The word "signature" on the document, to place the signature box beside it. @returns {Rect|null} */
export function signatureSpot(ocr, size) {
  const w = (ocr?.words || []).find((x) => /signature|signed/i.test(x.text));
  if (!w) return null;
  const h = Math.max(w.bbox.h * 3, size.h * 0.08), width = Math.max(w.bbox.w * 1.6, size.w * 0.22);
  // The label often starts earlier ("Holder's signature"), so start a little to its left.
  return { x: Math.max(0, Math.min(w.bbox.x - w.bbox.w * 0.9, size.w - width)), y: Math.min(w.bbox.y + w.bbox.h * 0.9, size.h - h), w: width, h };
}

/** A rectangle after the picture is turned a quarter clockwise. `size` is the picture before turning. */
export const turnRect = (r, size) => ({ ...r, x: size.h - r.y - r.h, y: r.x, w: r.h, h: r.w });
