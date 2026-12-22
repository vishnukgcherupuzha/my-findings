// Picmend editor autosave: the source image and the edit doc are kept in IndexedDB on this device,
// so a refresh or a closed tab doesn't lose work. Nothing leaves the browser.

const DB = "picmend-editor", STORE = "session", KEY = "last";

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

// The connection stays open, so a save made while the page is closing starts at once instead of waiting to connect.
let db = null;
async function tx(mode, fn) {
  if (!db) {
    db = await open();
    db.onclose = db.onversionchange = () => { db?.close(); db = null; };
  }
  return new Promise((res, rej) => {
    let t;
    try { t = db.transaction(STORE, mode); } catch (e) { db = null; return rej(e); }
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req?.result);
    t.onerror = t.onabort = () => rej(t.error);
    t.commit?.();
  });
}

// Writes run one after another, so a clear can never be overtaken by an older save.
let last = Promise.resolve(), busy = 0;
const write = (fn) => {
  const run = () => tx("readwrite", fn).catch(() => {}).finally(() => { busy--; });
  last = busy++ ? last.then(run) : run(); // start at once when idle: the page may be closing
  return last;
};

/** Save { blob, doc, photo, maskBlob? } (maskBlob = cut-out PNG). `photo` names the exact pixels the doc belongs to. */
export const saveSession = (v) => write((s) => s.put({ ...v, at: Date.now() }, KEY));
/** The page is closing: Safari drops database writes started now, so the edits (never the photo) also go to localStorage. */
export function flushSession(v) {
  try { localStorage.setItem(DB, JSON.stringify({ doc: v.doc, photo: v.photo, at: Date.now() })); } catch { /* full or blocked */ }
  return saveSession(v);
}
export const loadSession = () => tx("readonly", (s) => s.get(KEY)).then((s) => {
  let late = null;
  try { late = JSON.parse(localStorage.getItem(DB)); } catch { /* blocked */ }
  return s && late?.doc && late.photo === s.photo && late.at > s.at ? { ...s, doc: late.doc } : s;
}).catch(() => null);
export const clearSession = () => {
  try { localStorage.removeItem(DB); } catch { /* blocked */ }
  return write((s) => s.delete(KEY));
};
