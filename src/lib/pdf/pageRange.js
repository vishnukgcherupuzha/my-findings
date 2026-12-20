// Page range parsing shared by the PDF tools. Pure functions, no browser APIs (unit tested in tests/unit/pageRange.test.js).
//
// Accepts "1-3, 7", "1–3 7" (en dash, spaces as separators), "5-" (5 to the end), "-3" (1 to 3) and "3-1" (backwards).
// Errors are short, friendly sentences that can be shown to the user as they are.

const pagesWord = (n) => `${n} page${n === 1 ? "" : "s"}`;

/**
 * Parse text into ordered groups, one per comma/space separated part. Backwards ranges stay backwards.
 * @param {string} text
 * @param {number} total pages in the PDF
 * @returns {{ groups: Array<{ from: number, to: number, pages: number[] }> } | { error: string }}
 */
export function parseRangeGroups(text, total) {
  const s = String(text ?? "")
    .replace(/[\u2010-\u2015\u2212]/g, "-") // dashes and minus signs
    .replace(/\s*-\s*/g, "-")
    .trim();
  if (!s) return { groups: [] };
  const groups = [];
  for (const part of s.split(/[\s,;]+/)) {
    if (!part) continue;
    const m = part.match(/^(\d*)(-?)(\d*)$/);
    if (!m || (!m[1] && !m[3]) || (!m[2] && !m[1])) return { error: `"${part}" isn't a page or range. Try something like 1-3, 7.` };
    const from = m[1] ? +m[1] : 1;
    const to = m[2] ? (m[3] ? +m[3] : total) : from;
    for (const n of [from, to]) {
      if (n < 1) return { error: "Pages start at 1." };
      if (n > total) return { error: `Page ${n} doesn't exist, this PDF has ${pagesWord(total)}.` };
    }
    const pages = [];
    const step = from <= to ? 1 : -1;
    for (let n = from; n !== to + step; n += step) pages.push(n);
    groups.push({ from, to, pages });
  }
  return { groups };
}

/**
 * Pages in the order typed, repeats kept (for "pick these pages in this order", e.g. Merge).
 * @returns {{ pages: number[] } | { error: string }}
 */
export function parsePageList(text, total) {
  const r = parseRangeGroups(text, total);
  if ("error" in r) return r;
  return { pages: r.groups.flatMap((g) => g.pages) };
}

/**
 * Sorted unique page numbers (for selections, e.g. "Extract pages"). Overlaps and backwards ranges are fine.
 * @returns {{ pages: number[] } | { error: string }}
 */
export function parseRange(text, total) {
  const r = parsePageList(text, total);
  if ("error" in r) return r;
  return { pages: [...new Set(r.pages)].sort((x, y) => x - y) };
}

/** Format page numbers back into a compact range string: [1,2,3,5] -> "1-3, 5". */
export function formatRange(pages, sep = ", ") {
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(j > i ? `${pages[i]}-${pages[j]}` : `${pages[i]}`);
    i = j;
  }
  return out.join(sep);
}

/** Split 1..total into chunks of n pages: chunk(7, 3) -> [[1,2,3],[4,5,6],[7]]. */
export function chunkPages(total, n) {
  const size = Math.max(1, Math.floor(n) || 1);
  const out = [];
  for (let a = 1; a <= total; a += size) out.push(Array.from({ length: Math.min(size, total - a + 1) }, (_, i) => a + i));
  return out;
}

/** File-name label for a list of pages: [1,2,3] -> "pages-1-3", [5] -> "page-5", [1,2,5] -> "pages-1-2_5". */
export function pagesLabel(pages) {
  if (pages.length === 1) return `page-${pages[0]}`;
  const ascending = pages.every((p, i) => i === 0 || p === pages[i - 1] + 1);
  if (ascending) return `pages-${pages[0]}-${pages[pages.length - 1]}`;
  return `pages-${formatRange(pages, "_")}`;
}
