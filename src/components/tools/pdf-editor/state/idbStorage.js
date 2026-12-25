// Minimal IndexedDB storage engine for redux-persist.
// localStorage is capped around 5 MB and only stores strings; a PDF draft (page renders + fonts) is
// often 5-30 MB, so we store the state object directly with IndexedDB's structured clone.

const DB = "pdf-editor", STORE = "kv";
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
  dbp.catch(() => { dbp = null; }); // allow a retry later (e.g. after a transient error)
  return dbp;
}

/** Run one transaction: `fn` gets the store and returns the request whose result is wanted.
 *  @param {IDBTransactionMode} mode @param {(s: IDBObjectStore) => any} fn @param {IDBTransactionOptions} [options] */
export function runTx(mode, fn, options) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode, options);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error("IndexedDB write failed"));
  }));
}

export const idbStorage = {
  getItem: (key) => runTx("readonly", (s) => s.get(key)),
  setItem: (key, value) => runTx("readwrite", (s) => s.put(value, key)),
  removeItem: (key) => runTx("readwrite", (s) => s.delete(key)),
};

/** Key where another tool (Image to PDF) leaves a ready document for the editor to open. */
export const HANDOFF_KEY = "pe:handoff";
