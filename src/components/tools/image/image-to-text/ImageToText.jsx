// Image to text (Picmend). Paste, drop, pick or photograph pictures; each is read on this device by the Veilmend OCR
// engine (src/lib/privacy/ocr.js, tesseract.js in a web worker, self-hosted language data loaded only when a picture
// is read in that language). Pictures are read one at a time. The text is editable; words the reader is unsure of
// are listed and highlighted. Images, text and file names never leave the page: copy and TXT download are local.
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../../ui/Button.jsx";
import { Group, Seg } from "../BatchTool.jsx";
import { useFileDrop } from "../../pdf/useFileDrop.js";
import { decode, save } from "../../../../lib/image/core.js";
import { IMAGE_ACCEPT, checkFile, checkPixels, explainDecodeError } from "../../../../lib/image/errors.js";
import { ocrScale, scaleOcr } from "../../../../lib/privacy/boxes.js";
import { LANGS, LOW_CONFIDENCE, ocrToText, unsureWords, txtName, combineTxt, normaliseScript } from "../../../../lib/image/image-to-text/text.js";

let seq = 0;
const htmlLang = (code) => LANGS.find((l) => l.code === code)?.html;

/** Canvas copy at the size the reader works best at (huge pictures shrunk, tiny ones enlarged). */
function toCanvas(src) {
  const k = ocrScale(src.width, src.height);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); // transparent PNGs: read on white, not black
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, c.width, c.height);
  return { canvas: c, k };
}

async function copyText(text, el) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
  if (!el) return false;
  el.focus(); el.select();
  try { return document.execCommand("copy"); } catch { return false; }
}

export default function ImageToText() {
  const uid = useId();
  const [lang, setLangState] = useState("eng");
  const [items, setItemsState] = useState([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(null);
  const [touch] = useState(() => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches); // client:only, so no SSR mismatch
  const list = useRef([]); // source of truth for the queue; `items` mirrors it for rendering
  const langRef = useRef("eng");
  const run = useRef(null); // { ctl: AbortController, id } of the picture being read
  const inputRef = useRef(null);
  const camRef = useRef(null);

  const commit = () => setItemsState([...list.current]);
  const patch = (id, p) => { list.current = list.current.map((x) => (x.id === id ? { ...x, ...p } : x)); commit(); };

  useEffect(() => () => { run.current?.ctl.abort(); import("../../../../lib/privacy/ocr.js").then((m) => m.release()).catch(() => {}); }, []);

  // Read waiting pictures one at a time. A cancel or language change aborts the current one; the aborted loop
  // then stops without touching state, and a new pump() carries on.
  async function pump() {
    if (run.current) return;
    const it = list.current.find((x) => x.status === "waiting");
    if (!it) { setBusy(false); return; }
    const ctl = new AbortController(), useLang = langRef.current;
    run.current = { ctl, id: it.id };
    setBusy(true);
    patch(it.id, { status: "reading", progress: 0, error: null });
    setStatus(`Reading ${list.current.findIndex((x) => x.id === it.id) + 1} of ${list.current.length}`);
    let src;
    try {
      try { src = await decode(it.file); } catch (e) { throw new Error(explainDecodeError(e, it.file)); }
      if (ctl.signal.aborted) return;
      const big = checkPixels(src.width, src.height);
      if (big) throw new Error(big);
      const { canvas, k } = toCanvas(src);
      src.close?.(); src = null;
      let res;
      try {
        const { recognise } = await import("../../../../lib/privacy/ocr.js");
        if (ctl.signal.aborted) return;
        res = await recognise(canvas, {
          lang: useLang, signal: ctl.signal,
          onProgress: (p) => { if (!ctl.signal.aborted) patch(it.id, { progress: p.stage === "read" ? 0.3 + p.progress * 0.7 : p.progress * 0.3 }); },
        });
      } catch (e) {
        if (e?.name === "AbortError") throw e;
        throw new Error("The text reader couldn't run on this device. Check your connection, then press Read again.");
      }
      if (ctl.signal.aborted) return;
      const raw = scaleOcr(res, k);
      const ocr = { ...raw, words: raw.words.map((w) => ({ ...w, text: normaliseScript(w.text) })) };
      const text = ocrToText(ocr);
      patch(it.id, { status: "done", progress: 1, ocr, text, lang: useLang, unsure: unsureWords(ocr), view: "text" });
    } catch (e) {
      if (ctl.signal.aborted || e?.name === "AbortError") return;
      patch(it.id, { status: "error", progress: 0, error: e?.message || "The text in this picture couldn't be read." });
    } finally {
      src?.close?.();
      if (run.current?.ctl === ctl) { run.current = null; pump(); }
    }
  }

  const stopCurrent = () => { const r = run.current; run.current = null; r?.ctl.abort(); return r; };

  function add(files) {
    const fresh = [...(files || [])].map((file) => {
      const error = checkFile(file, { accept: IMAGE_ACCEPT });
      return { id: ++seq, file, name: file.name || "pasted-image.png", status: error ? "bad" : "waiting", error, progress: 0, text: "", unsure: [] };
    });
    if (!fresh.length) return;
    list.current = [...list.current, ...fresh]; commit();
    setStatus(`${fresh.length} picture${fresh.length === 1 ? "" : "s"} added`);
    pump();
  }

  function cancel() {
    const r = stopCurrent();
    list.current = list.current.map((x) => (x.status === "waiting" || x.id === r?.id ? { ...x, status: "cancelled", progress: 0 } : x)); commit();
    setBusy(false); setStatus("Stopped");
  }

  function readAgain(ids) {
    list.current = list.current.map((x) => (ids.includes(x.id) ? { ...x, status: "waiting", progress: 0, error: null } : x)); commit();
    pump();
  }

  function setLang(code) {
    if (code === langRef.current) return;
    langRef.current = code; setLangState(code);
    // Read every picture again in the new language (keeps the order; file errors stay as they are).
    const r = stopCurrent();
    list.current = list.current.map((x) => (x.status === "bad" ? x : x.status === "done" || x.status === "cancelled" || x.status === "error" || x.id === r?.id ? { ...x, status: "waiting", progress: 0, error: null } : x)); commit();
    pump();
  }

  function remove(id) {
    if (run.current?.id === id) stopCurrent();
    list.current = list.current.filter((x) => x.id !== id); commit();
    pump();
  }

  function clear() { stopCurrent(); list.current = []; commit(); setBusy(false); setStatus("Cleared"); }

  const drag = useFileDrop((_f, all) => add(all));
  const addRef = useRef(add);
  useEffect(() => { addRef.current = add; });
  useEffect(() => {
    const onPaste = (e) => {
      const fs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (!fs.length) return;
      e.preventDefault();
      addRef.current(fs.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `pasted-image${fs.length > 1 ? `-${i + 1}` : ""}.${f.type.split("/")[1] || "png"}`, { type: f.type }))));
    };
    addEventListener("paste", onPaste);
    return () => removeEventListener("paste", onPaste);
  }, []);

  async function onCopy(it, el) {
    const ok = await copyText(it.text, el);
    setCopied(ok ? it.id : null);
    setStatus(ok ? "Copied" : "Couldn't copy. Select the text and copy it yourself.");
    if (ok) setTimeout(() => setCopied((c) => (c === it.id ? null : c)), 1800);
  }

  const done = items.filter((x) => x.status === "done");
  const downloadAll = () => save(new Blob([combineTxt(done)], { type: "text/plain;charset=utf-8" }), "image-text.txt");
  const pickers = (
    <>
      <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden data-camera onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
    </>
  );
  const live = <p className="ui-sr-only" aria-live="polite" role="status">{status}</p>;
  const options = (
    <Group label="Language"><Seg label="Language of the text" value={lang} onChange={setLang} options={LANGS.map((l) => [l.code, l.label])} /></Group>
  );

  if (!items.length) {
    return (
      <div className="pmx itx"><div className="pm-shell">
        {pickers}{live}
        <div className="pm-bar">{options}</div>
        <div className={`p2h stage pm-stage${drag ? " drag" : ""}`}>
          <div className="sheet pm-sheet itx-sheet" aria-hidden="true">
            <span className="itx-pic"><i /><i /><i className="s" /></span>
            <span className="itx-arrow">→</span>
            <span className="itx-lines"><b>Invoice 2041</b><b>Total £48.20</b><b className="lo">Thnak you</b></span>
          </div>
          <div className="copy">
            <p className="p2h-t">{drag ? "Drop them. Nothing leaves your device." : "Drop, paste or snap a picture of text"}</p>
            <span className="itx-picks">
              <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose images</button>
              {touch && <button type="button" className="btn pick itx-cam" onClick={() => camRef.current?.click()}>Take a photo</button>}
            </span>
            <ul className="facts">
              <li><b>Paste it.</b> Ctrl+V or ⌘V a screenshot straight onto the page.</li>
              <li><b>Check the highlights.</b> Words it's unsure of are marked for you.</li>
              <li><b>On your device.</b> The picture and its text are never uploaded.</li>
            </ul>
          </div>
        </div>
      </div></div>
    );
  }

  const total = items.filter((x) => x.status !== "bad").length;
  const finished = items.filter((x) => x.status === "done" || x.status === "error").length;
  const current = items.find((x) => x.status === "reading");
  const stopped = items.filter((x) => x.status === "cancelled").map((x) => x.id);

  return (
    <div className={`pmx itx${drag ? " drag" : ""}`}>
      {pickers}{live}
      <div className="pm-shell pm-shell-flat"><div className="pm-bar">{options}</div></div>
      <div className="mdr-bar tk-card">
        <span className="mdr-count"><b>{done.length}</b> of {items.length} picture{items.length === 1 ? "" : "s"} read{busy ? "…" : ""}{drag ? ". Drop to add more" : ""}</span>
        <span className="mdr-bar-btns">
          {done.length > 1 && <button type="button" className="btn primary" onClick={downloadAll}>Download all as TXT</button>}
          {!busy && stopped.length > 0 && <Button variant="outline" onClick={() => readAgain(stopped)}>Read the rest</Button>}
          <Button variant="outline" onClick={() => inputRef.current?.click()}>Add images</Button>
          {touch && <Button variant="outline" onClick={() => camRef.current?.click()}>Take a photo</Button>}
          <Button variant="ghost" onClick={clear}>Clear</Button>
        </span>
      </div>
      {busy && (
        <div className="itx-prog tk-card">
          <span className="pm-prog" role="progressbar" aria-label="Reading pictures" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((finished + (current?.progress || 0)) / Math.max(1, total)) * 100)}>
            <i style={{ width: `${((finished + (current?.progress || 0)) / Math.max(1, total)) * 100}%` }} />
          </span>
          <span className="itx-prog-t">{current && current.progress < 0.3 ? "Loading the text reader (first time for each language)…" : `Reading ${Math.min(finished + 1, total)} of ${total}…`}</span>
          <Button variant="outline" onClick={cancel}>Cancel</Button>
        </div>
      )}
      <ol className="itx-list" aria-label="Pictures">
        {items.map((it) => <Result key={it.id} it={it} uid={uid} copied={copied === it.id} onCopy={onCopy} onChange={(text) => patch(it.id, { text })}
          onView={(view) => patch(it.id, { view })} onRemove={() => remove(it.id)} onRetry={() => readAgain([it.id])} />)}
      </ol>
    </div>
  );
}

function Result({ it, uid, copied, onCopy, onChange, onView, onRemove, onRetry }) {
  const ta = useRef(null);
  const view = useRef(null);
  const id = `${uid}-r${it.id}`;
  const n = it.unsure?.length || 0;
  const lang = htmlLang(it.lang);

  // Jump to an unsure word: show the highlighted view, then focus and scroll to that word.
  const jump = (w) => {
    onView("check");
    requestAnimationFrame(() => { const el = view.current?.querySelector(`[data-w="${w}"]`); el?.focus(); el?.scrollIntoView({ block: "nearest" }); });
  };

  return (
    <li className="itx-item tk-card" aria-labelledby={`${id}-h`}>
      <div className="itx-head">
        <h3 id={`${id}-h`} className="itx-name">{it.name}</h3>
        <span className="itx-btns">
          {it.status === "done" && <>
            <button type="button" className="btn primary" onClick={() => onCopy(it, ta.current)} aria-label={`Copy text from ${it.name}`}>{copied ? "Copied" : "Copy"}</button>
            <Button variant="outline" onClick={() => save(new Blob([it.text], { type: "text/plain;charset=utf-8" }), txtName(it.name))} aria-label={`Download text from ${it.name} as TXT`}>Download TXT</Button>
          </>}
          {(it.status === "cancelled" || it.status === "error") && <Button variant="outline" onClick={onRetry}>Read again</Button>}
          <button type="button" className="pm-li-x" onClick={onRemove} aria-label={`Remove ${it.name}`}>×</button>
        </span>
      </div>

      {(it.status === "bad" || it.status === "error") && <p className="pm-li-err" role="alert">{it.error}</p>}
      {it.status === "waiting" && <p className="hint">Waiting…</p>}
      {it.status === "cancelled" && <p className="hint">Stopped before it was read.</p>}
      {it.status === "reading" && <p className="hint">{it.progress < 0.3 ? "Loading the text reader…" : `Reading… ${Math.round(it.progress * 100)}%`}</p>}

      {it.status === "done" && (!it.ocr?.words.length ? <p className="hint">No text was found in this picture. Try a sharper or larger copy, or check the language.</p> : <>
        <div className="itx-tools">
          <Seg label={`View for ${it.name}`} value={it.view} onChange={onView} options={[["text", "Edit text"], ["check", n ? `Check words (${n})` : "Check words"]]} />
          {n > 0 && <span className="itx-legend"><mark className="itx-lo">word</mark> = less than {LOW_CONFIDENCE}% sure</span>}
        </div>
        {it.view === "check" ? (
          <div ref={view} className="itx-view" lang={lang} role="region" aria-label={`Text from ${it.name} with unsure words highlighted`}>
            {it.ocr.lines.map((l, li) => (
              <p key={li}>{l.words.map((wi, k) => {
                const w = it.ocr.words[wi], low = it.unsure.includes(wi);
                return <span key={wi}>{k ? " " : ""}{low ? <mark className="itx-lo" data-w={wi} tabIndex={-1} title={`${Math.round(w.confidence)}% sure`}>{w.text}<span className="ui-sr-only"> (may be wrong)</span></mark> : w.text}</span>;
              })}</p>
            ))}
            <p className="hint">Edits are made in Edit text. This view shows what was read.</p>
          </div>
        ) : (
          <textarea ref={ta} className="itx-text" lang={lang} value={it.text} onChange={(e) => onChange(e.target.value)} spellCheck={false}
            aria-label={`Text from ${it.name}`} rows={Math.min(16, Math.max(4, it.text.split("\n").length + 1))} />
        )}
        {n > 0 && (
          <section className="itx-unsure" aria-labelledby={`${id}-u`}>
            <h4 id={`${id}-u`}>{n} word{n === 1 ? "" : "s"} may be wrong</h4>
            <ol>
              {it.unsure.map((wi) => (
                <li key={wi}><button type="button" className="itx-chip" lang={lang} onClick={() => jump(wi)}
                  aria-label={`${it.ocr.words[wi].text}, line ${it.ocr.words[wi].line + 1}, ${Math.round(it.ocr.words[wi].confidence)}% sure. Show in the picture text`}>{it.ocr.words[wi].text}</button></li>
              ))}
            </ol>
          </section>
        )}
      </>)}
    </li>
  );
}
