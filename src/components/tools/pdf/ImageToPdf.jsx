import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useRef, useState } from "react";
import { useFileDrop } from "./useFileDrop.js";
import { HANDOFF_KEY, idbStorage } from "../pdf-editor/state/idbStorage.js";

// pdf-lib and the image helpers load only once images are chosen.
const loadLib = () => import("../../../lib/pdf/images.js");

const SIZES = [["fit", "Fit to image"], ["a4", "A4"], ["letter", "Letter"]];
const ORIENTS = [["auto", "Auto"], ["portrait", "Portrait"], ["landscape", "Landscape"]];
const MARGINS = [["none", "None"], ["small", "Small"], ["large", "Large"]];

function Seg({ label, value, options, onChange, disabled }) {
  return (
    <div className="i2p-opt">
      <span className="label">{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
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
  const remove = (i) => setImages((cur) => cur.filter((_, k) => k !== i));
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
    } catch (e) { setErrors([`Could not build the PDF: ${e?.message || e}`]); }
    setBusy(null);
  }

  async function edit() {
    const lib = await loadLib();
    setBusy({ label: "Preparing the editor", done: 0, total: images.length });
    try {
      const doc = await lib.imagesToDoc(images, { ...opts, title: title() }, (done, total) => setBusy((b) => ({ ...b, done, total })));
      await idbStorage.setItem(HANDOFF_KEY, doc);
      location.href = "/tools/pdf-editor?from=images";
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
        <div className="sheet" aria-hidden="true">
          <span className="corner" />
          <div className="i2p-demo"><i /><i /><i /></div>
          <div className="seam"><span>JPG · PNG</span><span>PDF</span></div>
        </div>
        {busy ? (
          <div className="copy" role="status">
            <p className="big">{busy.done}<span>/{busy.total}</span></p>
            <h2>{busy.label}</h2>
            <div className="meter"><i style={{ width: `${pct}%` }} /></div>
          </div>
        ) : (
          <div className="copy">
            <h2>{drag ? "Drop your images." : "Drop images anywhere on this page"}</h2>
            <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose images</button>
            {errors.map((m) => <p key={m} className="err" role="alert">{m}</p>)}
            <ul className="facts">
              <li><b>One page per image,</b> in the order you add them.</li>
              <li><b>Need more control?</b> Crop, resize and rearrange in the PDF editor.</li>
              <li><b>Stays on your device.</b> Nothing is uploaded.</li>
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`i2p ws${drag ? " drag" : ""}`}>
      {picker}
      <div className="i2p-bar">
        <div className="i2p-opts">
          <Seg label="Page size" value={opts.size} options={SIZES} disabled={!!busy} onChange={(size) => setOpts((o) => ({ ...o, size }))} />
          {opts.size !== "fit" && <Seg label="Orientation" value={opts.orient} options={ORIENTS} disabled={!!busy} onChange={(orient) => setOpts((o) => ({ ...o, orient }))} />}
          <Seg label="Margin" value={opts.margin} options={MARGINS} disabled={!!busy} onChange={(margin) => setOpts((o) => ({ ...o, margin }))} />
        </div>
        <div className="i2p-go">
          <button type="button" className="btn primary" disabled={!!busy} onClick={download}>Download PDF</button>
          <button type="button" className="ghost" disabled={!!busy} onClick={edit}>Edit in PDF editor →</button>
        </div>
      </div>

      {busy && (
        <div className="i2p-busy" role="status"><span>{busy.label} {busy.done}/{busy.total}</span><div className="meter"><i style={{ width: `${pct}%` }} /></div></div>
      )}
      {errors.map((m) => <p key={m} className="err" role="alert">{m}</p>)}

      <p className="i2p-count">{images.length} {images.length === 1 ? "image" : "images"}, {images.length === 1 ? "1 page" : `${images.length} pages`}. Drag to reorder.</p>
      <ol className="i2p-grid">
        {images.map((im, i) => (
          <li key={im.id} draggable className={dragIdx === i ? "dragging" : ""}
            onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }}
            onDragOver={(e) => { if (dragIdx === null) return; e.preventDefault(); e.stopPropagation(); if (dragIdx !== i) { move(dragIdx, i); setDragIdx(i); } }}
            onDrop={(e) => { if (dragIdx !== null) { e.preventDefault(); e.stopPropagation(); } }}
            onDragEnd={() => setDragIdx(null)}>
            <div className={`i2p-page${opts.size === "fit" ? " fit" : ""}`} style={pageStyle(im, opts)}>
              <img src={im.thumb} alt={im.name} draggable={false} />
            </div>
            <div className="i2p-meta">
              <b>{i + 1}</b>
              <span title={im.name}>{im.name}</span>
              <div className="acts">
                <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft size={14} aria-hidden="true" /></button>
                <button type="button" aria-label="Move later" disabled={i === images.length - 1} onClick={() => move(i, i + 1)}>→</button>
                <button type="button" aria-label={`Remove ${im.name}`} onClick={() => remove(i)}><X size={14} aria-hidden="true" /></button>
              </div>
            </div>
          </li>
        ))}
        <li className="i2p-add">
          <button type="button" onClick={() => inputRef.current?.click()} disabled={!!busy}><span>+</span>Add images</button>
        </li>
      </ol>
      <button type="button" className="i2p-clear" onClick={() => { setImages([]); setErrors([]); }} disabled={!!busy}>Start over</button>
    </div>
  );
}

/** Thumbnail page frame matching the chosen page size/orientation/margin. */
function pageStyle(im, { size, orient, margin }) {
  const m = { none: 0, small: 24, large: 48 }[margin];
  let w = im.w, h = im.h;
  if (size !== "fit") {
    w = size === "a4" ? 793.7 : 816; h = size === "a4" ? 1122.5 : 1056;
    if (orient === "landscape" || (orient === "auto" && im.w > im.h)) [w, h] = [h, w];
  } else {
    const s = Math.min(1, 1123 / Math.max(im.w, im.h)); w = im.w * s + 2 * m; h = im.h * s + 2 * m;
  }
  return { aspectRatio: `${w} / ${h}`, padding: `${(m / w) * 100}%` };
}
