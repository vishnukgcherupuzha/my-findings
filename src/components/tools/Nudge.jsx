// Arrow and size buttons for anything that is otherwise placed by dragging (boxes, a photo in its frame, guides),
// so every tool also works with single taps. Styles: progress.css.
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus } from "lucide-react";

const DIRS = [["left", -1, 0, ArrowLeft], ["right", 1, 0, ArrowRight], ["up", 0, -1, ArrowUp], ["down", 0, 1, ArrowDown]];

/** @param {{ label: string, onMove: (dx: number, dy: number) => void, onSize?: (d: number) => void, vertical?: boolean }} p  steps are -1, 0 or 1 */
export function Nudge({ label, onMove, onSize, vertical = false }) {
  return (
    <div className="tp-nudge" role="group" aria-label={`Move ${label}`}>
      <span>Move {label}</span>
      {DIRS.filter(([, dx]) => !vertical || !dx).map(([name, dx, dy, Icon]) => (
        <button key={name} type="button" className="wb-btn" aria-label={`Move ${label} ${name}`} onClick={() => onMove(dx, dy)}><Icon size={18} aria-hidden="true" /></button>
      ))}
      {onSize && <>
        <button type="button" className="wb-btn" aria-label={`Make ${label} smaller`} onClick={() => onSize(-1)}><Minus size={18} aria-hidden="true" /></button>
        <button type="button" className="wb-btn" aria-label={`Make ${label} bigger`} onClick={() => onSize(1)}><Plus size={18} aria-hidden="true" /></button>
      </>}
    </div>
  );
}
