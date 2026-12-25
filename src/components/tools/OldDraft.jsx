// What Linemend and Picmend show while a draft moves from the old address (lib/draftMove.js). Until a brand's tools have
// moved, the state never changes: Restoring shows its own text and OldDraft shows nothing.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { moveState, offerWindow, onMoveState, openFound, openWindow } from "../../lib/draftMove.js";

/** @param {{ what: "PDF" | "photo", children: any }} props */
export function Restoring({ what, children }) {
  return useSyncExternalStore(onMoveState, moveState) === "moving" ? `Moving your saved ${what} to its new address…` : children;
}

/** In the empty editor: the way to a draft that is still at the old address. "found": the hidden frame saw one after the editor
 *  had opened. "blocked": the frame couldn't look, and a small window does the same.
 *  @param {{ app: "pdf-editor" | "picmend-editor", save: (message: any) => Promise<boolean> }} props */
export function OldDraft({ app, save }) {
  const state = useSyncExternalStore(onMoveState, moveState), blocked = state === "blocked";
  const [opening, setOpening] = useState(false), [noWindow, setNoWindow] = useState(false);
  const empty = useRef(false); // this shows only while the editor is empty
  useEffect(() => { empty.current = true; return () => { empty.current = false; }; }, []);
  useEffect(() => (blocked ? offerWindow(app, save) : undefined), [blocked, app, save]);
  if (state === "found") return (
    <>
      <p className="hint" role="status" style={{ margin: 0 }}>You have unfinished work at our old address.</p>
      <button type="button" className="btn ghost" disabled={opening} onClick={() => { setOpening(true); openFound(app, save, () => empty.current).finally(() => setOpening(false)); }}>{opening ? "Opening…" : "Open it"}</button>
    </>
  );
  if (!blocked) return null;
  return (
    <>
      <p className="hint" style={{ margin: 0 }}>Left something unfinished at our old address?</p>
      <button type="button" className="btn ghost" onClick={() => setNoWindow(!openWindow(app))}>Look for it</button>
      {noWindow && <p className="hint" role="alert" style={{ margin: 0 }}>Your browser blocked the small window. Allow pop-ups for this site, then press the button again.</p>}
    </>
  );
}
