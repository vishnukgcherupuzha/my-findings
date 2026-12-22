// Convert image: HEIC/PNG/JPG/WebP/AVIF/GIF/BMP in, JPG/PNG/WebP/AVIF out. Full resolution.
// Preset pages pass `preset` ({ format, quality, from?, fill?, metaNote? }): `from` tailors the hero and the picker,
// `fill` sets the JPG background ("picker" shows the colour control from the start).
import { useCallback, useEffect, useId, useState } from "react";
import BatchTool, { ACCEPT, Group, Row, Seg } from "./BatchTool.jsx";
import { canEncodeAvif, draw, encode, EXT, layout, outName } from "../../../lib/image/core.js";
import { webpNote } from "../../../lib/image/convert/webp-anim.js";

const LABEL = { "image/heic": "HEIC", "image/heif": "HEIF", "image/png": "PNG", "image/jpeg": "JPG", "image/webp": "WebP", "image/avif": "AVIF", "image/gif": "GIF", "image/bmp": "BMP" };
const ACC = { "image/heic": ".heic,.heif,image/heic,image/heif", "image/heif": ".heic,.heif,image/heic,image/heif", "image/jpeg": "image/jpeg,.jpg,.jpeg" };
const SWATCHES = [["#ffffff", "White"], ["#000000", "Black"], ["#e6e6e6", "Light grey"]];
const NO_ALPHA = /^image\/(jpeg|heic|heif|bmp)$/;

/** Any see-through pixel? Checked on a 64px copy, so it costs almost nothing. */
function hasAlpha(src) {
  const c = draw(src, layout(src.width, src.height, 64, 64, "fit"));
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

const join = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0]);

/** @param {{ preset?: { format?: string, quality?: number, from?: string[], fill?: string, metaNote?: boolean } }} props */
export default function ConvertImage({ preset = {} } = {}) {
  const { from, fill, ...start } = preset;
  delete start.metaNote; // the metadata line is always shown
  const picker = fill === "picker";
  const [o, set] = useState({ format: "image/jpeg", quality: 92, bg: fill && !picker ? fill : "#ffffff", ...start });
  const [custom, setCustom] = useState("#1f6feb");
  const [alpha, setAlpha] = useState(false);
  const [avif, setAvif] = useState(false);
  const name = useId();
  useEffect(() => { canEncodeAvif().then(setAvif); }, []);

  const process = useCallback(async (src, file, opts) => {
    const jpg = opts.format === "image/jpeg";
    const a = jpg && !NO_ALPHA.test(file.type) && hasAlpha(src);
    if (a) setAlpha(true);
    const blob = await encode(src, { mime: opts.format, quality: opts.quality / 100, bg: jpg ? opts.bg : undefined });
    const note = [await webpNote(file), a && "transparency filled"].filter(Boolean).join(" · ") || undefined;
    return { blob, w: src.width, h: src.height, outName: outName(file.name, EXT[opts.format]), hasAlpha: a, note };
  }, []);

  const fmts = [["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"], ...(avif ? [["image/avif", "AVIF"]] : [])];
  const isCustom = !SWATCHES.some(([v]) => v === o.bg);
  const setBg = (bg) => set((s) => ({ ...s, bg }));
  const options = (
    <>
      <Group label="Convert to"><Seg label="Format" value={o.format} onChange={(format) => set((s) => ({ ...s, format }))} options={fmts} /></Group>
      {o.format !== "image/png" && <Group label="Quality" grow>
        <input className="pm-range" type="range" min="40" max="100" value={o.quality} onChange={(e) => set((s) => ({ ...s, quality: +e.target.value }))} aria-label="Quality" style={{ "--v": `${(o.quality - 40) / 0.6}%` }} />
        <output className="pm-val">{o.quality}%</output>
      </Group>}
      {o.format === "image/jpeg" && (picker || alpha) && <>
        <Row />
        <Group label="Background">
          <div className="pm-fill" role="radiogroup" aria-label="Background for transparent areas">
            <div className="pm-fill-seg wb-seg">
              {SWATCHES.map(([v, t]) => (
                <label key={v} className={`pm-fsw${o.bg === v ? " on" : ""}`}>
                  <input type="radio" name={name} value={v} checked={o.bg === v} onChange={() => setBg(v)} />
                  <span className="pm-fsw-c" style={{ background: v }} aria-hidden="true" />{t}
                </label>
              ))}
              <label className={`pm-fsw${isCustom ? " on" : ""}`}>
                <input type="radio" name={name} value="custom" checked={isCustom} onChange={() => setBg(custom)} />
                <span className="pm-fsw-c" style={{ background: custom }} aria-hidden="true" />Custom
              </label>
            </div>
            <input type="color" className="pm-fsw-pick" value={custom} aria-label="Custom background colour"
              onChange={(e) => { setCustom(e.target.value); setBg(e.target.value); }} />
          </div>
        </Group>
      </>}
      <Row />
      <p className="pm-meta-note">Location, camera details and other metadata are removed. The photo is turned the right way up first.</p>
    </>
  );
  const labels = from?.length ? [...new Set(from.map((m) => LABEL[m] ?? m))] : null;
  const accept = from?.length ? [...new Set(from.flatMap((m) => (ACC[m] ?? `${m},.${EXT[m] ?? m.split("/")[1]}`).split(",")))].join(",") : ACCEPT;
  const out = fmts.find(([v]) => v === o.format)?.[1] ?? "JPG";
  return <BatchTool opts={o} process={process} options={options} zipName="converted-images.zip" verb="converted" accept={accept}
    hero={{ title: labels ? `Drop ${join(labels)} photos to turn them into ${out}` : "Drop photos to convert them",
      facts: labels
        ? [["Full resolution.", "Same width and height, turned the right way up."], ["Batch.", "Convert many at once and download a ZIP."]]
        : [["HEIC to JPG.", "Open iPhone photos on any computer."], ["PNG, JPG, WebP" + (avif ? ", AVIF." : "."), "Full resolution, batch with ZIP."]] }} />;
}
