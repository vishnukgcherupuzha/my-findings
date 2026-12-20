import { useRef } from "react";
import { useFileDrop } from "../useFileDrop.js";

/**
 * Hidden PDF file input plus window-wide drop handling. onFiles gets every dropped or picked file.
 * @param {{ onFiles: (files: File[]) => void, multiple?: boolean }} o
 */
export function usePdfInput({ onFiles, multiple = false }) {
  const ref = useRef(/** @type {HTMLInputElement | null} */ (null));
  const drag = useFileDrop((_f, all) => onFiles(multiple ? all : all.slice(0, 1)));
  const input = (
    <input ref={ref} type="file" accept="application/pdf,.pdf" multiple={multiple} hidden
      onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ""; if (fs.length) onFiles(fs); }} />
  );
  return { input, drag, pick: () => ref.current?.click() };
}
