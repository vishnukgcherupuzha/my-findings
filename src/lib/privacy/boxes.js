// Screenshot scrubber: pure helpers that turn OCR words + text findings into boxes on the image.
// Coordinates are image pixels of the full-resolution picture, origin top-left.
import { mask, TYPES } from "../detect/index.js";

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ text: string, bbox: Rect, confidence: number, line?: number }} OcrWord */
/** @typedef {{ text: string, bbox: Rect, words: number[] }} OcrLine */
/**
 * @typedef {Rect & { id: string, kind: "text"|"line"|"face"|"manual", type: string, label: string, value: string,
 *   mode: "solid"|"pixelate"|"blur", on: boolean, severity?: string }} Box
 */

/** Short preview of a found value. Keys, tokens and links with tokens are never shown in full (engine's mask). */
export function preview(type, value) {
  if (TYPES[type]?.group === "secret") return mask(value);
  const v = value.replace(/\s+/g, " ").trim();
  return v.length > 48 ? `${v.slice(0, 45)}…` : v;
}

/**
 * Join OCR words into one text (words by spaces, lines by newlines) so the text detector can run on it,
 * remembering where each word sits in that text.
 * @param {{ words: OcrWord[], lines: OcrLine[] }} ocr
 * @returns {{ text: string, spans: { word: number, line: number, start: number, end: number }[] }}
 */
export function buildText(ocr) {
  let text = "";
  const spans = [];
  const lines = ocr.lines?.length ? ocr.lines : [{ words: ocr.words.map((_, i) => i) }];
  lines.forEach((l, li) => {
    if (li) text += "\n";
    l.words.forEach((wi, k) => {
      const w = ocr.words[wi];
      if (!w?.text) return;
      if (k && !text.endsWith("\n")) text += " ";
      spans.push({ word: wi, line: li, start: text.length, end: text.length + w.text.length });
      text += w.text;
    });
  });
  return { text, spans };
}

/** Union of rects. */
export function union(rects) {
  const x = Math.min(...rects.map((r) => r.x)), y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
}

/** Grow a rect by a share of its height (text ascenders, anti-aliasing), clamped to the image. */
export function pad(r, size, share = 0.2) {
  const p = Math.max(2, Math.round(r.h * share));
  const x = Math.max(0, r.x - p), y = Math.max(0, r.y - p);
  return { x, y, w: Math.min(size.w, r.x + r.w + p) - x, h: Math.min(size.h, r.y + r.h + p) - y };
}

/**
 * Boxes for text findings. A finding that touches part of a word covers the whole word (safer than guessing
 * letter widths). A finding that runs over two lines gives one box per line. Ids depend only on the finding's
 * place in the text, so re-running detection (e.g. after adding a word) keeps the user's edits to existing boxes.
 * @param {{ words: OcrWord[], lines: OcrLine[] }} ocr
 * @param {{ text: string, spans: ReturnType<typeof buildText>["spans"] }} built
 * @param {{ type: string, label: string, start: number, end: number, value: string, severity?: string }[]} findings
 * @param {{ w: number, h: number }} size image size, for clamping
 * @param {{ mode?: Box["mode"], prefix?: string }} [opts] prefix: picture id, so ids never match another picture's
 * @returns {Box[]}
 */
export function findingsToBoxes(ocr, built, findings, size, { mode = "solid", prefix = "" } = {}) {
  const out = [];
  findings.forEach((f) => {
    const byLine = new Map();
    for (const s of built.spans) {
      if (s.start < f.end && s.end > f.start) {
        if (!byLine.has(s.line)) byLine.set(s.line, []);
        byLine.get(s.line).push(ocr.words[s.word].bbox);
      }
    }
    [...byLine.values()].forEach((rects, k) => {
      out.push({ id: `${prefix}t${f.start}-${f.end}-${k}`, kind: "text", type: f.type, label: f.label, value: preview(f.type, f.value),
        severity: f.severity, mode, on: true, ...pad(union(rects), size) });
    });
  });
  return out;
}

/** One box per OCR line ("cover all text"), skipping lines already fully inside a text box. */
export function lineBoxes(ocr, size, existing = [], { mode = "solid", prefix = "" } = {}) {
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  return (ocr.lines || [])
    .map((l, i) => ({ l, i, r: pad(l.bbox, size, 0.15) }))
    .filter(({ l }) => l.text.trim())
    .filter(({ l }) => !existing.some((b) => b.on && inside(l.bbox, b)))
    .map(({ l, i, r }) => ({ id: `${prefix}l${i}`, kind: "line", type: "TEXT", label: "Text line", value: preview("TEXT", l.text), mode, on: true, ...r }));
}

/** Face rects -> blur boxes (a face is not text, so blur is fine and looks less heavy). */
export function faceBoxes(faces, size, { mode = "blur", prefix = "" } = {}) {
  return faces.map((f, i) => ({ id: `${prefix}f${i}`, kind: "face", type: "FACE", label: "Face", value: "", mode, on: true, ...pad(f, size, 0.1) }));
}

/** Scale OCR output measured on a resized copy back to full-resolution pixels. */
export function scaleOcr(ocr, k) {
  if (k === 1) return ocr;
  const s = (b) => ({ x: b.x / k, y: b.y / k, w: b.w / k, h: b.h / k });
  return { words: ocr.words.map((w) => ({ ...w, bbox: s(w.bbox) })), lines: ocr.lines.map((l) => ({ ...l, bbox: s(l.bbox) })) };
}

/** Keep a rect inside the image and at least `min` pixels big. */
export function clampRect(r, size, min = 4) {
  const w = Math.max(min, Math.min(size.w, Math.abs(r.w))), h = Math.max(min, Math.min(size.h, Math.abs(r.h)));
  const x0 = r.w < 0 ? r.x + r.w : r.x, y0 = r.h < 0 ? r.y + r.h : r.y;
  return { x: Math.round(Math.max(0, Math.min(size.w - w, x0))), y: Math.round(Math.max(0, Math.min(size.h - h, y0))), w: Math.round(w), h: Math.round(h) };
}

/** Size to work at: the whole picture when the device can hold it, otherwise scaled to `maxArea`. */
export function fitArea(w, h, maxArea) {
  const k = w * h > maxArea ? Math.sqrt(maxArea / (w * h)) : 1;
  return { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)), k };
}

/** Scale for the copy given to OCR: shrink huge pictures, enlarge tiny ones so small text is readable. */
export function ocrScale(w, h, { maxSide = 3200, minSide = 1000 } = {}) {
  const long = Math.max(w, h);
  if (long > maxSide) return maxSide / long;
  if (long < minSide) return Math.min(2, minSide / long);
  return 1;
}
