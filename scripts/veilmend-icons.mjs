// Generates the Veilmend favicon and install icons from the one source logo (src/assets/brand/veilmend-logo.svg).
// Writes public/veilmend/{favicon.svg, apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png}.
// Run: node scripts/veilmend-icons.mjs
import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const BG = "#14160F", ROSE = "#FF8FA8", OUT = "public/veilmend";
const src = readFileSync("src/assets/brand/veilmend-logo.svg", "utf8");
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

mkdirSync(OUT, { recursive: true });
// Favicon: the tile cropped to the same 16..106 box the sister brands use.
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="16 16 90 90">${noShadow}</svg>\n`;
writeFileSync(`${OUT}/favicon.svg`, favicon);
// Apple touch icon: opaque (iOS adds its own mask), rose behind the cropped tile like the siblings.
writeFileSync(`${OUT}/apple-touch-icon.png`, png(`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="16 16 90 90"><rect x="16" y="16" width="90" height="90" fill="${ROSE}"/>${noShadow}</svg>`));
// "any": transparent, tile fills the icon. Maskable: dark full-bleed, tile inside the 80% safe zone.
for (const n of [192, 512]) writeFileSync(`${OUT}/icon-${n}.png`, png(fit(n, 0.94, noShadow)));
writeFileSync(`${OUT}/icon-maskable-512.png`, png(fit(512, 0.62, noShadow, `<rect width="512" height="512" fill="${BG}"/>`)));
console.log(`Veilmend icons written to ${OUT}/`);
