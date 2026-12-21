// FAKE OCR, for unit tests and development only. Never imported by the tool itself.
// Same signature and result shape as ./ocr.js `recognise`: lays out the given lines of text on a fixed grid,
// so tests know exactly where each word sits. All text in tests is made up.

/**
 * @param {string[]} textLines
 * @param {{ x0?: number, y0?: number, charW?: number, lineH?: number, gap?: number }} [grid]
 */
export function fakeOcr(textLines, { x0 = 10, y0 = 10, charW = 10, lineH = 20, gap = 10 } = {}) {
  const words = [], lines = [];
  textLines.forEach((t, li) => {
    const y = y0 + li * (lineH + gap), idx = [];
    let x = x0;
    for (const m of t.matchAll(/\S+/g)) {
      x = x0 + m.index * charW;
      idx.push(words.length);
      words.push({ text: m[0], bbox: { x, y, w: m[0].length * charW, h: lineH }, confidence: 90, line: lines.length });
    }
    if (idx.length) {
      const first = words[idx[0]].bbox, last = words[idx.at(-1)].bbox;
      lines.push({ text: t.trim().replace(/\s+/g, " "), bbox: { x: first.x, y, w: last.x + last.w - first.x, h: lineH }, words: idx });
    }
  });
  return { words, lines };
}

/** `recognise` stand-in: resolves with fakeOcr(textLines) and reports progress like the real one. */
export const fakeRecognise = (textLines) => async (_image, { onProgress, signal } = {}) => {
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
  onProgress?.({ stage: "read", progress: 1 });
  return fakeOcr(textLines);
};
