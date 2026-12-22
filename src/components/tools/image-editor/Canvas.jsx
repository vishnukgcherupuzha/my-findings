// Picmend editor: the canvas view. Shows the rendered photo, handles pointer input for every tool
// (select/move/resize, draw, shapes, blur boxes, crop handles, eraser brush), wheel and pinch zoom.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { dragCrop } from "../../../lib/image/editor/geometry.js";
import { bounds, norm } from "../../../lib/image/editor/render.js";

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** Hit test from the top-most object down. Returns the object or null. */
function hit(objects, x, y, tol) {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (o.type === "line" || o.type === "arrow") {
      const L2 = o.w * o.w + o.h * o.h || 1;
      const t = Math.max(0, Math.min(1, ((x - o.x) * o.w + (y - o.y) * o.h) / L2));
      if (Math.hypot(x - (o.x + t * o.w), y - (o.y + t * o.h)) <= Math.max(tol, o.width)) return o;
      continue;
    }
    if (o.pts) {
      for (let k = 0; k < o.pts.length; k += 2) if (Math.hypot(x - o.pts[k], y - o.pts[k + 1]) <= Math.max(tol, o.width)) return o;
      continue;
    }
    const b = bounds(o);
    if (x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol) return o;
  }
  return null;
}

export default function Canvas({ canvas, version, doc, W, H, tool, sel, setSel, zoom, setZoom, fitKey, commit, opts, onTextCreate, compare, cropping, strokes, setStrokes, compact, pads, onTap }) {
  const wrapRef = useRef(null), viewRef = useRef(null), boxRef = useRef(null);
  const drag = useRef(null);
  const pointers = useRef(new Map());
  const [draft, setDraft] = useState(null); // object being created
  const [cropDraft, setCropDraft] = useState(null);
  const [pan, setPan] = useState({ x: 0, y: 0 }); // free drag offset, so the photo follows the mouse at any zoom
  const [hover, setHover] = useState(null); // eraser brush outline under the pointer
  const [loupe, setLoupe] = useState(null); // phone: magnifier next to the finger { x, y (image), cx, cy (stage) }
  const pinch = useRef(null); // the image point that has to stay under the two fingers
  const [pinchTick, setPinchTick] = useState(0);
  const painting = tool === "redact" && opts.redactShape === "brush"; // blur by painting instead of boxes
  const redactW = (opts.redactSize ?? 60) * Math.max(W, H) / 1000;
  const brush = (opts.eraseSize ?? 40) * Math.max(W, H) / 1000; // eraser brush width in image px

  // Visible area: whole turned image while cropping, otherwise the crop rect.
  const area = cropping ? { x: 0, y: 0, w: W, h: H } : doc.crop;

  // Fit on load, on crop/rotate changes and when the container resizes.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      // Matches .ie-pad padding (sides, and top + room for the floating view bar), plus breathing room.
      const ph = innerWidth < 768 ? 36 : 80, pv = innerWidth < 768 ? 14 + 70 + 8 : 32 + 84 + 8;
      if (compact) {
        setPan({ x: 0, y: 0 });
        setZoom(Math.max(0.02, Math.min((r.width - pads[1] - pads[3]) / area.w, (r.height - pads[0] - pads[2]) / area.h, 4)));
        return;
      }
      setZoom(Math.max(0.02, Math.min((r.width - ph) / area.w, (r.height - pv) / area.h, 4)));
    };
    fit();
    setPan({ x: 0, y: 0 });
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitKey, area.w, area.h, cropping, compact]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pinch: after the new zoom is laid out, shift the photo so the point between the fingers stays under them.
  useLayoutEffect(() => {
    const t = pinch.current;
    if (!t) return;
    const r = boxRef.current.getBoundingClientRect();
    const dx = t.cx - (r.left + (t.x - area.x) * zoom), dy = t.cy - (r.top + (t.y - area.y) * zoom);
    if (Math.abs(dx) + Math.abs(dy) > 0.5) setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
  }, [zoom, pinchTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paint the rendered canvas into the visible <canvas>.
  useEffect(() => {
    const v = viewRef.current;
    if (!v || !canvas) return;
    if (v.width !== canvas.width || v.height !== canvas.height) { v.width = canvas.width; v.height = canvas.height; }
    const x = v.getContext("2d");
    x.clearRect(0, 0, v.width, v.height);
    x.drawImage(canvas, 0, 0);
  }, [canvas, version]);

  // Ctrl/⌘ + wheel or trackpad pinch zooms.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((z) => Math.max(0.02, Math.min(16, z * Math.exp(-e.deltaY * 0.01))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setZoom]);

  const toImg = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom + area.x, y: (e.clientY - r.top) / zoom + area.y };
  };

  /** Put back what one finger moved before the second finger landed. */
  const undoDrag = (d) => {
    setDraft(null); setCropDraft(null); setLoupe(null);
    if ((d?.kind === "move" || d?.kind === "resize") && d.moved) commit((doc) => ({ ...doc, objects: doc.objects.map((x) => (x.id === d.o.id ? d.o : x)) }), `${d.kind === "move" ? "move" : "rs"}-${d.o.id}`);
  };
  const showLoupe = (e, p) => {
    if (e.pointerType !== "touch" || !(tool === "eraser" || tool === "draw" || painting)) return;
    const r = wrapRef.current.getBoundingClientRect();
    setLoupe({ ...p, cx: e.clientX - r.left, cy: e.clientY - r.top, sw: r.width });
  };

  function down(e) {
    if (e.button > 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // Two fingers: pinch zoom, cancel whatever one finger started.
      const [a, b] = [...pointers.current.values()];
      undoDrag(drag.current);
      const mid = toImg({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      drag.current = { kind: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom, ...mid };
      return;
    }
    if (pointers.current.size > 2) return;
    const p = toImg(e);
    const tol = (compact ? 16 : 8) / zoom;
    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (cropping) {
      const h = e.target.dataset?.h || (p.x >= doc.crop.x && p.x <= doc.crop.x + doc.crop.w && p.y >= doc.crop.y && p.y <= doc.crop.y + doc.crop.h ? "move" : null);
      if (h) drag.current = { kind: "crop", h, p, crop: doc.crop };
      return;
    }
    const handle = e.target.dataset?.h;
    const cur = doc.objects.find((o) => o.id === sel);
    if (handle && cur && !painting) { drag.current = { kind: "resize", h: handle, p, o: cur, b: bounds(cur) }; return; }

    if (tool === "eraser") { setDraft({ type: "erase", pts: [p.x, p.y], width: brush }); drag.current = { kind: "draw" }; showLoupe(e, p); return; }
    if (painting) { setSel(null); setDraft({ type: "redact", mode: opts.redactMode, amount: opts.redactAmount, pts: [p.x, p.y], width: redactW }); drag.current = { kind: "draw" }; showLoupe(e, p); return; }
    if (tool === "draw") {
      const o = { type: "draw", pts: [p.x, p.y], color: opts.drawColor, width: opts.drawWidth / zoom * (opts.drawScale ?? 1), marker: opts.marker };
      o.width = opts.drawWidth * Math.max(W, H) / 1000;
      setDraft(o); drag.current = { kind: "draw" }; showLoupe(e, p); return;
    }
    if (tool === "shapes" || tool === "redact") {
      const o = tool === "redact"
        ? { type: "redact", mode: opts.redactMode, amount: opts.redactAmount, x: p.x, y: p.y, w: 0, h: 0 }
        : { type: opts.shape, x: p.x, y: p.y, w: 0, h: 0, color: opts.shapeColor, fill: opts.shapeFill ? opts.shapeColor : null, width: opts.shapeFill && (opts.shape === "rect" || opts.shape === "ellipse") ? 0 : opts.shapeWidth * Math.max(W, H) / 1000, radius: opts.shape === "rect" ? Math.max(W, H) / 200 : 0 };
      // Clicking an existing object with the same tool selects it instead of drawing a new one.
      const t = hit(doc.objects, p.x, p.y, tol);
      if (t && (t.type === "redact") === (tool === "redact")) { setSel(t.id); drag.current = { kind: "move", p, o: t, sx: e.clientX, sy: e.clientY }; return; }
      setDraft(o); drag.current = { kind: "create", p }; return;
    }
    const t = hit(doc.objects, p.x, p.y, tol);
    // Touch waits for the finger to lift, so the first finger of a pinch never adds text.
    if (tool === "text" && !t) { if (e.pointerType === "touch") { drag.current = { kind: "tap", x: e.clientX, y: e.clientY, p, had: !!sel }; setSel(null); } else onTextCreate(p); return; }
    if (t) { setSel(t.id); drag.current = { kind: "move", p, o: t, sx: e.clientX, sy: e.clientY }; }
    else { setSel(null); drag.current = { kind: "pan", x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; }
  }

  function move(e) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (tool === "eraser" && e.pointerType !== "touch") setHover(toImg(e));
    const d = drag.current;
    if (!d) return;
    if (d.kind === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!b) return;
      pinch.current = { x: d.x, y: d.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      setZoom(Math.max(0.02, Math.min(16, d.z * Math.hypot(a.x - b.x, a.y - b.y) / d.d)));
      setPinchTick((n) => n + 1);
      return;
    }
    // A finger is never quite still: under 6 px it is a tap, not a move.
    if (e.pointerType === "touch" && ["tap", "move"].includes(d.kind) && !d.moved && Math.hypot(e.clientX - (d.x ?? d.sx), e.clientY - (d.y ?? d.sy)) < 6) return;
    d.moved = true;
    if (d.kind === "tap") { drag.current = { kind: "pan", x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; return; }
    if (d.kind === "pan") { setPan({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }); wrapRef.current.classList.add("panning"); return; }
    const p = toImg(e);
    if (d.kind === "draw") showLoupe(e, p);
    if (d.kind === "crop") {
      const r = opts.cropRatio > 0 ? opts.cropRatio : opts.cropRatio === -1 ? W / H : 0;
      setCropDraft(dragCrop(d.crop, d.h, p.x - d.p.x, p.y - d.p.y, W, H, r));
      return;
    }
    if (d.kind === "draw") {
      setDraft((o) => {
        const lx = o.pts.at(-2), ly = o.pts.at(-1);
        return Math.hypot(p.x - lx, p.y - ly) < 1.5 / zoom ? o : { ...o, pts: [...o.pts, p.x, p.y] };
      });
      return;
    }
    if (d.kind === "create") {
      let w = p.x - d.p.x, h = p.y - d.p.y;
      if (e.shiftKey && draft && (draft.type === "rect" || draft.type === "ellipse")) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
      setDraft((o) => ({ ...o, w, h }));
      return;
    }
    if (d.kind === "move") {
      const dx = p.x - d.p.x, dy = p.y - d.p.y;
      const o = d.o;
      const patch = o.pts ? { pts: o.pts.map((v, i) => v + (i % 2 ? dy : dx)) } : { x: o.x + dx, y: o.y + dy };
      commit((doc) => ({ ...doc, objects: doc.objects.map((x) => (x.id === o.id ? { ...x, ...patch } : x)) }), `move-${o.id}`);
      return;
    }
    if (d.kind === "resize") {
      const { o, b, h } = d;
      const dx = p.x - d.p.x, dy = p.y - d.p.y;
      if (o.type === "line" || o.type === "arrow") {
        // Handles on line ends: "nw" = start, "se" = end.
        const patch = h === "nw" ? { x: o.x + dx, y: o.y + dy, w: o.w - dx, h: o.h - dy } : { w: o.w + dx, h: o.h + dy };
        commit((doc) => ({ ...doc, objects: doc.objects.map((x) => (x.id === o.id ? { ...x, ...patch } : x)) }), `rs-${o.id}`);
        return;
      }
      let nx = b.x, ny = b.y, nw = b.w, nh = b.h;
      if (h.includes("w")) { nx = b.x + dx; nw = b.w - dx; }
      if (h.includes("e")) nw = b.w + dx;
      if (h.includes("n")) { ny = b.y + dy; nh = b.h - dy; }
      if (h.includes("s")) nh = b.h + dy;
      nw = Math.max(8, nw); nh = Math.max(8, nh);
      let patch;
      if (o.type === "text" || o.pts) {
        const k = h.length === 2 ? Math.max(nw / b.w, nh / b.h) : h === "e" || h === "w" ? nw / b.w : nh / b.h;
        const ax = h.includes("w") ? b.x + b.w : b.x, ay = h.includes("n") ? b.y + b.h : b.y;
        if (o.type === "text") {
          const size = Math.max(6, o.size * k);
          const ox = ax + (o.x - ax) * k, oy = ay + (o.y - ay) * k;
          patch = { size, x: ox, y: oy };
        } else patch = { pts: o.pts.map((v, i) => (i % 2 ? ay + (v - ay) * k : ax + (v - ax) * k)), width: o.width * k };
      } else patch = { x: nx, y: ny, w: nw, h: nh };
      commit((doc) => ({ ...doc, objects: doc.objects.map((x) => (x.id === o.id ? { ...x, ...patch } : x)) }), `rs-${o.id}`);
    }
  }

  function up(e) {
    pointers.current.delete(e.pointerId);
    setLoupe(null);
    const d = drag.current;
    if (d?.kind === "pinch") { pinch.current = null; if (pointers.current.size === 0) drag.current = null; return; }
    drag.current = null;
    wrapRef.current?.classList.remove("panning");
    if (!d) return;
    if (d.kind === "tap") { if (e.type === "pointerup" && !d.had) onTextCreate(d.p); return; }
    if (d.kind === "move" && !d.moved && e.type === "pointerup") onTap?.(d.o);
    if (d.kind === "crop" && cropDraft) { const c = cropDraft; setCropDraft(null); commit((doc) => ({ ...doc, crop: c })); return; }
    if (d.kind === "draw" && draft?.type === "erase") { const o = draft; setDraft(null); setStrokes?.((s) => [...s, o]); return; }
    if ((d.kind === "draw" || d.kind === "create") && draft) {
      const o = draft; setDraft(null);
      const tiny = !o.pts && Math.hypot(o.w, o.h) < 6 / zoom;
      if (tiny) return;
      const r = o.type === "rect" || o.type === "ellipse" || (o.type === "redact" && !o.pts) ? { ...o, ...norm(o) } : o;
      commit((doc) => {
        const id = `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        queueMicrotask(() => setSel(o.type === "draw" ? null : id));
        return { ...doc, objects: [...doc.objects, { id, opacity: 1, ...r }] };
      });
      return;
    }
    commit(null, "seal");
  }

  const crop = cropDraft ?? doc.crop;
  const selObj = !cropping && !painting && doc.objects.find((o) => o.id === sel);
  const z = zoom;
  const live = draft;
  const box = { width: area.w * z, height: area.h * z };
  const cw = canvas ? canvas.width : 1;
  const sc = (W * z) / cw; // canvas pixels -> CSS pixels

  return (
    <>
    <div ref={wrapRef} className={`ie-wrap tool-${tool}${cropping ? " cropping" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setHover(null)}>
      <div className="ie-pad" style={{ transform: pan.x || pan.y ? `translate(${pan.x}px, ${pan.y}px)` : undefined, padding: compact ? pads.map((v) => `${v}px`).join(" ") : undefined }}>
        <div ref={boxRef} className={`ie-box${doc.cutout && !doc.bg ? " ie-checker" : ""}`} style={box}>
          <canvas ref={viewRef} className="ie-canvas" style={{ width: W * z, height: H * z, transform: `translate(${-area.x * z}px, ${-area.y * z}px)`,
            // Handles may stick out of the photo on phones, so the canvas itself hides the cropped-away part.
            clipPath: compact ? `inset(${area.y * z}px ${Math.max(0, W - area.x - area.w) * z}px ${Math.max(0, H - area.y - area.h) * z}px ${area.x * z}px)` : undefined }} aria-label={`Your photo, ${Math.round(doc.crop.w)} by ${Math.round(doc.crop.h)} pixels, with ${doc.objects.length} added item${doc.objects.length === 1 ? "" : "s"}`} role="img" />
          <svg className="ie-over" width={box.width} height={box.height} viewBox={`${area.x} ${area.y} ${area.w} ${area.h}`} preserveAspectRatio="none">
            {tool === "eraser" && (strokes?.length > 0 || live) && (
              <g className="ie-mask" opacity=".5" aria-hidden="true">{[...(strokes ?? []), ...(live ? [live] : [])].map((o, i) => <LiveShape key={i} o={o} z={z} />)}</g>
            )}
            {live && live.type !== "erase" && <LiveShape o={live} z={z} />}
            {tool === "eraser" && hover && <circle className="ie-brush" cx={hover.x} cy={hover.y} r={brush / 2} strokeWidth={1.5 / z} />}
            {cropping && <CropUi c={crop} W={W} H={H} z={z} big={compact} />}
            {selObj && <SelUi o={selObj} z={z} big={compact} />}
          </svg>
          {compare && <span className="ie-tag">Original</span>}
        </div>
      </div>
      <span hidden>{sc}</span>
    </div>
    {loupe && canvas && <Loupe at={loupe} canvas={canvas} W={W} z={z} painted={tool === "eraser" ? [...(strokes ?? []), ...(live ? [live] : [])] : live ? [live] : []}
      ring={tool === "eraser" ? brush : painting ? redactW : opts.drawWidth * Math.max(W, H) / 1000} />}
    </>
  );
}

const LOUPE = 112;
/** Magnifier: twice the on-screen size, above the finger (beside it when there is no room above). */
function Loupe({ at, canvas, W, z, painted, ring }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, dpr = Math.min(2, devicePixelRatio || 1), k = 2 * z * dpr; // loupe pixels per image pixel
    c.width = c.height = LOUPE * dpr;
    const x = c.getContext("2d"), half = c.width / 2;
    x.setTransform(k, 0, 0, k, half - at.x * k, half - at.y * k);
    x.drawImage(canvas, 0, 0, W, (W * canvas.height) / canvas.width);
    x.lineCap = "round"; x.lineJoin = "round";
    for (const o of painted) {
      x.strokeStyle = o.type === "draw" ? o.color : "#3FA7C9"; x.globalAlpha = o.type !== "draw" ? 0.5 : o.marker ? 0.45 : 1; x.lineWidth = o.width;
      x.beginPath(); x.moveTo(o.pts[0], o.pts[1]);
      if (o.pts.length === 2) x.lineTo(o.pts[0] + 0.01, o.pts[1]);
      for (let i = 2; i < o.pts.length; i += 2) x.lineTo(o.pts[i], o.pts[i + 1]);
      x.stroke();
    }
    x.globalAlpha = 1; x.lineWidth = (1.5 * dpr) / k; x.strokeStyle = "#fff";
    x.beginPath(); x.arc(at.x, at.y, ring / 2, 0, Math.PI * 2); x.stroke();
  });
  const above = at.cy > LOUPE + 48;
  const left = above ? at.cx - LOUPE / 2 : at.cx > at.sw / 2 ? at.cx - LOUPE - 48 : at.cx + 48;
  return <canvas ref={ref} className="ie-loupe" aria-hidden="true" style={{ left: Math.max(8, Math.min(at.sw - LOUPE - 8, left)), top: above ? at.cy - LOUPE - 40 : Math.max(8, at.cy - LOUPE / 2) }} />;
}

function LiveShape({ o, z }) {
  const sw = 1.5 / z;
  if (o.type === "erase") {
    const d = o.pts.reduce((s, v, i) => s + (i % 2 ? `${v} ` : `${i ? "L" : "M"}${v},`), "") + (o.pts.length === 2 ? `L${o.pts[0] + 0.01},${o.pts[1]}` : "");
    return <path d={d} fill="none" stroke="#3FA7C9" strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" />;
  }
  if (o.pts) {
    const d = o.pts.reduce((s, v, i) => s + (i % 2 ? `${v} ` : `${i ? "L" : "M"}${v},`), "");
    return <path d={d} fill="none" stroke={o.color ?? "#3FA7C9"} strokeWidth={o.width} strokeLinecap="round" strokeLinejoin="round" opacity={o.marker || o.type === "redact" ? 0.45 : 1} />;
  }
  if (o.type === "line" || o.type === "arrow") return <line x1={o.x} y1={o.y} x2={o.x + o.w} y2={o.y + o.h} stroke={o.color} strokeWidth={o.width} strokeLinecap="round" />;
  const r = norm(o);
  if (o.type === "ellipse") return <ellipse cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2} ry={r.h / 2} fill={o.fill ?? "none"} stroke={o.color} strokeWidth={o.width || 0} />;
  if (o.type === "redact") return <rect {...r} fill="rgba(63,167,201,.25)" stroke="#3FA7C9" strokeWidth={sw * 1.5} strokeDasharray={`${6 / z} ${4 / z}`} />;
  return <rect {...r} rx={o.radius} fill={o.fill ?? "none"} stroke={o.color} strokeWidth={o.width || 0} />;
}

/** Invisible 44 px touch area for a handle, mostly outside the object so its middle stays free for moving. */
const Grab = ({ h, x, y, z, ox = 0, oy = 0 }) => <rect data-h={h} className={`ie-ch c-${h}`} x={x + (ox * 12 - 22) / z} y={y + (oy * 12 - 22) / z} width={44 / z} height={44 / z} fill="transparent" />;

function SelUi({ o, z, big }) {
  const hs = (big ? 16 : 10) / z, sw = 1.5 / z;
  if (o.type === "line" || o.type === "arrow") {
    return (
      <g className="ie-sel">
        <line x1={o.x} y1={o.y} x2={o.x + o.w} y2={o.y + o.h} stroke="#3FA7C9" strokeWidth={sw} strokeDasharray={`${4 / z}`} />
        {big && <><Grab h="nw" x={o.x} y={o.y} z={z} ox={-Math.sign(o.w)} oy={-Math.sign(o.h)} /><Grab h="se" x={o.x + o.w} y={o.y + o.h} z={z} ox={Math.sign(o.w)} oy={Math.sign(o.h)} /></>}
        <circle data-h="nw" cx={o.x} cy={o.y} r={hs * 0.7} className="ie-h" strokeWidth={sw} />
        <circle data-h="se" cx={o.x + o.w} cy={o.y + o.h} r={hs * 0.7} className="ie-h" strokeWidth={sw} />
      </g>
    );
  }
  const b = bounds(o);
  const pad = 4 / z;
  const x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2;
  const pos = { nw: [x, y], n: [x + w / 2, y], ne: [x + w, y], e: [x + w, y + h / 2], se: [x + w, y + h], s: [x + w / 2, y + h], sw: [x, y + h], w: [x, y + h / 2] };
  const list = o.type === "text" || o.pts ? ["nw", "ne", "se", "sw"] : big ? HANDLES.filter((k) => k.length === 2 || (k === "n" || k === "s" ? w : h) * z > 130) : HANDLES;
  return (
    <g className="ie-sel">
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#3FA7C9" strokeWidth={sw} />
      {big && list.map((k) => <Grab key={`g${k}`} h={k} x={pos[k][0]} y={pos[k][1]} z={z} ox={k.includes("e") ? 1 : k.includes("w") ? -1 : 0} oy={k.includes("s") ? 1 : k.includes("n") ? -1 : 0} />)}
      {list.map((k) => <rect key={k} data-h={k} className={`ie-h c-${k}`} x={pos[k][0] - hs / 2} y={pos[k][1] - hs / 2} width={hs} height={hs} rx={2 / z} strokeWidth={sw} />)}
    </g>
  );
}

function CropUi({ c, W, H, z, big }) {
  const sw = 1.5 / z, hl = (big ? 26 : 22) / z, ht = (big ? 5 : 4) / z, hit = big ? 48 / z : hl * 1.4, off = big ? 24 / z : hl / 1.4;
  const corners = { nw: [c.x, c.y, 1, 1], ne: [c.x + c.w, c.y, -1, 1], se: [c.x + c.w, c.y + c.h, -1, -1], sw: [c.x, c.y + c.h, 1, -1] };
  return (
    <g className="ie-crop">
      <path d={`M0,0H${W}V${H}H0Z M${c.x},${c.y}V${c.y + c.h}H${c.x + c.w}V${c.y}Z`} fill="rgba(10,12,8,.58)" fillRule="evenodd" />
      <rect x={c.x} y={c.y} width={c.w} height={c.h} fill="none" stroke="#fff" strokeWidth={sw} data-h="move" style={{ pointerEvents: "all", cursor: "move" }} />
      {[1, 2].map((i) => (
        <g key={i} stroke="rgba(255,255,255,.45)" strokeWidth={sw * 0.7}>
          <line x1={c.x + (c.w * i) / 3} y1={c.y} x2={c.x + (c.w * i) / 3} y2={c.y + c.h} />
          <line x1={c.x} y1={c.y + (c.h * i) / 3} x2={c.x + c.w} y2={c.y + (c.h * i) / 3} />
        </g>
      ))}
      {Object.entries(corners).map(([k, [x, y, dx, dy]]) => (
        <g key={k}>
          <path d={`M${x},${y + dy * hl}V${y}H${x + dx * hl}`} fill="none" stroke="#fff" strokeWidth={ht} strokeLinecap="round" />
          <rect data-h={k} className={`ie-ch c-${k}`} x={x - off} y={y - off} width={hit} height={hit} fill="transparent" />
        </g>
      ))}
      {["n", "s", "e", "w"].map((k) => {
        const x = k === "e" ? c.x + c.w : k === "w" ? c.x : c.x + c.w / 2, y = k === "s" ? c.y + c.h : k === "n" ? c.y : c.y + c.h / 2;
        const horiz = k === "n" || k === "s";
        return (
          <g key={k}>
            <line x1={horiz ? x - hl / 2 : x} y1={horiz ? y : y - hl / 2} x2={horiz ? x + hl / 2 : x} y2={horiz ? y : y + hl / 2} stroke="#fff" strokeWidth={ht} strokeLinecap="round" />
            <rect data-h={k} className={`ie-ch c-${k}`} x={x - off} y={y - off} width={hit} height={hit} fill="transparent" />
          </g>
        );
      })}
    </g>
  );
}
