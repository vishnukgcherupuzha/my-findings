import { UploadArt } from "../../UploadArt.jsx";
import { Progress } from "../../Progress.jsx";
/**
 * The empty state shared by the PDF tools: a full-height drop target with one big button.
 * @param {{ input: any, drag: boolean, pick: () => void, busy?: string | null, error?: string | null, title: string, button: string, facts: [string, string][], seam?: [string, string], className?: string }} p
 */
export function DropStage({ input, drag, pick, busy, error, title, button, facts, seam = ["PDF", "PDF"], className = "" }) {
  return (
    <div className={`p2h stage pk-stage ${className}${drag ? " drag" : ""}${busy ? " busy" : ""}`} aria-busy={!!busy}>
      {input}
      <UploadArt label={seam} />
      {busy ? (
        <div className="copy" role="status">
          <h2>{busy}</h2>
          <Progress label={busy} />
        </div>
      ) : (
        <div className="copy">
          <h2>{drag ? "Drop it. We'll take it from here." : title}</h2>
          <button type="button" className="btn primary pick" onClick={pick}>{button}</button>
          {error && <p className="err" role="alert">{error}</p>}
          <ul className="facts">
            {facts.map(([b, t]) => <li key={b}><b>{b}</b> {t}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Polite screen-reader announcements ("Page 3 moved to position 1"). */
export function LiveRegion({ text }) {
  return <p className="sr-only" role="status" aria-live="polite">{text}</p>;
}
