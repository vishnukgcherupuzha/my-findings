import { ToggleGroup as TG } from "radix-ui";
import { Tip } from "./Tooltip.jsx";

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
