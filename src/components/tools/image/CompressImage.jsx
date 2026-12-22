// Compress image: target size in KB (quality search + downscale) or a fixed quality.
import { useState } from "react";
import BatchTool, { Group, Row, Seg } from "./BatchTool.jsx";
import { Select } from "../../ui/Select.jsx";
import { stripMetadata } from "../../../lib/metadata/strip.js";
import { capSize, encode, encodeUnder, EXT, outName } from "../../../lib/image/core.js";

/** Already under the target size: the original picture, untouched, minus its hidden data (location, camera). */
async function keepOriginal(src, file, kb) {
  const { bytes, removed } = stripMetadata(new Uint8Array(await file.arrayBuffer()));
  const blob = removed.length && bytes.length <= file.size ? new Blob([bytes], { type: file.type }) : file;
  return { blob, w: src.width, h: src.height, outName: file.name, kept: true, note: `Already under ${kb} KB, original kept` };
}

async function process(src, file, o) {
  // Nothing to shrink: keep the original, unless a format was picked on purpose or the picture is over the max side.
  if (o.mode === "target" && file.size <= o.kb * 1024 && /^image\/(jpeg|png|webp)$/.test(file.type)
    && (!o.picked || o.format === "same" || o.format === file.type) && (!o.maxSide || Math.max(src.width, src.height) <= o.maxSide)) {
    try { return await keepOriginal(src, file, o.kb); } catch { /* odd file: compress it as usual */ }
  }
  const mime = o.format === "same" ? (["image/png", "image/webp"].includes(file.type) ? file.type : "image/jpeg") : o.format;
  const ext = EXT[mime];
  if (o.mode === "target") {
    const r = await encodeUnder(src, o.kb * 1024, { mime, maxSide: o.maxSide || undefined });
    return { blob: r.blob, w: r.w, h: r.h, outName: outName(file.name, ext, "-compressed"), note: r.missed ? `couldn't reach ${o.kb} KB` : mime === "image/png" ? "PNG" : `quality ${Math.round(r.quality * 100)}` };
  }
  const { w, h } = capSize(src.width, src.height, o.maxSide || undefined);
  const blob = await encode(src, { w, h, mime, quality: o.quality / 100 });
  return { blob, w, h, outName: outName(file.name, ext, "-compressed") };
}

/** @param {{ preset?: { kb?: number } }} props  preset: landing-page defaults (see src/picmendVariants.js) */
export default function CompressImage({ preset = {} } = {}) {
  const [o, set] = useState({ mode: "target", kb: 200, quality: 75, format: "image/jpeg", maxSide: 0, ...preset });
  const up = (p) => set((s) => ({ ...s, ...p }));
  const presets = preset.kb === 20 ? [20, 50, 100, 200, 500] : [50, 100, 200, 500, 1000];
  const options = (
    <>
      <Group label="Shrink by"><Seg label="Shrink by" value={o.mode} onChange={(mode) => up({ mode })} options={[["target", "Target size"], ["quality", "Quality"]]} /></Group>
      {o.mode === "target" ? (
        <Group label="Under" grow>
          <Seg label="Target size" value={presets.includes(o.kb) ? o.kb : "custom"} onChange={(kb) => kb !== "custom" && up({ kb })} options={presets.map((k) => [k, k >= 1000 ? "1 MB" : `${k} KB`])} />
          <label className="pm-num"><input type="number" inputMode="numeric" min="5" step="10" value={o.kb} onChange={(e) => up({ kb: Math.max(5, +e.target.value || 5) })} aria-label="Custom size in KB" /><span>KB</span></label>
        </Group>
      ) : (
        <Group label="Quality" grow>
          <input className="pm-range" type="range" min="10" max="100" value={o.quality} onChange={(e) => up({ quality: +e.target.value })} aria-label="Quality" style={{ "--v": `${(o.quality - 10) / 0.9}%` }} />
          <output className="pm-val">{o.quality}%</output>
        </Group>
      )}
      <Row />
      <Group label="Format"><Select label="Format" className="pm-sel" value={o.format} onChange={(format) => up({ format, picked: true })} options={[{ value: "image/jpeg", label: "JPG" }, { value: "image/webp", label: "WebP" }, { value: "image/png", label: "PNG" }, { value: "same", label: "Keep original" }]} /></Group>
      <Group label="Max side"><Select label="Max width or height" className="pm-sel" value={String(o.maxSide)} onChange={(v) => up({ maxSide: +v })} options={[{ value: "0", label: "Original" }, ...[3840, 2560, 1920, 1280, 1024, 800].map((n) => ({ value: String(n), label: `${n} px` }))]} /></Group>
    </>
  );
  return <BatchTool opts={o} process={process} options={options} zipName="compressed-images.zip" verb="compressed"
    hero={{ title: "Drop photos to shrink them", facts: [["Hit a size.", "Pick 100 KB or 200 KB for forms and email."], ["Batch.", "Do a whole folder, get a ZIP."], ["No location.", "GPS data is dropped."]] }} />;
}
