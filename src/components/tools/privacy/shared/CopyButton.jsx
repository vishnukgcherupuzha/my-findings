// Copy button for private values. The value is read only when pressed and is never put in the DOM by this component.
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "../../../ui/Button.jsx";

/** @param {{ value: string | (() => string), label?: string, done?: string, variant?: string, size?: string, className?: string, disabled?: boolean }} p */
export function CopyButton({ value, label = "Copy", done = "Copied", variant = "outline", ...rest }) {
  const [state, setState] = useState(/** @type {"idle"|"ok"|"fail"} */ ("idle"));
  const t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(typeof value === "function" ? value() : value); setState("ok"); dispatchEvent(new CustomEvent("tool:copied")); }
    catch { setState("fail"); }
    clearTimeout(t.current);
    t.current = window.setTimeout(() => setState("idle"), 2500);
  };
  return (
    <>
      <Button variant={variant} onClick={copy} {...rest}>
        {state === "ok" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {state === "ok" ? done : label}
      </Button>
      <span className="ui-sr-only" role="status">{state === "ok" ? done : ""}</span>
      {state === "fail" && <span className="hint" role="alert">Your browser blocked copying. Select the text and copy it yourself.</span>}
    </>
  );
}
