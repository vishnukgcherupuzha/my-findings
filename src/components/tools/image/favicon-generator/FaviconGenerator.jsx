// Favicon generator: one image (PNG, JPG, WebP, SVG, HEIC) or a letter/emoji on a colour in; favicon.ico (16/32/48),
// PNG sizes, apple-touch-icon (opaque), Android icons, site.webmanifest and the HTML snippet out, in one ZIP.
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../../ui/Button.jsx";
import { useFileDrop } from "../../pdf/useFileDrop.js";
import { Group, Row, Seg } from "../BatchTool.jsx";
import { Progress, Stamp } from "../../Progress.jsx";
import { decode, save } from "../../../../lib/image/core.js";
import { checkFile, explainDecodeError, IMAGE_ACCEPT } from "../../../../lib/image/errors.js";
import { makeZip } from "../../../../lib/zip.js";
import { buildSet, drawIcon, htmlSnippet } from "../../../../lib/image/favicon-generator/favicon.js";
import "./favicon.css";

const ACCEPT = `${IMAGE_ACCEPT},image/svg+xml,.svg`;
const FONTS = [["sans", "Clean", '"Inter Variable", Inter, system-ui, sans-serif'], ["serif", "Serif", 'Fraunces, Georgia, serif'], ["mono", "Mono", '"JetBrains Mono Variable", ui-monospace, monospace']];
const PREVIEW = [16, 32, 48, 180];

async function readImage(file) {
  if (/svg/.test(file.type) || /\.svg$/i.test(file.name)) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      // SVGs without a size come in at 0 or 150 px; draw them big so the 512 px icon stays sharp.
      const w = img.naturalWidth || 1024, h = img.naturalHeight || 1024, k = 1024 / Math.max(w, h);
      const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c;
    } catch { throw new Error("This SVG could not be opened. Check it opens in your browser on its own."); } finally { URL.revokeObjectURL(url); }
  }
  try { return await decode(file); } catch (e) { throw new Error(explainDecodeError(e, file)); }
}

function Icon({ size, o, opaque, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const src = drawIcon(size, o, { opaque });
    c.width = size; c.height = size;
    const x = c.getContext("2d"); x.clearRect(0, 0, size, size); x.drawImage(src, 0, 0);
  });
  return <canvas ref={ref} width={size} height={size} style={{ width: size, height: size }} role="img" aria-label={label} />;
}

function Swatch({ value, onChange, label }) {
  return <label className="fv-colour"><input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} /><span>{value}</span></label>;
}

export default function FaviconGenerator() {
  const [o, set] = useState({ kind: "image", text: "P", font: "sans", fg: "#ffffff", bg: "#1f2a14", transparent: true, shape: "square", fit: "fit", pad: 0 });
  const [meta, setMeta] = useState({ name: "", shortName: "", theme: "#1f2a14", themeSame: true });
  const [img, setImg] = useState(null); // { src, name, w, h }
  const [err, setErr] = useState(null);
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const ids = { name: useId(), short: useId(), text: useId(), html: useId() };
  const up = (p) => set((s) => ({ ...s, ...p }));
  const upMeta = (p) => setMeta((s) => ({ ...s, ...p }));
  const theme = meta.themeSame ? o.bg : meta.theme;
  const fontCss = FONTS.find(([id]) => id === o.font)?.[2];
  const icon = { ...o, img: img?.src, font: fontCss };
  const ready = o.kind === "text" ? !!o.text.trim() : !!img;
  const info = { name: meta.name, shortName: meta.shortName, theme, background: o.transparent && o.kind === "image" ? "#ffffff" : o.bg };
  const html = htmlSnippet(info);

  // Letters use the site's fonts; wait for them so the first preview isn't drawn in a fallback font.
  const [, setFontTick] = useState(0);
  useEffect(() => { document.fonts?.load(`800 48px ${fontCss}`, o.text || "A").then(() => setFontTick((t) => t + 1)).catch(() => {}); }, [o.font, o.text]);

  async function pick(file) {
    if (!file) return;
    setErr(null); setStatus("");
    const bad = checkFile(file, { accept: ACCEPT });
    if (bad) return setErr(bad);
    try {
      const src = await readImage(file);
      setImg({ src, name: file.name, w: src.width, h: src.height });
      up({ kind: "image" });
    } catch (e) { setErr(e.message); }
  }
  const drag = useFileDrop((f) => pick(f));

  async function download() {
    setBusy(true); setStatus("Making your icons…");
    try {
      if (o.kind === "text") await document.fonts?.load(`800 48px ${fontCss}`, o.text);
      const files = await buildSet(icon, info);
      save(await makeZip(files), "favicons.zip");
      setStatus(`Saved favicons.zip with ${files.length} files.`);
    } catch (e) { setStatus(`Couldn't make the icons: ${e?.message || e}`); } finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(html); setCopied("HTML copied."); } catch { setCopied("Couldn't copy. Select the text and copy it instead."); }
  }

  const notSquare = img && Math.abs(img.w - img.h) > 1;
  return (
    <div className={`pmx fv${drag ? " drag" : ""}`}>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
      <div className="pm-shell pm-shell-flat"><div className="pm-bar">
        <Group label="Make it from"><Seg label="Make it from" value={o.kind} onChange={(kind) => up({ kind })} options={[["image", "An image"], ["text", "A letter or emoji"]]} /></Group>
        <Row />
        {o.kind === "image" ? (
          <Group label="Image" grow>
            <button type="button" className="btn ghost" onClick={() => input.current?.click()}>{img ? "Change image" : "Choose image"}</button>
            <span className="fv-note">{img ? `${img.name}, ${img.w} × ${img.h} px` : "Square, 512 px or larger. SVG or PNG with transparency works best."}</span>
          </Group>
        ) : (
          <Group label="Text" grow>
            <label className="pm-num fv-text"><input id={ids.text} type="text" value={o.text} maxLength={8} onChange={(e) => up({ text: e.target.value })} aria-label="Letter or emoji, up to 2 characters" /></label>
            <Seg label="Font" value={o.font} onChange={(font) => up({ font })} options={FONTS.map(([id, l]) => [id, l])} />
            <Swatch value={o.fg} onChange={(fg) => up({ fg })} label="Letter colour" />
          </Group>
        )}
        {err && <p className="tk-alert warn fv-err" role="alert">{err}</p>}
        <Row />
        {o.kind === "image" && <Group label="Square"><Seg label="Make it square" value={o.fit} onChange={(fit) => up({ fit })} options={[["fit", "Fit with padding"], ["crop", "Crop to fill"]]} /></Group>}
        <Group label="Padding" grow>
          <input className="pm-range" type="range" min="0" max="30" value={o.pad} onChange={(e) => up({ pad: +e.target.value })} aria-label="Padding" style={{ "--v": `${(o.pad / 30) * 100}%` }} />
          <output className="pm-val">{o.pad}%</output>
        </Group>
        <Row />
        <Group label="Background">
          {o.kind === "image" && <label className="fv-check"><input type="checkbox" checked={o.transparent} onChange={(e) => up({ transparent: e.target.checked })} />Transparent</label>}
          {(!o.transparent || o.kind === "text") && <Swatch value={o.bg} onChange={(bg) => up({ bg })} label="Background colour" />}
        </Group>
        {(!o.transparent || o.kind === "text") && <Group label="Shape"><Seg label="Shape" value={o.shape} onChange={(shape) => up({ shape })} options={[["square", "Square"], ["rounded", "Rounded"], ["circle", "Circle"]]} /></Group>}
      </div></div>

      <div className="fv-work">
        <section className="tk-card fv-prev" aria-label="Preview at real size">
          <h2 className="fv-h">Preview at real size</h2>
          {o.kind === "image" && !img ? (
            <div className={`fv-drop wb-drop${drag ? " on" : ""}`}>
              <p>{drag ? "Drop it. Nothing leaves your device." : "Drop a logo or image here"}</p>
              <button type="button" className="btn primary" onClick={() => input.current?.click()}>Choose image</button>
            </div>
          ) : (
            <>
              <div className="fv-mocks tp-land" aria-hidden="true">
                <div className="fv-mock">
                  <div className="fv-win"><div className="fv-tab"><Icon size={16} o={icon} label="" /><span>{meta.name || "My website"}</span><i>×</i></div><div className="fv-page"><b /><b /><b /></div></div>
                  <small>Browser tab</small>
                </div>
                <div className="fv-mock">
                  <div className="fv-phone"><div className="fv-app"><Icon size={60} o={icon} opaque label="" /><span>{meta.shortName || meta.name || "Website"}</span></div><i /><i /><i /><i /><i /></div>
                  <small>Phone home screen</small>
                </div>
              </div>
              <ul className="fv-sizes">
                {PREVIEW.map((n) => <li key={n}><Icon size={n} o={icon} opaque={n === 180} label={`${n} by ${n} pixel icon${n === 180 ? " (Apple touch icon, opaque)" : ""}`} /><span>{n} px</span></li>)}
              </ul>
              {notSquare && <p className="fv-note">This image isn't square, so it is {o.fit === "crop" ? "cropped to the middle" : "padded"}.</p>}
              {o.kind === "image" && o.transparent && <p className="fv-note">The Apple touch icon gets a white background, because iPhones turn transparency black.</p>}
            </>
          )}
        </section>

        <section className="tk-card wb-panel lift fv-out" aria-label="Download">
          <h2 className="fv-h">Your files</h2>
          <div className="fv-fields">
            <label htmlFor={ids.name}>Site name <small>(for the manifest)</small></label>
            <input id={ids.name} className="fv-input" type="text" value={meta.name} maxLength={60} placeholder="My website" onChange={(e) => upMeta({ name: e.target.value })} />
            <label htmlFor={ids.short}>Short name <small>(under the home-screen icon)</small></label>
            <input id={ids.short} className="fv-input" type="text" value={meta.shortName} maxLength={20} placeholder="Website" onChange={(e) => upMeta({ shortName: e.target.value })} />
            <span className="fv-lab">Theme colour</span>
            <div className="fv-theme">
              <label className="fv-check"><input type="checkbox" checked={meta.themeSame} onChange={(e) => upMeta({ themeSame: e.target.checked, theme: o.bg })} />Same as background</label>
              {!meta.themeSame && <Swatch value={meta.theme} onChange={(t) => upMeta({ theme: t })} label="Theme colour" />}
            </div>
          </div>
          <p className="fv-note">favicon.ico (16, 32 and 48 px), favicon-16x16.png, favicon-32x32.png, apple-touch-icon.png (180 px), android-chrome-192x192.png, android-chrome-512x512.png, site.webmanifest and the HTML below.</p>
          <div className="fv-btns">
            <button type="button" className={`btn ${ready ? "primary" : "ghost"}`} onClick={download} disabled={!ready || busy}>Download ZIP</button>
          </div>
          {busy && <Progress label="Making your icons" />}
          <p className="fv-status" role="status" aria-live="polite">{/^Saved/.test(status) && <><Stamp /> </>}{status}</p>
        </section>

        <div className="tk-card fv-html">
          <div className="fv-html-top">
            <label className="fv-h" htmlFor={ids.html}>Paste this into your page's &lt;head&gt;</label>
            <Button variant="outline" onClick={copy}>Copy HTML</Button>
          </div>
          <textarea id={ids.html} className="fv-code" readOnly value={html} rows={6} spellCheck={false} />
          <p className="fv-status" role="status" aria-live="polite">{copied}</p>
        </div>
      </div>
    </div>
  );
}
