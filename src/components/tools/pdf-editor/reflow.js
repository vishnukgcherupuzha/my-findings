// Reflow for converted PDF pages: let a table cell grow and push the rest of the page down,
// spilling onto continuation pages that repeat the original header and footer.
//
// A page background is one flat raster, so the page keeps its original `bg` and gains a list of
// display slices that say which source rows are drawn where:
//   { sy, y, h }               source rows [sy, sy+h) drawn at display y
//   { fill, y, h, by }         a 1-row image (`fill`, data URL) stretched over h px, inserted when cell `by` grew
//   fixed: true                header/footer slices, never moved
// Items in the header/footer get `band: "head" | "foot"` and never move either.
// Everything here is pure (page objects in, page objects out) so it works with undo/redo.

const R = (n) => Math.round(n * 10) / 10;
let seq = 0;
const rid = (p) => `${p}${Date.now().toString(36)}r${(seq++).toString(36)}`;

export const slicesOf = (p) => p.slices || [{ sy: 0, y: 0, h: p.h }];
export const headOf = (p) => p.head ?? 0;
export const footOf = (p) => p.foot ?? p.h;
export const rootOf = (p) => p.contOf || p.id;
const isBody = (it) => !it.band;

/** Default item height when the DOM can't be measured (tests, export). */
export function guessH(it) {
  if (it.type === "text") return it.boxH ?? it.h ?? (it.size || 12) * 1.25 * Math.max(1, String(it.text || "").split("\n").length);
  if (it.type === "table") return (it.cells?.length || 1) * ((it.size || 12) * 1.3 + (it.pad || 6) * 2);
  return it.h || 0;
}

/** Split any slice that straddles display y. */
export function splitAt(slices, y) {
  const out = [];
  for (const s of slices) {
    if (y > s.y + 0.01 && y < s.y + s.h - 0.01) {
      const a = y - s.y;
      out.push({ ...s, h: R(a) });
      out.push(s.fill ? { ...s, y: R(y), h: R(s.h - a) } : { ...s, sy: R(s.sy + a), y: R(y), h: R(s.h - a) });
    } else out.push(s);
  }
  return out;
}

/** Source row drawn at display y (null over fills or empty space). */
export function srcYAt(p, y) {
  const s = slicesOf(p).find((s) => !s.fill && y >= s.y && y < s.y + s.h);
  return s ? s.sy + (y - s.y) : null;
}
export const sliceAt = (p, y) => slicesOf(p).find((s) => y >= s.y && y < s.y + s.h) || null;

/** Record header/footer bands on a page (once). Splits slices there and pins header/footer items. */
export function withBands(p, { head, foot }, hOf = guessH) {
  if (p.foot != null) return p;
  head = R(Math.max(0, head)); foot = R(Math.min(p.h, Math.max(foot, head + 40)));
  const slices = splitAt(splitAt(slicesOf(p), head), foot).map((s) => (s.y < head || s.y >= foot ? { ...s, fixed: true } : s));
  const items = p.items.map((it) => (it.y + hOf(it) <= head + 0.5 ? { ...it, band: "head" } : it.y >= foot - 0.5 ? { ...it, band: "foot" } : it));
  return { ...p, head, foot, slices, items };
}

/** Move body content at or below display y by d (d may be negative). Items in `skip` (id or ids) stay put. */
export function shiftBody(p, Y, d, skip) {
  if (!d) return p;
  const keep = new Set([].concat(skip ?? []));
  const slices = splitAt(slicesOf(p), Y).map((s) => (!s.fixed && s.y >= Y - 0.01 ? { ...s, y: R(s.y + d) } : s));
  const items = p.items.map((it) => (isBody(it) && !keep.has(it.id) && it.y >= Y - 0.01 ? { ...it, y: R(it.y + d) } : it));
  const links = (p.links || []).map((l) => (!l.band && l.y >= Y - 0.01 ? { ...l, y: R(l.y + d) } : l));
  return { ...p, slices, items, links };
}

/**
 * Grow (or shrink) the cell that text item `id` sits in by d px.
 * The cell's interior row (`fill`) is stretched below the text and everything underneath moves down.
 * Shrinking only gives back space this cell added earlier.
 */
export function growCell(p, id, d, fill) {
  const it = p.items.find((x) => x.id === id);
  if (!it || !d) return p;
  const f = slicesOf(p).find((s) => s.fill && s.by === id);
  let next;
  if (f) {
    d = Math.max(d, -f.h);
    next = shiftBody(p, f.y + f.h, d, id);
    next = { ...next, slices: slicesOf(next).map((s) => (s === f || (s.fill && s.by === id) ? { ...s, h: R(s.h + d) } : s)).filter((s) => s.h > 0.05) };
  } else {
    if (d < 0 || !fill) return p;
    const Y = R(it.y + it.boxH);
    next = shiftBody(p, Y, d, id);
    next = { ...next, slices: [...slicesOf(next), { fill, y: Y, h: R(d), by: id }].sort((a, b) => a.y - b.y) };
  }
  return { ...next, items: next.items.map((x) => (x.id === id ? { ...x, boxH: R(x.boxH + d) } : x)) };
}

/* Cells typed into the same table row share one row: the row grows to fit its fullest cell. */
export const rowKey = (it) => it.rowId ?? it.id;
export const rowCells = (p, row) => p.items.filter((x) => x.grow && rowKey(x) === row);
export const rowExt = (p, row) => slicesOf(p).find((s) => s.fill && s.by === row)?.h ?? 0;
/** Height of a cell's text box before its row grew. */
export const baseH = (p, x) => x.boxH0 ?? R(x.boxH - rowExt(p, rowKey(x)));

/**
 * Set how far table row `row` is stretched (ext px below its original bottom).
 * The stretch is one strip (`fill`, the row's interior) under the row; everything below moves.
 */
export function growRow(p, row, ext, fill) {
  const cells = rowCells(p, row);
  if (!cells.length) return p;
  const ids = cells.map((x) => x.id), base = Object.fromEntries(cells.map((x) => [x.id, baseH(p, x)]));
  const f = slicesOf(p).find((s) => s.fill && s.by === row);
  ext = Math.max(0, R(ext));
  const d = R(ext - (f ? f.h : 0));
  if (Math.abs(d) < 0.05) return p;
  let next;
  if (f) {
    next = shiftBody(p, f.y + f.h, d, ids);
    next = { ...next, slices: slicesOf(next).map((s) => (s.fill && s.by === row ? { ...s, h: R(s.h + d) } : s)).filter((s) => s.h > 0.05) };
  } else {
    if (!fill) return p;
    const Y = R(cells[0].y + base[cells[0].id]);
    next = shiftBody(p, Y, d, ids);
    next = { ...next, slices: [...slicesOf(next), { fill, y: Y, h: R(d), by: row }].sort((a, b) => a.y - b.y) };
  }
  return { ...next, items: next.items.map((x) => (base[x.id] != null ? { ...x, boxH0: base[x.id], boxH: R(base[x.id] + ext) } : x)) };
}

/* Row classification at display y: "blank" (empty, safe to cut), "cont" (same as its neighbours,
   e.g. the inside of a table: cutting there just continues the table) or "ink". */
function rowKind(p, y, ctx) {
  const s = slicesOf(p).find((s) => !s.fixed && y >= s.y && y < s.y + s.h);
  if (!s) return "blank";
  if (s.fill) return "cont";
  const info = ctx.rows?.(p.bg);
  if (!info) return "blank";
  const r = Math.floor(s.sy + (y - s.y));
  return info.blank[r] ? "blank" : info.cont[r] ? "cont" : "ink";
}

/** Lowest display y that has body content (ink in the background or an item). */
function contentEnd(p, ctx) {
  let end = headOf(p);
  for (const it of p.items) if (isBody(it) && !it.hidden) end = Math.max(end, it.y + ctx.hOf(it));
  for (const s of slicesOf(p)) {
    if (s.fixed || s.y + s.h <= end) continue;
    if (s.fill) { end = s.y + s.h; continue; }
    const info = ctx.rows?.(p.bg);
    if (!info) continue;
    for (let y = Math.ceil(s.y + s.h) - 1; y >= Math.max(s.y, end); y--) {
      const r = Math.floor(s.sy + (y - s.y));
      if (!info.blank[r]) { end = Math.max(end, y + 1); break; }
    }
  }
  return end;
}

/** Best y to break the page at: a blank row, else a row inside a table, never through an item. */
export function findCut(p, ctx, limit = footOf(p)) {
  const H = headOf(p), body = p.items.filter((it) => isBody(it) && !it.hidden);
  const crosses = (y) => body.some((it) => it.y < y - 0.5 && it.y + ctx.hOf(it) > y + 0.5);
  // A pinned item (a table being typed in) must stay on this page: never cut above it.
  const pin = ctx.pin && body.find((it) => it.id === ctx.pin);
  const lo = Math.max(H + (limit - H) * 0.4, pin ? pin.y + 1 : 0);
  for (const want of ["blank", "cont"]) {
    for (let y = Math.floor(limit); y > lo; y--) if (!crosses(y) && rowKind(p, y, ctx) === want) return y;
  }
  return Math.floor(limit);
}

/** If body content runs into the footer, cut it off. Returns { page, tail, height } or null. */
function spill(p, ctx, joined) {
  const F = footOf(p);
  let end = contentEnd(p, ctx);
  // Drop the empty background that was pushed under the footer.
  const clip = (slices, C) => splitAt(slices, C).filter((s) => s.fixed || s.y < C - 0.01);
  if (end <= F + 1) return { page: { ...p, slices: clip(slicesOf(p), F) }, tail: null };
  const C = findCut(p, ctx, F);
  // Content already continues on the next page: move the whole pushed band, blank space included,
  // so it joins up with what is there exactly (a table split across pages stays one table).
  if (joined) for (const s of slicesOf(p)) if (!s.fixed) end = Math.max(end, s.y + s.h);
  const all = splitAt(slicesOf(p), C);
  const tail = {
    slices: all.filter((s) => !s.fixed && s.y >= C - 0.01 && s.y < end).map((s) => ({ ...s, y: R(s.y - C), h: R(Math.min(s.h, end - s.y)) })),
    items: p.items.filter((it) => isBody(it) && it.y >= C - 0.01).map((it) => ({ ...it, y: R(it.y - C) })),
    links: (p.links || []).filter((l) => !l.band && l.y >= C - 0.01).map((l) => ({ ...l, y: R(l.y - C) })),
  };
  const page = {
    ...p,
    slices: all.filter((s) => s.fixed || s.y < C - 0.01),
    items: p.items.filter((it) => !(isBody(it) && it.y >= C - 0.01)),
    links: (p.links || []).filter((l) => !(!l.band && l.y >= C - 0.01)),
  };
  return { page, tail, height: R(end - C) };
}

/** A new page that repeats the header and footer of `p` with an empty body. */
export function continuationOf(p) {
  const H = headOf(p), F = footOf(p);
  return {
    id: rid("p"), w: p.w, h: p.h, bg: p.bg, thumb: p.thumb, head: H, foot: F, contOf: rootOf(p),
    slices: slicesOf(p).filter((s) => s.fixed),
    items: p.items.filter((it) => it.band).map((it) => ({ ...it, id: rid(it.type[0]) })),
    links: (p.links || []).filter((l) => l.y + l.h <= H || l.y >= F).map((l) => ({ ...l, band: true })),
  };
}

/** Put spilled content at the top of a continuation page's body, pushing its own body down. */
function receive(n, tail, height) {
  const H = headOf(n);
  const pushed = shiftBody(n, H, height);
  return {
    ...pushed,
    slices: [...slicesOf(pushed), ...tail.slices.map((s) => ({ ...s, y: R(s.y + H) }))].sort((a, b) => a.y - b.y),
    items: [...pushed.items, ...tail.items.map((it) => ({ ...it, y: R(it.y + H) }))],
    links: [...(pushed.links || []), ...tail.links.map((l) => ({ ...l, y: R(l.y + H) }))],
  };
}

/**
 * Make page pi (and any pages it spills onto) fit between their header and footer.
 * ctx: { hOf(item) -> height, rows(bg) -> { blank, cont } | null }
 * Returns the new pages array.
 */
export function settle(pages, pi, ctx) {
  ctx = { hOf: guessH, ...ctx };
  const out = [...pages];
  for (let i = pi; i < out.length && i < pi + 50; i++) {
    const r = spill(out[i], ctx, out[i + 1]?.contOf === rootOf(out[i]));
    out[i] = r.page;
    if (!r.tail) break;
    let n = out[i + 1];
    if (!n || n.contOf !== rootOf(out[i])) { n = continuationOf(out[i]); out.splice(i + 1, 0, n); }
    out[i + 1] = receive(n, r.tail, r.height);
  }
  return out;
}

/**
 * Guess the header and footer bands of a page from where its content sits.
 * A footer is a block of content in the bottom ~22% separated from the body by a clear gap;
 * same for a header at the top. Without one we keep a normal page margin.
 * `ink[y]` is true when source row y of the background has something drawn on it.
 */
export function detectBands(p, ink, hOf = guessH) {
  const h = Math.floor(p.h), c = new Uint8Array(h);
  for (let y = 0; y < h; y++) c[y] = ink?.[y] ? 1 : 0;
  for (const it of p.items) {
    if (it.hidden) continue;
    for (let y = Math.max(0, Math.floor(it.y)); y < Math.min(h, Math.ceil(it.y + hOf(it))); y++) c[y] = 1;
  }
  const GAP = 14, LIM = Math.floor(h * 0.22), MARGIN = 48;
  const band = (from, step) => {
    let y = from;
    const stop = from + step * LIM;
    while (y !== stop && !c[y]) y += step;
    if (y === stop) return null;
    let edge = y, gap = 0;
    for (; y !== stop; y += step) {
      if (c[y]) { edge = y; gap = 0; } else if (++gap >= GAP) return edge;
    }
    return null;
  };
  let first = 0; while (first < h && !c[first]) first++;
  let last = h - 1; while (last > 0 && !c[last]) last--;
  const fTop = band(h - 1, -1), hBot = band(0, 1);
  const foot = fTop != null ? fTop - 7 : Math.min(h, Math.max(h - MARGIN, last + 1));
  const head = hBot != null ? hBot + 8 : Math.max(0, Math.min(first, MARGIN));
  return { head, foot };
}
