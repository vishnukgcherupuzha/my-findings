/* PromptModal: shadcn Dialog + form pattern. Replaces window.prompt.
   type: text | password. readOnly + copy: shows a value with a Copy button (link sharing fallback). */
import { Dialog as D } from "radix-ui";
import { useRef, useState } from "react";
import { Button } from "./Button.jsx";

export function PromptModal({ open = true, title, description, label, type = "text", defaultValue = "", placeholder, error, confirmLabel = "OK", cancelLabel = "Cancel", readOnly, copy, onResult }) {
  const [value, setValue] = useState(defaultValue);
  const [copied, setCopied] = useState(false);
  const input = useRef(null);
  const doCopy = async () => {
    try { await navigator.clipboard.writeText(value); } catch { input.current?.select(); document.execCommand?.("copy"); }
    setCopied(true);
  };
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onResult(null); }}>
      <D.Portal>
        <D.Overlay className="ui-modal-overlay" />
        <D.Content className="ui-modal" onOpenAutoFocus={(e) => { e.preventDefault(); input.current?.focus(); input.current?.select(); }}>
          <D.Title className="ui-modal-title">{title}</D.Title>
          {description ? <D.Description className="ui-modal-desc">{description}</D.Description> : <D.Description className="ui-sr-only">{title}</D.Description>}
          <form className="ui-modal-form" onSubmit={(e) => { e.preventDefault(); if (copy) doCopy(); else onResult(value); }}>
            <label className="ui-field">
              {label && <span className="ui-field-label">{label}</span>}
              <input ref={input} className="ui-input" type={type} value={value} readOnly={readOnly} placeholder={placeholder}
                autoComplete={type === "password" ? "current-password" : "off"} aria-invalid={!!error || undefined}
                onChange={(e) => setValue(e.target.value)} />
              {error && <span className="ui-field-error" role="alert">{error}</span>}
            </label>
            <div className="ui-modal-actions">
              <D.Close asChild><Button>{copy ? "Close" : cancelLabel}</Button></D.Close>
              <Button type="submit" variant="primary">{copy ? (copied ? "Copied" : "Copy") : confirmLabel}</Button>
            </div>
          </form>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
