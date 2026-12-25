// Redux store with redux-persist.
// Only `draft` is persisted: the latest document while it has edits that were not downloaded.
// Downloading, opening another PDF or starting over sets draft to null, which overwrites the stored copy and removes
// the stored original (source.js).
import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { persistReducer, persistStore } from "redux-persist";
import { idbStorage } from "./idbStorage.js";
import { draftOpened, moveDraft } from "../../../../lib/draftMove.js";
import { adoptDraft, readDraft, writeDraft } from "./source.js";
import { E, PERSIST_KEY, editorReducer, withTyping } from "./editorReducer.js";

const combined = combineReducers({ editor: editorReducer, draft: (s = null) => s });

// Derive the persisted draft from editor state. Keep the same object when nothing relevant changed,
// so redux-persist only writes after real edits (selection, zoom, etc. never trigger a write).
let from = {}; // the document and typed text the current draft was made from
function root(state, action) {
  const next = combined(state, action);
  const e = next.editor;
  if (!(e.dirty || e.typing) || !e.doc) return next.draft === null ? next : { ...next, draft: null };
  const d = next.draft;
  if (d && from.doc === e.doc && from.typing === e.typing && d.savedAt === e.savedAt) return next;
  from = { doc: e.doc, typing: e.typing };
  return { ...next, draft: { v: 1, doc: withTyping(e), savedAt: e.savedAt } };
}

let store; // late-bound for the storage callbacks below

/** Store a draft that comes from the old address. */
export const saveMoved = (message) => adoptDraft(`persist:${PERSIST_KEY}`, message);
/** The editor is about to show what was restored: the old address may now let go of the same draft. */
export const restored = () => draftOpened(PERSIST_KEY, store.getState().editor.savedAt);

// Report successful writes and failures back into the editor (drives the "Saved on this device" chip).
const storage = {
  getItem: async (key) => {
    const own = await readDraft(key);
    return !own?.draft?.doc && await moveDraft(PERSIST_KEY, saveMoved) ? readDraft(key) : own;
  },
  removeItem: idbStorage.removeItem,
  setItem: (key, value) => writeDraft(key, value).then(() => {
    store?.dispatch(E.persisted(value?.draft?.savedAt ?? Date.now()));
  }),
};

const persistConfig = {
  key: PERSIST_KEY,
  storage,
  whitelist: ["draft"],
  serialize: false,   // IndexedDB stores objects natively, no JSON.stringify of megabytes
  deserialize: false,
  throttle: 600,
  timeout: 15000,
  writeFailHandler: (err) => store?.dispatch(E.persistFailed(err?.name === "QuotaExceededError" ? "Browser storage is full" : "Browser storage is unavailable")),
};

export function createEditorStore() {
  store = configureStore({
    reducer: persistReducer(persistConfig, root),
    // Documents are large: the dev-only deep checks would walk megabytes on every action.
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
    devTools: { maxAge: 25, actionsDenylist: ["editor/persisted"] },
  });
  const persistor = persistStore(store);
  // Make sure the latest edit reaches storage when the tab is hidden or closed.
  // Text still being typed only lives in the page, so commit it first (blur does that).
  const flush = () => {
    const el = document.activeElement;
    if (el?.isContentEditable && el.textContent.trim()) el.blur();
    persistor.flush();
  };
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  return { store, persistor };
}
