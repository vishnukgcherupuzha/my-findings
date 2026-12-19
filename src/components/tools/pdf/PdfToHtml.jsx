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

  return (
    <div className="p2h">
      <label
        className={`drop${drag ? " on" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      >
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { handle(e.target.files[0]); e.target.value = ""; }} />
        <strong>Drop a PDF here</strong> or <u>choose a file</u>
        <small>Converted in your browser. Your file is never uploaded.</small>
      </label>

      {state.status === "working" && (
        <div className="bar" role="status">
          Converting {state.name}… {state.total ? `page ${state.done} / ${state.total}` : "opening"}
          <progress max={state.total || 1} value={state.done} />
        </div>
      )}
      {state.status === "error" && <p className="err" role="alert">{state.msg}</p>}
      {state.status === "done" && (
        <>
          <div className="bar">
            <span>{state.name}: {state.pages} page{state.pages === 1 ? "" : "s"} in {(state.ms / 1000).toFixed(1)}s</span>
            <button type="button" onClick={download}>Download HTML</button>
          </div>
          {state.warnings.length > 0 && <p className="warn">{state.warnings.slice(0, 3).join(" · ")}{state.warnings.length > 3 ? ` (+${state.warnings.length - 3} more)` : ""}</p>}
          <iframe className="out" title="Converted HTML" srcDoc={state.html} sandbox="allow-scripts allow-popups" />
        </>
      )}
    </div>
  );
}
