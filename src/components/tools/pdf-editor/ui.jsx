import { useState } from "react";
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

/* Number input with a leading label; arrow keys step (Shift = x10). */
export function NumberField({ label, value, onChange, step = 1, min, max, suffix, title }) {
  const set = (v) => { if (Number.isFinite(v)) onChange(Math.round(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)) * 100) / 100); };
  return (
    <div className="ui-num" title={title}>
      <span className="ui-num-label">{label}</span>
      <input type="number" inputMode="decimal" step={step} min={min} max={max} value={value ?? ""}
        onChange={(e) => e.target.value !== "" && set(+e.target.value)}
        onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); set((+value || 0) + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); } }} />
      {suffix && <span className="ui-num-suffix">{suffix}</span>}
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

