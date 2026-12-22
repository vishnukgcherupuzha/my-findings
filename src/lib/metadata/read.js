// Plain-English summary of what a photo gives away. Uses exifr, loaded only when someone drops a photo.
import { detectFormat } from "./strip.js";

const ascii = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));

/** WebP keeps EXIF as a raw TIFF chunk, which exifr can read directly. */
function webpExif(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 12; i + 8 <= b.length;) {
    const id = ascii(b, i, 4), size = dv.getUint32(i + 4, true);
    if (id === "EXIF") { const d = b.subarray(i + 8, i + 8 + size); return ascii(d, 0, 4) === "Exif" ? d.subarray(6) : d; }
    i += 8 + size + (size & 1);
  }
  return null;
}

const fmtDate = (s) => {
  const m = typeof s === "string" && s.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return s instanceof Date ? s.toLocaleString("en-GB") : null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace("Sept", "Sep");
};

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<{ gps: {lat:number, lon:number}|null, camera: string|null, lens: string|null, date: string|null, software: string|null, author: string|null, place: string|null }>}
 */
export async function readSummary(bytes) {
  const { default: exifr } = await import("exifr");
  const fmt = detectFormat(bytes);
  const src = fmt === "webp" ? webpExif(bytes) : bytes;
  let r = null;
  if (src) {
    try { r = await exifr.parse(src, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false, mergeOutput: true, reviveValues: false, translateValues: false }); } catch { r = null; }
  }
  r = r || {};
  let gps = null;
  try { const g = src ? await exifr.gps(src) : null; if (g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude)) gps = { lat: g.latitude, lon: g.longitude }; } catch { /* no GPS */ }
  const camera = [r.Make, r.Model].filter(Boolean).join(" ").replace(/^(\w+) \1 /i, "$1 ") || null;
  return {
    gps,
    camera,
    lens: r.LensModel || null,
    date: fmtDate(r.DateTimeOriginal || r.CreateDate || r.DateTime || r.DateCreated),
    software: r.Software || r.CreatorTool || null,
    author: r.Artist || r.Author || r.Creator || r.Byline || null,
    place: [r.City || r.city, r.State, r.Country || r.country].filter((x) => typeof x === "string").join(", ") || null,
  };
}
