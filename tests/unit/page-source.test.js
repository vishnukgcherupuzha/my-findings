// Where pages and lines came from (page.src, item.oid) has to stay right, or the download changes the wrong thing.
import { describe, expect, it } from "vitest";
import { rotateModel } from "../../src/components/tools/pdf-editor/rotate.js";
import { noteLines } from "../../src/components/tools/pdf-editor/download.js";

const items = [{ id: "a", oid: "a", type: "text", text: "Line", x: 10, y: 20, size: 12 }];
const page = (more) => ({ id: "p1", w: 300, h: 400, bg: "BG", thumb: "", items, links: [], src: { index: 2, rot: 0, items }, ...more });

describe("page source", () => {
  it("turning a page keeps its source and counts the turns", () => {
    let p = page();
    for (const rot of [90, 180, 270, 0]) {
      p = rotateModel(p);
      expect(p.src).toEqual({ index: 2, rot, items });
      expect(p.src.items).toBe(items); // shared, not copied
      expect(p.items[0].oid).toBe("a");
    }
  });
  it("turning a page that reflow only divided keeps its source", () => {
    const slices = [{ sy: 0, y: 0, h: 50, fixed: true }, { sy: 50, y: 50, h: 350 }];
    expect(rotateModel(page({ slices })).src.rot).toBe(90);
  });
  it("turning a page that reflow changed drops it: the turned background no longer matches the original", () => {
    for (const slices of [
      [{ sy: 0, y: 0, h: 50 }, { fill: "F", y: 50, h: 30, by: "a" }, { sy: 50, y: 80, h: 320 }],
      [{ sy: 0, y: 0, h: 50 }, { sy: 50, y: 60, h: 340 }],
      [{ sy: 0, y: 0, h: 50 }],
    ]) expect(rotateModel(page({ slices }))).not.toHaveProperty("src");
  });
  it("a page added in the editor has no source", () => expect(rotateModel(page({ src: undefined }))).not.toHaveProperty("src"));
});

describe("what the user is told after a download", () => {
  it("nothing when everything was kept", () => expect(noteLines({ pictureText: 0, picturePages: [], unlocked: true, signatureBroken: false })).toEqual([]));
  it("counts and lists in plain words", () => {
    const [pages, text, words] = noteLines({ picturePages: [2, 3, 7], pictureText: 1, keptWords: ["bookmarks", "title"] });
    expect(pages).toMatch(/^Pages 2, 3 and 7 have a picture/);
    expect(text).toMatch(/^One piece of text was saved as a picture/);
    expect(words).toMatch(/bookmarks and hidden title details\. The editor doesn't change those\.$/);
  });
});
