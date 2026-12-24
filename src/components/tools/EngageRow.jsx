// Share / Feedback / Install at the foot of an editor's right panel. The site's floating pill (ToolEngage) is hidden while a
// file is open in the PDF or image editor, so these open its dialog and press its Install button, which is only un-hidden
// when installing is possible.
import { Download, MessageSquare, Share2 } from "lucide-react";
import { useEffect, useState } from "react";

const installButton = () => document.querySelector(".te-fab .js-lm-install");

/** True while the browser offers to install the app. */
export function useCanInstall() {
  const [canInstall, setCanInstall] = useState(false);
  useEffect(() => {
    const btn = installButton();
    if (!btn) return;
    const sync = () => setCanInstall(!btn.hidden);
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(btn, { attributes: true, attributeFilter: ["hidden"] });
    return () => mo.disconnect();
  }, []);
  return canInstall;
}

// The dialog and the iPhone hint live outside the editor, so real full screen has to end before they can show.
const run = async (fn) => {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  fn();
};
/** @param {"share" | "feedback"} detail */
export const openEngage = (detail) => run(() => dispatchEvent(new CustomEvent("tool-engage:open", { detail })));
// Deferred a tick so this click has finished bubbling before the pill's own outside-click handler sees its hint.
export const installApp = () => run(() => setTimeout(() => installButton()?.click()));

/** @param {{ app: string, className: string, btn: string }} props */
export default function EngageRow({ app, className, btn }) {
  const canInstall = useCanInstall();
  return (
    <div className={className} role="group" aria-label={`Share, feedback${canInstall ? " and install" : ""}`}>
      <button type="button" className={btn} onClick={() => openEngage("share")} title="Share this tool"><Share2 aria-hidden="true" />Share</button>
      <button type="button" className={btn} onClick={() => openEngage("feedback")} title="Send feedback"><MessageSquare aria-hidden="true" />Feedback</button>
      {canInstall && <button type="button" className={btn} onClick={installApp} title={`Install ${app} as an app`}><Download aria-hidden="true" />Install</button>}
    </div>
  );
}
