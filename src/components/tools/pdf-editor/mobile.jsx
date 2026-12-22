// Phone and small-tablet parts of the editor. The document, tools and canvas are the same as on desktop.
import { SWATCHES, round } from "./util.js";

const keepFocus = (e) => e.preventDefault(); // the line being typed in must not lose the caret

/** Size, bold and colour for the text being typed, docked on top of the keyboard. */
export function KeyboardBar({ it, kb, onChange, onDone }) {
  const size = (d) => { const v = round(Math.min(400, Math.max(4, (it.baseSize || it.size) + d))); onChange(it.type === "table" ? { size: v } : { size: v, baseSize: v }); };
  return (
    <div className="pe-kbar" role="toolbar" aria-label="Text format" style={{ bottom: kb }} onPointerDown={keepFocus} onMouseDown={keepFocus}>
      <div className="pe-kbar-tools">
        <button type="button" onClick={() => size(-1)} aria-label="Smaller text">A−</button>
        <span className="val">{round(it.size)}</span>
        <button type="button" onClick={() => size(1)} aria-label="Larger text">A+</button>
        {it.type === "text" && <button type="button" className={it.bold ? "on" : ""} aria-pressed={!!it.bold} onClick={() => onChange({ bold: !it.bold })} aria-label="Bold"><b>B</b></button>}
        {SWATCHES.map((c) => (
          <button key={c} type="button" className="sw" aria-label={`Colour ${c}`} aria-pressed={it.color?.toLowerCase() === c.toLowerCase()} onClick={() => onChange({ color: c })}><i style={{ background: c }} /></button>
        ))}
      </div>
      <button type="button" className="done" onClick={onDone}>Done</button>
    </div>
  );
}

/** Title row with a close button for the bottom sheets. */
export const SheetHead = ({ title, onClose }) => (
  <div className="pe-shead"><h2>{title}</h2><button type="button" className="wb-btn" onClick={onClose}>Done</button></div>
);
