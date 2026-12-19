// shadcn/ui-style components for the editor, built on the same Radix primitives shadcn uses,
// styled with the site's tokens (the site has no Tailwind, so we keep shadcn's structure and a11y
// but swap utility classes for ui.css).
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

/* Colour field: a row of swatches plus a popover with a full picker and hex input. */
export function ColorField({ value, onChange, swatches, allowNone, label }) {
  const isHex = /^#[0-9a-f]{6}$/i.test(value || "");
  const custom = value && value !== "transparent" && !swatches.some((c) => c.toLowerCase() === value.toLowerCase());
  return (
    <div className="ui-colors" role="radiogroup" aria-label={label}>
      {allowNone && (
        <Tip label="None"><button type="button" role="radio" aria-checked={value === "transparent"} className="ui-sw ui-sw-none" onClick={() => onChange("transparent")} /></Tip>
      )}
      {swatches.map((c) => (
        <Tip key={c} label={c.toUpperCase()}>
          <button type="button" role="radio" aria-checked={value?.toLowerCase() === c.toLowerCase()} className="ui-sw" style={{ "--c": c }} onClick={() => onChange(c)} />
        </Tip>
      ))}
      <P.Root>
        <Tip label="Custom colour">
          <P.Trigger asChild>
            <button type="button" role="radio" aria-checked={!!custom} className={`ui-sw ui-sw-custom${custom ? " has" : ""}`} style={custom ? { "--c": value } : undefined} aria-label="Custom colour" />
          </P.Trigger>
        </Tip>
        <P.Portal>
          <P.Content className="ui-pop ui-color-pop" sideOffset={8} align="end">
            <input type="color" className="ui-color-input" value={isHex ? value : "#000000"} onChange={(e) => onChange(e.target.value)} aria-label="Pick a colour" />
            <label className="ui-hex">
              <span>#</span>
              <input defaultValue={isHex ? value.slice(1) : ""} maxLength={6} spellCheck={false} aria-label="Hex colour"
                onChange={(e) => { const v = e.target.value.trim(); if (/^[0-9a-f]{6}$/i.test(v)) onChange(`#${v}`); }} />
            </label>
          </P.Content>
        </P.Portal>
      </P.Root>
    </div>
  );
}

/* Small line icons for segmented controls. */
const I = (d) => <svg className="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const Icons = {
  left: I("M4 6h16M4 10h10M4 14h16M4 18h10"),
  center: I("M4 6h16M7 10h10M4 14h16M7 18h10"),
  right: I("M4 6h16M10 10h10M4 14h16M10 18h10"),
  justify: I("M4 6h16M4 10h16M4 14h16M4 18h16"),
  front: I("M8 8h12v12H8zM4 16V4h12"),
  back: I("M4 4h12v12H4zM8 20h12V8"),
  copy: I("M8 8h12v12H8zM16 8V4H4v12h4"),
  trash: I("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"),
};
