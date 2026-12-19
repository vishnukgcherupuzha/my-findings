/* AlertModal: shadcn AlertDialog pattern on Radix. Replaces window.confirm / window.alert.
   actions: [{ id, label, variant }]. The action with id "cancel" (or none) closes like Esc and resolves null. */
import { AlertDialog as A } from "radix-ui";
import { Button } from "./Button.jsx";

export const DEFAULT_ACTIONS = [{ id: "cancel", label: "Cancel" }, { id: "ok", label: "OK", variant: "primary" }];

export function AlertModal({ open = true, title, description, actions = DEFAULT_ACTIONS, tone, onResult }) {
  const list = tone === "destructive" ? actions.map((a) => (a.id === "cancel" || a.variant ? a : { ...a, variant: "destructive" })) : actions;
  return (
    <A.Root open={open} onOpenChange={(o) => { if (!o) onResult(null); }}>
      <A.Portal>
        <A.Overlay className="ui-modal-overlay" />
        <A.Content className="ui-modal" data-tone={tone}>
          <A.Title className="ui-modal-title">{title}</A.Title>
          {description ? <A.Description className="ui-modal-desc">{description}</A.Description> : <A.Description className="ui-sr-only">{title}</A.Description>}
          <div className="ui-modal-actions">
            {list.map((a) => a.id === "cancel"
              ? <A.Cancel key={a.id} asChild><Button variant={a.variant || "outline"}>{a.label}</Button></A.Cancel>
              : <Button key={a.id} variant={a.variant || "outline"} onClick={() => onResult(a.id)}>{a.label}</Button>)}
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  );
}
