/* Scrollable page viewer with the floating page / zoom bar, shared by the tool workspaces.
   pages: [{ key, w, h, content }] where w/h are the page size at 100% (CSS px).
   The parent controls the current page via `page` + `onPage` so thumbnails stay in sync. */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const PageViewer = forwardRef(function PageViewer({ pages, page, onPage, dropLabel = "Drop to add", tools, label = "Page preview", initialFit = "width" }, ref) {
  const scroller = useRef(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  useLayoutEffect(() => { zoomRef.current = zoom; }, [zoom]);
  const maxW = Math.max(1, ...pages.map((p) => p.w));
  const maxH = Math.max(1, ...pages.map((p) => p.h));

  const fit = useCallback((mode) => {
    const el = scroller.current;
    if (!el) return;
    const z = mode === "page" ? (el.clientHeight - 108) / maxH : (el.clientWidth - (el.clientWidth < 600 ? 24 : 96)) / maxW;
    setZoom(clamp(Math.round(z * 100) / 100, 0.1, 4));
  }, [maxW, maxH]);

  const go = useCallback((n, smooth = true) => {
    const t = clamp(n, 1, pages.length);
    const el = scroller.current?.querySelector(`[data-pg="${t}"]`);
    if (el) scroller.current.scrollTo({ top: el.offsetTop - 76, behavior: smooth ? "smooth" : "auto" });
    onPage?.(t);
  }, [pages.length, onPage]);
  useImperativeHandle(ref, () => ({ go, fit }), [go, fit]);

  // First fit: page width, never upscaled past 100%.
  const fitted = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (fitted.current || !el || !pages.length) return;
    fitted.current = true;
    const zw = (el.clientWidth - (el.clientWidth < 600 ? 24 : 96)) / maxW;
    const z = initialFit === "page" ? Math.min(zw, (el.clientHeight - 108) / maxH) : zw;
    setZoom(clamp(Math.round(z * 100) / 100, 0.1, 1));
  }, [pages.length, maxW, maxH, initialFit]);

  // Ctrl/Cmd + scroll (and trackpad pinch, which browsers send as ctrl+wheel) zooms around the pointer,
  // like the PDF editor. Two-finger pinch on touch screens does the same.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const zoomAt = (z1, cx, cy) => {
      const z0 = zoomRef.current;
      z1 = clamp(Math.round(z1 * 100) / 100, 0.1, 4);
      if (z1 === z0) return;
      const r = el.getBoundingClientRect();
      const ox = cx - r.left + el.scrollLeft, oy = cy - r.top + el.scrollTop, k = z1 / z0;
      zoomRef.current = z1;
      setZoom(z1);
      requestAnimationFrame(() => { el.scrollLeft = ox * k - (cx - r.left); el.scrollTop = oy * k - (cy - r.top); });
    };
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAt(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    };
    let pinch = null;
    const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) });
    const onTs = (e) => { if (e.touches.length === 2) pinch = { z0: zoomRef.current, d0: mid(e.touches).d }; };
    const onTm = (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const m = mid(e.touches);
      zoomAt(pinch.z0 * (m.d / pinch.d0), m.x, m.y);
    };
    const onTe = (e) => { if (e.touches.length < 2) pinch = null; };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTs, { passive: true });
    el.addEventListener("touchmove", onTm, { passive: false });
    el.addEventListener("touchend", onTe);
    el.addEventListener("touchcancel", onTe);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTs); el.removeEventListener("touchmove", onTm);
      el.removeEventListener("touchend", onTe); el.removeEventListener("touchcancel", onTe);
    };
  }, []);

  // Report the page in view.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => requestAnimationFrame(() => {
      const mid = el.getBoundingClientRect().top + el.clientHeight / 3;
      let best = 1;
      el.querySelectorAll("[data-pg]").forEach((p) => { if (p.getBoundingClientRect().top <= mid) best = +p.dataset.pg; });
      if (best !== page) onPage?.(best);
    });
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [page, onPage]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[role=dialog],[role=alertdialog]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key === "=" || e.key === "+")) { e.preventDefault(); setZoom((z) => clamp(Math.round(z * 120) / 100, 0.1, 4)); }
      else if (mod && e.key === "-") { e.preventDefault(); setZoom((z) => clamp(Math.round((z / 1.2) * 100) / 100, 0.1, 4)); }
      else if (!mod && (e.key === "ArrowRight" || e.key === "j")) go(page + 1);
      else if (!mod && (e.key === "ArrowLeft" || e.key === "k")) go(page - 1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [go, page]);

  return (
    <section className="viewer" aria-label={label} data-drop={dropLabel}>
      <div className="vbar wb-bar">
        {tools}
        <div className="pager">
          <button type="button" className="icon wb-btn" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">‹</button>
          <label>
            <span className="sr">Page</span>
            <input type="number" min="1" max={pages.length} value={page} onChange={(e) => e.target.value && go(+e.target.value, false)} />
          </label>
          <span className="of">of {pages.length}</span>
          <button type="button" className="icon wb-btn" onClick={() => go(page + 1)} disabled={page >= pages.length} aria-label="Next page">›</button>
        </div>
        <div className="zoom">
          <button type="button" className="icon wb-btn" onClick={() => setZoom((z) => clamp(Math.round((z / 1.2) * 100) / 100, 0.1, 4))} aria-label="Zoom out">−</button>
          <span className="pct">{Math.round(zoom * 100)}%</span>
          <button type="button" className="icon wb-btn" onClick={() => setZoom((z) => clamp(Math.round(z * 120) / 100, 0.1, 4))} aria-label="Zoom in">+</button>
          <span className="sep" />
          <button type="button" className="fit wb-btn" onClick={() => fit("page")}>Fit page</button>
          <button type="button" className="fit wb-btn" onClick={() => fit("width")}>Fit width</button>
        </div>
      </div>
      <div className="pv-scroll" ref={scroller}>
        {pages.map((p, i) => (
          <div key={p.key} className={`pv-page${p.loading ? " loading" : ""}`} data-pg={i + 1} style={{ width: p.w * zoom, height: p.h * zoom }}>{p.content}</div>
        ))}
      </div>
    </section>
  );
});
