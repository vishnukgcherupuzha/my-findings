// Organise PDF: reorder, rotate, delete, duplicate and insert pages, with undo/redo.
// Every change is a list edit; the PDF is only built (by pdf-lib in a Web Worker) when you download.
// Rotation is lossless: it sets the page's /Rotate value, pages are never turned into images.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, FilePlus, GripVertical, Redo2, RotateCcw, RotateCw, Square, Trash2, Undo2, X, ZoomIn } from "lucide-react";
import { DropStage, LiveRegion } from "./kit/Stage.jsx";
import { Progress, Saved } from "../Progress.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { Thumb } from "./kit/Thumb.jsx";
import { shownSize } from "./kit/pages.js";
import { moveMany, useSortable } from "./kit/useSortable.js";
import { plural } from "../../../lib/pdf/engine/files.js";

const loadEngine = () => import("../../../lib/pdf/engine/client.js");
const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";

let idSeq = 0;
const newId = () => `p${++idSeq}`;
/** @typedef {{ id: string, src: string | null, index: number, w: number, h: number, rot: number, blank?: boolean }} Item */

/** Items for every page of a source. @returns {Item[]} */
const itemsFor = (src) => src.pages.map((p, i) => ({ id: newId(), src: src.key, index: i, ...shownSize(p), rot: 0 }));

/** @param {{ pages: Item[], past: Item[][], future: Item[][] }} s @param {any} a */
function reducer(s, a) {
  if (a.type === "reset") return { pages: a.pages, past: [], future: [] };
  if (a.type === "undo") return s.past.length ? { pages: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.pages, ...s.future] } : s;
  if (a.type === "redo") return s.future.length ? { pages: s.future[0], past: [...s.past, s.pages], future: s.future.slice(1) } : s;
  if (a.type === "set") return a.pages === s.pages ? s : { pages: a.pages, past: [...s.past, s.pages].slice(-100), future: [] };
  return s;
}

/** @param {{ title?: string, seam?: [string, string] }} props  Drop-screen copy for the Rotate and Delete pages, which reuse this tool. */
export default function OrganisePdf({ title = "Drop a PDF anywhere on this page", seam = ["MESSY", "SORTED"] }) {
  const [sources, setSources] = useState(() => new Map());
  const [opening, setOpening] = useState(/** @type {string | null} */ (null));
  const [error, setError] = useState("");
  const [state, dispatch] = useReducer(reducer, { pages: [], past: [], future: [] });
  const live = useRef(sources);
  useEffect(() => { live.current = sources; }, [sources]);
  useEffect(() => () => live.current.forEach((s) => s.dispose()), []);

  async function open([file]) {
    if (!file) return;
    setError(""); setOpening(`Opening ${file.name}`);
    const { loadSource, problemMessage } = await loadEngine();
    try {
      const src = await loadSource(file);
      live.current.forEach((s) => s.dispose());
      setSources(new Map([[src.key, src]]));
      dispatch({ type: "reset", pages: itemsFor(src) });
    } catch (e) { setError(problemMessage(e, file.name)); }
    finally { setOpening(null); }
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });

  if (!sources.size) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={opening} error={error}
          title={title} button="Choose a PDF" seam={seam}
          facts={[["Rotate without loss.", "Pages are never turned into images."], ["Undo anything.", `${MOD}+Z to undo, Shift+${MOD}+Z to redo.`]]} />
      </div>
    );
  }
  const first = [...sources.values()][0];
  return <Workspace key={first.key} first={first} sources={sources} setSources={setSources} state={state} dispatch={dispatch}
    input={input} drag={drag} pick={pick} opening={opening} error={error} />;
}

function Workspace({ first, sources, setSources, state, dispatch, input, drag, pick, opening, error }) {
  const pages = state.pages;
  const [sel, setSel] = useState(() => new Set(/** @type {string[]} */ ([])));
  const [focusId, setFocusId] = useState(/** @type {string | null} */ (null));
  const [preview, setPreview] = useState(/** @type {string | null} */ (null));
  const [insertAt, setInsertAt] = useState(/** @type {number | null} */ (null));
  const [busy, setBusy] = useState(/** @type {null | { done: number, total: number }} */ (null));
  const [err, setErr] = useState("");
  const [say, setSay] = useState("");
  const gridRef = useRef(/** @type {HTMLUListElement | null} */ (null));
  const anchor = useRef(/** @type {string | null} */ (null));
  const addRef = useRef(/** @type {HTMLInputElement | null} */ (null));

  const set = useCallback((next, msg) => { dispatch({ type: "set", pages: next }); if (msg) setSay(msg); }, [dispatch]);
  const indexOf = (id) => pages.findIndex((p) => p.id === id);
  const posLabel = (id) => indexOf(id) + 1;
  const selected = pages.filter((p) => sel.has(p.id));
  const targets = (id) => (id && !sel.has(id) ? [id] : selected.map((p) => p.id));

  // ----- edits -----
  function rotate(ids, deg) {
    const s = new Set(ids);
    set(pages.map((p) => (s.has(p.id) ? { ...p, rot: (((p.rot + deg) % 360) + 360) % 360 } : p)),
      `${ids.length === 1 ? `Page ${posLabel(ids[0])}` : plural(ids.length, "page")} rotated ${deg > 0 ? "right" : "left"}.`);
  }
  function remove(ids) {
    const s = new Set(ids);
    const at = Math.min(...ids.map(indexOf));
    const next = pages.filter((p) => !s.has(p.id));
    set(next, `${ids.length === 1 ? `Page ${posLabel(ids[0])}` : plural(ids.length, "page")} deleted. ${MOD}+Z to undo.`);
    const f = next[Math.min(at, next.length - 1)];
    if (f) focusLater(f.id);
  }
  function duplicate(ids) {
    const s = new Set(ids), next = [];
    for (const p of pages) { next.push(p); if (s.has(p.id)) next.push({ ...p, id: newId() }); }
    set(next, `${plural(ids.length, "page")} duplicated.`);
  }
  function moveTo(ids, to, msg) {
    const s = new Set(ids);
    const next = moveMany(pages, (p) => s.has(p.id), to);
    if (next.every((p, i) => p === pages[i])) return;
    set(next, msg || `${ids.length === 1 ? "Page" : plural(ids.length, "page")} moved to position ${next.findIndex((p) => s.has(p.id)) + 1}.`);
    focusLater(ids[0]);
  }
  function nudge(ids, dir) {
    const idx = ids.map(indexOf).sort((a, b) => a - b);
    const to = dir < 0 ? Math.max(0, idx[0] - 1) : Math.min(pages.length, idx[idx.length - 1] + 2);
    moveTo(ids, to);
  }
  const autoInsert = selected.length ? indexOf(selected[selected.length - 1].id) + 1 : pages.length;
  const at = insertAt == null ? autoInsert : Math.min(insertAt, pages.length);
  function insertBlank() {
    const near = pages[at - 1] || pages[at];
    const size = near ? (near.rot % 180 ? { w: near.h, h: near.w } : { w: near.w, h: near.h }) : { w: 595.28, h: 841.89 };
    const blank = { id: newId(), src: null, index: 0, ...size, rot: 0, blank: true };
    set([...pages.slice(0, at), blank, ...pages.slice(at)], `Blank page added at position ${at + 1}.`);
    setInsertAt(null);
  }
  async function insertPdf(file) {
    if (!file) return;
    setErr("");
    const { loadSource, problemMessage } = await loadEngine();
    try {
      const src = await loadSource(file);
      setSources((m) => new Map(m).set(src.key, src));
      const items = itemsFor(src);
      set([...pages.slice(0, at), ...items, ...pages.slice(at)], `${plural(items.length, "page")} from ${file.name} added at position ${at + 1}.`);
      setSel(new Set(items.map((p) => p.id)));
      setInsertAt(null);
    } catch (e) { setErr(problemMessage(e, file.name)); }
  }

  // ----- selection and focus -----
  function select(id, e) {
    const s = new Set(sel);
    if (e.shiftKey && anchor.current && indexOf(anchor.current) >= 0) {
      const [a, b] = [indexOf(anchor.current), indexOf(id)].sort((x, y) => x - y);
      if (!(e.ctrlKey || e.metaKey)) s.clear();
      for (let i = a; i <= b; i++) s.add(pages[i].id);
    } else {
      if (s.has(id)) s.delete(id); else s.add(id);
      anchor.current = id;
    }
    setSel(s);
  }
  function focusLater(id) {
    setFocusId(id);
    requestAnimationFrame(() => gridRef.current?.querySelector(`[data-id="${id}"] .pk-pbtn`)?.focus());
  }
  function columns() {
    const items = gridRef.current?.querySelectorAll(".pk-page");
    if (!items?.length) return 1;
    const top = /** @type {HTMLElement} */ (items[0]).offsetTop;
    let n = 0;
    for (const el of items) { if (/** @type {HTMLElement} */ (el).offsetTop !== top) break; n++; }
    return Math.max(1, n);
  }
  function onCardKey(e, id) {
    const i = indexOf(id), cols = columns();
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (step && e.altKey) { e.preventDefault(); nudge(targets(id), step < 0 ? -1 : 1); return; }
    if (step) {
      e.preventDefault();
      const j = Math.max(0, Math.min(pages.length - 1, i + step));
      if (e.shiftKey) { const s = new Set(sel); s.add(id); s.add(pages[j].id); setSel(s); }
      focusLater(pages[j].id);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault(); focusLater(pages[e.key === "Home" ? 0 : pages.length - 1].id);
    } else if (e.key === " ") { e.preventDefault(); select(id, { shiftKey: false }); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(targets(id)); }
    else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); rotate(targets(id), e.shiftKey ? -90 : 90); }
    else if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setSel(new Set(pages.map((p) => p.id))); }
    else if (e.key === "Escape") setSel(new Set());
  }

  // Undo / redo anywhere on the page (not while typing in a field).
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || /** @type {HTMLElement} */ (e.target).closest?.("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); dispatch({ type: "undo" }); setSay("Undone."); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); dispatch({ type: "redo" }); setSay("Redone."); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [dispatch]);

  // Drag to reorder: dragging a selected page moves the whole selection.
  const { drag: sorting, dragProps } = useSortable({
    containerRef: gridRef, axis: "grid",
    onDrop: (from, to) => { const id = pages[from]?.id; if (id) moveTo(targets(id), to); },
  });
  const draggingIds = sorting ? new Set(targets(pages[sorting.from]?.id)) : null;

  async function download() {
    if (busy || !pages.length) return;
    setErr("");
    setBusy({ done: 0, total: pages.length });
    try {
      const { buildPdfs, downloadBlob, pdfBlob } = await loadEngine();
      const specs = pages.map((p) => (p.blank ? { blank: { w: p.w, h: p.h }, rotate: p.rot } : { src: /** @type {string} */ (p.src), index: p.index, rotate: p.rot }));
      const [bytes] = await buildPdfs([{ pages: specs }], setBusy);
      const name = `${first.base}-organised.pdf`;
      downloadBlob(pdfBlob(bytes), name);
      setSay(`Saved ${name}, ${plural(pages.length, "page")}.`);
    } catch (e) { setErr(`Couldn't save: ${e?.message || e}`); }
    finally { setBusy(null); }
  }

  const n = selected.length;
  const ids = selected.map((p) => p.id);
  const hasForm = [...sources.values()].some((s) => s.hasForm), hasOutline = [...sources.values()].some((s) => s.hasOutline);

  return (
    <div className={`pk pk-org${drag ? " drag" : ""}`}>
      {input}
      <input ref={addRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; insertPdf(f); }} />
      <LiveRegion text={say} />
      <div className="pk-bar wb-bar">
        <p className="pk-stat"><b title={first.name}>{first.name}</b> · {plural(pages.length, "page")}</p>
        <button type="button" className="wb-btn pk-btn" onClick={pick}>{opening ? "Opening…" : "Open another PDF"}</button>
      </div>
      {error && <p className="pk-alert danger" role="alert">{error}</p>}

      <div className="pk-tools wb-bar" role="toolbar" aria-label="Page actions">
        <div className="pk-tgroup">
          <button type="button" className="wb-btn pk-tbtn" onClick={() => { dispatch({ type: "undo" }); setSay("Undone."); }} disabled={!state.past.length} title={`Undo (${MOD}+Z)`}><Undo2 size={18} aria-hidden="true" /><span>Undo</span></button>
          <button type="button" className="wb-btn pk-tbtn" onClick={() => { dispatch({ type: "redo" }); setSay("Redone."); }} disabled={!state.future.length} title={`Redo (Shift+${MOD}+Z)`}><Redo2 size={18} aria-hidden="true" /><span>Redo</span></button>
        </div>
        <div className="pk-tgroup pk-tins">
          <label className="pk-at">
            <span>Insert</span>
            <select value={at} onChange={(e) => setInsertAt(+e.target.value)} aria-label="Where to insert">
              <option value={0}>at the start</option>
              {pages.map((p, i) => <option key={p.id} value={i + 1}>after page {i + 1}</option>)}
            </select>
          </label>
          <button type="button" className="wb-btn pk-tbtn" onClick={insertBlank}><Square size={18} aria-hidden="true" /><span>Blank page</span></button>
          <button type="button" className="wb-btn pk-tbtn" onClick={() => addRef.current?.click()}><FilePlus size={18} aria-hidden="true" /><span>Pages from PDF</span></button>
        </div>
        <div className="pk-tgroup pk-tsel">
          <span className="pk-selcount" aria-live="polite">{n ? `${n} selected` : "Nothing selected"}</span>
          <button type="button" className="wb-btn pk-link" onClick={() => setSel(n === pages.length ? new Set() : new Set(pages.map((p) => p.id)))}>{n === pages.length && n ? "Select none" : "Select all"}</button>
          <div className="pk-tbtns">
            <button type="button" className="wb-btn pk-tbtn" disabled={!n} onClick={() => rotate(ids, -90)}><RotateCcw size={18} aria-hidden="true" /><span>Left</span></button>
            <button type="button" className="wb-btn pk-tbtn" disabled={!n} onClick={() => rotate(ids, 90)}><RotateCw size={18} aria-hidden="true" /><span>Right</span></button>
            <button type="button" className="wb-btn pk-tbtn" disabled={!n} onClick={() => duplicate(ids)}><Copy size={18} aria-hidden="true" /><span>Duplicate</span></button>
            <button type="button" className="wb-btn pk-tbtn" disabled={!n} onClick={() => nudge(ids, -1)}><ChevronLeft size={18} aria-hidden="true" /><span>Earlier</span></button>
            <button type="button" className="wb-btn pk-tbtn" disabled={!n} onClick={() => nudge(ids, 1)}><ChevronRight size={18} aria-hidden="true" /><span>Later</span></button>
            <button type="button" className="wb-btn pk-tbtn danger" disabled={!n} onClick={() => remove(ids)}><Trash2 size={18} aria-hidden="true" /><span>Delete</span></button>
          </div>
        </div>
      </div>
      <p className="pk-hint keys">Click a page to preview. {MOD}+click or the tick box to select, Shift+click for a range. Drag to move, or select a page and press Earlier or Later. R rotates, Delete removes.</p>
      {err && <p className="pk-alert danger" role="alert">{err}</p>}

      <ul className="pk-grid org" ref={gridRef} aria-label="Pages" aria-multiselectable="true">
        {pages.map((p, i) => {
          const src = p.src ? sources.get(p.src) : null;
          const on = sel.has(p.id);
          const cls = ["pk-page wb-tile", on && "on", draggingIds?.has(p.id) && "dragging", sorting?.over === i && "drop-before", sorting && i === pages.length - 1 && sorting.over === pages.length && "drop-after"].filter(Boolean).join(" ");
          const rotText = p.rot ? `, rotated ${p.rot}°` : "";
          return (
            <li key={p.id} className={cls} data-sort-index={i} data-id={p.id} {...dragProps(i)}>
              <button type="button" className="pk-pbtn" tabIndex={focusId ? (focusId === p.id ? 0 : -1) : (i === 0 ? 0 : -1)}
                aria-label={`Page ${i + 1}${p.blank ? ", blank" : ""}${rotText}${on ? ", selected" : ""}. Open preview`}
                onFocus={() => setFocusId(p.id)} onKeyDown={(e) => onCardKey(e, p.id)}
                onClick={(e) => (e.shiftKey || e.ctrlKey || e.metaKey ? select(p.id, e) : setPreview(p.id))}>
                <Thumb thumbs={src?.thumbs} index={p.index} w={p.w} h={p.h} rot={p.rot} blank={p.blank} width={150} alt="" />
                <span className="pk-pno">{i + 1}</span>
                <span className="pk-zoom" aria-hidden="true"><ZoomIn size={16} /></span>
              </button>
              <label className="pk-check" title="Select">
                <input type="checkbox" checked={on} onChange={(e) => select(p.id, /** @type {any} */ (e.nativeEvent))} aria-label={`Select page ${i + 1}`} tabIndex={-1} />
              </label>
              <span className="pk-grip" aria-hidden="true" title="Drag to move" {...dragProps(i, true)}><GripVertical size={18} /></span>
              <div className="pk-pactions">
                <button type="button" className="wb-btn pk-icon" onClick={() => rotate([p.id], -90)} aria-label={`Rotate page ${i + 1} left`} title="Rotate left" tabIndex={-1}><RotateCcw size={16} aria-hidden="true" /></button>
                <button type="button" className="wb-btn pk-icon" onClick={() => rotate([p.id], 90)} aria-label={`Rotate page ${i + 1} right`} title="Rotate right" tabIndex={-1}><RotateCw size={16} aria-hidden="true" /></button>
                <button type="button" className="wb-btn pk-icon" onClick={() => duplicate([p.id])} aria-label={`Duplicate page ${i + 1}`} title="Duplicate" tabIndex={-1}><Copy size={16} aria-hidden="true" /></button>
                <button type="button" className="wb-btn pk-icon danger" onClick={() => remove([p.id])} aria-label={`Delete page ${i + 1}`} title="Delete" tabIndex={-1}><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            </li>
          );
        })}
      </ul>
      {sorting && <div className="pk-ghost" style={{ left: sorting.x, top: sorting.y }} aria-hidden="true">{draggingIds && draggingIds.size > 1 ? plural(draggingIds.size, "page") : `Page ${sorting.from + 1}`}</div>}
      {!pages.length && <p className="pk-hint">No pages left. Undo, or add a blank page or pages from a PDF.</p>}

      <div className="pk-out sticky wb-bar">
        <span className="pk-hint">Your original file stays as it is.</span>
        <button type="button" className="btn primary pk-go" onClick={download} disabled={!!busy || !pages.length}>
          {busy ? `Saving… ${Math.round((busy.done / Math.max(1, busy.total)) * 100)}%` : `Download PDF (${plural(pages.length, "page")})`}
        </button>
      </div>
      {busy && <Progress label="Saving" value={(busy.done / Math.max(1, busy.total)) * 100} />}
      <Saved busy={busy} />
      <p className="pk-note">
        Rotation is lossless and text stays selectable. Form fields stay fillable.
        {" "}Bookmarks and links that jump to another page aren't kept{hasOutline ? ", and this PDF has bookmarks" : ""}.
        {hasForm && " Duplicated pages with form fields share their values."}
      </p>

      {preview && <Preview pages={pages} sources={sources} id={preview} onId={setPreview} onClose={() => { setPreview(null); focusLater(preview); }} />}
    </div>
  );
}

function Preview({ pages, sources, id, onId, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const i = pages.findIndex((p) => p.id === id);
  const p = pages[i];
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => { if (!p) onClose(); }, [p, onClose]);
  if (!p) return null;
  const src = p.src ? sources.get(p.src) : null;
  const go = (d) => { const j = i + d; if (j >= 0 && j < pages.length) onId(pages[j].id); };
  return (
    <dialog ref={ref} className="pk-preview" aria-label={`Page ${i + 1} of ${pages.length}`} onClose={onClose}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="pk-pvhead">
        <b>Page {i + 1} of {pages.length}</b>
        <button type="button" className="wb-btn pk-icon" onClick={() => ref.current?.close()} aria-label="Close preview" autoFocus><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="pk-pvbody" style={/** @type {any} */ ({ "--ar": p.rot % 180 ? p.h / p.w : p.w / p.h })}>
        <Thumb key={p.id} thumbs={src?.thumbs} index={p.index} w={p.w} h={p.h} rot={p.rot} blank={p.blank} width={720} eager alt={`Page ${i + 1}`} />
      </div>
      <div className="pk-pvnav">
        <button type="button" className="wb-btn pk-btn" disabled={i === 0} onClick={() => go(-1)}><ChevronLeft size={18} aria-hidden="true" /> Previous</button>
        <button type="button" className="wb-btn pk-btn" disabled={i === pages.length - 1} onClick={() => go(1)}>Next <ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </dialog>
  );
}
