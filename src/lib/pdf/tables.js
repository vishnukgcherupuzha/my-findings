// Table detection for PDF -> Word. Pure functions (no DOM), so they are unit-tested in Node.
//
// 1. findRules(): scan the text-free page background for thin dark horizontal / vertical strokes (ruling lines).
// 2. buildTables(): group strokes that touch into grids; each grid becomes a table with column/row lines,
//    merged cells (where an inner border is missing) and per-side borders.
// Units: rules come back in CSS px (page model units).

const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/**
 * @param {{data:Uint8ClampedArray|number[], width:number, height:number}} img  RGBA pixels of the background
 * @param {number} S  pixels per CSS px
 * @returns {{h:{y:number,x1:number,x2:number,t:number,color:string}[], v:{x:number,y1:number,y2:number,t:number,color:string}[]}}
 */
export function findRules(img, S, { minLen = 24, maxThick = 3.2, dark = 185 } = {}) {
  const { data, width: W, height: H } = img;
  const ink = new Uint8Array(W * H);
  for (let p = 0, i = 0; p < W * H; p++, i += 4) ink[p] = data[i + 3] > 128 && lum(data, i) < dark ? 1 : 0;
  const minPx = Math.round(minLen * S), maxT = Math.max(2, Math.round(maxThick * S));

  // Raw runs per scanline, then stack runs on consecutive lines into strokes.
  const strokes = (horizontal) => {
    const A = horizontal ? H : W, B = horizontal ? W : H;
    const at = horizontal ? (a, b) => ink[a * W + b] : (a, b) => ink[b * W + a];
    const open = [], done = [];
    for (let a = 0; a < A; a++) {
      const runs = [];
      for (let b = 0; b < B; ) {
        if (!at(a, b)) { b++; continue; }
        let e = b;
        while (e < B && (at(a, e) || (e + 1 < B && at(a, e + 1)))) e++; // tolerate 1px gaps (anti-aliasing)
        if (e - b >= minPx) runs.push([b, e]);
        b = e + 1;
      }
      for (const s of open) s.hit = false;
      for (const [b, e] of runs) {
        const s = open.find((o) => !o.hit && o.a2 === a - 1 && Math.abs(o.b1 - b) <= 2 * S && Math.abs(o.b2 - e) <= 2 * S);
        if (s) { s.a2 = a; s.b1 = Math.min(s.b1, b); s.b2 = Math.max(s.b2, e); s.hit = true; }
        else open.push({ a1: a, a2: a, b1: b, b2: e, hit: true });
      }
      for (let k = open.length - 1; k >= 0; k--) if (!open[k].hit) done.push(...open.splice(k, 1));
    }
    done.push(...open);
    // Thick bands are filled areas, not lines.
    return done.filter((s) => s.a2 - s.a1 + 1 <= maxT);
  };

  const colorOf = (x, y) => {
    const i = (Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4;
    return [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("");
  };
  const h = strokes(true).map((s) => ({
    y: (s.a1 + s.a2 + 1) / 2 / S, x1: s.b1 / S, x2: (s.b2 + 1) / S, t: (s.a2 - s.a1 + 1) / S,
    color: colorOf((s.b1 + s.b2) / 2, (s.a1 + s.a2) / 2),
  }));
  const v = strokes(false).map((s) => ({
    x: (s.a1 + s.a2 + 1) / 2 / S, y1: s.b1 / S, y2: (s.b2 + 1) / S, t: (s.a2 - s.a1 + 1) / S,
    color: colorOf((s.a1 + s.a2) / 2, (s.b1 + s.b2) / 2),
  }));
  return { h, v };
}

// Cluster sorted numbers that are within tol of each other; returns cluster means.
function cluster(nums, tol) {
  const s = [...nums].sort((a, b) => a - b), out = [];
  let g = [];
  for (const n of s) {
    if (g.length && n - g[g.length - 1] > tol) { out.push(g.reduce((a, b) => a + b, 0) / g.length); g = []; }
    g.push(n);
  }
  if (g.length) out.push(g.reduce((a, b) => a + b, 0) / g.length);
  return out;
}

/**
 * Turn ruling strokes into tables.
 * @returns {Array<{x:number,y:number,w:number,h:number,xs:number[],ys:number[],
 *   cells:Array<{r:number,c:number,rs:number,cs:number,x:number,y:number,w:number,h:number,
 *   borders:{top:any,bottom:any,left:any,right:any}}>}>}
 */
export function buildTables({ h, v }, { tol = 3, minCell = 6 } = {}) {
  // Union-find over strokes that touch.
  const all = [...h.map((s) => ({ ...s, kind: "h" })), ...v.map((s) => ({ ...s, kind: "v" }))];
  const parent = all.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const touch = (a, b) => {
    if (a.kind === b.kind) {
      if (a.kind === "h") return Math.abs(a.y - b.y) <= tol && a.x1 <= b.x2 + tol && b.x1 <= a.x2 + tol;
      return Math.abs(a.x - b.x) <= tol && a.y1 <= b.y2 + tol && b.y1 <= a.y2 + tol;
    }
    const [H, V] = a.kind === "h" ? [a, b] : [b, a];
    return V.x >= H.x1 - tol && V.x <= H.x2 + tol && H.y >= V.y1 - tol && H.y <= V.y2 + tol;
  };
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (touch(all[i], all[j])) parent[find(i)] = find(j);
  const groups = new Map();
  all.forEach((s, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(s); });

  const tables = [];
  for (const g of groups.values()) {
    const hs = g.filter((s) => s.kind === "h"), vs = g.filter((s) => s.kind === "v");
    if (hs.length < 2 || vs.length < 2) continue;
    const ys = cluster(hs.map((s) => s.y), tol), xs = cluster(vs.map((s) => s.x), tol);
    if (ys.length < 2 || xs.length < 2) continue;
    const x0 = xs[0], x1 = xs[xs.length - 1], y0 = ys[0], y1 = ys[ys.length - 1];
    if (x1 - x0 < 30 || y1 - y0 < 10) continue;

    // Is a border drawn along [a,b] at the given line position?
    const covered = (segs, a, b) => {
      const iv = segs.map(([p, q]) => [Math.max(p, a), Math.min(q, b)]).filter(([p, q]) => q > p).sort((m, n) => m[0] - n[0]);
      let len = 0, end = a;
      for (const [p, q] of iv) { if (q > end) { len += q - Math.max(p, end); end = q; } }
      return len >= (b - a) * 0.6;
    };
    const hAt = (y, a, b) => { const segs = hs.filter((s) => Math.abs(s.y - y) <= tol); return covered(segs.map((s) => [s.x1, s.x2]), a, b) ? segs[0] : null; };
    const vAt = (x, a, b) => { const segs = vs.filter((s) => Math.abs(s.x - x) <= tol); return covered(segs.map((s) => [s.y1, s.y2]), a, b) ? segs[0] : null; };

    const R = ys.length - 1, C = xs.length - 1;
    if (xs.some((x, i) => i && x - xs[i - 1] < minCell) || ys.some((y, i) => i && y - ys[i - 1] < minCell)) continue;
    // Merge grid cells across missing inner borders (union-find on cells), keep only rectangular groups.
    const cp = Array.from({ length: R * C }, (_, i) => i);
    const cf = (i) => (cp[i] === i ? i : (cp[i] = cf(cp[i])));
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      if (c + 1 < C && !vAt(xs[c + 1], ys[r], ys[r + 1])) cp[cf(r * C + c)] = cf(r * C + c + 1);
      if (r + 1 < R && !hAt(ys[r + 1], xs[c], xs[c + 1])) cp[cf(r * C + c)] = cf((r + 1) * C + c);
    }
    const spans = new Map();
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const k = cf(r * C + c), s = spans.get(k) || { r1: r, r2: r, c1: c, c2: c, n: 0 };
      s.r1 = Math.min(s.r1, r); s.r2 = Math.max(s.r2, r); s.c1 = Math.min(s.c1, c); s.c2 = Math.max(s.c2, c); s.n++;
      spans.set(k, s);
    }
    let ok = true;
    for (const s of spans.values()) if (s.n !== (s.r2 - s.r1 + 1) * (s.c2 - s.c1 + 1)) ok = false;
    if (!ok) { // irregular merge: fall back to plain grid
      spans.clear();
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) spans.set(r * C + c, { r1: r, r2: r, c1: c, c2: c });
    }
    const border = (seg) => (seg ? { size: Math.max(2, Math.round(seg.t * 6)), color: seg.color, t: seg.t } : null); // px -> eighths of a point
    const cells = [...spans.values()].map((s) => {
      const cx1 = xs[s.c1], cx2 = xs[s.c2 + 1], cy1 = ys[s.r1], cy2 = ys[s.r2 + 1];
      return {
        r: s.r1, c: s.c1, rs: s.r2 - s.r1 + 1, cs: s.c2 - s.c1 + 1, x: cx1, y: cy1, w: cx2 - cx1, h: cy2 - cy1,
        borders: { top: border(hAt(cy1, cx1, cx2)), bottom: border(hAt(cy2, cx1, cx2)), left: border(vAt(cx1, cy1, cy2)), right: border(vAt(cx2, cy1, cy2)) },
      };
    }).sort((a, b) => a.r - b.r || a.c - b.c);
    tables.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, xs, ys, cells });
  }
  // Nested grids. A plain frame (1 cell) around other tables is just a page border: drop it and keep the inner
  // tables. Otherwise (a small box inside a real table's cell) keep the outer table only.
  const inside = (t, o) => o !== t && o.x <= t.x + 1 && o.y <= t.y + 1 && o.x + o.w >= t.x + t.w - 1 && o.y + o.h >= t.y + t.h - 1 && o.w * o.h > t.w * t.h;
  // Single boxes are decoration (callouts, frames), not tables: they stay in the background.
  return tables
    .filter((t) => t.cells.length > 1)
    .filter((t) => !tables.some((o) => inside(t, o) && o.cells.length > 1))
    .sort((a, b) => a.y - b.y);
}
