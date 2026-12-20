// Merge PDF: combine several PDFs into one, in the order you choose, optionally picking pages from each.
// Files are read in the browser and assembled by pdf-lib in a Web Worker (src/lib/pdf/engine). Nothing is uploaded.
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FilePlus, GripVertical, Trash2 } from "lucide-react";
import { DropStage, LiveRegion } from "./kit/Stage.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { Thumb } from "./kit/Thumb.jsx";
import { shownSize } from "./kit/pages.js";
import { moveItem, useSortable } from "./kit/useSortable.js";
import { fmtBytes, plural } from "../../../lib/pdf/engine/files.js";
import { parsePageList } from "../../../lib/pdf/pageRange.js";

const loadEngine = () => import("../../../lib/pdf/engine/client.js");

let seq = 0;

export default function MergePdf() {
  const [files, setFiles] = useState(/** @type {any[]} */ ([]));
  const [problems, setProblems] = useState(/** @type {string[]} */ ([]));
  const [outName, setOutName] = useState("merged.pdf");
  const [busy, setBusy] = useState(/** @type {null | { done: number, total: number }} */ (null));
  const [err, setErr] = useState("");
  const [say, setSay] = useState("");
  const listRef = useRef(null);
  const live = useRef(files);
  useEffect(() => { live.current = files; }, [files]);
  const queue = useRef(Promise.resolve());

  useEffect(() => () => live.current.forEach((f) => f.src?.dispose()), []);

  function add(list) {
    setProblems([]); setErr("");
    const items = list.map((file) => ({ id: ++seq, file, name: file.name, size: file.size, status: "loading", range: "" }));
    setFiles((fs) => [...fs, ...items]);
    // Load one file at a time, in order, so big batches don't fight over memory.
    for (const it of items) {
      queue.current = queue.current.then(async () => {
        const { loadSource, problemMessage } = await loadEngine();
        try {
          const src = await loadSource(it.file);
          if (!live.current.some((f) => f.id === it.id)) return src.dispose(); // removed while loading
          setFiles((fs) => fs.map((f) => (f.id === it.id ? { ...f, status: "ready", src } : f)));
        } catch (e) {
          setFiles((fs) => fs.filter((f) => f.id !== it.id));
          setProblems((p) => [...p, `${problemMessage(e, it.name)} It was skipped.`]);
        }
      });
    }
  }

  const { input, drag, pick } = usePdfInput({ onFiles: add, multiple: true });

  function move(from, to, how = "") {
    setFiles((fs) => {
      const next = moveItem(fs, from, to);
      const f = fs[from], pos = next.indexOf(f) + 1;
      if (next !== fs) setSay(`${f.name} ${how || "moved"} to position ${pos} of ${fs.length}.`);
      return next;
    });
  }
  function remove(id) {
    setFiles((fs) => {
      const f = fs.find((x) => x.id === id);
      f?.src?.dispose();
      if (f) setSay(`${f.name} removed.`);
      return fs.filter((x) => x.id !== id);
    });
  }
  const setRange = (id, range) => setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, range } : f)));

  const { drag: sorting, dragProps } = useSortable({ containerRef: listRef, axis: "y", onDrop: (from, to) => move(from, to) });

  const ready = files.filter((f) => f.status === "ready");
  const loading = files.length - ready.length;
  const plan = ready.map((f) => {
    const total = f.src.pages.length;
    const r = f.range.trim() ? parsePageList(f.range, total) : { pages: Array.from({ length: total }, (_, i) => i + 1) };
    return { f, ...r };
  });
  const bad = plan.find((p) => "error" in p);
  const pageCount = plan.reduce((n, p) => n + (p.pages?.length || 0), 0);
  const hasForm = ready.some((f) => f.src.hasForm), hasOutline = ready.some((f) => f.src.hasOutline);

  async function merge() {
    if (busy || bad || !pageCount) return;
    setErr("");
    setBusy({ done: 0, total: pageCount });
    try {
      const { buildPdfs, downloadBlob, pdfBlob, pdfFileName } = await loadEngine();
      const name = pdfFileName(outName, "merged.pdf");
      const specs = plan.flatMap((p) => p.pages.map((n) => ({ src: p.f.src.key, index: n - 1 })));
      const [bytes] = await buildPdfs([{ pages: specs, title: name.replace(/\.pdf$/i, "") }], setBusy);
      downloadBlob(pdfBlob(bytes), name);
      setSay(`Merged ${plural(pageCount, "page")} into ${name}.`);
    } catch (e) {
      setErr(`Couldn't merge: ${e?.message || e}`);
    } finally { setBusy(null); }
  }

  if (!files.length) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} error={problems.join(" ")}
          title="Drop your PDFs anywhere on this page" button="Choose PDFs" seam={["PDF + PDF", "ONE PDF"]}
          facts={[["Stays on your device.", "Nothing is uploaded."], ["Any order.", "Drag files or use Move up and Move down."], ["Pick pages.", "Use all of a file or just some pages."]]} />
      </div>
    );
  }

  return (
    <div className={`pk pk-merge${drag ? " drag" : ""}`}>
      {input}
      <LiveRegion text={say} />
      <div className="pk-bar">
        <p className="pk-stat"><b>{plural(files.length, "file")}</b> · {plural(pageCount, "page")}{loading ? ` · opening ${loading}…` : ""}</p>
        <button type="button" className="pk-btn" onClick={pick}><FilePlus size={18} aria-hidden="true" /> Add PDFs</button>
      </div>

      {problems.length > 0 && <div className="pk-alert warn" role="alert">{problems.map((p) => <p key={p}>{p}</p>)}</div>}

      <ol className="pk-files" ref={listRef} aria-label="Files to merge, in order">
        {files.map((f, i) => {
          const r = plan.find((p) => p.f === f);
          const first = f.src ? shownSize(f.src.pages[0]) : { w: 595, h: 842 };
          const cls = ["pk-file", sorting?.from === i && "dragging", sorting && sorting.over === i && "drop-before", sorting && i === files.length - 1 && sorting.over === files.length && "drop-after"].filter(Boolean).join(" ");
          return (
            <li key={f.id} className={cls} data-sort-index={i} {...dragProps(i)}>
              <button type="button" className="pk-grip" aria-label={`Drag to reorder ${f.name}`} title="Drag to reorder" {...dragProps(i, true)} tabIndex={-1}>
                <GripVertical size={20} aria-hidden="true" />
              </button>
              <span className="pk-fthumb">
                {f.src ? <Thumb thumbs={f.src.thumbs} index={0} w={first.w} h={first.h} width={96} eager alt="" /> : <span className="pk-thumb loading" style={{ aspectRatio: "595 / 842" }} />}
              </span>
              <div className="pk-fmain">
                <p className="pk-fname" title={f.name}><span className="pk-num">{i + 1}.</span> {f.name}</p>
                <p className="pk-fmeta">{f.src ? `${plural(f.src.pages.length, "page")} · ${fmtBytes(f.size)}` : "Opening…"}</p>
                {f.src && (
                  <label className="pk-range">
                    <span>Pages</span>
                    <input type="text" inputMode="numeric" value={f.range} placeholder={`All (1-${f.src.pages.length})`} aria-invalid={!!r?.error}
                      aria-label={`Pages to use from ${f.name}, for example 1-3, 7. Leave empty for all.`} onChange={(e) => setRange(f.id, e.target.value)} />
                  </label>
                )}
                {r?.error && <p className="pk-rerr" role="alert">{r.error}</p>}
              </div>
              <div className="pk-factions">
                <button type="button" className="pk-icon" disabled={i === 0} onClick={() => move(i, i - 1, "moved up")} aria-label={`Move ${f.name} up`} title="Move up"><ArrowUp size={18} aria-hidden="true" /></button>
                <button type="button" className="pk-icon" disabled={i === files.length - 1} onClick={() => move(i, i + 2, "moved down")} aria-label={`Move ${f.name} down`} title="Move down"><ArrowDown size={18} aria-hidden="true" /></button>
                <button type="button" className="pk-icon danger" onClick={() => remove(f.id)} aria-label={`Remove ${f.name}`} title="Remove"><Trash2 size={18} aria-hidden="true" /></button>
              </div>
            </li>
          );
        })}
      </ol>
      {sorting && <div className="pk-ghost" style={{ left: sorting.x, top: sorting.y }} aria-hidden="true">{files[sorting.from]?.name}</div>}

      <button type="button" className={`pk-add${drag ? " hot" : ""}`} onClick={pick}>
        <strong>{drag ? "Drop to add these PDFs" : "Add more PDFs"}</strong>
        <small>Click, or drop files anywhere on the page</small>
      </button>

      <div className="pk-out">
        <label className="pk-field">
          <span>File name</span>
          <input type="text" value={outName} onChange={(e) => setOutName(e.target.value)} onBlur={() => !outName.trim() && setOutName("merged.pdf")} />
        </label>
        <button type="button" className="btn primary pk-go" onClick={merge} disabled={!!busy || !!bad || !pageCount || loading > 0}>
          {busy ? `Merging… ${Math.round((busy.done / Math.max(1, busy.total)) * 100)}%` : `Merge ${plural(ready.length, "file")} and download`}
        </button>
      </div>
      {busy && <div className="pk-meter" role="progressbar" aria-label="Merging" aria-valuenow={busy.done} aria-valuemax={busy.total}><i style={{ width: `${(busy.done / Math.max(1, busy.total)) * 100}%` }} /></div>}
      {bad && <p className="pk-hint warn">Fix the page range for “{bad.f.name}” first.</p>}
      {err && <p className="pk-alert danger" role="alert">{err}</p>}

      <p className="pk-note">
        Pages are copied exactly as they are: text stays selectable, links to websites keep working and form fields stay fillable.
        {" "}Bookmarks and links that jump to another page aren't carried across.
        {hasOutline && " One or more of your files has bookmarks, so the merged PDF won't have them."}
        {hasForm && " If two files use the same form field names, those fields may fill in together."}
      </p>
    </div>
  );
}
