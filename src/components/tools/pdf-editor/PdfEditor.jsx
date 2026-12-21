import { BringToFront, Copy, Ellipsis, Eraser, FileCode, FileDown, FilePlus, FolderOpen, Heading1, Highlighter, ImagePlus, Maximize, MessageSquare, Minimize, MoveHorizontal, Pilcrow, Redo2, Scan, SendToBack, Share2, Square, Table, Trash2, Type, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { Provider } from "react-redux";
import { PersistGate } from "redux-persist/integration/react";
import { useEditorStore } from "./store.js";
import { createEditorStore } from "./state/store.js";
import { HANDOFF_KEY, idbStorage } from "./state/idbStorage.js";
import Canvas from "./Canvas.jsx";
import { Inspector, LeftPanel } from "./Panels.jsx";
import Palette from "./Palette.jsx";
import { makeTable } from "./table.js";
import { DEFAULT_FONT, HIGHLIGHTS, MOD, SWATCHES, clamp, downloadBlob, printHtml, readImage, round } from "./util.js";
import { askPdfPassword, confirmModal } from "../../ui/modal.js";

const loadLib = () => import("../../../lib/pdf/convert.js");

const TOOLS = [
  { id: "select", short: "Select", key: "V", label: "Select and move", icon: <svg viewBox="0 0 24 24"><path d="M5 3.5 18.5 12l-6.2 1.3L9 19.5z" /></svg> },
  { id: "text", short: "Text", key: "T", label: "Add text", icon: <svg viewBox="0 0 24 24"><path d="M5 6V4h14v2M12 4v16M9 20h6" /></svg> },
  { id: "rect", short: "Box", key: "R", label: "Draw a box", icon: <svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="2" /></svg> },
  { id: "highlight", short: "Mark", key: "H", label: "Highlight", icon: <svg viewBox="0 0 24 24"><path d="m14 4 6 6-8.5 8.5H5.5v-6zM4 21h16" /></svg> },
  { id: "whiteout", short: "Erase", key: "E", label: "Eraser (cover content)", icon: <svg viewBox="0 0 24 24"><path d="m15 4 5 5-9 9H6l-2-2 11-12zM9 9l6 6M6 21h14" /></svg> },
  { id: "image", short: "Image", key: "I", label: "Add image", icon: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="m4 17 5-5 4 4 3-3 4 4" /><circle cx="15.5" cy="9.5" r="1.5" /></svg> },
];

const PAGES_ICON = <svg viewBox="0 0 24 24"><rect x="4" y="3.5" width="11" height="14" rx="1.5" /><path d="M9 20.5h9.5a1.5 1.5 0 0 0 1.5-1.5V8" /></svg>;
const PROPS_ICON = <svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>;

// One store per page load; created lazily so nothing touches IndexedDB until the editor mounts.
let editorStore = null;
const getStore = () => (editorStore ??= createEditorStore());

/** @param {{ startTool?: "select" | "text" | "rect" | "highlight" | "whiteout" | "image" }} props  Tool selected when a PDF opens (intent pages). */
export default function PdfEditor({ startTool = "select" }) {
  const { store, persistor } = getStore();
  return (
    <Provider store={store}>
      <PersistGate persistor={persistor} loading={<div className="pe-restoring" role="status">Checking for your last session…</div>}>
        <Editor startTool={startTool} />
      </PersistGate>
    </Provider>
  );
}

function Editor({ startTool }) {
  const [state, api, live] = useEditorStore();
  const [load, setLoad] = useState({ status: "idle" });
  const inputRef = useRef(null);
  const drag = useFileDrop((f) => onFile(f));
  const { doc } = state;

  /* Before replacing the open document: if it has edits not in a downloaded file, ask
     Download & close / Discard / Cancel. Resolves true when it's OK to continue. */
  async function confirmLeave(nextName) {
    if (!live.current.dirty) return true;
    const choice = await confirmModal({
      title: "Save your edits first?",
      description: `"${live.current.doc?.title || "This PDF"}" has edits you haven't downloaded. Opening ${nextName ? `"${nextName}"` : "a new PDF"} replaces it.`,
      actions: [{ id: "cancel", label: "Cancel" }, { id: "discard", label: "Discard", variant: "destructive" }, { id: "save", label: "Download & close", variant: "primary" }],
    });
    if (choice === "discard") return true;
    if (choice !== "save") return false;
    const { renderHtml } = await loadLib();
    await new Promise((r) => printHtml(renderHtml(live.current.doc, { print: true }), r));
    api.exported();
    return true;
  }

  // Hand-off from Image to PDF: the document waits in IndexedDB under HANDOFF_KEY.
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("from") !== "images") return;
    url.searchParams.delete("from");
    history.replaceState(null, "", url);
    idbStorage.getItem(HANDOFF_KEY).then(async (handed) => {
      if (!handed?.pages?.length) return;
      idbStorage.removeItem(HANDOFF_KEY);
      if (live.current.doc && live.current.dirty && await confirmModal({ title: "Open your images?", description: "Unsaved edits to the current document will be lost.", actions: [{ id: "cancel", label: "Keep editing" }, { id: "ok", label: "Open images", variant: "primary" }] }) !== "ok") return;
      api.load(handed);
    }).catch(() => setLoad({ status: "error", msg: "Could not open your images. Go back and try again." }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Installed app (PWA file_handlers): a PDF opened from the desktop arrives through the launch queue.
  useEffect(() => {
    if (!("launchQueue" in window)) return;
    window.launchQueue.setConsumer(async (params) => {
      const handle = params.files?.[0];
      if (handle) onFile(await handle.getFile());
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function onFile(file, password) {
    if (!file) return;
    // Images dropped onto an open document are inserted, PDFs open a new document.
    if (doc && file.type.startsWith("image/")) return window.dispatchEvent(new CustomEvent("pe:image", { detail: file }));
    const lib = await loadLib();
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setLoad({ status: "error", msg: "That file isn't a PDF. Choose a file ending in .pdf." });
    if (file.size > lib.MAX_BYTES) return setLoad({ status: "error", msg: "This PDF is larger than 50 MB. Try a smaller file." });
    if (!password && doc && !(await confirmLeave(file.name))) return;
    setLoad({ status: "working", done: 0, total: 0, name: file.name });
    try {
      const model = await lib.extractPdf(await file.arrayBuffer(), { password, onProgress: (done, total) => setLoad((s) => ({ ...s, done, total })) });
      model.pages.forEach((p) => p.items.forEach((it) => { it.origFont = it.font; }));
      api.load({ ...model, title: (model.title?.trim().length > 3 ? model.title.trim() : "") || file.name.replace(/\.pdf$/i, ""), fileName: file.name });
      setLoad({ status: "idle" });
    } catch (e) {
      if (e?.name === "PasswordException") {
        const pw = await askPdfPassword(!!password);
        if (pw) return onFile(file, pw);
        return setLoad({ status: "error", msg: "This PDF needs a password to open." });
      }
      setLoad({ status: "error", msg: `Could not open this PDF: ${e?.message || e}` });
    }
  }

  const picker = <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} />;

  if (!doc) return <Stage load={load} drag={drag} picker={picker} pick={() => inputRef.current?.click()} />;
  return <Workspace startTool={startTool} state={state} api={api} live={live} drag={drag} picker={picker} pick={() => inputRef.current?.click()} busy={load.status === "working" ? load : null} />;
}

/* ---------------- Upload stage ---------------- */

function Stage({ load, drag, picker, pick }) {
  const busy = load.status === "working";
  const pct = busy && load.total ? Math.round((load.done / load.total) * 100) : 0;
  return (
    <div className={`p2h stage pe-stage${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      {picker}
      <div className="sheet pe-sheet" aria-hidden="true">
        <span className="corner" />
        <i className="ln w90" />
        <div className="pe-demo-sel"><span>Edit any line</span><i /><i /><i /><i /></div>
        <i className="ln w80" /><i className="ln w40" />
        <div className="pe-demo-hl" />
        <i className="ln w70" />
        <span className="pe-demo-cursor">
          <svg viewBox="0 0 24 24"><path d="M5 3.5 18.5 12l-6.2 1.3L9 19.5z" /></svg>
        </span>
      </div>
      {busy ? (
        <div className="copy" role="status">
          <p className="big">{load.total ? <>{load.done}<span>/{load.total}</span></> : "…"}</p>
          <h2>{load.total ? "Preparing pages" : "Opening your PDF"}</h2>
          <p className="fname" title={load.name}>{load.name}</p>
          <div className="meter"><i style={{ width: `${pct}%` }} /></div>
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it to start editing." : "Drop a PDF to start editing"}</h2>
          <button type="button" className="btn primary pick" onClick={pick}>Choose a PDF</button>
          {load.status === "error" && <p className="err" role="alert">{load.msg}</p>}
          <ul className="facts">
            <li><b>Click any line to change it.</b> Fonts and layout stay put.</li>
            <li><b>Add text, boxes, highlights and images.</b> Drag them anywhere.</li>
            <li><b>Runs in your browser.</b> Nothing is uploaded. Your latest PDF is kept on this device until you download it or open another.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

/* ---------------- Editor workspace ---------------- */

function Workspace({ startTool = "select", state, api, live, drag, picker, pick, busy }) {
  const { doc, sel, editing, past, future } = state;
  const [tool, setTool] = useState(startTool);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState(0);
  const [palette, setPalette] = useState(false);
  const [toast, setToast] = useState(null);
  // Below the desktop breakpoint the side panels become sheets: drawers on tablet, bottom sheets on phones.
  const [sheet, setSheet] = useState(null);
  const toggleSheet = (s) => setSheet((cur) => (cur === s ? null : s));
  const scrollRef = useRef(null);
  // The editor fills the window and the page itself stops scrolling (editor.css). If the window was
  // scrolled while the PDF was opening, bring it back to the top so the whole editor is in view.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [doc?.fileName]);
  const imgInput = useRef(null);
  const imgTarget = useRef(null);
  const clip = useRef(null);

  const toastT = useRef(0);
  const say = useCallback((msg) => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(null), 1800); }, []);
  // Intent pages: one hint on open about the tool they came for. (File pickers can't open without a click.)
  useEffect(() => {
    const hint = { image: "Image selected: click the page where it should go", highlight: "Highlighter selected: drag over text", whiteout: "Eraser selected: drag to cover content", text: "Text selected: click the page to type" }[startTool];
    if (hint) say(hint);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onView = useCallback((i) => setView(i), []);

  // Fit width on open.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxW = Math.max(...doc.pages.map((p) => p.w));
    const pad = el.clientWidth < 600 ? 24 : 96;
    setZoom(clamp(round((el.clientWidth - pad) / maxW * 100) / 100, 0.2, 1.5));
  }, [doc.fileName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Edits are kept in this browser, so leaving is normally safe. Warn only if the browser copy
  // failed (private mode, storage full) or the latest change has not been written yet.
  const unsafe = state.dirty && (!!state.saveError || state.persistedAt < state.savedAt);
  useEffect(() => {
    if (!unsafe) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    addEventListener("beforeunload", h);
    return () => removeEventListener("beforeunload", h);
  }, [unsafe]);

  const goPage = useCallback((i) => {
    const el = scrollRef.current?.querySelectorAll(".pe-pagewrap")[i];
    if (el) scrollRef.current.scrollTo({ top: el.offsetTop - 16, behavior: "smooth" });
  }, []);

  const fit = (mode) => {
    const el = scrollRef.current, p = doc.pages[view];
    const z = mode === "page" ? (el.clientHeight - 72) / p.h : (el.clientWidth - (el.clientWidth < 600 ? 24 : 96)) / p.w;
    setZoom(clamp(Math.round(z * 100) / 100, 0.2, 4));
    requestAnimationFrame(() => goPage(view));
  };

  async function insertImage(file, pi = view, at = null) {
    try {
      const im = await readImage(file);
      const p = doc.pages[pi];
      const s = Math.min(1, (p.w * 0.6) / im.w, (p.h * 0.6) / im.h);
      const w = round(im.w * s), h = round(im.h * s);
      const x = at ? round(at.x - w / 2) : round((p.w - w) / 2), y = at ? round(at.y - h / 2) : round((p.h - h) / 2);
      api.add(pi, { type: "image", src: im.src, x, y, w, h });
    } catch { say("That image could not be read"); }
  }
  const insertRef = useRef(insertImage);
  useLayoutEffect(() => { insertRef.current = insertImage; });
  useEffect(() => {
    const h = (e) => insertRef.current(e.detail);
    addEventListener("pe:image", h);
    return () => removeEventListener("pe:image", h);
  }, []);

  function exportAs(kind) {
    loadLib().then(({ renderHtml }) => {
      if (kind === "pdf") { printHtml(renderHtml(doc, { print: true }), () => { api.exported(); dispatchEvent(new CustomEvent("tool:done")); }); say("Opening print dialog… choose Save as PDF"); }
      else { downloadBlob(new Blob([renderHtml(doc)], { type: "text/html" }), `${doc.title || "document"}.html`); api.exported(); say("HTML downloaded"); }
    });
  }

  const addAtCenter = (item) => {
    const p = doc.pages[view];
    const w = item.w || 0, h = item.h || 0;
    return api.add(view, { ...item, x: round((p.w - (w || 160)) / 2), y: round((p.h - (h || 20)) / 2) }, { editNow: item.type === "text" });
  };

  const has = sel.ids.length > 0;
  const commands = useMemo(() => [
    { group: "Insert", icon: <Type size={16} aria-hidden="true" />, label: "Text", keys: "T", keywords: "type write", run: () => addAtCenter({ type: "text", text: "Type something", size: 18, font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true }) },
    { group: "Insert", icon: <Heading1 size={16} aria-hidden="true" />, label: "Heading", keywords: "title big", run: () => addAtCenter({ type: "text", text: "Heading", size: 36, bold: true, font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true }) },
    { group: "Insert", icon: <Pilcrow size={16} aria-hidden="true" />, label: "Paragraph box", keywords: "wrap multiline", run: () => addAtCenter({ type: "text", text: "Write a paragraph here. Text wraps inside the box.", size: 14, w: 320, font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true }) },
    { group: "Insert", icon: <Table size={16} aria-hidden="true" />, label: "Table 3 × 3", keywords: "grid rows columns", run: () => { const p = doc.pages[view]; api.add(view, makeTable(3, 3, { x: 48, y: round(p.h / 2 - 60), width: p.w - 96, size: 12, font: DEFAULT_FONT, color: "#1C1F16" })); } },
    { group: "Insert", icon: <Square size={16} aria-hidden="true" />, label: "Box", keys: "R", run: () => addAtCenter({ type: "rect", kind: "rect", fill: "rgba(203,245,61,.25)", stroke: "#1C1F16", strokeWidth: 1.5, radius: 6, w: 160, h: 90 }) },
    { group: "Insert", icon: <Highlighter size={16} aria-hidden="true" />, label: "Highlight", keys: "H", keywords: "marker", run: () => addAtCenter({ type: "rect", kind: "highlight", fill: HIGHLIGHTS[0], blend: "multiply", radius: 2, w: 160, h: 22 }) },
    { group: "Insert", icon: <Eraser size={16} aria-hidden="true" />, label: "Eraser patch", keys: "E", keywords: "whiteout cover remove redact", run: () => addAtCenter({ type: "rect", kind: "whiteout", fill: "#FFFFFF", w: 160, h: 40 }) },
    { group: "Insert", icon: <ImagePlus size={16} aria-hidden="true" />, label: "Image", keys: "I", keywords: "picture photo logo signature", run: () => { imgTarget.current = null; imgInput.current?.click(); } },
    { group: "Selection", icon: <Copy size={16} aria-hidden="true" />, label: "Duplicate", keys: `${MOD} D`, disabled: !has, run: () => api.duplicate(sel.page, sel.ids) },
    { group: "Selection", icon: <Trash2 size={16} aria-hidden="true" />, label: "Delete", keys: "⌫", disabled: !has, run: () => api.remove(sel.page, sel.ids) },
    { group: "Selection", icon: <BringToFront size={16} aria-hidden="true" />, label: "Bring to front", keys: `${MOD} ]`, disabled: !has, run: () => api.reorder(sel.page, sel.ids, "front") },
    { group: "Selection", icon: <SendToBack size={16} aria-hidden="true" />, label: "Send to back", keys: `${MOD} [`, disabled: !has, run: () => api.reorder(sel.page, sel.ids, "back") },
    { group: "Page", icon: <FilePlus size={16} aria-hidden="true" />, label: "Add blank page", keywords: "new page", run: () => api.addPage(view) },
    { group: "Page", icon: <Copy size={16} aria-hidden="true" />, label: "Duplicate this page", run: () => api.duplicatePage(view) },
    { group: "Page", icon: <Trash2 size={16} aria-hidden="true" />, label: "Delete this page", disabled: doc.pages.length < 2, run: () => api.deletePage(view) },
    { group: "View", icon: <MoveHorizontal size={16} aria-hidden="true" />, label: "Fit width", keys: `${MOD} 0`, run: () => fit("width") },
    { group: "View", icon: <Scan size={16} aria-hidden="true" />, label: "Fit page", run: () => fit("page") },
    { group: "Document", icon: <FileDown size={16} aria-hidden="true" />, label: "Save as PDF", keys: `${MOD} P`, keywords: "export print download", run: () => exportAs("pdf") },
    { group: "Document", icon: <FileCode size={16} aria-hidden="true" />, label: "Download HTML", keys: `${MOD} S`, keywords: "export", run: () => exportAs("html") },
    { group: "Document", icon: <Undo2 size={16} aria-hidden="true" />, label: "Undo", keys: `${MOD} Z`, disabled: !past.length, run: api.undo },
    { group: "Document", icon: <Redo2 size={16} aria-hidden="true" />, label: "Redo", keys: `${MOD} ⇧ Z`, disabled: !future.length, run: api.redo },
    { group: "Document", icon: <FolderOpen size={16} aria-hidden="true" />, label: "New PDF", keys: `${MOD} O`, keywords: "open another upload new file replace", run: pick },
    { group: "Document", icon: <X size={16} aria-hidden="true" />, label: "Close and clear from this browser", keywords: "discard reset start over delete", run: async () => { if (!state.dirty || await confirmModal({ title: "Close this PDF?", description: "Edits you haven't downloaded will be removed from this browser.", tone: "destructive", actions: [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "Close and clear" }] }) === "ok") api.reset(); } },
  ], [doc, sel, view, past.length, future.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: tools, edits, clipboard, zoom.
  useEffect(() => {
    const onKey = (e) => {
      if (palette || editing) return;
      const t = e.target;
      if (t?.closest?.("input, textarea, select, [contenteditable], [role=combobox], [role=listbox], [role=slider], [data-radix-popper-content-wrapper]")) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      const { sel: s, doc: d } = live.current;
      const ids = s.ids;
      if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) api.redo(); else api.undo(); return; }
      if (mod && k === "y") { e.preventDefault(); api.redo(); return; }
      if (mod && k === "k") { e.preventDefault(); setPalette(true); return; }
      if (mod && k === "s") { e.preventDefault(); exportAs("html"); return; }
      if (mod && k === "o") { e.preventDefault(); pick(); return; }
      if (mod && k === "p") { e.preventDefault(); exportAs("pdf"); return; }
      if (mod && k === "d") { e.preventDefault(); if (ids.length) api.duplicate(s.page, ids); return; }
      if (mod && k === "a") { e.preventDefault(); api.select(view, d.pages[view].items.filter((i) => !i.hidden).map((i) => i.id)); return; }
      if (mod && k === "c" && ids.length) { clip.current = d.pages[s.page].items.filter((i) => ids.includes(i.id)); say(`Copied ${ids.length}`); return; }
      if (mod && k === "x" && ids.length) { clip.current = d.pages[s.page].items.filter((i) => ids.includes(i.id)); api.remove(s.page, ids); return; }
      if (mod && (k === "=" || k === "+")) { e.preventDefault(); setZoom((z) => clamp(round(z * 1.2 * 100) / 100, 0.2, 4)); return; }
      if (mod && k === "-") { e.preventDefault(); setZoom((z) => clamp(round(z / 1.2 * 100) / 100, 0.2, 4)); return; }
      if (mod && k === "0") { e.preventDefault(); fit("width"); return; }
      if (mod && k === "]" && ids.length) { e.preventDefault(); api.reorder(s.page, ids, "front"); return; }
      if (mod && k === "[" && ids.length) { e.preventDefault(); api.reorder(s.page, ids, "back"); return; }
      if (mod) return;
      if (k === "/") { e.preventDefault(); setPalette(true); return; }
      if ((k === "backspace" || k === "delete") && ids.length) { e.preventDefault(); api.remove(s.page, ids); return; }
      if (k === "escape") { setTool("select"); api.select(s.page, []); return; }
      if (k === "enter" && ids.length === 1) {
        const it = d.pages[s.page].items.find((i) => i.id === ids[0]);
        if (it?.type === "text") { e.preventDefault(); api.edit(it.id); }
        return;
      }
      if (k.startsWith("arrow") && ids.length) {
        e.preventDefault();
        const n = e.shiftKey ? 10 : 1;
        const dx = k === "arrowleft" ? -n : k === "arrowright" ? n : 0, dy = k === "arrowup" ? -n : k === "arrowdown" ? n : 0;
        api.update(s.page, ids, (i) => ({ x: round(i.x + dx), y: round(i.y + dy) }));
        return;
      }
      const tl = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (tl) { if (tl.id === "image") { imgTarget.current = null; imgInput.current?.click(); } else setTool(tl.id); }
    };
    // Paste images or text from the system clipboard, or elements copied inside the editor.
    const onPaste = (e) => {
      if (editing || e.target?.closest?.("input, textarea, [contenteditable]")) return;
      const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
      if (file) { e.preventDefault(); insertRef.current(file); return; }
      const text = e.clipboardData?.getData("text/plain");
      if (clip.current?.length && (!text || text === "")) {
        e.preventDefault();
        const items = clip.current;
        api.checkpoint();
        items.forEach((it) => api.add(view, { ...it, id: undefined, origin: false, x: it.x + 16, y: it.y + 16 }));
        return;
      }
      if (text) { e.preventDefault(); addAtCenter({ type: "text", text, size: 16, w: text.length > 60 ? 360 : undefined, font: DEFAULT_FONT, color: "#1C1F16", sx: 1 }); }
    };
    addEventListener("keydown", onKey);
    addEventListener("paste", onPaste);
    return () => { removeEventListener("keydown", onKey); removeEventListener("paste", onPaste); };
  });

  const selItems = doc.pages[sel.page]?.items.filter((i) => sel.ids.includes(i.id)) || [];

  return (
    <div className={`pe${drag ? " drag" : ""}${sheet ? ` sheet-${sheet}` : ""}`}>
      {picker}
      {/* Embedded PDF fonts. Needed after a restore, when the fonts registered during import are gone. */}
      {doc.fontCss && <style>{doc.fontCss}</style>}
      <input ref={imgInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files[0]; if (f) insertImage(f, imgTarget.current?.pi ?? view, imgTarget.current?.at); e.target.value = ""; }} />

      <header className="pe-top">
        <div className="pe-doc">
          <a className="pe-back" href="/tools" title="All tools" aria-label="All tools">
            <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
          </a>
          <div className="pe-name">
            <input value={doc.title} onChange={(e) => api.setTitle(e.target.value)} aria-label="Document title" spellCheck={false} />
            <SaveStatus state={state} />
          </div>
        </div>

        <div className="pe-tools" role="toolbar" aria-label="Tools">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className={tool === t.id ? "on" : ""} aria-pressed={tool === t.id} title={`${t.label} (${t.key})`}
              onClick={() => { if (t.id === "image") { imgTarget.current = null; imgInput.current?.click(); } else setTool(t.id); }}>
              {t.icon}
            </button>
          ))}
          <span className="pe-div" />
          <button type="button" className="pe-cmd" onClick={() => setPalette(true)} title={`Commands (/ or ${MOD} K)`}>
            <kbd>/</kbd> Commands
          </button>
        </div>

        <div className="pe-right-top">
          <div className="pe-panels" role="group" aria-label="Panels">
            <button type="button" className={sheet === "pages" ? "on" : ""} aria-pressed={sheet === "pages"} onClick={() => toggleSheet("pages")} title="Pages and layers" aria-label="Pages and layers">{PAGES_ICON}</button>
            <button type="button" className={sheet === "props" ? "on" : ""} aria-pressed={sheet === "props"} onClick={() => toggleSheet("props")} title="Properties" aria-label="Properties">{PROPS_ICON}</button>
          </div>
          <div className="pe-extra" role="group" aria-label="New PDF, share, feedback and full screen">
            <button type="button" className="pe-new" onClick={pick} title={`New PDF (${MOD} O)`} aria-label="New PDF"><FilePlus size={17} aria-hidden="true" /></button>
            <button type="button" onClick={() => dispatchEvent(new CustomEvent("tool-engage:open", { detail: "share" }))} title="Share this tool" aria-label="Share this tool"><Share2 size={17} aria-hidden="true" /></button>
            <button type="button" onClick={() => dispatchEvent(new CustomEvent("tool-engage:open", { detail: "feedback" }))} title="Send feedback" aria-label="Send feedback"><MessageSquare size={17} aria-hidden="true" /></button>
            <FullscreenButton />
          </div>
          <div className="pe-hist">
            <button type="button" onClick={api.undo} disabled={!past.length} title={`Undo (${MOD} Z)`} aria-label="Undo"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg></button>
            <button type="button" onClick={api.redo} disabled={!future.length} title={`Redo (${MOD} ⇧ Z)`} aria-label="Redo"><svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" /></svg></button>
          </div>
          <div className="pe-zoom">
            <button type="button" onClick={() => setZoom((z) => clamp(round(z / 1.2 * 100) / 100, 0.2, 4))} aria-label="Zoom out">−</button>
            <button type="button" className="pct" onClick={() => fit("width")} title="Fit width">{Math.round(zoom * 100)}%</button>
            <button type="button" onClick={() => setZoom((z) => clamp(round(z * 1.2 * 100) / 100, 0.2, 4))} aria-label="Zoom in">+</button>
          </div>
          <button type="button" className="btn primary pe-export" onClick={() => exportAs("pdf")}><span className="long">Save as PDF</span><span className="short">Save</span></button>
        </div>
      </header>

      <LeftPanel doc={doc} sel={sel} view={view} api={api} goPage={(i) => { goPage(i); if (sheet) setSheet(null); }} />

      <main className="pe-center">
        <Canvas doc={doc} sel={sel} editing={editing} zoom={zoom} tool={tool} api={api} setTool={setTool} onView={onView} scrollRef={scrollRef} setZoom={setZoom}
          clip={clip} onPaste={(pi, at) => {
            const items = clip.current || [];
            if (!items.length) return;
            const minX = Math.min(...items.map((i) => i.x)), minY = Math.min(...items.map((i) => i.y));
            items.forEach((it) => api.add(pi, { ...it, origin: false, x: round(at.x + it.x - minX), y: round(at.y + it.y - minY) }));
          }}
          onImageTool={(pi, at) => { imgTarget.current = { pi, at }; imgInput.current?.click(); }} />
        {selItems.length > 0 && !editing && <FormatBar items={selItems} sel={sel} api={api} scrollRef={scrollRef} zoom={zoom} doc={doc} onMore={() => setPalette(true)} />}
        <div className="pe-pager">Page {view + 1} of {doc.pages.length}</div>
        {drag && <div className="pe-drop">Drop a PDF to open it, or an image to add it</div>}
        {busy && <div className="pe-drop">Opening {busy.name}… {busy.total ? `${busy.done}/${busy.total}` : ""}</div>}
        {toast && <div className="pe-toast" role="status">{toast}</div>}
        {state.restoredAt > 0 && (
          <div className="pe-banner" role="status">
            <span className="dot" />
            <p><b>Welcome back.</b> We restored your edits from {ago(state.restoredAt)}.</p>
            <button type="button" className="pe-banner-btn" onClick={async () => { if (await confirmModal({ title: "Start over?", description: "This removes the restored edits from this browser.", tone: "destructive", actions: [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "Start over" }] }) === "ok") api.reset(); }}>Start over</button>
            <button type="button" className="pe-banner-x" aria-label="Dismiss" onClick={api.dismissRestored}><X size={16} aria-hidden="true" /></button>
          </div>
        )}
        {!state.restoredAt && <LocalNotice />}
      </main>

      <Inspector doc={doc} sel={sel} view={view} api={api} onExport={exportAs} />

      {sheet && <button type="button" className="pe-scrim" aria-label="Close panel" onClick={() => setSheet(null)} />}

      {/* Phone dock: tools on the left, panels on the right, like a native editor. */}
      <nav className="pe-dock" aria-label="Editor">
        <div className="pe-dock-tools" role="toolbar" aria-label="Tools">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className={tool === t.id ? "on" : ""} aria-pressed={tool === t.id} aria-label={t.label}
              onClick={() => { setSheet(null); if (t.id === "image") { imgTarget.current = null; imgInput.current?.click(); } else setTool(t.id); }}>
              {t.icon}<span>{t.short}</span>
            </button>
          ))}
        </div>
        <div className="pe-dock-panels">
          <button type="button" className={sheet === "pages" ? "on" : ""} onClick={() => toggleSheet("pages")} aria-label="Pages and layers">{PAGES_ICON}<span>Pages</span></button>
          <button type="button" className={`${sheet === "props" ? "on" : ""}${sel.ids.length ? " has" : ""}`} onClick={() => toggleSheet("props")} aria-label="Properties">{PROPS_ICON}<span>{sel.ids.length ? "Edit" : "Doc"}</span></button>
          <button type="button" onClick={() => { setSheet(null); setPalette(true); }} aria-label="More commands"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg><span>More</span></button>
        </div>
      </nav>

      {palette && <Palette commands={commands} onClose={() => setPalette(false)} />}
    </div>
  );
}

/* ---------------- Floating format bar (Notion-style bubble menu) ---------------- */

function FormatBar({ items, sel, api, scrollRef, zoom, doc, onMore }) {
  const [pos, setPos] = useState(null);
  const barRef = useRef(null);
  const it = items[0];
  const allText = items.every((i) => i.type === "text");
  const set = (patch) => api.update(sel.page, sel.ids, patch);

  useLayoutEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    const place = () => {
      const els = sel.ids.map((id) => sc.querySelector(`[data-id="${id}"]`)).filter(Boolean);
      if (!els.length) return setPos(null);
      const rs = els.map((e) => e.getBoundingClientRect());
      const top = Math.min(...rs.map((r) => r.top)), left = Math.min(...rs.map((r) => r.left)), right = Math.max(...rs.map((r) => r.right));
      const box = sc.getBoundingClientRect();
      // Keep the whole bar on screen; on a phone it may be wider than the canvas and scrolls instead.
      const half = Math.min((barRef.current?.offsetWidth || 280) / 2, box.width / 2 - 8);
      setPos({ x: clamp((left + right) / 2 - box.left, half + 8, box.width - half - 8), y: Math.max(8, top - box.top - 52) });
    };
    place();
    const raf = requestAnimationFrame(place); // again once the bar exists and its width is known
    sc.addEventListener("scroll", place, { passive: true });
    return () => { cancelAnimationFrame(raf); sc.removeEventListener("scroll", place); };
  }, [sel, zoom, doc, scrollRef]);

  if (!pos) return null;
  return (
    <div ref={barRef} className="pe-fbar" style={{ left: pos.x, top: pos.y }} onPointerDown={(e) => e.stopPropagation()}>
      {allText ? (
        <>
          <button type="button" onClick={() => { const v = round(Math.max(4, it.size - 1)); set({ size: v, baseSize: v }); }} aria-label="Smaller text">A−</button>
          <span className="val">{round(it.size)}</span>
          <button type="button" onClick={() => { const v = round(it.size + 1); set({ size: v, baseSize: v }); }} aria-label="Larger text">A+</button>
          <span className="pe-div" />
          <button type="button" className={it.bold ? "on" : ""} onClick={() => set({ bold: !it.bold })} aria-label="Bold"><b>B</b></button>
          <button type="button" className={it.italic ? "on" : ""} onClick={() => set({ italic: !it.italic })} aria-label="Italic"><i>I</i></button>
          <button type="button" className={it.underline ? "on" : ""} onClick={() => set({ underline: !it.underline })} aria-label="Underline"><u>U</u></button>
          <span className="pe-div" />
          {SWATCHES.slice(0, 5).map((c) => <button key={c} type="button" className={`dot${it.color?.toLowerCase() === c.toLowerCase() ? " on" : ""}`} style={{ background: c }} onClick={() => set({ color: c })} aria-label={`Colour ${c}`} />)}
          {items.length === 1 && <><span className="pe-div" /><button type="button" onClick={() => api.edit(it.id)}>Edit</button></>}
        </>
      ) : it.type === "rect" ? (
        <>
          {(it.kind === "highlight" ? HIGHLIGHTS : SWATCHES.slice(0, 6)).map((c) => <button key={c} type="button" className={`dot${it.fill === c ? " on" : ""}`} style={{ background: c }} onClick={() => set({ fill: c })} aria-label={`Fill ${c}`} />)}
        </>
      ) : null}
      <span className="pe-div" />
      <button type="button" onClick={() => api.duplicate(sel.page, sel.ids)} title={`Duplicate (${MOD} D)`} aria-label="Duplicate"><Copy size={16} aria-hidden="true" /></button>
      <button type="button" className="del" onClick={() => api.remove(sel.page, sel.ids)} title="Delete (⌫)" aria-label="Delete"><Trash2 size={16} aria-hidden="true" /></button>
      <button type="button" onClick={onMore} title="More commands (/)" aria-label="More"><Ellipsis size={16} aria-hidden="true" /></button>
    </div>
  );
}

/* ---------------- Persistence UI ---------------- */

function ago(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "a moment ago";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Where are my edits? One short line under the title, with the details on hover. */
function SaveStatus({ state }) {
  const { dirty, saveError, persistedAt, savedAt, exportedAt } = state;
  let kind, text, tip;
  if (saveError) {
    kind = "warn"; text = "Not saved: keep this tab open";
    tip = `${saveError}. Your edits only live in this tab, so download before closing it.`;
  } else if (dirty && persistedAt < savedAt) {
    kind = "busy"; text = "Saving to this browser…"; tip = "Writing your latest change to this device.";
  } else if (dirty) {
    kind = "ok"; text = "Saved in this browser";
    tip = "A refresh or closing the tab is safe. The copy stays on this device only: it is not uploaded, and clearing site data removes it. Download to keep a file.";
  } else if (exportedAt) {
    kind = "idle"; text = "Downloaded"; tip = "The browser copy was cleared after download. New edits are saved again automatically.";
  } else {
    kind = "idle"; text = "No changes yet"; tip = "Edits are saved in this browser as you work.";
  }
  return <small className={`pe-save ${kind}`} title={tip}><i aria-hidden="true" />{text}</small>;
}

const NOTICE_KEY = "pe-local-notice-v1";
/** One-time explainer: this is a browser-only tool. */
function LocalNotice() {
  const [show, setShow] = useState(() => { try { return !localStorage.getItem(NOTICE_KEY); } catch { return false; } });
  if (!show) return null;
  const close = () => { try { localStorage.setItem(NOTICE_KEY, "1"); } catch { /* storage disabled */ } setShow(false); };
  return (
    <div className="pe-banner info" role="note">
      <span className="dot" />
      <p><b>This editor runs entirely in your browser.</b> Nothing is uploaded. We keep your latest PDF on this device so a refresh won't lose work, until you download it or open another. Clearing browser data or switching device will lose it.</p>
      <button type="button" className="pe-banner-btn" onClick={close}>Got it</button>
    </div>
  );
}

// Full screen hides the browser UI (tabs, address bar). The site nav is hidden too via html:fullscreen in editor.css.
function FullscreenButton() {
  const [on, setOn] = useState(false);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setOk(Boolean(document.fullscreenEnabled));
    const sync = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (!ok) return null;
  const toggle = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  return (
    <button type="button" className={`pe-fs${on ? " on" : ""}`} aria-pressed={on} onClick={toggle} title={on ? "Exit full screen (Esc)" : "Full screen"} aria-label={on ? "Exit full screen" : "Full screen"}>
      {on ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
    </button>
  );
}
