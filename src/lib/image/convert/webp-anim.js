// Animated WebP check for the converters. Browsers decode only the first frame of an animated WebP into a canvas,
// so the converter tells the user ("Animated WebP: only the first frame is kept") instead of dropping frames silently.
// Reads only the RIFF chunk headers: an animated file has the animation flag in VP8X and an ANIM chunk.

export const ANIM_NOTE = "Animated WebP: only the first frame is kept";
const HEAD = 64 * 1024; // VP8X is always first and ANIM follows it (after an optional ICC profile)

const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

/**
 * Is this WebP animated? Never throws: anything that isn't a WebP RIFF file is "not animated".
 * @param {ArrayBuffer | Uint8Array} buf the file, or at least its first few KB
 */
export function isAnimatedWebp(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 16 || tag(b, 0) !== "RIFF" || tag(b, 8) !== "WEBP") return false;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 12; i + 8 <= b.length;) {
    const id = tag(b, i), size = dv.getUint32(i + 4, true);
    if (id === "ANIM" || id === "ANMF") return true;
    if (id === "VP8X" && i + 8 < b.length && b[i + 8] & 0x02) return true; // animation flag
    if (id === "VP8 " || id === "VP8L") return false; // a still image's bitstream: no animation chunks after it
    i += 8 + size + (size & 1); // chunks are padded to an even length
  }
  return false;
}

const isWebp = (file) => /\.webp$/i.test(file?.name ?? "") || file?.type === "image/webp";

/** Per-file note for the converter row, or undefined. Reads only the first 64 KB of the file. */
export async function webpNote(file) {
  if (!isWebp(file)) return undefined;
  try { return isAnimatedWebp(await file.slice(0, HEAD).arrayBuffer()) ? ANIM_NOTE : undefined; } catch { return undefined; }
}
