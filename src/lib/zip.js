// Minimal ZIP writer (stored, no compression). Images are already compressed, so storing is fine and fast.
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A safe entry name: no folders ("/" or "\\"), no leading dots, no control characters. */
export function safeName(name) {
  const parts = [...String(name ?? "")].filter((ch) => ch.charCodeAt(0) > 31 && ch !== "\u007f").join("").split(/[\\/]+/).filter((p) => p && p !== "." && p !== "..");
  const n = parts.join("_").replace(/^[.\s]+/, "").trim();
  return n || "file";
}

/** Safe, unique entry names in order: "a.jpg", "a (2).jpg", "a (3).jpg". Case-insensitive, like most file systems. */
export function uniqueNames(names) {
  const seen = new Set();
  return names.map((raw) => {
    const n = safeName(raw);
    const i = n.lastIndexOf(".");
    const [base, ext] = i > 0 ? [n.slice(0, i), n.slice(i)] : [n, ""];
    let out = n;
    for (let k = 2; seen.has(out.toLowerCase()); k++) out = `${base} (${k})${ext}`;
    seen.add(out.toLowerCase());
    return out;
  });
}

/** @param {Array<{name:string, blob:Blob}>} files @returns {Promise<Blob>} */
export async function makeZip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  const names = uniqueNames(files.map((f) => f.name));
  let offset = 0;
  for (const [i, f] of files.entries()) {
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const name = enc.encode(names[i]);
    const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(c, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, size, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, e], { type: "application/zip" });
}
