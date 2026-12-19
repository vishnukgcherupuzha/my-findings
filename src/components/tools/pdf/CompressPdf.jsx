import { useEffect, useRef, useState } from "react";
import { PageViewer } from "./PageViewer.jsx";
import { useFileDrop } from "./useFileDrop.js";
import { askPdfPassword } from "../../ui/modal.js";

// Lazy-load pdf-lib (and PDF.js for flatten mode) only when a file is chosen.
const loadEngine = () => import("../../../lib/pdf/compress.js");
const loadRender = () => import("../../../lib/pdf/render.js");

const LEVELS = [
  ["light", "Light", "Best quality"],
  ["balanced", "Balanced", "Recommended"],
  ["strong", "Strong", "Smaller, text intact"],
  ["flatten", "Max", "Pages become images"],
];

const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function CompressPdf() {
  const [state, setState] = useState({ status: "idle" });
  const [level, setLevel] = useState("balanced");
  const fileRef = useRef(null);
  const pwRef = useRef(undefined);
  const [result, setResult] = useState(null); // last finished compression, kept while re-compressing at another level
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => handle(f, level));

  async function handle(file, lvl, password) {
    if (!file) return;
    const { compressPdf, MAX_BYTES, PasswordException } = await loadEngine();
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setState({ status: "error", msg: "That file isn't a PDF." });
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: "PDF is larger than 50 MB." });
    if (fileRef.current !== file) { setResult(null); pwRef.current = undefined; }
    fileRef.current = file;
    setState({ status: "working", done: 0, total: 0, name: file.name });
    const t0 = performance.now();
    try {
      const res = await compressPdf(await file.arrayBuffer(), {
        level: lvl, password,
        onProgress: (done, total) => setState((s) => ({ ...s, done, total })),
      });
      pwRef.current = password;
      const r = { status: "done", ...res, level: lvl, name: file.name, size: file.size, ms: Math.round(performance.now() - t0) };
      setState(r); setResult(r);
    } catch (e) {
      if (e instanceof PasswordException || e?.name === "PasswordException") {
        const pw = await askPdfPassword(!!password);
        if (pw) return handle(file, lvl, pw);
        setResult(null);
        return setState({ status: "error", msg: "Password required." });
      }
      setResult(null);
      setState({ status: "error", msg: `Could not compress: ${e?.message || e}` });
    }
  }

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([result.bytes], { type: "application/pdf" }));
    a.download = result.name.replace(/\.pdf$/i, "") + "-compressed.pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const busy = state.status === "working";
  const done = state.status === "done";
  const pct = busy && state.total ? Math.round((state.done / state.total) * 100) : 0;
  const saved = done ? Math.max(0, Math.round((1 - state.after / state.before) * 100)) : 0;

  const picker = (
    <div className="levels" role="radiogroup" aria-label="Compression level">
      {LEVELS.map(([id, label, hint]) => (
        <button key={id} type="button" role="radio" aria-checked={level === id} className={level === id ? "on" : ""} disabled={busy}
          onClick={() => { setLevel(id); if (done && fileRef.current) handle(fileRef.current, id); }}>
          <b>{label}</b><small>{hint}</small>
        </button>
      ))}
    </div>
  );

  if (result) {
    return (
      <Workspace result={result} busy={busy ? state : null} level={level} drag={drag} fileRef={fileRef} pwRef={pwRef}
        onLevel={(id) => { setLevel(id); handle(fileRef.current, id, pwRef.current); }}
        onDownload={download} onAnother={() => inputRef.current?.click()}
        input={<input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { handle(e.target.files[0], level); e.target.value = ""; }} />} />
    );
  }

  return (
    <div className={`p2h stage cpdf${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { handle(e.target.files[0], level); e.target.value = ""; }} />
      <div className="sheet" aria-hidden="true">
        <span className="corner" />
        <i className="ln w90" /><i className="ln w70" /><i className="ln w80" /><i className="ln w40" />
        <div className="seam"><span>{done ? fmtSize(state.before) : "PDF"}</span><span>{done ? fmtSize(state.after) : "smaller"}</span></div>
      </div>

      {busy ? (
        <div className="copy" role="status">
          <p className="big">{state.total ? <>{state.done}<span>/{state.total}</span></> : "…"}</p>
          <h2>{state.total ? "Compressing" : "Opening your PDF"}</h2>
          <p className="fname" title={state.name}>{state.name}</p>
          <div className="meter"><i style={{ width: `${pct}%` }} /></div>
        </div>
      ) : done ? (
        <div className="copy" role="status">
          <p className="big">{state.alreadyOptimal ? "0" : `-${saved}`}<span>%</span></p>
          <h2>{state.alreadyOptimal ? "Already optimized" : `${fmtSize(state.before)} → ${fmtSize(state.after)}`}</h2>
          <p className="fname" title={state.name}>
            {state.name}, {(state.ms / 1000).toFixed(1)}s
            {state.flattened ? ", pages flattened to images" : state.images ? `, ${state.images} images recompressed` : ""}
          </p>
          {state.alreadyOptimal && <p className="note">This PDF can't get smaller at this level. Try a stronger one.</p>}
          {state.encrypted && <p className="note">Password-protected files are flattened, and the result has no password.</p>}
          <button type="button" className="btn primary pick" onClick={download}>Download PDF</button>
          {picker}
          <button type="button" className="linkish" onClick={() => inputRef.current?.click()}>Compress another PDF</button>
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it. We'll take it from here." : "Drop a PDF anywhere on this page"}</h2>
          {picker}
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose a PDF</button>
          {state.status === "error" && <p className="err" role="alert">{state.msg}</p>}
          <ul className="facts">
            <li><b>Stays on your device.</b> Nothing is uploaded.</li>
            <li><b>Text stays text.</b> Only images are shrunk (except Max).</li>
            <li><b>Up to 50 MB.</b> Any number of pages.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

/* Full-screen workspace (same family as PDF to HTML): panel with the result + options, viewer with the pages. */
function Workspace({ result, busy, level, drag, input, onLevel, onDownload, onAnother, fileRef, pwRef }) {
  const [show, setShow] = useState("after"); // "after" | "before"
  const [pages, setPages] = useState({ after: null, before: null });
  const [page, setPage] = useState(1);
  const viewer = useRef(null);
  const saved = Math.max(0, Math.round((1 - result.after / result.before) * 100));
  const base = result.name.replace(/\.pdf$/i, "");

  // Render the compressed pages for this result, and the original pages on first compare.
  useEffect(() => {
    const ac = new AbortController();
    let made = [];
    loadRender().then(({ renderPages }) => renderPages(result.bytes, { signal: ac.signal, onPage: (i, p) => { made = [...made, p]; if (!ac.signal.aborted) setPages((s) => ({ ...s, after: made })); } }))
      .catch(() => {});
    return () => { ac.abort(); setTimeout(() => made.forEach((p) => URL.revokeObjectURL(p.src)), 0); setPages((s) => ({ ...s, after: null })); };
  }, [result]);
  useEffect(() => {
    if (show !== "before" || pages.before) return;
    const ac = new AbortController();
    let made = [];
    Promise.all([loadRender(), fileRef.current.arrayBuffer()])
      .then(([{ renderPages }, buf]) => renderPages(buf, { password: pwRef.current, signal: ac.signal, onPage: (i, p) => { made = [...made, p]; if (!ac.signal.aborted) setPages((s) => ({ ...s, before: made })); } }))
      .catch(() => {});
    return () => ac.abort();
  }, [show, pages.before, fileRef, pwRef]);
  useEffect(() => () => { pages.before?.forEach((p) => URL.revokeObjectURL(p.src)); }, [result.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = pages[show] || [];
  const total = vpagesCount(list, pages.after);
  const vpages = Array.from({ length: Math.max(list.length, (pages.after || []).length, 1) }, (_, i) => {
    const p = list[i] || (pages.after || [])[i] || { w: 595 * 4 / 3, h: 842 * 4 / 3 };
    return { key: i, w: p.w, h: p.h, loading: !list[i], content: list[i] ? <img src={list[i].src} alt={`Page ${i + 1}, ${show === "after" ? "compressed" : "original"}`} /> : null };
  });


  return (
    <div className={`p2h done ws cpdf${drag ? " drag" : ""}`}>
      {input}
      <aside className="side">
        <div className="side-head">
          <a className="label crumb" href="/tools">Tools / Compress PDF</a>
          <h1 title={result.name}>{base}</h1>
          <p className="stat"><b>{result.alreadyOptimal ? "0%" : `-${saved}%`}</b><span>{fmtSize(result.before)} → {fmtSize(result.after)}</span></p>
          <p className="meta">
            {(result.ms / 1000).toFixed(1)}s{result.flattened ? ", pages flattened to images" : result.images ? `, ${result.images} images recompressed` : ""}
          </p>
        </div>

        <div className="get">
          <button type="button" className="btn primary dl" onClick={onDownload} disabled={!!busy}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>Download PDF<small>{base}-compressed.pdf</small></span>
          </button>
        </div>

        <div className="opt">
          <span className="label">Compression</span>
          <div className="levels" role="radiogroup" aria-label="Compression level">
            {LEVELS.map(([id, label, hint]) => (
              <button key={id} type="button" role="radio" aria-checked={level === id} className={level === id ? "on" : ""} disabled={!!busy} onClick={() => level !== id && onLevel(id)}>
                <b>{label}</b><small>{hint}</small>
              </button>
            ))}
          </div>
        </div>
        {busy && <div className="busy" role="status"><span>Compressing {busy.total ? `${busy.done}/${busy.total}` : "…"}</span><div className="meter"><i style={{ width: `${busy.total ? Math.round((busy.done / busy.total) * 100) : 5}%` }} /></div></div>}
        {result.alreadyOptimal && <p className="warn">This PDF can't get smaller at this level. Try a stronger one.</p>}
        {result.encrypted && <p className="warn">Password-protected files are flattened, and the result has no password.</p>}

        <nav className="thumbs" aria-label="Pages">
          {vpages.map((p, i) => (
            <button type="button" key={i} data-n={i + 1} className={page === i + 1 ? "on" : ""} aria-current={page === i + 1 ? "page" : undefined} onClick={() => viewer.current?.go(i + 1)}>
              <span className="tpage" style={{ aspectRatio: `${p.w} / ${p.h}` }}>{list[i] && <img src={list[i].src} alt="" loading="lazy" />}</span>
              <span>{i + 1}</span>
            </button>
          ))}
        </nav>

        <button type="button" className={`another${drag ? " hot" : ""}`} onClick={onAnother}>
          <strong>{drag ? "Drop to compress this PDF" : "Compress another PDF"}</strong>
          <small>Click or drop a file anywhere</small>
        </button>
      </aside>

      <PageViewer ref={viewer} pages={vpages} page={Math.min(page, total)} onPage={setPage}
        dropLabel="Drop to compress" label="Compressed page preview"
        tools={<div className="cmp" role="group" aria-label="Compare">
          <button type="button" aria-pressed={show === "before"} onClick={() => setShow("before")}>Original</button>
          <button type="button" aria-pressed={show === "after"} onClick={() => setShow("after")}>Compressed</button>
        </div>} />
    </div>
  );
}

const vpagesCount = (list, after) => Math.max(list.length, (after || []).length, 1);
