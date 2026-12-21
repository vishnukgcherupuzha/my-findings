import { downloadBlob } from "../../../lib/pdf/engine/files.js";
import { useRef, useState } from "react";
import { useFileDrop } from "./useFileDrop.js";
import { askPdfPassword } from "../../ui/modal.js";

// Lazy-load the converter (PDF.js + docx) only when a file is chosen.
const loadConverter = () => import("../../../lib/pdf/toDocx.js");

const ADOBE_URL = "https://www.adobe.com/acrobat/online/pdf-to-word.html";

// Honest limits: shown before and after converting.
function BrowserOnlyNote() {
  return (
    <div className="p2w-note" role="note">
      <strong>Heads up: this runs only in your browser.</strong>
      <p>
        We promise never to upload your files, so everything happens on your device. We do our best, but we're not yet
        happy with every result. Getting a perfect Word file needs server-side processing, and we won't do that. Some
        layouts, tables and fonts may not come out exactly right.
      </p>
      <p>
        Not happy with the result? Adobe Acrobat's PDF to Word converter is free to try (it uploads your file to
        Adobe): <a href={ADOBE_URL} target="_blank" rel="noopener noreferrer">Adobe Acrobat PDF to Word ↗</a>
      </p>
    </div>
  );
}

const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function PdfToWord() {
  const [state, setState] = useState({ status: "idle" });
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => handle(f));

  async function handle(file, password) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setState({ status: "error", msg: "That file isn't a PDF." });
    const { convertPdfToDocx, MAX_BYTES, PasswordException } = await loadConverter();
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: "PDF is larger than 50 MB." });
    setState({ status: "working", done: 0, total: 0, name: file.name });
    const t0 = performance.now();
    try {
      const res = await convertPdfToDocx(await file.arrayBuffer(), {
        password,
        onProgress: (done, total) => setState((s) => ({ ...s, done, total })),
      });
      setState({ status: "done", ...res, name: file.name, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      if (e instanceof PasswordException || e?.name === "PasswordException") {
        const pw = await askPdfPassword(!!password);
        if (pw) return handle(file, pw);
        return setState({ status: "error", msg: "Password required." });
      }
      setState({ status: "error", msg: `Could not convert: ${e?.message || e}` });
    }
  }

  const base = (state.name || "").replace(/\.pdf$/i, "");
  const download = () => downloadBlob(state.blob, `${base}.docx`);
  const busy = state.status === "working";
  const done = state.status === "done";
  const pct = busy && state.total ? Math.round((state.done / state.total) * 100) : 0;

  return (
    <div className={`p2h p2w stage${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { handle(e.target.files[0]); e.target.value = ""; }} />
      <div className="sheet" aria-hidden="true">
        <span className="corner" />
        <i className="ln w90" /><i className="ln w70" /><i className="ln w80" /><i className="ln w40" />
        <div className="seam"><span>PDF</span><span>DOCX</span></div>
        <code>&lt;w:document&gt;</code>
        <code className="in">&lt;w:p&gt;…&lt;/w:p&gt;</code>
        <code>&lt;/w:document&gt;</code>
      </div>

      {busy ? (
        <div className="copy" role="status">
          <p className="big">{state.total ? <>{state.done}<span>/{state.total}</span></> : "…"}</p>
          <h2>{state.total ? "Converting pages" : "Opening your PDF"}</h2>
          <p className="fname" title={state.name}>{state.name}</p>
          <div className="meter"><i style={{ width: `${pct}%` }} /></div>
        </div>
      ) : done ? (
        <div className="copy" role="status">
          <h2>Your Word file is ready</h2>
          <p className="fname" title={state.name}>{base}.docx · {state.pages} {state.pages === 1 ? "page" : "pages"} · {fmtSize(state.blob.size)} · {(state.ms / 1000).toFixed(1)}s</p>
          <button type="button" className="btn primary pick dl" onClick={download}>Download Word file</button>
          {state.warnings.length > 0 && <p className="warn">{state.warnings.length === 1 ? state.warnings[0] : `${state.warnings.length} pages have no selectable text (likely scanned images).`}</p>}
          {state.thumbs?.length > 0 && (
            <div className="p2w-thumbs" aria-label="Pages">
              {state.thumbs.slice(0, 12).map((src, i) => <img key={i} src={src} alt={`Page ${i + 1}`} loading="lazy" />)}
            </div>
          )}
          <BrowserOnlyNote />
          <button type="button" className="ghost" onClick={() => inputRef.current?.click()}>Convert another PDF</button>
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it. We'll take it from here." : "Drop a PDF anywhere on this page"}</h2>
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose a PDF</button>
          {state.status === "error" && <p className="err" role="alert">{state.msg}</p>}
          <ul className="facts">
            <li><b>Stays on your device.</b> Nothing is uploaded.</li>
            <li><b>Looks like the PDF.</b> Same layout, fonts, colours, images.</li>
            <li><b>Editable text.</b> Every line can be changed in Word.</li>
          </ul>
          <BrowserOnlyNote />
        </div>
      )}
    </div>
  );
}
