// Add a watermark: text or a logo, one corner or tiled, on one photo or a batch. Uses the BatchTool shell (list + ZIP);
// the same settings apply to every photo, sized relative to each photo's width. A live preview uses the first photo.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import BatchTool, { ACCEPT, Group, Row, Seg } from "../BatchTool.jsx";
import { canEncodeAvif, EXT, outName, toBlob } from "../../../../lib/image/core.js";
import { FONTS } from "../../../../lib/image/editor/render.js";
import { DEFAULTS, fontCss, outputType, POSITION_NAMES, POSITIONS, renderWatermark } from "../../../../lib/image/watermark-image/watermark.js";
import "./watermark.css";

const PREVIEW = 960; // longest side of the preview copy of the first photo
const FONT_CHOICES = FONTS.filter((f) => f.id !== "hand"); // the site's own fonts only
const COLOURS = [["#ffffff", "White"], ["#000000", "Black"]];
const LOGO_ACCEPT = "image/png,image/webp,image/svg+xml,.svg,image/jpeg";

let webpOk;
async function canEncodeWebp() {
  if (webpOk !== undefined) return webpOk;
  const c = document.createElement("canvas"); c.width = c.height = 2;
  const b = await new Promise((r) => c.toBlob(r, "image/webp"));
  return (webpOk = b?.type === "image/webp");
}

/** A logo file as something drawImage takes. SVG goes through <img> so it keeps its own size. */
async function readLogo(file) {
  if (/svg/.test(file.type) || /\.svg$/i.test(file.name)) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 512, h = img.naturalHeight || 512, k = 1024 / Math.max(w, h);
      const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  return createImageBitmap(file);
}

const fontsReady = (o) => (o.kind === "text" && document.fonts ? document.fonts.load(fontCss(FONT_CHOICES, o.font, 48), o.text).catch(() => {}) : Promise.resolve());

function Range({ label, value, min, max, step = 1, onChange, unit = "%" }) {
  return (
    <Group label={label} grow>
      <input className="pm-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} aria-label={label}
        style={{ "--v": `${((value - min) / (max - min)) * 100}%` }} />
      <output className="pm-val">{value}{unit}</output>
    </Group>
  );
}

/** Live preview on the first photo. It clears itself when the batch is cleared (the shell goes back to its empty state). */
function Preview({ src, o, logo, onGone }) {
  const ref = useRef(null), wrap = useRef(null), oKey = JSON.stringify(o);
  useLayoutEffect(() => { if (wrap.current && !wrap.current.closest(".tk")) onGone(); });
  useEffect(() => {
    if (!src || !ref.current) return;
    let live = true;
    fontsReady(o).then(() => {
      if (!live || !ref.current) return;
      const c = renderWatermark(src, o, logo, FONT_CHOICES);
      ref.current.width = c.width; ref.current.height = c.height;
      ref.current.getContext("2d").drawImage(c, 0, 0);
    });
    return () => { live = false; };
  }, [src, logo, oKey]);
  if (!src) return null;
  return (
    <figure className="wm-prev" ref={wrap}>
      <canvas ref={ref} className="pm-checker" role="img" aria-label="Preview of the watermark on the first photo" />
      <figcaption>Preview on the first photo. Every photo gets the same watermark, sized to its width.</figcaption>
    </figure>
  );
}

export default function WatermarkImage() {
  const [o, set] = useState(DEFAULTS);
  const up = (p) => set((s) => ({ ...s, ...p }));
  const [logo, setLogo] = useState(null); // { img, name }
  const [logoErr, setLogoErr] = useState(null);
  const [prev, setPrev] = useState(null); // small canvas copy of the first photo
  const logoRef = useRef(null), prevRef = useRef(null), logoInput = useRef(null);
  const enc = useRef({ avif: false, webp: true });
  const posName = useId();
  useEffect(() => { canEncodeAvif().then((a) => (enc.current.avif = a)); canEncodeWebp().then((w) => (enc.current.webp = w)); }, []);

  async function pickLogo(file) {
    if (!file) return;
    setLogoErr(null);
    try {
      const img = await readLogo(file);
      logoRef.current = img;
      setLogo({ img, name: file.name, id: Date.now() });
      up({ kind: "logo" });
    } catch { setLogoErr("This logo could not be opened. Use a PNG, WebP, JPG or SVG file."); }
  }

  const process = useCallback(async (src, file, opts) => {
    if (!prevRef.current) {
      const k = Math.min(1, PREVIEW / Math.max(src.width, src.height));
      const c = document.createElement("canvas"); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
      prevRef.current = c; setPrev(c);
    }
    await fontsReady(opts);
    const mime = outputType(file, enc.current);
    const canvas = renderWatermark(src, opts, logoRef.current, FONT_CHOICES, { bg: mime === "image/jpeg" ? "#ffffff" : undefined });
    const blob = await toBlob(canvas, mime, 0.92);
    const ext = EXT[mime];
    const heic = /\.(heic|heif)$/i.test(file.name);
    return { blob, w: canvas.width, h: canvas.height, outName: outName(file.name, ext, "-watermarked"), note: heic ? "HEIC saved as JPG" : ext.toUpperCase() };
  }, []);

  const opts = { ...o, logoId: logo?.id ?? 0 }; // a new logo re-runs the batch
  const noMark = o.kind === "text" ? !o.text.trim() : !logo;
  const options = (
    <>
      <Group label="Watermark"><Seg label="Watermark type" value={o.kind} onChange={(kind) => up({ kind })} options={[["text", "Text"], ["logo", "Logo"]]} /></Group>
      {o.kind === "text" ? (
        <>
          <Group label="Text" grow>
            <label className="pm-num wm-text"><input type="text" value={o.text} maxLength={80} onChange={(e) => up({ text: e.target.value })} aria-label="Watermark text" placeholder="Your name or website" /></label>
          </Group>
          <Row />
          <Group label="Font"><Seg label="Font" value={o.font} onChange={(font) => up({ font })} options={FONT_CHOICES.map((f) => [f.id, f.label])} /></Group>
          <Group label="Colour">
            <div className="pm-sws">
              {COLOURS.map(([c, n]) => <button key={c} type="button" className={`pm-sw${o.color === c ? " on" : ""}`} style={{ background: c }} aria-label={n} aria-pressed={o.color === c} onClick={() => up({ color: c })} />)}
              <label className="pm-swatch" title="Custom colour"><input type="color" value={o.color} onChange={(e) => up({ color: e.target.value })} aria-label="Custom colour" /><span className="pm-sw-any" /></label>
            </div>
            <label className="wm-check"><input type="checkbox" checked={o.shadow} onChange={(e) => up({ shadow: e.target.checked })} />Shadow</label>
          </Group>
        </>
      ) : (
        <Group label="Logo" grow>
          <input ref={logoInput} type="file" accept={LOGO_ACCEPT} hidden onChange={(e) => { pickLogo(e.target.files[0]); e.target.value = ""; }} />
          <button type="button" className="btn outline wm-logo-btn" onClick={() => logoInput.current?.click()}>{logo ? "Change logo" : "Choose logo"}</button>
          <span className="wm-logo-name">{logo ? logo.name : "A PNG with a transparent background looks best."}</span>
        </Group>
      )}
      {logoErr && <p className="tk-alert warn wm-err" role="alert">{logoErr}</p>}
      <Row />
      <Group label="Layout"><Seg label="Layout" value={o.tiled ? "tile" : "one"} onChange={(v) => up(v === "tile" ? { tiled: true, angle: o.angle || -30 } : { tiled: false })} options={[["one", "Single"], ["tile", "Tiled"]]} /></Group>
      {!o.tiled && (
        <Group label="Position">
          <div className="wm-grid" role="radiogroup" aria-label="Position">
            {POSITIONS.map((p) => (
              <label key={p} className="wm-cell" title={POSITION_NAMES[p]}>
                <input type="radio" name={posName} value={p} checked={o.pos === p} onChange={() => up({ pos: p, offX: 0, offY: 0 })} aria-label={POSITION_NAMES[p]} />
                <span aria-hidden="true" />
              </label>
            ))}
          </div>
        </Group>
      )}
      <Range label="Angle" value={o.angle} min={-90} max={90} unit="°" onChange={(angle) => up({ angle })} />
      {o.tiled && <Range label="Spacing" value={o.spacing} min={10} max={300} step={5} onChange={(spacing) => up({ spacing })} />}
      <Row />
      <Range label="Size" value={o.size} min={5} max={o.tiled ? 60 : 90} onChange={(size) => up({ size })} />
      <Range label="Opacity" value={o.opacity} min={5} max={100} onChange={(opacity) => up({ opacity })} />
      {!o.tiled && <>
        <Row />
        <Range label="Nudge across" value={o.offX} min={-25} max={25} onChange={(offX) => up({ offX })} />
        <Range label="Nudge down" value={o.offY} min={-25} max={25} onChange={(offY) => up({ offY })} />
      </>}
      <Row />
      <p className="pm-meta-note" aria-live="polite">{noMark ? (o.kind === "text" ? "Type some text to add a watermark." : "Choose a logo to add it.") : "Saved in the same format as each photo (HEIC becomes JPG). Location, camera details and other metadata are removed."}</p>
      {prev && <><Row /><Preview src={prev} o={opts} logo={logo?.img} onGone={() => { prevRef.current = null; setPrev(null); }} /></>}
    </>
  );
  return <BatchTool opts={opts} process={process} options={options} zipName="watermarked-images.zip" verb="watermarked" accept={ACCEPT}
    hero={{ title: "Drop photos to add a watermark", art: <span className="pm-photo wm-art"><i /><b>© you</b></span>,
      facts: [["Text or logo.", "Corner or tiled, as faint as you like."], ["Batch.", "Same watermark on every photo, ZIP download."]] }} />;
}
