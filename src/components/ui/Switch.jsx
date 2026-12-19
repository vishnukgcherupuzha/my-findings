import { Switch as Sw } from "radix-ui";

/* Switch row: label on the left, switch on the right, whole row clickable. */
export function SwitchRow({ checked, onChange, children, hint }) {
  return (
    <label className="ui-switch-row">
      <span className="ui-switch-text">{children}{hint && <small>{hint}</small>}</span>
      <Sw.Root className="ui-switch" checked={checked} onCheckedChange={onChange}><Sw.Thumb className="ui-switch-thumb" /></Sw.Root>
    </label>
  );
}
