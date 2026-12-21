// Generates every Linemend icon from the one source logo (src/assets/brand/linemend-logo.svg).
// Run: node scripts/linemend-icons.mjs
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";

const BG = "#14160F";
const src = readFileSync("src/assets/brand/linemend-logo.svg", "utf8");
const inner = src.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const noShadow = inner.replace(/<ellipse class="lm-shadow"[^>]*\/>/, "");

// The 3D tile spans x 18..103, y 18..104 of the 120 box. `fit` places that span in an n×n canvas.
const tile = { x: 18, y: 18, w: 85, h: 86 };
const fit = (n, share, body, bg = "") => {
  const s = (n * share) / Math.max(tile.w, tile.h);
  const ox = (n - tile.w * s) / 2 - tile.x * s, oy = (n - tile.h * s) / 2 - tile.y * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${n} ${n}">${bg}<g transform="translate(${ox} ${oy}) scale(${s})">${body}</g></svg>`;
};
const png = (svg) => new Resvg(svg).render().asPng();

// "any": transparent, tile fills the icon. Maskable: dark full-bleed, tile inside the 80% safe zone.
for (const n of [192, 512]) writeFileSync(`public/linemend/icon-${n}.png`, png(fit(n, 0.94, noShadow)));
writeFileSync("public/linemend/icon-maskable-512.png", png(fit(512, 0.62, noShadow, `<rect width="512" height="512" fill="${BG}"/>`)));
// iOS ignores transparency (shows black), so the home-screen icon sits on the brand dark.
writeFileSync("public/linemend/apple-touch-icon.png", png(fit(180, 0.72, noShadow, `<rect width="180" height="180" fill="${BG}"/>`)));
writeFileSync("public/linemend/icon.svg", fit(512, 0.94, noShadow));
writeFileSync("public/linemend/favicon.svg", fit(64, 0.98, noShadow));
console.log("Linemend icons written to public/linemend/");
