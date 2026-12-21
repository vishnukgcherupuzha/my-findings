// Page numbers and Watermark tools: one component, two modes. pdf-lib draws on top of each page in the browser.
// Nothing is uploaded.
import { useEffect, useRef, useState } from "react";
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
  const [bytes, setBytes] = useState(/** @type {ArrayBuffer | null} */ (null));

  async function open([f]) {
    if (!f) return;
    setError("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    setBusy(`Opening ${f.name}`);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const buf = await f.arrayBuffer();
      const doc = await PDFDocument.load(buf, { updateMetadata: false });
      setPages(doc.getPageCount()); setBytes(buf); setFile(f);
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

  const opts = isNum
    ? { kind: "numbers", position, format, start: Number(start), skipFirst }
    : { kind: "watermark", text, opacity: opacity / 100, diagonal };
  const startN = Number(start);
  const startErr = isNum && (!Number.isInteger(startN) || startN < 0) ? "Enter a whole number, like 1." : "";
  const textErr = !isNum && !text.trim() ? "Type the watermark text." : "";

  async function run() {
    if (busy || startErr || textErr || !file) return;
    setBusy(isNum ? "Adding page numbers…" : "Adding watermark…"); setError("");
    try {
      const { stampPdf } = await import("../../../lib/pdf/stamp.js");
      const out = await stampPdf(await file.arrayBuffer(), /** @type {any} */ (opts));
      downloadBlob(pdfBlob(out), `${baseName(file.name)}_${isNum ? "numbered" : "watermarked"}.pdf`);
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
      <div className="pk-stampwrap">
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
      {bytes && <StampPreview bytes={bytes} pages={pages} opts={opts} invalid={!!startErr || !!textErr} />}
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

/**
 * Live preview: copy one page into a tiny PDF (once per page), stamp it with the current options and render it
 * with PDF.js. Uses the same stampPdf as the download, so what you see is exactly what you get.
 * @param {{ bytes: ArrayBuffer, pages: number, opts: any, invalid: boolean }} p
 */
function StampPreview({ bytes, pages, opts, invalid }) {
  const [page, setPage] = useState(0);
  const canvas = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const single = useRef(/** @type {Map<number, Promise<Uint8Array>>} */ (new Map()));
  const [busy, setBusy] = useState(true);
  const key = JSON.stringify(opts);

  useEffect(() => {
    if (invalid) return;
    let dead = false;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const [{ PDFDocument }, { stampPdf }, { openPdf }] = await Promise.all([import("pdf-lib"), import("../../../lib/pdf/stamp.js"), import("../../../lib/pdf/engine/pdfjs.js")]);
        if (!single.current.has(page)) {
          single.current.set(page, (async () => {
            const src = await PDFDocument.load(bytes, { updateMetadata: false });
            const out = await PDFDocument.create();
            const [cp] = await out.copyPages(src, [page]);
            out.addPage(cp);
            return out.save();
          })());
        }
        // Numbering depends on the real page number, so shift "start" to match the page shown.
        const o = opts.kind === "numbers"
          ? (opts.skipFirst && page === 0 ? null : { ...opts, skipFirst: false, start: opts.start + page - (opts.skipFirst ? 1 : 0) })
          : opts;
        const one = await single.current.get(page);
        const stamped = o ? await stampPdf(one, o) : one;
        if (dead) return;
        const { pdf, close } = await openPdf(stamped);
        try {
          const pg = await pdf.getPage(1);
          const c = canvas.current;
          if (!c || dead) return;
          const base = pg.getViewport({ scale: 1 });
          const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
          const vp = pg.getViewport({ scale: (Math.min(460, c.parentElement?.clientWidth || 460) * dpr) / base.width });
          const off = document.createElement("canvas");
          off.width = Math.ceil(vp.width); off.height = Math.ceil(vp.height);
          const ctx = /** @type {CanvasRenderingContext2D} */ (off.getContext("2d"));
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, off.width, off.height);
          await pg.render({ canvas: off, canvasContext: ctx, viewport: vp }).promise;
          if (dead) return;
          // Swap in one go, so the preview never flashes blank while dragging the slider.
          c.width = off.width; c.height = off.height;
          /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")).drawImage(off, 0, 0);
        } finally { close(); }
      } catch { /* preview is best effort; the download still works */ }
      finally { if (!dead) setBusy(false); }
    }, 120);
    return () => { dead = true; clearTimeout(t); };
  }, [bytes, page, key, invalid]);

  return (
    <figure className="pk-preview" aria-label={`Preview of page ${page + 1}`}>
      <div className={`pk-preview-page${busy ? " busy" : ""}`}><canvas ref={canvas} /></div>
      {pages > 1 && (
        <figcaption className="pk-row">
          <button type="button" className="pk-btn" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button>
          <span>Page {page + 1} of {pages}</span>
          <button type="button" className="pk-btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page">›</button>
        </figcaption>
      )}
    </figure>
  );
}
