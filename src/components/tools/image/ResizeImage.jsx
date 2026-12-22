// Resize image: exact px, percent, or presets (social, passport), with fit / crop / pad.
import { useState } from "react";
import BatchTool, { Group, Row, Seg } from "./BatchTool.jsx";
import { Select } from "../../ui/Select.jsx";
import { encode, EXT, layout, outName, PRESETS } from "../../../lib/image/core.js";

async function process(src, file, o) {
  let w, h, mode = o.fit;
  if (o.unit === "percent") { w = src.width * o.pct / 100; h = src.height * o.pct / 100; mode = "stretch"; }
  else if (o.lock && o.unit === "px") {
    // Only one box matters when the ratio is locked: scale to width (or height if width empty).
    if (o.w) { w = o.w; h = (src.height * o.w) / src.width; } else { h = o.h || src.height; w = (src.width * h) / src.height; }
    mode = "stretch";
  } else { w = o.w || src.width; h = o.h || src.height; }
  const lay = layout(src.width, src.height, w, h, mode);
  const mime = o.format === "same" ? (["image/png", "image/webp"].includes(file.type) ? file.type : "image/jpeg") : o.format;
  const blob = await encode(src, { lay, mime, quality: 0.92, bg: mode === "pad" ? o.bg : undefined });
  return { blob, w: lay.w, h: lay.h, outName: outName(file.name, EXT[mime], `-${lay.w}x${lay.h}`) };
}

/** @param {{ preset?: { preset?: string, only?: string[] } }} props  preset: start preset id; only: limit the preset list */
export default function ResizeImage({ preset: pv = {} } = {}) {
  const start = PRESETS.find((p) => p.id === pv.preset) || PRESETS[0];
  const list = pv.only ? PRESETS.filter((p) => pv.only.includes(p.id)) : PRESETS;
  const [o, set] = useState({ unit: "px", w: start.w, h: start.h, lock: false, pct: 50, fit: start.mode, bg: "#ffffff", format: "same", preset: start.id });
  const up = (p) => set((s) => ({ ...s, preset: "", ...p }));
  const options = (
    <>
      <Group label="Preset" grow>
        <Select label="Preset" className="pm-sel pm-sel-wide" value={o.preset || "custom"} onChange={(id) => { const p = PRESETS.find((x) => x.id === id); if (p) set((s) => ({ ...s, unit: "px", lock: false, w: p.w, h: p.h, fit: p.mode, preset: p.id })); }}
          options={[...list.map((p) => ({ value: p.id, label: `${p.label} · ${p.w}×${p.h}` })), { value: "custom", label: "Custom size" }]} />
      </Group>
      <Group label="Size">
        <Seg label="Unit" value={o.unit} onChange={(unit) => up({ unit })} options={[["px", "px"], ["percent", "%"]]} />
        {o.unit === "px" ? <>
          <label className="pm-num"><input type="number" inputMode="numeric" min="1" value={o.w || ""} placeholder="auto" onChange={(e) => up({ w: +e.target.value || 0 })} aria-label="Width in pixels" /><span>W</span></label>
          <button type="button" className={`pm-link wb-btn${o.lock ? " on" : ""}`} aria-pressed={o.lock} onClick={() => up({ lock: !o.lock })} title={o.lock ? "Proportions locked" : "Lock proportions"} aria-label="Keep proportions">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 1 1 0 10h-2" />{o.lock && <path d="M8 12h8" />}</svg>
          </button>
          <label className="pm-num"><input type="number" inputMode="numeric" min="1" value={o.lock && o.w ? "" : o.h || ""} placeholder="auto" onChange={(e) => up({ h: +e.target.value || 0 })} disabled={o.lock && !!o.w} aria-label="Height in pixels" /><span>H</span></label>
        </> : <>
          <input className="pm-range" type="range" min="5" max="200" step="5" value={o.pct} onChange={(e) => up({ pct: +e.target.value })} aria-label="Scale" style={{ "--v": `${(o.pct - 5) / 1.95}%` }} />
          <output className="pm-val">{o.pct}%</output>
        </>}
      </Group>
      <Row />
      {o.unit === "px" && !o.lock && <Group label="Fit">
        <Seg label="Fit" value={o.fit} onChange={(fit) => up({ fit })} options={[["crop", "Crop"], ["pad", "Pad"], ["fit", "Fit"], ["stretch", "Stretch"]]} />
        {o.fit === "pad" && <label className="pm-swatch" title="Pad colour"><input type="color" value={o.bg} onChange={(e) => up({ bg: e.target.value })} aria-label="Pad colour" /><span style={{ background: o.bg }} /></label>}
      </Group>}
      <Group label="Format"><Select label="Format" className="pm-sel" value={o.format} onChange={(format) => up({ format })} options={[{ value: "same", label: "Keep original" }, { value: "image/jpeg", label: "JPG" }, { value: "image/png", label: "PNG" }, { value: "image/webp", label: "WebP" }]} /></Group>
    </>
  );
  return <BatchTool opts={o} process={process} options={options} zipName="resized-images.zip" verb="resized"
    hero={{ title: "Drop photos to resize them", facts: [["Presets.", "Instagram, YouTube, LinkedIn and passport sizes."], ["Crop or pad.", "Fill the frame, or keep the whole photo."], ["Private.", "Runs on your device, nothing uploaded."]] }} />;
}
