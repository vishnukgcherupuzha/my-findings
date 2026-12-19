import { useRef, useState } from "react";

// Lazy-load the converter (and PDF.js) only when a file is chosen.
const loadConverter = () => import("../../../lib/pdf/convert.js");

export default function PdfToHtml() {
  const [state, setState] = useState({ status: "idle" });
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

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
      <div
        className="p2h done"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      >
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

  return (
    <div className="p2h">
      <label
        className={`drop${drag ? " on" : ""}${busy ? " busy" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      >
        {picker}
        <strong>Drop a PDF here</strong> or <u>choose a file</u>
        <small>Converted in your browser. Your file is never uploaded.</small>
      </label>

      {busy && (
        <div className="bar" role="status">
          Converting {state.name}… {state.total ? `page ${state.done} / ${state.total}` : "opening"}
          <progress max={state.total || 1} value={state.done} />
        </div>
      )}
      {state.status === "error" && <p className="err" role="alert">{state.msg}</p>}
    </div>
  );
}
