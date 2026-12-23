// Pure geometry shared by the PDF editor's extraction (convert.js) and its PDF export (contentEdit.js).
// Both must turn PDF.js text items into exactly the same lines, or an edited line can't be found again.

export const CSS_SCALE = 96 / 72; // PDF points -> CSS px
export const r2 = (n) => Math.round(n * 100) / 100;

/** Position of one PDF.js text item in CSS px, or null when the editor skips it. */
export function runBox(item, style, viewTransform, Util) {
  if (!("str" in item) || !item.str.trim()) return null;
  const tx = Util.transform(viewTransform, item.transform);
  let angle = Math.atan2(tx[1], tx[0]);
  if (style.vertical) angle += Math.PI / 2;
  const size = Math.hypot(tx[2], tx[3]);
  if (size < 0.5) return null;
  const ascent = style.ascent ? style.ascent : style.descent ? 1 + style.descent : 0.8;
  const x = angle === 0 ? tx[4] : tx[4] + size * ascent * Math.sin(angle);
  const y = angle === 0 ? tx[5] - size * ascent : tx[5] - size * ascent * Math.cos(angle);
  return { x, y, size, tw: (style.vertical ? item.height : item.width) * CSS_SCALE, angle: r2((angle * 180) / Math.PI) };
}

// PDF.js returns text in fragments (often one per word or glyph run). Join fragments that sit on the
// same baseline with the same style into one line, so each line is a single editable element.
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const sameColor = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 90; };
export function mergeRuns(runs) {
  const out = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (
      last && !last.angle && !r.angle && last.font === r.font && sameColor(last.color, r.color) &&
      Math.abs(last.size - r.size) < 0.6 && Math.abs(last.y - r.y) < r.size * 0.25
    ) {
      const gap = r.x - (last.x + last.tw);
      if (gap > -r.size * 0.3 && gap < r.size * 1.2) {
        last.text += (gap > r.size * 0.12 && !last.text.endsWith(" ") && !r.text.startsWith(" ") ? " " : "") + r.text;
        last.tw = r.x + r.tw - last.x;
        continue;
      }
    }
    out.push({ ...r });
  }
  return out;
}
