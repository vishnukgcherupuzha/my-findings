// The empty state for Veilmend tools that open a file: art, heading, button, facts, an error line. Drop anywhere on the
// page works too. Same look as the PDF and scrubber stages (pdf/stage.css).
import { useRef } from "react";
import { useFileDrop } from "../../pdf/useFileDrop.js";
import { UploadArt } from "../../UploadArt.jsx";
import { Progress } from "../../Progress.jsx";

/** @param {{ onFile: (f: File, all: File[]) => void, title: string, button: string, accept?: string, art?: "pdf"|"photo", artLabel?: [string, string], multiple?: boolean, error?: string,
 *   busy?: string, facts?: [string, string][], children?: any }} p  busy: what is happening, while a file is opening */
export function FilePick({ onFile, title, button, accept, art = "pdf", artLabel, multiple = false, error, busy, facts = [], children }) {
  const input = useRef(/** @type {HTMLInputElement|null} */ (null));
  const drag = useFileDrop((f, all) => { if (f && !busy) onFile(f, all); });
  return (
    <div className={`p2h stage vmx${drag ? " drag" : ""}${busy ? " busy" : ""}`}>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { const all = [...(e.target.files || [])]; e.target.value = ""; if (all[0]) onFile(all[0], all); }} />
      <UploadArt kind={art} label={artLabel} />
      <div className="copy">
        <h2>{drag ? "Drop it. Nothing leaves your device." : busy || title}</h2>
        {busy && <Progress label={busy} />}
        <button type="button" className="btn primary pick" onClick={() => input.current?.click()} disabled={!!busy}>{button}</button>
        {error && <div className="tk-alert warn" role="alert"><span aria-hidden="true">⚠</span><span><b>Can't open this file.</b> {error}</span></div>}
        {children}
        {facts.length > 0 && <ul className="facts">{facts.map(([b, t]) => <li key={b}><b>{b}</b> {t}</li>)}</ul>}
      </div>
    </div>
  );
}
