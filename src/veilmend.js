// Veilmend: product name for the privacy tools under /tools/privacy. Sibling of Linemend (PDF) and Picmend (image).
import { SITE } from "./site.js";

export const VEILMEND = {
  name: "Veilmend",
  byline: `by ${SITE.name}`,
  full: `Veilmend by ${SITE.name}`,
  base: "/tools/privacy",
  tagline: "Free privacy tools in your browser",
};

/** True for the /tools/privacy hub and every page under it. */
export const isVeilmendPath = (path) => path === VEILMEND.base || path.startsWith(`${VEILMEND.base}/`);

/** True for pages under the hub (the tools and their helper pages), not the hub itself. No analytics on any of them,
 *  and only the video pages in tutorials/ load anything from another site (YouTube). */
export const isVeilmendTool = (path) => path.startsWith(`${VEILMEND.base}/`);

export const veilmendTitle = (title) => `${title} · ${VEILMEND.name}`;
