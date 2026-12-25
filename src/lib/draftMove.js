// Linemend and Picmend: a draft left at the old address (vshnoooooo.uk) moves here, to the brand's own subdomain. The old
// address's page /draft-bridge (src/lib/draftBridge.js) hands it over, in a hidden frame or, where the browser keeps frames
// apart from it, in a small window. Nothing is sent to a server. Design: docs/tasks/2026-12-24-brand-tool-urls/03-design.md, section 7.
//
// The old copy is deleted only after the editor has opened the new one (draftOpened), and a draft that is already here always wins.

// What this browser remembers. asked: the old address has answered. saved: stamp of a draft stored here, maybe not opened yet.
// stamp: the last one that was opened here, so its old copy may go. tries, triedAt: failures in a row, and the last one.
const KEY = "draft-move";
const HEAR = 3000, RECEIVE = 10_000; // together under redux-persist's 15 s
const TRIES = 3, DAY = 86_400_000; // after three failures, once a day

/** Safari's engine gives the frame its own empty storage (see draftBridge.js), so there only the small window can tell. The line
 *  that offers it shows on an empty editor's first three visits and then stops for good. */
const frameIsApart = () => !!navigator.vendor?.startsWith("Apple");

/** The old address, on pages of a brand whose tools have moved (Base.astro sets it). Null anywhere else: nothing here runs. */
function oldAddress() {
  const url = globalThis.document?.documentElement.dataset.draftFrom;
  return url && location.hostname.endsWith(`.${new URL(url).hostname}`) ? url : null;
}

const memory = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const remember = (/** @type {object} */ v) => { try { localStorage.setItem(KEY, JSON.stringify({ ...memory(), ...v })); } catch { /* full or blocked */ } };

/** What the editor shows: "" | "moving" | "blocked" (offer the small window) | "found" (offer the draft). */
let state = "";
const watchers = new Set();
const show = (/** @type {string} */ s) => { state = s; watchers.forEach((f) => f()); };
export const moveState = () => state;
export const onMoveState = (/** @type {() => void} */ f) => { watchers.add(f); return () => { watchers.delete(f); }; };

/** Send something and wait for the answer on `port`. After the limit the port is closed, so nothing can arrive late. */
const answerTo = (port, limit, send) => new Promise((res, rej) => {
  const late = setTimeout(() => { port.close(); rej(new Error("No answer from the old address")); }, limit);
  port.onmessage = (e) => { clearTimeout(late); res(e.data ?? {}); };
  send();
});

/** Only for a draft that has been opened here: `stamp` marks the old copy as moved. */
async function deleteOld(port, stamp) {
  remember({ stamp, saved: null });
  const { type } = await answerTo(port, RECEIVE, () => port.postMessage({ type: "delete", stamp }));
  if (type === "deleted") remember({ asked: true });
  return type;
}

/** The editor's side, from the bridge's first answer on. `save(message)` stores the draft unless there is one already, and says
 *  whether it did; without it, this only looks. `held` is the stamp of the draft that is open here, if any.
 *  @returns {Promise<{ type: "none" | "blocked" | "found" | "kept" | "deleted" | "changed" } | { type: "saved", stamp: number }>} */
export async function takeDraft(port, first, save, held, onFound) {
  if (first.type === "none") { remember({ asked: true }); return { type: "none" }; }
  if (first.type !== "found") return { type: "blocked" };
  if (first.stamp && (first.stamp === held || first.stamp === memory().stamp)) return { type: await deleteOld(port, first.stamp) };
  if (held) return { type: "kept" };
  if (!save) { remember({ asked: true }); return { type: "found" }; }
  onFound?.();
  const draft = await answerTo(port, RECEIVE, () => port.postMessage({ type: "send" }));
  if (draft.type !== "draft") return { type: "blocked" };
  remember({ saved: draft.stamp }); // before the save, so a tab that closes right after it is covered; means nothing until that draft opens
  return await save(draft) ? { type: "saved", stamp: draft.stamp } : { type: "kept" };
}

/** Ask through a hidden frame. The caller ends it: the frame has to stay for as long as the answer is used. */
async function askFrame(app, save, held, onFound) {
  const url = oldAddress(), frame = document.createElement("iframe"), { port1, port2 } = new MessageChannel();
  const end = () => { port1.close(); frame.remove(); };
  Object.assign(frame, { hidden: true, tabIndex: -1, title: "Checks for a draft at the old address", src: `${url}/draft-bridge` });
  frame.setAttribute("aria-hidden", "true");
  let result;
  try {
    const first = await answerTo(port1, HEAR, () => {
      frame.addEventListener("load", () => frame.contentWindow?.postMessage({ v: 1, type: "get", app }, url, [port2]), { once: true });
      document.body.append(frame);
    });
    result = await takeDraft(port1, first, save, held, onFound);
  } catch { result = { type: "blocked" }; } // too slow, or no room here: the old copy is still where it was
  if (!held) remember(result.type === "blocked" ? { tries: (memory().tries ?? 0) + 1, triedAt: Date.now() } : { tries: 0 });
  return { result, port: port1, end };
}

let waiting = null; // { port, stamp, end }: saved here, not opened yet

/** Before the editor opens, and only when it has no draft: fetch the one from the old address. The editor waits for this until
 *  the old address has answered once. After that it opens at once and the frame looks in the background, because a tab left
 *  open at the old address can still save there; what it finds is offered (OldDraft.jsx), never opened over new work.
 *  @param {"pdf-editor" | "picmend-editor"} app @param {(message: any) => Promise<boolean>} save
 *  @returns {Promise<boolean>} whether to look again for a draft here */
export async function moveDraft(app, save) {
  if (!oldAddress() || navigator.onLine === false) return false;
  const { asked, tries = 0, triedAt = 0 } = memory(), tired = tries >= TRIES;
  if (tired && (frameIsApart() || Math.abs(Date.now() - triedAt) < DAY)) return false;
  if (tired || (asked && !frameIsApart())) {
    askFrame(app).then(({ result, end }) => { end(); if (result.type === "found") show("found"); });
    return false;
  }
  const { result, port, end } = await askFrame(app, save, undefined, () => show("moving"));
  if (result.type === "saved") { waiting = { port, stamp: result.stamp, end }; return true; }
  end();
  show(result.type === "blocked" ? "blocked" : "");
  return true;
}

/** The editor has opened its draft (or none: no stamp). Only now may the old copy go, and only if it is the same one. */
export function draftOpened(app, stamp) {
  if (!oldAddress()) return;
  const w = waiting;
  waiting = null;
  if (state === "moving") show("");
  if (w && stamp && w.stamp === stamp) { deleteOld(w.port, stamp).catch(() => {}).finally(w.end); return; }
  w?.end();
  if (!stamp) return;
  // Opened after a reload that followed the small window: it is still asking, and gets its answer here.
  answerWindow(app, undefined, stamp, () => {});
  // Saved on an earlier visit, or just before a reload, and open only now: it counts as moved from here on.
  if (stamp !== memory().saved) return;
  remember({ stamp, saved: null });
  if (!frameIsApart()) askFrame(app, undefined, stamp).then(({ end }) => end());
}

/** Fetch the draft the background look found, then reload to open it. `empty()`: is the editor still empty? */
export async function openFound(app, save, empty) {
  const { result, end } = await askFrame(app, async (m) => empty() && await save(m));
  end();
  if (!empty()) return; // another file was opened meanwhile
  if (result.type === "saved") location.reload();
  else show(result.type === "blocked" ? "blocked" : "");
}

/** Answer the small window when it says it is ready. Returns a function that stops listening. */
function answerWindow(app, save, held, after) {
  const url = oldAddress();
  let busy = false;
  const onMessage = async (e) => {
    if (busy || !url || e.origin !== url || !e.source || e.data?.v !== 1 || e.data.type !== "ready" || e.data.app !== app) return;
    busy = true;
    const { port1, port2 } = new MessageChannel();
    try { after(await takeDraft(port1, await answerTo(port1, RECEIVE, () => e.source.postMessage({ v: 1, type: "get", app }, url, [port2])), save, held)); } catch { /* the window says so */ }
    port1.close();
    busy = false;
  };
  addEventListener("message", onMessage);
  return () => removeEventListener("message", onMessage);
}

/** While the editor is empty and the frame was blocked: take the draft from the small window, then reload to open it. */
export function offerWindow(app, save) {
  let on = true;
  const stop = answerWindow(app, async (m) => on && await save(m), undefined, ({ type }) => {
    if (!on) return; // another file was opened meanwhile
    if (type === "saved") location.reload();
    else show(type === "none" || type === "deleted" ? "" : "blocked");
  });
  return () => { on = false; stop(); };
}
/** Null when the browser blocks it. */
export const openWindow = (app) => window.open(`${oldAddress()}/draft-bridge?app=${app}`, "draft-bridge", "popup,width=440,height=420");
