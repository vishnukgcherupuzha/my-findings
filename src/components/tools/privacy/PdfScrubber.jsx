// PDF scrubber for AI. Open a PDF, find personal details in its text, review each one, export clean text or a clean PDF.
// Everything happens in this tab: no uploads, no storage. The file, its text and the matches live in React state only.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { DropStage } from "../pdf/kit/Stage.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { Button } from "../../ui/Button.jsx";
import { askPdfPassword } from "../../ui/modal.js";
import { downloadBlob, pdfBlob, plural } from "../../../lib/pdf/engine/files.js";
import { openPdf, isPasswordError } from "../../../lib/pdf/engine/pdfjs.js";
import { extractText, rectsFor, highlightRectsFor, isTextless } from "../../../lib/pdf/textmap.js";
import { detect, redactText, TYPES } from "../../../lib/detect/index.js";

const MAX_BYTES = 100 * 1024 * 1024;
const SEV = { high: 0, medium: 1, low: 2 };
const SEV_LABEL = { high: "High", medium: "Medium", low: "Low" };
const STEP = 100; // matches shown per group before "Show more"
const tone = (f) => (f.type === "NAME" ? "name" : f.severity === "high" ? "hi" : "mid");
const idOf = (f) => `${f.page}:${f.start}:${f.end}`;
// Until Redact PDF's shared module is in the build, the clean PDF is made of page images only (pdfScrubberExport.js).
const SHARED_REDACT = Object.keys(import.meta.glob("../../../lib/pdf/redact.js")).length > 0;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const annotAt = (page, pos) => page?.items.find((i) => i.annot && i.start <= pos && pos < i.end)?.annot;

/** Your own words, matched case-insensitively as whole words, across line breaks and any spacing. */
function findCustom(text, words) {
  if (!words.length) return [];
  const pats = words.map((w) => w.trim().split(/\s+/).map(esc).join("\\s+")).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pats.join("|")})(?![\\p{L}\\p{N}])`, "giu");
  return [...text.matchAll(re)].map((m) => ({ type: "NAME", label: "Name", start: m.index, end: m.index + m[0].length, value: m[0].replace(/\s+/g, " "), severity: "medium", group: "personal", rule: "custom" }));
}

/** Engine findings plus your words. Overlaps are merged into one finding covering both (never dropped), labelled by
 * the more severe one, so a word you add can't shrink a larger match such as an email. */
function findAll(text, words) {
  const all = [...findCustom(text, words), ...detect(text)].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  for (const f of all) {
    const last = out[out.length - 1];
    if (last && f.start < last.end) {
      const end = Math.max(last.end, f.end);
      const keep = (SEV[f.severity] ?? 9) < (SEV[last.severity] ?? 9) ? { ...f, start: last.start } : last; // lower SEV = more severe
      out[out.length - 1] = { ...keep, end, value: text.slice(keep.start, end).replace(/\s+/g, " ") };
    } else out.push({ ...f });
  }
  return out;
}
const nMatches = (n) => `${n} match${n === 1 ? "" : "es"}`;
const pageList = (ns) => ns.map((n) => n + 1).join(", ");

function snippet(text, start, end, pad = 32) {
  const a = Math.max(0, start - pad), b = Math.min(text.length, end + pad);
  const flat = (s) => s.replace(/\s+/g, " ");
  return [(a > 0 ? "…" : "") + flat(text.slice(a, start)), flat(text.slice(start, end)), flat(text.slice(end, b)) + (b < text.length ? "…" : "")];
}

/** Where a rect (PDF points, unrotated, origin bottom-left) sits on the displayed page, as fractions. */
function placeRect(r, W, H, rot) {
  switch (((rot % 360) + 360) % 360) {
    case 90: return { l: r.y / H, t: r.x / W, w: r.h / H, h: r.w / W };
    case 180: return { l: (W - r.x - r.w) / W, t: r.y / H, w: r.w / W, h: r.h / H };
    case 270: return { l: (H - r.y - r.h) / H, t: (W - r.x - r.w) / W, w: r.h / H, h: r.w / W };
    default: return { l: r.x / W, t: (H - r.y - r.h) / H, w: r.w / W, h: r.h / H };
  }
}

function openError(e) {
  if (e?.name === "InvalidPDFException") return "This file looks damaged or isn't a real PDF, so it can't be read.";
  return `Couldn't open this PDF: ${e?.message || e}`;
}

export default function PdfScrubber() {
  const [state, setState] = useState({ status: "idle" });
  const [doc, setDoc] = useState(null);
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => open(f));

  async function open(file, password) {
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setState({ status: "error", msg: "That file isn't a PDF." });
    if (!file.size) return setState({ status: "error", msg: "That file is empty." });
    if (file.size > MAX_BYTES) return setState({ status: "error", msg: "That PDF is larger than 100 MB." });
    setState({ status: "opening" });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { pdf, close } = await openPdf(bytes, password);
      setDoc({ id: Date.now(), pdf, close, bytes, password, name: file.name, base: file.name.replace(/\.pdf$/i, "") || "document", total: pdf.numPages });
      setState({ status: "idle" });
    } catch (e) {
      if (isPasswordError(e)) {
        const pw = await askPdfPassword(!!password);
        if (pw) return open(file, pw);
        return setState({ status: "error", msg: "This PDF is password protected. Open it again and enter its password." });
      }
      setState({ status: "error", msg: openError(e) });
    }
  }

  useEffect(() => () => { doc?.close(); }, [doc]);

  const input = <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { open(e.target.files[0]); e.target.value = ""; }} />;
  const reset = (msg) => { setDoc(null); setState(msg ? { status: "error", msg } : { status: "idle" }); };

  if (doc) return <Workspace key={doc.id} doc={doc} drag={drag} input={input} onAnother={() => inputRef.current?.click()} onReset={reset} />;
  return (
    <DropStage input={input} drag={drag} pick={() => inputRef.current?.click()} className="pss-stage"
      busy={state.status === "opening" ? "Opening your PDF" : null} error={state.status === "error" ? state.msg : null}
      title="Drop a PDF anywhere on this page" button="Choose a PDF" seam={["PDF", "Clean"]}
      facts={[["You review every match.", "Keep or hide each one."], ["Clean text or clean PDF.", "Ready to paste into AI."]]} />
  );
}

function Workspace({ doc, drag, input, onAnother, onReset }) {
  const uid = useId();
  const [pages, setPages] = useState([]);
  const [reading, setReading] = useState(true);
  const [words, setWords] = useState([]);
  const [draft, setDraft] = useState("");
  const [kept, setKept] = useState(() => new Set());
  const [style, setStyle] = useState("placeholder");
  const [copied, setCopied] = useState(false);
  const [exp, setExp] = useState(null); // { busy } | { done, rasterised } | { error }
  const abort = useRef(null);

  const resetRef = useRef(onReset);
  useEffect(() => { resetRef.current = onReset; });

  // Read the text page by page, so big files show progress and can be cancelled. State updates are batched
  // (at most every 250 ms) so detection doesn't re-run on every page of a long document.
  useEffect(() => {
    const ac = new AbortController();
    abort.current = ac;
    const got = [];
    let last = 0;
    extractText(doc.pdf, {
      signal: ac.signal,
      onPage: (p) => { got.push(p); const now = performance.now(); if (now - last > 250 && !ac.signal.aborted) { last = now; setPages([...got]); } },
    })
      .then(() => { if (!ac.signal.aborted) { setPages([...got]); setReading(false); } })
      .catch((e) => { if (e?.name !== "AbortError" && !ac.signal.aborted) resetRef.current(openError(e)); });
    return () => ac.abort();
  }, [doc]);

  const custom = useMemo(() => words.filter((w) => w.length >= 2), [words]);
  const found = useMemo(() => pages.flatMap((p) => findAll(p.text, custom).map((f) => ({ ...f, page: p.index }))), [pages, custom]);
  const hidden = useMemo(() => found.filter((f) => !kept.has(idOf(f))), [found, kept]);
  const byPage = useMemo(() => { const m = new Map(); for (const f of found) { if (!m.has(f.page)) m.set(f.page, []); m.get(f.page).push(f); } return m; }, [found]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const f of found) { if (!m.has(f.type)) m.set(f.type, []); m.get(f.type).push(f); }
    return [...m.entries()].map(([type, list]) => ({ type, list, label: TYPES[type]?.label || list[0].label, sev: list[0].severity }))
      .sort((a, b) => SEV[a.sev] - SEV[b.sev] || b.list.length - a.list.length);
  }, [found]);

  const textless = pages.filter(isTextless).map((p) => p.index);
  const allTextless = !reading && pages.length > 0 && textless.length === pages.length;

  // Clean text: all pages in one string so the same value gets the same placeholder on every page.
  const clean = useMemo(() => {
    let full = "";
    const offs = [];
    pages.forEach((p, i) => { if (i) full += "\n\n"; full += `--- Page ${p.index + 1} ---\n`; offs[p.index] = full.length; full += p.text; });
    const shifted = hidden.map((f) => ({ ...f, start: f.start + offs[f.page], end: f.end + offs[f.page] }));
    return redactText(full, shifted, { style });
  }, [pages, hidden, style]);

  const toggle = (ids, hide) => setKept((s) => { const n = new Set(s); for (const id of ids) { if (hide ?? n.has(id)) n.delete(id); else n.add(id); } return n; });
  const addWord = (w) => { const v = w.trim(); if (v.length >= 2 && !words.some((x) => x.toLowerCase() === v.toLowerCase())) setWords((s) => [...s, v]); setDraft(""); };
  const show = (n) => { const el = document.getElementById(`${uid}-pg-${n}`); el?.scrollIntoView({ behavior: "smooth", block: "start" }); el?.focus({ preventScroll: true }); };

  async function copyText() {
    try { await navigator.clipboard.writeText(clean); setCopied(true); dispatchEvent(new CustomEvent("tool:copied")); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  }
  const saveText = () => downloadBlob(new Blob([clean], { type: "text/plain;charset=utf-8" }), `${doc.base}-clean.txt`);

  async function savePdf() {
    setExp({ busy: true });
    try {
      const rects = new Map();
      for (const f of hidden) {
        if (!rects.has(f.page)) rects.set(f.page, []);
        rects.get(f.page).push(...rectsFor(pages[f.page], f.start, f.end));
      }
      const { redactPdf } = await import("./pdfScrubberExport.js");
      const res = await redactPdf(doc.bytes, { redactions: [...rects].map(([page, r]) => ({ page, rects: r })), password: doc.password });
      downloadBlob(pdfBlob(res.bytes), `${doc.base}-clean.pdf`);
      setExp({ done: true, rasterised: res.rasterised });
    } catch (e) {
      setExp({ error: `Couldn't make the clean PDF: ${e?.message || e}` });
    }
  }

  const total = doc.total, done = pages.length;
  return (
    <div className={`tk vmx pss${drag ? " drag" : ""}`}>
      {input}
      <div className="pss-bar tk-card">
        <div className="pss-file">
          <b title={doc.name}>{doc.name}</b>
          <span>{plural(total, "page")}{reading ? "" : ` · ${found.length ? `hiding ${hidden.length} of ${nMatches(found.length)}` : "nothing found"}`}</span>
        </div>
        <span className="pss-bar-btns">
          <Button variant="outline" onClick={onAnother}>{drag ? "Drop to open" : "Open another PDF"}</Button>
          <Button variant="ghost" onClick={() => onReset()}>Close</Button>
        </span>
      </div>

      {reading && (
        <div className="pss-progress tk-card" role="status">
          <span>Reading page {Math.min(done + 1, total)} of {total}</span>
          <Progress label="Reading the pages" value={(done / total) * 100} />
          <button type="button" className="linkish" onClick={() => { abort.current?.abort(); onReset("Cancelled. Nothing was kept."); }}>Cancel</button>
        </div>
      )}

      <div className="vm-review pss-notice" role="note">
        <span><b>Check before you share.</b> Detection is never perfect: it can miss names, unusual formats and anything inside pictures. Review the matches and the pages, and add your own words below.</span>
      </div>
      {allTextless ? (
        <p className="tk-alert danger" role="alert">
          <span aria-hidden="true">✕</span>
          <span><b>No text found in this PDF.</b> It looks scanned, so its pages are pictures of text. This tool reads the PDF's text layer only and can't read text in images (no OCR), so it can't find anything here.</span>
        </p>
      ) : !reading && textless.length > 0 && (
        <p className="tk-alert warn" role="note">
          <span aria-hidden="true">⚠</span>
          <span><b>{textless.length === 1 ? `Page ${pageList(textless)} has` : `Pages ${pageList(textless)} have`} no text layer</b> (a scan or picture), so {textless.length === 1 ? "it isn't" : "they aren't"} checked. Look at {textless.length === 1 ? "it" : "them"} yourself.</span>
        </p>
      )}

      <div className="pss-grid">
        <div className="pss-side">
          <section className="tk-card pss-card" aria-labelledby={`${uid}-w`}>
            <h2 id={`${uid}-w`} className="pss-h">Add your own words</h2>
            <p className="hint">Names, companies, project codes: anything only you know is private. Every match is hidden.</p>
            <div className="tsx-tags">
              {words.map((w) => <span key={w} className="tsx-tag">{w}<button type="button" aria-label={`Stop hiding ${w}`} onClick={() => setWords((s) => s.filter((x) => x !== w))}>×</button></span>)}
              <input type="text" value={draft} autoComplete="off" spellCheck={false} aria-label="Add a word or name to hide"
                placeholder={words.length ? "Add another" : "Type a name, press Enter"}
                onChange={(e) => { const v = e.target.value; if (/[,\n]/.test(v)) v.split(/[,\n]/).forEach(addWord); else setDraft(v); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); addWord(draft); }
                  else if (e.key === "Backspace" && !draft && words.length) setWords((s) => s.slice(0, -1));
                }}
                onBlur={() => draft && addWord(draft)} />
            </div>
          </section>

          <section className="tk-card pss-card" aria-labelledby={`${uid}-r`}>
            <h2 id={`${uid}-r`} className="pss-h">Review matches{found.length > 0 && <span>{hidden.length} hidden, {found.length - hidden.length} kept</span>}</h2>
            {!found.length && <p className="hint">{reading ? "Looking…" : allTextless ? "Nothing to review." : "Nothing private spotted. That doesn't mean there's nothing there: read the pages and add any names above."}</p>}
            {groups.map((g) => <Group key={g.type} g={g} kept={kept} toggle={toggle} pages={pages} show={show} />)}
          </section>

          <section className="tk-card pss-card" aria-labelledby={`${uid}-x`}>
            <h2 id={`${uid}-x`} className="pss-h">Export</h2>
            <h3 className="pss-sub">Clean text</h3>
            <div className="pss-seg wb-seg" role="radiogroup" aria-label="How hidden details look in the text">
              {[["placeholder", "Placeholders", "[EMAIL_1]"], ["block", "Blocks", "█████"]].map(([v, name, ex]) => (
                <button key={v} type="button" role="radio" aria-checked={style === v} onClick={() => setStyle(v)}><b>{name}</b><small>{ex}</small></button>
              ))}
            </div>
            <div className="pss-actions">
              <button type="button" className="btn primary" disabled={reading || !clean} onClick={copyText}>{copied ? "Copied" : "Copy clean text"}</button>
              <Button variant="outline" disabled={reading || !clean} onClick={saveText}>Download .txt</Button>
              <p className="ui-sr-only" aria-live="polite">{copied ? "Clean text copied" : ""}</p>
            </div>
            <details className="pss-preview">
              <summary>Preview clean text</summary>
              <textarea readOnly value={clean} aria-label="Clean text" rows={10} />
            </details>
            <h3 className="pss-sub">Clean PDF</h3>
            <p className="hint">{SHARED_REDACT
              ? "Every page is turned into an image with the hidden details painted out, so the text is removed, not just covered. The pages can't be searched or selected."
              : "Every page is turned into an image with the hidden details painted out, so the text is removed, not just covered. The pages can't be searched or selected."}{" "}
              Each painted area covers the whole run of text around a detail, so a little more than the highlight may go. Links, comments, form fields and document details like title and author are removed.</p>
            <button type="button" className="btn primary" disabled={reading || !!exp?.busy} onClick={savePdf}>{exp?.busy ? "Making clean PDF…" : "Download clean PDF"}</button>
            {exp?.busy && <Progress label="Making the clean PDF" />}
            <div aria-live="polite">
              {exp?.done && (
                <p className="tk-alert ok"><Stamp /><span>Clean PDF downloaded.{exp.rasterised.length ? ` ${exp.rasterised.length === 1 ? "Page" : "Pages"} ${pageList(exp.rasterised)} ${exp.rasterised.length === 1 ? "was" : "were"} turned into an image.` : " No page needed changing."} Open it and check it before you share.</span></p>
              )}
              {exp?.error && <p className="tk-alert danger" role="alert"><span aria-hidden="true">✕</span><span>{exp.error}</span></p>}
            </div>
          </section>
        </div>

        <section className="pss-pages tp-land" aria-label="Page previews">
          {Array.from({ length: total }, (_, i) => (
            <PagePreview key={i} id={`${uid}-pg-${i}`} pdf={doc.pdf} index={i} page={pages[i]} matches={byPage.get(i)} kept={kept} toggle={toggle} />
          ))}
        </section>
      </div>
    </div>
  );
}

function Group({ g, kept, toggle, pages, show }) {
  const [limit, setLimit] = useState(STEP);
  const ids = g.list.map(idOf);
  const on = ids.filter((id) => !kept.has(id)).length;
  return (
    <details className="pss-group" open>
      <summary>
        <b>{g.label}</b>
        <span className={`vm-sev ${g.sev}`}>{SEV_LABEL[g.sev]}</span><span className="pss-n">{on} of {g.list.length} hidden</span>
      </summary>
      <div className="pss-gbtns">
        <button type="button" className="linkish" disabled={on === ids.length} onClick={() => toggle(ids, true)}>Hide all</button>
        <button type="button" className="linkish" disabled={!on} onClick={() => toggle(ids, false)}>Keep all</button>
      </div>
      <ul>
        {g.list.slice(0, limit).map((f) => {
          const id = idOf(f), hide = !kept.has(id);
          const src = annotAt(pages[f.page], f.start);
          const [a, m, b] = snippet(pages[f.page]?.text || "", f.start, f.end);
          return (
            <li key={id} className={`pss-item${hide ? "" : " is-kept"}`}>
              <button type="button" role="checkbox" aria-checked={hide} className={`pss-tog t-${tone(f)}`} onClick={() => toggle([id])}
                aria-label={`${g.label} on page ${f.page + 1}${src ? ` (${src.toLowerCase()})` : ""}: ${f.value}. ${hide ? "Hidden" : "Kept"}`}>
                {src && <span className="pss-src">{src}</span>}
                <span className="pss-ctx"><span>{a}</span><mark>{m}</mark><span>{b}</span></span>
                <span className="pss-state">{hide ? "Hidden" : "Kept"}</span>
              </button>
              <button type="button" className="pss-pg wb-btn" onClick={() => show(f.page)} aria-label={`Show page ${f.page + 1}`}>p.&nbsp;{f.page + 1}</button>
            </li>
          );
        })}
      </ul>
      {g.list.length > limit && <button type="button" className="linkish" onClick={() => setLimit((l) => l + STEP)}>Show {Math.min(STEP, g.list.length - limit)} more</button>}
    </details>
  );
}

/** One page: rendered only while near the screen (big PDFs stay light), with a box over every match. */
function PagePreview({ id, pdf, index, page, matches = [], kept, toggle }) {
  const ref = useRef(null);
  const canvas = useRef(null);
  const [dim, setDim] = useState(null); // W/H unrotated points, aw/ah as displayed
  const [near, setNear] = useState(false);

  useEffect(() => {
    let live = true;
    pdf.getPage(index + 1).then((p) => {
      if (!live) return;
      const [x0, y0, x1, y1] = p.view, rot = p.rotate || 0, W = x1 - x0, H = y1 - y0;
      setDim({ W, H, rot, aw: rot % 180 ? H : W, ah: rot % 180 ? W : H });
    }).catch(() => {});
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "800px 0px" });
    if (ref.current) io.observe(ref.current);
    return () => { live = false; io.disconnect(); };
  }, [pdf, index]);

  useEffect(() => {
    const c = canvas.current;
    if (!near || !c) return;
    let task = null, live = true;
    pdf.getPage(index + 1).then((p) => {
      if (!live) return;
      const vp = p.getViewport({ scale: 1.4 * Math.min(2, window.devicePixelRatio || 1) });
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      task = p.render({ canvas: c, canvasContext: ctx, viewport: vp });
      return task.promise;
    }).catch(() => {});
    return () => { live = false; task?.cancel(); c.width = c.height = 0; };
  }, [near, pdf, index]);

  const boxes = useMemo(() => {
    if (!page || !dim) return [];
    return matches.flatMap((f) => highlightRectsFor(page, f.start, f.end).map((r, k) => ({ f, k, ...placeRect(r, dim.W, dim.H, dim.rot) })));
  }, [page, dim, matches]);
  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  const n = matches.length, h = matches.filter((f) => !kept.has(idOf(f))).length;

  return (
    <figure ref={ref} className="pss-page" id={id} tabIndex={-1}>
      <div className="pss-sheet" style={{ aspectRatio: dim ? `${dim.aw} / ${dim.ah}` : "595 / 842" }}>
        <canvas ref={canvas} aria-hidden="true" />
        {boxes.map((b) => {
          const hide = !kept.has(idOf(b.f));
          return (
            <span key={`${idOf(b.f)}-${b.k}`} className={`pss-box${hide ? "" : " is-kept"}`} title={`${b.f.label}: ${hide ? "hidden, click to keep" : "kept, click to hide"}`}
              style={{ left: pct(b.l), top: pct(b.t), width: pct(b.w), height: pct(b.h) }} onClick={() => toggle([idOf(b.f)])} aria-hidden="true" />
          );
        })}
      </div>
      <figcaption>
        Page {index + 1}
        {page ? (isTextless(page) ? " · no text layer, not checked" : n ? ` · ${h} of ${nMatches(n)} hidden` : " · nothing found") : " · reading…"}
      </figcaption>
    </figure>
  );
}
