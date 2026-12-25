// Page numbers and Watermark tools: one component, two modes, in the same full-screen workspace as the other
// PDF tools (options on the left, scrollable pages on the right). The preview is an SVG overlay drawn from the
// same stampLayout() the download uses, so changes show instantly and match the saved PDF. Nothing is uploaded.
import { useEffect, useMemo, useRef, useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { Progress, Saved } from "../Progress.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { PageViewer } from "./PageViewer.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, pdfBlob, plural } from "../../../lib/pdf/engine/files.js";
import { toolHref } from "../../../lib/toolHref.js";

const loadRender = () => import("../../../lib/pdf/render.js");
const loadStamp = () => import("../../../lib/pdf/stamp.js");

const POSITIONS = [["top-left", "Top left"], ["top-center", "Top centre"], ["top-right", "Top right"], ["bottom-left", "Bottom left"], ["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"]];
const FORMATS = [["n", "1", "Number"], ["page-n", "Page 1", "With word"], ["n-of-total", "1 of 10", "With total"]];
const PRESETS = ["CONFIDENTIAL", "DRAFT", "COPY", "SAMPLE"];
const SPOTS = [["top-left", "Top left"], ["top-center", "Top centre"], ["top-right", "Top right"], ["middle-left", "Middle left"], ["center", "Centre"], ["middle-right", "Middle right"], ["bottom-left", "Bottom left"], ["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"]];

/**
 * Read a picked logo. PNG and JPG embed as they are; anything else (WebP, GIF, SVG...) is drawn to a canvas and
 * saved as PNG, keeping transparency. Big images are scaled to 2000px so the PDF stays small.
 * @param {File} f @returns {Promise<{ bytes: Uint8Array, type: "png"|"jpg", w: number, h: number, url: string, name: string }>}
 */
async function readLogo(f) {
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.src = url;
  await img.decode();
  const w0 = img.naturalWidth || 512, h0 = img.naturalHeight || 512;
  const k = Math.min(1, 2000 / Math.max(w0, h0));
  const native = /image\/(png|jpeg)/.test(f.type);
  if (native && k === 1) return { bytes: new Uint8Array(await f.arrayBuffer()), type: f.type === "image/png" ? "png" : "jpg", w: w0, h: h0, url, name: f.name };
  const c = document.createElement("canvas");
  c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")).drawImage(img, 0, 0, c.width, c.height);
  const keepJpg = f.type === "image/jpeg";
  const blob = /** @type {Blob} */ (await new Promise((r) => c.toBlob(r, keepJpg ? "image/jpeg" : "image/png", 0.9)));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: keepJpg ? "jpg" : "png", w: c.width, h: c.height, url, name: f.name };
}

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
            ? [["Six positions.", "Three styles, any start number."], ["See it first.", "Every page previews live."]]
            : [["Any text.", "Draft, Confidential, your name."], ["See it first.", "Adjust opacity on a live preview."]]} />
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
  const [kind, setKind] = useState(/** @type {"text" | "image"} */ ("text"));
  const [logo, setLogo] = useState(/** @type {null | Awaited<ReturnType<typeof readLogo>>} */ (null));
  const [logoErr, setLogoErr] = useState("");
  const [scale, setScale] = useState(40);
  const [spot, setSpot] = useState("center");
  const logoInput = useRef(/** @type {HTMLInputElement | null} */ (null));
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
  const isImg = !isNum && kind === "image";
  const textErr = !isNum && !isImg && !text.trim() ? "Type the watermark text." : "";
  const imgErr = isImg && !logo ? "Choose an image first." : "";
  const opts = useMemo(() => (isNum
    ? { kind: "numbers", position, format, start: startN, skipFirst }
    : isImg
      ? (logo ? { kind: "image", image: logo, scale: scale / 100, position: spot, opacity: opacity / 100 } : null)
      : { kind: "watermark", text, opacity: opacity / 100, diagonal }), [isNum, isImg, logo, scale, spot, position, format, startN, skipFirst, text, opacity, diagonal]);

  useEffect(() => () => { if (logo) URL.revokeObjectURL(logo.url); }, [logo]);
  async function pickLogo(f) {
    if (!f) return;
    setLogoErr("");
    if (!/^image\//.test(f.type)) return setLogoErr(`"${f.name}" isn't an image.`);
    if (f.size > 20 * 1048576) return setLogoErr("That image is over 20 MB. Try a smaller one.");
    try { setLogo(await readLogo(f)); setKind("image"); }
    catch { setLogoErr(`"${f.name}" couldn't be read as an image.`); }
  }

  async function run() {
    if (busy || startErr || textErr || imgErr || !opts) return;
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
          {opts?.kind === "image" && <ImageOverlay opts={opts} w={t.w} h={t.h} />}
          {measure && opts && opts.kind !== "image" && !startErr && !textErr && <Overlay opts={opts} i={i} count={doc.total} w={t.w} h={t.h} measure={measure} />}
        </>
      ) : null,
    };
  });

  const ok = !busy && !startErr && !textErr && !imgErr;
  const label = isNum ? "Add page numbers" : "Add watermark";

  return (
    <div className={`p2h done ws stp${drag ? " drag" : ""}`}>
      {input}
      <aside className="side wb-panel lift">
        <div className="side-head">
          <a className="label crumb" href={toolHref("/tools/pdf")}>PDF tools / {isNum ? "Add page numbers" : "Watermark PDF"}</a>
          <h1 title={doc.file.name}>{doc.base}</h1>
          <p className="stat"><b>{doc.total}</b><span>{doc.total === 1 ? "page" : "pages"}{isNum && skipFirst ? ", cover skipped" : ""}</span></p>
        </div>

        <div className="get">
          <button type="button" className="btn primary dl" onClick={run} disabled={!ok}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{busy ? "Working…" : `${label} and download`}<small>{doc.base}_{isNum ? "numbered" : "watermarked"}.pdf</small></span>
          </button>
        </div>
        {busy && <Progress label={label} />}
        <Saved busy={busy} />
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
                <div className="levels stp-3 wb-seg" role="radiogroup" aria-label="Style">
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
              <div className="opt">
                <span className="label">Watermark</span>
                <div className="levels wb-seg" role="radiogroup" aria-label="Watermark type">
                  <button type="button" role="radio" aria-checked={!isImg} className={!isImg ? "on" : ""} onClick={() => setKind("text")}><b>Text</b><small>Draft, Confidential…</small></button>
                  <button type="button" role="radio" aria-checked={isImg} className={isImg ? "on" : ""} onClick={() => (logo ? setKind("image") : logoInput.current?.click())}><b>Image</b><small>Logo or stamp</small></button>
                </div>
                <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden aria-label="Choose a logo image"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; pickLogo(f); }} />
              </div>
              {isImg ? (
                <>
                  <div className="opt">
                    <span className="label">Image</span>
                    {logo ? (
                      <div className="stp-logo">
                        <span className="stp-logo-img"><img src={logo.url} alt="" /></span>
                        <span className="stp-logo-meta"><b title={logo.name}>{logo.name}</b><small>{logo.w} × {logo.h}px · {logo.type === "png" ? "keeps transparency" : "JPG"}</small></span>
                        <button type="button" className="ghost wb-btn" onClick={() => logoInput.current?.click()}>Change</button>
                      </div>
                    ) : (
                      <button type="button" className="another wb-drop" onClick={() => logoInput.current?.click()}><strong>Choose an image</strong><small>PNG with a transparent background works best</small></button>
                    )}
                    {(logoErr || imgErr) && <small className="rerr" role="alert">{logoErr || imgErr}</small>}
                  </div>
                  <label className="opt">
                    <span className="label">Size <output>{scale}%</output></span>
                    <input type="range" min="5" max="100" value={scale} style={/** @type {any} */ ({ "--v": `${((scale - 5) / 95) * 100}%` })} onChange={(e) => setScale(Number(e.target.value))} aria-label="Size, as a share of the page width" />
                  </label>
                  <div className="opt">
                    <span className="label">Position</span>
                    <div className="stp-pos stp-pos9" role="radiogroup" aria-label="Image position">
                      {SPOTS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={spot === v} aria-label={l} title={l} className={spot === v ? "on" : ""} onClick={() => setSpot(v)}><i /></button>)}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <label className="opt">
                    <span className="label">Watermark text</span>
                    <input type="text" className="range" value={text} maxLength={60} aria-invalid={!!textErr} onChange={(e) => setText(e.target.value)} />
                    {textErr && <small className="rerr" role="alert">{textErr}</small>}
                    <span className="stp-chips">{PRESETS.map((p) => <button key={p} type="button" className={`wb-btn${text === p ? " on" : ""}`} onClick={() => setText(p)}>{p}</button>)}</span>
                  </label>
                  <div className="opt">
                    <span className="label">Angle</span>
                    <div className="levels wb-seg" role="radiogroup" aria-label="Angle">
                      <button type="button" role="radio" aria-checked={diagonal} className={diagonal ? "on" : ""} onClick={() => setDiagonal(true)}><b>Diagonal</b><small>Corner to corner</small></button>
                      <button type="button" role="radio" aria-checked={!diagonal} className={!diagonal ? "on" : ""} onClick={() => setDiagonal(false)}><b>Straight</b><small>Across the middle</small></button>
                    </div>
                  </div>
                </>
              )}
              <label className="opt">
                <span className="label">Opacity <output>{opacity}%</output></span>
                <input type="range" min="5" max="100" value={opacity} style={/** @type {any} */ ({ "--v": `${((opacity - 5) / 95) * 100}%` })} onChange={(e) => setOpacity(Number(e.target.value))} aria-label="Opacity" />
              </label>
            </>
          )}
        </div>

        <button type="button" className={`another wb-drop${drag ? " hot" : ""}`} onClick={pick}>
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

/** Image watermark drawn over a page image, placed by the same imageLayout() the download uses. */
function ImageOverlay({ opts, w, h }) {
  const [lay, setLay] = useState(/** @type {null | Function} */ (null));
  useEffect(() => { loadStamp().then((m) => setLay(() => m.imageLayout)).catch(() => {}); }, []);
  if (!lay) return null;
  const vw = (w * 72) / 96, vh = (h * 72) / 96;
  const L = lay(opts, vw, vh);
  return (
    <svg className="stp-overlay" viewBox={`0 0 ${vw} ${vh}`} preserveAspectRatio="none" aria-hidden="true">
      <image href={opts.image.url} x={L.u} y={vh - L.v - L.h} width={L.w} height={L.h} opacity={L.opacity} preserveAspectRatio="none" />
    </svg>
  );
}
