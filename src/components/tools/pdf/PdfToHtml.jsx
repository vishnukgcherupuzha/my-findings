import { useEffect, useRef, useState } from "react";

// Lazy-load the converter (and PDF.js) only when a file is chosen.
const loadConverter = () => import("../../../lib/pdf/convert.js");

export default function PdfToHtml() {
  const [state, setState] = useState({ status: "idle" });
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);
  const handleRef = useRef(null);

  // Drop a PDF anywhere on the page, not just on the stage.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setDrag(true); };
    const over = (e) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDrag(false); };
    const drop = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; setDrag(false); handleRef.current?.(e.dataTransfer.files[0]); };
    addEventListener("dragenter", enter); addEventListener("dragover", over); addEventListener("dragleave", leave); addEventListener("drop", drop);
    return () => { removeEventListener("dragenter", enter); removeEventListener("dragover", over); removeEventListener("dragleave", leave); removeEventListener("drop", drop); };
  }, []);

  async function handle(file, password) {
    if (!file) return;
    const { convertPdf, MAX_BYTES, PasswordException } = await loadConverter();
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setState({ status: "error", msg: "That file isn't a PDF." });
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: "PDF is larger than 50 MB." });
    setState({ status: "working", done: 0, total: 0, name: file.name });
    const t0 = performance.now();
    try {
      const res = await convertPdf(await file.arrayBuffer(), {
        password,
        onProgress: (done, total) => setState((s) => ({ ...s, done, total })),
      });
      setState({ status: "done", ...res, name: file.name, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      if (e instanceof PasswordException || e?.name === "PasswordException") {
        const pw = window.prompt(password ? "Wrong password. Try again:" : "This PDF is password protected. Password:");
        if (pw) return handle(file, pw);
        return setState({ status: "error", msg: "Password required." });
      }
      setState({ status: "error", msg: `Could not convert: ${e?.message || e}` });
    }
  }

  handleRef.current = handle;

  function download() {
    const blob = new Blob([state.html], { type: "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = state.name.replace(/\.pdf$/i, "") + ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const done = state.status === "done";
  const busy = state.status === "working";

  function openInTab() {
    const url = URL.createObjectURL(new Blob([state.html], { type: "text/html" }));
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  const picker = (
    <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { handle(e.target.files[0]); e.target.value = ""; }} />
  );

  // After conversion the result takes over: compact toolbar + big preview. Uploading again is a small secondary action.
  if (done) {
    return (
      <div className="p2h done">
        {picker}
        <div className="toolbar">
          <div className="file">
            <span className="ico">📄</span>
            <div>
              <strong title={state.name}>{state.name}</strong>
              <small>{state.pages} page{state.pages === 1 ? "" : "s"} · converted in {(state.ms / 1000).toFixed(1)}s</small>
            </div>
          </div>
          <div className="actions">
            <button type="button" className="ghost" onClick={() => inputRef.current?.click()}>↺ Convert another</button>
            <button type="button" className="ghost" onClick={openInTab}>↗ Open in new tab</button>
            <button type="button" className="primary" onClick={download}>⬇ Download HTML</button>
          </div>
        </div>
        {state.warnings.length > 0 && <p className="warn">{state.warnings.slice(0, 3).join(" · ")}{state.warnings.length > 3 ? ` (+${state.warnings.length - 3} more)` : ""}</p>}
        <iframe className={`out${drag ? " on" : ""}`} title="Converted HTML" srcDoc={state.html} sandbox="allow-scripts allow-popups" />
      </div>
    );
  }

  const pct = busy && state.total ? Math.round((state.done / state.total) * 100) : 0;

  return (
    <div className={`p2h stage${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      {picker}
      <div className="sheet" aria-hidden="true">
        <span className="corner" />
        <i className="ln w90" /><i className="ln w70" /><i className="ln w80" /><i className="ln w40" />
        <div className="seam"><span>PDF</span><span>HTML</span></div>
        <code>&lt;section&gt;</code>
        <code className="in">&lt;span style=…&gt;</code>
        <code className="in">&lt;img class="bg"&gt;</code>
        <code>&lt;/section&gt;</code>
      </div>

      {busy ? (
        <div className="copy" role="status">
          <p className="big">{state.total ? <>{state.done}<span>/{state.total}</span></> : "…"}</p>
          <h2>{state.total ? "Converting pages" : "Opening your PDF"}</h2>
          <p className="fname" title={state.name}>{state.name}</p>
          <div className="meter"><i style={{ width: `${pct}%` }} /></div>
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it. We'll take it from here." : "Drop a PDF anywhere on this page"}</h2>
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose a PDF</button>
          {state.status === "error" && <p className="err" role="alert">{state.msg}</p>}
          <ul className="facts">
            <li><b>Stays on your device.</b> Nothing is uploaded.</li>
            <li><b>Keeps the look.</b> Fonts, colours, images, links.</li>
            <li><b>Up to 50 MB.</b> Any number of pages.</li>
          </ul>
        </div>
      )}
    </div>
  );
}
