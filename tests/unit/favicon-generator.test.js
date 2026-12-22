import { describe, it, expect } from "vitest";
import { encodeIco, parseIco } from "../../src/lib/image/favicon-generator/ico.js";
import { FILES, htmlSnippet, manifest, placeSource } from "../../src/lib/image/favicon-generator/favicon.js";

const fakePng = (n) => { const u = new Uint8Array(20 + n); u.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); u[19] = n; return u; };

describe("ICO encoder", () => {
  it("writes a header and directory that parse back", () => {
    const imgs = [16, 32, 48].map((size) => ({ size, png: fakePng(size) }));
    const ico = encodeIco(imgs);
    expect([...ico.subarray(0, 6)]).toEqual([0, 0, 1, 0, 3, 0]);
    const { type, entries } = parseIco(ico);
    expect(type).toBe(1);
    expect(entries.map((e) => [e.w, e.h, e.bpp, e.png])).toEqual([[16, 16, 32, true], [32, 32, 32, true], [48, 48, 32, true]]);
    expect(entries[0].offset).toBe(6 + 16 * 3);
    entries.forEach((e, i) => {
      expect(e.bytes).toBe(imgs[i].png.length);
      expect([...ico.subarray(e.offset, e.offset + e.bytes)]).toEqual([...imgs[i].png]);
    });
    expect(ico.length).toBe(6 + 48 + imgs.reduce((s, i) => s + i.png.length, 0));
  });
  it("stores 256 px as 0 and rejects bad sizes", () => {
    const ico = encodeIco([{ size: 256, png: fakePng(1) }]);
    expect(ico[6]).toBe(0);
    expect(parseIco(ico).entries[0].w).toBe(256);
    expect(() => encodeIco([{ size: 300, png: fakePng(1) }])).toThrow();
    expect(() => encodeIco([])).toThrow();
  });
});

describe("favicon text files", () => {
  it("manifest lists the Android icons and the colours", () => {
    const m = JSON.parse(manifest({ name: "Tea Shop", shortName: "Tea", theme: "#112233", background: "#FFFFFF" }));
    expect(m).toMatchObject({ name: "Tea Shop", short_name: "Tea", theme_color: "#112233", background_color: "#ffffff", display: "standalone" });
    expect(m.icons.map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
    expect(JSON.parse(manifest({ theme: "red; x" })).theme_color).toBe("#ffffff"); // only plain hex colours get through
  });
  it("snippet links every file in the ZIP", () => {
    const h = htmlSnippet({ theme: "#abcdef" });
    for (const f of ["/favicon.ico", "/favicon-32x32.png", "/favicon-16x16.png", "/apple-touch-icon.png", "/site.webmanifest"]) expect(h).toContain(f);
    expect(h).toContain('content="#abcdef"');
    expect(FILES).toHaveLength(8);
  });
  it("fits or crops a wide image into a square", () => {
    expect(placeSource(200, 100, 100, 0, "fit")).toEqual({ dx: 0, dy: 25, dw: 100, dh: 50 });
    expect(placeSource(200, 100, 100, 10, "crop")).toEqual({ dx: -40, dy: 10, dw: 200, dh: 100 });
  });
});
