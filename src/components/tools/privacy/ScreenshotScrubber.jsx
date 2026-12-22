// Screenshot scrubber (Veilmend). Drop or paste a picture: on-device OCR reads the text, the detector flags personal
// details, and each one becomes a suggested box. The user reviews, toggles, moves, resizes, adds or deletes boxes,
// then exports a new PNG or JPEG drawn from a canvas (so no EXIF, GPS or other metadata) with a second metadata pass.
// Everything stays in this tab: no uploads, no storage. The OCR engine and its data load only when a picture is read.
import { UploadArt } from "../UploadArt.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { Nudge } from "../Nudge.jsx";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { detect } from "../../../lib/detect/index.js";
import { buildText, findingsToBoxes, lineBoxes, faceBoxes, scaleOcr, clampRect, fitArea, ocrScale } from "../../../lib/privacy/boxes.js";
import { paint, render } from "../../../lib/privacy/paint.js";
import { cleanExport } from "../../../lib/privacy/clean-export.js";
import { FACES_AVAILABLE, findFaces } from "../../../lib/privacy/faces-adapter.js";

const SEV = { high: "High", medium: "Medium", low: "Low" };
const MODES = [["solid", "Solid"], ["pixelate", "Pixelate"], ["blur", "Blur"]];
const isIOS = () => typeof navigator !== "undefined" && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const PREVIEW_MAX = 1800; // preview canvas pixels on the long side
let seq = 0;

function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: name } }));
}

async function decode(file) {
  if (!file.size) throw new Error("This file is empty.");
  if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/.test(file.type)) throw new Error("HEIC photos can't be opened here yet. Take a screenshot of it, or save it as JPEG or PNG first.");
  try { return await createImageBitmap(file); }
  catch {
    // Some browsers can't createImageBitmap certain files but can still show them in an <img>.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      return img;
    } catch { throw new Error("This file couldn't be opened as a picture. Try a PNG, JPEG or WebP screenshot."); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
  }
}

const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

export default function ScreenshotScrubber() {
  const uid = useId();
  const [phase, setPhase] = useState("idle"); // idle | loading | reading | ready
  const [error, setError] = useState("");
  const [ocrError, setOcrError] = useState("");
  const [progress, setProgress] = useState(0);
  const [img, setImg] = useState(null); // { name, w, h, scaled }
  const [ocr, setOcr] = useState(null);
  const [words, setWords] = useState([]);
  const [draft, setDraft] = useState("");
  const [boxes, setBoxes] = useState([]);
  const [sel, setSel] = useState(null);
  const [drawMode, setDrawMode] = useState(false);
  const [textMode, setTextMode] = useState("solid");
  const [format, setFormat] = useState("image/png");
  const [saved, setSaved] = useState("");
  const [status, setStatus] = useState("");
  const full = useRef(null);
  const preview = useRef(null);
  const overlay = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => () => { abortRef.current?.abort(); import("../../../lib/privacy/ocr.js").then((m) => m.release()).catch(() => {}); }, []);

  const size = img ? { w: img.w, h: img.h } : { w: 1, h: 1 };

  // ---------- detection -> text boxes (keeps edits to boxes that are still found) ----------
  // Runs when the text has been read and whenever the custom word list changes (both are events, not effects).
  const textModeRef = useRef("solid");
  // Every picture gets an id; box ids start with it, so boxes can never carry over to another picture.
  const picRef = useRef(0);
  const runDetect = useCallback((o, list, sz, pic) => {
    const built = buildText(o);
    const found = findingsToBoxes(o, built, detect(built.text, { custom: list.filter((w) => w.length >= 2) }), sz, { mode: textModeRef.current, prefix: `p${pic}-` });
    setBoxes((prev) => {
      const mine = prev.filter((b) => b.id.startsWith(`p${pic}-`));
      const old = new Map(mine.map((b) => [b.id, b]));
      return [...found.map((b) => old.get(b.id) || b), ...mine.filter((b) => b.kind !== "text")];
    });
    setStatus(found.length ? `${found.length} personal detail${found.length === 1 ? "" : "s"} found and covered. Check them below.` : "Nothing personal spotted automatically. Check the picture yourself.");
  }, []);
  const wordsRef = useRef(words);
  const changeWords = (next) => { wordsRef.current = next; setWords(next); if (ocr && img) runDetect(ocr, next, { w: img.w, h: img.h }, picRef.current); };

  // ---------- open + read ----------
  // The new file is decoded first. Only when that works does it replace the picture, boxes and text in one step;
  // a file that fails leaves the current picture as it was. A newer open() aborts this one: after every await we
  // stop if our controller was aborted, so a slow first file can never overwrite a second one.
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  const open = useCallback(async (file) => {
    if (!file) return;
    abortRef.current?.abort();
    const ctl = new AbortController(); abortRef.current = ctl;
    const hadPicture = !!full.current, wasReading = phaseRef.current === "reading";
    setError(""); setSaved("");
    if (!hadPicture) setPhase("loading");
    let bmp;
    try { bmp = await decode(file); }
    catch (e) {
      if (ctl.signal.aborted) return;
      setError(e.message);
      if (!hadPicture) setPhase("idle");
      else if (wasReading) {
        // Opening this file stopped the reading of the current picture; keep it and its boxes, say so.
        setOcr((o) => o ?? { words: [], lines: [] });
        setOcrError("Reading the text stopped when you picked another file. Open this picture again to read it, or cover things by hand.");
        setPhase("ready");
      }
      return;
    }
    if (ctl.signal.aborted) { bmp.close?.(); return; }
    const nw = bmp.naturalWidth || bmp.width, nh = bmp.naturalHeight || bmp.height;
    const fit = fitArea(nw, nh, isIOS() ? 16_000_000 : 50_000_000);
    const c = mkCanvas(fit.w, fit.h);
    c.getContext("2d").drawImage(bmp, 0, 0, fit.w, fit.h);
    bmp.close?.();
    const pic = ++picRef.current;
    full.current = c;
    setImg({ id: pic, name: file.name || "screenshot.png", w: fit.w, h: fit.h, scaled: fit.k < 1, nw, nh });
    setBoxes([]); setSel(null); setOcr(null); setOcrError(""); setProgress(0); setDrawMode(false);
    setPhase("reading"); setStatus("Reading the text in your picture");

    try {
      const k = ocrScale(fit.w, fit.h);
      const src = k === 1 ? c : (() => { const o = mkCanvas(Math.round(fit.w * k), Math.round(fit.h * k)); const x = o.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, o.width, o.height); return o; })();
      const { recognise } = await import("../../../lib/privacy/ocr.js");
      if (ctl.signal.aborted) return;
      const res = await recognise(src, { signal: ctl.signal, onProgress: (p) => { if (!ctl.signal.aborted) setProgress(p.stage === "read" ? 0.3 + p.progress * 0.7 : p.progress * 0.3); } });
      if (ctl.signal.aborted) return;
      const o = scaleOcr(res, k);
      setOcr(o);
      runDetect(o, wordsRef.current, { w: fit.w, h: fit.h }, pic);
    } catch (e) {
      if (ctl.signal.aborted || e?.name === "AbortError") return;
      setOcrError("The text in this picture couldn't be read on this device. You can still cover anything by hand.");
      setOcr({ words: [], lines: [] });
    }
    setPhase("ready");
  }, [runDetect]);

  const drag = useFileDrop((f) => open(f));

  useEffect(() => {
    const onPaste = (e) => {
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
      if (f) { e.preventDefault(); open(f); }
    };
    addEventListener("paste", onPaste);
    return () => removeEventListener("paste", onPaste);
  }, [open]);

  // ---------- preview ----------
  const pScale = img ? Math.min(1, PREVIEW_MAX / Math.max(img.w, img.h)) : 1;
  useEffect(() => {
    const cv = preview.current, src = full.current;
    if (!cv || !src || !img) return;
    const W = Math.round(img.w * pScale), H = Math.round(img.h * pScale);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const id = requestAnimationFrame(() => paint(cv.getContext("2d"), src, boxes, pScale));
    return () => cancelAnimationFrame(id);
  }, [boxes, img, pScale]);

  // ---------- box edits ----------
  const update = (id, patch) => setBoxes((s) => s.map((b) => (b.id === id ? { ...b, ...(typeof patch === "function" ? patch(b) : patch) } : b)));
  const remove = (id) => { setBoxes((s) => s.filter((b) => b.id !== id)); setSel((v) => (v === id ? null : v)); setStatus("Box removed"); };
  const addBox = (r, focus = true) => {
    const b = { id: `p${picRef.current}-m${++seq}`, kind: "manual", type: "MANUAL", label: "Your box", value: "", mode: "solid", on: true, ...clampRect(r, size) };
    setBoxes((s) => [...s, b]); setSel(b.id);
    if (focus) requestAnimationFrame(() => document.getElementById(`${uid}-b-${b.id}`)?.focus());
    return b;
  };
  const applyTextMode = (m) => { setTextMode(m); textModeRef.current = m; setBoxes((s) => s.map((b) => (b.kind === "text" || b.kind === "line" ? { ...b, mode: m } : b))); };
  const coverAllText = () => {
    if (!ocr) return;
    const add = lineBoxes(ocr, size, boxes, { mode: textMode, prefix: `p${picRef.current}-` }).filter((l) => !boxes.some((b) => b.id === l.id));
    setBoxes((s) => [...s, ...add]);
    setStatus(add.length ? `${add.length} more line${add.length === 1 ? "" : "s"} of text covered` : "Every line of text found is already covered");
  };
  const runFaces = async () => {
    const pic = picRef.current, f = await findFaces(full.current);
    if (pic !== picRef.current) return;
    setBoxes((s) => [...s.filter((b) => b.kind !== "face"), ...faceBoxes(f, size, { prefix: `p${pic}-` })]);
    setStatus(f.length ? `${f.length} face${f.length === 1 ? "" : "s"} found` : "No faces found. Draw a box over any you can see.");
  };

  // Pointer: drag a box to move it, a corner handle to resize, or the picture (in draw mode) to add a box.
  const gesture = useRef(null);
  const toImg = (e) => {
    const r = overlay.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  };
  const onPointerDown = (e) => {
    if (!img || e.button > 0) return;
    const p = toImg(e);
    const handle = e.target.closest("[data-handle]");
    const boxEl = e.target.closest("[data-box]");
    if (handle || boxEl) {
      const id = (handle || boxEl).closest("[data-box]").dataset.box;
      const b = boxes.find((x) => x.id === id);
      if (!b) return;
      setSel(id);
      gesture.current = { kind: handle ? "resize" : "move", corner: handle?.dataset.handle, id, p0: p, b0: { x: b.x, y: b.y, w: b.w, h: b.h }, moved: false };
    } else if (drawMode) {
      gesture.current = { kind: "draw", p0: p, id: null };
    } else { setSel(null); return; }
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
      if (!g.id) g.id = addBox({ x: g.p0.x, y: g.p0.y, w: dx, h: dy }, false).id;
      else update(g.id, clampRect({ x: g.p0.x, y: g.p0.y, w: dx, h: dy }, size));
    } else if (g.kind === "move") {
      update(g.id, clampRect({ ...g.b0, x: g.b0.x + dx, y: g.b0.y + dy }, size));
    } else {
      const { x, y, w, h } = g.b0, c = g.corner;
      const x1 = c.includes("w") ? x + dx : x, y1 = c.includes("n") ? y + dy : y;
      const x2 = c.includes("e") ? x + w + dx : x + w, y2 = c.includes("s") ? y + h + dy : y + h;
      update(g.id, clampRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, size));
    }
  };
  const onPointerUp = () => {
    const g = gesture.current; gesture.current = null;
    if (g?.kind === "draw" && g.id) { setStatus("Box added"); setDrawMode(false); }
  };

  const step = Math.max(1, Math.round(Math.max(size.w, size.h) / 200));
  const onBoxKey = (e, b) => {
    const k = e.key, n = e.shiftKey ? step * 10 : step;
    const dir = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[k];
    if (dir) {
      e.preventDefault();
      update(b.id, (o) => clampRect(e.altKey ? { ...o, w: o.w + dir[0], h: o.h + dir[1] } : { ...o, x: o.x + dir[0], y: o.y + dir[1] }, size));
    } else if (k === "Delete" || k === "Backspace") { e.preventDefault(); remove(b.id); }
    else if (k === " " || k === "Enter") { e.preventDefault(); update(b.id, (o) => ({ on: !o.on })); }
    else if (k === "Escape") { setSel(null); e.currentTarget.blur(); }
  };

  // ---------- export ----------
  const [exporting, setExporting] = useState(false);
  async function download() {
    if (phase !== "ready" || !full.current || !img || img.id !== picRef.current) return;
    const pic = img.id, src = full.current, mine = boxes.filter((b) => b.id.startsWith(`p${pic}-`));
    setExporting(true); setSaved("");
    try {
      const blob = await render(src, mine, format, 0.92);
      if (pic !== picRef.current) return; // another picture was opened meanwhile
      const { bytes, left } = cleanExport(new Uint8Array(await blob.arrayBuffer()));
      const ext = format === "image/jpeg" ? "jpg" : "png";
      const base = img.name.replace(/\.[^.]+$/, "") || "screenshot";
      save(new Blob([bytes], { type: format }), `${base}-scrubbed.${ext}`);
      setSaved(left.length ? `Saved, but these blocks were left in the file: ${left.join(", ")}.` : "Saved. The file was redrawn from scratch, with no location, camera, date or other hidden data.");
    } catch (e) { setError(e.message || "Couldn't save the picture."); }
    finally { setExporting(false); }
  }

  function reset() {
    abortRef.current?.abort();
    full.current = null; picRef.current++;
    setImg(null); setOcr(null); setBoxes([]); setSel(null); changeWords([]); setDraft(""); setError(""); setOcrError(""); setSaved(""); setPhase("idle"); setDrawMode(false);
  }

  const addWord = (w) => { const v = w.trim(); if (v.length >= 2 && !words.some((x) => x.toLowerCase() === v.toLowerCase())) changeWords([...words, v]); setDraft(""); };

  const picker = <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" hidden onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />;
  const live = <p className="ui-sr-only" aria-live="polite">{status}</p>;

  // ---------- empty ----------
  if (!img) {
    return (
      <div className={`p2h stage ssx-stage vmx${drag ? " drag" : ""}${phase === "loading" ? " busy" : ""}`}>
        {picker}{live}
        <UploadArt kind="photo" />
        <div className="copy">
          <h2>{drag ? "Drop it. Nothing leaves your device." : phase === "loading" ? "Opening your picture…" : "Drop or paste a screenshot"}</h2>
          {phase === "loading" && <Progress label="Opening your picture" />}
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()} disabled={phase === "loading"}>Choose a picture</button>
          {error && <div className="tk-alert warn ssx-err" role="alert"><span aria-hidden="true">⚠</span><span><b>Can't open this file.</b> {error}</span></div>}
          <ul className="facts">
            <li><b>Finds details for you.</b> Emails, phone numbers, card numbers, postcodes and more.</li>
            <li><b>Solid boxes for text.</b> Blurred text can sometimes be read back, so text is covered in solid black.</li>
            <li><b>Clean file out.</b> Location, camera and other hidden data are left behind. Paste with Ctrl+V or ⌘V.</li>
          </ul>
        </div>
      </div>
    );
  }

  // ---------- review ----------
  const textOn = boxes.filter((b) => b.on && (b.kind === "text" || b.kind === "line" || b.kind === "manual"));
  const softText = textOn.some((b) => b.mode !== "solid");
  const onCount = boxes.filter((b) => b.on).length;
  const reading = phase === "reading";
  const picked = !reading && boxes.find((b) => b.id === sel);

  return (
    <div className={`tk ssx vmx${drag ? " drag" : ""}`}>
      {picker}{live}
      <div className="vm-review ssx-review" role="note">
        <span><b>Check every box before you share.</b> Text reading and detection can miss things, especially small, faint or stylised text, and names it doesn't know. Add a box for anything missed.</span>
      </div>
      {error && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span>{error}</span></div>}

      <div className="ssx-grid">
        <section className="ssx-canvas tk-card wb-panel lift tp-land" aria-label="Picture with boxes">
          <div className="ssx-tools">
            <button type="button" className={`ssx-tool wb-btn${drawMode ? " on" : ""}`} aria-pressed={drawMode} onClick={() => setDrawMode((v) => !v)} disabled={reading}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="4" y="6" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" /></svg>
              {drawMode ? "Drag on the picture" : "Draw a box"}
            </button>
            <button type="button" className="ssx-tool wb-btn" onClick={() => addBox({ x: size.w * 0.35, y: size.h * 0.4, w: size.w * 0.3, h: size.h * 0.08 })} disabled={reading}>Add box in the middle</button>
            <span className="ssx-dims">{img.w} × {img.h}</span>
          </div>
          <div className="ssx-frame">
            <canvas ref={preview} className="ssx-img" role="img" aria-label={`Preview of ${img.name} with ${onCount} box${onCount === 1 ? "" : "es"} applied`} />
            <div ref={overlay} className={`ssx-overlay${drawMode ? " draw" : ""}`}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              {boxes.map((b) => (
                <div key={b.id} id={`${uid}-b-${b.id}`} data-box={b.id} role="button" tabIndex={0} aria-pressed={b.on}
                  aria-label={`${b.label}${b.value ? `: ${b.value}` : ""}. ${b.on ? `Covered, ${b.mode}` : "Not covered"}. Arrow keys move, Alt with arrows resizes, Space turns on or off, Delete removes.`}
                  className={`ssx-box k-${b.kind}${b.on ? "" : " off"}${sel === b.id ? " sel" : ""}`}
                  style={{ left: `${(b.x / size.w) * 100}%`, top: `${(b.y / size.h) * 100}%`, width: `${(b.w / size.w) * 100}%`, height: `${(b.h / size.h) * 100}%` }}
                  onFocus={() => setSel(b.id)} onKeyDown={(e) => onBoxKey(e, b)}>
                  {sel === b.id && ["nw", "ne", "sw", "se"].map((c) => <span key={c} data-handle={c} className={`ssx-h ${c}`} aria-hidden="true" />)}
                </div>
              ))}
            </div>
            {reading && (
              <div className="ssx-reading" role="status">
                <Progress label="Reading the picture" value={progress * 100} />
                <span>{progress < 0.3 ? "Loading the text reader (first time only)…" : "Reading the text…"} {Math.round(progress * 100)}%</span>
              </div>
            )}
          </div>
          {picked && <Nudge label="box" onMove={(x, y) => update(picked.id, (o) => clampRect({ ...o, x: o.x + x * step * 4, y: o.y + y * step * 4 }, size))} onSize={(d) => update(picked.id, (o) => clampRect({ ...o, w: Math.max(step * 4, o.w + d * step * 4), h: Math.max(step * 2, o.h + d * step * 2) }, size))} />}
          {img.scaled && <p className="hint">This picture is very large, so it's saved at {img.w} × {img.h} (from {img.nw} × {img.nh}) to fit this device's memory.</p>}
        </section>

        <aside className="ssx-side">
          <section className="tk-card ssx-list" aria-labelledby={`${uid}-lh`}>
            <h2 id={`${uid}-lh`}>Boxes <span>{onCount} of {boxes.length} on</span></h2>
            {ocrError && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span>{ocrError}</span></div>}
            {!reading && !boxes.length && !ocrError && <p className="hint">Nothing personal was spotted. That doesn't mean there's nothing there: look at the picture and draw boxes over anything private.</p>}
            {reading && <p className="hint">Suggestions appear here once the text has been read.</p>}
            <ul>
              {boxes.map((b) => (
                <li key={b.id} className={`ssx-item${sel === b.id ? " sel" : ""}${b.on ? "" : " off"}`}>
                  <label className="ssx-check">
                    <input type="checkbox" checked={b.on} onChange={() => update(b.id, (o) => ({ on: !o.on }))} />
                    <span className="k">{b.label}{b.severity && <span className={`vm-sev ${b.severity}`}>{SEV[b.severity]}</span>}</span>
                    {b.value && <span className="v">{b.value}</span>}
                  </label>
                  <select aria-label={`Style for ${b.label}${b.value ? ` ${b.value}` : ""}`} value={b.mode} onChange={(e) => update(b.id, { mode: e.target.value })}>
                    {MODES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                  <button type="button" className="ssx-x wb-btn" onClick={() => document.getElementById(`${uid}-b-${b.id}`)?.focus()} aria-label={`Select ${b.label} on the picture`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
                  </button>
                  <button type="button" className="ssx-x wb-btn" onClick={() => remove(b.id)} aria-label={`Delete ${b.label}${b.value ? ` ${b.value}` : ""}`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                  </button>
                </li>
              ))}
            </ul>
            <div className="ssx-more">
              <button type="button" className="linkish" onClick={coverAllText} disabled={reading || !ocr?.lines.length}>Cover all text found</button>
              <span className="ssx-faces">
                <button type="button" className="linkish" onClick={runFaces} disabled={!FACES_AVAILABLE || reading} aria-describedby={FACES_AVAILABLE ? undefined : `${uid}-fn`}>Find faces</button>
                {!FACES_AVAILABLE && <small id={`${uid}-fn`}>Face finding isn't ready yet. Draw a box over any face.</small>}
              </span>
            </div>
          </section>

          <section className="tk-card ssx-opts" aria-label="Options">
            <label className="label" htmlFor={`${uid}-w`}>Also cover these words</label>
            <div className="tsx-tags ssx-tags">
              {words.map((w) => <span key={w} className="tsx-tag">{w}<button type="button" aria-label={`Stop covering ${w}`} onClick={() => changeWords(words.filter((x) => x !== w))}>×</button></span>)}
              <input id={`${uid}-w`} type="text" value={draft} autoComplete="off" spellCheck={false} placeholder={words.length ? "Add another" : "A name or company, then Enter"}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWord(draft); } }}
                onBlur={() => draft && addWord(draft)} disabled={reading} />
            </div>
            <fieldset className="ssx-modes">
              <legend className="label">Style for text boxes</legend>
              <div className="ssx-mode-seg wb-seg">{MODES.map(([v, t]) => (
                <label key={v} className={textMode === v ? "on" : ""}><input type="radio" name={`${uid}-tm`} value={v} checked={textMode === v} onChange={() => applyTextMode(v)} />{t}{v === "solid" && " (safest)"}</label>
              ))}</div>
            </fieldset>
            {softText && (
              <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span><b>Blurred or pixelated text can sometimes be read back.</b> Use solid boxes for anything that must stay secret.</span></div>
            )}
          </section>

          <section className="tk-card ssx-out" aria-label="Save">
            <label className="label" htmlFor={`${uid}-f`}>Save as</label>
            <select id={`${uid}-f`} value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="image/png">PNG (sharpest for screenshots)</option>
              <option value="image/jpeg">JPEG (smaller for photos)</option>
            </select>
            <button type="button" className="btn primary ssx-dl" onClick={download} disabled={phase !== "ready" || exporting}>{exporting ? "Saving…" : "Download clean copy"}</button>
            {exporting && <Progress label="Saving" />}
            {saved && <p className="ssx-saved" role="status"><Stamp /> <span>{saved}</span></p>}
            <div className="ssx-foot">
              <button type="button" className="linkish" onClick={() => inputRef.current?.click()}>Open another picture</button>
              <button type="button" className="linkish" onClick={reset}>Start over</button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
