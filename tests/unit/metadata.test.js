// Proof that the metadata remover works: read the OUTPUT with an independent metadata reader (exifr) and check
// the raw bytes, then check the picture data is byte-for-byte identical and orientation survives.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import exifr from "exifr";
import { stripMetadata, detectFormat, readOrientation } from "../../src/lib/metadata/strip.js";
import { readSummary } from "../../src/lib/metadata/read.js";

const fx = (n) => new Uint8Array(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));
const has = (b, s) => Buffer.from(b).includes(Buffer.from(s, "latin1"));
const SECRETS = ["Apple", "iPhone", "London", "Baker Street", "TRAILING", "Jane Doe", "GPS 51.5", "51,30.0N", "2024:06:01", "17.2", "xmpmeta", "Photoshop"];

/** Compressed image data only: JPEG from first SOS to EOI, PNG IDAT payloads, WebP VP8 chunk. */
function pixelsOf(b) {
  const f = detectFormat(b);
  if (f === "jpeg") { const s = Buffer.from(b).indexOf(Buffer.from([0xff, 0xda])); return Buffer.from(b.subarray(s, Buffer.from(b).lastIndexOf(Buffer.from([0xff, 0xd9])) + 2)); }
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = [];
  if (f === "png") { for (let i = 8; i < b.length;) { const len = dv.getUint32(i); const t = Buffer.from(b.subarray(i + 4, i + 8)).toString(); if (t === "IDAT") parts.push(b.subarray(i, i + 12 + len)); i += 12 + len; } }
  if (f === "webp") { for (let i = 12; i + 8 <= b.length;) { const id = Buffer.from(b.subarray(i, i + 4)).toString(); const s = dv.getUint32(i + 4, true); if (id.startsWith("VP8") && id !== "VP8X") parts.push(b.subarray(i, i + 8 + s)); i += 8 + s + (s & 1); } }
  return Buffer.concat(parts);
}

describe("fixtures really contain metadata (so the test means something)", () => {
  it("iPhone JPEG has GPS, camera and rotation", async () => {
    const r = await exifr.parse(fx("photo-iphone-rot6.jpg"), { gps: true, xmp: true, iptc: true });
    expect(r.latitude).toBeCloseTo(51.5); expect(r.longitude).toBeCloseTo(-0.12);
    expect(r.Model).toBe("iPhone 15 Pro"); expect(r.Orientation).toBe("Rotate 90 CW");
  });
  it("readSummary explains it in plain terms", async () => {
    const s = await readSummary(fx("photo-iphone-rot6.jpg"));
    expect(s.gps.lat).toBeCloseTo(51.5); expect(s.gps.lon).toBeCloseTo(-0.12);
    expect(s.camera).toBe("Apple iPhone 15 Pro");
    expect(s.date).toMatch(/1 June 2024/);
    expect(s.software).toBe("17.2");
    const w = await readSummary(fx("photo-rot6.webp"));
    expect(w.gps.lat).toBeCloseTo(51.5);
  });
});

for (const [name, orient] of [["photo-iphone-rot6.jpg", 6], ["photo-upright.jpg", 1], ["photo.png", 1], ["photo-rot6.webp", 6]]) {
  describe(name, () => {
    const input = fx(name);
    const out = stripMetadata(input);

    it("has no GPS, camera, date, software, XMP or IPTC left (read by exifr)", async () => {
      let r = null;
      try { r = await exifr.parse(out.bytes, { gps: true, xmp: true, iptc: true, tiff: true, exif: true, mergeOutput: true }); } catch { r = null; }
      for (const k of ["latitude", "longitude", "GPSLatitude", "Make", "Model", "DateTimeOriginal", "Software", "City", "LensModel"]) expect(r?.[k]).toBeUndefined();
      expect(await exifr.gps(out.bytes).catch(() => undefined)).toBeFalsy();
    });

    it("has none of the secret strings anywhere in the file", () => {
      for (const s of SECRETS) expect(has(out.bytes, s), s).toBe(false);
    });

    it("keeps the picture data byte-for-byte (no re-encode)", () => {
      expect(pixelsOf(out.bytes).length).toBeGreaterThan(100);
      expect(pixelsOf(out.bytes).equals(pixelsOf(input))).toBe(true);
    });

    it(`keeps orientation ${orient} and nothing else`, () => {
      expect(out.orientation).toBe(orient);
      if (orient === 1) expect(has(out.bytes, "Exif") || has(out.bytes, "eXIf") || has(out.bytes, "EXIF")).toBe(false);
    });

    it("is smaller and reports what it removed", () => {
      expect(out.bytes.length).toBeLessThan(input.length);
      expect(out.removed.length).toBeGreaterThan(0);
    });
  });
}

describe("format specifics", () => {
  it("JPEG keeps the ICC colour profile and gets exactly one tiny EXIF with orientation 6", async () => {
    const out = stripMetadata(fx("photo-iphone-rot6.jpg")).bytes;
    expect(has(out, "ICC_PROFILE")).toBe(true);
    const r = await exifr.parse(out, { tiff: true, exif: true, gps: true, mergeOutput: true, translateValues: false });
    expect(Object.keys(r).filter((k) => !/^(Orientation|ExifIFDPointer)$/.test(k))).toEqual([]);
    expect(r.Orientation).toBe(6);
    const i = Buffer.from(out).indexOf(Buffer.from("Exif\0\0", "latin1"));
    expect(readOrientation(out.subarray(i))).toBe(6);
  });
  it("PNG keeps sRGB and IHDR, valid chunk order", () => {
    const out = stripMetadata(fx("photo.png")).bytes;
    expect(Buffer.from(out.subarray(12, 16)).toString()).toBe("IHDR");
    expect(has(out, "sRGB")).toBe(true);
    for (const t of ["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]) expect(has(out, t), t).toBe(false);
  });
  it("WebP: RIFF size matches, XMP flag cleared, EXIF flag set only for orientation", () => {
    const out = stripMetadata(fx("photo-rot6.webp")).bytes;
    const dv = new DataView(out.buffer, out.byteOffset);
    expect(dv.getUint32(4, true)).toBe(out.length - 8);
    const flags = out[12 + 8];
    expect(flags & 0x04).toBe(0);
    expect(flags & 0x08).toBe(0x08);
    expect(has(out, "XMP ")).toBe(false);
  });
  it("HEIC and unknown files get a plain message", () => {
    expect(() => stripMetadata(fx("photo.heic"))).toThrow(/HEIC.*aren't supported yet/);
    expect(() => stripMetadata(new TextEncoder().encode("hello"))).toThrow(/isn't a JPEG, PNG or WebP/);
  });
});
