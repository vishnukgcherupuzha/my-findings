// Picmend editor: the document model and its history. Plain JSON (no pixels), so every edit is a cheap snapshot
// and undo/redo is just moving between snapshots. Pixels live in the source bitmap (and an optional cut-out mask).

import { NEUTRAL } from "./adjust.js";
import { aspectCrop, fullCrop, turnCrop, turnedSize } from "./geometry.js";

let seq = 0;
export const uid = () => `o${Date.now().toString(36)}${(seq++).toString(36)}`;

/** A fresh document for a w×h source image. Objects use "turned image" pixel coordinates. */
export function newDoc(w, h, name = "image") {
  return {
    name, w, h,
    rot: 0, flipX: false, flipY: false, angle: 0,
    crop: fullCrop(w, h), ratio: "free",
    adjust: { ...NEUTRAL }, preset: "none", strength: 1,
    cutout: false, bg: null, // background removal: mask on, optional fill colour behind the subject
    rev: 0, // source pixels revision (0 = the opened photo); erase and upscale make new ones
    objects: [],
  };
}

export const OBJECT_NAMES = { text: "Text", rect: "Box", ellipse: "Circle", arrow: "Arrow", line: "Line", draw: "Drawing", redact: "Blur" };

/** Rotate an object's geometry with the image (90° steps). W×H is the turned size before this turn. */
function turnObj(o, W, H, dir) {
  if (o.pts) { // drawings and painted blur
    const pts = [];
    for (let i = 0; i < o.pts.length; i += 2) {
      const x = o.pts[i], y = o.pts[i + 1];
      if (dir > 0) pts.push(H - y, x); else pts.push(y, W - x);
    }
    return { ...o, pts };
  }
  if (o.type === "arrow" || o.type === "line") {
    const p = (x, y) => (dir > 0 ? [H - y, x] : [y, W - x]);
    const [x1, y1] = p(o.x, o.y), [x2, y2] = p(o.x + o.w, o.y + o.h);
    return { ...o, x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  if (o.type === "text") {
    const [x, y] = dir > 0 ? [H - o.y, o.x] : [o.y, W - o.x];
    return { ...o, x, y };
  }
  const r = turnCrop(o, W, H, dir);
  return { ...o, ...r };
}

/** Edits. Each returns a new doc. */
export const ops = {
  turn(doc, dir) {
    const { w: W, h: H } = turnedSize(doc.w, doc.h, doc.rot);
    return { ...doc, rot: (doc.rot + (dir > 0 ? 90 : 270)) % 360, crop: turnCrop(doc.crop, W, H, dir), objects: doc.objects.map((o) => turnObj(o, W, H, dir)) };
  },
  flip(doc, axis) { return axis === "x" ? { ...doc, flipX: !doc.flipX } : { ...doc, flipY: !doc.flipY }; },
  resetCrop(doc) {
    const { w, h } = turnedSize(doc.w, doc.h, doc.rot);
    return { ...doc, crop: fullCrop(w, h), ratio: "free", angle: 0 };
  },
  ratio(doc, id, r) {
    const { w, h } = turnedSize(doc.w, doc.h, doc.rot);
    return { ...doc, ratio: id, crop: aspectCrop(w, h, r === -1 ? w / h : r) };
  },
  add(doc, o) { return { ...doc, objects: [...doc.objects, { id: uid(), opacity: 1, ...o }] }; },
  update(doc, id, patch) { return { ...doc, objects: doc.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) }; },
  remove(doc, id) { return { ...doc, objects: doc.objects.filter((o) => o.id !== id) }; },
  duplicate(doc, id) {
    const o = doc.objects.find((x) => x.id === id);
    if (!o) return doc;
    const c = o.pts ? { ...o, id: uid(), pts: o.pts.map((p) => p + 24) } : { ...o, id: uid(), x: o.x + 24, y: o.y + 24 };
    return { ...doc, objects: [...doc.objects, c] };
  },
  /** Scale the whole document by k (upscale): size, crop and every object's position, size, stroke and points. */
  scale(doc, k) {
    const sc = (o, keys) => Object.fromEntries(keys.filter((n) => typeof o[n] === "number").map((n) => [n, o[n] * k]));
    return {
      ...doc, w: Math.round(doc.w * k), h: Math.round(doc.h * k), crop: { ...doc.crop, ...sc(doc.crop, ["x", "y", "w", "h"]) },
      objects: doc.objects.map((o) => ({ ...o, ...sc(o, ["x", "y", "w", "h", "width", "size", "radius"]), ...(o.pts ? { pts: o.pts.map((v) => v * k) } : {}) })),
    };
  },
  /** Move an object up (+1, toward the front) or down (-1). */
  order(doc, id, dir) {
    const a = [...doc.objects], i = a.findIndex((o) => o.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= a.length) return doc;
    [a[i], a[j]] = [a[j], a[i]];
    return { ...doc, objects: a };
  },
};

/* ---------- history ---------- */

const LIMIT = 100;

export const initHistory = (doc) => ({ past: [], doc, future: [], tag: null });

/**
 * History reducer.
 * actions: { type: "set", doc, tag? } commit a new doc. Consecutive sets with the same tag (e.g. one slider drag)
 *   merge into a single undo step. { type: "undo" } { type: "redo" } { type: "load", doc } (reset history).
 *   { type: "restore", past, doc, future } goes back to an earlier history (Cancel in a phone tool).
 *   { type: "prune", keep: [rev] } drops undo/redo steps whose source revision was freed from memory.
 */
export function history(state, action) {
  switch (action.type) {
    case "load": return initHistory(action.doc);
    case "set": {
      if (action.doc === state.doc) return state;
      const merge = action.tag && action.tag === state.tag;
      const past = merge ? state.past : [...state.past, state.doc].slice(-LIMIT);
      return { past, doc: action.doc, future: [], tag: action.tag ?? null };
    }
    case "undo": {
      if (!state.past.length) return state;
      return { past: state.past.slice(0, -1), doc: state.past.at(-1), future: [state.doc, ...state.future], tag: null };
    }
    case "redo": {
      if (!state.future.length) return state;
      return { past: [...state.past, state.doc], doc: state.future[0], future: state.future.slice(1), tag: null };
    }
    case "restore": return { past: action.past, doc: action.doc, future: action.future, tag: null };
    case "seal": return { ...state, tag: null };
    case "prune": {
      const keep = new Set(action.keep), ok = (d) => keep.has(d.rev ?? 0);
      return { ...state, past: state.past.filter(ok), future: state.future.filter(ok) };
    }
    default: return state;
  }
}
