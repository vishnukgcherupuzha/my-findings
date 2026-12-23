import { createElement } from "react";
import { Eraser, Highlighter, Image as ImageIcon, Square, Table, Type } from "lucide-react";
import { itemCss } from "../../../lib/pdf/convert.js";

/** React style object for a model element (same CSS as the exported HTML). */
export const styleObj = (it) => cssObj(itemCss(it));

/** "a-b:c;d:e" -> { aB: "c", d: "e" } */
export function cssObj(css) {
  const o = {};
  for (const decl of css.split(";")) {
    const i = decl.indexOf(":");
    if (i < 0) continue;
    const k = decl.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    o[k] = decl.slice(i + 1).trim();
  }
  return o;
}

export const FONTS = [
  { label: "Inter", value: '"Inter Variable", Inter, system-ui, sans-serif' },
  { label: "Fraunces", value: "Fraunces, Georgia, serif" },
  { label: "Helvetica / Arial", value: "Helvetica, Arial, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times", value: '"Times New Roman", Times, serif' },
  { label: "Courier", value: '"Courier New", Courier, monospace' },
  { label: "JetBrains Mono", value: '"JetBrains Mono Variable", "JetBrains Mono", monospace' },
];
export const DEFAULT_FONT = FONTS[0].value;

export const SWATCHES = ["#1C1F16", "#FFFFFF", "#D93A2B", "#E8891A", "#2F7D32", "#1F5FBF", "#7A3FB8", "#8A8F7C"];
export const HIGHLIGHTS = ["#F6E94B", "#CBF53D", "#8DE0FF", "#FFB3C7", "#FFD08A"];

export const KINDS = {
  text: { icon: createElement(Type, { size: 14, "aria-hidden": true }), name: "Text" },
  rect: { icon: createElement(Square, { size: 14, "aria-hidden": true }), name: "Box" },
  highlight: { icon: createElement(Highlighter, { size: 14, "aria-hidden": true }), name: "Highlight" },
  whiteout: { icon: createElement(Eraser, { size: 14, "aria-hidden": true }), name: "Eraser" },
  image: { icon: createElement(ImageIcon, { size: 14, "aria-hidden": true }), name: "Image" },
  table: { icon: createElement(Table, { size: 14, "aria-hidden": true }), name: "Table" },
};
export const kindOf = (it) => (it.type === "rect" ? it.kind || "rect" : it.type);
export const labelOf = (it) =>
  it.type === "text" ? it.text.trim().slice(0, 60) || "Empty text"
    : it.type === "table" ? `Table ${it.cols.length} × ${it.cells.length}`
      : KINDS[kindOf(it)]?.name || "Element";

export function readImage(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => {
      const img = new Image();
      img.onload = () => resolve({ src: r.result, w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => reject(new Error("Unsupported image"));
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

export const htmlFile = (html, title) => new File([html], `${title || "document"}.html`, { type: "text/html" });
/** Can this browser hand an HTML file to the share sheet? */
export const canShareHtml = () => { try { return !!navigator.canShare?.({ files: [htmlFile("<p>", "test")] }); } catch { return false; } };

export function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); // iPhones ask first, and the file must still be there when they do
  dispatchEvent(new CustomEvent("tool:done", { detail: { file: name } }));
}

/** Print an HTML document through a hidden iframe (the browser's "Save as PDF" keeps fonts and vectors). */
/** `onDone` runs after the print dialog closes (print() blocks until then). */
export function printHtml(html, onDone) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = async () => {
    const d = f.contentDocument;
    await Promise.all([...d.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
    await d.fonts?.ready;
    // Pages that differ in size from the first one (turned or mixed PDFs) print on their own paper size.
    const css = [], first = d.querySelector(".pg");
    d.querySelectorAll(".pg").forEach((p, i) => {
      const w = p.style.getPropertyValue("--w"), h = p.style.getPropertyValue("--h");
      if (w === first.style.getPropertyValue("--w") && h === first.style.getPropertyValue("--h")) return;
      css.push(`@page pg${i}{size:${w}px ${h}px;margin:0}`);
      p.style.setProperty("page", `pg${i}`);
    });
    if (css.length) d.head.append(Object.assign(d.createElement("style"), { textContent: css.join("") }));
    f.contentWindow.focus();
    f.contentWindow.print();
    onDone?.();
    setTimeout(() => f.remove(), 60000);
  };
}

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? "⌘" : "Ctrl";
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const round = (n) => Math.round(n * 10) / 10;

export const MIN_FIT = 6;
/**
 * Largest font size (<= base) at which the element's wrapped text fits in `boxH` page px.
 * Measures the live element (offsetHeight is unaffected by the canvas zoom transform).
 * Returns { size, over } where `over` means it still overflows at the minimum size.
 */
export function fitSize(el, base, boxH) {
  const prev = el.style.fontSize;
  // Hide the selection chrome (cell outline, warning badge, handles) so only the text is measured.
  el.classList.add("measuring");
  const fits = (sz) => { el.style.fontSize = `${sz}px`; return el.scrollHeight <= boxH + 0.5; };
  let res;
  if (fits(base)) res = { size: base, over: false };
  else if (!fits(MIN_FIT)) res = { size: MIN_FIT, over: true };
  else {
    let lo = MIN_FIT, hi = base;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    res = { size: Math.floor(lo * 4) / 4, over: false };
  }
  el.style.fontSize = prev;
  el.classList.remove("measuring");
  return res;
}
