// Picmend AI transparency: the card shown before any model downloads, and the inline progress strip.
import { Cpu, HardDrive, Lock, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AI_MODELS, hasWebGpu } from "../../../lib/image/editor/ai.js";
import { toolHref } from "../../../lib/toolHref.js";

export function AiChip({ onClick, label = "On-device AI" }) {
  return (
    <button type="button" className="ie-aichip" onClick={onClick} title="How this AI works">
      <Cpu aria-hidden="true" />{label}
    </button>
  );
}

/** Explains one model: what it does, where it runs, what downloads, what never happens. */
export function AiCard({ id, cached, onGo, onClose, goLabel }) {
  const m = AI_MODELS[id];
  const [gpu, setGpu] = useState(null);
  const goRef = useRef(null);
  useEffect(() => { hasWebGpu().then(setGpu); goRef.current?.focus(); }, []);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  const mb = gpu ? m.size.webgpu : m.size.wasm;
  return (
    <div className="ie-scrim" role="presentation" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ie-card" role="dialog" aria-modal="true" aria-labelledby="ie-ai-t">
        <button type="button" className="ie-ib wb-btn ie-card-x" onClick={onClose} aria-label="Close"><X /></button>
        <span className="ie-aichip static"><Cpu aria-hidden="true" />On-device AI</span>
        <h2 id="ie-ai-t">{m.tool}</h2>
        <p className="ie-card-lead">{m.does}</p>
        <p className="ie-promise"><Lock aria-hidden="true" /><span>It runs on your device. Your photo is never uploaded, not to us and not to anyone else.</span></p>
        <dl className="ie-facts">
          <dt>Model</dt>
          <dd>{m.model} by {m.maker}. Open source, <a href={m.source} target="_blank" rel="noopener">{m.licence} licence</a>.</dd>
          <dt>Download</dt>
          <dd>{cached ? "Already on this device. Nothing to download." : <>About {mb} MB, once, {m.from ? `as ${m.from}` : "from this site"}. Only the model comes down. Your photo does not go up.</>}</dd>
          <dt>Runs on</dt>
          <dd>{m.cpu ?? (gpu === null ? "Checking…" : gpu ? "Your graphics chip (WebGPU). Usually a few seconds." : "Your processor. It works, just a little slower.")}</dd>
          <dt>Good to know</dt>
          <dd>{m.limits} The result is added as a step you can undo.</dd>
        </dl>
        <div className="ie-card-acts">
          <button type="button" className="ie-btn ghost" onClick={onClose}>Not now</button>
          <button type="button" ref={goRef} className="ie-btn sky" onClick={onGo}>{goLabel ?? (cached ? "Use it" : `Download ${mb} MB and use`)}</button>
        </div>
        <p className="ie-card-foot"><ShieldCheck aria-hidden="true" /><a href={toolHref("/tools/image/ai-privacy")} target="_blank" rel="noopener">How Picmend AI works</a><span>·</span><HardDrive aria-hidden="true" /><span>Delete models any time in Settings</span></p>
      </div>
    </div>
  );
}

/** Progress for a running AI task. */
export function AiProgress({ p, onCancel }) {
  const pct = p.total ? Math.round((p.loaded / p.total) * 100) : null;
  const MB = (n) => (n / 1048576).toFixed(1);
  return (
    <div className="ie-aiprog" role="status" aria-live="polite">
      <div className="ie-aiprog-t">
        <Cpu aria-hidden="true" />
        <span>{p.phase === "download" ? `Downloading the model once: ${MB(p.loaded)} of ${MB(p.total)} MB` : p.text || "Working on your device…"}</span>
        {onCancel && <button type="button" className="ie-link" onClick={onCancel}>Cancel</button>}
      </div>
      <div className={`ie-meter${pct === null ? " indet" : ""}`}><i style={pct === null ? undefined : { width: `${pct}%` }} /></div>
      <p className="ie-aiprog-n">Nothing is being uploaded.</p>
    </div>
  );
}
