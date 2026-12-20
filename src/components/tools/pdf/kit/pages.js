/** Size of a page as it appears (its own /Rotate applied). @param {{ w: number, h: number, rot: number }} p */
export const shownSize = (p) => (p.rot % 180 ? { w: p.h, h: p.w } : { w: p.w, h: p.h });
