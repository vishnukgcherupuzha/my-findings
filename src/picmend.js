// Picmend: product name for the image tools under /tools/image. Sibling of Linemend (PDF).
import { SITE } from "./site.js";

export const PICMEND = {
  name: "Picmend",
  byline: `by ${SITE.name}`,
  full: `Picmend by ${SITE.name}`,
  base: "/tools/image",
  tagline: "Private image tools in your browser",
};

/** True for the /tools/image hub and every page under it. */
export const isPicmendPath = (path) => path === PICMEND.base || path.startsWith(`${PICMEND.base}/`);

export const picmendTitle = (title) => `${title} · ${PICMEND.name}`;
