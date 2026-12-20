import { useEffect, useRef, useState } from "react";

/**
 * A page thumbnail that renders only when it scrolls near the screen (shared by Merge, Split and Organise).
 * w/h = page size as PDF.js draws it (its own /Rotate applied); rot = extra clockwise rotation shown with CSS.
 * @param {{ thumbs: any, index: number, w: number, h: number, rot?: number, blank?: boolean, width?: number, alt?: string, eager?: boolean }} p
 */
export function Thumb({ thumbs, index, w, h, rot = 0, blank = false, width = 180, alt = "", eager = false }) {
  const ref = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const [src, setSrc] = useState(/** @type {string | null} */ (null));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (blank || !thumbs) return;
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const want = () => thumbs.get(index, width).then((u) => alive && setSrc(u), () => alive && setFailed(true));
    if (eager || typeof IntersectionObserver === "undefined") { want(); return () => { alive = false; }; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) want();
      else thumbs.cancel(index, width);
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => { alive = false; io.disconnect(); thumbs.cancel(index, width); };
  }, [thumbs, index, width, blank, eager]);

  const odd = rot % 180 !== 0;
  const fw = odd ? h : w, fh = odd ? w : h; // final, after extra rotation
  const img = odd
    ? { width: `${(fh / fw) * 100}%`, height: `${(fw / fh) * 100}%` }
    : { width: "100%", height: "100%" };
  return (
    <span ref={ref} className={`pk-thumb${blank ? " blank" : ""}${src ? "" : " loading"}`} style={{ aspectRatio: `${fw} / ${fh}` }}>
      {src && <img src={src} alt={alt} draggable={false} style={{ ...img, transform: `translate(-50%, -50%) rotate(${rot}deg)` }} />}
      {failed && !src && <span className="pk-noprev">No preview</span>}
      {blank && <span className="pk-noprev">Blank page</span>}
    </span>
  );
}

