import { useContext, useEffect, useRef, useState } from "react";
import { NumGesture } from "./numGesture.js";

/* Number field, Figma style:
   - drag the label left/right to scrub (Shift = x10, Alt = x0.1)
   - up/down arrows on the right, press and hold to repeat
   - Arrow keys in the input (Shift = x10), Enter or Esc to finish
   Each gesture (one scrub, one hold, one typing session) is a single undo step via NumGesture. */

const decimals = (step) => (String(step).split(".")[1] || "").length;

export function NumberField({ label, value, onChange, step = 1, min, max, suffix, title }) {
  const g = useContext(NumGesture);
  const cur = useRef(+value || 0);
  const [draft, setDraft] = useState(null); // text while typing
  const timer = useRef(null);
  useEffect(() => { cur.current = +value || 0; }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const fix = (v) => {
    const d = Math.max(decimals(step), 0);
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    return Math.round(c * 10 ** d) / 10 ** d;
  };
  const apply = (v) => { if (!Number.isFinite(v)) return; const n = fix(v); cur.current = n; onChange(n); };
  const bump = (dir, mult = 1) => apply(cur.current + dir * step * mult);

  // Press and hold: one step now, then repeat until release.
  const hold = (dir) => (e) => {
    e.preventDefault();
    if (e.button !== 0) return;
    g.begin();
    const mult = e.shiftKey ? 10 : 1;
    bump(dir, mult);
    let delay = 380;
    const tick = () => { bump(dir, mult); delay = Math.max(40, delay * 0.8); timer.current = setTimeout(tick, delay); };
    timer.current = setTimeout(tick, delay);
    const stop = () => { clearTimeout(timer.current); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); g.end(); };
    addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
  };

  // Scrub: drag the label horizontally.
  const scrub = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX, start = cur.current;
    let moved = false;
    document.body.classList.add("ui-scrubbing");
    const mm = (ev) => {
      const dx = ev.clientX - sx;
      if (!moved && Math.abs(dx) < 2) return;
      if (!moved) { moved = true; g.begin(); }
      const mult = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      apply(start + Math.round(dx / 2) * step * mult);
    };
    const up = () => {
      document.body.classList.remove("ui-scrubbing");
      removeEventListener("pointermove", mm); removeEventListener("pointerup", up);
      if (moved) g.end(); else e.currentTarget?.parentElement?.querySelector("input")?.select();
    };
    addEventListener("pointermove", mm); addEventListener("pointerup", up);
  };

  const shown = draft ?? (value ?? "");
  return (
    <div className="ui-num" title={title}>
      <span className="ui-num-label" onPointerDown={scrub} title="Drag to adjust">{label}</span>
      <input type="text" inputMode="decimal" value={shown} aria-label={typeof label === "string" ? label : title}
        onFocus={(e) => { g.begin(); setDraft(String(value ?? "")); e.target.select(); }}
        onBlur={() => { setDraft(null); g.end(); }}
        onChange={(e) => { const t = e.target.value; setDraft(t); const n = parseFloat(t); if (t.trim() !== "" && Number.isFinite(n)) apply(n); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); bump(e.key === "ArrowUp" ? 1 : -1, e.shiftKey ? 10 : 1); setDraft(String(cur.current)); }
          else if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }} />
      {suffix && <span className="ui-num-suffix">{suffix}</span>}
      <span className="ui-num-steps">
        <button type="button" tabIndex={-1} aria-label={`Increase ${label}`} disabled={max != null && +value >= max} onPointerDown={hold(1)}>
          <svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 5 5 1l4 4" /></svg>
        </button>
        <button type="button" tabIndex={-1} aria-label={`Decrease ${label}`} disabled={min != null && +value <= min} onPointerDown={hold(-1)}>
          <svg viewBox="0 0 10 6" aria-hidden="true"><path d="m1 1 4 4 4-4" /></svg>
        </button>
      </span>
    </div>
  );
}
