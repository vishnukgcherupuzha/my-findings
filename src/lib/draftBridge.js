// The old address's side of moving a draft to linemend. or picmend.vshnoooooo.uk (src/pages/draft-bridge.astro; the editor's side
// is draftMove.js). It hands over a person's document, so it answers one page only: the exact address a brand's tools have
// moved to, from the window that holds or opened it, and only for that brand's own editor.

/** The app this message may ask about, or null. @param {MessageEvent} e @param {any} peer the window around or behind this page
 *  @param {Record<string, string>} allow origin -> app, from the build */
export function appFor(e, peer, allow) {
  const app = Object.hasOwn(allow, e.origin) ? allow[e.origin] : null;
  return app && peer && e.source === peer && e.data?.v === 1 && e.data.type === "get" && e.data.app === app && e.ports?.length === 1 ? app : null;
}

/** Open a database only if it is there: the editor's own code makes it, never this page. */
const openDb = (name) => new Promise((res, rej) => {
  const r = indexedDB.open(name);
  let missing = false;
  r.onupgradeneeded = () => { missing = true; r.transaction?.abort(); };
  r.onsuccess = () => res(r.result);
  r.onerror = (e) => { e.preventDefault(); if (missing) res(null); else rej(r.error); };
});

/** One transaction. `fn(store, done)`: call done(value) for the result, which counts only once the transaction is complete. */
async function run(name, store, mode, fn) {
  const db = await openDb(name);
  if (!db) return null;
  try {
    return await new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      let out = null;
      t.oncomplete = () => res(out);
      t.onabort = () => rej(t.error ?? new Error("The draft could not be read"));
      fn(t.objectStore(store), (v) => { out = v; });
    });
  } finally { db.close(); }
}

const late = () => { try { return localStorage.getItem("picmend-editor"); } catch { return null; } };
/** Picmend's edits also go to localStorage when a page closes; the later of the two counts (same rule as loadSession). */
function lateEdits(s, raw) {
  try { const l = JSON.parse(raw); return l?.doc && l.photo === s.photo && l.at > s.at ? l : null; } catch { return null; }
}
const PDF_KEY = "persist:pdf-editor", SRC = "pe:src:";
const file = async (b) => ({ bytes: await b.arrayBuffer(), type: b.type });

// Each app: read() -> { stamp, message(): the parts to send, and what to hand over instead of copying } or null when there is
// no draft; remove(stamp) -> true once that draft is gone, false if a different one is there.
const APPS = {
  "pdf-editor": {
    async read() {
      const got = await run("pdf-editor", "kv", "readonly", (s, done) => {
        s.get(PDF_KEY).onsuccess = (e) => {
          const state = e.target.result, id = state?.draft?.doc?.srcId;
          if (!state?.draft?.doc?.pages?.length) return; // nothing the editor could open: it stays where it is
          done({ state });
          if (id) s.get(SRC + id).onsuccess = (x) => done({ state, bytes: x.target.result });
        };
      });
      return got && { stamp: got.state.draft.savedAt, message: async () => [got, got.bytes ? [got.bytes.buffer] : []] };
    },
    remove: (stamp) => run("pdf-editor", "kv", "readwrite", (s, done) => {
      s.get(PDF_KEY).onsuccess = (e) => {
        const draft = e.target.result?.draft;
        if (!draft?.doc) return done(true);
        if (draft.savedAt !== stamp) return;
        s.delete(PDF_KEY);
        if (draft.doc.srcId) s.delete(SRC + draft.doc.srcId);
        done(true);
      };
    }),
  },
  "picmend-editor": {
    async read() {
      const s = await run("picmend-editor", "session", "readonly", (st, done) => { st.get("last").onsuccess = (e) => done(e.target.result); });
      if (!s?.blob || !s.doc) return null;
      const l = lateEdits(s, late()), { blob, maskBlob, ...session } = s, stamp = l?.at ?? s.at;
      return { stamp, message: async () => {
        const photo = await file(blob), mask = maskBlob ? await file(maskBlob) : null;
        return [{ session: { ...session, doc: l?.doc ?? s.doc }, photo, mask }, [photo.bytes, ...(mask ? [mask.bytes] : [])]];
      } };
    },
    async remove(stamp) {
      let raw = null;
      const gone = await run("picmend-editor", "session", "readwrite", (st, done) => {
        st.get("last").onsuccess = (e) => {
          const s = e.target.result;
          if (!s) return done(true);
          raw = late();
          if ((lateEdits(s, raw)?.at ?? s.at) !== stamp) return;
          st.delete("last");
          done(true);
        };
      });
      if (gone && raw !== null && late() === raw) localStorage.removeItem("picmend-editor");
      return gone;
    },
  },
};

/** Is there a draft? @param {string} app */
export const hasDraft = async (app) => !!(await APPS[app].read());

const framed = () => window.parent !== window;
/** In a frame the browser may keep this page's storage apart. That looks empty, not blocked, so ask before saying "none". */
const realStorage = async () => !framed() || (typeof document.hasStorageAccess === "function" && await document.hasStorageAccess());
/** Safari's engine gives a frame on a subdomain its own empty database (seen in WebKit 27.2), so "nothing" proves nothing there. */
const unsure = () => framed() && navigator.vendor.startsWith("Apple");

/** Answer the editor on its port: is there a draft, then send it, then delete it, each only when asked. */
async function answer(port, app, onEnd) {
  const say = (m, transfer = []) => port.postMessage(m, transfer);
  let draft = null;
  port.onmessage = async ({ data }) => {
    try {
      if (data?.type === "send" && draft) {
        const [message, transfer] = await draft.message(), { stamp } = draft;
        draft = null; // it goes once: the bytes are handed over, not copied
        say({ type: "draft", stamp, ...message }, transfer);
      } else if (data?.type === "delete") {
        const type = await APPS[app].remove(data.stamp) ? "deleted" : "changed";
        say({ type });
        onEnd(type);
      }
    } catch { say({ type: "blocked" }); }
  };
  try {
    if (!await realStorage()) return say({ type: "blocked" });
    draft = await APPS[app].read();
    if (!draft && !unsure()) onEnd("none");
    say(draft ? { type: "found", stamp: draft.stamp } : { type: unsure() ? "blocked" : "none" });
  } catch { say({ type: "blocked" }); }
}

/** Start answering. `onEnd` hears "deleted", "changed", or "none" when there is nothing (left) here. @param {Record<string, string>} allow @param {(type: string) => void} [onEnd] */
export function listen(allow, onEnd = () => {}) {
  const peer = window.parent !== window ? window.parent : window.opener;
  addEventListener("message", (e) => {
    const app = appFor(e, peer, allow);
    if (app) answer(e.ports[0], app, onEnd);
  });
}
