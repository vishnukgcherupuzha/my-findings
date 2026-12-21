// Picmend Image Editor: three panels (tools | photo | layers), adapts to tablet (floating tool card, layers drawer)
// and phone (bottom tool bar + options sheet). Everything happens in this tab; nothing is uploaded.
import { ArrowLeft, Crop, Cpu, Download, Eraser, Expand, Layers as LayersIcon, Lock, Maximize, MessageSquare, Pencil, Redo2, ScanFace, Scaling, Shapes, Share2, Shrink, SlidersHorizontal, SquareSplitHorizontal, Sparkles, Type, Undo2, WandSparkles, X, MousePointer2, ImagePlus, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { decode, EXT, MIME, canEncodeAvif, kb, outName, save, toBlob } from "../../../lib/image/core.js";
import { applyAdjust, autoEnhance, combine, PRESETS } from "../../../lib/image/editor/adjust.js";
import { AI_MODELS, aiSeen, cachedModels, deleteModel, eraseArea, findFaces, markAiSeen, removeBackground, upscale2x } from "../../../lib/image/editor/ai.js";
import { history, newDoc, ops } from "../../../lib/image/editor/doc.js";
import { turnedSize } from "../../../lib/image/editor/geometry.js";
import { cutSource, norm, renderExport, renderFinal, renderGeo, renderTone } from "../../../lib/image/editor/render.js";
import { clearSession, loadSession, saveSession } from "../../../lib/image/editor/session.js";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { AiCard } from "./Ai.jsx";
import Canvas from "./Canvas.jsx";
import { AdjustPanel, CropPanel, CutoutPanel, DrawPanel, EraserPanel, FacesPanel, FiltersPanel, Layers, RedactPanel, ShapesPanel, TextPanel, UPSCALE_MAX, UpscalePanel } from "./Panels.jsx";

/** Blur: a soft dot dissolving into fading rings (lucide has no blur icon). Matches lucide sizing/stroke. */
function BlurIcon(props) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="lucide" {...props}>
      <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="6.2" opacity=".55" strokeDasharray="2 2.4" />
      <circle cx="12" cy="12" r="9.4" opacity=".28" strokeDasharray="1.4 3" />
    </svg>
  );
}

const TOOLS = [
  { id: "select", name: "Move", sub: "Select, move and resize", icon: MousePointer2, key: "v" },
  { id: "crop", name: "Crop", sub: "Frame, straighten, rotate", icon: Crop, key: "c" },
  { id: "adjust", name: "Adjust", sub: "Light and colour", icon: SlidersHorizontal, key: "a" },
  { id: "filters", name: "Filters", sub: "One-tap looks", icon: Sparkles, key: "f" },
  { id: "text", name: "Text", sub: "Titles, captions, labels", icon: Type, key: "t" },
  { id: "draw", name: "Draw", sub: "Pen and highlighter", icon: Pencil, key: "d" },
  { id: "shapes", name: "Shapes", sub: "Arrows, boxes, circles", icon: Shapes, key: "s" },
  { id: "redact", name: "Blur", sub: "Hide private details", icon: BlurIcon, key: "b" },
  { group: "On-device AI" },
  { id: "cutout", name: "Remove BG", sub: "Runs on your device", icon: Eraser, ai: "remove-bg" },
  { id: "eraser", name: "Eraser", sub: "Paint over things to remove them", icon: WandSparkles, ai: "eraser" },
  { id: "upscale", name: "Upscale", sub: "Double the size, keep it sharp", icon: Scaling, ai: "upscale" },
  { id: "faces", name: "Faces", sub: "Find and blur every face", icon: ScanFace, ai: "faces" },
];
const toolOf = (id) => TOOLS.find((t) => t.id === id);

const PREVIEW_MAX = 2048; // longest side of the on-screen working copy
const DEFAULT_OPTS = {
  cropRatio: 0, drawColor: "#E5484D", drawWidth: 6, marker: false,
  shape: "arrow", shapeColor: "#E5484D", shapeFill: false, shapeWidth: 6,
  redactMode: "blur", redactAmount: 60, eraseSize: 40,
  text: { font: "Inter Variable", color: "#FFFFFF", bgColor: null, bold: false, stroke: false, shadow: true, align: "left" },
};

/** @param {{ preset?: { tool?: string } }} props  preset.tool: tool selected when a photo opens */
export default function ImageEditor({ preset = {} } = {}) {
  const [hist, dispatch] = useReducer(history, null);
  const [src, setSrc] = useState(null); // { bmp, blob, mask?, maskBlob? }
  const [load, setLoad] = useState({ status: "checking" });
  const inputRef = useRef(null);

  const open = useCallback(async (file) => {
    if (!file) return;
    if (!/^image\//.test(file.type) && !/\.(heic|heif|avif|webp)$/i.test(file.name)) return setLoad({ status: "error", msg: "That file isn't an image. Try a JPG, PNG, WebP, HEIC or AVIF photo." });
    setLoad({ status: "working", name: file.name });
    try {
      const bmp = await decode(file);
      const name = file.name.replace(/\.[^.]+$/, "") || "image";
      // Keep a decoded PNG copy for autosave (HEIC needs converting anyway).
      const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0);
      const blob = /jpeg|png|webp/.test(file.type) ? file : await toBlob(c, "image/png");
      const doc = { ...newDoc(bmp.width, bmp.height, name), srcType: file.type };
      setSrc({ bmp, blob, id: Date.now() });
      dispatch({ type: "load", doc });
      setLoad({ status: "idle" });
      saveSession({ blob, doc });
    } catch (e) {
      setLoad({ status: "error", msg: e?.message || "Couldn't open this image." });
    }
  }, []);

  // Restore the last session from this device.
  useEffect(() => {
    let off = false;
    loadSession().then(async (s) => {
      if (off) return;
      if (s?.blob && s.doc) {
        try {
          const bmp = await createImageBitmap(s.blob);
          const mask = s.maskBlob ? await createImageBitmap(s.maskBlob) : null;
          setSrc({ bmp, blob: s.blob, mask, maskBlob: s.maskBlob, id: 1 });
          dispatch({ type: "load", doc: s.doc });
          setLoad({ status: "idle", restored: true });
          return;
        } catch { /* fall through to empty */ }
      }
      setLoad({ status: "idle" });
    });
    return () => { off = true; };
  }, []);

  // Paste an image from the clipboard on the empty screen.
  useEffect(() => {
    const onPaste = (e) => {
      if (hist?.doc) return;
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
      if (f) { e.preventDefault(); open(f); }
    };
    addEventListener("paste", onPaste);
    return () => removeEventListener("paste", onPaste);
  }, [hist?.doc, open]);

  // Opening another photo replaces the current edit, so ask first when there is work to lose.
  const [pending, setPending] = useState(null); // { file } | { pick: true }
  const dirty = !!hist?.doc && (hist.past.length > 0 || !!load.restored);
  const drag = useFileDrop((f) => (dirty ? setPending({ file: f }) : open(f)));
  const picker = <input ref={inputRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => { open(e.target.files[0]); e.target.value = ""; }} />;
  const pickNow = () => inputRef.current?.click();
  const pick = () => (dirty ? setPending({ pick: true }) : pickNow());
  const resolvePending = (go) => { const p = pending; setPending(null); if (go && p) p.file ? open(p.file) : pickNow(); };

  if (!hist?.doc || !src) return <Empty load={load} drag={drag} picker={picker} pick={pick} />;
  return <Workspace key={src.id} startTool={preset.tool} pending={pending} resolvePending={resolvePending} hist={hist} dispatch={dispatch} src={src} setSrc={setSrc} picker={picker} pick={pick} drag={drag} restored={load.restored} onClose={() => { clearSession(); setSrc(null); dispatch({ type: "load", doc: null }); setLoad({ status: "idle" }); }} />;
}

/* ---------------- empty state ---------------- */

function Empty({ load, drag, picker, pick }) {
  const busy = load.status === "working" || load.status === "checking";
  return (
    <div className={`p2h stage ie-stage${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      {picker}
      <div className="sheet ie-sheet" aria-hidden="true">
        <span className="ie-demo-photo"><i className="sun" /><i className="hill" /><i className="sea" /></span>
        <span className="ie-demo-crop"><i /><i /><i /><i /></span>
        <span className="ie-demo-text">Golden hour</span>
        <span className="ie-demo-sl"><i style={{ "--w": "68%" }} /><i style={{ "--w": "40%" }} /><i style={{ "--w": "82%" }} /></span>
      </div>
      <div className="copy">
        <p className="ie-drop-t">{drag ? "Drop it. Nothing leaves your device." : busy ? (load.status === "checking" ? "Getting ready…" : "Opening your photo…") : "Drop a photo to start editing"}</p>
        {!busy && (
          <div className="ie-stage-acts">
            <button type="button" className="btn primary pick" onClick={pick}><ImagePlus aria-hidden="true" />Choose a photo</button>
            <span className="ie-or">or paste with <kbd>Ctrl V</kbd> / <kbd>⌘V</kbd></span>
          </div>
        )}
        {load.status === "error" && <p className="err" role="alert">{load.msg}</p>}
        <ul className="facts">
          <li><b>Crop, adjust, filters, text, drawing and blur.</b> Everything stays editable until you save.</li>
          <li><b>AI that runs on your device.</b> Remove backgrounds, erase objects, upscale and hide faces without uploading. We always show what downloads before it does.</li>
          <li><b>Private by design.</b> Your photo never leaves this browser tab. Work is kept on this device until you start a new one.</li>
        </ul>
      </div>
    </div>
  );
}

/* ---------------- workspace ---------------- */

function useMedia(q) {
  const [m, setM] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); }, [q]);
  return m;
}

function Workspace({ startTool, pending, resolvePending, hist, dispatch, src, setSrc, picker, pick, drag, onClose, restored }) {
  const doc = hist.doc;
  const [tool, setToolRaw] = useState(startTool || "adjust");
  const [sel, setSel] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [opts, setOptsRaw] = useState(DEFAULT_OPTS);
  const [compare, setCompare] = useState(false);
  const [drawer, setDrawer] = useState(null); // tablet/phone: "layers" | "tool"
  const [rtab, setRtab] = useState("layers");
  const [exportOpen, setExportOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [aiCard, setAiCard] = useState(null);
  const [ai, setAi] = useState({ running: false, progress: null, error: null, msg: null, tool: null });
  const [paint, setPaint] = useState({ key: "", list: [] }); // eraser brush strokes, turned-space, not part of the doc
  const [toast, setToast] = useState(restored ? "Welcome back. Your last photo was restored from this device." : null);
  const [cached, setCached] = useState({});
  const phone = useMedia("(max-width: 767px)");
  const setOpts = (p) => setOptsRaw((o) => ({ ...o, ...p }));
  const { w: W, h: H } = turnedSize(doc.w, doc.h, doc.rot);

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 4200); return () => clearTimeout(t); } }, [toast]);
  useEffect(() => { cachedModels().then(setCached); }, [ai.running, settings]);

  /* ---- commit edits ---- */
  const docRef = useRef(doc);
  docRef.current = doc;
  const commit = useCallback((fn, tag) => {
    if (tag === "seal" || fn === null) return dispatch({ type: "seal" });
    dispatch({ type: "set", doc: fn(docRef.current), tag });
  }, [dispatch]);

  const api = useMemo(() => ({
    seal: () => dispatch({ type: "seal" }),
    turn: (dir) => commit((d) => ops.turn(d, dir)),
    ratio: (id, r) => commit((d) => ops.ratio(d, id, r)),
    resetCrop: () => { setOpts({ cropRatio: 0 }); commit((d) => ops.resetCrop(d)); },
    update: (id, patch, tag) => commit((d) => ops.update(d, id, patch), tag),
    remove: (id) => { commit((d) => ops.remove(d, id)); setSel(null); },
    duplicate: (id) => commit((d) => ops.duplicate(d, id)),
    order: (id, dir) => commit((d) => ops.order(d, id, dir)),
  }), [commit, dispatch]);

  /* ---- source revisions: rev 0 is the opened photo; erase and upscale add new pixels as new revisions ---- */
  const [revs] = useState(() => new Map([[0, { bmp: src.bmp, blob: src.blob }]]));
  const base = revs.get(doc.rev ?? 0) ?? revs.get(0);
  const histRef = useRef(hist);
  useEffect(() => { histRef.current = hist; });
  /** Store new pixels as a revision and commit it. `check` throws if the run is stale (closed photo, undo meanwhile). */
  const addRev = async (canvas, check, fn = (d) => d) => {
    const [blob, bmp] = await Promise.all([toBlob(canvas, "image/png"), createImageBitmap(canvas)]);
    try { check(); } catch (e) { bmp.close?.(); throw e; }
    const m = revs, rev = Math.max(...m.keys()) + 1;
    m.set(rev, { bmp, blob });
    // Free revisions no undo step can reach (this commit clears redo), then keep the opened photo and the 4 newest.
    const used = new Set([0, rev, ...[...histRef.current.past, docRef.current].map((d) => d.rev ?? 0)]);
    const old = [...m.keys()].filter((k) => !used.has(k));
    old.push(...[...m.keys()].filter((k) => k > 0 && used.has(k)).sort((a, b) => a - b).slice(0, -4));
    for (const k of old) { m.get(k).bmp.close?.(); m.delete(k); }
    commit((d) => ({ ...fn(d), rev }));
    if (old.length) dispatch({ type: "prune", keep: [...m.keys()] });
  };

  /* ---- working copy at preview resolution ---- */
  const pScale = Math.min(1, PREVIEW_MAX / Math.max(doc.w, doc.h));
  const source = useMemo(() => (doc.cutout && src.mask ? cutSource(base.bmp, src.mask, doc.bg) : base.bmp), [base, src.mask, doc.cutout, doc.bg]);
  const geoKey = `${doc.rot}|${doc.flipX}|${doc.flipY}|${doc.angle}`;
  const geo = useMemo(() => renderGeo(source, doc, pScale), [source, geoKey, pScale]); // eslint-disable-line react-hooks/exhaustive-deps
  // Painted eraser strokes only fit the photo they were painted on, so they belong to its geometry and revision.
  const paintKey = `${geoKey}|${doc.rev ?? 0}|${doc.w}`;
  const strokes = paint.key === paintKey ? paint.list : [];
  const setStrokes = (fn) => setPaint((p) => ({ key: paintKey, list: typeof fn === "function" ? fn(p.key === paintKey ? p.list : []) : fn }));
  const toneKey = JSON.stringify([doc.adjust, doc.preset, doc.strength]);
  // Tone is the slow step: debounce to the next frame so a fast slider drag stays smooth.
  const [tone, setTone] = useState(geo);
  useEffect(() => {
    const id = requestAnimationFrame(() => setTone(renderTone(geo, doc)));
    return () => cancelAnimationFrame(id);
  }, [geo, toneKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const outRef = useRef(null);
  outRef.current ??= document.createElement("canvas");
  const [ver, setVer] = useState(0);
  const visible = useMemo(() => ({ ...doc, objects: doc.objects.filter((o) => !o.hidden) }), [doc]);
  useEffect(() => {
    renderFinal(outRef.current, compare ? geo : tone, compare ? { ...visible, objects: [] } : visible, pScale);
    setVer((v) => v + 1);
  }, [tone, visible, compare, geo, pScale]);

  // Filter thumbnails (small, once per geometry).
  const thumbs = useMemo(() => {
    const k = 120 / Math.max(geo.width, geo.height);
    const t = document.createElement("canvas"); t.width = Math.round(geo.width * k); t.height = Math.round(geo.height * k);
    const x = t.getContext("2d", { willReadFrequently: true }); x.drawImage(geo, 0, 0, t.width, t.height);
    const base = x.getImageData(0, 0, t.width, t.height);
    const out = {};
    for (const p of PRESETS) {
      const d = new ImageData(new Uint8ClampedArray(base.data), t.width, t.height);
      const { a, mono } = combine(doc.adjust, p.id, 1);
      applyAdjust(d.data, t.width, t.height, a, mono);
      x.putImageData(d, 0, 0);
      out[p.id] = t.toDataURL("image/jpeg", 0.8);
    }
    return out;
  }, [geo, tool === "filters" ? JSON.stringify(doc.adjust) : ""]); // eslint-disable-line react-hooks/exhaustive-deps
  const baseThumb = thumbs.none;

  /* ---- autosave (debounced) ---- */
  useEffect(() => {
    // The current revision is saved as the photo, so a reload starts from the erased or upscaled pixels.
    const t = setTimeout(() => saveSession({ blob: base.blob, doc: { ...doc, rev: 0 }, maskBlob: src.maskBlob }), 600);
    return () => clearTimeout(t);
  }, [doc, src, base]);

  /* ---- tools ---- */
  const setTool = (id) => {
    const t = toolOf(id);
    if (t?.ai && !aiSeen(t.ai) && !cached[AI_MODELS[t.ai].repo]) setAiCard({ id: t.ai, start: false });
    setToolRaw(id);
    setAi((a) => (a.running ? a : { ...a, error: null, msg: null }));
    if (id === "crop" || id === "eraser") setSel(null);
    if (phone) setDrawer(id === "select" ? null : "tool");
  };

  const addText = (p) => {
    const size = Math.round(Math.max(W, H) / 14);
    const at = p ?? { x: doc.crop.x + doc.crop.w / 2, y: doc.crop.y + doc.crop.h / 2 - size };
    const o = { ...opts.text, type: "text", text: "Your text", size, x: at.x, y: at.y, align: p ? opts.text.align : "center" };
    commit((d) => ops.add(d, o));
    queueMicrotask(() => {
      const last = docRef.current.objects.at(-1);
      setSel(last?.id);
      setTimeout(() => { const el = document.getElementById("ie-text-input"); el?.focus(); el?.select(); }, 30);
    });
    if (tool !== "text") setToolRaw("text");
  };

  const auto = () => {
    const c = document.createElement("canvas");
    const k = 256 / Math.max(geo.width, geo.height);
    c.width = Math.max(1, Math.round(geo.width * k)); c.height = Math.max(1, Math.round(geo.height * k));
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(geo, 0, 0, c.width, c.height);
    const a = autoEnhance(x.getImageData(0, 0, c.width, c.height).data);
    commit((d) => ({ ...d, adjust: a }));
    setToast("Auto enhance applied. Fine-tune with the sliders or undo.");
  };

  /* ---- AI: one runner per tool. Each resolves to an optional result line for its panel. ----
     Runs get { signal, check }: check(geometry) throws if the photo was closed, the run cancelled, or the photo
     changed meanwhile (undo, redo, another revision; with geometry also a turn, flip or straighten). */
  const runRemoveBg = async (onP, { signal, check }) => {
    // Feed the model at most ~2000 px; the mask is scaled back to full size.
    const b = base.bmp, k = Math.min(1, 2048 / Math.max(b.width, b.height));
    const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
    const cut = await removeBackground(c, onP, signal);
    // Keep only alpha as the mask.
    const m = document.createElement("canvas"); m.width = cut.width; m.height = cut.height;
    m.getContext("2d").drawImage(cut, 0, 0);
    const maskBlob = await toBlob(m, "image/png");
    const mask = await createImageBitmap(m);
    check();
    setSrc((s) => ({ ...s, mask, maskBlob }));
    commit((d) => ({ ...d, cutout: true }));
    setToast("Background removed on your device. Undo brings it back.");
  };
  const runFaces = async (onP, { check }) => {
    // The preview is already turned, flipped and straightened, so its boxes divided by the preview scale are object coordinates.
    const found = await findFaces(geo, onP);
    check(true);
    if (!found.length) return "No faces found. Draw a box instead.";
    const have = docRef.current.objects.filter((o) => o.type === "redact").map(norm);
    const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const boxes = found.map((f) => {
      const p = 0.15, x = Math.max(0, (f.x - f.w * p) / pScale), y = Math.max(0, (f.y - f.h * p) / pScale);
      return { x, y, w: Math.min(W, (f.x + f.w * (1 + p)) / pScale) - x, h: Math.min(H, (f.y + f.h * (1 + p)) / pScale) - y };
    }).filter((b) => !have.some((r) => over(r, b) > 0.5 * b.w * b.h));
    if (!boxes.length) return "Every face found is already hidden.";
    commit((d) => boxes.reduce((x, b) => ops.add(x, { type: "redact", mode: opts.redactMode, amount: opts.redactAmount, ...b }), d));
    return `${boxes.length} face${boxes.length === 1 ? "" : "s"} hidden. Check for any that were missed.`;
  };
  const runErase = async (onP, { signal, check }) => {
    const out = await eraseArea(base.bmp, docRef.current, strokes, onP, signal);
    check(true);
    onP({ phase: "run", text: "Saving the result…", saving: true });
    await addRev(out, () => check(true));
    setStrokes([]);
    setToast("Erased on your device. Undo brings it back.");
  };
  const runUpscale = async (onP, { signal, check }) => {
    if (Math.max(base.bmp.width, base.bmp.height) > UPSCALE_MAX) throw new Error("this photo is already large");
    const out = await upscale2x(base.bmp, onP, signal);
    check();
    onP({ phase: "run", text: "Saving the result…", saving: true });
    await addRev(out, () => check(), (d) => ops.scale(d, 2));
    setToast(`Upscaled to ${out.width} × ${out.height} on your device. Undo brings it back.`);
  };
  const RUN = { "remove-bg": [runRemoveBg, "Couldn't remove the background"], faces: [runFaces, "Couldn't look for faces"], eraser: [runErase, "Couldn't erase that area"], upscale: [runUpscale, "Couldn't upscale the photo"] };
  const stopRef = useRef(null); // the running job's AbortController; also guards against starting two at once
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    // Closing or replacing the photo stops the job, so its result can never land on the next photo.
    return () => { aliveRef.current = false; stopRef.current?.abort(); };
  }, []);
  const aiStart = async (id) => {
    markAiSeen(id);
    setAiCard(null);
    if (!RUN[id] || stopRef.current) return;
    const [run, fail] = RUN[id];
    const stop = new AbortController();
    stopRef.current = stop;
    const sig = (d, geom) => [d.rev ?? 0, d.w, d.h, ...(geom ? [d.rot, d.flipX, d.flipY, d.angle] : [])].join("|");
    const start = docRef.current;
    const check = (geom) => {
      if (!aliveRef.current || stop.signal.aborted) throw new DOMException("Stopped", "AbortError");
      if (sig(docRef.current, geom) !== sig(start, geom)) throw Object.assign(new Error("changed"), { name: "Changed" });
    };
    setAi({ running: true, tool: id, progress: { phase: "run", text: "Starting…" }, error: null, msg: null });
    try {
      const msg = await run((p) => aliveRef.current && setAi((s) => ({ ...s, progress: p })), { signal: stop.signal, check });
      setAi({ running: false, tool: id, progress: null, error: null, msg: msg ?? null });
    } catch (e) {
      if (!aliveRef.current) return;
      if (e?.name === "AbortError") setAi({ running: false, tool: id, progress: null, error: null, msg: "Stopped. Your photo was not changed." });
      else if (e?.name === "Changed") {
        setAi({ running: false, tool: id, progress: null, error: null, msg: null });
        setToast("The photo changed while the AI was working, so the result was not used. Try again.");
      } else setAi({ running: false, tool: id, progress: null, error: `${fail}: ${e?.message || e}`, msg: null });
    } finally { if (stopRef.current === stop) stopRef.current = null; }
  };
  const aiInfo = (id) => setAiCard({ id, info: true, soon: AI_MODELS[id].status !== "live" });

  const fullApi = { ...api, auto, addText: () => addText(), aiStart: (id) => (aiSeen(id) || cached[AI_MODELS[id].repo] ? aiStart(id) : setAiCard({ id, start: true })), aiInfo, aiCancel: () => stopRef.current?.abort() };

  /* ---- keyboard ---- */
  useEffect(() => {
    const k = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range";
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { if (typing) return; e.preventDefault(); dispatch({ type: e.shiftKey ? "redo" : "undo" }); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); dispatch({ type: "redo" }); return; }
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); setExportOpen(true); return; }
      if (typing) return;
      if (e.key === "\\") { setCompare(true); return; }
      if (e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); fullRef.current(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); api.remove(sel); return; }
      if (e.key === "Escape") { if (full && !document.fullscreenElement) setFull(false); setSel(null); setDrawer(null); return; }
      if (mod && e.key.toLowerCase() === "d" && sel) { e.preventDefault(); api.duplicate(sel); return; }
      if (sel && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const st = (e.shiftKey ? 10 : 1) / zoom;
        const dx = e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, dy = e.key === "ArrowUp" ? -st : e.key === "ArrowDown" ? st : 0;
        commit((d) => ({ ...d, objects: d.objects.map((o) => (o.id !== sel ? o : o.type === "draw" ? { ...o, pts: o.pts.map((v, i) => v + (i % 2 ? dy : dx)) } : { ...o, x: o.x + dx, y: o.y + dy })) }), `nudge-${sel}`);
        return;
      }
      if (mod || e.altKey) return;
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (t) setTool(t.id);
    };
    const ku = (e) => { if (e.key === "\\") setCompare(false); };
    addEventListener("keydown", k); addEventListener("keyup", ku);
    return () => { removeEventListener("keydown", k); removeEventListener("keyup", ku); };
  });

  // Selecting an object switches to its tool's panel so its options are right there.
  const selObj = doc.objects.find((o) => o.id === sel);
  useEffect(() => {
    if (!selObj) return;
    const want = selObj.type === "text" ? "text" : selObj.type === "draw" ? "draw" : selObj.type === "redact" ? "redact" : "shapes";
    if (tool !== want && tool !== "select") setToolRaw(want);
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = toolOf(tool);
  const panelProps = { doc, commit, opts, setOpts, api: fullApi, obj: selObj, update: api.update, tone };
  let panel;
  switch (tool) {
    case "crop": panel = <CropPanel {...panelProps} />; break;
    case "adjust": panel = <AdjustPanel {...panelProps} />; break;
    case "filters": panel = <FiltersPanel {...panelProps} thumbs={thumbs} />; break;
    case "text": panel = <TextPanel {...panelProps} obj={selObj?.type === "text" ? selObj : null} />; break;
    case "draw": panel = <DrawPanel {...panelProps} />; break;
    case "shapes": panel = <ShapesPanel {...panelProps} />; break;
    case "redact": panel = <RedactPanel {...panelProps} obj={selObj?.type === "redact" ? selObj : null} ai={ai} />; break;
    case "cutout": panel = <CutoutPanel {...panelProps} ai={ai} />; break;
    case "faces": panel = <FacesPanel {...panelProps} ai={ai} />; break;
    case "eraser": panel = <EraserPanel {...panelProps} ai={ai} strokes={strokes} setStrokes={setStrokes} />; break;
    case "upscale": panel = <UpscalePanel {...panelProps} ai={ai} />; break;
    default: panel = <p className="ie-note">Tap anything you added to move, resize or change it. Drag the photo to pan, pinch or ⌘ scroll to zoom.</p>;
  }

  const canUndo = hist.past.length > 0, canRedo = hist.future.length > 0;
  const fitKey = `${doc.rot}|${tool === "crop"}`;
  const zoomBy = (k) => setZoom((z) => Math.max(0.02, Math.min(16, z * k)));
  const [fitTick, setFitTick] = useState(0);
  const rootRef = useRef(null);
  const [full, setFull] = useState(false);
  // Full screen: the real Fullscreen API where allowed, plus a focus mode that covers the site chrome (iPhone has no element fullscreen).
  const toggleFull = useCallback(() => {
    setFull((on) => {
      const next = !on;
      try {
        if (next && rootRef.current?.requestFullscreen && !document.fullscreenElement) rootRef.current.requestFullscreen().catch(() => {});
        if (!next && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      } catch { /* not allowed: focus mode still works */ }
      return next;
    });
    setTimeout(() => setFitTick((n) => n + 1), 80);
  }, []);
  useEffect(() => {
    const f = () => { if (!document.fullscreenElement) setFull(false); setTimeout(() => setFitTick((n) => n + 1), 80); };
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const fullRef = useRef(toggleFull); fullRef.current = toggleFull;

  const zpct = Math.round(zoom * 100);
  return (
    <div ref={rootRef} className={`ie${drag ? " drag" : ""}${drawer ? ` drawer-${drawer}` : ""}${full ? " full" : ""}`}>
      {picker}
      <header className="ie-top">
        <div className="ie-doc">
          <a className="ie-ib ie-back" href="/tools/image" title="All image tools" aria-label="All image tools"><ArrowLeft /></a>
          <div className="ie-docname">
            <input className="ie-name" value={doc.name} onChange={(e) => commit((d) => ({ ...d, name: e.target.value }), "name")} onBlur={api.seal} aria-label="File name" spellCheck={false} />
            <span className="ie-saved" title="Your photo and edits are kept in this browser only"><Lock aria-hidden="true" />On this device · {Math.round(doc.crop.w)} × {Math.round(doc.crop.h)}</span>
          </div>
        </div>
        <div className="ie-hist-btns" role="group" aria-label="History">
          <button type="button" className="ie-ib" onClick={() => dispatch({ type: "undo" })} disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo"><Undo2 /></button>
          <button type="button" className="ie-ib" onClick={() => dispatch({ type: "redo" })} disabled={!canRedo} title="Redo (⇧⌘Z)" aria-label="Redo"><Redo2 /></button>
        </div>
        <div className="ie-top-r">
          <button type="button" className="ie-ib ie-more" onClick={() => setSettings(true)} title="AI models on this device" aria-label="AI models on this device"><Cpu /></button>
          <button type="button" className="ie-ib ie-open" onClick={pick} title="Open another photo" aria-label="Open another photo"><ImagePlus /></button>
          <button type="button" className="ie-ib ie-full" onClick={toggleFull} aria-pressed={full} title={full ? "Exit full screen (Esc)" : "Full screen (⇧F)"} aria-label={full ? "Exit full screen" : "Full screen"}>{full ? <Shrink /> : <Expand />}</button>
          <button type="button" className="ie-ib ie-layers-btn" onClick={() => setDrawer((d) => (d === "layers" ? null : "layers"))} aria-pressed={drawer === "layers"} aria-label="Layers"><LayersIcon /></button>
          <button type="button" className="ie-btn sky ie-save" onClick={() => setExportOpen(true)}><Download aria-hidden="true" /><span>Save</span></button>
        </div>
      </header>

      <nav className="ie-rail" aria-label="Tools">
        {TOOLS.map((x, i) => x.group ? (
          <div key={i} className="ie-rail-grp" role="separator" aria-label="AI tools, run on your device" title="AI tools, run on your device"><span>AI</span></div>
        ) : (
          <button key={x.id} type="button" className={`ie-tool${x.soon ? " soon" : ""}${x.ai ? " ai" : ""}`} aria-current={tool === x.id} onClick={() => setTool(x.id)} aria-label={`${x.name}${x.soon ? ", coming soon" : ""}`}>
            <x.icon aria-hidden="true" /><span>{x.name}</span>
            <em className="ie-tip" aria-hidden="true">{x.name}{x.key && <kbd>{x.key.toUpperCase()}</kbd>}{x.soon && <i>Soon</i>}</em>
          </button>
        ))}
      </nav>

      <section className="ie-left" aria-label={`${t.name} options`}>
        <div className="ie-ph">
          <div className="ie-ph-t">
            <p className="ie-ph-h">{t.ai ? AI_MODELS[t.ai].tool : t.name}</p>
            <p>{t.sub}</p>
          </div>
          <button type="button" className="ie-ib ie-sheet-x" onClick={() => setDrawer(null)} aria-label="Close options"><X /></button>
        </div>
        <div className="ie-pb" key={tool}>{panel}</div>
      </section>

      <main className="ie-center">
        {baseThumb && <div className="ie-ambient" aria-hidden="true" style={{ backgroundImage: `url(${baseThumb})` }} />}
        <Canvas canvas={outRef.current} version={ver} doc={doc} W={W} H={H} tool={tool} sel={sel} setSel={setSel} zoom={zoom}
          setZoom={setZoom} fitKey={`${fitKey}|${fitTick}`} commit={commit} opts={opts} onTextCreate={addText} compare={compare} cropping={tool === "crop"}
          strokes={strokes} setStrokes={setStrokes} />
        <div className="ie-float" role="toolbar" aria-label="View">
          <button type="button" className="ie-ib" onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out" title="Zoom out"><ZoomOut /></button>
          <button type="button" className="ie-zv" onClick={() => setFitTick((n) => n + 1)} title="Fit to screen">{zpct}%</button>
          <button type="button" className="ie-ib" onClick={() => zoomBy(1.25)} aria-label="Zoom in" title="Zoom in"><ZoomIn /></button>
          <span className="ie-fsep" />
          <button type="button" className="ie-ib" onClick={() => setFitTick((n) => n + 1)} title="Fit to screen" aria-label="Fit to screen"><Maximize /></button>
          <button type="button" className="ie-ib ie-cmp" aria-pressed={compare} onPointerDown={() => setCompare(true)} onPointerUp={() => setCompare(false)} onPointerLeave={() => setCompare(false)} onKeyDown={(e) => e.key === " " && setCompare(true)} onKeyUp={() => setCompare(false)} title="Hold to see the original (\\)" aria-label="Hold to compare with the original"><SquareSplitHorizontal /><span>Before</span></button>
          {tool === "crop" && <button type="button" className="ie-btn sky sm" onClick={() => setTool("adjust")}>Done</button>}
        </div>
        {ai.running && !["cutout", "faces", "eraser", "upscale", "redact"].includes(tool) && <div className="ie-ai-pill"><Cpu aria-hidden="true" />AI working on your device…</div>}
        {toast && <div className="ie-toast" role="status">{toast}</div>}
      </main>

      <aside className="ie-right" aria-label="Layers and history">
        <Layers doc={doc} sel={sel} setSel={(id) => { setSel(id); if (phone) setDrawer(null); }} api={api} thumb={baseThumb} tab={rtab} setTab={setRtab} hist={{ past: hist.past.length, future: hist.future.length }} />
        <EngageRow />
      </aside>
      {drawer === "layers" && <button type="button" className="ie-scrim2" aria-label="Close layers" onClick={() => setDrawer(null)} />}

      <nav className="ie-mbar" aria-label="Tools">
        {TOOLS.filter((x) => !x.group).map((x) => (
          <button key={x.id} type="button" className={`ie-tool${x.ai ? " ai" : ""}${x.soon ? " soon" : ""}`} aria-current={tool === x.id} onClick={() => (tool === x.id && drawer === "tool" ? setDrawer(null) : setTool(x.id))}>
            <x.icon aria-hidden="true" /><span>{x.name}</span>
          </button>
        ))}
      </nav>

      {pending && <ReplaceDialog file={pending.file} name={doc.name} onCancel={() => resolvePending(false)} onSave={() => { resolvePending(false); setExportOpen(true); }} onReplace={() => resolvePending(true)} />}
      {exportOpen && <ExportDialog src={src} doc={doc} source={source} onClose={() => setExportOpen(false)} />}
      {settings && <Settings cached={cached} onClose={() => setSettings(false)} onDelete={async (repo) => { await deleteModel(repo); setCached(await cachedModels()); }} onNew={() => { setSettings(false); onClose(); }} />}
      {aiCard && (
        <AiCard id={aiCard.id} cached={!!cached[AI_MODELS[aiCard.id].repo]} onClose={() => setAiCard(null)}
          goLabel={aiCard.soon ? "Got it" : aiCard.info ? "Got it" : aiCard.start ? undefined : "Continue"}
          onGo={() => (aiCard.start ? aiStart(aiCard.id) : (markAiSeen(aiCard.id), setAiCard(null)))} />
      )}
    </div>
  );
}

/* ---------------- replace warning ---------------- */

// Share / Feedback / Install at the foot of the right panel. The site's floating pill (ToolEngage) is hidden inside
// the editor, so these open its dialog and press its Install button, which is only un-hidden when installing is possible.
function EngageRow() {
  const [canInstall, setCanInstall] = useState(false);
  useEffect(() => {
    const pill = document.querySelector(".te-fab .js-lm-install");
    if (!pill) return;
    const sync = () => setCanInstall(!pill.hidden);
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(pill, { attributes: true, attributeFilter: ["hidden"] });
    return () => mo.disconnect();
  }, []);
  // The dialog and the iPhone hint live outside the editor, so real full screen has to end before they can show.
  const run = async (fn) => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    fn();
  };
  const open = (detail) => run(() => dispatchEvent(new CustomEvent("tool-engage:open", { detail })));
  // Deferred a tick so this click has finished bubbling before the pill's own outside-click handler sees its hint.
  const install = () => run(() => setTimeout(() => document.querySelector(".te-fab .js-lm-install")?.click()));
  return (
    <div className="ie-engage">
      <button type="button" className="ie-ib" onClick={() => open("share")} title="Share this tool"><Share2 aria-hidden="true" />Share</button>
      <button type="button" className="ie-ib" onClick={() => open("feedback")} title="Send feedback"><MessageSquare aria-hidden="true" />Feedback</button>
      {canInstall && <button type="button" className="ie-ib" onClick={install} title="Install Picmend as an app"><Download aria-hidden="true" />Install</button>}
    </div>
  );
}

function ReplaceDialog({ file, name, onCancel, onSave, onReplace }) {
  const go = useRef(null);
  useEffect(() => { go.current?.focus(); const e = (ev) => ev.key === "Escape" && onCancel(); addEventListener("keydown", e); return () => removeEventListener("keydown", e); }, [onCancel]);
  return (
    <div className="ie-scrim" role="presentation" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="ie-card ie-replace" role="alertdialog" aria-modal="true" aria-labelledby="ie-rep-t" aria-describedby="ie-rep-d">
        <button type="button" className="ie-ib ie-card-x" onClick={onCancel} aria-label="Cancel"><X /></button>
        <span className="ie-replace-ico" aria-hidden="true"><ImagePlus /></span>
        <h2 id="ie-rep-t">{file ? `Open “${file.name}”?` : "Open another photo?"}</h2>
        <p id="ie-rep-d" className="ie-card-lead">Your edits to <b>{name || "this photo"}</b> will be closed and can't be undone. Save a copy first if you want to keep them.</p>
        <div className="ie-card-acts">
          <button type="button" className="ie-btn ghost" onClick={onCancel}>Keep editing</button>
          <button type="button" className="ie-btn ghost" onClick={onSave}><Download aria-hidden="true" />Save first</button>
          <button ref={go} type="button" className="ie-btn danger" onClick={onReplace}>{file ? "Discard and open" : "Discard and choose"}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- export ---------------- */

function ExportDialog({ doc, source, onClose }) {
  const transparent = doc.cutout && !doc.bg;
  const orig = EXT[doc.srcType] ?? "jpg";
  const [fmt, setFmt] = useState(transparent && orig === "jpg" ? "png" : orig === "avif" ? "jpg" : orig);
  const [q, setQ] = useState(90);
  const [size, setSize] = useState("full");
  const [avif, setAvif] = useState(false);
  const [est, setEst] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const out = { w: Math.round(doc.crop.w), h: Math.round(doc.crop.h) };
  const maxSide = size === "full" ? 0 : +size;
  const k = maxSide && Math.max(out.w, out.h) > maxSide ? maxSide / Math.max(out.w, out.h) : 1;
  const ow = Math.round(out.w * k), oh = Math.round(out.h * k);

  useEffect(() => { canEncodeAvif().then(setAvif); }, []);
  useEffect(() => { const e = (ev) => ev.key === "Escape" && onClose(); addEventListener("keydown", e); return () => removeEventListener("keydown", e); }, [onClose]);

  const build = useCallback(async () => {
    const c = renderExport(source, doc, { maxSide });
    const mime = MIME[fmt];
    if (mime === "image/jpeg") {
      const f = document.createElement("canvas"); f.width = c.width; f.height = c.height;
      const x = f.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, f.width, f.height); x.drawImage(c, 0, 0);
      return toBlob(f, mime, q / 100);
    }
    return toBlob(c, mime, q / 100);
  }, [source, doc, fmt, q, maxSide]);

  // Live file size estimate.
  useEffect(() => {
    let off = false;
    setEst(null);
    const t = setTimeout(() => build().then((b) => !off && setEst(b.size)).catch(() => {}), 250);
    return () => { off = true; clearTimeout(t); };
  }, [build]);

  async function go(share) {
    setBusy(true); setErr(null);
    try {
      const b = await build();
      const name = outName(`${doc.name}.x`, fmt, "-edited");
      if (share && navigator.canShare?.({ files: [new File([b], name, { type: b.type })] })) {
        await navigator.share({ files: [new File([b], name, { type: b.type })], title: doc.name });
      } else if (share === "copy") {
        const png = fmt === "png" ? b : await toBlob(renderExport(source, doc, { maxSide }), "image/png");
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      } else save(b, name);
      onClose();
    } catch (e) {
      if (e?.name !== "AbortError") setErr(e?.message || String(e));
    } finally { setBusy(false); }
  }

  const fmts = [["jpg", "JPG"], ["png", "PNG"], ["webp", "WebP"], ...(avif ? [["avif", "AVIF"]] : [])];
  const canShare = typeof navigator !== "undefined" && !!navigator.canShare;
  const canCopy = typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;
  return (
    <div className="ie-scrim" role="presentation" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ie-card ie-export" role="dialog" aria-modal="true" aria-labelledby="ie-exp-t">
        <button type="button" className="ie-ib ie-card-x" onClick={onClose} aria-label="Close"><X /></button>
        <h2 id="ie-exp-t">Save your photo</h2>
        <p className="ie-card-lead">Made on your device. {ow} × {oh} px{est ? `, about ${kb(est)}` : ""}.</p>
        <h3 className="ie-sub">Format</h3>
        <div className="ie-chips" role="radiogroup" aria-label="Format">
          {fmts.map(([id, l]) => <button key={id} type="button" role="radio" aria-checked={fmt === id} onClick={() => setFmt(id)}>{l}</button>)}
        </div>
        {transparent && fmt === "jpg" && <p className="ie-note warn">JPG can't be see-through, so the background will be white. Pick PNG or WebP to keep it clear.</p>}
        {fmt !== "png" && (
          <div className="ie-range"><label htmlFor="ie-q">Quality</label><output>{q}%</output>
            <input id="ie-q" type="range" min={40} max={100} value={q} onChange={(e) => setQ(+e.target.value)} style={{ "--p": `${((q - 40) / 60) * 100}%`, "--z": "100%" }} />
          </div>
        )}
        <h3 className="ie-sub">Size</h3>
        <div className="ie-chips" role="radiogroup" aria-label="Size">
          {[["full", "Full size"], ["2048", "Large 2048"], ["1080", "Social 1080"], ["640", "Small 640"]].map(([id, l]) => <button key={id} type="button" role="radio" aria-checked={size === id} onClick={() => setSize(id)}>{l}</button>)}
        </div>
        {err && <p className="ie-err" role="alert">{err}</p>}
        <div className="ie-card-acts">
          {canCopy && <button type="button" className="ie-btn ghost" disabled={busy} onClick={() => go("copy")}>Copy</button>}
          {canShare && <button type="button" className="ie-btn ghost ie-share" disabled={busy} onClick={() => go(true)}>Share</button>}
          <button type="button" className="ie-btn sky" disabled={busy} onClick={() => go(false)}><Download aria-hidden="true" />{busy ? "Saving…" : `Download ${fmt.toUpperCase()}`}</button>
        </div>
        <p className="ie-card-foot">Location data and camera details are not included in the saved file.</p>
      </div>
    </div>
  );
}

/* ---------------- settings: AI models on this device ---------------- */

function Settings({ cached, onClose, onDelete, onNew }) {
  useEffect(() => { const e = (ev) => ev.key === "Escape" && onClose(); addEventListener("keydown", e); return () => removeEventListener("keydown", e); }, [onClose]);
  return (
    <div className="ie-scrim" role="presentation" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ie-card" role="dialog" aria-modal="true" aria-labelledby="ie-set-t">
        <button type="button" className="ie-ib ie-card-x" onClick={onClose} aria-label="Close"><X /></button>
        <h2 id="ie-set-t">AI models on this device</h2>
        <p className="ie-card-lead">These run inside your browser. Deleting one frees the space; it downloads again only if you use that tool.</p>
        <ul className="ie-models">
          {Object.entries(AI_MODELS).map(([id, m]) => {
            const n = cached[m.repo];
            return (
              <li key={id}>
                <div><b>{m.tool}</b><small>{m.model} · {m.licence} · {m.status === "live" ? (n ? `${(n / 1048576).toFixed(n < 1048576 ? 1 : 0)} MB stored` : "Not downloaded") : "Coming soon"}</small></div>
                {n ? <button type="button" className="ie-btn ghost sm" onClick={() => onDelete(m.repo)}>Delete</button> : null}
              </li>
            );
          })}
        </ul>
        <div className="ie-card-acts">
          <button type="button" className="ie-btn ghost" onClick={onNew}>Close photo and clear it from this device</button>
        </div>
        <p className="ie-card-foot"><a href="/tools/image/ai-privacy" target="_blank" rel="noopener">How Picmend AI works</a></p>
      </div>
    </div>
  );
}
