// Remove background: AI cut-out in a Web Worker, then compose on canvas (transparent, colour, or blurred original).
import { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/Button.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { ACCEPT, Group, Seg } from "./BatchTool.jsx";
import { decode, outName, save, toBlob } from "../../../lib/image/core.js";

const MB = (n) => `${(n / 1048576).toFixed(0)} MB`;
let worker;
function getWorker() {
  worker ??= new Worker(new URL("../../../lib/image/bg.worker.js", import.meta.url), { type: "module" });
  return worker;
}

/** Original photo + cut-out RGBA -> canvas with chosen background. */
function compose(orig, cut, bg) {
  const c = document.createElement("canvas");
  c.width = cut.width; c.height = cut.height;
  const ctx = c.getContext("2d");
  if (bg.type === "color") { ctx.fillStyle = bg.color; ctx.fillRect(0, 0, c.width, c.height); }
  if (bg.type === "blur") { ctx.filter = `blur(${Math.round(Math.max(c.width, c.height) / 80)}px)`; ctx.drawImage(orig, 0, 0, c.width, c.height); ctx.filter = "none"; }
  ctx.drawImage(cut, 0, 0);
  return c;
}

/** @param {{ preset?: { bg?: { type: string, color: string } } }} props */
export default function BgRemover({ preset = {} } = {}) {
  const [st, setSt] = useState({ status: "idle" });
  const [bg, setBg] = useState(preset.bg || { type: "none", color: "#ffffff" });
  const [kind, setKind] = useState("best");
  const [split, setSplit] = useState(50);
  const inputRef = useRef(null);
  const data = useRef({});
  const [preview, setPreview] = useState(null);

  async function handle(file) {
    if (!file) return;
    if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) return setSt({ status: "error", msg: "That file isn't an image." });
    setSt({ status: "working", text: "Opening photo…", name: file.name });
    try {
      const orig = await decode(file);
      // Feed the worker a PNG of the decoded (rotated, HEIC-converted) image.
      const oc = document.createElement("canvas"); oc.width = orig.width; oc.height = orig.height; oc.getContext("2d").drawImage(orig, 0, 0);
      const blob = await toBlob(oc, "image/png");
      const origUrl = URL.createObjectURL(blob);
      const t0 = performance.now();
      const w = getWorker();
      const res = await new Promise((resolve, reject) => {
        w.onmessage = ({ data: m }) => {
          if (m.type === "progress") setSt((s) => ({ ...s, text: `Downloading the AI model once: ${MB(m.loaded)} of ${MB(m.total)}`, pct: m.total ? m.loaded / m.total : 0 }));
          else if (m.type === "status") setSt((s) => ({ ...s, text: m.text, pct: undefined }));
          else if (m.type === "done") resolve(m);
          else if (m.type === "error") reject(new Error(m.message));
        };
        w.onerror = (e) => reject(new Error(e.message || "The AI model failed to load."));
        setSt((s) => ({ ...s, text: "Loading the AI model…" }));
        w.postMessage({ id: 1, blob, kind });
      });
      const cut = await createImageBitmap(new ImageData(new Uint8ClampedArray(res.data), res.width, res.height));
      data.current = { orig, cut, name: file.name, origUrl };
      setSt({ status: "done", name: file.name, ms: Math.round(performance.now() - t0), w: res.width, h: res.height, origUrl });
    } catch (e) {
      setSt({ status: "error", msg: `Couldn't remove the background: ${e?.message || e}` });
    }
  }

  // Rebuild preview whenever the background choice changes.
  useEffect(() => {
    if (st.status !== "done") return;
    let url;
    toBlob(compose(data.current.orig, data.current.cut, bg), "image/png").then((b) => { url = URL.createObjectURL(b); setPreview(url); });
    return () => url && URL.revokeObjectURL(url);
  }, [st.status, st.name, bg.type, bg.color]);

  async function download(fmt) {
    const c = compose(data.current.orig, data.current.cut, fmt === "jpg" && bg.type === "none" ? { type: "color", color: "#ffffff" } : bg);
    const b = await toBlob(c, fmt === "jpg" ? "image/jpeg" : "image/png", 0.92);
    save(b, outName(data.current.name, fmt, "-no-bg"));
  }
  function reset() { if (st.origUrl) URL.revokeObjectURL(st.origUrl); setPreview(null); setSt({ status: "idle" }); }

  const drag = useFileDrop((f) => st.status !== "working" && handle(f));
  const picker = <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => { handle(e.target.files[0]); e.target.value = ""; }} />;

  if (st.status === "done") {
    return (
      <div className={`tk pm pmx pm-bg${drag ? " drag" : ""}`}>
        {picker}
        <div className="pm-shell pm-shell-flat"><div className="pm-bar">
          <Group label="Background"><Seg label="Background" value={bg.type} onChange={(type) => setBg((b) => ({ ...b, type }))} options={[["none", "Transparent"], ["color", "Colour"], ["blur", "Blurred"]]} /></Group>
          {bg.type === "color" && <Group label="Colour" grow>
            <div className="pm-sws">{["#ffffff", "#000000", "#f2f2f2", "#8fe3f5", "#d7f35b", "#ffd1dc"].map((c) => <button key={c} type="button" className={`pm-sw${bg.color === c ? " on" : ""}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={bg.color === c} onClick={() => setBg((b) => ({ ...b, color: c }))} />)}
              <label className="pm-swatch" title="Custom colour"><input type="color" value={bg.color} onChange={(e) => setBg((b) => ({ ...b, color: e.target.value }))} aria-label="Custom colour" /><span className="pm-sw-any" /></label></div>
          </Group>}
        </div></div>
        <div className="pm-compare tk-card" style={{ "--split": `${split}%`, aspectRatio: `${st.w}/${st.h}` }}>
          <img src={st.origUrl} alt="Original" className="pm-cmp-a" />
          {preview && <img src={preview} alt="Background removed" className="pm-cmp-b pm-checker" />}
          <input type="range" min="0" max="100" value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Compare before and after" className="pm-cmp-range" />
          <span className="pm-cmp-line" aria-hidden="true" />
          <span className="pm-cmp-tag l">After</span><span className="pm-cmp-tag r">Before</span>
        </div>
        <div className="mdr-bar tk-card">
          <span className="mdr-count"><b>{st.name}</b> · {st.w}×{st.h} · done in {(st.ms / 1000).toFixed(1)} s</span>
          <span className="mdr-bar-btns">
            <button type="button" className="btn primary" onClick={() => download("png")}>Download PNG</button>
            <Button variant="outline" onClick={() => download("jpg")}>JPG</Button>
            <Button variant="ghost" onClick={() => inputRef.current?.click()}>Another photo</Button>
          </span>
        </div>
      </div>
    );
  }

  const working = st.status === "working";
  return (
    <div className="pmx"><div className="pm-shell">
      {!working && <div className="pm-bar"><Group label="AI model"><Seg label="AI model" value={kind} onChange={setKind} options={[["best", "Best · any subject"], ["quick", "Quick · people"]]} /></Group><span className="pm-bar-note">{kind === "best" ? "44 MB download, once" : "25 MB download, once"}</span></div>}
      <div className={`p2h stage pm-stage${drag ? " drag" : ""}${working ? " busy" : ""}`}>
        {picker}
        <div className="sheet pm-sheet" aria-hidden="true"><span className="corner" /><span className="pm-cutout"><i /></span></div>
        <div className="copy">
          <p className="p2h-t">{drag ? "Drop it. Nothing leaves your device." : working ? st.text : "Drop a photo to remove its background"}</p>
          {working && st.pct !== undefined && <progress className="pm-progress" value={st.pct} max="1" />}
          {!working && <button type="button" className="btn primary pick" onClick={() => inputRef.current?.click()}>Choose photo</button>}
          {st.status === "error" && <div className="tk-alert warn" role="alert">{st.msg} <button type="button" className="btn ghost" onClick={reset}>Try again</button></div>}
          <ul className="facts">
            <li><b>AI on your device.</b> The photo is never uploaded.</li>
            <li><b>Downloads once.</b> The model is cached, so next time is instant.</li>
            <li><b>Full size, no watermark.</b> Transparent PNG or a new colour.</li>
          </ul>
        </div>
      </div>
    </div></div>
  );
}
