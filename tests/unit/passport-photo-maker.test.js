import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { PRESETS } from "../../src/lib/image/passport/presets.js";
import { covers, crownChinFromBox, fillCrop, headBand, headShare, mmToPx, outputSize, paperPt, paperPx, PAPERS, sheetLayout, suggestCrop, toOut, toSrc, eyeTiltDeg } from "../../src/lib/image/passport/geometry.js";
import { bgDistance, bgRetake, laplacianVariance, halvesLuma, runChecks } from "../../src/lib/image/passport/checks.js";
import { readJpegDpi, setJpegDpi } from "../../src/lib/image/passport/jfif.js";
import { getTool } from "../../src/tools.js";
import { getVariant } from "../../src/picmendVariants.js";

const OFFICIAL = /^https:\/\/(www\.)?(gov\.uk|travel\.state\.gov|passportindia\.gov\.in|[a-z0-9-]+\.gov\.in)\//;

describe("passport presets", () => {
  it("has the five verified presets", () => expect(PRESETS.map((p) => p.id)).toEqual(["uk-print", "uk-digital", "us-print", "india-online", "india-print"]));

  it.each(PRESETS)("$id has an official source and a last-checked date", (p) => {
    expect(p.source.title).toBeTruthy();
    expect(p.source.url).toMatch(OFFICIAL);
    for (const s of p.moreSources ?? []) expect(s.url).toMatch(OFFICIAL);
    expect(p.lastChecked).toBe("2026-12-22");
    expect(p.quotes.length).toBeGreaterThan(0);
  });

  it.each(PRESETS)("$id has no guessed numbers: each one is in an official quote, the rest are null", (p) => {
    // Every rule field is present: a value from the source, or null for "not published".
    for (const k of ["widthMm", "heightMm", "widthPx", "heightPx", "head", "facePct", "minPx", "fileSize", "formats"]) expect(p[k], k).not.toBeUndefined();
    const text = p.quotes.join(" ");
    const nums = [p.widthMm, p.heightMm, p.widthIn, p.heightIn, p.widthPx, p.heightPx, p.head?.minMm, p.head?.maxMm, p.facePct?.min, p.facePct?.max, p.minPx?.w, p.minPx?.h, p.fileSize?.minKB, p.fileSize?.maxMB].filter((n) => n != null);
    // Printed in the quote as is, or in centimetres (India: "4.5 cm" -> 45 mm).
    for (const n of nums) expect(text.includes(String(n)) || text.includes(String(n / 10)), `${n} in ${p.id}`).toBe(true);
    // Background names are official wording.
    for (const b of p.background) expect(text.toLowerCase(), b.name).toContain(b.name.toLowerCase());
  });

  it("labels the India upload preset as for applications made abroad", () => {
    expect(PRESETS.find((p) => p.id === "india-online").label).toMatch(/abroad/);
  });
  it("keeps the US visa pixel rule out of the US passport preset", () => {
    const us = PRESETS.find((p) => p.id === "us-print");
    expect(us.widthPx).toBeNull();
    expect(JSON.stringify(us)).not.toMatch(/600 ?x ?600|240 ?kB/i);
  });
});

describe("passport geometry", () => {
  const P = Object.fromEntries(PRESETS.map((p) => [p.id, p]));
  it("turns mm into pixels at 300 dpi", () => {
    expect(mmToPx(35)).toBe(413);
    expect(mmToPx(45)).toBe(531);
    expect(outputSize(P["uk-print"])).toEqual({ w: 413, h: 531 });
    expect(outputSize(P["india-print"])).toEqual({ w: 413, h: 531 });
    expect(outputSize(P["us-print"])).toEqual({ w: 600, h: 600 });
    expect(outputSize(P["india-online"])).toEqual({ w: 630, h: 810 });
    expect(outputSize(P["uk-digital"])).toBeNull();
  });
  it("sizes the papers exactly", () => {
    expect(paperPx(PAPERS["4x6"])).toEqual({ w: 1200, h: 1800 });
    expect(paperPx(PAPERS.a4)).toEqual({ w: 2480, h: 3508 });
    expect(paperPt(PAPERS["4x6"])).toEqual({ w: 288, h: 432 });
    const a4 = paperPt(PAPERS.a4);
    expect(a4.w).toBeCloseTo(595.28, 1);
    expect(a4.h).toBeCloseTo(841.89, 1);
  });
  it("gives the head band as a share of the photo height", () => {
    expect(headBand(P["uk-print"])).toEqual({ min: 29 / 45, max: 34 / 45 });
    expect(headBand(P["india-online"])).toEqual({ min: 0.8, max: 0.85 });
    expect(headBand(P["india-print"])).toBeNull();
    expect(headBand(P["uk-digital"])).toBeNull();
  });
  it("fits as many copies as possible with 2 mm gaps, inside the paper", () => {
    for (const paper of Object.values(PAPERS)) for (const id of ["uk-print", "us-print"]) {
      const photo = outputSize(P[id]), L = sheetLayout(photo, paper);
      expect(L.cells.length).toBe(L.cols * L.rows);
      expect(L.cells.length).toBeGreaterThan(1);
      for (const c of L.cells) {
        expect(c.x).toBeGreaterThanOrEqual(0); expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + photo.w).toBeLessThanOrEqual(L.paper.w); expect(c.y + photo.h).toBeLessThan(L.footerY);
      }
      if (L.cols > 1) expect(L.cells[1].x - L.cells[0].x - photo.w).toBe(mmToPx(2));
      // One more column or row would not fit.
      expect((L.cols + 1) * photo.w + L.cols * mmToPx(2)).toBeGreaterThan(L.paper.w - 2 * mmToPx(3));
    }
    expect(sheetLayout({ w: 413, h: 531 }, PAPERS["4x6"]).cells.length).toBe(6);
    expect(sheetLayout({ w: 600, h: 600 }, PAPERS["4x6"]).cells.length).toBe(2);
  });
  it("maps between source and output both ways, with rotation", () => {
    const c = { cx: 500, cy: 400, k: 2.5, a: 0.1 }, out = { w: 413, h: 531 };
    const s = { x: 432, y: 377 }, back = toSrc(c, out, toOut(c, out, s));
    expect(back.x).toBeCloseTo(s.x, 6); expect(back.y).toBeCloseTo(s.y, 6);
    expect(toOut(c, out, { x: 500, y: 400 })).toEqual({ x: out.w / 2, y: out.h / 2 });
  });
  it("suggests a crop that puts the head in the middle of the band", () => {
    const p = P["uk-print"], out = outputSize(p);
    const { crown, chin } = crownChinFromBox({ x: 800, y: 900, w: 500, h: 600 });
    expect(crown.y).toBeCloseTo(900 - 0.45 * 600); expect(chin.y).toBeCloseTo(1500 + 0.1 * 600);
    const c = suggestCrop(crown, chin, p, out);
    expect(headShare(c, out, crown, chin) * 45).toBeCloseTo(31.5, 6);
    expect(toOut(c, out, crown).x).toBeCloseTo(out.w / 2, 6);
    expect(covers(c, out, { w: 2000, h: 3000 })).toBe(true);
    expect(covers(fillCrop({ w: 2000, h: 3000 }, out), out, { w: 2000, h: 3000 })).toBe(true);
    expect(covers({ ...c, k: c.k * 20 }, out, { w: 2000, h: 3000 })).toBe(false);
  });
  it("measures eye tilt in the output", () => {
    const out = { w: 400, h: 500 }, eyes = [{ x: 100, y: 100 }, { x: 200, y: 110 }];
    const t = eyeTiltDeg({ cx: 200, cy: 250, k: 1, a: 0 }, out, eyes);
    expect(t).toBeCloseTo((Math.atan2(10, 100) * 180) / Math.PI, 6);
    expect(eyeTiltDeg({ cx: 200, cy: 250, k: 1, a: -Math.atan2(10, 100) }, out, eyes)).toBeCloseTo(0, 6);
  });
});

/** Tiny ImageData stand-in. */
function img(w, h, px) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = px(x, y); data.set([r, g, b, 255], (y * w + x) * 4); }
  return { data, width: w, height: h };
}

describe("passport checks", () => {
  it("scores sharp detail above flat areas", () => {
    expect(laplacianVariance(img(40, 40, () => [128, 128, 128]))).toBe(0);
    expect(laplacianVariance(img(40, 40, (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0])))).toBeGreaterThan(1000);
  });
  it("compares the two halves of the face", () => {
    const h = halvesLuma(img(20, 10, (x) => (x < 10 ? [50, 50, 50] : [200, 200, 200])), { x: 0, y: 0, w: 20, h: 10 });
    expect(h.left).toBeCloseTo(50, 0); expect(h.right).toBeCloseTo(200, 0);
  });
  it("measures how far a background is from the allowed colours", () => {
    expect(bgDistance([255, 255, 255], [{ name: "white", hex: "#ffffff" }])).toBe(0);
    expect(bgDistance([215, 215, 215], [{ name: "white", hex: "#ffffff" }])).toBeLessThan(5); // a white wall in room light
    expect(bgDistance([40, 90, 200], [{ name: "white", hex: "#ffffff" }])).toBeGreaterThan(40);
  });
  const base = (preset, px, extra = {}) => runChecks({
    img: img(100, 120, px), preset, share: null, crownY: 20, face: { x: 30, y: 25, w: 40, h: 50 }, tilt: null, found: false,
    k: 2, covers: true, src: { w: 1000, h: 1200 }, official: true, ...extra,
  });
  it("asks for a retake when the background is the wrong colour", () => {
    const us = PRESETS.find((p) => p.id === "us-print");
    const r = base(us, (x, y) => (y < 60 && (x < 10 || x > 89 || y < 8) ? [30, 80, 200] : (x + y) % 2 ? [220, 180, 160] : [90, 60, 50]));
    expect(r.find((c) => c.id === "bg")).toEqual({ id: "bg", level: "warn", text: bgRetake("white or off-white") });
    expect(bgRetake("white")).toBe("The background is not plain white. Please retake the photo against a plain white wall.");
  });
  it("passes a plain white background and flags head size outside the rule", () => {
    const us = PRESETS.find((p) => p.id === "us-print");
    const px = (x, y) => (y < 60 && (x < 10 || x > 89 || y < 8) ? [240, 240, 238] : (x + y) % 2 ? [220, 180, 160] : [90, 60, 50]);
    expect(base(us, px).find((c) => c.id === "bg").level).toBe("ok");
    expect(base(us, px, { share: 20 / 51 }).find((c) => c.id === "head").level).toBe("warn");
    expect(base(us, px, { share: 30 / 51 }).find((c) => c.id === "head").level).toBe("ok");
    expect(base(us, px, { k: 0.5 }).find((c) => c.id === "res").level).toBe("warn");
    expect(base(us, px, { tilt: 5 }).find((c) => c.id === "tilt").level).toBe("warn");
    expect(base(us, px, { official: false }).find((c) => c.id === "bg")).toBeUndefined();
  });
});

describe("JFIF dpi", () => {
  const jfif = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9]);
  it("patches the density of an existing JFIF header", () => {
    const out = setJpegDpi(jfif, 300);
    expect(out.length).toBe(jfif.length);
    expect(readJpegDpi(out)).toEqual({ units: 1, x: 300, y: 300 });
  });
  it("adds a JFIF header when there is none", () => {
    const exifFirst = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9]);
    const out = setJpegDpi(exifFirst, 300);
    expect(readJpegDpi(out)).toEqual({ units: 1, x: 300, y: 300 });
    expect([...out.subarray(20)]).toEqual([...exifFirst.subarray(2)]);
  });
});

describe("passport wording", () => {
  const BANNED = /\b(guaranteed?|approved?|compliant|compliance)\b/i;
  // Official URLs can contain anything (the India PDF's file name does); only our words count.
  const words = (s) => s.replace(/https?:\/\/\S+?(?=["'\s)]|$)/g, "");
  const dirs = ["src/components/tools/image/passport-photo-maker", "src/lib/image/passport"];
  it.each(dirs.flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`)))("%s has no banned words", (f) => {
    expect(words(readFileSync(f, "utf8"))).not.toMatch(BANNED);
  });
  it("the tool and the sizes page copy have no banned words", () => {
    expect(words(JSON.stringify(getTool("passport-photo-maker")))).not.toMatch(BANNED);
    expect(words(JSON.stringify(getVariant("passport-photo-size")))).not.toMatch(BANNED);
  });
  it("says checked against published size rules", () => {
    expect(readFileSync("src/components/tools/image/passport-photo-maker/PassportMaker.jsx", "utf8")).toContain("Checked against published size rules");
  });
});
