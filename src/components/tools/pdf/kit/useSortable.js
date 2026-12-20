import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Pointer-based drag to reorder for lists and grids. Works with mouse, pen and touch (touch starts from a drag
 * handle with `touch-action: none`, so normal scrolling still works). Items need `data-sort-index={i}` inside the
 * container. Escape cancels. Keyboard users get Move buttons in each tool instead.
 *
 * onDrop(from, to): `to` is the insertion index in the original list (0..length).
 * @param {{ containerRef: { current: HTMLElement | null }, axis?: "x" | "y" | "grid", onDrop: (from: number, to: number) => void }} o
 */
export function useSortable({ containerRef, axis = "grid", onDrop }) {
  const [drag, setDrag] = useState(/** @type {null | { from: number, over: number, x: number, y: number }} */ (null));
  const st = useRef(/** @type {any} */ (null));
  const cb = useRef(onDrop);
  useEffect(() => { cb.current = onDrop; });

  const target = useCallback((x, y) => {
    const items = /** @type {HTMLElement[]} */ ([...(containerRef.current?.querySelectorAll("[data-sort-index]") || [])]);
    let best = null, bestD = Infinity;
    for (const el of items) {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      const d = inside ? -1 : Math.hypot(x - cx, y - cy);
      if (d < bestD) { bestD = d; best = { el, cx, cy, r }; }
    }
    if (!best) return 0;
    const i = +(best.el.dataset.sortIndex || 0);
    const after = axis === "y" ? y > best.cy : axis === "x" ? x > best.cx : (y > best.r.bottom ? true : y < best.r.top ? false : x > best.cx);
    return i + (after ? 1 : 0);
  }, [containerRef, axis]);

  useEffect(() => {
    function move(e) {
      const s = st.current;
      if (!s || e.pointerId !== s.id) return;
      s.x = e.clientX; s.y = e.clientY;
      if (!s.started) {
        if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < (s.handle ? 4 : 8)) return;
        s.started = true;
      }
      e.preventDefault();
      setDrag({ from: s.index, over: target(e.clientX, e.clientY), x: e.clientX, y: e.clientY });
    }
    function end(e, cancel = false) {
      const s = st.current;
      if (!s || (e && e.pointerId !== undefined && e.pointerId !== s.id)) return;
      st.current = null;
      if (s.started) {
        // Swallow the click that follows a drag, so it doesn't select or open the page.
        const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => removeEventListener("click", stop, { capture: true }), 0);
        setDrag(null);
        if (!cancel) cb.current(s.index, target(s.x, s.y));
      }
    }
    const up = (e) => end(e);
    const cancel = (e) => end(e, true);
    const key = (e) => { if (e.key === "Escape" && st.current) { if (st.current.started) e.preventDefault(); end(null, true); setDrag(null); } };
    addEventListener("pointermove", move, { passive: false });
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    addEventListener("keydown", key);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel); removeEventListener("keydown", key); };
  }, [target]);

  // Scroll the page while dragging near the top or bottom edge.
  useEffect(() => {
    if (!drag) return;
    let raf = 0;
    const tick = () => {
      const s = st.current;
      if (s?.started) {
        const edge = 70, h = innerHeight;
        const dy = s.y < edge ? -(edge - s.y) / 4 : s.y > h - edge ? (s.y - (h - edge)) / 4 : 0;
        if (dy) { scrollBy(0, dy); setDrag((d) => d && { ...d, over: target(s.x, s.y) }); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [!!drag, target]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Props for the element that starts a drag.
   * handle: a dedicated grip (touch allowed). Otherwise only mouse/pen start a drag, so touch scrolling keeps working.
   */
  const dragProps = useCallback((/** @type {number} */ index, handle = false) => ({
    onPointerDown(/** @type {PointerEvent} */ e) {
      if (e.button !== 0) return;
      if (!handle && e.pointerType === "touch") return;
      if (/** @type {HTMLElement} */ (e.target).closest("input, textarea, select, [data-no-drag]")) return;
      st.current = { id: e.pointerId, index, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, started: false, handle };
    },
  }), []);

  return { drag, dragProps };
}

/** Move the item at `from` so it lands at insertion index `to` (0..length). Returns a new array. */
export function moveItem(list, from, to) {
  if (to === from || to === from + 1) return list;
  const out = list.slice();
  const [it] = out.splice(from, 1);
  out.splice(to > from ? to - 1 : to, 0, it);
  return out;
}

/** Move a set of items (by predicate) so they land together at insertion index `to`, keeping their order. */
export function moveMany(list, pick, to) {
  const moving = list.filter(pick);
  if (!moving.length) return list;
  const before = list.slice(0, to).filter((x) => !pick(x));
  const after = list.slice(to).filter((x) => !pick(x));
  return [...before, ...moving, ...after];
}
