import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANIM_NOTE, isAnimatedWebp, webpNote } from "../../src/lib/image/convert/webp-anim.js";
import { webpOrientation, webpProbe } from "../../src/lib/image/convert/orient.js";

const enc = (s) => new TextEncoder().encode(s);
const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const chunk = (id, data) => [...enc(id), ...u32(data.length), ...data, ...(data.length & 1 ? [0] : [])];
const riff = (...chunks) => { const body = [...enc("WEBP"), ...chunks.flat()]; return new Uint8Array([...enc("RIFF"), ...u32(body.length), ...body]); };
const vp8x = (flags) => chunk("VP8X", [flags, 0, 0, 0, 63, 0, 0, 39, 0, 0]);
const fixture = (n) => readFileSync(new URL(`../fixtures/webp-to-jpg/${n}`, import.meta.url));

describe("isAnimatedWebp", () => {
  it("finds the ANIM chunk", () => expect(isAnimatedWebp(riff(vp8x(0), chunk("ANIM", [0, 0, 0, 0, 0, 0])))).toBe(true));
  it("finds the VP8X animation flag", () => expect(isAnimatedWebp(riff(vp8x(0x02)))).toBe(true));
  it("finds ANIM after an odd-sized ICC chunk", () => expect(isAnimatedWebp(riff(vp8x(0x20), chunk("ICCP", [1, 2, 3]), chunk("ANIM", [0, 0, 0, 0, 0, 0])))).toBe(true));
  it("a still lossy WebP is not animated", () => expect(isAnimatedWebp(riff(chunk("VP8 ", [1, 2, 3, 4])))).toBe(false));
  it("a still extended WebP is not animated", () => expect(isAnimatedWebp(riff(vp8x(0x10), chunk("ALPH", [0]), chunk("VP8 ", [1, 2])))).toBe(false));
  it("not a WebP, empty or truncated", () => {
    expect(isAnimatedWebp(new Uint8Array(0))).toBe(false);
    expect(isAnimatedWebp(enc("RIFF\0\0\0\0WAVEfmt "))).toBe(false);
    expect(isAnimatedWebp(riff(vp8x(0)).subarray(0, 22))).toBe(false);
  });
  it("accepts an ArrayBuffer", () => expect(isAnimatedWebp(riff(vp8x(2)).buffer)).toBe(true));
  it("real files made by libwebp", () => {
    expect(isAnimatedWebp(fixture("animated-64x40.webp"))).toBe(true);
    expect(isAnimatedWebp(fixture("still-64x40.webp"))).toBe(false);
  });
});

describe("webpNote", () => {
  it("notes animated WebP files only", async () => {
    expect(await webpNote(new File([riff(vp8x(2))], "a.webp", { type: "image/webp" }))).toBe(ANIM_NOTE);
    expect(await webpNote(new File([riff(chunk("VP8L", [1]))], "b.webp"))).toBeUndefined();
    expect(await webpNote(new File([riff(vp8x(2))], "c.png", { type: "image/png" }))).toBeUndefined();
  });
});

describe("webpOrientation", () => {
  const tiff = (o) => [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, o, 0, 0, 0, 0, 0, 0, 0];
  it("reads the EXIF chunk after the image data", () => expect(webpOrientation(riff(vp8x(0x08), chunk("VP8L", [1, 2, 3]), chunk("EXIF", tiff(6))))).toBe(6));
  it("accepts an Exif\\0\\0 prefix", () => expect(webpOrientation(riff(vp8x(0x08), chunk("VP8 ", [1]), chunk("EXIF", [...enc("Exif\0\0"), ...tiff(8)])))).toBe(8));
  it("is 1 without EXIF, for non-WebP and for junk", () => {
    expect(webpOrientation(riff(chunk("VP8 ", [1, 2])))).toBe(1);
    expect(webpOrientation(enc("not a webp at all"))).toBe(1);
    expect(webpOrientation(riff(vp8x(0x08), chunk("EXIF", [1, 2, 3])))).toBe(1);
  });
  it("the browser probe is a 2×1 WebP marked orientation 6", () => {
    const p = webpProbe();
    expect(webpOrientation(p)).toBe(6);
    expect(isAnimatedWebp(p)).toBe(false);
  });
  it("the rotated fixture says 6", () => expect(webpOrientation(fixture("photo-rot6.webp"))).toBe(6));
});
