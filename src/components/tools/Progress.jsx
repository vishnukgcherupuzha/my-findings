// Shared tool feedback: the inked progress bar, the "Done" stamp and the saved line. Styles: progress.css.
import { useEffect, useState } from "react";
import "./progress.css";

/** @param {{ value?: number, label: string }} p  value 0-100; leave it out when the real progress isn't known. */
export function Progress({ value, label }) {
  const known = Number.isFinite(value);
  const v = known ? Math.min(100, Math.max(0, /** @type {number} */ (value))) : 0;
  return (
    <div className={`tp-bar${known ? "" : " wait"}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={known ? Math.round(v) : undefined}>
      <i style={known ? { transform: `scaleX(${v / 100})` } : undefined} />
    </div>
  );
}

/** The "Done" mark. Stamps once when it appears; it never covers or delays the download button. */
export const Stamp = () => <em className="tp-stamp">Done</em>;

/** Live line for tools that finish by downloading: every `tool:done` event stamps it, and new work clears it. @param {{ busy?: any }} p */
export function Saved({ busy }) {
  const [s, setS] = useState(/** @type {null | { file?: string, n: number }} */ (null));
  useEffect(() => {
    const on = (/** @type {any} */ e) => setS((p) => ({ file: e.detail?.file, n: (p?.n ?? 0) + 1 }));
    addEventListener("tool:done", on);
    return () => removeEventListener("tool:done", on);
  }, []);
  const working = !!busy;
  useEffect(() => { if (working) setS(null); }, [working]);
  return <p className="tp-saved" role="status">{s && <><Stamp key={s.n} /> <span>Saved {s.file ?? "your file"}</span></>}</p>;
}
