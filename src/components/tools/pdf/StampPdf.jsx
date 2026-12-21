// Page numbers and Watermark tools: one component, two modes, in the same full-screen workspace as the other
// PDF tools (options on the left, scrollable pages on the right). The preview is an SVG overlay drawn from the
// same stampLayout() the download uses, so changes show instantly and match the saved PDF. Nothing is uploaded.
import { useEffect, useMemo, useRef, useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { PageViewer } from "./PageViewer.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, pdfBlob, plural } from "../../../lib/pdf/engine/files.js";

const loadRender = () => import("../../../lib/pdf/render.js");
const loadStamp = () => import("../../../lib/pdf/stamp.js");

const POSITIONS = [["top-left", "Top left"], ["top-center", "Top centre"], ["top-right", "Top right"], ["bottom-left", "Bottom left"], ["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"]];
const FORMATS = [["n", "1", "Number"], ["page-n", "Page 1", "With word"], ["n-of-total", "1 of 10", "With total"]];
const PRESETS = ["CONFIDENTIAL", "DRAFT", "COPY", "SAMPLE"];

/** @param {{ mode: "numbers" | "watermark" }} p */
export default function StampPdf({ mode }) {
  const isNum = mode === "numbers";
  const [doc, setDoc] = useState(/** @type {null | { file: File, buf: ArrayBuffer, total: number, base: string }} */ (null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(/** @type {string | null} */ (null));

  async function open([f]) {
    if (!f) return;
    setError("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    setBusy(`Opening ${f.name}`);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const buf = await f.arrayBuffer();
      const d = await PDFDocument.load(buf, { updateMetadata: false });
      setDoc({ file: f, buf, total: d.getPageCount(), base: baseName(f.name) });
    } catch (e) {
      setError(/encrypt/i.test(String(e?.message)) ? `"${f.name}" is password-protected. Unlock it first, then add it here.` : `"${f.name}" couldn't be opened.`);
    } finally { setBusy(null); }
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });

  if (!doc) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={busy} error={error}
          title="Drop a PDF anywhere on this page" button="Choose a PDF" seam={isNum ? ["PDF", "1 2 3"] : ["PDF", "STAMPED"]}
          facts={isNum
            ? [["Stays on your device.", "Nothing is uploaded."], ["Six positions.", "Three styles, any start number."], ["See it first.", "Every page previews live."]]
            : [["Stays on your device.", "Nothing is uploaded."], ["Any text.", "Draft, Confidential, your name."], ["See it first.", "Adjust opacity on a live preview."]]} />
      </div>
    );
  }
  return <Workspace key={doc.buf.byteLength + doc.file.name} doc={doc} isNum={isNum} input={input} drag={drag} pick={pick} />;
}

function Workspace({ doc, isNum, input, drag, pick }) {
  const [position, setPosition] = useState("bottom-center");
  const [format, setFormat] = useState("n");
  const [start, setStart] = useState("1");
  const [skipFirst, setSkipFirst] = useState(false);
  const [text, setText] = useState("CONFIDENTIAL");
  const [opacity, setOpacity] = useState(25);
  const [diagonal, setDiagonal] = useState(true);
  const [thumbs, setThumbs] = useState(/** @type {Array<{ w: number, h: number, src: string }>} */ ([]));
  const [measure, setMeasure] = useState(/** @type {null | { regular: Function, bold: Function, layout: Function }} */ (null));
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const viewer = useRef(null);

  useEffect(() => {
    const ac = new AbortController();
    let made = [];
    loadRender().then(({ renderPages }) => renderPages(doc.buf, { signal: ac.signal, onPage: (_i, p) => { made = [...made, p]; if (!ac.signal.aborted) setThumbs(made); } })).catch(() => {});
    loadStamp().then(async ({ stampMeasurer, stampLayout }) => setMeasure({ ...(await stampMeasurer()), layout: stampLayout })).catch(() => {});
    return () => { ac.abort(); setTimeout(() => made.forEach((p) => URL.revokeObjectURL(p.src)), 0); };
  }, [doc]);

  const startN = Number(start);
  const startErr = isNum && (!Number.isInteger(startN) || startN < 0) ? "Enter a whole number, like 1." : "";
  const textErr = !isNum && !text.trim() ? "Type the watermark text." : "";
  const opts = useMemo(() => (isNum
    ? { kind: "numbers", position, format, start: startN, skipFirst }
    : { kind: "watermark", text, opacity: opacity / 100, diagonal }), [isNum, position, format, startN, skipFirst, text, opacity, diagonal]);

  async function run() {
    if (busy || startErr || textErr) return;
    setBusy(true); setErr("");
    try {
      const { stampPdf } = await loadStamp();
      const out = await stampPdf(doc.buf, /** @type {any} */ (opts));
      downloadBlob(pdfBlob(out), `${doc.base}_${isNum ? "numbered" : "watermarked"}.pdf`);
    } catch (e) { setErr(`Couldn't finish: ${e?.message || e}`); }
    finally { setBusy(false); }
  }

  const vpages = Array.from({ length: doc.total }, (_, i) => {
    const t = thumbs[i], p = t || thumbs[0] || { w: 595 * 4 / 3, h: 842 * 4 / 3 };
    return {
      key: i, w: p.w, h: p.h, loading: !t,
      content: t ? (
        <>
          <img src={t.src} alt={`Page ${i + 1}`} />
          {measure && !startErr && !textErr && <Overlay opts={opts} i={i} count={doc.total} w={t.w} h={t.h} measure={measure} />}
        </>
      ) : null,
    };
  });

  const ok = !busy && !startErr && !textErr;
  const label = isNum ? "Add page numbers" : "Add watermark";

  return (
    <div className={`p2h done ws stp${drag ? " drag" : ""}`}>
      {input}
      <aside className="side">
        <div className="side-head">
          <a className="label crumb" href="/tools/pdf">PDF tools / {isNum ? "Add page numbers" : "Watermark PDF"}</a>
          <h1 title={doc.file.name}>{doc.base}</h1>
          <p className="stat"><b>{doc.total}</b><span>{doc.total === 1 ? "page" : "pages"}{isNum && skipFirst ? ", cover skipped" : ""}</span></p>
        </div>

        <div className="get">
          <button type="button" className="btn primary dl" onClick={run} disabled={!ok}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{busy ? "Working…" : `${label} and download`}<small>{doc.base}_{isNum ? "numbered" : "watermarked"}.pdf</small></span>
          </button>
        </div>
        {err && <p className="warn" role="alert">{err}</p>}

        <div className="opts">
          {isNum ? (
            <>
              <div className="opt">
                <span className="label">Position</span>
                <div className="stp-pos" role="radiogroup" aria-label="Position">
                  {POSITIONS.map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={position === v} aria-label={l} title={l} className={position === v ? "on" : ""} onClick={() => setPosition(v)}><i /></button>
                  ))}
                </div>
              </div>
              <div className="opt">
                <span className="label">Style</span>
                <div className="levels stp-3" role="radiogroup" aria-label="Style">
                  {FORMATS.map(([v, l, h]) => <button key={v} type="button" role="radio" aria-checked={format === v} className={format === v ? "on" : ""} onClick={() => setFormat(v)}><b>{l}</b><small>{h}</small></button>)}
                </div>
              </div>
              <label className="opt">
                <span className="label">Start at</span>
                <input type="number" className="range" min="0" inputMode="numeric" value={start} aria-invalid={!!startErr} onChange={(e) => setStart(e.target.value)} />
                {startErr && <small className="rerr" role="alert">{startErr}</small>}
              </label>
              <label className="stp-check"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} /> Skip the first page (cover)</label>
            </>
          ) : (
            <>
              <label className="opt">
                <span className="label">Watermark text</span>
                <input type="text" className="range" value={text} maxLength={60} aria-invalid={!!textErr} onChange={(e) => setText(e.target.value)} />
                {textErr && <small className="rerr" role="alert">{textErr}</small>}
                <span className="stp-chips">{PRESETS.map((p) => <button key={p} type="button" className={text === p ? "on" : ""} onClick={() => setText(p)}>{p}</button>)}</span>
              </label>
              <label className="opt">
                <span className="label">Opacity <output>{opacity}%</output></span>
                <input type="range" min="5" max="80" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
              </label>
              <div className="opt">
                <span className="label">Angle</span>
                <div className="levels" role="radiogroup" aria-label="Angle">
                  <button type="button" role="radio" aria-checked={diagonal} className={diagonal ? "on" : ""} onClick={() => setDiagonal(true)}><b>Diagonal</b><small>Corner to corner</small></button>
                  <button type="button" role="radio" aria-checked={!diagonal} className={!diagonal ? "on" : ""} onClick={() => setDiagonal(false)}><b>Straight</b><small>Across the middle</small></button>
                </div>
              </div>
            </>
          )}
        </div>

        <button type="button" className={`another${drag ? " hot" : ""}`} onClick={pick}>
          <strong>{drag ? "Drop to open this PDF" : "Open another PDF"}</strong>
          <small>Click or drop a file anywhere · {plural(doc.total, "page")} now</small>
        </button>
      </aside>

      <PageViewer ref={viewer} pages={vpages} page={Math.min(page, doc.total)} onPage={setPage} dropLabel="Drop to open" label="Live preview" initialFit="page" />
    </div>
  );
}

/** SVG stamp drawn over a page image. w/h = page size in CSS px at 100% (96 dpi); the layout works in points. */
function Overlay({ opts, i, count, w, h, measure }) {
  const vw = (w * 72) / 96, vh = (h * 72) / 96;
  const L = measure.layout(opts, i, count, vw, vh, opts.kind === "watermark" ? measure.bold : measure.regular);
  if (!L) return null;
  const [r, g, b] = L.color.map((c) => Math.round(c * 255));
  const y = vh - L.v; // PDF y grows up, SVG y grows down
  return (
    <svg className="stp-overlay" viewBox={`0 0 ${vw} ${vh}`} preserveAspectRatio="none" aria-hidden="true">
      <text x={L.u} y={y} transform={`rotate(${-L.angle} ${L.u} ${y})`} fontSize={L.size} fontFamily="Helvetica, Arial, sans-serif" fontWeight={L.bold ? 700 : 400}
        fill={`rgb(${r},${g},${b})`} fillOpacity={L.opacity} style={{ whiteSpace: "pre" }}>{L.text}</text>
    </svg>
  );
}
