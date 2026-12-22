// Favicon set: drawing each size from one source (image or letter/emoji), the web manifest, the HTML snippet and the
// file list. Pure text builders are separate from canvas code so they can be unit tested.
import { encodeIco } from "./ico.js";

export const ICO_SIZES = [16, 32, 48];
/** Every PNG in the set: [file name, size, must be opaque]. */
export const PNGS = [
  ["favicon-16x16.png", 16, false],
  ["favicon-32x32.png", 32, false],
  ["apple-touch-icon.png", 180, true], // iOS fills transparency with black, so it is always opaque
  ["android-chrome-192x192.png", 192, false],
  ["android-chrome-512x512.png", 512, false],
];
export const FILES = ["favicon.ico", ...PNGS.map(([n]) => n), "site.webmanifest", "favicon-html.txt"];

const HEX = /^#[0-9a-f]{6}$/i;
const safeColour = (c, d) => (HEX.test(c || "") ? c.toLowerCase() : d);

/** site.webmanifest contents. */
export function manifest({ name = "", shortName = "", theme = "#ffffff", background = "#ffffff" } = {}) {
  const n = name.trim() || "My website";
  return JSON.stringify({
    name: n,
    short_name: shortName.trim() || n.slice(0, 12),
    icons: [
      { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    theme_color: safeColour(theme, "#ffffff"),
    background_color: safeColour(background, "#ffffff"),
    display: "standalone",
  }, null, 2) + "\n";
}

/** The <head> snippet. Files are expected in the site's root folder. */
export function htmlSnippet({ theme = "#ffffff" } = {}) {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    `<meta name="theme-color" content="${safeColour(theme, "#ffffff")}">`,
  ].join("\n") + "\n";
}

/** Fit (whole image, padded) or crop (fill the square) rectangle for a w×h source inside a box of side `box` at (o, o). */
export function placeSource(w, h, box, o, mode = "fit") {
  const s = mode === "crop" ? Math.max(box / w, box / h) : Math.min(box / w, box / h);
  const dw = w * s, dh = h * s;
  return { dx: o + (box - dw) / 2, dy: o + (box - dh) / 2, dw, dh };
}

const mk = (n) => { const c = document.createElement("canvas"); c.width = c.height = n; return c; };

function shapePath(x, n, shape) {
  x.beginPath();
  if (shape === "circle") x.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  else if (shape === "rounded") { const r = n * 0.2; x.moveTo(r, 0); x.arcTo(n, 0, n, n, r); x.arcTo(n, n, 0, n, r); x.arcTo(0, n, 0, 0, r); x.arcTo(0, 0, n, 0, r); x.closePath(); }
  else x.rect(0, 0, n, n);
}

/** High-quality downscale: halve in steps so small icons don't alias. */
function stepDown(src, w, h, tw, th) {
  let cur = src, cw = w, ch = h;
  while (cw / 2 >= tw * 1.01 && ch / 2 >= th * 1.01) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(cw / 2)); c.height = Math.max(1, Math.round(ch / 2));
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(cur, 0, 0, c.width, c.height);
    cur = c; cw = c.width; ch = c.height;
  }
  return { img: cur, w: cw, h: ch };
}

/**
 * One icon of side n.
 * @param {{ kind: "image"|"text", img?: CanvasImageSource & { width: number, height: number }, text?: string, font?: string,
 *   fg?: string, bg: string, transparent: boolean, shape: string, fit: string, pad: number }} o  pad: % of the side, each edge
 */
export function drawIcon(n, o, { opaque = false } = {}) {
  const c = mk(n), x = c.getContext("2d");
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  const clear = o.transparent && o.kind !== "text"; // a letter always sits on its colour
  const filled = opaque || !clear;
  if (filled) {
    x.fillStyle = clear ? "#ffffff" : o.bg;
    if (opaque) x.fillRect(0, 0, n, n); // apple-touch-icon: full square, iOS rounds the corners itself
    else { shapePath(x, n, o.shape); x.fill(); }
  }
  const pad = (Math.max(0, Math.min(40, o.pad)) / 100) * n, box = n - 2 * pad;
  if (o.kind === "text") {
    const t = [...(o.text || "").trim()].slice(0, 2).join("") || "A";
    x.font = `800 100px ${o.font || '"Inter Variable", Inter, system-ui, sans-serif'}`;
    const m = x.measureText(t);
    const tw = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width), th = (m.actualBoundingBoxAscent || 72) + (m.actualBoundingBoxDescent || 0);
    const k = Math.min(box / tw, box / th);
    x.font = `800 ${100 * k}px ${o.font || '"Inter Variable", Inter, system-ui, sans-serif'}`;
    x.fillStyle = o.fg || "#000000";
    x.textBaseline = "alphabetic"; x.textAlign = "left";
    const left = n / 2 - (tw * k) / 2 + (m.actualBoundingBoxLeft || 0) * k;
    const base = n / 2 - (th * k) / 2 + (m.actualBoundingBoxAscent || 72) * k;
    x.fillText(t, left, base);
  } else if (o.img) {
    x.save();
    if (filled && !opaque && o.shape !== "square") { shapePath(x, n, o.shape); x.clip(); }
    if (o.fit === "crop") { x.beginPath(); x.rect(pad, pad, box, box); x.clip(); }
    const r = placeSource(o.img.width, o.img.height, box, pad, o.fit);
    const s = stepDown(o.img, o.img.width, o.img.height, r.dw, r.dh);
    x.drawImage(s.img, r.dx, r.dy, r.dw, r.dh);
    x.restore();
  }
  return c;
}

const png = (c) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Your browser couldn't make a PNG."))), "image/png"));

/** Every file in the set, as [{ name, blob }], ready for makeZip. */
export async function buildSet(o, meta) {
  const files = [];
  const ico = [];
  for (const n of ICO_SIZES) ico.push({ size: n, png: new Uint8Array(await (await png(drawIcon(n, o))).arrayBuffer()) });
  files.push({ name: "favicon.ico", blob: new Blob([encodeIco(ico)], { type: "image/x-icon" }) });
  for (const [name, n, opaque] of PNGS) files.push({ name, blob: await png(drawIcon(n, o, { opaque })) });
  files.push({ name: "site.webmanifest", blob: new Blob([manifest(meta)], { type: "application/manifest+json" }) });
  files.push({ name: "favicon-html.txt", blob: new Blob([htmlSnippet(meta)], { type: "text/plain" }) });
  return files;
}
