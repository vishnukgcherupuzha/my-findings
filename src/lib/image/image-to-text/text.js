// Image to text: pure helpers that turn an OCR result (src/lib/privacy/ocr.js shape) into plain text, find the words
// the reader is unsure of, and build TXT downloads. No engine import, so everything here is unit tested.

/** Languages offered, in menu order. Each one's data is in public/ocr/tessdata-fast-<code>/ (see NOTICE.txt). */
export const LANGS = [
  { code: "eng", label: "English", html: "en" },
  { code: "hin", label: "Hindi", html: "hi" },
  { code: "mal", label: "Malayalam", html: "ml" },
];

/** Words below this confidence (0–100) are highlighted as "may be wrong". */
export const LOW_CONFIDENCE = 60;

/**
 * Lines joined by newlines, with a blank line where the vertical gap before a line is well over a line height
 * (a new paragraph or block).
 * @param {{ lines: { text: string, bbox: { y: number, h: number } }[] }} ocr
 */
export function ocrToText(ocr) {
  let out = "", prev = null;
  for (const l of ocr?.lines || []) {
    if (prev) {
      const gap = l.bbox.y - (prev.bbox.y + prev.bbox.h);
      out += gap > Math.max(prev.bbox.h, l.bbox.h) * 1.5 ? "\n\n" : "\n";
    }
    out += normaliseScript(l.text);
    prev = l;
  }
  return out;
}

// Malayalam: tesseract writes chillu letters the pre-Unicode-5.1 way (consonant + virama + ZWJ) and puts a ZWNJ
// after a word-final virama. Both look the same on screen but break search and copy-paste matching, so they are
// turned into the atomic chillu letters and the stray ZWNJ is dropped.
const CHILLU = { "ണ": "ൺ", "ന": "ൻ", "ര": "ർ", "ല": "ൽ", "ള": "ൾ", "ക": "ൿ" };
export const normaliseScript = (s) => String(s)
  .replace(/([ണനരലളക])\u0D4D\u200D/g, (_, c) => CHILLU[c])
  .replace(/\u0D4D\u200C(?=$|[\s.,;:!?'")\]])/g, "\u0D4D")
  .normalize("NFC");

/** Indexes of words the reader is unsure of. */
export const unsureWords = (ocr, min = LOW_CONFIDENCE) =>
  (ocr?.words || []).flatMap((w, i) => (typeof w.confidence === "number" && w.confidence < min ? [i] : []));

/** Name for one picture's TXT: "scan.jpg" -> "scan.txt". */
export function txtName(name = "") {
  const base = String(name).replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "").trim();
  return `${base || "image-text"}.txt`;
}

/**
 * One TXT for several pictures, each under a header with its file name. Windows line endings are not used;
 * every editor in use today reads "\n".
 * @param {{ name: string, text: string }[]} items
 */
export function combineTxt(items) {
  return items.map((it) => `===== ${it.name} =====\n\n${(it.text || "").replace(/\s+$/, "")}\n`).join("\n");
}

/**
 * Character accuracy of `got` against `want`: 1 - (edit distance / length of want), on NFC text with whitespace
 * collapsed. Used to judge whether a language's OCR is good enough to offer.
 */
export function charAccuracy(want, got) {
  const norm = (s) => [...String(s).normalize("NFC").replace(/\s+/g, " ").trim()];
  const a = norm(want), b = norm(got);
  if (!a.length) return b.length ? 0 : 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.max(0, 1 - prev[b.length] / a.length);
}
