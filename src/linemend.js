// Linemend: product name for the PDF tools under /tools/pdf. The rest of the site stays branded vshnoooooo.
import { SITE } from "./site.js";

export const LINEMEND = {
  name: "Linemend",
  byline: `by ${SITE.name}`,
  full: `Linemend by ${SITE.name}`,
  base: "/tools/pdf",
  tagline: "Private PDF tools in your browser",
};

/** True for the /tools/pdf hub and every page under it. */
export const isLinemendPath = (path) => path === LINEMEND.base || path.startsWith(`${LINEMEND.base}/`);

/** "{title} · Linemend" on every PDF tool page. The header still shows "by vshnoooooo" and links home. */
export const linemendTitle = (title) => `${title} · ${LINEMEND.name}`;
