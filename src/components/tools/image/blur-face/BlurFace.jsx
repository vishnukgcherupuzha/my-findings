// Picmend: blur faces and number plates. Drop or paste one photo or several. Faces are found on this device
// (BlazeFace via the editor's findFaces) and each gets a numbered box. People add, move, resize, toggle and delete
// boxes (pointer or keyboard), add plate-shaped boxes by hand (plates are never detected: no suitably licensed
// model), pick solid cover, blur or pixelate, then check the final image and tick a box before it downloads.
// The effect is baked into the pixels with filter-free code (lib/image/blur-face/effects.js) and the photo is
// re-encoded, so metadata is left behind. Photos are handled one at a time; nothing is uploaded or stored.
import { UploadArt } from "../../UploadArt.jsx";
import { Progress, Stamp } from "../../Progress.jsx";
import { Nudge } from "../../Nudge.jsx";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useFileDrop } from "../../pdf/useFileDrop.js";
import ModelGate from "../ModelGate.jsx";
import { AI_MODELS, findFaces } from "../../../../lib/image/editor/ai.js";
import { aiUrl } from "../../../../lib/ai/assets.js";
import { decode, save, toBlob, kb, EXT } from "../../../../lib/image/core.js";
import { IMAGE_ACCEPT, checkFile, checkPixels, explainDecodeError } from "../../../../lib/image/errors.js";
import { cleanExport } from "../../../../lib/privacy/clean-export.js";
import { renderPhoto } from "../../../../lib/image/blur-face/render.js";
import { DEFAULT_STRENGTH } from "../../../../lib/image/blur-face/effects.js";
import { centreBox, clampBox, dragHandle, faceBoxes, fitArea, moveBox, nextNumber, outputType, resizeBox } from "../../../../lib/image/blur-face/boxes.js";
import { toolHref } from "../../../../lib/toolHref.js";

const EFFECTS = [["solid", "Solid cover"], ["blur", "Blur"], ["pixelate", "Pixelate"]];
const EFFECT_NAME = { solid: "solid cover", blur: "blur", pixelate: "pixelate" };
const KIND_LABEL = { face: "Face", manual: "Box", plate: "Plate" };
const COLOURS = [["#000000", "Black"], ["#ffffff", "White"], ["#7f7f7f", "Grey"]];
const PREVIEW_MAX = 1600; // preview canvas pixels on the long side
const DETECT_MAX = 3000; // faces are looked for on a copy no bigger than this
const FACE_MODEL = { ...AI_MODELS.faces, tool: "Find faces", does: "Finds faces in your photo and puts a numbered box over each one, ready to cover." };
const isIOS = () => typeof navigator !== "undefined" && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

let detectorReady = false; // the face finder loaded once in this tab
async function modelCached() {
  if (detectorReady) return true;
  try { return !!(await (await caches.open("transformers-cache")).match(aiUrl("blazeface"))); } catch { return false; }
}

/** Faces in the photo, in its pixels. Looks on a copy capped at DETECT_MAX px so huge photos stay quick. */
async function detect(full, onProgress) {
  const k = Math.min(1, DETECT_MAX / Math.max(full.width, full.height));
  let c = full;
  if (k < 1) { c = mkCanvas(Math.round(full.width * k), Math.round(full.height * k)); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(full, 0, 0, c.width, c.height); }
  const found = await findFaces(c, onProgress);
  detectorReady = true;
  return found.map((f) => ({ ...f, x: f.x / k, y: f.y / k, w: f.w / k, h: f.h / k }));
}

let seq = 0;

export default function BlurFace() {
  const uid = useId();
  const [queue, setQueueState] = useState([]); // [{ id, file, name, status: "waiting"|"open"|"saved"|"skipped"|"error", error? }]
  const queueRef = useRef([]);
  const setQueue = (next) => { queueRef.current = next; setQueueState(next); };
  const [cur, setCur] = useState(-1);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [img, setImg] = useState(null); // { id, name, w, h, type, scaled, nw, nh }
  const [boxes, setBoxesState] = useState([]);
  const boxesRef = useRef([]);
  const setBoxes = (f) => setBoxesState((s) => (boxesRef.current = typeof f === "function" ? f(s) : f));
  const [sel, setSel] = useState(null);
  const [drawMode, setDrawMode] = useState(false);
  const [look, setLook] = useState({ effect: "solid", strength: DEFAULT_STRENGTH, colour: "#000000" });
  const [faces, setFaces] = useState({ s: "idle" }); // idle | gate | running | done | error
  const [step, setStep] = useState("edit"); // edit | check
  const [result, setResult] = useState(null); // { url, blob, name, type, note }
  const [checked, setChecked] = useState(false);
  const [saved, setSaved] = useState("");
  const [status, setStatus] = useState("");
  const full = useRef(null);
  const preview = useRef(null);
  const overlay = useRef(null);
  const inputRef = useRef(null);
  const picRef = useRef(0);
  const checkRef = useRef(null);
  const size = img ? { w: img.w, h: img.h } : { w: 1, h: 1 };

  // ---------- faces ----------
  const addFaces = useCallback((found, pic) => {
    if (pic !== picRef.current) return;
    setBoxes((s) => [...s, ...faceBoxes(found, { w: full.current.width, h: full.current.height }, { start: nextNumber(s), prefix: `p${pic}-` })]);
    setFaces({ s: "done", n: found.length });
    setStatus(found.length ? `${plural(found.length, "face")} found and covered. Check the photo for any that were missed.` : "No faces found. Add a box over any face you can see.");
  }, []);
  const runFaces = useCallback(async (pic) => {
    setFaces({ s: "running" });
    try { addFaces(await detect(full.current), pic); }
    catch (e) { if (pic === picRef.current) setFaces({ s: "error", msg: e?.message || "The face finder couldn't run on this device." }); }
  }, [addFaces]);

  // ---------- open ----------
  const openRef = useRef(null);
  const openAt = useCallback(async (list, i) => {
    const item = list[i];
    if (!item) return;
    const pic = ++picRef.current;
    setCur(i); setOpening(true); setError(""); setSaved(""); setStep("edit"); setChecked(false); setResult(null);
    setQueue(list.map((q, k) => (k === i ? { ...q, status: "open" } : q)));
    const fail = (msg) => {
      if (pic !== picRef.current) return;
      setOpening(false);
      const next = list.map((q, k) => (k === i ? { ...q, status: "error", error: msg } : q));
      setQueue(next);
      const after = next.findIndex((q, k) => k > i && q.status === "waiting");
      if (after >= 0) { setStatus(`${item.name}: ${msg} Moving to the next photo.`); openRef.current(next, after); }
      else { full.current = null; boxesRef.current = []; setImg(null); setBoxes([]); setFaces({ s: "idle" }); setError(`${item.name}: ${msg}`); }
    };
    const bad = checkFile(item.file, { accept: IMAGE_ACCEPT });
    if (bad) return fail(bad);
    let bmp;
    try { bmp = await decode(item.file); } catch (e) { return fail(explainDecodeError(e, item.file)); }
    if (pic !== picRef.current) return bmp.close?.();
    const nw = bmp.width, nh = bmp.height, tooBig = checkPixels(nw, nh);
    if (tooBig) { bmp.close?.(); return fail(tooBig); }
    const fit = fitArea(nw, nh, isIOS() ? 16_000_000 : 50_000_000);
    let c;
    try { c = mkCanvas(fit.w, fit.h); c.getContext("2d").drawImage(bmp, 0, 0, fit.w, fit.h); }
    catch (e) { bmp.close?.(); return fail(explainDecodeError(e, item.file)); }
    bmp.close?.();
    full.current = c;
    setImg({ id: pic, name: item.name, w: fit.w, h: fit.h, type: outputType(item.file.type, item.name), scaled: fit.k < 1, nw, nh });
    setBoxes([]); setSel(null); setDrawMode(false); setOpening(false);
    if (await modelCached()) runFaces(pic);
    else if (pic === picRef.current) setFaces({ s: "gate" });
  }, [runFaces]);
  useEffect(() => { openRef.current = openAt; }, [openAt]);

  const addFiles = useCallback((files) => {
    const list = [...(files || [])].filter(Boolean);
    if (!list.length) return;
    const items = list.map((f) => ({ id: ++seq, file: f, name: f.name || "photo", status: "waiting" }));
    const before = queueRef.current, next = [...before, ...items];
    if (!full.current) openAt(next, before.length);
    else { setQueue(next); setStatus(`${plural(items.length, "photo")} added. ${next.filter((x) => x.status === "waiting").length} waiting.`); }
  }, [openAt]);

  const drag = useFileDrop((_f, all) => addFiles(all));
  useEffect(() => {
    const onPaste = (e) => {
      const fs = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith("image/"));
      if (fs.length) { e.preventDefault(); addFiles(fs); }
    };
    addEventListener("paste", onPaste);
    return () => removeEventListener("paste", onPaste);
  }, [addFiles]);

  // ---------- preview ----------
  const pScale = img ? Math.min(1, PREVIEW_MAX / Math.max(img.w, img.h)) : 1;
  useEffect(() => {
    if (!preview.current || !full.current || !img || step !== "edit") return;
    const id = requestAnimationFrame(() => renderPhoto(full.current, boxes, look, pScale, preview.current));
    return () => cancelAnimationFrame(id);
  }, [boxes, look, img, pScale, step]);

  // ---------- box edits ----------
  const update = (id, patch) => setBoxes((s) => s.map((b) => (b.id === id ? { ...b, ...(typeof patch === "function" ? patch(b) : patch) } : b)));
  const label = (b) => `${KIND_LABEL[b.kind]} ${b.n}`;
  const focusBox = (id) => requestAnimationFrame(() => document.getElementById(`${uid}-b-${id}`)?.focus());
  const remove = (b) => { setBoxes((s) => s.filter((x) => x.id !== b.id)); setSel((v) => (v === b.id ? null : v)); setStatus(`${label(b)} removed`); };
  const addBox = (kind, r, focus = true) => {
    const b = { id: `p${picRef.current}-${kind[0]}${++seq}`, kind, n: nextNumber(boxesRef.current), on: true, ...clampBox(r ?? centreBox(size, kind), size) };
    boxesRef.current = [...boxesRef.current, b];
    setBoxes((s) => [...s, b]);
    setSel(b.id);
    if (focus) focusBox(b.id);
    setStatus(kind === "plate" ? "Plate box added in the middle. Move it over the plate with the arrow keys or by dragging." : "Box added");
    return b;
  };

  const gesture = useRef(null);
  const toImg = (e) => {
    const r = overlay.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  };
  const onPointerDown = (e) => {
    if (!img || e.button > 0) return;
    const p = toImg(e), handle = e.target.closest("[data-handle]"), boxEl = e.target.closest("[data-box]");
    if (handle || boxEl) {
      const id = (handle || boxEl).closest("[data-box]").dataset.box, b = boxes.find((x) => x.id === id);
      if (!b) return;
      setSel(id);
      gesture.current = { kind: handle ? "resize" : "move", corner: handle?.dataset.handle, id, p0: p, b0: { x: b.x, y: b.y, w: b.w, h: b.h }, moved: false };
    } else if (drawMode) gesture.current = { kind: "draw", p0: p, id: null };
    else { setSel(null); return; }
    overlay.current.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e) => {
    const g = gesture.current;
    if (!g) return;
    const p = toImg(e), dx = p.x - g.p0.x, dy = p.y - g.p0.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) g.moved = true;
    if (g.kind === "draw") {
      if (!g.moved) return;
      if (!g.id) g.id = addBox("manual", { x: g.p0.x, y: g.p0.y, w: dx, h: dy }, false).id;
      else update(g.id, clampBox({ x: g.p0.x, y: g.p0.y, w: dx, h: dy }, size));
    } else if (g.kind === "move") update(g.id, moveBox(g.b0, dx, dy, size));
    else update(g.id, dragHandle(g.b0, g.corner, dx, dy, size));
  };
  const onPointerUp = () => {
    const g = gesture.current; gesture.current = null;
    if (g?.kind === "draw" && g.id) { setStatus("Box added"); setDrawMode(false); }
  };

  const stepPx = Math.max(1, Math.round(Math.max(size.w, size.h) / 100));
  const onBoxKey = (e, b) => {
    const k = e.key, d = { ArrowLeft: [-stepPx, 0], ArrowRight: [stepPx, 0], ArrowUp: [0, -stepPx], ArrowDown: [0, stepPx] }[k];
    if (d) {
      e.preventDefault();
      update(b.id, (o) => (e.shiftKey ? resizeBox(o, d[0], d[1], size) : moveBox(o, d[0], d[1], size)));
    } else if (k === "Delete" || k === "Backspace") { e.preventDefault(); remove(b); requestAnimationFrame(() => overlay.current?.closest(".bf-canvas")?.querySelector(".bf-tool")?.focus()); }
    else if (k === " " || k === "Enter") { e.preventDefault(); update(b.id, (o) => ({ on: !o.on })); setStatus(`${label(b)} ${b.on ? "not covered" : "covered"}`); }
    else if (k === "Escape") { setSel(null); e.currentTarget.blur(); }
  };

  // ---------- check + download ----------
  const [busy, setBusy] = useState(false);
  async function toCheck() {
    if (!full.current || !img) return;
    setBusy(true); setError("");
    try {
      let type = img.type, note = "";
      const c = renderPhoto(full.current, boxes, look, 1, undefined, type === "image/jpeg" ? "#ffffff" : undefined);
      let blob = await toBlob(c, type, 0.92);
      if (blob.type !== type) { type = "image/png"; note = "This browser can't save WebP, so it's saved as PNG."; blob = await toBlob(c, type); }
      const { bytes, left } = cleanExport(new Uint8Array(await blob.arrayBuffer()));
      const out = new Blob([bytes], { type });
      const base = img.name.replace(/\.[^.]+$/, "") || "photo";
      setResult({ url: URL.createObjectURL(out), blob: out, name: `${base}-blurred.${EXT[type]}`, type, note, left });
      setChecked(false); setStep("check");
      requestAnimationFrame(() => checkRef.current?.focus());
    } catch (e) { setError(e?.message || "Couldn't make the final image. It may be too big for this device."); }
    finally { setBusy(false); }
  }
  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);
  const backToEdit = () => { setStep("edit"); setChecked(false); };
  function download() {
    if (!checked || !result) return;
    save(result.blob, result.name);
    setQueue((q) => q.map((x, k) => (k === cur ? { ...x, status: "saved" } : x)));
    setSaved(`Saved ${result.name} (${kb(result.blob.size)}). It was re-encoded, so location, camera details and other metadata are not in it.`);
  }
  const nextIdx = queue.findIndex((q, k) => k > cur && q.status === "waiting");
  const goNext = () => {
    if (nextIdx >= 0) openAt(queue.map((x, k) => (k === cur && x.status === "open" ? { ...x, status: "skipped" } : x)), nextIdx);
  };
  function reset() {
    picRef.current++; full.current = null; boxesRef.current = [];
    setQueue([]); setCur(-1); setImg(null); setBoxes([]); setSel(null); setError(""); setSaved(""); setStep("edit"); setResult(null); setFaces({ s: "idle" });
  }

  const picker = <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />;
  const live = <p className="ui-sr-only" aria-live="polite">{status}</p>;

  // ---------- empty ----------
  if (!img) {
    return (
      <div className="pmx"><div className="pm-shell">
        <div className={`p2h stage pm-stage${drag ? " drag" : ""}${opening ? " busy" : ""}`}>
          {picker}{live}
          <UploadArt kind="photo" />
          <div className="copy">
            <p className="p2h-t">{drag ? "Drop them. Nothing leaves your device." : opening ? "Opening your photo…" : "Drop or paste a photo"}</p>
            {opening && <Progress label="Opening your photo" />}
            <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()} disabled={opening}>Choose photos</button>
            {error && <div className="tk-alert warn bf-err" role="alert"><span aria-hidden="true">⚠</span><span><b>Can't open this file.</b> {error}</span></div>}
            <ul className="facts">
              <li><b>Faces found for you.</b> On this device. Each one gets a numbered box you can change.</li>
              <li><b>Plates by hand.</b> Number plates aren't detected. Add a plate box and move it into place.</li>
              <li><b>Clean file out.</b> The cover is baked in and location and camera details are removed.</li>
            </ul>
          </div>
        </div>
      </div></div>
    );
  }

  const onCount = boxes.filter((b) => b.on).length;
  const picked = boxes.find((b) => b.id === sel);
  const others = queue.length > 1;
  const queueBar = others && (
    <section className="tk-card bf-queue" aria-label="Photos">
      <p><b>Photo {cur + 1} of {queue.length}</b> <span>{img.name}</span></p>
      <ol>
        {queue.map((q, k) => <li key={q.id} className={`s-${q.status}${k === cur ? " cur" : ""}`}><span>{q.name}</span> <em>{{ waiting: "waiting", open: "open", saved: "saved", skipped: "skipped", error: q.error }[q.status]}</em></li>)}
      </ol>
      {nextIdx >= 0 && step === "edit" && <button type="button" className="linkish" onClick={goNext}>Skip this photo</button>}
    </section>
  );

  // ---------- check ----------
  if (step === "check" && result) {
    return (
      <div className={`tk pmx bf${drag ? " drag" : ""}`}>
        {picker}{live}
        {queueBar}
        <section className="tk-card bf-check" aria-labelledby={`${uid}-ch`}>
          <h2 id={`${uid}-ch`} ref={checkRef} tabIndex={-1}>Check the result</h2>
          <p className="bf-lead">This is exactly what will be saved. Look over the whole photo. Detection can miss small, side-on or covered faces.</p>
          <div className="bf-frame"><img src={result.url} alt={`Final image of ${img.name} with ${plural(onCount, "area")} covered`} className="bf-img" /></div>
          <p className="hint">{img.w} × {img.h} · {EXT[result.type].toUpperCase()} · {kb(result.blob.size)}. Re-encoding removes location, camera details and other metadata.{result.note ? ` ${result.note}` : ""}</p>
          {result.left?.length > 0 && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span>These metadata blocks are still in the file: {result.left.join(", ")}.</span></div>}
          <label className="bf-tick">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} aria-describedby={`${uid}-why`} />
            <span>I have checked that every face and plate is covered</span>
          </label>
          <p id={`${uid}-why`} className="hint">Download unlocks once you tick this.</p>
          <div className="bf-acts">
            <button type="button" className="btn primary" onClick={download} disabled={!checked}>Download {EXT[result.type].toUpperCase()}</button>
            <button type="button" className="btn ghost" onClick={backToEdit}>Back to editing</button>
            {nextIdx >= 0 && <button type="button" className="btn ghost" onClick={goNext}>Next photo</button>}
          </div>
          {saved && <p className="bf-saved" role="status"><Stamp /> <span>{saved}</span></p>}
          <div className="bf-foot">
            <button type="button" className="linkish" onClick={() => inputRef.current?.click()}>Add more photos</button>
            <button type="button" className="linkish" onClick={reset}>Start over</button>
          </div>
        </section>
      </div>
    );
  }

  // ---------- edit ----------
  return (
    <div className={`tk pmx bf${drag ? " drag" : ""}`}>
      {picker}{live}
      {queueBar}
      {error && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span>{error}</span></div>}
      <div className="bf-grid">
        <section className="bf-canvas tk-card tp-land" aria-label="Photo with boxes">
          <div className="bf-tools">
            <button type="button" className="bf-tool wb-btn" onClick={() => addBox("manual")}>Add box</button>
            <button type="button" className="bf-tool wb-btn" onClick={() => addBox("plate")}>Add number plate</button>
            <button type="button" className={`bf-tool wb-btn${drawMode ? " on" : ""}`} aria-pressed={drawMode} onClick={() => setDrawMode((v) => !v)}>
              {drawMode ? "Drag on the photo" : "Draw a box"}
            </button>
            <span className="bf-dims">{img.w} × {img.h}</span>
          </div>
          <div className="bf-frame">
            <canvas ref={preview} className="bf-img" role="img" aria-label={`Preview of ${img.name} with ${plural(onCount, "box")} covered`} />
            <div ref={overlay} className={`bf-overlay${drawMode ? " draw" : ""}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              {boxes.map((b) => (
                <div key={b.id} id={`${uid}-b-${b.id}`} data-box={b.id} role="button" tabIndex={0} aria-pressed={b.on}
                  aria-label={`${label(b)}. ${b.on ? `Covered with ${EFFECT_NAME[b.effect ?? look.effect]}` : "Not covered"}. Arrow keys move, Shift with arrows resizes, Space turns on or off, Delete removes.`}
                  className={`bf-box k-${b.kind}${b.on ? "" : " off"}${sel === b.id ? " sel" : ""}`}
                  style={{ left: `${(b.x / size.w) * 100}%`, top: `${(b.y / size.h) * 100}%`, width: `${(b.w / size.w) * 100}%`, height: `${(b.h / size.h) * 100}%` }}
                  onFocus={() => setSel(b.id)} onKeyDown={(e) => onBoxKey(e, b)}>
                  <span className="bf-n" aria-hidden="true">{b.n}</span>
                  {sel === b.id && ["nw", "ne", "sw", "se"].map((c) => <span key={c} data-handle={c} className={`bf-h ${c}`} aria-hidden="true" />)}
                </div>
              ))}
            </div>
          </div>
          {picked && <Nudge label={label(picked)} onMove={(x, y) => update(picked.id, (o) => moveBox(o, x * stepPx, y * stepPx, size))} onSize={(d) => update(picked.id, (o) => resizeBox(o, d * stepPx, d * stepPx, size))} />}
          {img.scaled && <p className="hint">This photo is very large, so it's saved at {img.w} × {img.h} (from {img.nw} × {img.nh}) to fit this device's memory.</p>}
        </section>

        <aside className="bf-side">
          {faces.s === "gate" && (
            <div className="bf-gate">
              <ModelGate model={FACE_MODEL} load={(onP) => detect(full.current, onP)} onReady={(found) => addFaces(found, img.id)}>{null}</ModelGate>
            </div>
          )}
          <section className="tk-card bf-list" aria-labelledby={`${uid}-lh`}>
            <h2 id={`${uid}-lh`}>Boxes <span>{onCount} of {boxes.length} on</span></h2>
            {faces.s === "running" && <Progress label="Looking for faces" />}
            <p className="bf-faces" role="status">
              {faces.s === "running" ? "Looking for faces on your device…"
                : faces.s === "done" ? (faces.n ? `${plural(faces.n, "face")} found. Check for any that were missed.` : "No faces found. Add a box over any face you can see.")
                : faces.s === "error" ? <>Couldn't look for faces: {faces.msg} <button type="button" className="linkish" onClick={() => runFaces(img.id)}>Try again</button></>
                : faces.s === "gate" ? "Faces are found once the face finder is ready. You can add boxes by hand now." : ""}
            </p>
            <ul>
              {boxes.map((b) => (
                <li key={b.id} className={`bf-item${sel === b.id ? " sel" : ""}${b.on ? "" : " off"}`}>
                  <label className="bf-on"><input type="checkbox" checked={b.on} onChange={() => update(b.id, (o) => ({ on: !o.on }))} /><span>{label(b)}</span></label>
                  <select aria-label={`Effect for ${label(b)}`} value={b.effect ?? ""} onChange={(e) => update(b.id, { effect: e.target.value || undefined })}>
                    <option value="">Same as photo</option>
                    {EFFECTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                  <button type="button" className="bf-x" onClick={() => focusBox(b.id)} aria-label={`Select ${label(b)} on the photo`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
                  </button>
                  <button type="button" className="bf-x" onClick={() => remove(b)} aria-label={`Delete ${label(b)}`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint bf-plates"><b>Number plates are not found automatically.</b> Mark each one with Add number plate. We couldn't find a plate detector that is small enough to run on your device and licensed for free use, so plates are done by hand.</p>
          </section>

          <section className="tk-card bf-opts" aria-label="Effect">
            <fieldset className="bf-modes">
              <legend className="label">Effect</legend>
              <div className="bf-seg bf-seg-fx wb-seg">
                {EFFECTS.map(([v, t]) => (
                  <label key={v} className={look.effect === v ? "on" : ""}><input type="radio" name={`${uid}-fx`} value={v} checked={look.effect === v} onChange={() => setLook((l) => ({ ...l, effect: v }))} />{t}{v === "solid" && " (recommended)"}</label>
                ))}
              </div>
            </fieldset>
            {look.effect === "solid" ? (
              <fieldset className="bf-modes bf-cols">
                <legend className="label">Cover colour</legend>
                <div className="bf-seg wb-seg">
                  {COLOURS.map(([c, t]) => (
                    <label key={c} className={look.colour === c ? "on" : ""}><input type="radio" name={`${uid}-c`} value={c} checked={look.colour === c} onChange={() => setLook((l) => ({ ...l, colour: c }))} /><i style={{ background: c }} aria-hidden="true" />{t}</label>
                  ))}
                </div>
              </fieldset>
            ) : (
              <div className="bf-range">
                <label className="label" htmlFor={`${uid}-s`}>Strength <span>{look.strength}</span></label>
                <input id={`${uid}-s`} type="range" min="0" max="100" step="5" value={look.strength} style={{ "--v": `${look.strength}%` }} onChange={(e) => setLook((l) => ({ ...l, strength: +e.target.value }))} />
              </div>
            )}
            <p className={`bf-note${look.effect === "solid" ? "" : " warn"}`}>Blur and pixelation can sometimes be partly reversed. Use solid cover for anything sensitive.</p>
          </section>

          <section className="tk-card bf-out" aria-label="Save">
            <button type="button" className="btn primary bf-go" onClick={toCheck} disabled={busy || faces.s === "running"}>{busy ? "Making the final image…" : "Check the result"}</button>
            {busy && <Progress label="Making the final image" />}
            <p className="hint">Next you see the final image and confirm every face and plate is covered. Saved as {EXT[img.type].toUpperCase()}, with location and camera details removed.</p>
            <div className="bf-foot">
              <button type="button" className="linkish" onClick={() => inputRef.current?.click()}>Add more photos</button>
              <button type="button" className="linkish" onClick={reset}>Start over</button>
            </div>
            <p className="bf-also">Hiding text in a screenshot? Use the <a href={toolHref("/tools/privacy/screenshot-scrubber")}>screenshot scrubber</a>. Only need the location gone? <a href={toolHref("/tools/privacy/remove-photo-metadata")}>Remove photo metadata</a>.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
