// Editor state: the document model plus undo/redo history and the current selection.
// The model is treated as immutable; every edit produces a new `doc` that shares untouched pages.
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { newId } from "../../../lib/pdf/convert.js";

const HISTORY = 100;

export function useEditorStore() {
  const [state, setState] = useState({ doc: null, past: [], future: [], sel: { page: 0, ids: [] }, editing: null });
  const ref = useRef(state);
  useLayoutEffect(() => { ref.current = state; });

  // `history: false` mutates the present without a new undo step (used while dragging, after a checkpoint()).
  const apply = useCallback((fn, { history = true } = {}) => {
    setState((s) => {
      if (!s.doc) return s;
      const doc = fn(s.doc);
      if (doc === s.doc) return s;
      return history ? { ...s, doc, past: [...s.past.slice(-HISTORY + 1), s.doc], future: [] } : { ...s, doc };
    });
  }, []);

  const api = useMemo(() => {
    const updPage = (doc, pi, fn) => ({ ...doc, pages: doc.pages.map((p, i) => (i === pi ? fn(p) : p)) });
    const updItems = (doc, pi, ids, patch) =>
      updPage(doc, pi, (p) => ({ ...p, items: p.items.map((it) => (ids.includes(it.id) ? { ...it, ...(typeof patch === "function" ? patch(it) : patch) } : it)) }));

    return {
      load: (doc) => setState({ doc, past: [], future: [], sel: { page: 0, ids: [] }, editing: null }),
      reset: () => setState({ doc: null, past: [], future: [], sel: { page: 0, ids: [] }, editing: null }),
      checkpoint: () => setState((s) => ({ ...s, past: [...s.past.slice(-HISTORY + 1), s.doc], future: [] })),
      undo: () => setState((s) => (s.past.length ? { ...s, doc: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.doc, ...s.future], editing: null } : s)),
      redo: () => setState((s) => (s.future.length ? { ...s, doc: s.future[0], future: s.future.slice(1), past: [...s.past, s.doc], editing: null } : s)),

      select: (page, ids = [], additive = false) =>
        setState((s) => {
          const base = additive && s.sel.page === page ? s.sel.ids : [];
          const next = additive ? [...new Set(base.filter((id) => !ids.includes(id)).concat(ids.filter((id) => !base.includes(id))))] : ids;
          return { ...s, sel: { page, ids: next }, editing: s.editing && next.includes(s.editing) ? s.editing : null };
        }),
      edit: (id) => setState((s) => ({ ...s, editing: id })),

      update: (pi, ids, patch, opts) => apply((d) => updItems(d, pi, ids, patch), opts),
      setTitle: (title) => apply((d) => ({ ...d, title })),
      add: (pi, item, { editNow = false } = {}) => {
        const it = { opacity: 1, angle: 0, ...item, id: newId(item.type[0]) };
        apply((d) => updPage(d, pi, (p) => ({ ...p, items: [...p.items, it] })));
        setState((s) => ({ ...s, sel: { page: pi, ids: [it.id] }, editing: editNow ? it.id : null }));
        return it.id;
      },
      remove: (pi, ids) => {
        apply((d) => updPage(d, pi, (p) => ({ ...p, items: p.items.filter((it) => !ids.includes(it.id)) })));
        setState((s) => ({ ...s, sel: { page: pi, ids: [] }, editing: null }));
      },
      duplicate: (pi, ids) => {
        const p = ref.current.doc.pages[pi];
        const copies = p.items.filter((it) => ids.includes(it.id)).map((it) => ({ ...it, id: newId(it.type[0]), x: it.x + 12, y: it.y + 12, origin: false }));
        if (!copies.length) return;
        apply((d) => updPage(d, pi, (pg) => ({ ...pg, items: [...pg.items, ...copies] })));
        setState((s) => ({ ...s, sel: { page: pi, ids: copies.map((c) => c.id) } }));
      },
      // dir: "front" | "back" | 1 | -1
      reorder: (pi, ids, dir) =>
        apply((d) => updPage(d, pi, (p) => {
          const items = [...p.items];
          const picked = items.filter((it) => ids.includes(it.id));
          const rest = items.filter((it) => !ids.includes(it.id));
          if (dir === "front") return { ...p, items: [...rest, ...picked] };
          if (dir === "back") return { ...p, items: [...picked, ...rest] };
          const idx = items.findIndex((it) => it.id === ids[0]);
          const to = Math.min(items.length - 1, Math.max(0, idx + dir));
          const [m] = items.splice(idx, 1); items.splice(to, 0, m);
          return { ...p, items };
        })),
      addPage: (after) => {
        const ref0 = ref.current.doc.pages[after] || ref.current.doc.pages[0];
        const page = { id: newId("p"), w: ref0.w, h: ref0.h, bg: "", thumb: "", items: [], links: [] };
        apply((d) => ({ ...d, pages: [...d.pages.slice(0, after + 1), page, ...d.pages.slice(after + 1)] }));
        setState((s) => ({ ...s, sel: { page: after + 1, ids: [] } }));
      },
      duplicatePage: (pi) => {
        const src = ref.current.doc.pages[pi];
        const page = { ...src, id: newId("p"), items: src.items.map((it) => ({ ...it, id: newId(it.type[0]) })) };
        apply((d) => ({ ...d, pages: [...d.pages.slice(0, pi + 1), page, ...d.pages.slice(pi + 1)] }));
        setState((s) => ({ ...s, sel: { page: pi + 1, ids: [] } }));
      },
      deletePage: (pi) => {
        if (ref.current.doc.pages.length < 2) return;
        apply((d) => ({ ...d, pages: d.pages.filter((_, i) => i !== pi) }));
        setState((s) => ({ ...s, sel: { page: Math.max(0, Math.min(pi, s.doc.pages.length - 1)), ids: [] } }));
      },
      movePage: (pi, dir) => {
        const to = pi + dir;
        if (to < 0 || to >= ref.current.doc.pages.length) return;
        apply((d) => { const pages = [...d.pages]; const [m] = pages.splice(pi, 1); pages.splice(to, 0, m); return { ...d, pages }; });
        setState((s) => ({ ...s, sel: { page: to, ids: [] } }));
      },
    };
  }, [apply]);

  return [state, api, ref];
}
