// Split PDF: extract pages into a new PDF, or split into several PDFs by ranges, every N pages or single pages.
// Assembled by pdf-lib in a Web Worker (src/lib/pdf/engine). Several files download as one ZIP. Nothing is uploaded.
import { useEffect, useMemo, useRef, useState } from "react";
import { DropStage, LiveRegion } from "./kit/Stage.jsx";
import { Progress, Saved } from "../Progress.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { Thumb } from "./kit/Thumb.jsx";
import { shownSize } from "./kit/pages.js";
import { chunkPages, formatRange, pagesLabel, parseRange, parseRangeGroups } from "../../../lib/pdf/pageRange.js";
import { plural } from "../../../lib/pdf/engine/files.js";

const loadEngine = () => import("../../../lib/pdf/engine/client.js");
const loadZip = () => import("../../../lib/zip.js");

const MODES = [
  ["extract", "Extract pages", "Pick pages, get one PDF"],
  ["ranges", "Split by ranges", "One PDF per range"],
  ["every", "Every N pages", "Equal chunks"],
  ["single", "Single pages", "One PDF per page"],
];

export default function SplitPdf() {
  const [src, setSrc] = useState(/** @type {any} */ (null));
  const [opening, setOpening] = useState(/** @type {string | null} */ (null));
  const [error, setError] = useState("");

  useEffect(() => () => src?.dispose(), [src]);

  async function open([file]) {
    if (!file) return;
    setError(""); setOpening(`Opening ${file.name}`);
    const { loadSource, problemMessage } = await loadEngine();
    try { setSrc(await loadSource(file)); }
    catch (e) { setError(problemMessage(e, file.name)); }
    finally { setOpening(null); }
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });

  if (!src) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={opening} error={error}
          title="Drop a PDF anywhere on this page" button="Choose a PDF" seam={["ONE PDF", "MANY"]}
          facts={[["Four ways to split.", "Pick pages, ranges, every N pages or single pages."], ["Clear names.", "Several files come as one ZIP."]]} />
      </div>
    );
  }
  return <Workspace key={src.key} src={src} input={input} drag={drag} pick={pick} error={error} opening={opening} />;
}

function Workspace({ src, input, drag, pick, error, opening }) {
  const total = src.pages.length;
  const [mode, setMode] = useState("extract");
  const [sel, setSel] = useState(() => new Set(/** @type {number[]} */ ([])));
  const [selText, setSelText] = useState(/** @type {string | null} */ (null));
  const [ranges, setRanges] = useState(total > 1 ? `1-${Math.ceil(total / 2)}, ${Math.ceil(total / 2) + 1}-${total}` : "1");
  const [every, setEvery] = useState(String(Math.min(2, total)));
  const [busy, setBusy] = useState(/** @type {null | { done: number, total: number }} */ (null));
  const [err, setErr] = useState("");
  const [say, setSay] = useState("");
  const anchor = useRef(0);

  const picked = [...sel].sort((a, b) => a - b);
  const selShown = selText ?? formatRange(picked);
  const selErr = selText != null ? ("error" in parseRange(selText, total) ? /** @type {any} */ (parseRange(selText, total)).error : "") : "";

  const pickedKey = picked.join(",");
  /** @type {{ outputs: number[][], error?: string }} */
  const plan = useMemo(() => {
    const picked = pickedKey ? pickedKey.split(",").map(Number) : [];
    if (mode === "extract") return { outputs: picked.length ? [picked] : [], error: selErr || undefined };
    if (mode === "ranges") {
      const r = parseRangeGroups(ranges, total);
      if ("error" in r) return { outputs: [], error: r.error };
      return { outputs: r.groups.map((g) => g.pages) };
    }
    if (mode === "every") {
      const n = Number(every);
      if (!Number.isInteger(n) || n < 1) return { outputs: [], error: "Enter a whole number of pages, like 2." };
      return { outputs: chunkPages(total, n) };
    }
    return { outputs: chunkPages(total, 1) };
  }, [mode, pickedKey, selErr, ranges, every, total]);

  // Which output each page lands in (for the badges on the grid).
  const groupOf = useMemo(() => {
    const m = new Map();
    plan.outputs.forEach((pages, g) => pages.forEach((p) => { if (!m.has(p)) m.set(p, g + 1); }));
    return m;
  }, [plan]);

  const names = plan.outputs.map((pages) => `${src.base}_${pagesLabel(pages)}.pdf`);
  // Same name twice (e.g. "1-3, 1-3"): number the repeats so the ZIP doesn't overwrite.
  const unique = names.map((n, i) => (names.indexOf(n) === i ? n : n.replace(/\.pdf$/, `_${i + 1}.pdf`)));

  function setPages(next) { setSel(new Set(next)); setSelText(null); }
  function onSelText(v) {
    setSelText(v);
    const r = parseRange(v, total);
    if (!("error" in r)) setSel(new Set(r.pages));
  }
  function toggle(n, e) {
    const s = new Set(sel);
    if (e?.shiftKey && anchor.current) {
      const [a, b] = [Math.min(anchor.current, n), Math.max(anchor.current, n)];
      for (let i = a; i <= b; i++) s.add(i);
    } else if (s.has(n)) s.delete(n); else s.add(n);
    anchor.current = n;
    setPages(s);
  }

  async function run() {
    if (busy || plan.error || !plan.outputs.length) return;
    setErr("");
    setBusy({ done: 0, total: plan.outputs.reduce((n, o) => n + o.length, 0) });
    try {
      const { buildPdfs, downloadBlob, pdfBlob } = await loadEngine();
      const outputs = plan.outputs.map((pages) => ({ pages: pages.map((n) => ({ src: src.key, index: n - 1 })) }));
      const bytes = await buildPdfs(outputs, setBusy);
      if (bytes.length === 1) downloadBlob(pdfBlob(bytes[0]), unique[0]);
      else {
        const { makeZip } = await loadZip();
        downloadBlob(await makeZip(bytes.map((b, i) => ({ name: unique[i], blob: pdfBlob(b) }))), `${src.base}_split.zip`);
      }
      setSay(bytes.length === 1 ? `Saved ${unique[0]}.` : `Saved ${bytes.length} PDFs in ${src.base}_split.zip.`);
    } catch (e) {
      setErr(`Couldn't split: ${e?.message || e}`);
    } finally { setBusy(null); }
  }

  const count = plan.outputs.length;
  const label = count === 1 ? "Download PDF" : count > 1 ? `Download ${count} PDFs (ZIP)` : mode === "extract" ? "Pick some pages first" : "Download";

  return (
    <div className={`pk pk-split${drag ? " drag" : ""}`}>
      {input}
      <LiveRegion text={say} />
      <div className="pk-bar wb-bar">
        <p className="pk-stat"><b title={src.name}>{src.name}</b> · {plural(total, "page")}</p>
        <button type="button" className="wb-btn pk-btn" onClick={pick}>{opening ? "Opening…" : "Open another PDF"}</button>
      </div>
      {error && <p className="pk-alert danger" role="alert">{error}</p>}

      <div className="pk-panel wb-panel lift">
        <div className="pk-modes wb-seg" role="radiogroup" aria-label="How to split">
          {MODES.map(([id, name, hint]) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? "on" : ""} onClick={() => setMode(id)}>
              <b>{name}</b><small>{hint}</small>
            </button>
          ))}
        </div>

        <div className="pk-opts">
          {mode === "extract" && (
            <label className="pk-field">
              <span>Pages to extract</span>
              <input type="text" value={selShown} placeholder="e.g. 1-3, 7, or tap pages below" aria-invalid={!!selErr} onChange={(e) => onSelText(e.target.value)} onBlur={() => !selErr && setSelText(null)} />
              <span className="pk-row">
                <button type="button" className="wb-btn pk-link" onClick={() => setPages(Array.from({ length: total }, (_, i) => i + 1))}>Select all</button>
                <button type="button" className="wb-btn pk-link" disabled={!picked.length} onClick={() => setPages([])}>Clear</button>
              </span>
            </label>
          )}
          {mode === "ranges" && (
            <label className="pk-field">
              <span>Ranges, one PDF each</span>
              <input type="text" value={ranges} placeholder="e.g. 1-3, 4-8, 9-12" aria-invalid={!!plan.error} onChange={(e) => setRanges(e.target.value)} />
            </label>
          )}
          {mode === "every" && (
            <label className="pk-field small">
              <span>Pages per PDF</span>
              <input type="number" min="1" max={total} inputMode="numeric" value={every} aria-invalid={!!plan.error} onChange={(e) => setEvery(e.target.value)} />
            </label>
          )}
          {mode === "single" && <p className="pk-hint">Every page becomes its own PDF ({plural(total, "file")}).</p>}
          {plan.error && <p className="pk-rerr" role="alert">{plan.error}</p>}
        </div>

        {count > 0 && (
          <details className="pk-outlist" open={count <= 6}>
            <summary>{count === 1 ? "You'll get 1 PDF" : `You'll get ${count} PDFs in a ZIP`}</summary>
            <ol>{unique.slice(0, 50).map((n, i) => <li key={n}><code>{n}</code> <span>{plural(plan.outputs[i].length, "page")}</span></li>)}</ol>
            {count > 50 && <p className="pk-hint">…and {count - 50} more.</p>}
          </details>
        )}

        <div className="pk-out">
          <button type="button" className="btn primary pk-go" onClick={run} disabled={!!busy || !!plan.error || !count}>
            {busy ? `Splitting… ${Math.round((busy.done / Math.max(1, busy.total)) * 100)}%` : label}
          </button>
        </div>
        {busy && <Progress label="Splitting" value={(busy.done / Math.max(1, busy.total)) * 100} />}
        <Saved busy={busy} />
        {err && <p className="pk-alert danger" role="alert">{err}</p>}
      </div>

      <ul className={`pk-grid${mode === "extract" ? " picking" : ""}`} aria-label={mode === "extract" ? "Pages, tap to pick" : "Pages"}>
        {src.pages.map((p, i) => {
          const n = i + 1, s = shownSize(p), g = groupOf.get(n), on = mode === "extract" ? sel.has(n) : !!g;
          const body = (
            <>
              <Thumb thumbs={src.thumbs} index={i} w={s.w} h={s.h} width={150} alt="" />
              <span className="pk-pno">{n}</span>
              {mode !== "extract" && g && <span className="pk-badge" aria-hidden="true">{g}</span>}
            </>
          );
          return (
            <li key={i} className={`pk-page wb-tile${on ? " on" : ""}`}>
              {mode === "extract"
                ? <button type="button" className="pk-pbtn" aria-pressed={on} aria-label={`Page ${n}`} onClick={(e) => toggle(n, e)}>{body}</button>
                : <div className="pk-pbtn" role="img" aria-label={g ? `Page ${n}, goes in PDF ${g}` : `Page ${n}, not included`}>{body}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
