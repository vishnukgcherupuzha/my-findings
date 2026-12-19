import { useEffect, useRef, useState } from "react";
import { PageViewer } from "./PageViewer.jsx";
import { useFileDrop } from "./useFileDrop.js";
import { askPdfPassword } from "../../ui/modal.js";
import { parseRange, formatRange } from "../../../lib/pdf/pageRange.js";

// Lazy-load PDF.js only when a file is chosen.
const loadEngine = () => import("../../../lib/pdf/rasterize.js");
const loadRender = () => import("../../../lib/pdf/render.js");
const loadZip = () => import("../../../lib/zip.js");

const FORMATS = [["png", "PNG", "Lossless"], ["jpg", "JPG", "Smallest"], ["webp", "WebP", "Modern"]];
const DPIS = [[72, "72", "Screen"], [150, "150", "Recommended"], [300, "300", "Print"]];

function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function PdfToImages() {
  const [state, setState] = useState({ status: "idle" });
  const [doc, setDoc] = useState(null); // { id, pdf, buf, password, name, base, total }
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => open(f));

  async function open(file, password) {
    if (!file) return;
    const { openPdf, MAX_BYTES } = await loadEngine();
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setState({ status: "error", msg: "That file isn't a PDF." });
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: "PDF is larger than 100 MB." });
    setState({ status: "opening", name: file.name });
    try {
      const buf = await file.arrayBuffer();
      const { pdf, close } = await openPdf(buf, password);
      setDoc({ id: Date.now(), pdf, close, buf, password, name: file.name, base: file.name.replace(/\.pdf$/i, "") || "page", total: pdf.numPages });
      setState({ status: "idle" });
    } catch (e) {
      if (e?.name === "PasswordException") {
        const pw = await askPdfPassword(!!password);
        if (pw) return open(file, pw);
        return setState({ status: "error", msg: "Password required." });
      }
      setState({ status: "error", msg: `Could not open PDF: ${e?.message || e}` });
    }
  }

  useEffect(() => () => doc?.close(), [doc]);

  const input = <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { open(e.target.files[0]); e.target.value = ""; }} />;

  if (doc) return <Workspace key={doc.id} doc={doc} drag={drag} input={input} onAnother={() => inputRef.current?.click()} />;

  const busy = state.status === "opening";
  return (
    <div className={`p2h stage p2i${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      {input}
      <div className="sheet" aria-hidden="true">
        <span className="corner" />
        <i className="ln w90" /><i className="ln w70" /><i className="ln w80" /><i className="ln w40" />
        <div className="seam"><span>PDF</span><span>PNG · JPG</span></div>
      </div>
      {busy ? (
        <div className="copy" role="status">
          <h2>Opening your PDF</h2>
          <p className="fname" title={state.name}>{state.name}</p>
          <div className="meter"><i style={{ width: "30%" }} /></div>
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it. We'll take it from here." : "Drop a PDF anywhere on this page"}</h2>
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose a PDF</button>
          {state.status === "error" && <p className="err" role="alert">{state.msg}</p>}
          <ul className="facts">
            <li><b>Stays on your device.</b> Nothing is uploaded.</li>
            <li><b>PNG, JPG or WebP.</b> 72, 150 or 300 DPI.</li>
            <li><b>Any pages.</b> One image, or a ZIP of many.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

function Workspace({ doc, drag, input, onAnother }) {
  const [format, setFormat] = useState("png");
  const [quality, setQuality] = useState(90);
  const [dpi, setDpi] = useState(150);
  const [sel, setSel] = useState(() => new Set(Array.from({ length: doc.total }, (_, i) => i + 1)));
  const [rangeText, setRangeText] = useState(null); // null = derived from selection
  const [rangeErr, setRangeErr] = useState("");
  const [busy, setBusy] = useState(null); // { done, total }
  const [err, setErr] = useState("");
  const [thumbs, setThumbs] = useState([]);
  const [page, setPage] = useState(1);
  const viewer = useRef(null);
  const abort = useRef(null);

  // Previews of every page (same renderer as Compress PDF).
  useEffect(() => {
    const ac = new AbortController();
    let made = [];
    loadRender().then(({ renderPages }) => renderPages(doc.buf, { password: doc.password, signal: ac.signal, onPage: (i, p) => { made = [...made, p]; if (!ac.signal.aborted) setThumbs(made); } }))
      .catch(() => {});
    return () => { ac.abort(); abort.current?.abort(); setTimeout(() => made.forEach((p) => URL.revokeObjectURL(p.src)), 0); };
  }, [doc]);

  const pages = [...sel].sort((a, b) => a - b);
  const all = pages.length === doc.total;
  const shownRange = rangeText ?? (all ? `1-${doc.total}` : formatRange(pages));
  const ext = format;

  function setPages(next) { setSel(new Set(next)); setRangeText(null); setRangeErr(""); }
  function toggle(n) { const s = new Set(sel); if (s.has(n)) s.delete(n); else s.add(n); setPages(s); }
  function onRange(v) {
    setRangeText(v);
    const r = parseRange(v, doc.total);
    if (r.error) return setRangeErr(r.error);
    setRangeErr("");
    setSel(new Set(r.pages));
  }

  async function convert(list) {
    if (!list.length || busy) return;
    setErr("");
    const ac = new AbortController();
    abort.current = ac;
    setBusy({ done: 0, total: list.length });
    try {
      const { rasterize } = await loadEngine();
      const files = await rasterize(doc.pdf, { pages: list, dpi, format, quality: quality / 100, base: doc.base, signal: ac.signal, onProgress: (done, total) => setBusy({ done, total }) });
      if (files.length === 1) save(files[0].blob, files[0].name);
      else {
        const { makeZip } = await loadZip();
        save(await makeZip(files), `${doc.base}-${format}.zip`);
      }
    } catch (e) {
      if (e?.name !== "AbortError") setErr(`Could not convert: ${e?.message || e}`);
    } finally { setBusy(null); abort.current = null; }
  }

  const vpages = Array.from({ length: doc.total }, (_, i) => {
    const p = thumbs[i] || thumbs[0] || { w: 595 * 4 / 3, h: 842 * 4 / 3 };
    return { key: i, w: p.w, h: p.h, loading: !thumbs[i], content: thumbs[i] ? <img src={thumbs[i].src} alt={`Page ${i + 1}`} /> : null };
  });

  const dlName = pages.length === 1 ? `${doc.base}-p${String(pages[0]).padStart(String(doc.total).length, "0")}.${ext}` : `${doc.base}-${format}.zip`;

  return (
    <div className={`p2h done ws p2i${drag ? " drag" : ""}`}>
      {input}
      <aside className="side">
        <div className="side-head">
          <a className="label crumb" href="/tools/pdf">PDF tools / PDF to images</a>
          <h1 title={doc.name}>{doc.base}</h1>
          <p className="stat"><b>{pages.length}</b><span>of {doc.total} page{doc.total === 1 ? "" : "s"} selected</span></p>
        </div>

        <div className="get">
          <button type="button" className="btn primary dl" onClick={() => convert(pages)} disabled={!!busy || !pages.length || !!rangeErr}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{pages.length === 1 ? "Download image" : `Download ${pages.length} images`}<small>{pages.length ? dlName : "Select at least one page"}</small></span>
          </button>
        </div>
        {busy && (
          <div className="busy" role="status">
            <span>Converting page {Math.min(busy.done + 1, busy.total)} of {busy.total}</span>
            <div className="meter"><i style={{ width: `${Math.round((busy.done / busy.total) * 100) || 3}%` }} /></div>
            <button type="button" className="linkish" onClick={() => abort.current?.abort()}>Cancel</button>
          </div>
        )}
        {err && <p className="warn" role="alert">{err}</p>}

        <div className="opts">
          <div className="opt">
            <span className="label">Format</span>
            <Seg items={FORMATS} value={format} onChange={setFormat} label="Image format" disabled={!!busy} />
          </div>
          {format !== "png" && (
            <label className="opt">
              <span className="label">Quality <output>{quality}%</output></span>
              <input type="range" min="40" max="100" step="5" value={quality} disabled={!!busy} onChange={(e) => setQuality(+e.target.value)} />
            </label>
          )}
          <div className="opt">
            <span className="label">Resolution (DPI)</span>
            <Seg items={DPIS} value={dpi} onChange={setDpi} label="Resolution" disabled={!!busy} />
          </div>
          <label className="opt">
            <span className="label">Pages</span>
            <input type="text" className="range" value={shownRange} placeholder="e.g. 1-3, 5" disabled={!!busy} aria-invalid={!!rangeErr} onChange={(e) => onRange(e.target.value)} onBlur={() => !rangeErr && setRangeText(null)} />
            {rangeErr && <small className="rerr" role="alert">{rangeErr}</small>}
            <span className="row">
              <button type="button" className="ghost" disabled={!!busy || all} onClick={() => setPages(Array.from({ length: doc.total }, (_, i) => i + 1))}>Select all</button>
              <button type="button" className="ghost" disabled={!!busy || !pages.length} onClick={() => setPages([])}>Select none</button>
            </span>
          </label>
        </div>

        <nav className="thumbs" aria-label="Pages">
          {vpages.map((p, i) => {
            const n = i + 1, on = sel.has(n);
            return (
              <div key={i} className={`tcell${on ? " picked" : ""}`}>
                <button type="button" data-n={n} className={page === n ? "on" : ""} aria-current={page === n ? "page" : undefined} onClick={() => viewer.current?.go(n)}>
                  <span className="tpage" style={{ aspectRatio: `${p.w} / ${p.h}` }}>{thumbs[i] && <img src={thumbs[i].src} alt="" loading="lazy" />}</span>
                  <span>{n}</span>
                </button>
                <input type="checkbox" className="tpick" checked={on} disabled={!!busy} aria-label={`Include page ${n}`} onChange={() => toggle(n)} />
                <button type="button" className="tdl" disabled={!!busy} title={`Download page ${n}`} aria-label={`Download page ${n} as ${format.toUpperCase()}`} onClick={() => convert([n])}>
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </div>
            );
          })}
        </nav>

        <button type="button" className={`another${drag ? " hot" : ""}`} onClick={onAnother}>
          <strong>{drag ? "Drop to open this PDF" : "Convert another PDF"}</strong>
          <small>Click or drop a file anywhere</small>
        </button>
      </aside>

      <PageViewer ref={viewer} pages={vpages} page={Math.min(page, doc.total)} onPage={setPage} dropLabel="Drop to open" label="Page preview" />
    </div>
  );
}

function Seg({ items, value, onChange, label, disabled }) {
  return (
    <div className="levels" role="radiogroup" aria-label={label}>
      {items.map(([id, name, hint]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? "on" : ""} disabled={disabled} onClick={() => onChange(id)}>
          <b>{name}</b><small>{hint}</small>
        </button>
      ))}
    </div>
  );
}
