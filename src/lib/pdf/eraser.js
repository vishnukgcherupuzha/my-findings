// The eraser: a patch over the page. Download PDF takes out the text under it, so the patch itself is always solid,
// in the editor as in the file. Older drafts can hold see-through ones.
export const isEraser = (it) => it.type === "rect" && it.kind === "whiteout";

/** The item as it is drawn: an eraser never lets anything through. */
export function solid(it) {
  if (!isEraser(it)) return it;
  const fill = String(it.fill ?? "").trim(), hex = /^#(?:([0-9a-f]{6})(?:[0-9a-f]{2})?|([0-9a-f]{3})[0-9a-f]?)$/i.exec(fill), rgb = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)/i.exec(fill);
  return { ...it, opacity: 1, blend: undefined, fill: hex ? `#${hex[1] ?? hex[2]}` : rgb ? `rgb(${rgb.slice(1).join(", ")})` : "#FFFFFF" };
}
