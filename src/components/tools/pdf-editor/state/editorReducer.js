// Editor state as a plain Redux reducer (no immer: documents are large and already treated immutably).
// The document model is the same as before: { title, fileName, fontCss, pages: [{ id, w, h, bg, thumb, items, links }] }.
import { REHYDRATE } from "redux-persist";
import { dropStaleTitle } from "../../../../lib/pdf/docName.js";

export const PERSIST_KEY = "pdf-editor";
const HISTORY = 100;

export const initialEditor = {
  doc: null,
  past: [], future: [], // undo history (in memory only, not persisted)
  sel: { page: 0, ids: [] },
  editing: null,
  dirty: false,      // has edits that are not in a downloaded file
  savedAt: 0,        // when the document last changed
  persistedAt: 0,    // when the browser copy was last written
  saveError: null,   // browser storage failed (private mode, quota): warn before leaving
  typing: null,      // { pi, id, patch }: text still being typed, not in `doc` yet (only the browser copy gets it)
  restoredAt: 0,     // > 0 when this session was restored from the browser copy
  exportedAt: 0,
};

/* Action creators. `meta.at` carries the time so the reducer stays pure. */
const make = (type) => {
  const fn = (payload) => ({ type, payload, meta: { at: Date.now() } });
  fn.type = type;
  return fn;
};
export const E = Object.fromEntries([
  "load", "reset", "checkpoint", "undo", "redo", "select", "edit", "updateItems", "setTitle", "addItems", "removeItems",
  "reorder", "setPages", "insertPage", "deletePage", "movePage", "exported", "dismissRestored", "persisted", "persistFailed", "typing",
].map((n) => [n, make(`editor/${n}`)]));

const updPage = (doc, pi, fn) => ({ ...doc, pages: doc.pages.map((p, i) => (i === pi ? fn(p) : p)) });

function commit(s, doc, at, history = true) {
  if (!doc || doc === s.doc) return s;
  return {
    ...s, doc, dirty: true, savedAt: at,
    past: history ? [...s.past.slice(-HISTORY + 1), s.doc] : s.past,
    future: history ? [] : s.future,
  };
}

/** The document as it would be if the line being typed were finished now. */
export const withTyping = ({ doc, typing: t }) => (t && doc?.pages[t.pi] ? updPage(doc, t.pi, (pg) => ({ ...pg, items: pg.items.map((it) => (it.id === t.id ? { ...it, ...t.patch } : it)) })) : doc);

export function editorReducer(s = initialEditor, action) {
  let next = reduce(s, action);
  if (next.doc !== s.doc && action.type !== E.load.type) {
    const doc = dropStaleTitle(next.doc);
    if (doc !== next.doc) next = { ...next, doc };
  }
  return next.typing && next.editing !== next.typing.id ? { ...next, typing: null } : next;
}

function reduce(s, action) {
  const p = action.payload, at = action.meta?.at || s.savedAt;
  switch (action.type) {
    case REHYDRATE: {
      // Bring back the last unsaved document after a refresh or a later visit.
      const draft = action.key === PERSIST_KEY ? p?.draft : null;
      if (!draft?.doc || s.doc) return s;
      return { ...initialEditor, doc: draft.doc, dirty: true, savedAt: draft.savedAt, persistedAt: draft.savedAt, restoredAt: draft.savedAt };
    }
    case E.load.type: return { ...initialEditor, doc: p };
    case E.reset.type: return { ...initialEditor };
    case E.checkpoint.type: return s.doc ? { ...s, past: [...s.past.slice(-HISTORY + 1), s.doc], future: [] } : s;
    case E.undo.type:
      if (!s.past.length) return s;
      return { ...s, doc: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.doc, ...s.future], editing: null, dirty: true, savedAt: at };
    case E.redo.type:
      if (!s.future.length) return s;
      return { ...s, doc: s.future[0], future: s.future.slice(1), past: [...s.past, s.doc], editing: null, dirty: true, savedAt: at };

    case E.select.type: {
      const { page, ids, additive } = p;
      const base = additive && s.sel.page === page ? s.sel.ids : [];
      const next = additive ? [...new Set(base.filter((id) => !ids.includes(id)).concat(ids.filter((id) => !base.includes(id))))] : ids;
      return { ...s, sel: { page, ids: next }, editing: s.editing && next.includes(s.editing) ? s.editing : null };
    }
    case E.typing.type: return p ? { ...s, typing: p, savedAt: at } : s.typing ? { ...s, typing: null } : s;
    case E.edit.type: return { ...s, editing: p };

    case E.updateItems.type: {
      const { pi, patches, history } = p;
      if (!s.doc || !Object.keys(patches).length) return s;
      const doc = updPage(s.doc, pi, (pg) => ({ ...pg, items: pg.items.map((it) => (patches[it.id] ? { ...it, ...patches[it.id] } : it)) }));
      return commit(s, doc, at, history);
    }
    case E.setTitle.type: return s.doc ? commit(s, { ...s.doc, title: p, renamed: true }, at) : s;
    case E.addItems.type: {
      const { pi, items, editId = null } = p;
      const doc = updPage(s.doc, pi, (pg) => ({ ...pg, items: [...pg.items, ...items] }));
      return { ...commit(s, doc, at), sel: { page: pi, ids: items.map((i) => i.id) }, editing: editId };
    }
    case E.removeItems.type: {
      const { pi, ids } = p;
      const doc = updPage(s.doc, pi, (pg) => ({ ...pg, items: pg.items.filter((it) => !ids.includes(it.id)) }));
      return { ...commit(s, doc, at), sel: { page: pi, ids: [] }, editing: null };
    }
    case E.reorder.type: {
      const { pi, ids, dir } = p;
      const doc = updPage(s.doc, pi, (pg) => {
        const items = [...pg.items];
        const picked = items.filter((it) => ids.includes(it.id)), rest = items.filter((it) => !ids.includes(it.id));
        if (dir === "front") return { ...pg, items: [...rest, ...picked] };
        if (dir === "back") return { ...pg, items: [...picked, ...rest] };
        const idx = items.findIndex((it) => it.id === ids[0]);
        const to = Math.min(items.length - 1, Math.max(0, idx + dir));
        const [m] = items.splice(idx, 1); items.splice(to, 0, m);
        return { ...pg, items };
      });
      return commit(s, doc, at);
    }
    // Reflow (reflow.js) rewrites a run of pages at once: cells grow, content spills to continuation pages.
    case E.setPages.type: {
      if (!s.doc) return s;
      const { pages, history } = p;
      return commit(s, { ...s.doc, pages }, at, history);
    }
    case E.insertPage.type: {
      const pages = [...s.doc.pages.slice(0, p.at), p.page, ...s.doc.pages.slice(p.at)];
      return { ...commit(s, { ...s.doc, pages }, at), sel: { page: p.at, ids: [] } };
    }
    case E.deletePage.type: {
      if (s.doc.pages.length < 2) return s;
      const pages = s.doc.pages.filter((_, i) => i !== p);
      return { ...commit(s, { ...s.doc, pages }, at), sel: { page: Math.max(0, Math.min(p, pages.length - 1)), ids: [] } };
    }
    case E.movePage.type: {
      const { pi, dir } = p, to = pi + dir;
      if (to < 0 || to >= s.doc.pages.length) return s;
      const pages = [...s.doc.pages]; const [m] = pages.splice(pi, 1); pages.splice(to, 0, m);
      return { ...commit(s, { ...s.doc, pages }, at), sel: { page: to, ids: [] } };
    }

    // Downloaded: the user has the file, so the browser copy is no longer needed (cleared by the root reducer).
    case E.exported.type: return { ...s, dirty: false, exportedAt: at };
    case E.dismissRestored.type: return { ...s, restoredAt: 0 };
    case E.persisted.type: return { ...s, persistedAt: p, saveError: null };
    case E.persistFailed.type: return { ...s, saveError: p || "Browser storage is unavailable" };
    default: return s;
  }
}
