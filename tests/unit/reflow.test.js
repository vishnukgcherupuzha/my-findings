import { describe, expect, it } from "vitest";
import { detectBands, growCell, growRow, settle, slicesOf, withBands } from "../../src/components/tools/pdf-editor/reflow.js";

// 400px page: header text at 10, body 60..300, footer logo at 360.
const H = 400;
const page = () => ({
  id: "p1", w: 300, h: H, bg: "BG",
  items: [
    { id: "hd", type: "text", text: "Header", x: 10, y: 10, size: 12 },
    { id: "c1", type: "text", text: "cell", x: 10, y: 60, size: 12, w: 100, boxH: 20, cell: true },
    { id: "b1", type: "text", text: "below", x: 10, y: 200, size: 12 },
    { id: "b2", type: "text", text: "last", x: 10, y: 290, size: 12 },
    { id: "ft", type: "text", text: "Footer", x: 10, y: 370, size: 12 },
  ],
  links: [],
});
const blankRows = () => ({ blank: new Uint8Array(H).fill(1), cont: new Uint8Array(H) });
const ctx = { rows: () => blankRows() };

describe("reflow", () => {
  it("detects header and footer bands", () => {
    const b = detectBands(page(), null);
    expect(b.head).toBeGreaterThan(25);
    expect(b.head).toBeLessThan(60);
    expect(b.foot).toBeGreaterThan(305);
    expect(b.foot).toBeLessThanOrEqual(370);
  });

  it("grows a cell and pushes content below it down", () => {
    let p = withBands(page(), detectBands(page(), null));
    p = growCell(p, "c1", 30, "data:fill");
    const y = (id) => p.items.find((i) => i.id === id).y;
    expect(y("b1")).toBe(230);
    expect(y("c1")).toBe(60);
    expect(y("ft")).toBe(370);
    expect(p.items.find((i) => i.id === "c1").boxH).toBe(50);
    expect(slicesOf(p).some((s) => s.fill && s.y === 80 && s.h === 30)).toBe(true);
    // Shrinking gives the space back.
    p = growCell(p, "c1", -30);
    expect(y("b1")).toBe(200);
    expect(slicesOf(p).some((s) => s.fill)).toBe(false);
  });

  it("spills overflow onto a continuation page that repeats header and footer", () => {
    let p = withBands(page(), detectBands(page(), null));
    p = growCell(p, "c1", 60, "data:fill");
    const pages = settle([p], 0, ctx);
    expect(pages).toHaveLength(2);
    const [a, b] = pages;
    expect(a.items.map((i) => i.id)).not.toContain("b2");
    expect(b.contOf).toBe("p1");
    expect(b.items.some((i) => i.text === "Header" && i.y === 10)).toBe(true);
    expect(b.items.some((i) => i.text === "Footer" && i.y === 370)).toBe(true);
    const last = b.items.find((i) => i.text === "last");
    expect(last.y).toBeGreaterThanOrEqual(b.head);
    expect(last.y).toBeLessThan(b.foot);
    // Growing more pushes into the same continuation page instead of making another.
    const again = settle([growCell(pages[0], "c1", 20), pages[1]], 0, ctx);
    expect(again).toHaveLength(2);
    expect(again[1].items.filter((i) => i.text === "below" || i.text === "last").length).toBeGreaterThanOrEqual(1);
  });

  it("does nothing when everything still fits", () => {
    let p = withBands(page(), detectBands(page(), null));
    p = growCell(p, "c1", 5, "data:fill");
    expect(settle([p], 0, ctx)).toHaveLength(1);
  });

  it("cells in one row share the row's growth", () => {
    let p = withBands(page(), detectBands(page(), null));
    p = { ...p, items: [...p.items.map((i) => (i.id === "c1" ? { ...i, grow: true } : i)), { id: "c2", type: "text", text: "x", x: 150, y: 60, size: 12, w: 100, boxH: 20, grow: true, rowId: "c1" }] };
    p = growRow(p, "c1", 40, "data:fill");
    const y = (id) => p.items.find((i) => i.id === id).y;
    expect(y("b1")).toBe(240);
    expect(p.items.find((i) => i.id === "c2").boxH).toBe(60);
    // Same extension again (second cell needs less): nothing moves.
    expect(growRow(p, "c1", 40)).toBe(p);
    p = growRow(p, "c1", 50);
    expect(y("b1")).toBe(250);
    expect(p.slices.filter((s) => s.fill)).toHaveLength(1);
  });
});
