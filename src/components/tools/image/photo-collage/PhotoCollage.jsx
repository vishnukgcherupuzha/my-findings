// Photo collage maker: 2-9 photos in a grid layout, per-cell pan and zoom, gaps, border, rounded corners, background,
// shape presets, and a high-res export capped by what this browser's canvas can hold. The preview is drawn by the same
// function as the export, so what you see is what you save.
import { UploadArt } from "../../UploadArt.jsx";
import { Progress, Stamp } from "../../Progress.jsx";
import { Nudge } from "../../Nudge.jsx";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, GripVertical, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "../../../ui/Button.jsx";
import { useFileDrop } from "../../pdf/useFileDrop.js";
import { Group, Row, Seg } from "../BatchTool.jsx";
import { decode, save, toBlob } from "../../../../lib/image/core.js";
import { IMAGE_ACCEPT, checkFile, checkPixels, explainDecodeError } from "../../../../lib/image/errors.js";
import { LAYOUTS, SHAPES, cellRects, clamp, coverSource, dragPan, fitLimit, fullDetailSide, getLayout, knownLimit, layoutFor, outputSize, probeCanvas, shapeOf } from "../../../../lib/image/photo-collage/layout.js";
import "./collage.css";

const MAX = 9, SRC_MAX = 4096, FULL_MAX = 8192;
let seq = 0;

/** Draw the collage on a W×H context. */
function paint(x, W, H, s, photos) {
  x.fillStyle = s.bg; x.fillRect(0, 0, W, H);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  const rects = cellRects(getLayout(s.layout), W, H, s.gap / 100, s.border / 100), r = (s.radius / 100) * Math.max(W, H);
  rects.forEach((c, i) => {
    const p = photos[i];
    if (!p) return;
    const { sx, sy, sw, sh } = coverSource(p.w, p.h, c.w, c.h, p.zoom, p.pan);
    x.save();
    if (r > 0) { x.beginPath(); roundRect(x, c.x, c.y, c.w, c.h, Math.min(r, c.w / 2, c.h / 2)); x.clip(); }
    x.drawImage(p.src, sx, sy, sw, sh, c.x, c.y, c.w, c.h);
    x.restore();
  });
}
function roundRect(x, l, t, w, h, r) {
  if (x.roundRect) return x.roundRect(l, t, w, h, r);
  x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}

/** Decoded photo, scaled so its long side is at most SRC_MAX (keeps memory sane with nine phone photos). */
async function load(file) {
  const bmp = await decode(file);
  const k = Math.min(1, SRC_MAX / Math.max(bmp.width, bmp.height));
  if (k === 1) return { src: bmp, w: bmp.width, h: bmp.height };
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return { src: c, w: c.width, h: c.height };
}

function LayoutIcon({ l }) {
  return <svg viewBox="0 0 30 30" aria-hidden="true">{l.cells.map(([x, y, w, h], i) => <rect key={i} x={1 + x * 28 + 0.8} y={1 + y * 28 + 0.8} width={w * 28 - 1.6} height={h * 28 - 1.6} rx="1.5" />)}</svg>;
}

function Range({ label, value, min, max, step = 1, onChange, fmt = (v) => v }) {
  return (
    <Group label={label} grow>
      <input className="pm-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} aria-label={label} style={{ "--v": `${((value - min) / (max - min)) * 100}%` }} />
      <output className="pm-val">{fmt(value)}</output>
    </Group>
  );
}

export default function PhotoCollage() {
  const [photos, setPhotos] = useState([]);
  const [s, setS] = useState({ layout: "2x1", shape: "1:1", gap: 1, border: 1, radius: 0, bg: "#ffffff", size: "4096", format: "image/jpeg" });
  const up = (p) => setS((o) => ({ ...o, ...p }));
  const [sel, setSel] = useState(0);
  const [errors, setErrors] = useState([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [dropOn, setDropOn] = useState(null);
  const [view, setView] = useState({ w: 600 });
  const input = useRef(null), canvas = useRef(null), stage = useRef(null), addAt = useRef(null);
  const layoutName = useId();
  const layout = getLayout(s.layout), shape = shapeOf(s.shape), n = layout.cells.length;
  const used = photos.slice(0, n);
  const hasPhotos = photos.length > 0;

  async function add(files) {
    const list = [...(files || [])];
    if (!list.length) return;
    const room = MAX - photos.length;
    const errs = [];
    if (list.length > room) errs.push(room > 0 ? `A collage takes up to ${MAX} photos, so only the first ${room} were added.` : `A collage takes up to ${MAX} photos. Remove one to add another.`);
    setBusy(true);
    const fresh = [];
    for (const file of list.slice(0, Math.max(0, room))) {
      const bad = checkFile(file, { accept: IMAGE_ACCEPT });
      if (bad) { errs.push(`${file.name}: ${bad}`); continue; }
      try {
        const p = await load(file).catch((e) => { throw new Error(explainDecodeError(e, file)); });
        const big = checkPixels(p.w, p.h);
        if (big) throw new Error(big);
        fresh.push({ id: ++seq, name: file.name, ...p, zoom: 1, pan: { x: 0, y: 0 } });
      } catch (e) { errs.push(`${file.name}: ${e.message}`); }
    }
    setBusy(false);
    setErrors(errs);
    if (!fresh.length) return;
    const at = addAt.current;
    addAt.current = null;
    // Follow the photo count with the layout, unless the user picked a layout of their own.
    if (!photos.length || layoutFor(Math.max(2, photos.length)).id === s.layout) up({ layout: layoutFor(Math.max(2, photos.length + fresh.length)).id });
    setPhotos((old) => {
      const next = [...old];
      if (at !== null && at < next.length) next.splice(at, 0, ...fresh); else next.push(...fresh);
      return next;
    });
  }
  const drag = useFileDrop((_f, all) => add(all));

  // Free decoded photos once they leave the collage (removed or "Start again"), and all of them on unmount.
  const live = useRef([]);
  useEffect(() => {
    const now = photos.map((p) => p.src);
    for (const s of live.current) if (!now.includes(s)) s.close?.();
    live.current = now;
  }, [photos]);
  useEffect(() => () => { for (const s of live.current) s.close?.(); }, []);

  // Preview size follows the stage width; the canvas is drawn at device pixels.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setView({ w: e.contentRect.width }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasPhotos]);
  const maxH = typeof window === "undefined" ? 600 : Math.max(280, window.innerHeight * 0.68);
  const disp = useMemo(() => {
    const w = Math.min(view.w, maxH * shape.r), h = w / shape.r;
    return { w: Math.round(w), h: Math.round(h) };
  }, [view.w, shape.r, maxH]);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(disp.w * dpr); c.height = Math.round(disp.h * dpr);
    paint(c.getContext("2d"), c.width, c.height, s, used);
  });
  const rects = cellRects(layout, disp.w, disp.h, s.gap / 100, s.border / 100);

  // Wheel zooms the photo under the pointer (non-passive, so the page doesn't scroll).
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e) => {
      const cell = e.target.closest?.("[data-cell]");
      if (!cell) return;
      const i = +cell.dataset.cell;
      e.preventDefault();
      setPhotos((ps) => ps.map((p, j) => (j === i ? { ...p, zoom: clamp(p.zoom * Math.exp(-e.deltaY * 0.0015), 1, 5) } : p)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [hasPhotos]);

  const setPhoto = (i, f) => setPhotos((ps) => ps.map((p, j) => (j === i ? { ...p, ...f(p) } : p)));
  const swap = (a, b) => {
    if (a === b || a < 0 || b < 0 || a >= photos.length || b >= photos.length) return;
    setPhotos((ps) => { const n2 = [...ps]; [n2[a], n2[b]] = [n2[b], n2[a]]; return n2; });
    setSel(b);
    setStatus(`Photo moved to cell ${b + 1}.`);
  };
  const remove = (i) => { setPhotos((ps) => ps.filter((_, j) => j !== i)); setSel((v) => Math.max(0, Math.min(v, photos.length - 2))); };

  // Pointer: drag a photo to pan it; drag the grip to swap it with another cell.
  const ptr = useRef(null);
  function down(e, i) {
    if (e.button !== 0 || !photos[i]) return;
    setSel(i);
    const grip = !!e.target.closest(".pc-grip");
    ptr.current = { i, grip, x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    const p = ptr.current;
    if (!p || p.id !== e.pointerId) return;
    if (p.grip) {
      const el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.dataset?.cell !== undefined);
      setDropOn(el ? +el.dataset.cell : null);
      return;
    }
    const k = disp.w / canvas.current.getBoundingClientRect().width;
    const dx = (e.clientX - p.x) * k, dy = (e.clientY - p.y) * k;
    p.x = e.clientX; p.y = e.clientY;
    const r = rects[p.i];
    setPhoto(p.i, (ph) => ({ pan: dragPan(ph.w, ph.h, r.w, r.h, ph.zoom, ph.pan, dx, dy) }));
  }
  function upPtr(e) {
    const p = ptr.current;
    if (!p || p.id !== e.pointerId) return;
    ptr.current = null;
    if (p.grip && dropOn !== null && dropOn < photos.length) swap(p.i, dropOn);
    setDropOn(null);
  }
  function key(e, i) {
    if (!photos[i]) return;
    const step = 0.1, map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (map[e.key] && !e.altKey) {
      e.preventDefault();
      if (e.shiftKey) { const to = i + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1); swap(i, to); setTimeout(() => stage.current?.querySelector(`[data-cell="${to}"]`)?.focus()); return; }
      const [ax, ay] = map[e.key];
      setPhoto(i, (p) => ({ pan: { x: clamp(p.pan.x + ax), y: clamp(p.pan.y + ay) } }));
    } else if (e.key === "+" || e.key === "=") { e.preventDefault(); setPhoto(i, (p) => ({ zoom: clamp(p.zoom * 1.15, 1, 5) })); }
    else if (e.key === "-") { e.preventDefault(); setPhoto(i, (p) => ({ zoom: clamp(p.zoom / 1.15, 1, 5) })); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(i); }
  }

  async function exportIt() {
    if (!used.length) return;
    setBusy(true); setStatus("Making your collage…");
    try {
      const want = s.size === "full" ? Math.min(FULL_MAX, fullDetailSide(layout, shape.r, used)) : +s.size;
      const size = outputSize(shape.r, want);
      let { w, h, capped } = fitLimit(size.w, size.h, knownLimit());
      for (let t = 0; t < 8 && !probeCanvas(w, h); t++) { w = Math.floor(w * 0.8); h = Math.floor(h * 0.8); capped = true; }
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      paint(c.getContext("2d"), w, h, s, used);
      const blob = await toBlob(c, s.format, 0.92);
      c.width = c.height = 0;
      const ext = s.format === "image/png" ? "png" : "jpg";
      save(blob, `collage.${ext}`);
      setStatus(capped ? `Saved at ${w} × ${h} px. That is the largest picture this browser can make on this device (asked for ${size.w} × ${size.h}).` : `Saved collage.${ext}, ${w} × ${h} px.`);
    } catch (e) {
      setStatus(/memory|allocat|too large/i.test(String(e?.message)) ? "This device ran out of memory. Pick a smaller size and try again." : `Couldn't save the collage: ${e?.message || e}`);
    } finally { setBusy(false); }
  }

  const picker = <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />;
  const errList = errors.length > 0 && <div className="tk-alert warn pc-errs" role="alert"><ul>{errors.map((m) => <li key={m}>{m}</li>)}</ul></div>;

  if (!photos.length) {
    return (
      <div className="pmx"><div className="pm-shell">
        <div className={`p2h stage pm-stage${drag ? " drag" : ""}${busy ? " busy" : ""}`}>
          {picker}
          <UploadArt kind="photo" />
          <div className="copy">
            <p className="p2h-t">{drag ? "Drop them. Nothing leaves your device." : busy ? "Opening photos…" : "Drop 2 to 9 photos to make a collage"}</p>
            {busy && <Progress label="Opening photos" />}
            <button type="button" className="btn primary pick" onClick={() => input.current?.click()}>Choose photos</button>
            {errList}
            <ul className="facts"><li><b>Grids and shapes.</b> Side by side, 2 × 2, 1 big and 2 small, square, 4:5 or 9:16.</li><li><b>High resolution.</b> Up to 4096 px or full detail, no watermark.</li></ul>
          </div>
        </div>
      </div></div>
    );
  }

  const cur = photos[sel];
  const dims = (() => { const want = s.size === "full" ? Math.min(FULL_MAX, fullDetailSide(layout, shape.r, used)) : +s.size; const o = outputSize(shape.r, want); return `${o.w} × ${o.h} px`; })();
  return (
    <div className={`tk pm pmx pc${drag ? " drag" : ""}`}>
      {picker}
      <div className="pm-shell pm-shell-flat"><div className="pm-bar">
        <Group label="Layout" grow>
          <div className="pc-layouts" role="radiogroup" aria-label="Layout">
            {LAYOUTS.map((l) => (
              <label key={l.id} className={`pc-lay wb-btn${l.cells.length === photos.length ? " fit" : ""}${s.layout === l.id ? " on" : ""}`} title={`${l.label} (${l.cells.length} photos)`}>
                <input type="radio" name={layoutName} checked={s.layout === l.id} onChange={() => up({ layout: l.id })} aria-label={`${l.label}, ${l.cells.length} photos`} />
                <LayoutIcon l={l} />
              </label>
            ))}
          </div>
        </Group>
        <Row />
        <Group label="Shape"><Seg label="Shape" value={s.shape} onChange={(shape) => up({ shape })} options={SHAPES.map((x) => [x.id, x.label])} /></Group>
        <Row />
        <div className="pc-fine">
        <Range label="Gap" value={s.gap} min={0} max={6} step={0.25} onChange={(gap) => up({ gap })} fmt={(v) => `${v}%`} />
        <Range label="Border" value={s.border} min={0} max={8} step={0.25} onChange={(border) => up({ border })} fmt={(v) => `${v}%`} />
        <Range label="Corners" value={s.radius} min={0} max={6} step={0.25} onChange={(radius) => up({ radius })} fmt={(v) => `${v}%`} />
        <Group label="Background">
          <div className="pm-sws">
            {[["#ffffff", "White"], ["#000000", "Black"], ["#f2efe6", "Cream"]].map(([c, nm]) => <button key={c} type="button" className={`pm-sw${s.bg === c ? " on" : ""}`} style={{ background: c }} aria-label={nm} aria-pressed={s.bg === c} onClick={() => up({ bg: c })} />)}
            <label className="pm-swatch" title="Custom colour"><input type="color" value={s.bg} onChange={(e) => up({ bg: e.target.value })} aria-label="Custom background colour" /><span className="pm-sw-any" /></label>
          </div>
        </Group>
        </div>
      </div></div>

      <div className="pc-work">
        <div className="pc-stage tk-card wb-panel lift tp-land" ref={stage}>
          <div className="pc-canvas" style={{ width: disp.w, height: disp.h }} onPointerMove={move} onPointerUp={upPtr} onPointerCancel={upPtr}>
            <canvas ref={canvas} style={{ width: disp.w, height: disp.h }} role="img" aria-label={`Collage preview: ${layout.label}, ${shape.label}, ${used.length} of ${n} cells filled`} />
            {rects.map((r, i) => {
              const p = photos[i];
              const style = { left: r.x, top: r.y, width: r.w, height: r.h };
              if (!p) return <button key={`e${i}`} type="button" className="pc-cell empty wb-drop" style={style} onClick={() => { addAt.current = i; input.current?.click(); }} aria-label={`Cell ${i + 1} is empty. Add a photo`}><span className="pc-add"><Plus aria-hidden="true" /></span></button>;
              return (
                <div key={p.id} data-cell={i} tabIndex={0} role="button" aria-pressed={sel === i}
                  aria-label={`Cell ${i + 1}: ${p.name}. Drag or use arrow keys to move the photo inside its cell, plus and minus to zoom, Shift and an arrow key to swap cells.`}
                  className={`pc-cell${sel === i ? " sel" : ""}${dropOn === i ? " drop" : ""}`} style={style}
                  onPointerDown={(e) => down(e, i)} onKeyDown={(e) => key(e, i)} onFocus={() => setSel(i)}>
                  <span className="pc-grip" title="Drag to swap with another cell" aria-hidden="true"><GripVertical /></span>
                </div>
              );
            })}
          </div>
          <p className="pc-hint">Drag a photo to move it in its cell. Use the zoom slider to zoom. Drag the handle to swap cells. Or pick a photo and use the buttons.</p>
        </div>

        <div className="pc-side">
          {cur && sel < n ? (
            <section className="tk-card pc-sel" aria-label="Selected photo">
              <p className="pc-sel-t">Cell {sel + 1}: <b>{cur.name}</b></p>
              <Range label="Zoom" value={Math.round(cur.zoom * 100)} min={100} max={500} step={5} onChange={(v) => setPhoto(sel, () => ({ zoom: v / 100 }))} fmt={(v) => `${v}%`} />
              <Nudge label="photo" onMove={(x, y) => setPhoto(sel, (p) => ({ pan: { x: clamp(p.pan.x + x * 0.1), y: clamp(p.pan.y + y * 0.1) } }))} />
              <div className="pc-btns">
                <Button variant="outline" onClick={() => swap(sel, sel - 1)} disabled={sel === 0}><ArrowLeft aria-hidden="true" />Move earlier</Button>
                <Button variant="outline" onClick={() => swap(sel, sel + 1)} disabled={sel >= photos.length - 1}><ArrowRight aria-hidden="true" />Move later</Button>
                <Button variant="outline" onClick={() => setPhoto(sel, () => ({ zoom: 1, pan: { x: 0, y: 0 } }))}><RotateCcw aria-hidden="true" />Reset</Button>
                <Button variant="outline" onClick={() => remove(sel)}><Trash2 aria-hidden="true" />Remove</Button>
              </div>
            </section>
          ) : null}
          {photos.length > n && <p className="tk-alert warn">{photos.length - n} photo{photos.length - n === 1 ? " doesn't" : "s don't"} fit this layout. Pick a layout with more cells, or remove {photos.length - n === 1 ? "it" : "them"}: {photos.slice(n).map((p) => p.name).join(", ")}.</p>}
          {errList}
          <section className="tk-card pc-save" aria-label="Save">
            <Group label="Size"><Seg label="Long side" value={s.size} onChange={(size) => up({ size })} options={[["2048", "2048 px"], ["4096", "4096 px"], ["full", "Full detail"]]} /></Group>
            <Group label="Format"><Seg label="Format" value={s.format} onChange={(format) => up({ format })} options={[["image/jpeg", "JPG"], ["image/png", "PNG"]]} /></Group>
            <p className="pm-meta-note">{dims}{s.size === "full" ? ` (up to ${FULL_MAX} px, as large as your sharpest photo needs)` : ""}. Large sizes are reduced if this browser can't make them.</p>
            <div className="pc-btns">
              <button type="button" className="btn primary" onClick={exportIt} disabled={busy || !used.length}>Save collage</button>
              <Button variant="outline" onClick={() => { addAt.current = null; input.current?.click(); }} disabled={photos.length >= MAX}>Add photos</Button>
              <Button variant="outline" onClick={() => { setPhotos([]); setErrors([]); setStatus(""); setSel(0); }}>Start again</Button>
            </div>
            {busy && <Progress label="Working" />}
            <p className="pc-status" role="status" aria-live="polite">{!busy && /^Saved/.test(status) && <><Stamp /> </>}{status}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
