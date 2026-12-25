// Secret checker (Veilmend). Paste code or logs, or drop a text file; finds API keys, tokens and private keys.
// Privacy rules: everything stays in this tab (no storage, network, URL or console). The full secret is never put in
// the DOM, titles, aria labels or React state of the results: the worker returns only masked previews and a masked copy
// of the text for the line view. The original text lives in a ref, only to build the redacted copy on request.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Copy, Download, FileUp, OctagonAlert, Pencil, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "../../ui/Button.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { redactText } from "../../../lib/detect/index.js";
import { MAX_BYTES, SAMPLE, looksBinary, redactedName, summarise } from "./secretChecker.model.js";
import "../veilmend.css";
import "./secret-checker.css";
import { toolHref } from "../../../lib/toolHref.js";

const SEV_TEXT = { high: "High", medium: "Medium", low: "Low" };
const ROW = 24; // px, one line in the view
const LINE_LIMIT = 2000; // characters drawn per line; long minified lines show a window around the selected finding
const LIST_STEP = 200;
const mb = (n) => `${(n / 1024 / 1024).toFixed(n < 1024 * 1024 ? 2 : 1)} MB`;

let worker, reqId = 0;
function scanInWorker(text, onProgress) {
  worker ??= new Worker(new URL("./secretChecker.worker.js", import.meta.url), { type: "module" });
  const id = ++reqId;
  return new Promise((resolve, reject) => {
    const onMsg = ({ data }) => {
      if (data.id !== id) return;
      if (data.progress != null) return onProgress(data.progress);
      worker.removeEventListener("message", onMsg);
      if (data.error) reject(new Error("scan")); else resolve(data.result);
    };
    worker.addEventListener("message", onMsg);
    worker.postMessage({ id, text });
  });
}

function readText(file, onProgress) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

/** Shared Veilmend chip: shape icon (::before) + text, never colour alone. */
function SevBadge({ severity }) {
  const sev = SEV_TEXT[severity] ? severity : "medium";
  return <span className={`vm-sev ${sev}`}>{SEV_TEXT[sev]}</span>;
}

/** First finding whose display range ends after `pos` (findings are sorted and never overlap). */
function firstAfter(findings, pos) {
  let lo = 0, hi = findings.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (findings[mid].dEnd <= pos) lo = mid + 1; else hi = mid; }
  return lo;
}

/** Read-only, line-numbered, virtualised view of the masked text. */
export function LineView({ result, selected, onSelect, label }) {
  const { display, starts, lines, findings } = result;
  const ref = useRef(null);
  const v = useVirtualizer({ count: lines, getScrollElement: () => ref.current, estimateSize: () => ROW, overscan: 24, initialRect: { width: 900, height: 480 } });
  const sel = selected == null ? null : findings[selected];

  useEffect(() => {
    if (!sel) return;
    v.scrollToIndex(sel.line - 1, { align: "center" });
    const t = setTimeout(() => {
      const box = ref.current;
      if (!box) return;
      const r = box.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) box.scrollIntoView({ block: "nearest" }); // stacked layout on phones
      const mk = box.querySelector(".scx-mk.is-sel");
      if (mk) { // horizontal only: bring a mark on a long line into view, keeping the line start when it fits
        const gutter = box.querySelector(".scx-ln")?.offsetWidth || 0, left = mk.offsetLeft, right = left + mk.offsetWidth;
        if (right > box.scrollLeft + box.clientWidth || left < box.scrollLeft + gutter) box.scrollLeft = right <= box.clientWidth ? 0 : left - gutter - 24;
      }
    }, 60);
    return () => clearTimeout(t);
  }, [sel, v]);

  const renderLine = (i) => {
    const s = starts[i], e = i + 1 < lines ? starts[i + 1] - 1 : display.length;
    let ws = s, we = e;
    if (e - s > LINE_LIMIT) {
      const focus = sel && sel.dStart >= s && sel.dStart < e ? sel.dStart : s;
      ws = Math.max(s, focus - 200); we = Math.min(e, ws + LINE_LIMIT);
    }
    const parts = [];
    if (ws > s) parts.push(<span key="pre" className="scx-cut">… </span>);
    let pos = ws;
    for (let k = firstAfter(findings, ws); k < findings.length && findings[k].dStart < we; k++) {
      const f = findings[k];
      const a = Math.max(ws, f.dStart), b = Math.min(we, f.dEnd);
      if (a > pos) parts.push(display.slice(pos, a));
      parts.push(<mark key={k} className={`scx-mk sev-${f.severity}${k === selected ? " is-sel" : ""}`} onClick={() => onSelect(k)}>{display.slice(a, b)}</mark>);
      pos = b;
    }
    if (we > pos) parts.push(display.slice(pos, we));
    if (we < e) parts.push(<span key="post" className="scx-cut"> … (line continues)</span>);
    return parts;
  };

  return (
    <div ref={ref} className="scx-view" role="region" aria-label={label} tabIndex={0}>
      <div style={{ height: v.getTotalSize(), position: "relative", minWidth: "100%" }}>
        {v.getVirtualItems().map((r) => {
          const hit = sel && r.index + 1 >= sel.line && r.index + 1 <= sel.endLine;
          return (
            <div key={r.key} className={`scx-row${hit ? " is-hit" : ""}`} style={{ transform: `translateY(${r.start}px)` }}>
              <span className="scx-ln" aria-hidden="true">{r.index + 1}</span>
              <code>{renderLine(r.index)}</code>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Results: summary, findings list, line view, actions, next steps. Only ever receives masked data. */
export function Results({ result, source, onCopy, onDownload, copied, onAgain, onEdit, initialSelected = null, jwtDecoder = false }) {
  const uid = useId();
  const [selected, setSelected] = useState(initialSelected);
  const [shown, setShown] = useState(LIST_STEP);
  const { findings } = result;
  const c = useMemo(() => summarise(findings), [findings]);
  const sel = selected == null ? null : findings[selected];

  return (
    <div className="scx-results">
      <section className="scx-summary tk-card wb-panel lift" aria-labelledby={`${uid}-sum`}>
        <div>
          <Stamp />
          <h2 id={`${uid}-sum`}>{c.total ? `${c.total} possible secret${c.total === 1 ? "" : "s"} found` : "No keys or tokens found"}</h2>
          <p className="scx-src">{source.name ? `${source.name} · ` : "Pasted text · "}{result.lines.toLocaleString("en-GB")} line{result.lines === 1 ? "" : "s"}</p>
          {c.total > 0 && (
            <ul className="scx-counts" aria-label="By severity">
              {["high", "medium", "low"].map((s) => <li key={s}><SevBadge severity={s} /><b>{c[s]}</b></li>)}
            </ul>
          )}
        </div>
        <div className="scx-acts">
          {c.total > 0 && <Button variant="primary" onClick={onCopy}><Copy size={17} aria-hidden="true" />{copied ? "Copied" : "Copy redacted version"}</Button>}
          {c.total > 0 && <Button onClick={onDownload}><Download size={17} aria-hidden="true" />Download redacted file</Button>}
          {source.pasted && <Button variant="ghost" onClick={onEdit}><Pencil size={16} aria-hidden="true" />Edit text</Button>}
          <Button variant="ghost" onClick={onAgain}><RotateCcw size={16} aria-hidden="true" />Check something else</Button>
          <p className="ui-sr-only" aria-live="polite">{copied ? "Redacted version copied" : ""}</p>
        </div>
      </section>

      <p className="vm-review" role="note"><span><b>Check the result yourself.</b> Detection is never perfect: it can miss unusual keys and flag harmless strings. Secrets are shown masked, and the redacted copy replaces only what's listed here.</span></p>

      {c.total === 0 ? (
        <p className="scx-none wb-panel"><ShieldCheck size={20} aria-hidden="true" /><span>Nothing matched our key, token and private key patterns. That doesn't prove the text is clean, so read it through before you share it.</span></p>
      ) : (
        <div className="scx-grid">
          <section className="scx-list wb-panel" aria-labelledby={`${uid}-list`}>
            <h3 id={`${uid}-list`}>Findings <span>Select one to see it in context.</span></h3>
            <ol>
              {findings.slice(0, shown).map((f, k) => (
                <li key={f.id}>
                  <button type="button" className={`scx-item${k === selected ? " is-sel" : ""}`} aria-pressed={k === selected} onClick={() => setSelected(k)}>
                    <span className="scx-item-top"><SevBadge severity={f.severity} /><span className="scx-rule">{f.label}</span></span>
                    <span className="scx-item-bot"><span className="scx-pos"><span className="scx-rid">{f.rule}</span> · Line {f.line.toLocaleString("en-GB")}, col {f.column}</span><code className="scx-masked">{f.masked}</code></span>
                  </button>
                </li>
              ))}
            </ol>
            {findings.length > shown && <button type="button" className="tsx-link" onClick={() => setShown((n) => n + LIST_STEP)}>Show {Math.min(LIST_STEP, findings.length - shown)} more of {findings.length - shown}</button>}
          </section>
          <section className="scx-ctx wb-panel" aria-labelledby={`${uid}-ctx`}>
            <h3 id={`${uid}-ctx`}>Your text <span>Secrets masked, read-only</span></h3>
            <LineView result={result} selected={selected} onSelect={setSelected} label="Your text with secrets masked" />
            <p className="ui-sr-only" aria-live="polite">{sel ? `Line ${sel.line}: ${sel.label}, shown masked` : ""}</p>
          </section>
        </div>
      )}

      {c.total > 0 && (
        <section className="scx-next tk-card" aria-labelledby={`${uid}-next`}>
          <h3 id={`${uid}-next`}>What to do next</h3>
          <ol>
            <li><b>Rotate or revoke every real key listed.</b> Make a new one in the provider's dashboard and switch your app to it. Removing a key from a file doesn't un-leak it.</li>
            <li><b>Check your git history.</b> If the file was ever committed, the key is still in old commits and any clones or forks. Treat it as exposed.</li>
            {jwtDecoder && findings.some((f) => /jwt/i.test(f.rule)) && <li><b>Found a JSON Web Token?</b> The <a href={toolHref("/tools/privacy/jwt-decoder")}>JWT decoder</a> shows when it expires. Paste it only if you need to.</li>}
            <li><b>Look for other copies.</b> Logs, CI output, chat messages, tickets and screenshots often hold the same key.</li>
            <li><b>Keep secrets out of code.</b> Use environment variables or a secret manager, and add files like .env to .gitignore.</li>
          </ol>
        </section>
      )}
    </div>
  );
}

/** @param {{ jwtDecoder?: boolean }} p  jwtDecoder: that tool is live, so it can be linked to */
export default function SecretChecker({ jwtDecoder = false }) {
  const uid = useId();
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const textRef = useRef(""); // original text: only used to build the redacted copy
  const [stage, setStage] = useState("input");
  const [hasText, setHasText] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [source, setSource] = useState({});
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (stage === "input" && taRef.current && source.pasted) { taRef.current.value = textRef.current; setHasText(!!textRef.current); }
  }, [stage, source.pasted]);

  const run = async (text, src) => {
    textRef.current = text;
    setSource(src); setError(""); setStage("busy"); setPhase("Checking"); setProgress(src.pasted ? 0 : 0.3);
    try {
      const r = await scanInWorker(text, (p) => setProgress(src.pasted ? p : 0.3 + p * 0.7));
      setResult(r); setStage("results");
    } catch {
      setError("Something went wrong while checking. Try again, or split very large files."); setStage("input");
    }
  };

  const check = () => {
    const text = taRef.current?.value || "";
    if (!text.trim()) return;
    run(text, { pasted: true });
  };

  const openFile = async (file) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_BYTES) return setError(`That file is ${mb(file.size)}. The Secret checker reads text files up to 10 MB.`);
    if (looksBinary(new Uint8Array(await file.slice(0, 8192).arrayBuffer())))
      return setError("That looks like a binary file (an image, PDF, archive or program), not text. Drop a text file such as .env, .js, .py, .json, .yml, .log, .txt or .pem.");
    setStage("busy"); setPhase("Reading"); setProgress(0);
    try {
      const text = await readText(file, (p) => setProgress(p * 0.3));
      if (!text.length) { setStage("input"); return setError("That file is empty. Nothing to check."); }
      await run(text, { name: file.name });
    } catch {
      setStage("input"); setError("That file couldn't be read. Try opening it in a text editor and pasting it here.");
    }
  };

  const again = () => { textRef.current = ""; setResult(null); setSource({}); setHasText(false); setCopied(false); setStage("input"); };
  // Values are taken from the original text only here, on request, and never kept.
  const redacted = () => { const t = textRef.current; return redactText(t, result.findings.map((f) => ({ type: f.type, start: f.start, end: f.end, value: t.slice(f.start, f.end) })), { style: "placeholder" }); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(redacted()); setCopied(true); dispatchEvent(new CustomEvent("tool:copied")); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([redacted()], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: redactedName(source.name) });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    dispatchEvent(new CustomEvent("tool:done", { detail: { file: a.download } }));
  };

  const dropProps = {
    onDragOver: (e) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); setDrag(true); } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false); },
    onDrop: (e) => { e.preventDefault(); setDrag(false); if (stage !== "busy") { if (stage === "results") again(); openFile(e.dataTransfer.files[0]); } },
  };

  return (
    <div className={`scx vmx tk${drag ? " drag" : ""}`} {...dropProps}>
      <p className="scx-mem"><ShieldCheck size={18} aria-hidden="true" /><span><b>Your text is never stored or sent.</b> It's checked in this tab only. Refresh and it's gone.</span></p>

      {error && <p className="tk-alert danger" role="alert"><OctagonAlert size={18} aria-hidden="true" /><span><b>Can't check that.</b> {error}</span></p>}

      {stage === "input" && (
        <section className="scx-in tk-card wb-panel lift" aria-labelledby={`${uid}-in`}>
          <header className="tsx-ph">
            <h2 id={`${uid}-in`}>Paste code or logs</h2>
            {!hasText && <button type="button" className="tsx-link" onClick={() => { taRef.current.value = SAMPLE; setHasText(true); taRef.current.focus(); }}>Try an example</button>}
          </header>
          <label htmlFor="scx-text" className="ui-sr-only">Code or logs to check</label>
          <textarea id="scx-text" ref={taRef} spellCheck={false} autoComplete="off" autoCapitalize="off" wrap="off"
            placeholder={"Paste a .env file, config, code, stack trace or log output.\nOr drop a text file anywhere here."}
            onInput={(e) => setHasText(!!e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); check(); } }} />
          <div className="scx-in-acts">
            <Button variant="primary" disabled={!hasText} onClick={check}><ShieldCheck size={17} aria-hidden="true" />Check for secrets</Button>
            <Button onClick={() => fileRef.current?.click()}><FileUp size={17} aria-hidden="true" />Open a text file</Button>
            <input ref={fileRef} type="file" className="ui-sr-only" tabIndex={-1} aria-hidden="true"
              onChange={(e) => { openFile(e.target.files[0]); e.target.value = ""; }} />
            <span className="scx-hint">.env, .js, .py, .json, .yml, .log, .pem and other text files, up to 10 MB. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to check.</span>
          </div>
        </section>
      )}

      {stage === "busy" && (
        <section className="scx-busy tk-card" aria-live="polite">
          <p>{phase}{source.name ? ` ${source.name}` : ""}…</p>
          <Progress label={`${phase} for secrets`} value={progress * 100} />
        </section>
      )}

      {stage === "results" && result && (
        <Results jwtDecoder={jwtDecoder} result={result} source={source} copied={copied} onCopy={copy} onDownload={download} onAgain={again} onEdit={() => setStage("input")} />
      )}
    </div>
  );
}
