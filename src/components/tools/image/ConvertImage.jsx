// Convert image: HEIC/PNG/JPG/WebP/AVIF/GIF/BMP in, JPG/PNG/WebP/AVIF out. Full resolution.
import { useEffect, useState } from "react";
import BatchTool, { Group, Seg } from "./BatchTool.jsx";
import { canEncodeAvif, encode, EXT, outName } from "../../../lib/image/core.js";

async function process(src, file, o) {
  const blob = await encode(src, { mime: o.format, quality: o.quality / 100 });
  return { blob, w: src.width, h: src.height, outName: outName(file.name, EXT[o.format]) };
}

/** @param {{ preset?: { format?: string, quality?: number } }} props */
export default function ConvertImage({ preset = {} } = {}) {
  const [o, set] = useState({ format: "image/jpeg", quality: 92, ...preset });
  const [avif, setAvif] = useState(false);
  useEffect(() => { canEncodeAvif().then(setAvif); }, []);
  const fmts = [["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"], ...(avif ? [["image/avif", "AVIF"]] : [])];
  const options = (
    <>
      <Group label="Convert to"><Seg label="Format" value={o.format} onChange={(format) => set((s) => ({ ...s, format }))} options={fmts} /></Group>
      {o.format !== "image/png" && <Group label="Quality" grow>
        <input className="pm-range" type="range" min="40" max="100" value={o.quality} onChange={(e) => set((s) => ({ ...s, quality: +e.target.value }))} aria-label="Quality" style={{ "--v": `${(o.quality - 40) / 0.6}%` }} />
        <output className="pm-val">{o.quality}%</output>
      </Group>}
    </>
  );
  return <BatchTool opts={o} process={process} options={options} zipName="converted-images.zip" verb="converted"
    hero={{ title: "Drop photos to convert them", facts: [["HEIC to JPG.", "Open iPhone photos on any computer."], ["PNG, JPG, WebP" + (avif ? ", AVIF." : "."), "Full resolution, batch with ZIP."], ["Private.", "Nothing is uploaded."]] }} />;
}
