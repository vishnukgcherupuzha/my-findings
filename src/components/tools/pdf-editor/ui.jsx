import { NumGesture } from "./numGesture.js";
import { useContext, useEffect, useRef, useState } from "react";
// shadcn/ui-style components for the editor, built on the same Radix primitives shadcn uses,
// styled with the site's tokens (the site has no Tailwind, so we keep shadcn's structure and a11y
// but swap utility classes for ui.css).
import { ColorPicker } from "./ColorPicker.jsx";
import { eyedrop, hasNativeEyedropper, pushRecent, toHex } from "./color.js";
import { Popover as P, Select as S, Slider as Sl, Switch as Sw, ToggleGroup as TG, Tooltip as T } from "radix-ui";

const Chevron = () => <svg className="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
const Check = () => <svg className="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17 19 7.5" /></svg>;

/* Select: options = [{ value, label, style? }] */
export function Select({ value, onChange, options, placeholder, label, className = "" }) {
  return (
    <S.Root value={value} onValueChange={onChange}>
      <S.Trigger className={`ui-select ${className}`} aria-label={label}>
        <S.Value placeholder={placeholder} />
        <S.Icon asChild><Chevron /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content className="ui-pop ui-select-pop" position="popper" sideOffset={6} align="start">
          <S.Viewport className="ui-select-vp">
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="ui-item">
                <S.ItemText><span style={o.style}>{o.label}</span></S.ItemText>
                <S.ItemIndicator className="ui-item-check"><Check /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

/* Switch row: label on the left, switch on the right, whole row clickable. */
export function SwitchRow({ checked, onChange, children, hint }) {
  return (
    <label className="ui-switch-row">
      <span className="ui-switch-text">{children}{hint && <small>{hint}</small>}</span>
      <Sw.Root className="ui-switch" checked={checked} onCheckedChange={onChange}><Sw.Thumb className="ui-switch-thumb" /></Sw.Root>
    </label>
  );
}

/* Segmented control. type="single" => value string, "multiple" => string[]. */
export function Segmented({ type = "single", value, onChange, items, label, className = "" }) {
  return (
    <TG.Root type={type} value={value} onValueChange={(v) => { if (type === "multiple" || v) onChange(v); }} className={`ui-seg ${className}`} aria-label={label}>
      {items.map((it) => (
        <Tip key={it.value} label={it.title}>
          <TG.Item value={it.value} className="ui-seg-item" aria-label={it.title}>{it.icon}</TG.Item>
        </Tip>
      ))}
    </TG.Root>
  );
}

export function Slider({ value, onChange, onStart, min = 0, max = 1, step = 0.01, label }) {
  return (
    <Sl.Root className="ui-slider" value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} onPointerDown={onStart} aria-label={label}>
      <Sl.Track className="ui-slider-track"><Sl.Range className="ui-slider-range" /></Sl.Track>
      <Sl.Thumb className="ui-slider-thumb" aria-label={label} />
    </Sl.Root>
  );
}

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

export function Tip({ label, children, side = "top" }) {
  if (!label) return children;
  return (
    <T.Root delayDuration={350}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal><T.Content className="ui-tip" side={side} sideOffset={6}>{label}</T.Content></T.Portal>
    </T.Root>
  );
}
export const TipProvider = T.Provider;

/* Colour field (Figma style): one aligned row with the current colour + hex, and an eyedropper.
   Clicking the chip opens a popover beside the panel with presets and a full picker.
   While the popover is open every change is one undo step (onOpen -> checkpoint, onChange(c, {live:true})). */
export function ColorField({ value, onChange, onOpen, swatches, allowNone, label }) {
  const [offset, setOffset] = useState(14);
  const hex = toHex(value);
  const none = !hex;
  const commit = (c) => onChange(c, { live: true });
  return (
    <div className="ui-color-row">
      <P.Root onOpenChange={(o) => { if (o) onOpen?.(); }}>
        <P.Trigger asChild>
          <button type="button" className="ui-color-chip"
            onPointerDown={(e) => {
              // Open beside the whole side panel, not over it: offset = distance from the chip to the panel edge.
              const panel = e.currentTarget.closest("aside");
              if (panel) setOffset(e.currentTarget.getBoundingClientRect().left - panel.getBoundingClientRect().left + 10);
            }} aria-label={`${label}: ${none ? "none" : hex}`}>
            <span className={`ui-color-dot${none ? " none" : ""}`} style={none ? undefined : { background: hex }} />
            <span className="ui-color-hex">{none ? "None" : hex.slice(1)}</span>
          </button>
        </P.Trigger>
        <P.Portal>
          <P.Content className="ui-pop ui-color-pop" side="left" align="center" sideOffset={offset} collisionPadding={12}
            onOpenAutoFocus={(e) => e.preventDefault()}>
            <div className="ui-color-presets" role="radiogroup" aria-label={`${label} presets`}>
              {allowNone && <button type="button" role="radio" aria-checked={none} className="ui-sw ui-sw-none" title="None" onClick={() => commit("transparent")} />}
              {swatches.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={hex === c.toUpperCase()} className="ui-sw" style={{ "--c": c }} title={c.toUpperCase()} onClick={() => commit(c)} />
              ))}
            </div>
            <ColorPicker value={hex || "#FFFFFF"} onChange={commit} />
          </P.Content>
        </P.Portal>
      </P.Root>
      <Tip label={hasNativeEyedropper ? "Pick from screen" : "Pick from page"}>
        <button type="button" className="ui-icon-btn" aria-label={`Pick ${label.toLowerCase()} from the page`}
          onClick={async () => { onOpen?.(); const c = await eyedrop(); if (c) { pushRecent(c); onChange(c, { live: true }); } }}>
          <svg className="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6.5 3 3M4 20l1.5-4.5L15 6l3-3 3 3-3 3-9.5 9.5z" /></svg>
        </button>
      </Tip>
    </div>
  );
}

