// Generates the Linemend app icons (PWA manifest) from the inline mark. Run: node scripts/linemend-icons.mjs
import { Resvg } from "@resvg/resvg-js";
import { writeFileSync } from "node:fs";
const LIME = "#CBF53D", INK = "#1C1F16", BG = "#14160F";
// "any" icon: rounded lime tile. Maskable: full-bleed dark square with the mark inside the 80% safe zone.
const mark = (s, o = 0) => `<path d="M${o + s * .25} ${o + s * .354}h${s * .5}M${o + s * .25} ${o + s * .646}h${s * .27}" stroke="${INK}" stroke-width="${s * .092}" stroke-linecap="round"/><path d="M${o + s * .646} ${o + s * .52}v${s * .25}" stroke="${INK}" stroke-width="${s * .083}" stroke-linecap="round"/>`;
const any = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><rect width="${n}" height="${n}" rx="${n * .22}" fill="${LIME}"/>${mark(n)}</svg>`;
const maskable = (n) => { const s = n * .6, o = n * .2; return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><rect width="${n}" height="${n}" fill="${BG}"/><rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${s * .22}" fill="${LIME}"/>${mark(s, 0).replace(/M([\d.]+) ([\d.]+)/g, (_, x, y) => `M${+x + o} ${+y + o}`)}</svg>`; };
const png = (svg) => new Resvg(svg).render().asPng();
for (const n of [192, 512]) writeFileSync(`public/linemend/icon-${n}.png`, png(any(n)));
writeFileSync("public/linemend/icon-maskable-512.png", png(maskable(512)));
writeFileSync("public/linemend/icon.svg", any(512));
console.log("Linemend icons written to public/linemend/");
