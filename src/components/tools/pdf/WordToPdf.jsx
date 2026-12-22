// Word to PDF: renders a .docx in the browser with docx-preview, shows the preview, then prints just the document
// from a hidden iframe so the browser's "Save as PDF" makes the file. Nothing is uploaded.
import { useEffect, useRef, useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { useFileDrop } from "./useFileDrop.js";
import { fmtBytes } from "../../../lib/pdf/engine/files.js";

const MAX = 100 * 1024 * 1024;
const isDocx = (/** @type {File} */ f) => /\.docx$/i.test(f.name) || f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const stem = (/** @type {string} */ n) => n.replace(/\.docx$/i, "").trim() || "document";

export default function WordToPdf() {
  const ref = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [file, setFile] = useState(/** @type {File | null} */ (null));
  const [error, setError] = useState("");

  function open(/** @type {File[]} */ [f]) {
    if (!f) return;
    setError("");
    if (/\.doc$/i.test(f.name)) return setError(`"${f.name}" is an old .doc file. Open it in Word, Google Docs or LibreOffice, save it as .docx, then drop that here.`);
    if (!isDocx(f)) return setError(`"${f.name}" isn't a Word .docx file.`);
    if (f.size > MAX) return setError(`"${f.name}" is larger than ${MAX / 1048576} MB.`);
    setFile(f);
  }
  const drag = useFileDrop((_f, all) => open(all.slice(0, 1)));
  const pick = () => ref.current?.click();
  const input = (
    <input ref={ref} type="file" hidden accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ""; open(fs); }} />
  );

  if (!file) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} error={error}
          title="Drop a Word file to turn it into a PDF" button="Choose a .docx file" seam={["DOCX", "PDF"]}
          facts={[["Real text.", "The PDF stays searchable."], ["Preview first.", "Check it before you save."]]} />
      </div>
    );
  }
  return <Preview key={file.name + file.size} file={file} pick={pick} input={input} />;
}

function Preview({ file, pick, input }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [state, setState] = useState(/** @type {"working" | "ready" | "error"} */ ("working"));
  const [error, setError] = useState("");

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const { renderAsync } = await import("docx-preview");
        if (off || !box.current) return;
        box.current.innerHTML = "";
        // base64 images so the print iframe can show them; breakPages keeps Word's page breaks.
        await renderAsync(file, box.current, box.current, { className: "docx", inWrapper: true, breakPages: true, useBase64URL: true, ignoreLastRenderedPageBreak: true, experimental: true });
        if (!off) setState("ready");
      } catch (e) {
        if (!off) { setError(`Couldn't read "${file.name}". It may be damaged or not a real .docx. (${e?.message || e})`); setState("error"); }
      }
    })();
    return () => { off = true; };
  }, [file]);

  function save() {
    const el = box.current;
    if (!el) return;
    const first = /** @type {HTMLElement | null} */ (el.querySelector("section.docx"));
    const size = first ? `${first.style.width || "210mm"} ${first.style.minHeight || "297mm"}` : "A4";
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(frame);
    const doc = /** @type {Document} */ (frame.contentDocument);
    // The print dialog suggests the iframe's title as the file name.
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${stem(file.name).replace(/</g, "")}</title>
<style>@page{size:${size};margin:0}html,body{margin:0;padding:0;background:#fff}
.docx-wrapper{background:none!important;padding:0!important;display:block!important}
.docx-wrapper>section.docx{box-shadow:none!important;margin:0!important;break-after:page}
.docx-wrapper>section.docx:last-child{break-after:auto}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${el.innerHTML}</body></html>`);
    doc.close();
    const go = () => {
      const w = frame.contentWindow;
      // Remove the iframe once printing ends; the fallback covers browsers that never fire afterprint.
      w?.addEventListener("afterprint", () => {
        frame.remove();
        dispatchEvent(new CustomEvent("tool:done", { detail: { file: `${stem(file.name)}.pdf` } })); // same event as every other tool
      }, { once: true });
      setTimeout(() => frame.remove(), 60000);
      w?.focus(); w?.print();
    };
    // Wait for fonts and images inside the iframe before printing.
    Promise.all([doc.fonts?.ready, ...[...doc.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))]).then(go, go);
  }

  return (
    <div className="pk w2p">
      {input}
      <div className="pk-bar wb-bar">
        <p className="pk-stat"><b title={file.name}>{file.name}</b> · {fmtBytes(file.size)}</p>
        <span className="pk-row">
          <button type="button" className="wb-btn pk-link" onClick={pick}>Use another file</button>
          <button type="button" className="btn primary pk-go" onClick={save} disabled={state !== "ready"}>{state === "working" ? "Reading…" : "Save as PDF"}</button>
        </span>
      </div>
      {state === "working" && <Progress label="Reading your Word file" />}
      {state === "ready" && <p className="pk-hint" role="status"><Stamp /> In the print dialog, set the destination to <b>Save as PDF</b> and turn off headers and footers.</p>}
      {error && <p className="pk-rerr" role="alert">{error}</p>}
      <div className="w2p-view wb-panel" ref={box} aria-label="Document preview" />
    </div>
  );
}
