// Passport photo maker. Default mode only crops, rotates and scales the photo: the face finder (BlazeFace, on this
// device) suggests a crop, the crown and chin guides can be dragged or moved with the arrow keys, and the checks
// read the result. Downloads: the single photo at exact pixels (300 dpi written into the JPG), and 4 x 6 in or A4
// print sheets as JPG or as a PDF whose page is the real paper size. A separate non-official mode can change the
// background with the existing on-device background remover.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useFileDrop } from "../../pdf/useFileDrop.js";
import { Group, Row, Seg } from "../BatchTool.jsx";
import ModelGate from "../ModelGate.jsx";
import { UploadArt } from "../../UploadArt.jsx";
import { Progress, Stamp } from "../../Progress.jsx";
import { Nudge } from "../../Nudge.jsx";
import { decode, kb, save } from "../../../../lib/image/core.js";
import { checkFile, checkPixels, explainDecodeError, IMAGE_ACCEPT } from "../../../../lib/image/errors.js";
import { AI_MODELS, aiSeen, findFaces, markAiSeen, removeBackground } from "../../../../lib/image/editor/ai.js";
import { DPI, PRESETS, getPreset } from "../../../../lib/image/passport/presets.js";
import { PAPERS, covers, crownChinFromBox, eyeTiltDeg, fillCrop, headBand, headShare, heightMm, outputSize, sheetLayout, suggestCrop, toOut, toSrc } from "../../../../lib/image/passport/geometry.js";
import { runChecks } from "../../../../lib/image/passport/checks.js";
import { jpegWithDpi, makeBase, pixels, renderCrop, renderSheet, sheetPdf } from "../../../../lib/image/passport/render.js";
import "./passport.css";

export const EDIT_WARNING = "Passport offices can reject edited photos. Use the default mode for passports and visas.";
// Sizes for the non-official mode: the same pixel sizes, labelled by size only (never as a passport photo).
const OTHER = [
  { id: "35x45", from: "uk-print", label: "35 × 45 mm", file: "35x45mm" },
  { id: "2x2", from: "us-print", label: "2 × 2 in (51 × 51 mm)", file: "2x2in" },
  { id: "630x810", from: "india-online", label: "630 × 810 px", file: "630x810px" },
];
const SWATCHES = [["#ffffff", "White"], ["#f2f2f2", "Light grey"], ["#dbe9f6", "Light blue"], ["#2f5d9a", "Blue"]];
const MAX_DETECT = 1024; // the face finder sees a copy at most this big
/** 21 Dec 2026, the same as fmtDate in lib/content.js (which can't load in the browser). */
const DATE = (iso) => { const [y, m, d] = iso.split("-"); return `${+d} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[m - 1]} ${y}`; };
const sizeText = (p, out) => p.kind === "print"
  ? `${p.widthIn ? `${p.widthIn} × ${p.heightIn} in (${p.widthMm} × ${p.heightMm} mm)` : `${p.widthMm} × ${p.heightMm} mm`}, ${out.w} × ${out.h} px at ${DPI} dpi`
  : out ? `${out.w} × ${out.h} px` : `your whole photo, at least ${p.minPx.w} × ${p.minPx.h} px`;

/** Largest face, in base pixels, with its eyes. Runs the editor's face finder on a copy at most MAX_DETECT px. */
async function detect(base, onProgress) {
  const f = Math.min(1, MAX_DETECT / Math.max(base.width, base.height));
  const c = document.createElement("canvas");
  c.width = Math.round(base.width * f); c.height = Math.round(base.height * f);
  c.getContext("2d").drawImage(base, 0, 0, c.width, c.height);
  const faces = await findFaces(c, onProgress);
  if (!faces.length) return null;
  const b = faces.reduce((a, x) => (x.w * x.h > a.w * a.h ? x : a));
  const up = (p) => ({ x: p.x / f, y: p.y / f });
  return { box: { x: b.x / f, y: b.y / f, w: b.w / f, h: b.h / f }, eyes: (b.keypoints || []).slice(0, 2).map(up) };
}

export default function PassportMaker() {
  const [use, setUse] = useState("official");
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [otherId, setOtherId] = useState(OTHER[0].id);
  const [photo, setPhoto] = useState(null); // { name, src (bitmap), turns }
  const [base, setBase] = useState(null); // canvas, the photo after quarter turns
  const [crop, setCrop] = useState(null);
  const [guides, setGuides] = useState(null); // { crown: {x,y}, chin: {x,y} } in base pixels
  const [face, setFace] = useState(null);
  const [find, setFind] = useState({ s: "idle" }); // idle | running | found | none | error
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [checks, setChecks] = useState([]);
  const [saved, setSaved] = useState(null);
  const [bgColour, setBgColour] = useState("#ffffff");
  const [bgGate, setBgGate] = useState(false);
  const [cut, setCut] = useState(null); // cut-out of `base` (non-official mode)
  const inputRef = useRef(null);
  const ids = { doc: useId(), size: useId(), zoom: useId(), rot: useId(), info: useId() };

  const official = use === "official";
  const other = OTHER.find((o) => o.id === otherId);
  const preset = getPreset(official ? presetId : other.from);
  const fixed = outputSize(preset);
  const out = fixed ?? (base ? { w: base.width, h: base.height } : { w: 600, h: 750 });
  const band = headBand(preset);
  const guided = preset.crop && !!guides;

  // The picture we crop: in the non-official mode, the cut-out on the chosen colour once the background is changed.
  const work = useMemo(() => {
    if (!base || official || !cut) return base;
    const c = document.createElement("canvas"); c.width = base.width; c.height = base.height;
    const x = c.getContext("2d"); x.fillStyle = bgColour; x.fillRect(0, 0, c.width, c.height); x.drawImage(cut, 0, 0, c.width, c.height);
    return c;
  }, [base, cut, bgColour, official]);

  /** Guides at the middle of the band for the current crop (no face, or after a reset). */
  const defaultGuides = useCallback((c, o, p) => {
    const b = headBand(p) ?? { min: 0.7, max: 0.8 }, t = (b.min + b.max) / 2, top = (1 - t) * 0.4 * o.h;
    return { crown: toSrc(c, o, { x: o.w / 2, y: top }), chin: toSrc(c, o, { x: o.w / 2, y: top + t * o.h }) };
  }, []);

  // Crop and guides follow the preset and the photo. A found face suggests the crop.
  const place = useCallback((b, p, f, keepA = 0) => {
    const o = outputSize(p) ?? { w: b.width, h: b.height };
    if (!p.crop) { setCrop(fillCrop({ w: b.width, h: b.height }, o)); setGuides(null); return; }
    if (f) {
      const g = crownChinFromBox(f.box);
      const c = suggestCrop(g.crown, g.chin, p, o, keepA);
      if (c) { setCrop(c); setGuides(g); return; }
      // No published head band (India print): centre the face and zoom so it fills about 75% of the height.
      const k = (g.chin.y - g.crown.y) / (0.75 * o.h), cc = { cx: f.box.x + f.box.w / 2, cy: (g.crown.y + g.chin.y) / 2 + 0.02 * o.h * k, k, a: keepA };
      setCrop(cc); setGuides(g); return;
    }
    const c = fillCrop({ w: b.width, h: b.height }, o);
    c.k *= 0.85; // a little zoomed in, so the frame stays inside the photo
    setCrop(c); setGuides(defaultGuides(c, o, p));
  }, [defaultGuides]);

  const runFind = useCallback(async (b, p) => {
    setFind({ s: "running", text: "Loading the face finder…" });
    try {
      const f = await detect(b, (x) => setFind({ s: "running", text: x.phase === "download" ? `Downloading the face finder once: ${(x.loaded / 1048576).toFixed(1)} MB` : x.text }));
      markAiSeen("faces");
      setFace(f);
      setFind({ s: f ? "found" : "none" });
      place(b, p, f);
    } catch (e) {
      setFind({ s: "error", text: e?.message || "The face finder could not start." });
    }
  }, [place]);

  async function open(file) {
    if (!file) return;
    setErr(null); setSaved(null);
    const bad = checkFile(file, { accept: IMAGE_ACCEPT });
    if (bad) return setErr(bad);
    setBusy(true);
    try {
      const src = await decode(file);
      const big = checkPixels(src.width, src.height);
      if (big) { src.close?.(); setBusy(false); return setErr(big); }
      const b = makeBase(src, 0);
      setPhoto({ name: file.name, src, turns: 0 });
      setBase(b); setCut(null); setBgGate(false); setFace(null);
      place(b, preset, null);
      if (preset.crop && aiSeen("faces")) runFind(b, preset); else setFind({ s: "idle" });
    } catch (e) {
      setErr(explainDecodeError(e, file));
    }
    setBusy(false);
  }

  function turn(d) {
    const turns = photo.turns + d, b = makeBase(photo.src, turns);
    setPhoto({ ...photo, turns }); setBase(b); setCut(null); setBgGate(false); setFace(null);
    place(b, preset, null);
    if (preset.crop && find.s !== "idle") runFind(b, preset);
  }

  // Free the decoded photo when another one replaces it, and on unmount.
  useEffect(() => { const src = photo?.src; return () => src?.close?.(); }, [photo?.src]);

  // Changing document or size re-places the crop for the new shape.
  const lastPreset = useRef(preset.id);
  useEffect(() => {
    if (!base || lastPreset.current === preset.id) return;
    lastPreset.current = preset.id;
    place(base, preset, face, crop?.a ?? 0);
  }, [preset.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Checks, a moment after the last change.
  useEffect(() => {
    if (!work || !crop) return;
    const id = setTimeout(() => {
      const cv = renderCrop(work, crop, out), img = pixels(cv);
      const share = guided ? headShare(crop, out, guides.crown, guides.chin) : null;
      let faceRect;
      if (face) {
        const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => toOut(crop, out, { x: face.box.x + u * face.box.w, y: face.box.y + v * face.box.h }));
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        faceRect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      } else if (guided) {
        const a = toOut(crop, out, guides.crown).y, b = toOut(crop, out, guides.chin).y;
        faceRect = { x: out.w * 0.3, y: a + (b - a) * 0.2, w: out.w * 0.4, h: (b - a) * 0.7 };
      } else faceRect = { x: out.w * 0.3, y: out.h * 0.2, w: out.w * 0.4, h: out.h * 0.35 };
      setChecks(runChecks({
        img, preset, share, crownY: guided ? toOut(crop, out, guides.crown).y : null, face: faceRect,
        tilt: face?.eyes?.length === 2 ? eyeTiltDeg(crop, out, face.eyes) : null, found: !!face, k: crop.k,
        covers: covers(crop, out, { w: work.width, h: work.height }), src: { w: work.width, h: work.height }, official,
      }));
    }, 160);
    return () => clearTimeout(id);
  }, [work, crop, guides, face, preset.id, official, out.w, out.h, guided]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Downloads ----
  const stem = official ? `passport-${preset.id}` : `photo-${other.file}`;
  async function single() {
    setBusy(true);
    try {
      const cv = renderCrop(work, crop, out);
      let blob;
      if (preset.kind === "print") blob = await jpegWithDpi(cv, DPI);
      else {
        // Digital: keep it under the published maximum when there is one.
        const max = preset.fileSize?.maxMB ? preset.fileSize.maxMB * 1e6 : Infinity;
        for (const q of [0.92, 0.85, 0.75, 0.65]) { blob = await jpegWithDpi(cv, 72, q); if (blob.size <= max) break; }
      }
      const name = `${stem}${preset.kind === "print" ? "" : `-${out.w}x${out.h}`}.jpg`;
      save(blob, name);
      setSaved({ name, size: blob.size });
    } finally { setBusy(false); }
  }
  async function sheet(paperId, fmt) {
    setBusy(true);
    try {
      const paper = PAPERS[paperId];
      const caption = `${official ? `${preset.label}: ` : ""}${official ? sizeText(preset, out).split(",")[0] : other.label} photos on a ${paper.label} sheet, ${DPI} dpi`;
      const { canvas } = renderSheet(renderCrop(work, crop, out), paper, caption);
      const name = `${stem}-sheet-${paper.id}.${fmt}`;
      const blob = fmt === "pdf" ? await sheetPdf(canvas, paper) : await jpegWithDpi(canvas, DPI);
      save(blob, name);
      setSaved({ name, size: blob.size });
    } finally { setBusy(false); }
  }

  const drag = useFileDrop((f) => !busy && open(f));
  const picker = <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} hidden aria-label="Choose a photo" onChange={(e) => { open(e.target.files[0]); e.target.value = ""; }} />;

  const modeBar = (
    <div className="pm-bar">
      <Group label="Use"><Seg label="Use" value={use} onChange={(u) => { setUse(u); setBgGate(false); }} options={[["official", "Passport or visa"], ["other", "CV, ID badge or other non-official use"]]} /></Group>
      <Row />
      {official ? (
        <Group label="Document" grow>
          <select id={ids.doc} className="pp-sel" aria-label="Document" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Group>
      ) : (
        <Group label="Size" grow>
          <select id={ids.size} className="pp-sel" aria-label="Size" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
            {OTHER.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </Group>
      )}
    </div>
  );

  const info = official ? <PresetInfo p={preset} out={fixed} id={ids.info} /> : (
    <div className="pp-info"><p className="tk-alert warn pp-editwarn" role="note">{EDIT_WARNING}</p><p className="pp-size">Size: {other.label}{fixed && preset.kind === "print" ? `, ${fixed.w} × ${fixed.h} px at ${DPI} dpi` : ""}.</p></div>
  );

  if (!base) {
    return (
      <div className={`pmx pp${drag ? " drag" : ""}`}>
        <div className="pm-shell">
          {modeBar}
          <div className={`p2h stage pm-stage${drag ? " drag" : ""}${busy ? " busy" : ""}`}>
            {picker}
            <UploadArt kind="photo" />
            <div className="copy">
              <p className="p2h-t">{drag ? "Drop it. Nothing leaves your device." : busy ? "Opening your photo…" : "Drop a photo of your face, taken straight on against a plain wall"}</p>
              {busy && <Progress label="Opening your photo" />}
              {!busy && <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose photo</button>}
              {err && <div className="tk-alert danger" role="alert">{err}</div>}
              <ul className="facts">
                <li><b>Crop, rotate and scale only.</b> Your face is never retouched.</li>
                <li><b>Checked against published size rules</b> from each official page.</li>
              </ul>
            </div>
          </div>
          {info}
        </div>
      </div>
    );
  }

  const warn = checks.filter((c) => c.level === "warn").length;
  const prints = preset.kind === "print";
  const sheets = prints ? Object.values(PAPERS).map((p) => ({ p, n: sheetLayout(out, p).cells.length })) : [];
  return (
    <div className={`pmx pp${drag ? " drag" : ""}`}>
      {picker}
      <div className="pm-shell pm-shell-flat">{modeBar}{info}</div>
      <div className="pp-work tp-land">
        <div className="pp-left wb-panel lift">
          {crop && <Frame base={work} crop={crop} setCrop={setCrop} out={out} guides={guided ? guides : null} setGuides={setGuides} band={band} preset={preset} movable={preset.crop} />}
          {preset.crop && crop && (
            <div className="pp-ctrls" role="group" aria-label="Crop">
              <label className="pp-ctl" htmlFor={ids.zoom}><span>Zoom</span>
                <ZoomSlider id={ids.zoom} crop={crop} setCrop={setCrop} base={work} out={out} />
              </label>
              <label className="pp-ctl" htmlFor={ids.rot}><span>Rotate</span>
                <input id={ids.rot} className="pm-range" type="range" min="-15" max="15" step="0.5" value={Math.round(((crop.a * 180) / Math.PI) * 2) / 2}
                  style={{ "--v": `${(((crop.a * 180) / Math.PI + 15) / 30) * 100}%` }} aria-valuetext={`${((crop.a * 180) / Math.PI).toFixed(1)} degrees`}
                  onChange={(e) => setCrop({ ...crop, a: (+e.target.value * Math.PI) / 180 })} />
                <span className="pm-val">{((crop.a * 180) / Math.PI).toFixed(1)}°</span>
              </label>
            </div>
          )}
          {preset.crop && crop && (
            <div className="pp-nudges">
              <Nudge label="photo" onMove={(x, y) => setCrop({ ...crop, cx: crop.cx - x * 0.01 * out.h * crop.k, cy: crop.cy - y * 0.01 * out.h * crop.k })} />
              {guided && <Nudge label="top of head line" vertical onMove={(_x, y) => setGuides(moveGuide("crown", toOut(crop, out, guides.crown).y + y * 0.01 * out.h, guides, crop, out))} />}
              {guided && <Nudge label="chin line" vertical onMove={(_x, y) => setGuides(moveGuide("chin", toOut(crop, out, guides.chin).y + y * 0.01 * out.h, guides, crop, out))} />}
            </div>
          )}
          <div className="pp-btns">
            <button type="button" className="btn ghost" onClick={() => turn(-1)}>Turn left 90°</button>
            <button type="button" className="btn ghost" onClick={() => turn(1)}>Turn right 90°</button>
            {preset.crop && face?.eyes?.length === 2 && (
              <button type="button" className="btn ghost" onClick={() => {
                const [l, r] = [...face.eyes].sort((p, q) => p.x - q.x);
                setCrop({ ...crop, a: -Math.atan2(r.y - l.y, r.x - l.x) });
              }}>Straighten</button>
            )}
            {guided && band && <button type="button" className="btn ghost" onClick={() => { const c = suggestCrop(guides.crown, guides.chin, preset, out, crop.a); if (c) setCrop(c); }}>Fit crop to guides</button>}
            <button type="button" className="btn ghost" onClick={() => inputRef.current?.click()}>Another photo</button>
          </div>
        </div>

        <div className="pp-right">
          {preset.crop && <FaceFinder find={find} onFind={() => runFind(work, preset)} />}
          {!official && (
            <section className="pp-card" aria-labelledby="pp-bg-h">
              <h2 id="pp-bg-h">Background</h2>
              <div className="pm-sws" role="radiogroup" aria-label="Background colour">
                {SWATCHES.map(([c, n]) => <button key={c} type="button" role="radio" aria-checked={bgColour === c} className={`pm-sw${bgColour === c ? " on" : ""}`} style={{ background: c }} aria-label={n} onClick={() => setBgColour(c)} />)}
                <label className="pm-swatch" title="Any colour"><input type="color" value={bgColour} onChange={(e) => setBgColour(e.target.value)} aria-label="Any colour" /><span className="pm-sw-any" /></label>
              </div>
              {cut ? <p className="pp-note">Background changed on this device. Pick another colour any time.</p>
                : bgGate ? <ModelGate model={AI_MODELS["remove-bg"]} load={(onP, signal) => removeBackground(base, onP, signal)} onReady={(c) => setCut(c)}>{() => null}</ModelGate>
                  : <button type="button" className="btn ghost" onClick={() => setBgGate(true)}>Change background</button>}
            </section>
          )}
          <section className="pp-card" aria-labelledby="pp-checks-h">
            <h2 id="pp-checks-h">Checked against published size rules</h2>
            <p className="pp-sum" aria-live="polite">{checks.length ? (warn ? `${warn} thing${warn > 1 ? "s" : ""} to look at.` : "Nothing to fix that we can measure.") : "Checking…"}</p>
            <ul className="pp-checks">
              {checks.map((c) => <li key={c.id} className={`pp-ck ${c.level}`}><span className="pp-ck-i" aria-hidden="true">{c.level === "warn" ? "!" : c.level === "ok" ? "✓" : "i"}</span><span><span className="sr-only">{c.level === "warn" ? "Warning: " : c.level === "ok" ? "OK: " : "Note: "}</span>{c.text}</span></li>)}
            </ul>
            <p className="pp-note">These are estimates made on your device. The official page decides{official ? <>: <a href={preset.source.url} target="_blank" rel="noopener">{preset.source.title}</a></> : ""}.</p>
          </section>
          <section className="pp-card" aria-labelledby="pp-dl-h">
            <h2 id="pp-dl-h">Download</h2>
            <div className="pp-dl">
              <button type="button" className="btn primary" disabled={busy} onClick={single}>Photo (JPG, {out.w} × {out.h} px)</button>
              {sheets.map(({ p, n }) => (
                <div key={p.id} className="pp-sheet" role="group" aria-label={`${p.label} sheet`}>
                  <span><b>{p.label} sheet</b>, {n} {n === 1 ? "copy" : "copies"}</span>
                  <button type="button" className="btn ghost" disabled={busy || !n} onClick={() => sheet(p.id, "jpg")} aria-label={`${p.label} sheet as JPG`}>JPG</button>
                  <button type="button" className="btn ghost" disabled={busy || !n} onClick={() => sheet(p.id, "pdf")} aria-label={`${p.label} sheet as PDF`}>PDF</button>
                </div>
              ))}
            </div>
            {prints && <p className="pp-note">Print at 100% or “actual size”, never “fit to page”. Measure one photo with a ruler before you cut.</p>}
            {busy && <Progress label="Making your file" />}
            {saved && <p className="pp-note" role="status"><Stamp /> Saved {saved.name} ({kb(saved.size)}).{official && preset.fileSize?.minKB && saved.size < preset.fileSize.minKB * 1000 ? ` That is under the ${preset.fileSize.minKB} KB minimum: use a bigger photo.` : ""}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

/** Size, head height and background for the chosen document, with its source and the date we checked it. */
function PresetInfo({ p, out, id }) {
  const head = p.head ? `${p.head.minMm} to ${p.head.maxMm} mm, chin to crown` : p.facePct ? `${p.facePct.min} to ${p.facePct.max}% of the photo` : "not published";
  const file = p.fileSize ? [p.fileSize.minKB ? `at least ${p.fileSize.minKB} KB` : null, p.fileSize.maxMB ? `at most ${p.fileSize.maxMB} MB` : null].filter(Boolean).join(", ") || "not published" : null;
  return (
    <div className="pp-info" id={id}>
      <dl className="pp-facts">
        <div><dt>Size</dt><dd>{sizeText(p, out)}</dd></div>
        <div><dt>Head</dt><dd>{head}</dd></div>
        <div><dt>Background</dt><dd>{p.backgroundText}</dd></div>
        {file !== null && <div><dt>File size</dt><dd>{file}</dd></div>}
      </dl>
      <p className="pp-src">{p.scope} Source: <a href={p.source.url} target="_blank" rel="noopener">{p.source.title}</a>, last checked {DATE(p.lastChecked)}.</p>
    </div>
  );
}

function FaceFinder({ find, onFind }) {
  if (find.s === "running") return <p className="pp-card pp-find" role="status">{find.text}<Progress label="Finding your face" /></p>;
  if (find.s === "found") return <p className="pp-card pp-find" role="status">Face found. The guides show where we think your crown and chin are. Move them if they are off.</p>;
  if (find.s === "none") return <p className="pp-card pp-find warn" role="status">No face found, place the guides yourself: move the top line to the top of your head and the bottom line to your chin, then press Fit crop to guides.</p>;
  return (
    <div className="pp-card pp-find">
      {find.s === "error" && <p role="alert">{find.text}</p>}
      <p>Find your face automatically to place the guides. The face finder runs on this device and downloads once (about 14 MB). Or place the guides yourself.</p>
      <button type="button" className="btn ghost" onClick={onFind}>{find.s === "error" ? "Try again" : "Find my face"}</button>
    </div>
  );
}

function ZoomSlider({ id, crop, setCrop, base, out }) {
  const fill = fillCrop({ w: base.width, h: base.height }, out).k;
  const z = Math.round((fill / crop.k) * 100);
  const lo = 50, hi = 600;
  return (
    <>
      <input id={id} className="pm-range" type="range" min={lo} max={hi} step="1" value={Math.min(hi, Math.max(lo, z))} style={{ "--v": `${((Math.min(hi, Math.max(lo, z)) - lo) / (hi - lo)) * 100}%` }}
        aria-valuetext={`${z}%`} onChange={(e) => setCrop({ ...crop, k: fill / (+e.target.value / 100) })} />
      <span className="pm-val">{z}%</span>
    </>
  );
}

/**
 * The output frame: the photo drawn exactly as it will be saved, with draggable crown and chin guides and the band
 * the chin has to land in. Drag the photo (or use the arrow keys, + and -) to move and zoom it.
 */
function Frame({ base, crop, setCrop, out, guides, setGuides, band, preset, movable }) {
  const wrap = useRef(null), cv = useRef(null);
  const [W, setW] = useState(320);
  useEffect(() => {
    // Measure the column, not the wrapper, so a wide frame can't hold its own box open.
    const el = wrap.current?.parentElement; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth - 48));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const maxH = 520;
  const dispW = Math.max(120, Math.min(W, 380, (maxH * out.w) / out.h));
  const s = dispW / out.w, dispH = out.h * s;
  const { w: ow, h: oh } = out;
  useEffect(() => {
    const id = requestAnimationFrame(() => cv.current && renderCrop(base, crop, { w: ow, h: oh }, Math.min(2, s * (window.devicePixelRatio || 1)), cv.current));
    return () => cancelAnimationFrame(id);
  }, [base, crop, ow, oh, s]);

  // Pan by dragging.
  const pan = useRef(null);
  const down = (e) => {
    if (!movable || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pan.current = { x: e.clientX, y: e.clientY, c: crop };
  };
  const move = (e) => {
    const p = pan.current; if (!p) return;
    const dx = (e.clientX - p.x) / s, dy = (e.clientY - p.y) / s;
    const cos = Math.cos(-p.c.a), sin = Math.sin(-p.c.a);
    setCrop({ ...p.c, cx: p.c.cx - (dx * cos - dy * sin) * p.c.k, cy: p.c.cy - (dx * sin + dy * cos) * p.c.k });
  };
  const up = () => { pan.current = null; };
  const keys = (e) => {
    if (!movable) return;
    const step = (e.shiftKey ? 0.05 : 0.01) * out.h * crop.k;
    const d = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (d) { e.preventDefault(); return setCrop({ ...crop, cx: crop.cx + d[0], cy: crop.cy + d[1] }); }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); setCrop({ ...crop, k: crop.k / 1.03 }); }
    if (e.key === "-" || e.key === "_") { e.preventDefault(); setCrop({ ...crop, k: crop.k * 1.03 }); }
  };

  const y = (pt) => toOut(crop, out, pt).y * s;
  const crownY = guides ? y(guides.crown) : 0, chinY = guides ? y(guides.chin) : 0;
  return (
    <div ref={wrap} className="pp-framewrap">
      <div className="pp-frame" style={{ width: dispW, height: dispH }}>
        <canvas ref={cv} className="pp-canvas" style={{ width: dispW, height: dispH }}
          tabIndex={movable ? 0 : -1} role={movable ? "group" : "img"} aria-roledescription={movable ? "photo position" : undefined}
          aria-label={movable ? "Photo in the frame. Drag, or use the arrow keys to move it and + or - to zoom." : "Your photo"}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} />
        {guides && band && (
          <div className="pp-band" aria-hidden="true" style={{ top: crownY + band.min * dispH, height: (band.max - band.min) * dispH }}><span>Chin here</span></div>
        )}
        {guides && <Guide which="crown" label="Top of head guide" y={crownY} dispH={dispH} preset={preset} guides={guides} setGuides={setGuides} crop={crop} out={out} s={s} />}
        {guides && <Guide which="chin" label="Chin guide" y={chinY} dispH={dispH} preset={preset} guides={guides} setGuides={setGuides} crop={crop} out={out} s={s} />}
      </div>
    </div>
  );
}

/** Guides with one line moved to `oy` (output pixels), kept inside the photo and clear of the other line. */
function moveGuide(which, oy, guides, crop, out) {
  const minGap = 0.05 * out.h;
  const other = toOut(crop, out, guides[which === "crown" ? "chin" : "crown"]).y;
  const v = which === "crown" ? Math.min(oy, other - minGap) : Math.max(oy, other + minGap);
  const clamped = Math.max(0, Math.min(out.h, v));
  return { ...guides, [which]: toSrc(crop, out, { x: out.w / 2, y: clamped }) };
}

function Guide({ which, label, y, dispH, preset, guides, setGuides, crop, out, s }) {
  const setY = (oy) => setGuides(moveGuide(which, oy, guides, crop, out));
  const drag = useRef(false);
  const top = y;
  const pct = (top / dispH) * 100;
  const mm = preset.kind === "print" ? (pct / 100) * heightMm(preset) : null;
  return (
    <div className={`pp-guide ${which}`} style={{ top }}>
      <span className="pp-guide-line" aria-hidden="true" />
      <span className="pp-guide-h" role="slider" tabIndex={0} aria-label={label} aria-orientation="vertical"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
        aria-valuetext={mm != null ? `${mm.toFixed(1)} mm from the top` : `${Math.round(pct)}% from the top`}
        onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = true; }}
        onPointerMove={(e) => { if (!drag.current) return; const r = e.currentTarget.parentElement.parentElement.getBoundingClientRect(); setY((e.clientY - r.top) / s); }}
        onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}
        onKeyDown={(e) => {
          const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (!d) return;
          e.preventDefault();
          setY(toOut(crop, out, guides[which]).y + d * (e.shiftKey ? 0.02 : 0.004) * out.h);
        }}>
        {which === "crown" ? "Top of head" : "Chin"}
      </span>
    </div>
  );
}
