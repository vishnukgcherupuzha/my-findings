// Screenshot scrubber: tesseract.js result tree -> flat words + lines (pure, no engine import, so it can be unit tested).

const box = (b) => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 });

/** Map tesseract's block tree to flat words + lines. */
export function flatten(page) {
  const words = [], lines = [];
  for (const b of page.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    const idx = [];
    for (const w of l.words || []) {
      const t = (w.text || "").trim();
      if (!t) continue;
      idx.push(words.length);
      words.push({ text: t, bbox: box(w.bbox), confidence: w.confidence, line: lines.length });
    }
    if (idx.length) lines.push({ text: idx.map((i) => words[i].text).join(" "), bbox: box(l.bbox), words: idx });
  }
  return { words, lines };
}
