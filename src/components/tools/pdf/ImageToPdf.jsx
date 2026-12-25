import { UploadArt } from "../UploadArt.jsx";
import { Progress, Saved } from "../Progress.jsx";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useRef, useState } from "react";
import { PageViewer } from "./PageViewer.jsx";
import { confirmModal } from "../../ui/modal.js";
import { useFileDrop } from "./useFileDrop.js";
import { HANDOFF_KEY, idbStorage } from "../pdf-editor/state/idbStorage.js";
import { toolHref } from "../../../lib/toolHref.js";

// pdf-lib and the image helpers load only once images are chosen.
const loadLib = () => import("../../../lib/pdf/images.js");

const SIZES = [["fit", "Fit to image"], ["a4", "A4"], ["letter", "Letter"]];
const ORIENTS = [["auto", "Auto"], ["portrait", "Portrait"], ["landscape", "Landscape"]];
const MARGINS = [["none", "None"], ["small", "Small"], ["large", "Large"]];

function Seg({ label, value, options, onChange, disabled }) {
  return (
    <div className="opt">
      <span className="label">{label}</span>
      <div className="seg wb-seg" role="radiogroup" aria-label={label}>
        {options.map(([id, txt]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? "on" : ""} disabled={disabled} onClick={() => onChange(id)}>{txt}</button>
        ))}
      </div>
    </div>
  );
}

export default function ImageToPdf() {
  const [images, setImages] = useState([]);
  const [opts, setOpts] = useState({ size: "fit", orient: "auto", margin: "none" });
  const [busy, setBusy] = useState(null); // { label, done, total }
  const [errors, setErrors] = useState([]);
  const [dragIdx, setDragIdx] = useState(null);
  const [page, setPage] = useState(1);
  const viewer = useRef(null);
  const inputRef = useRef(null);
  const drag = useFileDrop((f, all) => add(all));

  async function add(files) {
    files = [...files].filter(Boolean);
    if (!files.length) return;
    const lib = await loadLib();
    const room = lib.MAX_FILES - images.length;
    if (room <= 0) return setErrors([`Up to ${lib.MAX_FILES} images at a time.`]);
    setBusy({ label: "Reading images", done: 0, total: Math.min(files.length, room) });
    const { images: got, errors: errs } = await lib.readImages(files.slice(0, room), (done, total) => setBusy((b) => ({ ...b, done, total })));
    if (files.length > room) errs.push(`Only the first ${room} images were added (limit ${lib.MAX_FILES}).`);
    setImages((cur) => [...cur, ...got]);
    setErrors(errs);
    setBusy(null);
  }

  const move = (from, to) => setImages((cur) => {
    if (to < 0 || to >= cur.length || from === to) return cur;
    const next = [...cur]; const [m] = next.splice(from, 1); next.splice(to, 0, m); return next;
  });
  const remove = (i) => setImages((cur) => { if (cur[i]?.src) URL.revokeObjectURL(cur[i].src); return cur.filter((_, k) => k !== i); });
  const clearAll = () => setImages((cur) => { cur.forEach((im) => im.src && URL.revokeObjectURL(im.src)); return []; });
  const title = () => (images[0]?.name || "images").replace(/\.[^.]+$/, "");

  async function download() {
    const lib = await loadLib();
    setBusy({ label: "Building PDF", done: 0, total: images.length });
    try {
      const bytes = await lib.imagesToPdf(images, { ...opts, title: title() }, (done, total) => setBusy((b) => ({ ...b, done, total })));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      a.download = `${title()}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      dispatchEvent(new CustomEvent("tool:done", { detail: { file: a.download } }));
    } catch (e) { setErrors([`Could not build the PDF: ${e?.message || e}`]); }
    setBusy(null);
  }

  async function edit() {
    const lib = await loadLib();
    setBusy({ label: "Preparing the editor", done: 0, total: images.length });
    try {
      const doc = await lib.imagesToDoc(images, { ...opts, title: title() }, (done, total) => setBusy((b) => ({ ...b, done, total })));
      await idbStorage.setItem(HANDOFF_KEY, doc);
      location.href = "pdf-editor?from=images"; // relative: right at /tools/pdf/ and on the subdomain, and saved for offline at both
    } catch (e) {
      setErrors([`Could not open the editor: ${e?.message || e}`]);
      setBusy(null);
    }
  }

  const picker = <input ref={inputRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />;
  const pct = busy?.total ? Math.round((busy.done / busy.total) * 100) : 0;

  if (!images.length) {
    return (
      <div className={`p2h stage i2p${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={!!busy}>
        {picker}
        <UploadArt label={["JPG", "PDF"]} />
        {busy ? (
          <div className="copy" role="status">
            <p className="big">{busy.done}<span>/{busy.total}</span></p>
            <h2>{busy.label}</h2>
            <Progress label={busy.label} value={pct} />
          </div>
        ) : (
          <div className="copy">
            <h2>{drag ? "Drop your images." : "Drop images anywhere on this page"}</h2>
            <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose images</button>
            {errors.map((m) => <p key={m} className="err" role="alert">{m}</p>)}
            <ul className="facts">
              <li><b>One page per image,</b> in the order you add them.</li>
              <li><b>Need more control?</b> Crop, resize and rearrange in the PDF editor.</li>
            </ul>
          </div>
        )}
      </div>
    );
  }

  const startOver = async () => {
    if (await confirmModal({ title: "Start over?", description: "All images are removed from this page.", tone: "destructive", actions: [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "Start over" }] }) === "ok") { clearAll(); setErrors([]); setPage(1); }
  };
  const count = images.length;
  const vpages = images.map((im) => {
    const d = pageDims(im, opts);
    return { key: im.id, w: d.w, h: d.h, content: <div className="i2p-sheet" style={{ padding: `${(d.m / d.w) * 100}%` }}><img src={im.src || im.thumb} alt={im.name} draggable={false} decoding="async" loading="lazy" /></div> };
  });

  return (
    <div className={`p2h done ws i2p${drag ? " drag" : ""}`}>
      {picker}
      <aside className="side wb-panel lift">
        <div className="side-head">
          <a className="label crumb" href={toolHref("/tools/pdf")}>PDF tools / Image to PDF</a>
          <h1 title={title()}>{title()}</h1>
          <p className="meta">{count} {count === 1 ? "image" : "images"}, {count === 1 ? "1 page" : `${count} pages`}</p>
        </div>

        <div className="get">
          <button type="button" className="btn primary dl" disabled={!!busy} onClick={download}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>Download PDF<small>{title()}.pdf</small></span>
          </button>
          <button type="button" className="ghost wb-btn" disabled={!!busy} onClick={edit}>Crop and arrange in PDF editor</button>
        </div>

        <div className="opts">
          <Seg label="Page size" value={opts.size} options={SIZES} disabled={!!busy} onChange={(size) => setOpts((o) => ({ ...o, size }))} />
          {opts.size !== "fit" && <Seg label="Orientation" value={opts.orient} options={ORIENTS} disabled={!!busy} onChange={(orient) => setOpts((o) => ({ ...o, orient }))} />}
          <Seg label="Margin" value={opts.margin} options={MARGINS} disabled={!!busy} onChange={(margin) => setOpts((o) => ({ ...o, margin }))} />
        </div>

        {busy && <div className="busy" role="status"><span>{busy.label} {busy.done}/{busy.total}</span><Progress label={busy.label} value={pct} /></div>}
        <Saved busy={busy} />
        {errors.map((m) => <p key={m} className="err" role="alert">{m}</p>)}

        <ol className="thumbs" aria-label="Pages, drag to reorder">
          {images.map((im, i) => {
            const d = pageDims(im, opts);
            return (
              <li key={im.id} draggable className={`wb-tile ${dragIdx === i ? "dragging" : ""}${page === i + 1 ? " on" : ""}`}
                onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }}
                onDragOver={(e) => { if (dragIdx === null) return; e.preventDefault(); e.stopPropagation(); if (dragIdx !== i) { move(dragIdx, i); setDragIdx(i); } }}
                onDrop={(e) => { if (dragIdx !== null) { e.preventDefault(); e.stopPropagation(); } }}
                onDragEnd={() => setDragIdx(null)}>
                <button type="button" aria-current={page === i + 1 ? "page" : undefined} onClick={() => viewer.current?.go(i + 1)} title={im.name}>
                  <span className="tpage" style={{ aspectRatio: `${d.w} / ${d.h}`, padding: `${(d.m / d.w) * 100}%` }}><img src={im.thumb} alt="" draggable={false} /></span>
                  <span>{i + 1}</span>
                </button>
                <div className="acts">
                  <button type="button" aria-label={`Move ${im.name} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft size={13} aria-hidden="true" /></button>
                  <button type="button" aria-label={`Move ${im.name} later`} disabled={i === count - 1} onClick={() => move(i, i + 1)}><ArrowRight size={13} aria-hidden="true" /></button>
                  <button type="button" aria-label={`Remove ${im.name}`} onClick={() => remove(i)}><X size={13} aria-hidden="true" /></button>
                </div>
              </li>
            );
          })}
        </ol>

        <button type="button" className={`another wb-drop${drag ? " hot" : ""}`} onClick={() => inputRef.current?.click()} disabled={!!busy}>
          <strong>{drag ? "Drop to add images" : "Add images"}</strong>
          <small>Click or drop images anywhere</small>
        </button>
        <button type="button" className="linkish" onClick={startOver} disabled={!!busy}>Start over</button>
      </aside>

      <PageViewer ref={viewer} pages={vpages} page={Math.min(page, count)} onPage={setPage} dropLabel="Drop to add images" label="PDF page preview" />
    </div>
  );
}

/** Page size in CSS px (w, h) and margin (m) for one image, matching the PDF that will be built. */
function pageDims(im, { size, orient, margin }) {
  const m = { none: 0, small: 24, large: 48 }[margin];
  let w = im.w, h = im.h;
  if (size !== "fit") {
    w = size === "a4" ? 793.7 : 816; h = size === "a4" ? 1122.5 : 1056;
    if (orient === "landscape" || (orient === "auto" && im.w > im.h)) [w, h] = [h, w];
  } else {
    const s = Math.min(1, 1123 / Math.max(im.w, im.h)); w = im.w * s + 2 * m; h = im.h * s + 2 * m;
  }
  return { w, h, m };
}
