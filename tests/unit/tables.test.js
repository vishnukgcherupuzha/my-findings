import { describe, it, expect } from "vitest";
import { findRules, buildTables } from "../../src/lib/pdf/tables.js";

// White RGBA canvas with black 1px lines drawn on it.
function canvas(W, H) {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const dot = (x, y) => { const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; };
  return { img: { data, width: W, height: H }, h: (y, x1, x2) => { for (let x = x1; x <= x2; x++) dot(x, y); }, v: (x, y1, y2) => { for (let y = y1; y <= y2; y++) dot(x, y); } };
}

describe("table detection", () => {
  it("finds a 2x3 grid", () => {
    const c = canvas(400, 200);
    for (const y of [20, 60, 100]) c.h(y, 10, 310);
    for (const x of [10, 110, 210, 310]) c.v(x, 20, 100);
    const t = buildTables(findRules(c.img, 1));
    expect(t).toHaveLength(1);
    expect(t[0].xs).toHaveLength(4);
    expect(t[0].ys).toHaveLength(3);
    expect(t[0].cells).toHaveLength(6);
    expect(t[0].cells[0].borders.top).toBeTruthy();
  });

  it("merges cells across a missing border", () => {
    const c = canvas(400, 200);
    for (const y of [20, 60, 100]) c.h(y, 10, 310);
    for (const x of [10, 310]) c.v(x, 20, 100);
    c.v(110, 60, 100); c.v(210, 20, 100); // top row: first two columns merged
    const [t] = buildTables(findRules(c.img, 1));
    const first = t.cells.find((x) => x.r === 0 && x.c === 0);
    expect(first.cs).toBe(2);
    expect(t.cells).toHaveLength(5);
  });

  it("ignores lone underlines and filled bands", () => {
    const c = canvas(400, 200);
    c.h(50, 10, 300);
    for (let y = 100; y < 130; y++) c.h(y, 10, 300);
    expect(buildTables(findRules(c.img, 1))).toHaveLength(0);
  });
});

describe("nesting", () => {
  it("drops a page frame around a table, keeps the table", () => {
    const c = canvas(500, 300);
    c.h(5, 5, 495); c.h(295, 5, 495); c.v(5, 5, 295); c.v(495, 5, 295);
    for (const y of [50, 100, 150]) c.h(y, 50, 350);
    for (const x of [50, 200, 350]) c.v(x, 50, 150);
    const t = buildTables(findRules(c.img, 1));
    expect(t).toHaveLength(1);
    expect(t[0].cells).toHaveLength(4);
  });
});
