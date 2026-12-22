// Minimal ICO writer and reader. Each entry stores a PNG (allowed since Windows Vista, and read by every current
// browser), so there is no BMP/AND-mask encoding to get wrong.
// Layout: ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes each) + image data.

/**
 * @param {Array<{ size: number, png: Uint8Array }>} images square PNGs, 1-256 px
 * @returns {Uint8Array}
 */
export function encodeIco(images) {
  if (!images.length) throw new Error("An ICO needs at least one image.");
  const head = 6 + 16 * images.length;
  const total = head + images.reduce((s, i) => s + i.png.length, 0);
  const out = new Uint8Array(total), v = new DataView(out.buffer);
  v.setUint16(0, 0, true); // reserved
  v.setUint16(2, 1, true); // type 1 = icon
  v.setUint16(4, images.length, true);
  let off = head;
  images.forEach(({ size, png }, i) => {
    if (!(size >= 1 && size <= 256)) throw new Error(`ICO sizes go up to 256 px (got ${size}).`);
    const e = 6 + 16 * i;
    v.setUint8(e, size === 256 ? 0 : size); // width, 0 means 256
    v.setUint8(e + 1, size === 256 ? 0 : size); // height
    v.setUint8(e + 2, 0); // colours in palette
    v.setUint8(e + 3, 0); // reserved
    v.setUint16(e + 4, 1, true); // colour planes
    v.setUint16(e + 6, 32, true); // bits per pixel
    v.setUint32(e + 8, png.length, true);
    v.setUint32(e + 12, off, true);
    out.set(png, off);
    off += png.length;
  });
  return out;
}

/** Read an ICO's directory back. @returns {{ type: number, entries: Array<{ w: number, h: number, bpp: number, bytes: number, offset: number, png: boolean }> }} */
export function parseIco(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (u.length < 6 || v.getUint16(0, true) !== 0) throw new Error("Not an ICO file.");
  const type = v.getUint16(2, true), n = v.getUint16(4, true);
  const entries = [];
  for (let i = 0; i < n; i++) {
    const e = 6 + 16 * i;
    const bytesIn = v.getUint32(e + 8, true), offset = v.getUint32(e + 12, true);
    entries.push({
      w: v.getUint8(e) || 256, h: v.getUint8(e + 1) || 256, bpp: v.getUint16(e + 6, true), bytes: bytesIn, offset,
      png: u[offset] === 0x89 && u[offset + 1] === 0x50 && u[offset + 2] === 0x4e && u[offset + 3] === 0x47,
    });
  }
  return { type, entries };
}
