import { createContext, useEffect, useRef, useState } from "react";

/** Id of the current scene's heading, so repeated buttons ("Play the home voice") can say where they are. */
export const SceneHeading = createContext(undefined);

/**
 * Plays a short picture story once, when it scrolls into view. The server renders the finished picture (step = last),
 * so it is complete without JS or with reduced motion. Step -1 is the empty start.
 * @returns {[React.RefObject<any>, number, () => void]} ref to watch, current step, replay
 */
export function useStory(last, ms = 1000) {
  const ref = useRef(null);
  const [step, setStep] = useState(last);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setStep(-1);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); setPlaying(true); } }, { threshold: 0.45 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || step >= last) return;
    const t = setTimeout(() => setStep(step + 1), step < 0 ? 350 : ms);
    return () => clearTimeout(t);
  }, [playing, step, last, ms]);

  return [ref, step, () => { setStep(-1); setPlaying(true); }];
}

/** Index of the last scroll step that has passed a line 60% down the screen, or 0 above them all. */
export function useScrollStep() {
  const ref = useRef(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    // The watched area runs from far above the page down to the line, so a jump of any length still counts right.
    const passed = new Set();
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? passed.add(e.target) : passed.delete(e.target)));
      setStep(Math.max(0, passed.size - 1));
    }, { rootMargin: "1000000px 0px -40% 0px" });
    [...ref.current.children].forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return [ref, step];
}
