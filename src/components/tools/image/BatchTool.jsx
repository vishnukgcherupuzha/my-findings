// Shared shell for Picmend batch tools (compress, resize, convert): drop stage, options panel, result list, ZIP.
// Built for hundreds of photos: the list is a fixed-height virtualised scroller (only visible rows are in the DOM),
// photos are decoded one or two at a time and released straight after (only the small output blob is kept),
// thumbnails are tiny 96px JPEGs, and React state is flushed in batches rather than once per photo.
import { UploadArt } from "../UploadArt.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Button } from "../../ui/Button.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { decode, kb, save, layout, draw, toBlob } from "../../../lib/image/core.js";
import { IMAGE_ACCEPT, MAX_BYTES, MAX_PIXELS, checkFile, checkPixels, explainDecodeError } from "../../../lib/image/errors.js";

export const ACCEPT = IMAGE_ACCEPT;
let seq = 0;
const CONCURRENCY = 2;
const ROW = 76; // px, fixed row height for the virtual list

/** 96px JPEG thumbnail (cheap to keep for hundreds of rows). */
async function thumb(src) {
  const l = layout(src.width, src.height, 96, 96, "fit");
  return URL.createObjectURL(await toBlob(draw(src, l, "#ffffff"), "image/jpeg", 0.7));
}

/**
 * @param {{ opts: any, process: (src: ImageBitmap, file: File, opts: any) => Promise<{ blob: Blob, name: string, note?: string, w: number, h: number, kept?: boolean }>,
 *   options: import("react").ReactNode, hero: { title: string, facts: [string, string][], art?: import("react").ReactNode }, zipName: string, verb: string,
 *   accept?: string, maxBytes?: number, maxPixels?: number }} p
 * Files that fail `checkFile` (type, size) get an error row and are never decoded. Decode failures and photos over
 * `maxPixels` get a plain message on their row; the other photos carry on.
 */
export default function BatchTool({ opts, process, options, hero, zipName, verb, accept = ACCEPT, maxBytes = MAX_BYTES, maxPixels = MAX_PIXELS }) {
  const [items, setItemsState] = useState([]);
  const itemsRef = useRef(new Map());
  const setItems = (f) => setItemsState((s) => { const n = typeof f === "function" ? f(s) : f; itemsRef.current = new Map(n.map((x) => [x.id, x])); return n; });
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const run = useRef(0);

  // Process `list` with options `o`. A newer call cancels older ones (run id). Decoded bitmaps are closed
  // as soon as a photo is done, so memory stays flat however many photos are queued.
  async function work(list, o) {
    const id = ++run.current;
    setBusy(true);
    let pending = new Map();
    const flush = () => { if (!pending.size || id !== run.current) return; const p = pending; pending = new Map(); setItems((s) => s.map((x) => p.get(x.id) ?? x)); };
    const timer = setInterval(flush, 300);
    const queue = [...list];
    const one = async () => {
      while (queue.length && id === run.current) {
        const it = queue.shift();
        let src;
        try {
          try { src = await decode(it.file); } catch (e) { throw new Error(explainDecodeError(e, it.file)); }
          const big = checkPixels(src.width, src.height, maxPixels);
          if (big) throw new Error(big);
          const r = await process(src, it.file, o);
          if (id !== run.current) return;
          const prev = itemsRef.current.get(it.id);
          if (prev?.thumb) URL.revokeObjectURL(prev.thumb);
          const th = await thumb(src); // await first: `pending` may be swapped by a flush meanwhile
          pending.set(it.id, { ...it, kept: false, note: undefined, ...r, error: null, thumb: th });
        } catch (e) {
          pending.set(it.id, { ...it, error: e?.message || String(e) });
        } finally { src?.close?.(); }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, one));
    clearInterval(timer);
    if (id === run.current) { flush(); setBusy(false); }
  }

  function add(files) {
    const fresh = [...(files || [])].map((file) => {
      const error = checkFile(file, { accept, maxBytes });
      return { id: ++seq, file, name: file.name, before: file.size, error, bad: !!error };
    });
    if (!fresh.length) return;
    setItems((s) => [...s, ...fresh]);
    work(fresh.filter((f) => !f.bad), opts);
  }
  // Re-run everything when options change (debounced for sliders).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => setItems((s) => { const good = s.filter((x) => !x.bad); if (good.length) work(good, opts); return s; }), 250);
    return () => clearTimeout(t);
  }, [JSON.stringify(opts)]);
  useEffect(() => () => { run.current++; itemsRef.current.forEach((i) => i.thumb && URL.revokeObjectURL(i.thumb)); }, []);

  const drag = useFileDrop((_f, all) => add(all));
  const ok = items.filter((i) => i.blob && !i.error);
  const picker = <input ref={inputRef} type="file" accept={accept} multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />;

  // Load the ZIP code as soon as the first photo is done, so the click doesn't wait on a module download (a long
  // wait before the save can outlive the click's user activation and the browser may then block the download).
  const zipMod = useRef(null);
  useEffect(() => { if (ok.length && !zipMod.current) zipMod.current = import("../../../lib/zip.js"); }, [ok.length]);

  async function downloadAll() {
    const { makeZip } = await (zipMod.current ??= import("../../../lib/zip.js"));
    save(await makeZip(ok.map((i) => ({ name: i.outName, blob: i.blob }))), zipName); // makeZip makes names safe and unique
  }
  function clear() { items.forEach((i) => i.thumb && URL.revokeObjectURL(i.thumb)); run.current++; setItems([]); setBusy(false); }
  function remove(id) { const it = itemsRef.current.get(id); if (it?.thumb) URL.revokeObjectURL(it.thumb); setItems((s) => s.filter((x) => x.id !== id)); }

  const scroller = useRef(null);
  const virt = useVirtualizer({ count: items.length, getScrollElement: () => scroller.current, estimateSize: () => ROW, overscan: 6 });
  const done = items.filter((i) => i.blob || i.error).length;

  if (!items.length) {
    return (
      <div className="pmx"><div className="pm-shell">
        <div className={`p2h stage pm-stage${drag ? " drag" : ""}`}>
          {picker}
          <UploadArt kind="photo" />
          <div className="copy">
            <p className="p2h-t">{drag ? "Drop them. Nothing leaves your device." : hero.title}</p>
            <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose photos</button>
            <ul className="facts">{hero.facts.map(([b, t]) => <li key={b}><b>{b}</b> {t}</li>)}</ul>
          </div>
        </div>
        <div className="pm-bar">{options}</div>
      </div></div>
    );
  }

  return (
    <div className={`tk pm pmx${drag ? " drag" : ""}`}>
      {picker}
      <div className="pm-shell pm-shell-flat"><div className="pm-bar">{options}</div></div>
      <div className="mdr-bar tk-card">
        <span className="mdr-count" role="status">{!busy && ok.length > 0 && <><Stamp /> </>}<b>{ok.length}</b> of {items.length} photo{items.length === 1 ? "" : "s"} {ok.length && ok.every((i) => i.kept) ? "ready" : verb}{busy ? "…" : ""}{drag ? ". Drop to add more" : ""}</span>
        <span className="mdr-bar-btns">
          {ok.length > 1 && <button type="button" className="btn primary" onClick={downloadAll} disabled={busy}>Download all as ZIP</button>}
          <Button variant="outline" onClick={() => inputRef.current?.click()}>Add photos</Button>
          <Button variant="ghost" onClick={clear}>Clear</Button>
        </span>
      </div>
      {busy && <Progress label="Processing photos" value={(done / items.length) * 100} />}
      <div className="pm-list tk-card tp-land" ref={scroller} role="list" aria-label={`${items.length} photos`} style={{ "--rows": Math.min(items.length, 7) }}>
        <div style={{ height: virt.getTotalSize(), position: "relative" }}>
          {virt.getVirtualItems().map((v) => {
            const it = items[v.index];
            return (
              <div key={it.id} role="listitem" className="pm-li" style={{ transform: `translateY(${v.start}px)`, height: ROW }}>
                {it.thumb ? <img src={it.thumb} alt="" className="pm-li-th pm-checker" loading="lazy" decoding="async" /> : <span className="pm-li-th pm-thumb-wait" />}
                <div className="pm-li-meta">
                  <b className="pm-li-name">{it.error ? it.name : it.outName ?? it.name}</b>
                  {it.error ? <span className="pm-li-err" role="alert">{it.error}</span>
                    : it.kept ? <span className="pm-li-size">{it.note} · {kb(it.blob.size)} · {it.w}×{it.h}</span>
                    : it.blob ? <span className="pm-li-size">{kb(it.before)} → <b>{kb(it.blob.size)}</b> · {it.w}×{it.h}{it.note ? ` · ${it.note}` : ""}{it.blob.size < it.before && <> · <b className="pm-save">−{Math.round((1 - it.blob.size / it.before) * 100)}%</b></>}</span>
                    : <span className="pm-li-size">Waiting…</span>}
                </div>
                {it.blob && !it.error && <button type="button" className={`btn ${ok.length > 1 ? "ghost" : "primary"} pm-li-dl`} onClick={() => save(it.blob, it.outName)} aria-label={`Download ${it.outName}`}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg><span>Download</span></button>}
                <button type="button" className="pm-li-x" onClick={() => remove(it.id)} aria-label={`Remove ${it.name}`}>×</button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Starts a new row in the options bar (for output settings). */
export const Row = () => <span className="pm-br" aria-hidden="true" />;

/** One labelled group in the options bar. */
export function Group({ label, children, grow }) {
  return <div className={`pm-g${grow ? " grow" : ""}`} role="group" aria-label={label}><span className="pm-g-l">{label}</span><div className="pm-g-c">{children}</div></div>;
}

/** Segmented control (radio group). Arrow keys move between options. */
export function Seg({ value, onChange, options, label }) {
  const keys = (e) => {
    const i = options.findIndex(([v]) => v === value), d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return; e.preventDefault();
    const n = options[(i + d + options.length) % options.length][0]; onChange(n);
    e.currentTarget.querySelector(`[data-v="${CSS.escape(String(n))}"]`)?.focus();
  };
  return (
    <div className="pm-seg" role="radiogroup" aria-label={label} onKeyDown={keys}>
      {options.map(([v, t]) => (
        <button key={v} data-v={v} type="button" role="radio" aria-checked={value === v} tabIndex={value === v ? 0 : -1} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{t}</button>
      ))}
    </div>
  );
}
