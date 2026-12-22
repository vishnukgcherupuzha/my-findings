import { useEffect, useRef, useState } from "react";

export const SR_ONLY = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };

// Result number: counts up once (500ms) when it first comes into view. The final value is always in the DOM
// for screen readers and in the server HTML; reduced motion shows it at once.
export default function CountUp({ n }) {
  const ref = useRef(null);
  const [v, setV] = useState(n);
  useEffect(() => {
    setV(n);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf, t0;
    const step = (t) => {
      t0 ??= t;
      const k = Math.min(1, (t - t0) / 500);
      setV(Math.round(n * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); raf = requestAnimationFrame(step); } });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [n]);
  return <><span ref={ref} aria-hidden="true">{v}</span><span style={SR_ONLY}>{n}</span></>;
}
