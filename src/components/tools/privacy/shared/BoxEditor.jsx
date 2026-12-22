// Boxes over a picture: drag to move, corner handles to resize, drag on the picture to draw (while `drawing`), and the
// same by keyboard. Shared by the screenshot scrubber and the ID photo protector. It holds no boxes itself: the parent
// owns the list and gets every change. Coordinates are pixels of the full-size picture.
import { useRef } from "react";
import { clampRect } from "../../../../lib/privacy/boxes.js";
import "./box-editor.css";

/** One arrow-key step in picture pixels: about 0.5% of the longer side. */
export const boxStep = (size) => Math.max(1, Math.round(Math.max(size.w, size.h) / 200));

/**
 * @param {{ idPrefix: string, boxes: import("../../../../lib/privacy/boxes.js").Box[], size: { w: number, h: number },
 *   selected: string|null, drawing?: boolean, onSelect: (id: string|null) => void,
 *   onChange: (id: string, patch: object | ((b: any) => object)) => void, onRemove: (id: string) => void,
 *   onAdd: (rect: { x: number, y: number, w: number, h: number }) => string, onDrawn?: () => void }} p
 *   onAdd returns the new box's id. Each box element's id is `${idPrefix}-b-${box.id}`, so a list can focus it.
 */
export function BoxOverlay({ idPrefix, boxes, size, selected, drawing = false, onSelect, onChange, onRemove, onAdd, onDrawn }) {
  const overlay = useRef(null);
  const gesture = useRef(null);
  const toImg = (e) => {
    const r = overlay.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  };
  const down = (e) => {
    if (e.button > 0) return;
    const p = toImg(e);
    const handle = e.target.closest("[data-handle]");
    const boxEl = e.target.closest("[data-box]");
    if (handle || boxEl) {
      const id = (handle || boxEl).closest("[data-box]").dataset.box;
      const b = boxes.find((x) => x.id === id);
      if (!b) return;
      onSelect(id);
      gesture.current = { kind: handle ? "resize" : "move", corner: handle?.dataset.handle, id, p0: p, b0: { x: b.x, y: b.y, w: b.w, h: b.h }, moved: false };
    } else if (drawing) {
      gesture.current = { kind: "draw", p0: p, id: null };
    } else { onSelect(null); return; }
    overlay.current.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const move = (e) => {
    const g = gesture.current;
    if (!g) return;
    const p = toImg(e), dx = p.x - g.p0.x, dy = p.y - g.p0.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) g.moved = true;
    if (g.kind === "draw") {
      if (!g.moved) return;
      const r = { x: g.p0.x, y: g.p0.y, w: dx, h: dy };
      if (!g.id) g.id = onAdd(r);
      else onChange(g.id, clampRect(r, size));
    } else if (g.kind === "move") {
      onChange(g.id, clampRect({ ...g.b0, x: g.b0.x + dx, y: g.b0.y + dy }, size));
    } else {
      const { x, y, w, h } = g.b0, c = g.corner;
      const x1 = c.includes("w") ? x + dx : x, y1 = c.includes("n") ? y + dy : y;
      const x2 = c.includes("e") ? x + w + dx : x + w, y2 = c.includes("s") ? y + h + dy : y + h;
      onChange(g.id, clampRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, size));
    }
  };
  const up = () => {
    const g = gesture.current; gesture.current = null;
    if (g?.kind === "draw" && g.id) onDrawn?.();
  };
  const step = boxStep(size);
  const key = (e, b) => {
    const k = e.key, n = e.shiftKey ? step * 10 : step;
    const dir = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[k];
    if (dir) {
      e.preventDefault();
      onChange(b.id, (o) => clampRect(e.altKey ? { ...o, w: o.w + dir[0], h: o.h + dir[1] } : { ...o, x: o.x + dir[0], y: o.y + dir[1] }, size));
    } else if (k === "Delete" || k === "Backspace") { e.preventDefault(); onRemove(b.id); }
    else if (k === " " || k === "Enter") { e.preventDefault(); onChange(b.id, (o) => ({ on: !o.on })); }
    else if (k === "Escape") { onSelect(null); e.currentTarget.blur(); }
  };
  return (
    <div ref={overlay} className={`ssx-overlay${drawing ? " draw" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {boxes.map((b) => (
        <div key={b.id} id={`${idPrefix}-b-${b.id}`} data-box={b.id} role="button" tabIndex={0} aria-pressed={b.on}
          aria-label={`${b.label}${b.value ? `: ${b.value}` : ""}. ${b.on ? `Covered, ${b.mode}` : "Not covered"}. Arrow keys move, Alt with arrows resizes, Space turns on or off, Delete removes.`}
          className={`ssx-box k-${b.kind}${b.on ? "" : " off"}${selected === b.id ? " sel" : ""}`}
          style={{ left: `${(b.x / size.w) * 100}%`, top: `${(b.y / size.h) * 100}%`, width: `${(b.w / size.w) * 100}%`, height: `${(b.h / size.h) * 100}%` }}
          onFocus={() => onSelect(b.id)} onKeyDown={(e) => key(e, b)}>
          {selected === b.id && ["nw", "ne", "sw", "se"].map((c) => <span key={c} data-handle={c} className={`ssx-h ${c}`} aria-hidden="true" />)}
        </div>
      ))}
    </div>
  );
}
