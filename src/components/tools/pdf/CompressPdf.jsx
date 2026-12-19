import { useRef, useState } from "react";
import { useFileDrop } from "./useFileDrop.js";

// Lazy-load pdf-lib (and PDF.js for flatten mode) only when a file is chosen.
const loadEngine = () => import("../../../lib/pdf/compress.js");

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
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => handle(f, level));

  async function handle(file, lvl, password) {
    if (!file) return;
    const { compressPdf, MAX_BYTES, PasswordException } = await loadEngine();
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setState({ status: "error", msg: "That file isn't a PDF." });
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: "PDF is larger than 50 MB." });
    fileRef.current = file;
    setState({ status: "working", done: 0, total: 0, name: file.name });
    const t0 = performance.now();
    try {
      const res = await compressPdf(await file.arrayBuffer(), {
        level: lvl, password,
        onProgress: (done, total) => setState((s) => ({ ...s, done, total })),
      });
      setState({ status: "done", ...res, level: lvl, name: file.name, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      if (e instanceof PasswordException || e?.name === "PasswordException") {
        const pw = window.prompt(password ? "Wrong password. Try again:" : "This PDF is password protected. Password:");
        if (pw) return handle(file, lvl, pw);
        return setState({ status: "error", msg: "Password required." });
      }
      setState({ status: "error", msg: `Could not compress: ${e?.message || e}` });
    }
  }

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([state.bytes], { type: "application/pdf" }));
    a.download = state.name.replace(/\.pdf$/i, "") + "-compressed.pdf";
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
