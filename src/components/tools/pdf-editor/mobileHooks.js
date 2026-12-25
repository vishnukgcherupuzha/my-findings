import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { mainHref } from "../../../lib/toolHref.js";

// Keep in step with the phone block in editor.css. The second part is a phone held sideways.
const QUERY = "(max-width: 899px), (max-height: 500px) and (pointer: coarse)";
const watch = (cb) => { const m = matchMedia(QUERY); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
export const useMobile = () => useSyncExternalStore(watch, () => matchMedia(QUERY).matches);

/** Height in px the on-screen keyboard covers at the bottom of the window, while `active`. */
export function useKeyboard(active) {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const read = () => setKb(Math.max(0, Math.round(innerHeight - vv.height * vv.scale - vv.offsetTop)));
    read();
    vv.addEventListener("resize", read);
    vv.addEventListener("scroll", read);
    return () => { vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); setKb(0); };
  }, [active]);
  return active ? kb : 0;
}

/** iOS zooms the whole page when small text gets focus; the editor has its own zoom, so stop that while it is open. */
export function useNoFocusZoom(active) {
  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
    const m = document.querySelector('meta[name="viewport"]');
    if (!active || !ios || !m) return;
    const was = m.content;
    m.content = `${was}, maximum-scale=1`;
    return () => { m.content = was; };
  }, [active]);
}

/** While `active`, the browser's back button asks first. `ask()` resolves true when it is OK to leave. */
export function useBackGuard(active, ask) {
  const askRef = useRef(ask);
  useLayoutEffect(() => { askRef.current = ask; });
  useEffect(() => {
    if (!active) return;
    let busy = false, leaving = false;
    const hold = () => { if (!history.state?.peGuard) history.pushState({ ...history.state, peGuard: true }, ""); };
    hold();
    const onPop = async () => {
      if (leaving) return;
      hold();
      if (busy) return;
      busy = true;
      leaving = await askRef.current();
      busy = false;
      if (!leaving) return;
      // Nothing to go back to (opened in a new tab): show the tool list instead.
      const t = setTimeout(() => location.assign(mainHref("/tools", "/tools/pdf")), 500);
      addEventListener("pagehide", () => clearTimeout(t), { once: true });
      history.go(-2);
    };
    addEventListener("popstate", onPop);
    return () => {
      removeEventListener("popstate", onPop);
      if (!leaving && history.state?.peGuard) history.back(); // take the extra step out again
    };
  }, [active]);
}
