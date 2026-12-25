// Picmend AI gate for single-purpose tool pages: says what will download (model, size, licence, where it runs),
// waits for consent, shows progress with Cancel, explains errors with Retry, then renders the tool.
// Same look as the editor's AI card (the ie-card classes) and the same progress strip (AiProgress).
import { Cpu, HardDrive, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { AiProgress } from "../image-editor/Ai.jsx";
import { hasWebGpu } from "../../../lib/image/editor/ai.js";
import "../image-editor/editor.css";
import { toolHref } from "../../../lib/toolHref.js";

/** Size in MB from an AI_MODELS-style `size` ({ webgpu, wasm } or a number). */
const sizeMb = (size, gpu) => (typeof size === "number" ? size : size ? (gpu ? size.webgpu : size.wasm) ?? size.wasm ?? size.webgpu : null);

/**
 * @param {{ model: { tool?: string, name?: string, does?: string, model?: string, maker?: string, licence?: string, source?: string,
 *   licenceUrl?: string, size?: number | { webgpu?: number, wasm?: number }, from?: string, cpu?: string, limits?: string },
 *   load: (onProgress: (p: { phase?: string, loaded?: number, total?: number, text?: string }) => void, signal: AbortSignal) => Promise<any>,
 *   onReady?: (result: any) => void, cached?: boolean, children: import("react").ReactNode | ((result: any) => import("react").ReactNode) }} p
 */
export default function ModelGate({ model: m, load, onReady, cached = false, children }) {
  const [state, setState] = useState({ s: "idle" }); // idle | loading | error | ready
  const [gpu, setGpu] = useState(null);
  const ctrl = useRef(null);
  const focus = useRef(null);
  const acted = useRef(false); // only move focus after the user has pressed something
  const hid = useId();
  useEffect(() => { hasWebGpu().then(setGpu).catch(() => setGpu(false)); return () => ctrl.current?.abort(); }, []);
  // Move focus with the state, so keyboard and screen-reader users land on the next thing to do.
  useEffect(() => { if (acted.current) focus.current?.focus(); }, [state.s]);

  async function start() {
    acted.current = true;
    ctrl.current?.abort();
    const c = (ctrl.current = new AbortController());
    setState({ s: "loading", p: { text: "Getting ready…" } });
    try {
      const result = await load((p) => !c.signal.aborted && setState({ s: "loading", p }), c.signal);
      if (c.signal.aborted) return;
      setState({ s: "ready", result });
      onReady?.(result);
    } catch (e) {
      if (c.signal.aborted || e?.name === "AbortError") return setState({ s: "idle" });
      setState({ s: "error", msg: e?.message && !/^\w+Error\b/.test(e.message) ? e.message : "The model could not be loaded. Check your connection and try again." });
    }
  }
  const cancel = () => { ctrl.current?.abort(); setState({ s: "idle" }); };

  if (state.s === "ready") return typeof children === "function" ? children(state.result) : children;

  const mb = sizeMb(m.size, gpu);
  return (
    <div className="pmx pm-gate">
      {state.s === "loading" ? (
        <div ref={focus} tabIndex={-1} className="pm-gate-prog"><AiProgress p={state.p} onCancel={cancel} /></div>
      ) : state.s === "error" ? (
        <div className="pm-gate-err" role="alert">
          <p>{state.msg}</p>
          <button type="button" ref={focus} className="ie-btn sky" onClick={start}>Try again</button>
        </div>
      ) : (
        <section className="ie-card" aria-labelledby={hid}>
          <span className="ie-aichip static"><Cpu aria-hidden="true" />On-device AI</span>
          <h2 id={hid}>{m.tool ?? m.name}</h2>
          {m.does && <p className="ie-card-lead">{m.does}</p>}
          <p className="ie-promise"><Lock aria-hidden="true" /><span>It runs on this device. Your photo is never uploaded, not to us and not to anyone else.</span></p>
          <dl className="ie-facts">
            {m.model && <><dt>Model</dt><dd>{m.model}{m.maker ? ` by ${m.maker}` : ""}.{m.licence && <> Open source, {m.licenceUrl || m.source ? <a href={m.licenceUrl ?? m.source} target="_blank" rel="noopener">{m.licence} licence</a> : `${m.licence} licence`}.</>}</dd></>}
            <dt>Download</dt>
            <dd>{cached ? "Already on this device. Nothing to download." : <>{mb ? `About ${mb} MB, once` : "Once"}{m.from ? `, as ${m.from}` : ""}. Only the model comes down. Your photo does not go up.</>}</dd>
            <dt>Runs on</dt>
            <dd>{m.cpu ?? (gpu === null ? "Checking…" : gpu ? "Your graphics chip (WebGPU). Usually a few seconds." : "Your processor. It works, just a little slower.")}</dd>
            {m.limits && <><dt>Good to know</dt><dd>{m.limits}</dd></>}
          </dl>
          <div className="ie-card-acts">
            <button type="button" ref={focus} className="ie-btn sky" onClick={start}>{cached ? "Start" : mb ? `Download ${mb} MB and start` : "Download and start"}</button>
          </div>
          <p className="ie-card-foot"><ShieldCheck aria-hidden="true" /><a href={toolHref("/tools/image/ai-privacy")} target="_blank" rel="noopener">How Picmend AI works</a><span>·</span><HardDrive aria-hidden="true" /><span>Downloaded once, then kept by your browser</span></p>
        </section>
      )}
    </div>
  );
}
