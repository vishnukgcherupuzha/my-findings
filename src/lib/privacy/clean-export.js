// Screenshot scrubber: make sure an exported picture carries no metadata.
// The export is re-encoded from a canvas, which already drops EXIF, GPS, XMP and text chunks. As a second line of
// defence the bytes also go through the photo metadata remover, and `metadataBlocks` lists anything left so the
// tool can say what it checked.
import { stripMetadata, detectFormat } from "../metadata/strip.js";

const ascii = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));

/**
 * Names of metadata blocks in a JPEG or PNG: JPEG APP1-APP15 (EXIF, XMP, ICC, Photoshop...) and comments,
 * PNG text, EXIF and time chunks. The JFIF header, ICC colour profile, Adobe colour marker and colour-only PNG
 * chunks are not metadata about you.
 * @param {Uint8Array} b
 * @returns {string[]}
 */
export function metadataBlocks(b) {
  const out = [], f = detectFormat(b);
  if (f === "jpeg") {
    for (let i = 2; i + 4 <= b.length && b[i] === 0xff;) {
      const m = b[i + 1];
      if (m === 0xda || m === 0xd9) break; // image data starts
      const len = (b[i + 2] << 8) | b[i + 3];
      const id = ascii(b, i + 4, 5);
      const colourOnly = (m === 0xe2 && id === "ICC_P") || (m === 0xee && id === "Adobe"); // colour decoding, not about you
      if (m >= 0xe1 && m <= 0xef && !colourOnly) out.push(ascii(b, i + 4, 4) === "Exif" ? "EXIF" : ascii(b, i + 4, 4) === "http" ? "XMP" : `APP${m - 0xe0}`);
      if (m === 0xfe) out.push("Comment");
      i += 2 + len;
    }
  } else if (f === "png") {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let i = 8; i + 8 <= b.length;) {
      const len = dv.getUint32(i), t = ascii(b, i + 4, 4);
      if (/^(tEXt|iTXt|zTXt|eXIf|tIME)$/.test(t)) out.push(t);
      if (t === "IEND") break;
      i += 12 + len;
    }
  }
  return out;
}

/**
 * Final pass on exported bytes.
 * @param {Uint8Array} bytes JPEG or PNG from canvas.toBlob
 * @returns {{ bytes: Uint8Array, left: string[] }} `left` is empty when nothing identifying remains
 */
export function cleanExport(bytes) {
  let out = bytes;
  try { out = stripMetadata(bytes).bytes; } catch { /* unknown format: keep the canvas output as is */ }
  return { bytes: out, left: metadataBlocks(out) };
}
