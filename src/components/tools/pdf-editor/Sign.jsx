import { useEffect, useRef, useState } from "react";

const INKS = [["#1C1F16", "Black ink"], ["#1F5FBF", "Blue ink"]];
const PEN = 3.2;

/** Draw strokes (lists of points in CSS px) as smooth lines. */
function paint(ctx, strokes, color, pen) {
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = pen; ctx.lineCap = ctx.lineJoin = "round";
  for (const s of strokes) {
    ctx.beginPath();
    if (s.length < 3) { ctx.arc(s[0].x, s[0].y, pen * 0.7, 0, 7); ctx.fill(); if (s.length < 2) continue; ctx.beginPath(); }
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length - 1; i++) ctx.quadraticCurveTo(s[i].x, s[i].y, (s[i].x + s[i + 1].x) / 2, (s[i].y + s[i + 1].y) / 2);
    ctx.lineTo(s[s.length - 1].x, s[s.length - 1].y);
    ctx.stroke();
  }
}

function bounds(strokes) {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const s of strokes) for (const p of s) { x = Math.min(x, p.x); y = Math.min(y, p.y); r = Math.max(r, p.x); b = Math.max(b, p.y); }
  return { x, y, w: r - x, h: b - y };
}

/** Transparent PNG cropped to the ink, sharp enough for print. */
function toPng(strokes, color, unit) {
  const b = bounds(strokes), k = 3 / unit, m = PEN * unit;
  const x0 = b.x - m, y0 = b.y - m, w = b.w + 2 * m, h = b.h + 2 * m;
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const ctx = c.getContext("2d");
  ctx.scale(k, k); ctx.translate(-x0, -y0);
  paint(ctx, strokes, color, PEN * unit);
  return { src: c.toDataURL("image/png"), w, h };
}

/** Full-screen signing area. onDone({ src, w, h }) gets the signature as a transparent picture. */
export default function SignDialog({ onDone, onClose }) {
  const dlg = useRef(null), cv = useRef(null), strokes = useRef([]), unit = useRef(1), inkRef = useRef(INKS[0][0]);
  const [ink, setInk] = useState(INKS[0][0]);
  const [empty, setEmpty] = useState(true);

  const redraw = () => {
    const c = cv.current, d = devicePixelRatio || 1;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    paint(ctx, strokes.current, inkRef.current, PEN * unit.current);
  };

  useEffect(() => { dlg.current.showModal(); }, []);

  // Turning the phone keeps the signature: scale what is drawn down only as far as the new area needs, and back up when turned back.
  useEffect(() => {
    const c = cv.current;
    const ro = new ResizeObserver(() => {
      const w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio || 1;
      if (!w || !h) return;
      if (strokes.current.length) {
        const b = bounds(strokes.current), pad = 12;
        const k = Math.min(1 / unit.current, (w - 2 * pad) / (b.w || 1), (h - 2 * pad) / (b.h || 1));
        const nx = Math.min(b.x, w - pad - b.w * k), ny = Math.min(b.y, h - pad - b.h * k);
        strokes.current = strokes.current.map((s) => s.map((p) => ({ x: Math.max(pad, nx) + (p.x - b.x) * k, y: Math.max(pad, ny) + (p.y - b.y) * k })));
        unit.current *= k;
      }
      c.width = Math.round(w * d); c.height = Math.round(h * d);
      redraw();
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const at = (e) => { const r = cv.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pen = useRef(null);
  const down = (e) => {
    if (pen.current != null || e.button) return;
    e.preventDefault();
    pen.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    strokes.current.push([at(e)]);
    setEmpty(false);
    redraw();
  };
  const move = (e) => { if (pen.current !== e.pointerId) return; strokes.current[strokes.current.length - 1].push(at(e)); redraw(); };
  const up = (e) => { if (pen.current === e.pointerId) pen.current = null; };

  return (
    <dialog ref={dlg} className="pe-sign" aria-labelledby="pe-sign-h" onClose={onClose}>
      <header>
        <button type="button" className="wb-btn" onClick={() => dlg.current.close()}>Cancel</button>
        <h2 id="pe-sign-h">Your signature</h2>
        <button type="button" className="btn primary go" disabled={empty} onClick={() => { onDone(toPng(strokes.current, ink, unit.current)); dlg.current.close(); }}>Add</button>
      </header>
      <div className="pe-sign-pad">
        <canvas ref={cv} role="img" aria-label="Signing area. Draw your signature here." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {empty && <p aria-hidden="true">Sign here with your finger</p>}
        <hr aria-hidden="true" />
      </div>
      <footer>
        {INKS.map(([c, label]) => (
          <button key={c} type="button" className="ink" aria-label={label} aria-pressed={ink === c} onClick={() => { inkRef.current = c; setInk(c); redraw(); }}><i style={{ background: c }} /></button>
        ))}
        <button type="button" className="wb-btn" disabled={empty} onClick={() => { strokes.current = []; unit.current = 1; setEmpty(true); redraw(); }}>Clear</button>
      </footer>
    </dialog>
  );
}
