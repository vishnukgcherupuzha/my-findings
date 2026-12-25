// The PDF as it was opened. Download PDF changes this file rather than drawing the pages again.
// It is held in memory while the document is open. The browser copy is written in the same step as the draft and only
// once, under its own key, so typing stays fast and the two can't get out of step: no draft, no stored original.
// The password is never stored.
import { idbStorage, runTx } from "./idbStorage.js";

export const SRC_KEY = "pe:src:";
/** @type {{ id: string, bytes: Uint8Array, password?: string, noRoom?: boolean, warned?: string } | null} */
let held = null;

/** Keep the original of the document that is about to open. Returns its id (`doc.srcId`). */
export function holdSource(bytes, password) {
  held = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, bytes, password };
  return held.id;
}
/** The original of a document, or null when it was never kept. */
export const sourceOf = (doc) => (doc?.srcId && held?.id === doc.srcId ? held : null);
/** Another document (or none) is open now: let go of the previous original. */
export const releaseSource = (doc) => { if (!sourceOf(doc)) held = null; };

/** Read the stored draft and, with it, its original. */
export async function readDraft(key) {
  const state = await idbStorage.getItem(key), id = state?.draft?.doc?.srcId;
  const bytes = id && await idbStorage.getItem(SRC_KEY + id).catch(() => null);
  if (bytes && !held) held = { id, bytes }; // a slow read must not replace the original of a PDF opened meanwhile
  return state;
}

/** Write the draft. Its original goes in if it isn't there yet, and every other original goes, however it was left behind. */
export async function writeDraft(key, state) {
  const src = sourceOf(state?.draft?.doc), mine = src && SRC_KEY + src.id;
  const write = (withSrc) => runTx("readwrite", (s) => {
    const req = s.put(state, key);
    s.getAllKeys(IDBKeyRange.bound(SRC_KEY, `${SRC_KEY}\uffff`)).onsuccess = (e) => {
      const keys = e.target.result;
      for (const k of keys) if (k !== SRC_KEY + state?.draft?.doc?.srcId) s.delete(k);
      if (withSrc && !keys.includes(mine)) s.put(src.bytes, mine);
    };
    return req;
  });
  if (!src || src.noRoom) return write(false);
  // No room for both: the edits matter more. After a reload the document opens without its original and prints instead.
  return write(true).catch(async () => { await write(false); src.noRoom = true; });
}

/** Store a draft from the old address (lib/draftMove.js), unless there is one here: checked in the same step, so newer work is
 *  never replaced. "strict": really on the disk before the old copy may go. Says whether it was stored. */
export async function adoptDraft(key, { state, bytes }) {
  const id = state?.draft?.doc?.srcId;
  let stored = false;
  if (!state?.draft?.doc?.pages?.length) return false; // the editor can't open one without pages
  await runTx("readwrite", (s) => {
    const req = s.get(key);
    req.onsuccess = () => {
      if (req.result?.draft?.doc) return;
      s.put(state, key);
      if (id && bytes) s.put(bytes, SRC_KEY + id);
      stored = true;
    };
    return req;
  }, { durability: "strict" });
  return stored;
}
