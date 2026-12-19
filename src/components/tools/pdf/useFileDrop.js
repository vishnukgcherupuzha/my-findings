import { useEffect, useRef, useState } from "react";

/** Accept a file dropped anywhere on the window (onFile(first, allFiles)). Returns whether a file is being dragged over the page. */
export function useFileDrop(onFile) {
  const [drag, setDrag] = useState(false);
  const cb = useRef(onFile);
  useEffect(() => { cb.current = onFile; });
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setDrag(true); };
    const over = (e) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDrag(false); };
    const drop = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; setDrag(false); cb.current?.(e.dataTransfer.files[0], [...e.dataTransfer.files]); };
    addEventListener("dragenter", enter); addEventListener("dragover", over); addEventListener("dragleave", leave); addEventListener("drop", drop);
    return () => { removeEventListener("dragenter", enter); removeEventListener("dragover", over); removeEventListener("dragleave", leave); removeEventListener("drop", drop); };
  }, []);
  return drag;
}
