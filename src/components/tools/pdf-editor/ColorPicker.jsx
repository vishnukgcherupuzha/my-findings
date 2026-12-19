// Full colour picker: saturation/brightness square, hue slider, hex + RGB fields, opacity-free
// (the editor has a separate opacity control), recent colours, and an eyedropper that samples
// anything on screen (EyeDropper API) or, where unsupported, any point on the PDF pages.
import { useEffect, useRef, useState } from "react";
import { eyedrop, hasNativeEyedropper, hexToRgb, hsvToRgb, pushRecent, readRecent, rgbToHex, rgbToHsv, toHex } from "./color.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- picker panel ---------- */
export function ColorPicker({ value, onChange, onDone }) {
  const start = hexToRgb(toHex(value) || "#000000");
  const [hsv, setHsv] = useState(() => rgbToHsv(...start));
  const [hex, setHex] = useState(() => rgbToHex(...start).slice(1));
  const [recent] = useState(readRecent);
  const committed = useRef(toHex(value));

  // Keep the picker in sync when the value changes from outside (undo, swatch click).
  const ext = toHex(value);
  const [lastExt, setLastExt] = useState(ext);
  if (ext !== lastExt) {
    setLastExt(ext);
    if (ext && ext !== rgbToHex(...hsvToRgb(...hsv))) { const rgb = hexToRgb(ext); setHsv(rgbToHsv(...rgb)); setHex(ext.slice(1)); }
  }

  const emit = (h, s, v) => {
    const out = rgbToHex(...hsvToRgb(h, s, v));
    setHsv([h, s, v]); setHex(out.slice(1)); committed.current = out; onChange(out);
  };
  const drag = (e, fn) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    const at = (ev) => { const r = el.getBoundingClientRect(); fn(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); };
    at(e);
    const mm = (ev) => at(ev);
    const up = () => { el.removeEventListener("pointermove", mm); el.removeEventListener("pointerup", up); };
    el.addEventListener("pointermove", mm); el.addEventListener("pointerup", up);
  };
  useEffect(() => () => pushRecent(committed.current), []);

  const [h, s, v] = hsv;
  const rgb = hsvToRgb(h, s, v).map(Math.round);
  const nudge = (e, fn) => { if (!e.key.startsWith("Arrow")) return; e.preventDefault(); const n = e.shiftKey ? 0.1 : 0.01; fn(n); };

  return (
    <div className="cp">
      <div className="cp-sv" style={{ "--hue": `hsl(${h} 100% 50%)` }} onPointerDown={(e) => drag(e, (x, y) => emit(h, x, 1 - y))}
        tabIndex={0} role="slider" aria-label="Saturation and brightness" aria-valuetext={`${Math.round(s * 100)}% saturation, ${Math.round(v * 100)}% brightness`}
        onKeyDown={(e) => nudge(e, (n) => emit(h, clamp(s + (e.key === "ArrowRight" ? n : e.key === "ArrowLeft" ? -n : 0), 0, 1), clamp(v + (e.key === "ArrowUp" ? n : e.key === "ArrowDown" ? -n : 0), 0, 1)))}>
        <i className="cp-sv-thumb" style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: `#${hex}` }} />
      </div>

      <div className="cp-row">
        <button type="button" className="cp-drop" title={hasNativeEyedropper ? "Pick a colour from the screen" : "Pick a colour from the page"} aria-label="Eyedropper"
          onClick={async () => { const c = await eyedrop(); if (c) { const r = hexToRgb(c); const n = rgbToHsv(...r); emit(...n); } }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m19 5-2-2-4.5 4.5-1.5-1.5-1.4 1.4 1.5 1.5L4 16v4h4l7.1-7.1 1.5 1.5 1.4-1.4-1.5-1.5L21 7z" /></svg>
        </button>
        <div className="cp-hue" onPointerDown={(e) => drag(e, (x) => emit(x * 360, s, v))}
          tabIndex={0} role="slider" aria-label="Hue" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h)}
          onKeyDown={(e) => nudge(e, (n) => emit((h + (e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1) * n * 360 + 360) % 360, s, v))}>
          <i className="cp-hue-thumb" style={{ left: `${(h / 360) * 100}%`, background: `hsl(${h} 100% 50%)` }} />
        </div>
      </div>

      <div className="cp-fields">
        <label className="cp-hex">
          <span>#</span>
          <input value={hex} maxLength={6} spellCheck={false} aria-label="Hex colour"
            onChange={(e) => { const t = e.target.value.replace(/[^0-9a-f]/gi, "").toUpperCase(); setHex(t); if (t.length === 6) { const n = rgbToHsv(...hexToRgb(t)); setHsv(n); committed.current = `#${t}`; onChange(`#${t}`); } }}
            onKeyDown={(e) => { if (e.key === "Enter") onDone?.(); }} />
        </label>
        {["R", "G", "B"].map((k, i) => (
          <label className="cp-ch" key={k}>
            <input type="number" min={0} max={255} value={rgb[i]} aria-label={k}
              onChange={(e) => { const next = [...rgb]; next[i] = clamp(+e.target.value || 0, 0, 255); emit(...rgbToHsv(...next)); }} />
            <span>{k}</span>
          </label>
        ))}
      </div>

      {recent.length > 0 && (
        <div className="cp-recent">
          <span>Recent</span>
          <div>
            {recent.map((c) => <button type="button" key={c} className="cp-rc" style={{ background: c }} title={c} aria-label={`Use ${c}`} onClick={() => emit(...rgbToHsv(...hexToRgb(c)))} />)}
          </div>
        </div>
      )}
    </div>
  );
}
