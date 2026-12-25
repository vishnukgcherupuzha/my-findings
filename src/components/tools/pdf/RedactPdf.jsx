// Redact PDF: draw boxes, search, or find personal details, review them, then export a PDF made only of page
// images with the boxes painted in (the text underneath is removed, not covered). Everything runs in the browser.
import { UploadArt } from "../UploadArt.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageViewer } from "./PageViewer.jsx";
import { useFileDrop } from "./useFileDrop.js";
import { askPdfPassword } from "../../ui/modal.js";
import { downloadBlob, pdfBlob, fmtBytes, plural } from "../../../lib/pdf/engine/files.js";
import { toolHref } from "../../../lib/toolHref.js";

// Lazy: PDF.js, the redaction engine and qpdf load only once a file is chosen.
const loadPdfjs = () => import("../../../lib/pdf/engine/pdfjs.js");
const loadRender = () => import("../../../lib/pdf/render.js");
const loadFind = () => import("../../../lib/pdf/redact-find.js");
const loadRedact = () => import("../../../lib/pdf/redact.js");
const loadWasm = () => import("@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url").then((m) => m.default);

const MAX_BYTES = 100 * 1024 * 1024;
const MIN_PX = 4; // smallest box a drag creates, in screen px

export default function RedactPdf() {
  const [state, setState] = useState({ status: "idle" });
  const [doc, setDoc] = useState(null);
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => open(f));

  async function open(file, password) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setState({ status: "error", msg: "That file isn't a PDF." });
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: `"${file.name}" is larger than ${MAX_BYTES / 1048576} MB.` });
    if (!file.size) return setState({ status: "error", msg: `"${file.name}" is empty.` });
    setState({ status: "opening", name: file.name });
    try {
      const buf = await file.arrayBuffer();
      const { openPdf } = await loadPdfjs();
      const { pdf, close } = await openPdf(buf, password);
      const vps = [];
      for (let n = 1; n <= pdf.numPages; n++) vps.push((await pdf.getPage(n)).getViewport({ scale: 1 }));
      let hasForm = false, hasLayers = false;
      try { hasForm = !!(await pdf.getFieldObjects()); } catch { /* no form */ }
      try { hasLayers = [...(await pdf.getOptionalContentConfig())].length > 0; } catch { /* no layers */ }
      setDoc({ id: Date.now(), pdf, close, buf, password, vps, hasForm, hasLayers, name: file.name, base: file.name.replace(/\.pdf$/i, "").trim() || "document", total: pdf.numPages });
      setState({ status: "idle" });
    } catch (e) {
      if (e?.name === "PasswordException") {
        const pw = await askPdfPassword(!!password);
        if (pw) return open(file, pw);
        return setState({ status: "error", msg: "Password required." });
      }
      setState({ status: "error", msg: `Couldn't open "${file.name}". It may be damaged or not a real PDF.` });
    }
  }

  useEffect(() => () => doc?.close(), [doc]);

  const input = <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { open(e.target.files[0]); e.target.value = ""; }} />;
  if (doc) return <Workspace key={doc.id} doc={doc} drag={drag} input={input} onAnother={() => inputRef.current?.click()} />;

  const busy = state.status === "opening";
  return (
    <div className={`p2h stage rdx${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      {input}
      <UploadArt label={["PDF", "SAFE"]} />
      {busy ? (
        <div className="copy" role="status">
          <h2>Opening your PDF</h2>
          <p className="fname" title={state.name}>{state.name}</p>
          <Progress label="Opening your PDF" />
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it. We'll take it from here." : "Drop a PDF to redact"}</h2>
          <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose a PDF</button>
          {state.status === "error" && <p className="err" role="alert"><WarnIcon /> {state.msg}</p>}
          <ul className="facts">
            <li><b>Removed, not covered.</b> Every page is rebuilt as an image.</li>
            <li><b>You review it.</b> Every box is listed before you save.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

let seq = 0;
const nextId = () => `m${++seq}`;

function Workspace({ doc, drag, input, onAnother }) {
  const [thumbs, setThumbs] = useState([]);
  const [page, setPage] = useState(1);
  const [marks, setMarks] = useState([]); // { id, key?, page, rects, label, value, kind, on }
  const [, setUndo] = useState([]);
  const [mode, setMode] = useState(() => (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches ? "scroll" : "draw"));
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null); // search results, not yet added
  const [names, setNames] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(null); // { label, done?, total? }
  const [err, setErr] = useState("");
  const [result, setResult] = useState(null);
  const [live, setLive] = useState("");
  const viewer = useRef(null);
  const textMap = useRef(null);

  useEffect(() => {
    const ac = new AbortController();
    let made = [];
    loadRender().then(({ renderPages }) => renderPages(doc.buf, { password: doc.password, signal: ac.signal, onPage: (i, p) => { made = [...made, p]; if (!ac.signal.aborted) setThumbs(made); } })).catch(() => {});
    return () => { ac.abort(); setTimeout(() => made.forEach((p) => URL.revokeObjectURL(p.src)), 0); };
  }, [doc]);

  const change = useCallback((fn, say) => {
    setMarks((m) => { setUndo((u) => [...u.slice(-49), m]); return fn(m); });
    setResult(null);
    if (say) setLive(say);
  }, []);
  const add = useCallback((list, say) => change((m) => {
    const have = new Set(m.map((x) => x.key).filter(Boolean));
    return [...m, ...list.filter((x) => !x.key || !have.has(x.key)).map((x) => ({ on: true, ...x, id: nextId() }))];
  }, say), [change]);
  const remove = (id) => change((m) => m.filter((x) => x.id !== id), "Box removed");
  const toggle = (id) => change((m) => m.map((x) => (x.id === id ? { ...x, on: !x.on } : x)));

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || e.target?.closest?.("input,textarea")) return;
      e.preventDefault();
      setUndo((u) => { if (!u.length) return u; setMarks(u[u.length - 1]); setLive("Undone"); return u.slice(0, -1); });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  async function text() {
    if (!textMap.current) {
      setBusy({ label: "Reading the text" });
      try { const { textFromDoc } = await loadFind(); textMap.current = await textFromDoc(doc.pdf); }
      finally { setBusy(null); }
    }
    return textMap.current;
  }
  const noText = (map) => !map.pages.some((p) => p.text.trim());

  async function search(e) {
    e?.preventDefault();
    if (!query.trim()) return;
    setErr(""); setInfo("");
    const map = await text();
    const { searchText } = await loadFind();
    const hits = searchText(map, query).filter((h) => h.rects.length);
    setFound({ q: query.trim(), hits });
    setLive(`${`${hits.length} ${hits.length === 1 ? "match" : "matches"}`} for ${query.trim()}`);
    if (!hits.length && noText(map)) setInfo("This PDF has no selectable text, so search can't see it. It may be a scan: draw boxes by hand instead.");
  }

  async function detectAll() {
    setErr(""); setInfo("");
    const map = await text();
    if (noText(map)) return setInfo("This PDF has no selectable text, so nothing can be found automatically. It may be a scan: draw boxes by hand instead.");
    const { findPersonal } = await loadFind();
    const custom = names.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const hits = findPersonal(map, { custom }).filter((h) => h.rects.length);
    if (!hits.length) return setInfo("Nothing found. That doesn't mean there is nothing there: check each page yourself.");
    add(hits.map((h) => ({ key: `${h.page}:${h.start}:${h.end}`, page: h.page, rects: h.rects, label: h.label, value: h.value, kind: "detect" })), `${plural(hits.length, "item")} found and added for review`);
    setInfo(`Added ${plural(hits.length, "item")}. Review each one below, and look for anything it missed.`);
  }

  function addFound() {
    if (!found?.hits.length) return;
    add(found.hits.map((h) => ({ key: `${h.page}:${h.start}:${h.end}`, page: h.page, rects: h.rects, label: `“${found.q}”`, value: h.value, kind: "search" })), `${`${found.hits.length} ${found.hits.length === 1 ? "match" : "matches"}`} added`);
    setFound(null); setQuery("");
  }

  function redactPage(n) {
    const [x0, y0, x1, y1] = doc.vps[n - 1].viewBox;
    add([{ page: n - 1, rects: [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }], label: "Whole page", value: "", kind: "page" }], `Page ${n} marked for redaction`);
  }

  const onDraw = useCallback((n, rect) => add([{ page: n - 1, rects: [rect], label: "Drawn box", value: "", kind: "draw" }], `Box added on page ${n}`), [add]);

  async function exportPdf() {
    setErr(""); setResult(null);
    const byPage = new Map();
    for (const m of marks) if (m.on) byPage.set(m.page, [...(byPage.get(m.page) || []), ...m.rects]);
    const redactions = [...byPage].map(([p, rects]) => ({ page: p, rects }));
    setBusy({ label: "Redacting", done: 0, total: doc.total });
    try {
      const [{ redactPdf }, wasmUrl] = await Promise.all([loadRedact(), doc.password ? loadWasm() : undefined]);
      const out = await redactPdf(doc.buf, { redactions, password: doc.password, wasmUrl, onProgress: (done, total) => setBusy({ label: "Redacting", done, total }) });
      const name = `${doc.base}_redacted.pdf`;
      downloadBlob(pdfBlob(out.bytes), name);
      setResult({ ...out, name, size: out.bytes.length });
      setLive(`Saved ${name}`);
    } catch (e) {
      setErr(e?.code === "wrong-password" ? "That password isn't right." : `Couldn't redact this PDF: ${e?.message || e}`);
    } finally { setBusy(null); }
  }

  const onCount = marks.filter((m) => m.on).length;
  const pagesHit = new Set(marks.filter((m) => m.on).map((m) => m.page)).size;
  const grouped = useMemo(() => {
    const g = new Map();
    for (const m of marks) g.set(m.page, [...(g.get(m.page) || []), m]);
    return [...g].sort((a, b) => a[0] - b[0]);
  }, [marks]);

  const vpages = Array.from({ length: doc.total }, (_, i) => {
    const vp = doc.vps[i];
    const t = thumbs[i];
    return {
      key: i, w: vp.width * 96 / 72, h: vp.height * 96 / 72, loading: !t,
      content: <>
        {t && <img src={t.src} alt={`Page ${i + 1}`} draggable={false} />}
        <Overlay n={i + 1} vp={vp} marks={marks} mode={mode} onDraw={onDraw} />
      </>,
    };
  });

  const tools = (
    <div className="rdx-tools">
      <div className="rdx-mode wb-seg" role="group" aria-label="Pointer mode">
        <button type="button" aria-pressed={mode === "draw"} onClick={() => setMode("draw")} title="Drag on the page to draw a box">Draw box</button>
        <button type="button" aria-pressed={mode === "scroll"} onClick={() => setMode("scroll")}>Scroll</button>
      </div>
      <button type="button" className="fit wb-btn" onClick={() => redactPage(page)} title="Black out the whole current page">Redact page</button>
    </div>
  );

  return (
    <div className={`p2h done ws rdx${drag ? " drag" : ""}`}>
      {input}
      <p className="sr" role="status" aria-live="polite">{live}</p>
      <aside className="side wb-panel lift">
        <div className="side-head">
          <a className="label crumb" href={toolHref("/tools/pdf")}>PDF tools / Redact PDF</a>
          <h1 title={doc.name}>{doc.base}</h1>
          <p className="stat"><b>{onCount}</b><span>{onCount === 1 ? "box" : "boxes"} on {plural(pagesHit, "page")}</span></p>
        </div>

        <p className="rdx-review" role="note">
          <WarnIcon />
          <span><b>Check every page before you share.</b> Only what is inside a box is removed, and the finder can miss things, especially names and scanned text.</span>
        </p>

        <div className="get">
          <button type="button" className="btn primary dl" onClick={exportPdf} disabled={!!busy}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{onCount ? "Redact and download" : "Download as images"}<small>{onCount ? `${doc.base}_redacted.pdf` : "No boxes yet: pages are flattened as they are"}</small></span>
          </button>
          <p className="rdx-hint">The download is made of images of your pages, so its text can't be selected or searched. That is what makes the removal reliable: nothing from the original file is copied.</p>
        </div>
        {busy && (
          <div className="busy" role="status">
            <span>{busy.total ? `${busy.label}: page ${Math.min(busy.done + 1, busy.total)} of ${busy.total}` : `${busy.label}…`}</span>
            <Progress label={busy.label} value={busy.total ? (busy.done / busy.total) * 100 : undefined} />
          </div>
        )}
        {err && <p className="warn rdx-err" role="alert"><WarnIcon /> {err}</p>}
        {result && <Result r={result} />}

        <div className="opts">
          <form className="opt" onSubmit={search}>
            <label className="label" htmlFor="rdx-q">Search the text</label>
            <span className="rdx-search">
              <input id="rdx-q" type="search" value={query} placeholder="A name, number or word" disabled={!!busy} onChange={(e) => { setQuery(e.target.value); setFound(null); }} />
              <button type="submit" className="ghost wb-btn" disabled={!!busy || !query.trim()}>Find</button>
            </span>
            {found && (found.hits.length
              ? <button type="button" className="ghost wb-btn rdx-all" onClick={addFound}>Redact all {`${found.hits.length} ${found.hits.length === 1 ? "match" : "matches"}`}</button>
              : <small className="rdx-hint">No matches for “{found.q}”.</small>)}
          </form>

          <div className="opt">
            <span className="label">Personal details</span>
            <label>
              <span className="sr">Names to look for</span>
              <input type="text" className="rdx-names" value={names} placeholder="Names to look for, comma separated (optional)" disabled={!!busy} onChange={(e) => setNames(e.target.value)} />
            </label>
            <button type="button" className="ghost wb-btn" onClick={detectAll} disabled={!!busy}>Find personal details</button>
            <small className="rdx-hint">Emails, phone numbers, card and bank numbers, National Insurance numbers, postcodes, IP addresses and keys. Each one is added for you to review.</small>
          </div>
          {info && <p className="warn" role="status">{info}</p>}

          {(doc.hasForm || doc.hasLayers) && <p className="warn">{doc.hasForm ? "Form fields are kept as they look now, as part of the page image. " : ""}{doc.hasLayers ? "Hidden layers are left out." : ""}</p>}
        </div>

        <section className="rdx-list" aria-label="Review list">
          <div className="rdx-list-head">
            <span className="label">Review ({marks.length})</span>
            {marks.length > 0 && <button type="button" className="linkish" onClick={() => change(() => [], "All boxes removed")}>Clear all</button>}
          </div>
          {!marks.length && <p className="rdx-hint">No boxes yet. Drag on a page or tap two corners, search, or find personal details.</p>}
          {grouped.map(([p, list]) => (
            <div key={p} className="rdx-group">
              <button type="button" className="rdx-pg" onClick={() => viewer.current?.go(p + 1)}>Page {p + 1}</button>
              <ul>
                {list.map((m) => (
                  <li key={m.id} className={m.on ? "" : "off"}>
                    <label>
                      <input type="checkbox" checked={m.on} onChange={() => toggle(m.id)} />
                      <span><b>{m.label}</b>{m.value && <span className="v">{m.value}</span>}</span>
                    </label>
                    <button type="button" className="x" aria-label={`Remove ${m.label}${m.value ? ` ${m.value}` : ""} on page ${p + 1}`} onClick={() => remove(m.id)}>×</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <nav className="thumbs" aria-label="Pages">
          {vpages.map((p, i) => (
            <button key={i} type="button" className={`wb-tile${page === i + 1 ? " on" : ""}`} aria-current={page === i + 1 ? "page" : undefined} onClick={() => viewer.current?.go(i + 1)}>
              <span className="tpage" style={{ aspectRatio: `${p.w} / ${p.h}` }}>{thumbs[i] && <img src={thumbs[i].src} alt="" loading="lazy" />}</span>
              <span>{i + 1}{marks.some((m) => m.on && m.page === i) && <span className="rdx-dot" title="Has redactions"> ■</span>}</span>
            </button>
          ))}
        </nav>

        <button type="button" className={`another wb-drop${drag ? " hot" : ""}`} onClick={onAnother}>
          <strong>{drag ? "Drop to open this PDF" : "Redact another PDF"}</strong>
          <small>Click or drop a file anywhere</small>
        </button>
      </aside>

      <PageViewer ref={viewer} pages={vpages} page={Math.min(page, doc.total)} onPage={setPage} dropLabel="Drop to open" label="Page preview" tools={tools} />
    </div>
  );
}

function Result({ r }) {
  const rm = r.removed;
  const gone = [
    "all text and fonts",
    rm.metadata && "document metadata",
    rm.attachments && plural(rm.attachments, "attachment"),
    rm.javascript && "scripts",
    rm.layers && `${plural(rm.layers, "layer")} (hidden ones are not shown)`,
    rm.formFields && `${plural(rm.formFields, "form field")} (their values stay visible in the image)`,
    rm.annotations && `${rm.annotations} ${rm.annotations === 1 ? "comment, link or other annotation" : "comments, links and other annotations"}`,
    rm.bookmarks && "bookmarks",
  ].filter(Boolean);
  return (
    <div className="rdx-result" role="status">
      <Stamp />
      <p><b>Saved {r.name}</b> ({fmtBytes(r.size)}, {plural(r.pageCount, "page")}, {r.boxes} {r.boxes === 1 ? "box" : "boxes"} blacked out).</p>
      <p>Every page is now an image, so text can't be selected or searched.</p>
      <p>Not carried over: {gone.join(", ")}.</p>
      {r.decrypted && <p>The original password was removed. Protect the file again if you need to.</p>}
      <p className="rdx-check"><WarnIcon /> Open the file and check it before you share it.</p>
    </div>
  );
}

/** Boxes on one page, plus pointer drawing (mouse, pen and touch) in draw mode. */
function Overlay({ n, vp, marks, mode, onDraw }) {
  const [tmp, setTmp] = useState(null);
  const start = useRef(null);
  const corner = useRef(null); // first of two taps, for drawing without dragging
  useEffect(() => { corner.current = null; setTmp(null); }, [mode]);
  const toFrac = (x, y) => { const [vx, vy] = vp.convertToViewportPoint(x, y); return [vx / vp.width, vy / vp.height]; };
  const box = (q) => {
    const [ax, ay] = toFrac(q.x, q.y), [bx, by] = toFrac(q.x + q.w, q.y + q.h);
    return { left: `${Math.min(ax, bx) * 100}%`, top: `${Math.min(ay, by) * 100}%`, width: `${Math.abs(bx - ax) * 100}%`, height: `${Math.abs(by - ay) * 100}%` };
  };
  const pt = (e) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r]; };
  const draw = mode === "draw";

  return (
    <div className={`rdx-ov${draw ? " draw" : ""}`} data-page={n}
      onPointerDown={draw ? (e) => { if (e.button) return; e.currentTarget.setPointerCapture?.(e.pointerId); start.current = pt(e); setTmp(null); } : undefined}
      onPointerMove={draw ? (e) => { if (!start.current) return; const [x, y] = pt(e); const [sx, sy] = start.current; setTmp({ l: Math.min(sx, x), t: Math.min(sy, y), w: Math.abs(x - sx), h: Math.abs(y - sy) }); } : undefined}
      onPointerUp={draw ? (e) => {
        let s = start.current; start.current = null; setTmp(null);
        if (!s) return;
        const [x, y, r] = pt(e);
        const tap = Math.abs(x - s[0]) * r.width < MIN_PX && Math.abs(y - s[1]) * r.height < MIN_PX, was = corner.current;
        corner.current = null;
        if (tap && was) s = was;
        else if (tap) { corner.current = s; setTmp({ l: s[0], t: s[1], w: 0, h: 0 }); return; }
        const fx0 = Math.max(0, Math.min(s[0], x)), fx1 = Math.min(1, Math.max(s[0], x)), fy0 = Math.max(0, Math.min(s[1], y)), fy1 = Math.min(1, Math.max(s[1], y));
        if ((fx1 - fx0) * r.width < MIN_PX || (fy1 - fy0) * r.height < MIN_PX) return;
        const [px0, py0] = vp.convertToPdfPoint(fx0 * vp.width, fy0 * vp.height), [px1, py1] = vp.convertToPdfPoint(fx1 * vp.width, fy1 * vp.height);
        onDraw(n, { x: Math.min(px0, px1), y: Math.min(py0, py1), w: Math.abs(px1 - px0), h: Math.abs(py1 - py0) });
      } : undefined}
      onPointerCancel={() => { start.current = null; setTmp(null); }}>
      {marks.filter((m) => m.page === n - 1).flatMap((m) => m.rects.map((q, j) => (
        <span key={`${m.id}-${j}`} className={`rdx-box ${m.kind}${m.on ? "" : " off"}`} style={box(q)} title={m.on ? m.label : `${m.label} (off)`} />
      )))}
      {tmp && <span className="rdx-box tmp" style={{ left: `${tmp.l * 100}%`, top: `${tmp.t * 100}%`, width: `${tmp.w * 100}%`, height: `${tmp.h * 100}%` }} />}
    </div>
  );
}

function WarnIcon() {
  return <svg className="rdx-ic" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M12 10v4m0 3v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
