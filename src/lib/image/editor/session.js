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

async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
    const req = fn(s);
    t.oncomplete = () => { db.close(); res(req?.result); };
    t.onerror = () => { db.close(); rej(t.error); };
  });
}

/** Save { blob, doc, mask? } (mask = cut-out PNG blob). */
export const saveSession = (v) => tx("readwrite", (s) => s.put({ ...v, at: Date.now() }, KEY)).catch(() => {});
export const loadSession = () => tx("readonly", (s) => s.get(KEY)).catch(() => null);
export const clearSession = () => tx("readwrite", (s) => s.delete(KEY)).catch(() => {});
