// Editor API backed by the Redux store (state/store.js). Same surface the components already use:
//   const [state, api, live] = useEditorStore();
// `live.current` always returns the latest editor state (for event handlers).
// Ids and function patches are resolved here, so every dispatched action is plain data.
import { useMemo } from "react";
import { useSelector, useStore } from "react-redux";
import { newId } from "../../../lib/pdf/convert.js";
import { E } from "./state/editorReducer.js";
import { rotatePage } from "./rotate.js";
import { releaseSource } from "./state/source.js";

function makeApi(store) {
  const d = store.dispatch, g = () => store.getState().editor;
  const patchesFor = (pi, ids, patch) => {
    const out = {};
    for (const it of g().doc?.pages[pi]?.items || []) if (ids.includes(it.id)) out[it.id] = typeof patch === "function" ? patch(it) : patch;
    return out;
  };
  let turning = Promise.resolve();
  return {
    load: (doc) => { releaseSource(doc); d(E.load(doc)); },
    reset: () => { releaseSource(null); d(E.reset()); },
    checkpoint: () => d(E.checkpoint()),
    undo: () => d(E.undo()),
    redo: () => d(E.redo()),
    select: (page, ids = [], additive = false) => d(E.select({ page, ids, additive })),
    edit: (id) => d(E.edit(id)),
    update: (pi, ids, patch, opts) => { if (g().doc) d(E.updateItems({ pi, patches: patchesFor(pi, ids, patch), history: opts?.history !== false })); },
    setTitle: (title) => d(E.setTitle(title)),
    add: (pi, item, { editNow = false } = {}) => {
      const it = { opacity: 1, angle: 0, ...item, id: newId(item.type[0]), oid: undefined };
      d(E.addItems({ pi, items: [it], editId: editNow ? it.id : null }));
      return it.id;
    },
    remove: (pi, ids) => d(E.removeItems({ pi, ids })),
    duplicate: (pi, ids) => {
      const copies = g().doc.pages[pi].items.filter((it) => ids.includes(it.id))
        .map((it) => ({ ...it, id: newId(it.type[0]), x: it.x + 12, y: it.y + 12, origin: false, oid: undefined }));
      if (copies.length) d(E.addItems({ pi, items: copies }));
    },
    reorder: (pi, ids, dir) => d(E.reorder({ pi, ids, dir })),
    getDoc: () => g().doc,
    setPages: (pages, opts) => d(E.setPages({ pages, history: opts?.history !== false })),
    addPage: (after) => {
      const pages = g().doc.pages, ref = pages[after] || pages[0];
      d(E.insertPage({ at: after + 1, page: { id: newId("p"), w: ref.w, h: ref.h, bg: "", thumb: "", items: [], links: [] } }));
    },
    duplicatePage: (pi) => {
      const src = g().doc.pages[pi];
      d(E.insertPage({ at: pi + 1, page: { ...src, id: newId("p"), items: src.items.map((it) => ({ ...it, id: newId(it.type[0]) })) } }));
    },
    deletePage: (pi) => d(E.deletePage(pi)),
    movePage: (pi, dir) => d(E.movePage({ pi, dir })),
    // Redrawing the background takes a moment, so quick taps queue up and each one turns the page again.
    rotatePage: (pi) => {
      const id = g().doc.pages[pi]?.id;
      turning = turning.then(async () => {
        const src = g().doc?.pages.find((p) => p.id === id);
        if (!src) return;
        const next = await rotatePage(src), pages = g().doc?.pages;
        if (pages?.includes(src)) d(E.setPages({ pages: pages.map((p) => (p === src ? next : p)), history: true }));
      }).catch(() => {});
      return turning;
    },
    typing: (t) => d(E.typing(t)),
    exported: () => d(E.exported()),
    dismissRestored: () => d(E.dismissRestored()),
  };
}

export function useEditorStore() {
  const state = useSelector((s) => s.editor);
  const store = useStore();
  const api = useMemo(() => makeApi(store), [store]);
  const live = useMemo(() => ({ get current() { return store.getState().editor; } }), [store]);
  return [state, api, live];
}
