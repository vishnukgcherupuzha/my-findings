/** Parse "1-3,5" into sorted unique 1-based page numbers. Returns { pages } or { error }. */
export function parseRange(text, total) {
  const s = String(text || "").trim();
  if (!s) return { pages: [] };
  const set = new Set();
  for (const raw of s.split(",")) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(\d+)\s*(?:-\s*(\d*))?$/);
    if (!m) return { error: `"${part}" isn't a page or range.` };
    const a = +m[1], b = m[2] === undefined ? a : m[2] === "" ? total : +m[2];
    if (a < 1 || b < 1 || a > total || b > total) return { error: `This PDF has ${total} pages.` };
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) set.add(n);
  }
  return { pages: [...set].sort((x, y) => x - y) };
}

/** Format page numbers back into a compact range string: [1,2,3,5] -> "1-3, 5". */
export function formatRange(pages) {
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(j > i ? `${pages[i]}-${pages[j]}` : `${pages[i]}`);
    i = j;
  }
  return out.join(", ");
}
