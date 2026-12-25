// ID photo protector (Veilmend). Open a copy of your own ID, cover what the other person doesn't need, stamp who it is
// for, check every page, save. It only covers and stamps: nothing here can write, move or change what is on the document.
// Everything stays in memory in this tab and is dropped when the page is left. File names are never kept.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, Download, LocateFixed, Plus, RotateCw, SquareDashed, X, ZoomIn, ZoomOut } from "lucide-react";
import { FilePick } from "./shared/FilePick.jsx";
import { BoxOverlay, boxStep } from "./shared/BoxEditor.jsx";
import { Nudge } from "../Nudge.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { askPdfPassword } from "../../ui/modal.js";
import { clampRect } from "../../../lib/privacy/boxes.js";
import { save } from "../../../lib/image/core.js";
import { MAX_PAGES, OpenError, openFile } from "../../../lib/privacy/id/open.js";
import { signatureSpot, turnRect } from "../../../lib/privacy/id/suggest.js";
import { COLOURS, DEFAULT_LOOK, LIMITS, PURPOSES, TEXT_MAX, drawStamp, stampDate, stampText } from "../../../lib/privacy/id/stamp.js";
import "./protect-id-photo.css";
import { toolHref } from "../../../lib/toolHref.js";

const ACCEPT = "image/jpeg,image/png,.heic,.heif,application/pdf,.pdf";
const PREVIEW_MAX = 1600;
const STEPS = ["Cover", "Stamp", "Check and save"];
const FORMATS = [["jpg", "JPG", "image/jpeg"], ["png", "PNG", "image/png"], ["pdf", "PDF", "application/pdf"]];
// What to look for. `at` is where a box you add starts, as shares of the picture (x, y, w, h).
const KINDS = [
  { id: "number", name: "Document number", box: "Document number", hint: "Passport, licence or card number.", at: [0.55, 0.12, 0.35, 0.08] },
  { id: "mrz", name: "Coded lines", box: "Coded lines", hint: "The rows with <<< repeat your number, name and date of birth.", at: [0.03, 0.8, 0.94, 0.16] },
  { id: "code", name: "Barcodes and QR codes", box: "Barcode or QR code", hint: "They can hold the same number.", at: [0.55, 0.6, 0.35, 0.2] },
  { id: "address", name: "Address", box: "Address", hint: "Leave it showing if they need proof of address.", at: [0.3, 0.6, 0.5, 0.12] },
  { id: "signature", name: "Signature", box: "Signature", hint: "Signatures can't be found automatically. Add a box if yours shows.", at: [0.35, 0.62, 0.3, 0.12] },
  { id: "other", name: "Anything else", box: "Your box", hint: "", at: [0.35, 0.4, 0.3, 0.12] },
];
let seq = 0;

const cover = (ctx, boxes, s) => { ctx.fillStyle = "#000"; for (const b of boxes) if (b.on) ctx.fillRect(Math.floor(b.x * s), Math.floor(b.y * s), Math.ceil(b.w * s), Math.ceil(b.h * s)); };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export default function ProtectIdPhoto() {
  const uid = useId();
  const [pages, setPages] = useState(/** @type {any[]} */ ([])); // { id, w, h, v, boxes, read: "wait"|"reading"|"done", failed, progress }
  const [cur, setCur] = useState(0);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(/** @type {any} */ (null));
  const [status, setStatus] = useState("");
  const [sel, setSel] = useState(/** @type {string|null} */ (null));
  const [drawing, setDrawing] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [purpose, setPurpose] = useState("");
  const [other, setOther] = useState("");
  const [recipient, setRecipient] = useState("");
  const [dateStyle, setDateStyle] = useState("month");
  const [look, setLook] = useState(DEFAULT_LOOK);
  const [seen, setSeen] = useState(/** @type {string[]} */ ([]));
  const [checked, setChecked] = useState(false);
  const [format, setFormat] = useState("");
  const [saving, setSaving] = useState(0); // page being written, 0 = idle
  const [saved, setSaved] = useState(/** @type {string[]} */ ([]));
  const root = useRef(/** @type {HTMLDivElement|null} */ (null));
  const heading = useRef(/** @type {HTMLHeadingElement|null} */ (null));
  const preview = useRef(/** @type {HTMLCanvasElement|null} */ (null));
  const input = useRef(/** @type {HTMLInputElement|null} */ (null));
  const full = useRef(new Map()); // page id -> full-size canvas
  const words = useRef(new Map()); // page id -> text found, only to place the signature box
  const queue = useRef(Promise.resolve());
  const ctl = useRef(new AbortController());

  const page = pages[Math.min(cur, pages.length - 1)];
  const size = page ? { w: page.w, h: page.h } : { w: 1, h: 1 };
  const nudge = boxStep(size) * 4;

  /** Any change to a page or the stamp means it has to be looked at again. */
  const rev = useRef(0); // goes up with every change, so a save in progress can tell that what it is writing is out of date
  const changed = useCallback(() => { rev.current++; setChecked(false); setSeen([]); setSaved([]); }, []);
  const patchPage = useCallback((id, fn) => setPages((s) => s.map((p) => (p.id === id ? { ...p, ...fn(p) } : p))), []);

  const reset = useCallback(() => {
    ctl.current.abort(); ctl.current = new AbortController();
    for (const c of full.current.values()) c.width = c.height = 0;
    full.current.clear(); words.current.clear();
    setPages([]); setCur(0); setStep(0); setBusy(""); setError(null); setStatus(""); setSel(null); setDrawing(false); setZoom(false);
    setPurpose(""); setOther(""); setRecipient(""); setDateStyle("month"); setLook(DEFAULT_LOOK); setFormat(""); setSaving(0);
    changed();
  }, [changed]);
  // Leaving the page drops the pictures and what was typed, so the Back button can't bring them up again.
  useEffect(() => {
    const bye = () => flushSync(reset);
    addEventListener("pagehide", bye);
    return () => { removeEventListener("pagehide", bye); ctl.current.abort(); import("../../../lib/privacy/ocr.js").then((m) => m.release()).catch(() => {}); };
  }, [reset]);

  // ---------- read a page: suggestions are added to what is there, never over your own boxes ----------
  const read = useCallback((id) => {
    const { signal } = ctl.current;
    queue.current = queue.current.then(async () => {
      const canvas = full.current.get(id);
      if (!canvas || signal.aborted) return;
      patchPage(id, () => ({ read: "reading", progress: 0 }));
      const { readPage } = await import("../../../lib/privacy/id/read.js");
      const res = await readPage(canvas, { signal, onProgress: (progress) => { if (!signal.aborted) patchPage(id, () => ({ progress })); } });
      if (signal.aborted || full.current.get(id) !== canvas) return; // turned or removed meanwhile
      words.current.set(id, res.ocr);
      patchPage(id, (p) => {
        const covered = (s) => p.boxes.some((b) => { const w = Math.min(b.x + b.w, s.x + s.w) - Math.max(b.x, s.x), h = Math.min(b.y + b.h, s.y + s.h) - Math.max(b.y, s.y); return w > 0 && h > 0 && w * h > s.w * s.h * 0.6; });
        const add = res.suggestions.filter((s) => !covered(s)).map((s) => ({ id: `${id}-s${++seq}`, type: s.kind, kind: "text", label: s.label, value: "", why: s.why, mode: "solid", on: true, x: s.x, y: s.y, w: s.w, h: s.h }));
        return { read: "done", failed: res.failed, boxes: [...p.boxes, ...add] };
      });
      changed();
      setStatus(res.suggestions.length ? `${plural(res.suggestions.length, "area")} suggested to cover. Check the picture yourself too.` : "Nothing found automatically. Check the picture yourself.");
    }).catch(() => { if (!signal.aborted) patchPage(id, () => ({ read: "done", failed: "text" })); });
  }, [changed, patchPage]);

  // ---------- open ----------
  const count = pages.length;
  const open = async (list) => {
    const files = [...list].filter(Boolean);
    if (!files.length || busy) return;
    const { signal } = ctl.current;
    setError(null); setBusy(files.length > 1 ? "Opening your files" : "Opening your file");
    let total = count;
    try {
      for (const f of files) {
        const canvases = await openFile(f, { room: MAX_PAGES - total, askPassword: askPdfPassword });
        if (signal.aborted) return;
        const add = canvases.map((c) => { const id = `p${++seq}`; full.current.set(id, c); return { id, w: c.width, h: c.height, v: 0, boxes: [], read: "wait", failed: "", progress: 0 }; });
        if (total) setCur(total);
        total += add.length;
        setPages((s) => [...s, ...add]); setStep(0); setSel(null); changed();
        add.forEach((p) => read(p.id));
      }
    } catch (e) {
      if (!signal.aborted) setError(e instanceof OpenError ? { text: e.message, heic: e.heic } : { text: "This file couldn't be opened. Try a JPG, PNG or PDF copy." });
    }
    if (!signal.aborted) setBusy("");
  };
  const drag = useFileDrop((_, all) => { if (count) open(all); }); // the empty state listens for itself

  // ---------- picture: photo, stamp, then covers, exactly like the saved file ----------
  const what = PURPOSES.find((p) => p[0] === purpose);
  const stamp = stampText({ purpose: purpose === "other" ? other : what?.[2] ?? "", recipient, date: stampDate(dateStyle) });
  const stampLines = (stamp?.lines ?? [`For … only, ${stampDate(dateStyle)}`]).join("\n");
  const base = useRef(/** @type {any} */ ({}));
  useEffect(() => {
    const cv = preview.current, src = page && full.current.get(page.id);
    if (!cv || !src) return;
    const s = Math.min(1, PREVIEW_MAX / Math.max(page.w, page.h)), W = Math.round(page.w * s), H = Math.round(page.h * s);
    const raf = requestAnimationFrame(() => {
      if (!src.width) return;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (base.current.src !== src) { // shrink the full-size picture once, not on every slider step
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, W, H);
        base.current = { src, c };
      }
      const ctx = cv.getContext("2d");
      ctx.drawImage(base.current.c, 0, 0);
      if (step > 0) drawStamp(ctx, W, H, stampLines.split("\n"), look);
      cover(ctx, page.boxes, s);
    });
    return () => cancelAnimationFrame(raf);
  }, [page, step, stampLines, look]);
  useEffect(() => { if (!count) base.current = {}; }, [count]);

  // ---------- boxes ----------
  const setBoxes = (fn) => { patchPage(page.id, (p) => ({ boxes: fn(p.boxes) })); changed(); };
  const update = (id, patch) => setBoxes((s) => s.map((b) => (b.id === id ? { ...b, ...(typeof patch === "function" ? patch(b) : patch) } : b)));
  const remove = (id) => {
    const kind = page.boxes.find((b) => b.id === id)?.type;
    setBoxes((s) => s.filter((b) => b.id !== id)); setSel(null); setStatus("Box removed");
    requestAnimationFrame(() => document.getElementById(`${uid}-add-${kind}`)?.focus({ preventScroll: true })); // the button pressed has gone
  };
  const addBox = (r, kind = "other") => {
    const id = `${page.id}-m${++seq}`;
    setBoxes((s) => [...s, { id, type: kind, kind: "manual", label: KINDS.find((k) => k.id === kind)?.box, value: "", why: "Added by you", mode: "solid", on: true, ...clampRect(r, size) }]);
    setSel(id);
    return id;
  };
  const focusBox = (id) => requestAnimationFrame(() => document.getElementById(`${uid}-b-${id}`)?.focus());
  const addKind = (k) => {
    const [x, y, w, h] = k.at;
    const spot = k.id === "signature" ? signatureSpot(words.current.get(page.id), size) : null;
    focusBox(addBox(spot ?? { x: x * size.w, y: y * size.h, w: w * size.w, h: h * size.h }, k.id));
    setStatus(`${k.box} box added. Move it into place.`);
  };
  const turn = () => {
    const old = full.current.get(page.id), c = document.createElement("canvas");
    c.width = old.height; c.height = old.width;
    const x = c.getContext("2d"); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(old, 0, 0);
    old.width = old.height = 0;
    full.current.set(page.id, c); words.current.delete(page.id);
    patchPage(page.id, (p) => ({ w: c.width, h: c.height, v: p.v + 1, boxes: p.boxes.map((b) => turnRect(b, p)), read: "wait", failed: "" }));
    changed(); setStatus("Picture turned. Reading it again."); read(page.id);
  };
  const dropPage = () => {
    const c = full.current.get(page.id); if (c) c.width = c.height = 0;
    full.current.delete(page.id); words.current.delete(page.id);
    setPages((s) => s.filter((p) => p.id !== page.id)); setCur((i) => Math.max(0, Math.min(i, count - 2))); setSel(null); changed(); setStatus("Page removed"); setAnnounce((a) => a + 1);
  };

  // ---------- moving between steps ----------
  const toTop = () => requestAnimationFrame(() => { const r = root.current; if (r && r.getBoundingClientRect().top < 70) r.scrollIntoView({ block: "start" }); });
  const [announce, setAnnounce] = useState(0);
  const go = (n) => { setStep(n); setSel(null); setDrawing(false); setZoom(false); if (n === 2) { setCur(0); setSeen([]); } setAnnounce((a) => a + 1); toTop(); };
  // The new step's heading takes focus once it is on the page, so a screen reader hears that the step changed.
  useEffect(() => { if (announce) heading.current?.focus({ preventScroll: true }); }, [announce]);
  const opened = count > 0;
  useEffect(() => { if (opened) { root.current?.scrollIntoView({ block: "start" }); heading.current?.focus({ preventScroll: true }); } }, [opened]);

  // ---------- save ----------
  const fmt = format || (count > 1 ? "pdf" : "jpg");
  const reading = pages.some((p) => p.read !== "done");
  const looked = (p) => step === 2 && (p === page || seen.includes(p.id)); // the page on screen counts as looked at
  const unseen = pages.map((p, i) => (looked(p) ? 0 : i + 1)).filter(Boolean);
  const blocked = !stamp ? "purpose" : reading ? "reading" : unseen.length ? "unseen" : !checked ? "tick" : "";
  async function download(only) {
    if (blocked || saving) return;
    // Each picture is taken together with its own covers, and any change while saving throws the copy away: old covers on a
    // turned or swapped picture would leave the details showing.
    const list = pages.map((p) => ({ ...p, canvas: full.current.get(p.id) })), { signal } = ctl.current, at = rev.current;
    const same = () => { if (rev.current !== at || list.some((p) => p.canvas?.width !== p.w || p.canvas.height !== p.h)) throw new Error("changed"); };
    setError(null); setSaved(only ? saved : []);
    try {
      const { fileName, pageBytes, pdfFrom } = await import("../../../lib/privacy/id/export.js");
      const make = async (p) => { same(); const out = await pageBytes({ canvas: p.canvas, boxes: p.boxes, lines: stamp.lines, look, type: fmt === "png" ? "image/png" : "image/jpeg" }); if (!signal.aborted) same(); return out; };
      let bytes, n = only ?? 1;
      if (fmt === "pdf") {
        const jpgs = [];
        for (const [i, p] of list.entries()) { setSaving(i + 1); jpgs.push(await make(p)); if (signal.aborted) return; }
        bytes = await pdfFrom(jpgs);
      } else { setSaving(n); bytes = await make(list[n - 1]); }
      if (signal.aborted) return;
      same();
      const name = fileName(fmt, n, list.length);
      save(new Blob([bytes], { type: FORMATS.find((f) => f[0] === fmt)[2] }), name);
      setSaved((s) => [...s.filter((x) => x !== name), name]);
    } catch { if (!signal.aborted) setError({ text: rev.current !== at ? "The copy changed while it was being saved, so nothing was saved. Check it again, then save." : "The copy couldn't be saved. This device may be low on memory: close other tabs and try again, or save fewer pages." }); }
    if (!signal.aborted) setSaving(0);
  }

  const alert = error && <>{error.text}{error.heic && <> <a href={toolHref("/tools/image/heic-to-jpg")}>Turn HEIC into JPG</a>, also on your device.</>}</>;

  // ---------- empty ----------
  if (!page) {
    return (
      <FilePick onFile={(f, all) => open(all)} accept={ACCEPT} multiple art="photo" title="Open a copy of your ID" button="Choose a photo or PDF" error={alert} busy={busy}
        facts={[["Cover.", "Hide the numbers and codes they don't need."], ["Stamp.", "Mark who the copy is for and why, right across it."], ["Your own ID only.", "Ask first if they need an unmarked copy. Some checks do."]]} />
    );
  }

  const boxesOn = page.boxes.filter((b) => b.on).length;
  const picked = step === 0 && page.boxes.find((b) => b.id === sel);
  const isReading = page.read !== "done";
  const slider = (key, label, show) => {
    const l = LIMITS[key], v = look[key];
    return (
      <div className="idp-slide">
        <label className="label" htmlFor={`${uid}-${key}`}>{label}</label>
        <input id={`${uid}-${key}`} type="range" min={l.min} max={l.max} step={l.step} value={v} aria-valuetext={show(v)} style={/** @type {any} */ ({ "--v": `${((v - l.min) / (l.max - l.min)) * 100}%` })} onChange={(e) => { setLook({ ...look, [key]: Number(e.target.value) }); changed(); }} />
      </div>
    );
  };

  return (
    <div ref={root} className={`tk idp vmx step-${step}${drag ? " drag" : ""}`}>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { const all = [...(e.target.files || [])]; e.target.value = ""; open(all); }} />
      <p className="ui-sr-only" role="status">{status}</p>
      <ol className="idp-steps wb-seg" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} className={step === i ? "on" : ""}><button type="button" aria-current={step === i ? "step" : undefined} onClick={() => go(i)}><b>{i + 1}</b> {s}</button></li>)}
      </ol>
      {error && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span>{alert}</span></div>}

      <div className="idp-grid">
        <section className="idp-canvas tk-card wb-panel lift tp-land" aria-label="Your copy">
          <div className="idp-bar">
            <div className="idp-pages" role="group" aria-label="Pages">
              {count > 1 && pages.map((p, i) => (
                <button key={p.id} type="button" className={`wb-btn idp-page${p === page ? " on" : ""}`} aria-pressed={p === page} aria-label={`Page ${i + 1}${looked(p) ? ", looked at" : ""}`} onClick={() => { setSeen((s) => [...s, page.id]); setCur(i); setSel(null); }}>
                  {count > 4 ? "" : "Page "}{i + 1}{looked(p) && <span aria-hidden="true"> ✓</span>}
                </button>
              ))}
              {step === 0 && count < MAX_PAGES && <button type="button" className="wb-btn idp-tool" onClick={() => input.current?.click()} disabled={!!busy} aria-label={count > 1 ? "Add a page" : "Add the other side"}><Plus size={17} aria-hidden="true" />{busy ? "Opening…" : count > 1 ? "Add" : "Other side"}</button>}
            </div>
            <div className="idp-tools">
              {step === 0 && <button type="button" className={`wb-btn idp-tool${drawing ? " on" : ""}`} aria-pressed={drawing} aria-label="Draw a box" onClick={() => setDrawing((v) => !v)}><SquareDashed size={17} aria-hidden="true" /><span>Draw<span className="idp-wide"> a box</span></span></button>}
              {step === 0 && <button type="button" className="wb-btn idp-icon" aria-label="Turn the picture" title="Turn the picture" onClick={turn}><RotateCw size={18} aria-hidden="true" /></button>}
              <button type="button" className={`wb-btn idp-icon${zoom ? " on" : ""}`} aria-pressed={zoom} aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((v) => !v)}>{zoom ? <ZoomOut size={18} aria-hidden="true" /> : <ZoomIn size={18} aria-hidden="true" />}</button>
            </div>
          </div>
          <div className={`idp-view${zoom ? " zoom" : ""}`} {...(zoom ? { tabIndex: 0, role: "group", "aria-label": "Zoomed picture, scroll to look around" } : {})}>
            <div className="idp-sheet">
              <canvas ref={preview} className="idp-img" role="img" aria-label={`Page ${pages.indexOf(page) + 1} with ${boxesOn} covered ${boxesOn === 1 ? "area" : "areas"}${step && stamp ? ` and the stamp ${stamp.text}` : ""}`} />
              {step === 0 && <BoxOverlay idPrefix={uid} boxes={page.boxes} size={size} selected={sel} drawing={drawing} onSelect={setSel} onChange={update} onRemove={remove} onAdd={(r) => addBox(r)} onDrawn={() => { setStatus("Box added"); setDrawing(false); }} />}
            </div>
          </div>
          {step === 0 && isReading && <div className="idp-reading"><Progress label="Looking for details to cover" value={page.read === "reading" ? page.progress * 100 : undefined} /><span>{page.progress < 0.3 ? "Getting the text reader ready…" : "Looking for details to cover…"} You can add boxes meanwhile.</span></div>}
          {step === 0 && drawing && <p className="idp-tip" role="status">Drag across the part you want to cover.</p>}
          {picked && <Nudge label="box" onMove={(x, y) => update(picked.id, (o) => clampRect({ ...o, x: o.x + x * nudge, y: o.y + y * nudge }, size))} onSize={(d) => update(picked.id, (o) => clampRect({ ...o, w: Math.max(nudge, o.w + d * nudge), h: Math.max(nudge / 2, o.h + (d * nudge) / 2) }, size))} />}
        </section>

        {step === 0 && (
          <section className="idp-side tk-card wb-panel" aria-labelledby={`${uid}-h`}>
            <h2 id={`${uid}-h`} ref={heading} tabIndex={-1}>Cover what they don't need</h2>
            <p className="idp-lead">Ticked areas are painted solid black. Untick anything they asked to see, and drag a box to move it.</p>
            <div className="vm-review" role="note"><span><b>Look over the whole picture yourself.</b> These are suggestions. Small, blurred or tilted text is easily missed.</span></div>
            {page.failed && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span>{page.failed === "codes" ? "Barcodes and QR codes couldn't be looked for on this device." : "The text couldn't be read on this device."} Add the boxes yourself.</span></div>}
            <ul className="idp-kinds">
              {KINDS.map((k) => {
                const mine = page.boxes.filter((b) => b.type === k.id), on = mine.filter((b) => b.on).length;
                const auto = !["signature", "other"].includes(k.id);
                return (
                  <li key={k.id} className={on ? "has" : ""}>
                    <div className="idp-kind">
                      <h3>{k.name} <span className="idp-n">{on ? `${on} covered` : mine.length ? "Showing" : auto ? (isReading ? "Looking…" : "None found") : ""}</span></h3>
                      <button type="button" id={`${uid}-add-${k.id}`} className="wb-btn idp-tool" aria-label={`Add a box for: ${k.name}`} onClick={() => addKind(k)}><Plus size={16} aria-hidden="true" />Box</button>
                      {k.hint && <p>{k.hint}</p>}
                    </div>
                    {mine.map((b) => (
                      <div key={b.id} className={`idp-item${sel === b.id ? " sel" : ""}`}>
                        <label><input type="checkbox" checked={b.on} onChange={() => update(b.id, (o) => ({ on: !o.on }))} aria-label={`Cover: ${b.label}. ${b.why}`} /><span>{b.why}</span></label>
                        <button type="button" className="wb-btn idp-icon" onClick={() => focusBox(b.id)} aria-label={`Show ${b.label} on the picture`}><LocateFixed size={17} aria-hidden="true" /></button>
                        <button type="button" className="wb-btn idp-icon" onClick={() => remove(b.id)} aria-label={`Delete the box: ${b.label}`}><X size={18} aria-hidden="true" /></button>
                      </div>
                    ))}
                  </li>
                );
              })}
            </ul>
            <button type="button" className="btn primary idp-next" onClick={() => go(1)}>Next: add the stamp <ArrowRight size={18} aria-hidden="true" /></button>
            <div className="idp-foot">{count > 1 && <button type="button" className="linkish" onClick={dropPage}>Remove this page</button>}<button type="button" className="linkish" onClick={reset}>Start over</button></div>
          </section>
        )}

        {step === 1 && (
          <section className="idp-side tk-card wb-panel" aria-labelledby={`${uid}-h`}>
            <h2 id={`${uid}-h`} ref={heading} tabIndex={-1}>Say what this copy is for</h2>
            <p className="idp-lead">The stamp repeats across the whole picture, so it's hard to crop out.</p>
            <fieldset className="idp-set">
              <legend className="label">What is it for?</legend>
              <div className="idp-chips wb-seg">{PURPOSES.map(([id, name]) => <label key={id} className={purpose === id ? "on" : ""}><input type="radio" name={`${uid}-p`} checked={purpose === id} onChange={() => { setPurpose(id); changed(); }} />{name}</label>)}</div>
            </fieldset>
            {purpose === "other" && (
              <div className="idp-field"><label className="label" htmlFor={`${uid}-o`}>Type it in a few words</label>
                <div className="idp-frame"><span aria-hidden="true">For</span><input id={`${uid}-o`} type="text" value={other} maxLength={TEXT_MAX} placeholder="car hire" autoComplete="off" autoCapitalize="none" spellCheck={false} translate="no" onChange={(e) => { setOther(e.target.value); changed(); }} /><span aria-hidden="true">only</span></div></div>
            )}
            <div className="idp-field"><label className="label" htmlFor={`${uid}-r`}>Who are you sending it to? <small>(optional)</small></label>
              <input id={`${uid}-r`} type="text" value={recipient} maxLength={TEXT_MAX} placeholder="Company or person" autoComplete="off" autoCapitalize="none" spellCheck={false} translate="no" onChange={(e) => { setRecipient(e.target.value); changed(); }} /></div>
            <fieldset className="idp-set"><legend className="label">Today's date</legend>
              <div className="idp-two wb-seg">{["month", "day"].map((d) => <label key={d} className={dateStyle === d ? "on" : ""}><input type="radio" name={`${uid}-d`} checked={dateStyle === d} onChange={() => { setDateStyle(d); changed(); }} />{stampDate(d)}</label>)}</div></fieldset>
            <div className="idp-look">
              <fieldset className="idp-set"><legend className="label">Colour</legend>
                <div className="idp-swatches">{COLOURS.map(([id, name, hex]) => <button key={id} type="button" className="wb-swatch" aria-label={name} aria-pressed={look.colour === id} style={{ background: hex }} onClick={() => { setLook({ ...look, colour: id }); changed(); }} />)}</div></fieldset>
              {slider("opacity", "Strength", (v) => `${v}%`)}
              {slider("size", "Size", (v) => `${Math.round(((v - LIMITS.size.min) / (LIMITS.size.max - LIMITS.size.min)) * 100)}%`)}
            </div>
            <p className="idp-says" role="status">{stamp ? <><span>It says</span> <b translate="no">{stamp.text}</b></> : <span>Choose what the copy is for to finish the stamp.</span>}</p>
            <div className="idp-go"><button type="button" className="wb-btn idp-back" onClick={() => go(0)}><ArrowLeft size={18} aria-hidden="true" /> Back</button>
              <button type="button" className="btn primary idp-next" disabled={!stamp} onClick={() => go(2)}>Next: check it <ArrowRight size={18} aria-hidden="true" /></button></div>
          </section>
        )}

        {step === 2 && (
          <section className="idp-side tk-card wb-panel" aria-labelledby={`${uid}-h`}>
            <h2 id={`${uid}-h`} ref={heading} tabIndex={-1}>Check it, then save</h2>
            <p className="idp-lead">This is what will be saved. Zoom in and read what still shows{count > 1 ? ", on every page" : ""}.</p>
            {boxesOn === 0 && <div className="tk-alert warn" role="note"><span aria-hidden="true">⚠</span><span><b>Nothing is covered on {count > 1 ? `page ${pages.indexOf(page) + 1}` : "this copy"}.</b> Go back if the number or codes shouldn't show.</span></div>}
            <ul className="idp-truth">
              <li><b>A stamp discourages misuse. It can't prevent it.</b> Someone determined could still crop or edit the copy.</li>
              <li><b>Ask the other person first.</b> Some checks need an unmarked copy, by law or in practice, and may refuse this one.</li>
            </ul>
            <fieldset className="idp-set"><legend className="label">Save as</legend>
              <div className="idp-three wb-seg">{FORMATS.map(([id, name]) => <label key={id} className={fmt === id ? "on" : ""}><input type="radio" name={`${uid}-f`} checked={fmt === id} onChange={() => { setFormat(id); setSaved([]); }} />{name}</label>)}</div></fieldset>
            <label className={`idp-tick${unseen.length || reading || !stamp ? " off" : ""}`}><input type="checkbox" checked={checked} disabled={!!unseen.length || reading || !stamp} onChange={(e) => setChecked(e.target.checked)} /><span>I've checked every page</span></label>
            {blocked === "purpose" && <p className="idp-why">The stamp isn't finished. <button type="button" className="linkish" onClick={() => go(1)}>Say what the copy is for</button></p>}
            {blocked === "reading" && <p className="idp-why" role="status">Still looking for details to cover. This finishes in a moment.</p>}
            {blocked === "unseen" && <p className="idp-why">Look at page {unseen.join(", ")} first.</p>}
            {fmt === "pdf" || count === 1
              ? <button type="button" className="btn primary idp-next" disabled={!!blocked || !!saving} onClick={() => download()}><Download size={18} aria-hidden="true" /> {saving ? "Saving…" : "Save the copy"}</button>
              : <div className="idp-each">{pages.map((p, i) => <button key={p.id} type="button" className="btn primary" disabled={!!blocked || !!saving} onClick={() => download(i + 1)}><Download size={18} aria-hidden="true" /> {saving === i + 1 ? "Saving…" : `Save page ${i + 1}`}</button>)}</div>}
            {!!saving && <Progress label="Saving" value={fmt === "pdf" ? ((saving - 1) / count) * 100 : undefined} />}
            {saved.length > 0 && <div className="idp-saved" role="status"><Stamp /><span><b>Saved {saved.join(", ")}.</b> It's one flat picture{fmt === "pdf" ? " per page" : ""}, with no hidden text, location, camera details or file name from the original. The original is still on your device, so send this one.</span></div>}
            <div className="idp-foot"><button type="button" className="linkish" onClick={() => go(1)}>Back to the stamp</button><button type="button" className="linkish" onClick={reset}>Start over</button></div>
          </section>
        )}
      </div>
    </div>
  );
}
