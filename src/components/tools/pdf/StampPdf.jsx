// Page numbers and Watermark tools: one component, two modes. pdf-lib draws on top of each page in the browser.
// Nothing is uploaded.
import { useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, pdfBlob, plural } from "../../../lib/pdf/engine/files.js";

const POSITIONS = [["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["top-center", "Top centre"], ["top-right", "Top right"], ["top-left", "Top left"]];
const FORMATS = [["n", "1"], ["page-n", "Page 1"], ["n-of-total", "1 of 10"]];

/** @param {{ mode: "numbers" | "watermark" }} p */
export default function StampPdf({ mode }) {
  const [file, setFile] = useState(/** @type {File | null} */ (null));
  const [pages, setPages] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(/** @type {string | null} */ (null));
  const [position, setPosition] = useState("bottom-center");
  const [format, setFormat] = useState("n");
  const [start, setStart] = useState("1");
  const [skipFirst, setSkipFirst] = useState(false);
  const [text, setText] = useState("CONFIDENTIAL");
  const [opacity, setOpacity] = useState(25);
  const [diagonal, setDiagonal] = useState(true);

  async function open([f]) {
    if (!f) return;
    setError("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    setBusy(`Opening ${f.name}`);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const doc = await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false });
      setPages(doc.getPageCount()); setFile(f);
    } catch (e) {
      setError(/encrypt/i.test(String(e?.message)) ? `"${f.name}" is password-protected. Save a copy without the password, then add that.` : `"${f.name}" couldn't be opened.`);
    } finally { setBusy(null); }
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });
  const isNum = mode === "numbers";

  if (!file) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={busy} error={error}
          title="Drop a PDF anywhere on this page" button="Choose a PDF" seam={isNum ? ["PDF", "1 2 3"] : ["PDF", "STAMPED"]}
          facts={isNum
            ? [["Stays on your device.", "Nothing is uploaded."], ["Six positions.", "Three styles, any start number."], ["Text stays sharp.", "Numbers are added on top."]]
            : [["Stays on your device.", "Nothing is uploaded."], ["Any text.", "Draft, Confidential, your name."], ["Text stays sharp.", "The watermark is added on top."]]} />
      </div>
    );
  }

  const startN = Number(start);
  const startErr = isNum && (!Number.isInteger(startN) || startN < 0) ? "Enter a whole number, like 1." : "";
  const textErr = !isNum && !text.trim() ? "Type the watermark text." : "";

  async function run() {
    if (busy || startErr || textErr || !file) return;
    setBusy(isNum ? "Adding page numbers…" : "Adding watermark…"); setError("");
    try {
      const { stampPdf } = await import("../../../lib/pdf/stamp.js");
      const bytes = await stampPdf(await file.arrayBuffer(), isNum
        ? { kind: "numbers", position: /** @type {any} */ (position), format: /** @type {any} */ (format), start: startN, skipFirst }
        : { kind: "watermark", text, opacity: opacity / 100, diagonal });
      downloadBlob(pdfBlob(bytes), `${baseName(file.name)}_${isNum ? "numbered" : "watermarked"}.pdf`);
    } catch (e) { setError(`Couldn't finish: ${e?.message || e}`); }
    finally { setBusy(null); }
  }

  return (
    <div className={`pk${drag ? " drag" : ""}`}>
      {input}
      <div className="pk-bar">
        <p className="pk-stat"><b title={file.name}>{file.name}</b> · {plural(pages, "page")}</p>
        <button type="button" className="pk-btn" onClick={pick}>Open another PDF</button>
      </div>
      <div className="pk-opts">
        {isNum ? (
          <>
            <label className="pk-field"><span>Position</span>
              <select value={position} onChange={(e) => setPosition(e.target.value)}>{POSITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="pk-field"><span>Style</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)}>{FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <label className="pk-field small"><span>Start at</span>
              <input type="number" min="0" inputMode="numeric" value={start} aria-invalid={!!startErr} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="pk-row"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} /> Skip the first page (cover)</label>
            {startErr && <p className="pk-rerr" role="alert">{startErr}</p>}
          </>
        ) : (
          <>
            <label className="pk-field"><span>Watermark text</span>
              <input type="text" value={text} maxLength={60} aria-invalid={!!textErr} onChange={(e) => setText(e.target.value)} />
            </label>
            <label className="pk-field"><span>Opacity: {opacity}%</span>
              <input type="range" min="5" max="80" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            </label>
            <label className="pk-row"><input type="checkbox" checked={diagonal} onChange={(e) => setDiagonal(e.target.checked)} /> Diagonal across the page</label>
            {textErr && <p className="pk-rerr" role="alert">{textErr}</p>}
          </>
        )}
      </div>
      <div className="pk-out">
        <button type="button" className="btn primary pk-go" onClick={run} disabled={!!busy || !!startErr || !!textErr}>
          {busy || (isNum ? "Add page numbers and download" : "Add watermark and download")}
        </button>
      </div>
      {error && <p className="pk-alert danger" role="alert">{error}</p>}
    </div>
  );
}
