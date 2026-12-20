import { describe, expect, it } from "vitest";
import { chunkPages, formatRange, pagesLabel, parsePageList, parseRange, parseRangeGroups } from "../../src/lib/pdf/pageRange.js";

describe("parseRangeGroups", () => {
  it("parses single pages and ranges in order", () => {
    expect(parseRangeGroups("1-3, 7", 12)).toEqual({ groups: [{ from: 1, to: 3, pages: [1, 2, 3] }, { from: 7, to: 7, pages: [7] }] });
  });
  it("tolerates spaces, en dashes and space separators", () => {
    const r = parseRangeGroups("  1 – 3 ,   5  7;9 ", 12);
    expect("groups" in r && r.groups.map((g) => g.pages)).toEqual([[1, 2, 3], [5], [7], [9]]);
  });
  it("supports open ranges", () => {
    expect(parsePageList("10-", 12)).toEqual({ pages: [10, 11, 12] });
    expect(parsePageList("-2", 12)).toEqual({ pages: [1, 2] });
  });
  it("keeps reversed ranges reversed", () => {
    expect(parsePageList("3-1", 5)).toEqual({ pages: [3, 2, 1] });
  });
  it("keeps overlapping groups as separate outputs", () => {
    const r = parseRangeGroups("1-4, 3-6", 6);
    expect("groups" in r && r.groups.map((g) => g.pages)).toEqual([[1, 2, 3, 4], [3, 4, 5, 6]]);
  });
  it("gives a friendly error for out-of-range pages", () => {
    expect(parseRangeGroups("1-14", 12)).toEqual({ error: "Page 14 doesn't exist, this PDF has 12 pages." });
    expect(parseRangeGroups("2", 1)).toEqual({ error: "Page 2 doesn't exist, this PDF has 1 page." });
    expect(parseRangeGroups("0-2", 5)).toEqual({ error: "Pages start at 1." });
  });
  it("rejects junk", () => {
    for (const bad of ["abc", "1-2-3", "1..3", "-", "1,x", "2.5", "1-a"]) expect(parseRangeGroups(bad, 10)).toHaveProperty("error");
    expect(parseRangeGroups("abc", 10)).toEqual({ error: "\"abc\" isn't a page or range. Try something like 1-3, 7." });
  });
  it("treats empty input as no groups", () => {
    expect(parseRangeGroups("", 5)).toEqual({ groups: [] });
    expect(parseRangeGroups(" , ,", 5)).toEqual({ groups: [] });
  });
});

describe("parseRange (sorted, unique)", () => {
  it("merges overlaps and reversed ranges", () => {
    expect(parseRange("5-3, 4, 1-2, 2", 6)).toEqual({ pages: [1, 2, 3, 4, 5] });
  });
  it("passes errors through", () => {
    expect(parseRange("1, 99", 3)).toEqual({ error: "Page 99 doesn't exist, this PDF has 3 pages." });
  });
});

describe("helpers", () => {
  it("formatRange compacts runs", () => {
    expect(formatRange([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7-8");
    expect(formatRange([])).toBe("");
  });
  it("chunkPages splits evenly with a short last chunk", () => {
    expect(chunkPages(7, 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(chunkPages(2, 0)).toEqual([[1], [2]]);
  });
  it("pagesLabel makes file-name friendly labels", () => {
    expect(pagesLabel([5])).toBe("page-5");
    expect(pagesLabel([1, 2, 3])).toBe("pages-1-3");
    expect(pagesLabel([1, 2, 5])).toBe("pages-1-2_5");
  });
});
