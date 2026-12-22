// Custom illustrated tool icons (src/assets/tool-icons/<slug>.svg), returned as inline SVG strings.
// Shared by ToolIcon.astro and React islands (Home.jsx). Ids are made unique per call so icons can repeat on a page.
const files = /** @type {Record<string, string>} */ (import.meta.glob("../assets/tool-icons/*.svg", { query: "?raw", import: "default", eager: true }));
// Simplified versions for small sizes (sidebar, chips), used by `flat` icons when one exists.
const small = /** @type {Record<string, string>} */ (import.meta.glob("../assets/tool-icons/small/*.svg", { query: "?raw", import: "default", eager: true }));
let seq = 0;

export const hasToolIcon = (/** @type {string} */ slug) => !!files[`../assets/tool-icons/${slug}.svg`];

/** @param {string} slug @param {string} [cls] @returns {string} "" when the tool has no custom icon */
export function toolIconSvg(slug, cls = "") {
  const raw = (cls.includes("ti-flat") && small[`../assets/tool-icons/small/${slug}.svg`]) || files[`../assets/tool-icons/${slug}.svg`];
  if (!raw) return "";
  const uid = `ti-${slug}-${++seq}`;
  const ids = [...raw.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  let svg = raw.replace(/<\?xml[^>]*>/, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  for (const id of ids) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    svg = svg
      .replace(new RegExp(`\\bid="${esc}"`, "g"), `id="${uid}-${id}"`)
      .replace(new RegExp(`url\\(#${esc}\\)`, "g"), `url(#${uid}-${id})`)
      .replace(new RegExp(`(xlink:)?href="#${esc}"`, "g"), (_m, x) => `${x ?? ""}href="#${uid}-${id}"`);
  }
  return svg
    .replace(/<ellipse\b/, '<ellipse class="ti-shadow"')
    .replace(/<svg\b([^>]*)>/, (_m, attrs) => `<svg${attrs.replace(/\s(width|height|class|aria-hidden|focusable)="[^"]*"/g, "")} class="tool-icon ti-${slug} ${cls}" aria-hidden="true" focusable="false">`);
}
