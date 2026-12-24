import { UploadArt } from "../UploadArt.jsx";
import { BringToFront, Copy, Ellipsis, Eraser, FileCode, FileDown, FilePlus, FolderOpen, Heading1, Highlighter, ImagePlus, Layers, Maximize, MessageSquare, Minimize, MoveHorizontal, Pilcrow, Printer, Redo2, RotateCw, Scan, Search, SendToBack, Share2, SlidersHorizontal, Square, Table, Trash2, Type, Undo2, X } from "lucide-react";
import { flushSync } from "react-dom";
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
import SignDialog from "./Sign.jsx";
import { KeyboardBar } from "./mobile.jsx";
import { useBackGuard, useKeyboard, useMobile, useNoFocusZoom } from "./mobileHooks.js";
import { docName } from "../../../lib/pdf/docName.js";
import { useWindowPinned } from "../useWindowPinned.js";
import { Tip, TipProvider } from "./ui.jsx";
import { makeTable } from "./table.js";
import { downloadPdf, printPdf } from "./download.js";
import { holdSource } from "./state/source.js";
import { DEFAULT_FONT, HIGHLIGHTS, MOD, SWATCHES, canShareHtml, clamp, downloadBlob, htmlFile, readImage, round } from "./util.js";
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
const SIGN_ICON = <svg viewBox="0 0 24 24"><path d="M3 16c3-1 6-9 8.5-9 2 0-1.5 8 .5 8s2.5-4 4-4 .5 3 2 3 1.5-.8 3-1M3 20.5h18" /></svg>;
const MORE_ICON = <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>;
// Phone dock: the everyday jobs, named by what they do. `tool` is the shared canvas tool behind it.
const DOCK = [
  { id: "edit", tool: "select", label: "Edit text" }, { id: "text", tool: "text", label: "Add text" }, { id: "sign", label: "Sign" },
  { id: "highlight", tool: "highlight", label: "Highlight" }, { id: "image", label: "Image" }, { id: "whiteout", tool: "whiteout", label: "Whiteout" },
];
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
  const [saving, setSaving] = useState(null); // { done, total } while the PDF is being made
  const [notes, setNotes] = useState(null); // { name, lines }: what couldn't be kept in the last download
  const running = useRef(null);

  /* Make the PDF and save it. A second press while it runs gets the same download. */
  const download = () => (running.current ??= (async () => {
    setNotes(null); setSaving({ done: 0, total: 0 });
    await new Promise((r) => setTimeout(r, 50)); // let the button change, and a line that was just finished settle
    const res = await downloadPdf({ getDoc: () => live.current.doc, onProgress: (done, total) => setSaving({ done, total }) });
    if (res?.how === "saved") {
      if (res.notes.length) setNotes({ name: res.name, lines: res.notes });
      if (live.current.doc === res.doc && !live.current.typing) api.exported(); // edits made meanwhile are not in the file
    }
    return res?.how;
  })().finally(() => { running.current = null; setSaving(null); }));

  /* Before replacing the open document: if it has edits not in a downloaded file, ask
     Download & close / Discard / Cancel. Resolves true when it's OK to continue. */
  async function confirmLeave(nextName) {
    document.activeElement?.blur?.(); // finish a line still being typed, so it counts as an edit
    if (!live.current.dirty) return true;
    const choice = await confirmModal({
      title: "Save your edits first?",
      description: `"${live.current.doc?.title || "This PDF"}" has edits you haven't downloaded. Opening ${nextName ? `"${nextName}"` : "a new PDF"} replaces it.`,
      actions: [{ id: "cancel", label: "Cancel" }, { id: "discard", label: "Discard", variant: "destructive" }, { id: "save", label: "Download & close", variant: "primary" }],
    });
    if (choice === "discard") return true;
    if (choice !== "save") return false;
    const how = await download();
    if (!how) return false;
    if (how === "saved") return live.current.dirty ? confirmLeave(nextName) : true;
    // The print dialog doesn't say how it ended, so ask before the only copy goes.
    if (await confirmModal({
      title: "Did your PDF save?",
      description: "Check that the file is in your Files or Downloads. Your edits are removed from this browser when the new PDF opens.",
      actions: [{ id: "cancel", label: "Not yet, keep editing" }, { id: "ok", label: "Yes, open the new PDF", variant: "primary" }],
    }) !== "ok") return false;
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
      const bytes = new Uint8Array(await file.arrayBuffer());
      const model = await lib.extractPdf(bytes.slice(), { password, onProgress: (done, total) => setLoad((s) => ({ ...s, done, total })) });
      // Where each page and line came from, so the download can tell what changed (docs/tasks/2026-12-23-pdf-export).
      model.pages.forEach((p, index) => {
        p.items.forEach((it) => { it.origFont = it.font; it.oid = it.id; });
        p.src = { index, rot: 0, items: p.items };
      });
      api.load({ ...model, srcId: holdSource(bytes, password), title: docName(model, file.name), fileName: file.name });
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
  return <Workspace startTool={startTool} state={state} api={api} live={live} drag={drag} picker={picker} pick={() => inputRef.current?.click()} busy={load.status === "working" ? load : null}
    download={download} saving={saving} notes={notes} clearNotes={() => setNotes(null)} />;
}

/* ---------------- Upload stage ---------------- */

function Stage({ load, drag, picker, pick }) {
  const busy = load.status === "working";
  const pct = busy && load.total ? Math.round((load.done / load.total) * 100) : 0;
  return (
    <div className={`p2h stage pe-stage${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={busy}>
      {picker}
      <UploadArt />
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

function Workspace({ startTool = "select", state, api, live, drag, picker, pick, busy, download, saving, notes, clearNotes }) {
  const { doc, sel, editing, past, future } = state;
  const [tool, setTool] = useState(startTool);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState(0);
  const [palette, setPalette] = useState(false);
  const [toast, setToast] = useState(null);
  // Below the desktop breakpoint the side panels become sheets: drawers on tablet, bottom sheets on phones.
  const [sheetWanted, setSheet] = useState(null);
  const mobile = useMobile();
  const sheet = mobile && sheetWanted === "props" && !sel.ids.length ? null : sheetWanted;
  const [signing, setSigning] = useState(false);
  const canShare = useMemo(() => canShareHtml(), []);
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
    const hint = (mobile
      ? { image: "Tap the page to add an image, or tap Sign to draw a signature", highlight: "Drag over text to highlight it", whiteout: "Drag over what you want to cover", text: "Tap the page where the text should go" }
      : { image: "Image selected: click the page where it should go", highlight: "Highlighter selected: drag over text", whiteout: "Eraser selected: drag to cover content", text: "Text selected: click the page to type" })[startTool];
    if (hint) say(hint);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onView = useCallback((i) => setView(i), []);

  // Fit width on open.
  const maxW = Math.max(...doc.pages.map((p) => p.w));
  const fitZoom = (el) => (mobile
    ? clamp(Math.floor((el.clientWidth - 24) / maxW * 1000) / 1000, 0.2, 1.5)
    : clamp(round((el.clientWidth - (el.clientWidth < 600 ? 24 : 96)) / maxW * 100) / 100, 0.2, 1.5));
  const fitted = useRef(true); // false once the user picks their own zoom
  const zoomBack = useRef(null); // zoom to return to after typing (phones zoom in on small text)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    fitted.current = true;
    setZoom(fitZoom(el));
  }, [doc.fileName]); // eslint-disable-line react-hooks/exhaustive-deps
  const userZoom = useCallback((z) => { fitted.current = false; setZoom(z); }, []);

  // Phones: keep the page fitted when the screen turns or a turned page changes the width.
  useEffect(() => {
    const el = scrollRef.current;
    if (!mobile || !el) return;
    let was = 0;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === was) return;
      was = el.clientWidth;
      if (!fitted.current) return;
      const z = fitZoom(el);
      if (zoomBack.current != null) { zoomBack.current = z; return; }
      setZoom((z0) => { requestAnimationFrame(() => { el.scrollTop = el.scrollTop * (z / z0); }); return z; });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobile, maxW]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phones: bring the line being typed in into view, between the top bar and the keyboard.
  const editItem = editing ? doc.pages[sel.page]?.items.find((i) => i.id === editing) : null;
  const typing = mobile && !!editItem;
  const kb = useKeyboard(typing);
  useNoFocusZoom(mobile);
  useWindowPinned(mobile);
  const reveal = (id) => {
    const sc = scrollRef.current, box = sc?.querySelector(`[data-id="${id}"]`);
    if (!box) return;
    const r = (box.querySelector("td.ed") || box).getBoundingClientRect(), s = sc.getBoundingClientRect();
    const top = s.top + 12, bottom = Math.min(s.bottom, innerHeight - kb - 64) - 12;
    if (r.top < top || r.height > bottom - top) sc.scrollTop += r.top - top;
    else if (r.bottom > bottom) sc.scrollTop += r.bottom - bottom;
    if (r.left < s.left || r.left > s.right - 80) sc.scrollLeft += r.left - s.left - 16;
  };
  const revealRef = useRef(reveal);
  useLayoutEffect(() => { revealRef.current = reveal; });
  const lastEdit = useRef(null);
  useLayoutEffect(() => {
    if (!mobile) return;
    if (editItem) {
      lastEdit.current = editItem.id;
      if (editItem.size * zoom < 13 && zoomBack.current == null) { zoomBack.current = zoom; setZoom(clamp(15 / editItem.size, zoom, 3)); }
    } else if (zoomBack.current != null) { setZoom(zoomBack.current); zoomBack.current = null; }
    const id = lastEdit.current;
    if (!editItem) lastEdit.current = null;
    if (!id) return;
    const raf = requestAnimationFrame(() => revealRef.current(id));
    return () => cancelAnimationFrame(raf);
  }, [editing, mobile]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (kb && lastEdit.current) revealRef.current(lastEdit.current); }, [kb]);
  const doneTyping = () => { document.activeElement?.blur?.(); api.edit(null); };

  // Edits are kept in this browser, so leaving is normally safe. Warn only if the browser copy
  // failed (private mode, storage full) or the latest change has not been written yet.
  const unsafe = (state.dirty || !!state.typing) && (!!state.saveError || state.persistedAt < state.savedAt);
  useEffect(() => {
    if (!unsafe) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    addEventListener("beforeunload", h);
    return () => removeEventListener("beforeunload", h);
  }, [unsafe]);

  const goPage = useCallback((i) => {
    const el = scrollRef.current?.querySelectorAll(".pe-pagewrap")[i];
    // Glide to a neighbour, jump to a page far away.
    const sc = scrollRef.current, far = el && Math.abs(el.offsetTop - sc.scrollTop) > sc.clientHeight * 6;
    if (el) sc.scrollTo({ top: el.offsetTop - 16, behavior: far || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  const fit = (mode) => {
    const el = scrollRef.current, p = doc.pages[view];
    const z = mode === "page" ? (el.clientHeight - 72) / p.h : (el.clientWidth - (el.clientWidth < 600 ? 24 : 96)) / p.w;
    fitted.current = mode === "width";
    setZoom(mobile && mode === "width" ? fitZoom(el) : clamp(Math.round(z * 100) / 100, 0.2, 4));
    requestAnimationFrame(() => goPage(view));
  };

  // Middle of the part of page `pi` that is on screen, in page units.
  const visibleCenter = (pi) => {
    const sc = scrollRef.current, pg = sc?.querySelectorAll(".pe-page")[pi], p = doc.pages[pi];
    if (!pg) return { x: p.w / 2, y: p.h / 2 };
    const a = pg.getBoundingClientRect(), b = sc.getBoundingClientRect();
    const mid = (lo, hi, start) => ((lo + hi) / 2 - start) / zoom;
    return {
      x: clamp(mid(Math.max(a.left, b.left), Math.min(a.right, b.right), a.left), 0, p.w),
      y: clamp(mid(Math.max(a.top, b.top), Math.min(a.bottom, b.bottom), a.top), 0, p.h),
    };
  };

  function placeSignature(im) {
    const p = doc.pages[view], s = Math.min((p.w * 0.4) / im.w, (p.h * 0.2) / im.h), w = round(im.w * s), h = round(im.h * s), c = visibleCenter(view);
    api.add(view, { type: "image", src: im.src, w, h, x: round(clamp(c.x - w / 2, 0, p.w - w)), y: round(clamp(c.y - h / 2, 0, p.h - h)) });
    setTool("select");
    say("Drag to move, pull a corner to resize");
  }

  async function insertImage(file, pi = view, at = mobile ? visibleCenter(pi) : null) {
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

  const [printedAt, setPrintedAt] = useState(0); // last change that went to a phone's print sheet
  function exportAs(kind) {
    if (editing) doneTyping();
    if (kind === "pdf") { download().then((how) => { if (how === "saved") say("PDF downloaded"); }); return; }
    const { doc, savedAt } = live.current; // includes the line that was just committed
    if (kind === "print") {
      // We can't tell whether anything was printed or saved, so the browser copy stays.
      say("Opening print…");
      printPdf(doc).then(() => setPrintedAt(savedAt));
      return;
    }
    loadLib().then(({ renderHtml }) => {
      if (kind === "share") {
        navigator.share({ files: [htmlFile(renderHtml(doc), doc.title)], title: doc.title }).catch((e) => { if (e?.name !== "AbortError") say("Sharing didn't work. Try Download HTML."); });
      } else { downloadBlob(new Blob([renderHtml(doc)], { type: "text/html" }), `${doc.title || "document"}.html`); api.exported(); say("HTML downloaded");
      }
    });
  }

  // Phones: the back button (browser or ours) asks before leaving edits that are in no saved file.
  const askLeave = async () => {
    if (editing) doneTyping();
    const s = live.current, lost = !!s.saveError;
    const go = await confirmModal({
      title: "Leave the editor?",
      description: lost ? "Your edits could not be kept in this browser, so they will be lost. Save first to keep them." : "Your edits are not in a saved file yet. This browser keeps a copy for your next visit, but clearing its data removes it.",
      tone: lost ? "destructive" : undefined,
      actions: [{ id: "cancel", label: "Keep editing" }, { id: "ok", label: "Leave" }],
    });
    return go === "ok";
  };
  const guarded = mobile && state.dirty && state.savedAt > printedAt;
  useBackGuard(guarded, askLeave);

  const addAtCenter = (item) => {
    const p = doc.pages[view];
    const w = item.w || 0, h = item.h || 0;
    return api.add(view, { ...item, x: round((p.w - (w || 160)) / 2), y: round((p.h - (h || 20)) / 2) }, { editNow: item.type === "text" });
  };

  const has = sel.ids.length > 0;
  const commands = useMemo(() => [
    { group: "Insert", icon: <Type size={16} aria-hidden="true" />, hidden: mobile, label: "Text", keys: "T", keywords: "type write", run: () => addAtCenter({ type: "text", text: "Type something", size: 18, font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true }) },
    { group: "Insert", icon: <Heading1 size={16} aria-hidden="true" />, label: "Heading", keywords: "title big", run: () => addAtCenter({ type: "text", text: "Heading", size: 36, bold: true, font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true }) },
    { group: "Insert", icon: <Pilcrow size={16} aria-hidden="true" />, label: "Paragraph box", keywords: "wrap multiline", run: () => addAtCenter({ type: "text", text: "Write a paragraph here. Text wraps inside the box.", size: 14, w: 320, font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true }) },
    { group: "Insert", icon: <Table size={16} aria-hidden="true" />, label: "Table 3 × 3", keywords: "grid rows columns", run: () => { const p = doc.pages[view]; api.add(view, makeTable(3, 3, { x: 48, y: round(p.h / 2 - 60), width: p.w - 96, size: 12, font: DEFAULT_FONT, color: "#1C1F16" })); } },
    { group: "Insert", icon: <Square size={16} aria-hidden="true" />, label: "Box", keys: "R", run: () => addAtCenter({ type: "rect", kind: "rect", fill: "rgba(203,245,61,.25)", stroke: "#1C1F16", strokeWidth: 1.5, radius: 6, w: 160, h: 90 }) },
    { group: "Insert", icon: <Highlighter size={16} aria-hidden="true" />, hidden: mobile, label: "Highlight", keys: "H", keywords: "marker", run: () => addAtCenter({ type: "rect", kind: "highlight", fill: HIGHLIGHTS[0], blend: "multiply", radius: 2, w: 160, h: 22 }) },
    { group: "Insert", icon: <Eraser size={16} aria-hidden="true" />, hidden: mobile, label: "Eraser patch", keys: "E", keywords: "whiteout cover remove redact", run: () => addAtCenter({ type: "rect", kind: "whiteout", fill: "#FFFFFF", w: 160, h: 40 }) },
    { group: "Insert", icon: <ImagePlus size={16} aria-hidden="true" />, hidden: mobile, label: "Image", keys: "I", keywords: "picture photo logo signature", run: () => { imgTarget.current = null; imgInput.current?.click(); } },
    { group: "Selection", icon: <Copy size={16} aria-hidden="true" />, hidden: mobile, label: "Duplicate", keys: `${MOD} D`, disabled: !has, run: () => api.duplicate(sel.page, sel.ids) },
    { group: "Selection", icon: <Trash2 size={16} aria-hidden="true" />, hidden: mobile, label: "Delete", keys: "⌫", disabled: !has, run: () => api.remove(sel.page, sel.ids) },
    { group: "Selection", icon: <BringToFront size={16} aria-hidden="true" />, label: "Bring to front", keys: `${MOD} ]`, disabled: !has, run: () => api.reorder(sel.page, sel.ids, "front") },
    { group: "Selection", icon: <SendToBack size={16} aria-hidden="true" />, label: "Send to back", keys: `${MOD} [`, disabled: !has, run: () => api.reorder(sel.page, sel.ids, "back") },
    { group: "Page", icon: <FilePlus size={16} aria-hidden="true" />, label: "Add blank page", keywords: "new page", run: () => api.addPage(view) },
    { group: "Page", icon: <Copy size={16} aria-hidden="true" />, label: "Duplicate this page", run: () => api.duplicatePage(view) },
    { group: "Page", icon: <Trash2 size={16} aria-hidden="true" />, label: "Delete this page", disabled: doc.pages.length < 2, run: () => api.deletePage(view) },
    { group: "Page", icon: <RotateCw size={16} aria-hidden="true" />, label: "Rotate this page", keywords: "turn landscape portrait", run: () => api.rotatePage(view) },
    { group: "View", hidden: !mobile, icon: <Search size={16} aria-hidden="true" />, label: "Find and replace", keywords: "search text", run: () => setSheet("find") },
    { group: "View", hidden: !mobile, icon: <Layers size={16} aria-hidden="true" />, label: "Layers", keywords: "elements hide show order", run: () => setSheet("layers") },
    { group: "View", icon: <MoveHorizontal size={16} aria-hidden="true" />, label: "Fit width", keys: `${MOD} 0`, run: () => fit("width") },
    { group: "View", icon: <Scan size={16} aria-hidden="true" />, label: "Fit page", run: () => fit("page") },
    { group: "Document", icon: <FileDown size={16} aria-hidden="true" />, hidden: mobile, label: "Download PDF", keys: `${MOD} P`, keywords: "export save", run: () => exportAs("pdf") },
    { group: "Document", icon: <Printer size={16} aria-hidden="true" />, label: "Print", keywords: "paper save as pdf", run: () => exportAs("print") },
    { group: "Document", icon: <FileCode size={16} aria-hidden="true" />, label: "Download HTML", keys: `${MOD} S`, keywords: "export", run: () => exportAs("html") },
    { group: "Document", hidden: !canShare, icon: <Share2 size={16} aria-hidden="true" />, label: "Share HTML file", keywords: "send export", run: () => exportAs("share") },
    { group: "Document", icon: <Undo2 size={16} aria-hidden="true" />, hidden: mobile, label: "Undo", keys: `${MOD} Z`, disabled: !past.length, run: api.undo },
    { group: "Document", icon: <Redo2 size={16} aria-hidden="true" />, hidden: mobile, label: "Redo", keys: `${MOD} ⇧ Z`, disabled: !future.length, run: api.redo },
    { group: "Document", icon: <FolderOpen size={16} aria-hidden="true" />, label: "New PDF", keys: `${MOD} O`, keywords: "open another upload new file replace", run: pick },
    { group: "Document", icon: <X size={16} aria-hidden="true" />, label: "Close and clear from this browser", keywords: "discard reset start over delete", run: async () => { if (!state.dirty || await confirmModal({ title: "Close this PDF?", description: "Edits you haven't downloaded will be removed from this browser.", tone: "destructive", actions: [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "Close and clear" }] }) === "ok") api.reset(); } },
    { group: "Linemend", hidden: !mobile, icon: <Share2 size={16} aria-hidden="true" />, label: "Share this tool", run: () => dispatchEvent(new CustomEvent("tool-engage:open", { detail: "share" })) },
    { group: "Linemend", hidden: !mobile, icon: <MessageSquare size={16} aria-hidden="true" />, label: "Send feedback", run: () => dispatchEvent(new CustomEvent("tool-engage:open", { detail: "feedback" })) },
  ], [doc, sel, view, zoom, mobile, canShare, past.length, future.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: tools, edits, clipboard, zoom.
  useEffect(() => {
    const onKey = (e) => {
      // Works while typing too, or the browser would print this page with its toolbars.
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "p") { e.preventDefault(); exportAs("pdf"); return; }
      if (palette || editing) return;
      const t = e.target;
      if (t?.closest?.("input, textarea, select, [contenteditable], [role=combobox], [role=listbox], [role=slider], [data-radix-popper-content-wrapper]")) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      const { sel: s, doc: d } = live.current;
      const ids = s.ids;
      if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) api.redo(); else api.undo(); return; }
      if (mod && k === "y") { e.preventDefault(); api.redo(); return; }
      if (mod && k === "k") { e.preventDefault(); setPalette("keys"); return; }
      if (mod && k === "s") { e.preventDefault(); exportAs("html"); return; }
      if (mod && k === "o") { e.preventDefault(); pick(); return; }
      if (mod && k === "d") { e.preventDefault(); if (ids.length) api.duplicate(s.page, ids); return; }
      if (mod && k === "a") { e.preventDefault(); api.select(view, d.pages[view].items.filter((i) => !i.hidden).map((i) => i.id)); return; }
      if (mod && k === "c" && ids.length) { clip.current = d.pages[s.page].items.filter((i) => ids.includes(i.id)); say(`Copied ${ids.length}`); return; }
      if (mod && k === "x" && ids.length) { clip.current = d.pages[s.page].items.filter((i) => ids.includes(i.id)); api.remove(s.page, ids); return; }
      if (mod && (k === "=" || k === "+")) { e.preventDefault(); userZoom((z) => clamp(round(z * 1.2 * 100) / 100, 0.2, 4)); return; }
      if (mod && k === "-") { e.preventDefault(); userZoom((z) => clamp(round(z / 1.2 * 100) / 100, 0.2, 4)); return; }
      if (mod && k === "0") { e.preventDefault(); fit("width"); return; }
      if (mod && k === "]" && ids.length) { e.preventDefault(); api.reorder(s.page, ids, "front"); return; }
      if (mod && k === "[" && ids.length) { e.preventDefault(); api.reorder(s.page, ids, "back"); return; }
      if (mod) return;
      if (k === "/") { e.preventDefault(); setPalette("keys"); return; }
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
    <TipProvider>
    <div className={`pe${drag ? " drag" : ""}${sheet ? ` sheet-${sheet}` : ""}${typing ? " typing" : ""}`} style={typing ? { "--kb": `${kb}px` } : undefined}>
      {picker}
      {/* Embedded PDF fonts. Needed after a restore, when the fonts registered during import are gone. */}
      {doc.fontCss && <style>{doc.fontCss}</style>}
      <input ref={imgInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files[0]; if (f) insertImage(f, imgTarget.current?.pi ?? view, imgTarget.current?.at); e.target.value = ""; }} />

      <header className="pe-top">
        <div className="pe-doc">
          <a className="pe-back wb-btn" href="/tools" title="All tools" aria-label="All tools"
            onClick={async (e) => { if (!guarded) return; e.preventDefault(); if (await askLeave()) location.assign("/tools"); }}>
            <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
          </a>
          <div className="pe-name">
            <input value={doc.title} onChange={(e) => api.setTitle(e.target.value)} aria-label="Document title" spellCheck={false} />
            <SaveStatus state={state} />
          </div>
        </div>

        <div className="pe-tools" role="toolbar" aria-label="Tools">
          {TOOLS.map((t) => (
            <Tip key={t.id} side="bottom" label={`${t.label} (${t.key})`}>
              <button type="button" className={tool === t.id ? "on" : ""} aria-pressed={tool === t.id} aria-label={t.label}
                onClick={() => { if (t.id === "image") { imgTarget.current = null; imgInput.current?.click(); } else setTool(t.id); }}>
                {t.icon}
              </button>
            </Tip>
          ))}
          <span className="pe-div" />
          <button type="button" className="pe-cmd" onClick={() => setPalette(true)} title={`Commands (/ or ${MOD} K)`}>
            <kbd>/</kbd> Commands
          </button>
        </div>

        <div className="pe-right-top">
          <div className="pe-panels" role="group" aria-label="Panels">
            <Tip side="bottom" label="Pages and layers"><button type="button" className={sheet === "pages" ? "on" : ""} aria-pressed={sheet === "pages"} onClick={() => toggleSheet("pages")} aria-label="Pages and layers">{PAGES_ICON}</button></Tip>
            <Tip side="bottom" label="Properties"><button type="button" className={sheet === "props" ? "on" : ""} aria-pressed={sheet === "props"} onClick={() => toggleSheet("props")} aria-label="Properties">{PROPS_ICON}</button></Tip>
          </div>
          <div className="pe-extra" role="group" aria-label="New PDF, share, feedback and full screen">
            <Tip side="bottom" label={`New PDF (${MOD} O)`}><button type="button" className="pe-new" onClick={pick} aria-label="New PDF"><FilePlus size={17} aria-hidden="true" /></button></Tip>
            <Tip side="bottom" label="Share this tool"><button type="button" onClick={() => dispatchEvent(new CustomEvent("tool-engage:open", { detail: "share" }))} aria-label="Share this tool"><Share2 size={17} aria-hidden="true" /></button></Tip>
            <Tip side="bottom" label="Send feedback"><button type="button" onClick={() => dispatchEvent(new CustomEvent("tool-engage:open", { detail: "feedback" }))} aria-label="Send feedback"><MessageSquare size={17} aria-hidden="true" /></button></Tip>
            <FullscreenButton />
          </div>
          <div className="pe-hist">
            <Tip side="bottom" label={`Undo (${MOD} Z)`}><button type="button" onClick={api.undo} disabled={!past.length} aria-label="Undo"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg></button></Tip>
            <Tip side="bottom" label={`Redo (${MOD} ⇧ Z)`}><button type="button" onClick={api.redo} disabled={!future.length} aria-label="Redo"><svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" /></svg></button></Tip>
          </div>
          <div className="pe-zoom">
            <button type="button" onClick={() => userZoom((z) => clamp(round(z / 1.2 * 100) / 100, 0.2, 4))} aria-label="Zoom out">−</button>
            <button type="button" className="pct" onClick={() => fit("width")} title="Fit width">{Math.round(zoom * 100)}%</button>
            <button type="button" onClick={() => userZoom((z) => clamp(round(z * 1.2 * 100) / 100, 0.2, 4))} aria-label="Zoom in">+</button>
          </div>
          <button type="button" className="btn primary pe-export" aria-label="Download PDF" aria-busy={!!saving} disabled={!!saving} onClick={() => exportAs("pdf")}>
            <span className="long">{saving ? "Making PDF…" : "Download PDF"}</span><span className="short">{saving ? "Wait…" : "Download"}</span>
          </button>
        </div>
      </header>

      <LeftPanel doc={doc} sel={sel} view={view} api={api} mobile={mobile} tab={sheet === "layers" ? "layers" : "pages"} onClose={() => setSheet(null)} goPage={(i) => { goPage(i); if (sheet) setSheet(null); }} />

      <main className="pe-center">
        <Canvas doc={doc} sel={sel} editing={editing} zoom={zoom} tool={tool} api={api} setTool={setTool} onView={onView} scrollRef={scrollRef} setZoom={userZoom}
          clip={clip} onPaste={(pi, at) => {
            const items = clip.current || [];
            if (!items.length) return;
            const minX = Math.min(...items.map((i) => i.x)), minY = Math.min(...items.map((i) => i.y));
            items.forEach((it) => api.add(pi, { ...it, origin: false, x: round(at.x + it.x - minX), y: round(at.y + it.y - minY) }));
          }}
          onImageTool={(pi, at) => { imgTarget.current = { pi, at }; imgInput.current?.click(); }} />
        {selItems.length > 0 && !editing && <FormatBar items={selItems} sel={sel} api={api} scrollRef={scrollRef} zoom={zoom} doc={doc} mobile={mobile} onMore={() => (mobile ? setSheet("props") : setPalette(true))} />}
        <div className="pe-pager">Page {view + 1} of {doc.pages.length}</div>
        {drag && <div className="pe-drop">Drop a PDF to open it, or an image to add it</div>}
        {busy && <div className="pe-drop">Opening {busy.name}… {busy.total ? `${busy.done}/${busy.total}` : ""}</div>}
        {saving?.total > 1 ? <div className="pe-toast" role="status">Making your PDF… <span aria-hidden="true">{saving.done} of {saving.total} pages</span></div>
          : toast && <div className="pe-toast" role="status">{toast}</div>}
        {notes && (
          <div className="pe-banner" role="status">
            <span className="dot" />
            <p><b>{notes.name} was downloaded.</b> {notes.lines.join(" ")}</p>
            <button type="button" className="pe-banner-x" aria-label="Dismiss" onClick={clearNotes}><X size={16} aria-hidden="true" /></button>
          </div>
        )}
        {!notes && state.restoredAt > 0 && (
          <div className="pe-banner" role="status">
            <span className="dot" />
            <p><b>Welcome back.</b> We restored your edits from {ago(state.restoredAt)}.</p>
            <button type="button" className="pe-banner-btn wb-btn" onClick={async () => { if (await confirmModal({ title: "Start over?", description: "This removes the restored edits from this browser.", tone: "destructive", actions: [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "Start over" }] }) === "ok") api.reset(); }}>Start over</button>
            <button type="button" className="pe-banner-x" aria-label="Dismiss" onClick={api.dismissRestored}><X size={16} aria-hidden="true" /></button>
          </div>
        )}
        {!notes && !state.restoredAt && <LocalNotice />}
      </main>

      <Inspector doc={doc} sel={sel} view={view} api={api} onExport={exportAs} mobile={mobile} find={sheet === "find"} onClose={() => setSheet(null)} />

      {sheet && <button type="button" className="pe-scrim" aria-label="Close panel" onClick={() => setSheet(null)} />}

      {/* Phone dock: the everyday jobs scroll on very narrow screens, Pages and More stay put. */}
      <nav className="pe-dock" aria-label="Editor">
        <div className="pe-dock-tools" role="toolbar" aria-label="Tools">
          {DOCK.map((t) => (
            <button key={t.id} type="button" className={t.tool === tool ? "on" : ""} aria-pressed={t.tool ? t.tool === tool : undefined}
              onClick={() => {
                setSheet(null);
                if (t.tool) { setTool(t.tool); if (t.tool !== "select") api.select(view, []); } else if (t.id === "sign") setSigning(true); else { imgTarget.current = null; imgInput.current?.click(); }
              }}>
              {t.id === "sign" ? SIGN_ICON : TOOLS.find((x) => x.id === (t.tool || t.id)).icon}<span>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="pe-dock-panels">
          <button type="button" className={sheet === "pages" ? "on" : ""} aria-pressed={sheet === "pages"} onClick={() => toggleSheet("pages")}>{PAGES_ICON}<span>Pages</span></button>
          <button type="button" onClick={() => { setSheet(null); setPalette(true); }}>{MORE_ICON}<span>More</span></button>
        </div>
      </nav>

      {typing && <KeyboardBar it={editItem} kb={kb} onChange={(patch) => api.update(sel.page, [editItem.id], patch)} onDone={doneTyping} />}
      {signing && <SignDialog onDone={placeSignature} onClose={() => setSigning(false)} />}
      {palette && <Palette commands={commands} sheet={mobile} typed={palette === "keys"} onClose={() => setPalette(false)} />}
    </div>
    </TipProvider>
  );
}

/* ---------------- Floating format bar (Notion-style bubble menu) ---------------- */

function FormatBar({ items, sel, api, scrollRef, zoom, doc, mobile, onMore }) {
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
      let y = Math.max(8, top - box.top - 52);
      if (mobile) {
        // Clear of the big handles: above the element, else below it, else pinned to the bottom.
        const bottom = Math.max(...rs.map((r) => r.bottom));
        y = top - box.top - 78;
        if (y < 8) y = bottom - box.top + 26;
        if (y > box.height - 56) y = box.height - 56;
      }
      setPos({ x: clamp((left + right) / 2 - box.left, half + 8, box.width - half - 8), y });
    };
    place();
    const raf = requestAnimationFrame(place); // again once the bar exists and its width is known
    sc.addEventListener("scroll", place, { passive: true });
    return () => { cancelAnimationFrame(raf); sc.removeEventListener("scroll", place); };
  }, [sel, zoom, doc, scrollRef, mobile]);

  if (!pos) return null;
  if (mobile) {
    const edit = () => {
      if (it.type === "text") flushSync(() => api.edit(it.id)); // focus inside the tap, or phones keep the keyboard shut
      else if (it.type === "table") {
        const el = scrollRef.current.querySelector(`[data-id="${it.id}"]`);
        (el.querySelector("td.act") || el.querySelector("td")).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      } else onMore();
    };
    return (
      <div ref={barRef} className="pe-fbar pe-abar" role="toolbar" aria-label="Selected element" style={{ left: pos.x, top: pos.y }} onPointerDown={(e) => e.stopPropagation()}>
        {it.cropping ? <button type="button" onClick={() => api.update(sel.page, [it.id], { cropping: false }, { history: false })}>Done cropping</button> : <>
          {items.length === 1 && <button type="button" onClick={edit}>Edit</button>}
          <button type="button" onClick={() => api.duplicate(sel.page, sel.ids)}>Duplicate</button>
          <button type="button" className="del" onClick={() => api.remove(sel.page, sel.ids)}>Delete</button>
          {(items.length > 1 || it.type === "text" || it.type === "table") && <button type="button" onClick={onMore} aria-label="More options"><SlidersHorizontal size={18} aria-hidden="true" /></button>}
        </>}
      </div>
    );
  }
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
          {SWATCHES.slice(0, 5).map((c) => <button key={c} type="button" className={`dot wb-swatch${it.color?.toLowerCase() === c.toLowerCase() ? " on" : ""}`} style={{ background: c }} onClick={() => set({ color: c })} aria-label={`Colour ${c}`} />)}
          {items.length === 1 && <><span className="pe-div" /><button type="button" onClick={() => api.edit(it.id)}>Edit</button></>}
        </>
      ) : it.type === "rect" ? (
        <>
          {(it.kind === "highlight" ? HIGHLIGHTS : SWATCHES.slice(0, 6)).map((c) => <button key={c} type="button" className={`dot wb-swatch${it.fill === c ? " on" : ""}`} style={{ background: c }} onClick={() => set({ fill: c })} aria-label={`Fill ${c}`} />)}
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
  // Same format as fmtDate in lib/content.js (which can't load in the browser), in the reader's own time zone.
  const d = new Date(t);
  return `${d.getDate()} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[d.getMonth()]} ${d.getFullYear()}`;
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
      <button type="button" className="pe-banner-btn wb-btn" onClick={close}>Got it</button>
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
    <Tip side="bottom" label={on ? "Exit full screen (Esc)" : "Full screen"}><button type="button" className={`pe-fs${on ? " on" : ""}`} aria-pressed={on} onClick={toggle} aria-label={on ? "Exit full screen" : "Full screen"}>
      {on ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
    </button></Tip>
  );
}
