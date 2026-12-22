// Editor-specific controls. Generic shadcn-style components live in src/components/ui/ and are re-exported here
// so existing editor imports keep working.
import { useState } from "react";
import { Popover as P } from "radix-ui";
import { ColorPicker } from "./ColorPicker.jsx";
import { eyedrop, hasNativeEyedropper, pushRecent, toHex } from "./color.js";
import { Tip } from "../../ui/Tooltip.jsx";

export { NumberField, Segmented, Select, Slider, SwitchRow, Tip, TipProvider } from "../../ui/index.js";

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
        <button type="button" className="ui-icon-btn wb-btn" aria-label={`Pick ${label.toLowerCase()} from the page`}
          onClick={async () => { onOpen?.(); const c = await eyedrop(); if (c) { pushRecent(c); onChange(c, { live: true }); } }}>
          <svg className="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6.5 3 3M4 20l1.5-4.5L15 6l3-3 3 3-3 3-9.5 9.5z" /></svg>
        </button>
      </Tip>
    </div>
  );
}

