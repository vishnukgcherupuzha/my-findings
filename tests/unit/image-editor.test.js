import { describe, expect, it } from "vitest";
import { ADJUST_KEYS, applyAdjust, autoEnhance, combine, isNeutral, NEUTRAL, PRESETS, toneLut } from "../../src/lib/image/editor/adjust.js";
import { aspectCrop, clampCrop, coverScale, dragCrop, turnCrop, turnedSize } from "../../src/lib/image/editor/geometry.js";
import { history, initHistory, newDoc, ops } from "../../src/lib/image/editor/doc.js";
import { AI_MODELS } from "../../src/lib/image/editor/ai.js";

const px = (r, g, b, n = 1) => new Uint8ClampedArray(Array.from({ length: n }, () => [r, g, b, 255]).flat());

describe("adjust", () => {
  it("neutral sliders leave pixels untouched", () => {
    const d = px(10, 120, 240, 4);
    expect([...applyAdjust(d.slice(), 2, 2, NEUTRAL)]).toEqual([...d]);
  });
  it("identity tone curve at neutral", () => {
    const l = toneLut(NEUTRAL);
    expect(l[0]).toBe(0); expect(l[128]).toBeCloseTo(128, 0); expect(l[255]).toBe(255);
  });
  it("exposure brightens, negative darkens", () => {
    const up = applyAdjust(px(100, 100, 100), 1, 1, { ...NEUTRAL, exposure: 50 });
    const dn = applyAdjust(px(100, 100, 100), 1, 1, { ...NEUTRAL, exposure: -50 });
    expect(up[0]).toBeGreaterThan(150); expect(dn[0]).toBeLessThan(60);
  });
  it("saturation -100 makes grey", () => {
    const d = applyAdjust(px(200, 50, 50), 1, 1, { ...NEUTRAL, saturation: -100 });
    expect(d[0]).toBe(d[1]); expect(d[1]).toBe(d[2]);
  });
  it("warmth pushes red up and blue down", () => {
    const d = applyAdjust(px(128, 128, 128), 1, 1, { ...NEUTRAL, warmth: 100 });
    expect(d[0]).toBeGreaterThan(d[2]);
  });
  it("never touches alpha", () => {
    const d = new Uint8ClampedArray([100, 100, 100, 37]);
    applyAdjust(d, 1, 1, { ...NEUTRAL, contrast: 80, exposure: 40 });
    expect(d[3]).toBe(37);
  });
  it("presets combine with sliders and scale by strength", () => {
    const { a } = combine({ ...NEUTRAL, warmth: 10 }, "golden", 0.5);
    expect(a.warmth).toBe(10 + 35 * 0.5);
    expect(combine(NEUTRAL, "mono", 1).mono).toBe(1);
    expect(PRESETS[0].id).toBe("none");
  });
  it("auto enhance brightens a dark image and returns every key", () => {
    const d = new Uint8ClampedArray(64 * 4);
    for (let i = 0; i < 64; i++) d.set([20 + i, 20 + i, 25 + i, 255], i * 4);
    const a = autoEnhance(d);
    expect(Object.keys(a).sort()).toEqual([...ADJUST_KEYS].sort());
    expect(a.exposure).toBeGreaterThan(0);
    expect(isNeutral(a)).toBe(false);
  });
});

describe("geometry", () => {
  it("quarter turns swap sides", () => {
    expect(turnedSize(400, 300, 90)).toEqual({ w: 300, h: 400 });
    expect(turnedSize(400, 300, 180)).toEqual({ w: 400, h: 300 });
  });
  it("cover scale is 1 at 0° and grows with angle", () => {
    expect(coverScale(400, 300, 0)).toBe(1);
    expect(coverScale(400, 300, 10)).toBeGreaterThan(1);
  });
  it("aspect crop is centred and fits", () => {
    expect(aspectCrop(400, 300, 1)).toEqual({ x: 50, y: 0, w: 300, h: 300 });
    const s = aspectCrop(400, 300, 9 / 16);
    expect(s.h).toBe(300); expect(s.w).toBeCloseTo(168.75);
  });
  it("crop clamps inside the image", () => {
    expect(clampCrop({ x: -10, y: 290, w: 50, h: 50 }, 400, 300)).toEqual({ x: 0, y: 250, w: 50, h: 50 });
  });
  it("dragging a corner keeps a fixed ratio", () => {
    const c = dragCrop({ x: 0, y: 0, w: 200, h: 200 }, "se", -50, 0, 400, 300, 1);
    expect(c.w).toBeCloseTo(c.h);
    expect(c.w).toBe(150);
  });
  it("free crop drag moves only the dragged edge", () => {
    expect(dragCrop({ x: 10, y: 10, w: 100, h: 100 }, "e", 20, 99, 400, 300, 0)).toEqual({ x: 10, y: 10, w: 120, h: 100 });
  });
  it("turning a crop twice clockwise equals 180°", () => {
    const c = { x: 10, y: 20, w: 100, h: 50 };
    const once = turnCrop(c, 400, 300, 1);
    const twice = turnCrop(once, 300, 400, 1);
    expect(twice).toEqual({ x: 400 - 10 - 100, y: 300 - 20 - 50, w: 100, h: 50 });
    expect(turnCrop(once, 300, 400, -1)).toEqual(c);
  });
});

describe("document + history", () => {
  it("rotating moves objects with the photo", () => {
    let d = ops.add(newDoc(400, 300), { type: "rect", x: 0, y: 0, w: 10, h: 10 });
    d = ops.turn(d, 1);
    expect(d.rot).toBe(90);
    expect(d.crop).toEqual({ x: 0, y: 0, w: 300, h: 400 });
    expect(d.objects[0]).toMatchObject({ x: 290, y: 0, w: 10, h: 10 });
    d = ops.turn(ops.turn(ops.turn(d, 1), 1), 1);
    expect(d.rot).toBe(0);
    expect(d.objects[0]).toMatchObject({ x: 0, y: 0 });
  });
  it("undo and redo walk snapshots", () => {
    let h = initHistory(newDoc(10, 10));
    h = history(h, { type: "set", doc: { ...h.doc, angle: 5 } });
    h = history(h, { type: "set", doc: { ...h.doc, angle: 6 } });
    h = history(h, { type: "undo" });
    expect(h.doc.angle).toBe(5);
    h = history(h, { type: "redo" });
    expect(h.doc.angle).toBe(6);
  });
  it("a slider drag (same tag) is one undo step", () => {
    let h = initHistory(newDoc(10, 10));
    for (let v = 1; v <= 20; v++) h = history(h, { type: "set", doc: { ...h.doc, angle: v }, tag: "angle" });
    h = history(h, { type: "seal" });
    expect(h.past.length).toBe(1);
    h = history(h, { type: "undo" });
    expect(h.doc.angle).toBe(0);
  });
  it("a new edit clears redo", () => {
    let h = initHistory(newDoc(10, 10));
    h = history(h, { type: "set", doc: { ...h.doc, angle: 1 } });
    h = history(h, { type: "undo" });
    h = history(h, { type: "set", doc: { ...h.doc, angle: 2 } });
    expect(h.future).toEqual([]);
  });
  it("order and duplicate", () => {
    let d = ops.add(ops.add(newDoc(10, 10), { type: "rect", x: 0, y: 0, w: 1, h: 1 }), { type: "ellipse", x: 0, y: 0, w: 1, h: 1 });
    const [a] = d.objects;
    d = ops.order(d, a.id, 1);
    expect(d.objects[1].id).toBe(a.id);
    d = ops.duplicate(d, a.id);
    expect(d.objects).toHaveLength(3);
    expect(d.objects[2].x).toBe(24);
  });
});

describe("AI transparency registry", () => {
  it("every model declares what we promise to show", () => {
    for (const m of Object.values(AI_MODELS)) {
      for (const k of ["tool", "does", "model", "maker", "licence", "source", "repo", "limits", "status"]) expect(m[k], `${m.tool}.${k}`).toBeTruthy();
      expect(m.size.wasm).toBeGreaterThan(0);
      expect(["MIT", "Apache-2.0"]).toContain(m.licence);
    }
  });
});
