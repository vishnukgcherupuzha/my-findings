import { useEffect } from "react";

/** While `active`, the window stays at the top: iOS moves it to show a focused field and doesn't always move it back. */
export function useWindowPinned(active) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const back = () => { if (scrollY && vv.height * vv.scale > innerHeight - 80) scrollTo(0, 0); }; // not while the keyboard is up
    back();
    vv.addEventListener("resize", back);
    addEventListener("scroll", back, { passive: true });
    return () => { vv.removeEventListener("resize", back); removeEventListener("scroll", back); };
  }, [active]);
}
