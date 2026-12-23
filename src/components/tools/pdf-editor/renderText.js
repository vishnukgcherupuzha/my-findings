// Draw a text item as a sharp picture, for letters the exported PDF has no font for (Malayalam, for example).
// The browser lays the text out first, with the same CSS as the canvas, so lines break and shape the same way.
import { itemCss } from "../../../lib/pdf/convert.js";

const SCALE = 4; // pixels per page px: about 384 dpi on paper

/** The lines the browser broke the text into: [{ text, x, y }], y being the baseline. */
function linesOf(el, size) {
  const node = el.lastChild, text = node.data, o = el.getBoundingClientRect(), r = document.createRange();
  const lines = [];
  let line = null;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") { line = null; continue; }
    r.setStart(node, i); r.setEnd(node, i + 1);
    const b = r.getClientRects()[0];
    // Justified text is drawn word by word, because the gaps between words are stretched.
    const gap = el.style.textAlign === "justify" && text[i] === " ";
    if (b && b.height && (!line || Math.abs(b.top - line.top) > size * 0.5)) lines.push(line = { text: "", top: b.top, x: Infinity });
    if (gap || !line) { if (gap) line = null; continue; }
    line.text += text[i];
    if (b?.width) line.x = Math.min(line.x, b.left - o.left);
  }
  const base = el.firstChild.getBoundingClientRect().bottom - (lines[0]?.top ?? 0);
  return lines.filter((l) => l.text.trim() && l.x < Infinity).map((l) => ({ text: l.text.trimEnd(), x: l.x, y: l.top - o.top + base }));
}

/**
 * @returns {Promise<{ png: Uint8Array, x: number, y: number, w: number, h: number } | null>} where the picture goes, in page px
 * from the item's top-left corner, before the item is turned or stretched. Null when there is nothing to draw.
 */
export async function renderText(it) {
  if (!it.text?.trim()) return null;
  const el = document.createElement("span");
  el.style.cssText = `position:fixed;white-space:pre;line-height:1;${itemCss({ ...it, x: 0, y: 0, angle: 0, sx: 1, opacity: 1 })};visibility:hidden`;
  // An empty box in front of the text sits on the first line's baseline.
  el.append(Object.assign(document.createElement("i"), { style: "display:inline-block;width:0;height:0" }), it.text);
  document.body.append(el);
  try {
    const cs = getComputedStyle(el), font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    await document.fonts.load(font, it.text).catch(() => {});
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    const setUp = () => { ctx.font = font; ctx.direction = cs.direction; ctx.textAlign = "left"; if (cs.letterSpacing !== "normal") ctx.letterSpacing = cs.letterSpacing; ctx.fillStyle = cs.color; };
    setUp();
    const under = it.underline ? { y: it.size * 0.1, h: Math.max(it.size * 0.06, 0.5) } : null;
    const lines = linesOf(el, it.size).map((l) => {
      const m = ctx.measureText(l.text);
      return { ...l, w: m.width, x1: l.x - m.actualBoundingBoxLeft, x2: l.x + Math.max(m.actualBoundingBoxRight, m.width), y1: l.y - m.actualBoundingBoxAscent, y2: l.y + Math.max(m.actualBoundingBoxDescent, under ? under.y + under.h : 0) };
    });
    if (!lines.length) return null;
    const x = Math.min(...lines.map((l) => l.x1)) - 1, y = Math.min(...lines.map((l) => l.y1)) - 1;
    const w = Math.max(...lines.map((l) => l.x2)) + 1 - x, h = Math.max(...lines.map((l) => l.y2)) + 1 - y;
    const s = Math.min(SCALE, 8000 / w, 8000 / h, Math.sqrt(16e6 / (w * h))); // phones refuse larger canvases
    canvas.width = Math.ceil(w * s); canvas.height = Math.ceil(h * s);
    setUp(); // resizing a canvas resets it
    ctx.scale(s, s); ctx.translate(-x, -y);
    for (const l of lines) {
      ctx.fillText(l.text, l.x, l.y);
      if (under) ctx.fillRect(l.x, l.y + under.y, l.w, under.h);
    }
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("The text could not be drawn");
    return { png: new Uint8Array(await blob.arrayBuffer()), x, y, w: canvas.width / s, h: canvas.height / s };
  } finally { el.remove(); }
}
