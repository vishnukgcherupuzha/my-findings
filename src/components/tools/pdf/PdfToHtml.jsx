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
      setState({ status: "done", ...res, name: file.name, size: file.size, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      if (e instanceof PasswordException || e?.name === "PasswordException") {
        const pw = window.prompt(password ? "Wrong password. Try again:" : "This PDF is password protected. Password:");
        if (pw) return handle(file, pw);
        return setState({ status: "error", msg: "Password required." });
      }
      setState({ status: "error", msg: `Could not convert: ${e?.message || e}` });
    }
  }

  useEffect(() => { handleRef.current = handle; });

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
  if (done) return <Workspace state={state} drag={drag} picker={picker} onAnother={() => inputRef.current?.click()} onDownload={download} onOpen={openInTab} />;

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

// Injected only into the on-page preview (never into the downloaded file): lets the sidebar
// jump to pages / zoom, and reports which page is in view.
const BRIDGE = `<style>html,body{background:transparent!important}body{padding:76px 0 32px!important}.pg{width:min(calc(100% - 48px),calc(var(--w)*var(--z,1)*1px))!important;margin-bottom:24px!important;border-radius:4px;box-shadow:0 2px 4px rgba(40,44,28,.08),0 18px 40px -16px rgba(40,44,28,.35)!important}</style>
<script>(function(){var R=document.documentElement,P=function(){return [].slice.call(document.querySelectorAll('.pg'))},cur=0,z=1;
function rescale(){dispatchEvent(new Event('resize'))}
function setZoom(m){var ps=P();if(!ps.length)return;var w=parseFloat(ps[0].style.getPropertyValue('--w')),h=parseFloat(ps[0].style.getPropertyValue('--h'));
 if(m==='page')z=Math.max(.1,(innerHeight-108)/h*(1));else if(m==='width')z=99;else z=Math.min(4,Math.max(.25,m));
 R.style.setProperty('--z',z);rescale();var p=ps[cur];p&&scrollTo({top:p.offsetTop-76});report()}
function eff(){var p=P()[0];return p?p.clientWidth/parseFloat(p.style.getPropertyValue('--w')):1}
function report(){var ps=P(),mid=innerHeight/3,best=0;ps.forEach(function(p,i){if(p.getBoundingClientRect().top<=mid)best=i});cur=best;parent.postMessage({p2h:1,page:best+1,zoom:eff()},'*')}
addEventListener('scroll',function(){requestAnimationFrame(report)},{passive:true});addEventListener('resize',function(){setTimeout(report,0)});
addEventListener('message',function(e){var d=e.data||{};if(d.p2h!==1)return;if(d.goto){var p=P()[d.goto-1];if(p){cur=d.goto-1;scrollTo({top:p.offsetTop-76,behavior:d.smooth?'smooth':'auto'})}}if(d.zoom!=null)setZoom(d.zoom)});
addEventListener('keydown',function(e){parent.postMessage({p2h:1,key:e.key,meta:e.metaKey||e.ctrlKey},'*')});
setTimeout(report,50)})()</script>`;

const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Workspace({ state, drag, picker, onAnother, onDownload, onOpen }) {
  const frame = useRef(null);
  const thumbsRef = useRef(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);
  const srcDoc = useState(() => state.html.replace("</body>", BRIDGE + "</body>"))[0];
  const send = (msg) => frame.current?.contentWindow?.postMessage({ p2h: 1, ...msg }, "*");
  const go = (n, smooth = true) => { const t = Math.min(state.pages, Math.max(1, n)); setPage(t); send({ goto: t, smooth }); };
  const zoomBy = (f) => send({ zoom: Math.round(zoom * f * 100) / 100 });

  useEffect(() => {
    const onMsg = (e) => {
      if (e.source !== frame.current?.contentWindow || e.data?.p2h !== 1) return;
      if (e.data.page) { setPage(e.data.page); setZoom(e.data.zoom); }
      if (e.data.key) onKey({ key: e.data.key, metaKey: e.data.meta, preventDefault() {} });
    };
    const onKey = (e) => {
      if (e.target?.closest?.("input,textarea,button")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); onDownload(); }
      else if (mod && (e.key === "=" || e.key === "+")) { e.preventDefault(); zoomBy(1.2); }
      else if (mod && e.key === "-") { e.preventDefault(); zoomBy(1 / 1.2); }
      else if (!mod && (e.key === "ArrowRight" || e.key === "j")) go(page + 1);
      else if (!mod && (e.key === "ArrowLeft" || e.key === "k")) go(page - 1);
    };
    addEventListener("message", onMsg); addEventListener("keydown", onKey);
    return () => { removeEventListener("message", onMsg); removeEventListener("keydown", onKey); };
  });

  // Keep the active thumbnail in view.
  // Scroll only the thumbnail rail (scrollIntoView would also scroll the outer page).
  useEffect(() => {
    const rail = thumbsRef.current, el = rail?.querySelector(`[data-n="${page}"]`);
    if (!el) return;
    const r = rail.getBoundingClientRect(), e = el.getBoundingClientRect();
    if (e.top < r.top) rail.scrollTop += e.top - r.top - 8; else if (e.bottom > r.bottom) rail.scrollTop += e.bottom - r.bottom + 8;
    if (e.left < r.left) rail.scrollLeft += e.left - r.left - 8; else if (e.right > r.right) rail.scrollLeft += e.right - r.right + 8;
  }, [page]);

  async function copyHtml() {
    try { await navigator.clipboard.writeText(state.html); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ }
  }

  const base = state.name.replace(/\.pdf$/i, "");
  return (
    <div className={`p2h done ws${drag ? " drag" : ""}`}>
      {picker}
      <aside className="side">
        <div className="side-head">
          <a className="label crumb" href="/tools">Tools / PDF to HTML</a>
          <h1 title={state.name}>{state.title || base}</h1>
          <p className="meta">{state.pages} {state.pages === 1 ? "page" : "pages"}, {fmtSize(state.size)}, ready in {(state.ms / 1000).toFixed(1)}s</p>
        </div>

        <div className="get">
          <button type="button" className="btn primary dl" onClick={onDownload}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>Download HTML<small>{base}.html</small></span>
          </button>
          <div className="row">
            <button type="button" className="ghost" onClick={onOpen}>Open in new tab</button>
            <button type="button" className="ghost" onClick={copyHtml} aria-live="polite">{copied ? "Copied" : "Copy HTML"}</button>
          </div>
        </div>

        {state.warnings.length > 0 && (
          <p className="warn">{state.warnings.length === 1 ? state.warnings[0] : `${state.warnings.length} pages have no selectable text (likely scanned images).`}</p>
        )}

        <nav className="thumbs" ref={thumbsRef} aria-label="Pages">
          {state.thumbs.map((src, i) => (
            <button type="button" key={i} data-n={i + 1} className={page === i + 1 ? "on" : ""} aria-current={page === i + 1 ? "page" : undefined} onClick={() => go(i + 1)}>
              <img src={src} alt="" loading="lazy" />
              <span>{i + 1}</span>
            </button>
          ))}
        </nav>

        <button type="button" className={`another${drag ? " hot" : ""}`} onClick={onAnother}>
          <strong>{drag ? "Drop to convert this PDF" : "Convert another PDF"}</strong>
          <small>Click or drop a file anywhere</small>
        </button>
      </aside>

      <section className="viewer" aria-label="Converted page preview">
        <div className="vbar">
          <div className="pager">
            <button type="button" className="icon" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">‹</button>
            <label>
              <span className="sr">Page</span>
              <input type="number" min="1" max={state.pages} value={page} onChange={(e) => e.target.value && go(+e.target.value, false)} />
            </label>
            <span className="of">of {state.pages}</span>
            <button type="button" className="icon" onClick={() => go(page + 1)} disabled={page >= state.pages} aria-label="Next page">›</button>
          </div>
          <div className="zoom">
            <button type="button" className="icon" onClick={() => zoomBy(1 / 1.2)} aria-label="Zoom out">−</button>
            <span className="pct">{Math.round(zoom * 100)}%</span>
            <button type="button" className="icon" onClick={() => zoomBy(1.2)} aria-label="Zoom in">+</button>
            <span className="sep" />
            <button type="button" className="fit" onClick={() => send({ zoom: "page" })}>Fit page</button>
            <button type="button" className="fit" onClick={() => send({ zoom: "width" })}>Fit width</button>
          </div>
        </div>
        <iframe ref={frame} className="out" title="Converted HTML" srcDoc={srcDoc} sandbox="allow-scripts allow-popups" />
      </section>
    </div>
  );
}
