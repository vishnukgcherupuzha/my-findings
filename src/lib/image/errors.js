// Plain-English checks and error messages for Picmend batch tools. A bad file gets one clear sentence on its own
// row; it never stops the other photos. Type is judged by extension AND mime type, because browsers often give
// HEIC files an empty mime type and some downloads carry the wrong one.

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,.heic,.heif";
export const MAX_BYTES = 200 * 1024 * 1024;
export const MAX_PIXELS = 100e6;

// Extension -> [mime, label]. Labels are what people call the format.
const KINDS = {
  jpg: ["image/jpeg", "JPG"], jpeg: ["image/jpeg", "JPG"], jfif: ["image/jpeg", "JPG"], png: ["image/png", "PNG"],
  webp: ["image/webp", "WebP"], avif: ["image/avif", "AVIF"], gif: ["image/gif", "GIF"], bmp: ["image/bmp", "BMP"],
  heic: ["image/heic", "HEIC"], heif: ["image/heif", "HEIF"], tif: ["image/tiff", "TIFF"], tiff: ["image/tiff", "TIFF"],
  svg: ["image/svg+xml", "SVG"], ico: ["image/x-icon", "ICO"],
};
const MIME_LABEL = Object.fromEntries(Object.values(KINDS).map(([m, l]) => [m, l]));

const extOf = (name = "") => { const i = name.lastIndexOf("."); return i > 0 ? name.slice(i + 1).toLowerCase() : ""; };
const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

/** What kind of file this is, from its extension first, then its mime type. */
function kindOf(file) {
  const ext = extOf(file.name), mime = (file.type || "").toLowerCase();
  const k = KINDS[ext];
  return { ext, mime, label: k?.[1] ?? MIME_LABEL[mime] ?? (ext ? ext.toUpperCase() : mime || "unknown type"), image: !!k || mime.startsWith("image/") };
}

/** Does the file match an `accept` string ("image/png,.heic,image/*")? Matches on extension or mime. */
export function accepts(file, accept = IMAGE_ACCEPT) {
  const { ext, mime } = kindOf(file);
  const extMime = KINDS[ext]?.[0];
  return accept.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).some((a) => {
    if (a.startsWith(".")) return a.slice(1) === ext || (mime && KINDS[a.slice(1)]?.[0] === mime);
    if (a.endsWith("/*")) return mime.startsWith(a.slice(0, -1)) || !!extMime?.startsWith(a.slice(0, -1));
    return a === mime || a === extMime;
  });
}

/** Labels for an accept string, for messages: "JPG, PNG or HEIC". */
export function acceptLabels(accept = IMAGE_ACCEPT) {
  const out = [];
  for (const a of accept.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) {
    const l = a.startsWith(".") ? KINDS[a.slice(1)]?.[1] : MIME_LABEL[a];
    if (l && !out.includes(l)) out.push(l);
  }
  return out.length > 1 ? `${out.slice(0, -1).join(", ")} or ${out.at(-1)}` : out[0] ?? "image";
}

/** Check a file before decoding. @returns {string|null} a message, or null when it is fine. */
export function checkFile(file, { accept = IMAGE_ACCEPT, maxBytes = MAX_BYTES } = {}) {
  if (!file || !file.size) return "This file is empty.";
  if (!accepts(file, accept)) {
    const k = kindOf(file);
    return k.image && accepts(file, IMAGE_ACCEPT)
      ? `This tool takes ${acceptLabels(accept)} files. This one is ${k.label}.`
      : `This file is not an image we can open (${k.label}).`;
  }
  if (file.size > maxBytes) return `This file is too big (${mb(file.size)}). The limit is ${mb(maxBytes)}.`;
  return null;
}

/** Check decoded size. @returns {string|null} */
export function checkPixels(w, h, maxPixels = MAX_PIXELS) {
  const n = w * h;
  if (n <= maxPixels) return null;
  const mp = (x) => (x / 1e6).toFixed(x < 10e6 ? 1 : 0).replace(/\.0$/, "");
  return `This photo is too large to process on this device (${mp(n)} MP). The limit is ${mp(maxPixels)} MP.`;
}

/** Turn whatever decode() threw into one plain sentence. */
export function explainDecodeError(e, file) {
  const msg = String(e?.message ?? e ?? "");
  if (e?.name === "AbortError") return "Cancelled.";
  if (e instanceof RangeError || /memory|allocat|too large|out of/i.test(msg)) return "This photo is too large to open on this device. Try a smaller copy.";
  if (file && kindOf(file).label.startsWith("HEI")) return "This HEIC photo could not be opened. Try Safari, or export it from Photos as JPG first.";
  return "This photo looks damaged or incomplete.";
}
