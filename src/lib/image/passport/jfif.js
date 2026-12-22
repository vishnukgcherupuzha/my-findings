// Write a print resolution (dots per inch) into a JPEG's JFIF header, so photo apps and print shops size a
// 413 x 531 px photo as 35 x 45 mm. Browsers' canvas JPEGs carry density 1:1 with no unit; we patch it in place,
// or add a JFIF APP0 segment straight after the start marker when there is none (some engines write Exif first).

/** @param {Uint8Array} jpg @param {number} dpi @returns {Uint8Array} a patched copy */
export function setJpegDpi(jpg, dpi = 300) {
  if (jpg[0] !== 0xff || jpg[1] !== 0xd8) throw new Error("Not a JPEG");
  const hi = (dpi >> 8) & 0xff, lo = dpi & 0xff;
  const isJfif = jpg[2] === 0xff && jpg[3] === 0xe0 && String.fromCharCode(...jpg.subarray(6, 11)) === "JFIF\0";
  if (isJfif) {
    const out = jpg.slice();
    out[13] = 1; // units: dots per inch
    out[14] = hi; out[15] = lo; out[16] = hi; out[17] = lo;
    return out;
  }
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, hi, lo, hi, lo, 0x00, 0x00];
  const out = new Uint8Array(jpg.length + app0.length);
  out.set(jpg.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(jpg.subarray(2), 2 + app0.length);
  return out;
}

/** Read back { units, x, y } from a JFIF header, or null. */
export function readJpegDpi(jpg) {
  if (jpg[2] !== 0xff || jpg[3] !== 0xe0 || String.fromCharCode(...jpg.subarray(6, 11)) !== "JFIF\0") return null;
  return { units: jpg[13], x: (jpg[14] << 8) | jpg[15], y: (jpg[16] << 8) | jpg[17] };
}
