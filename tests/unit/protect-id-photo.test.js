import { describe, expect, it } from "vitest";
import { distance, growBarcode, isMrzLine, mrzNumber, numberRuns, signatureSpot, suggest, turnRect } from "../../src/lib/privacy/id/suggest.js";
import { COLOURS, LIMITS, PURPOSES, TEXT_MAX, cleanPurpose, cleanText, stampDate, stampText } from "../../src/lib/privacy/id/stamp.js";
import { headerPixels, openFile, sniff } from "../../src/lib/privacy/id/open.js";
import { fileName } from "../../src/lib/privacy/id/export.js";
import { checkDigit, mrzCard, mrzPassport } from "../fixtures/id-specimens.mjs";

const PERSON = { surname: "SPECIMEN", given: "TESTY FAKENAME", number: "X90417352", dob: "900101", sex: "X", expiry: "350101" };
const SIZE = { w: 1400, h: 1000 };

/** Made-up text reader output: [text, x, y] lines, 20 px high, 12 px a letter; two or more spaces make a wide gap. */
function page(rows) {
  const words = [], lines = [];
  for (const [text, x, y] of rows) {
    const ids = [];
    for (const m of text.matchAll(/\S+/g)) { ids.push(words.length); words.push({ text: m[0], bbox: { x: x + m.index * 12, y, w: m[0].length * 12, h: 20 }, confidence: 90, line: lines.length }); }
    lines.push({ text: text.replace(/\s+/g, " "), bbox: { x, y, w: text.length * 12, h: 20 }, words: ids });
  }
  return { words, lines };
}
const find = (rows, codes) => suggest({ ocr: page(rows), codes, size: SIZE });
const covers = (b, x, y) => b.x <= x && b.y <= y && b.x + b.w >= x && b.y + b.h >= y;

describe("made-up specimens", () => {
  it("have the right shape and check digits", () => {
    // 520727 -> 3 is the worked example in ICAO Doc 9303 part 3.
    expect(checkDigit("520727")).toBe("3");
    expect(mrzPassport(PERSON).map((l) => l.length)).toEqual([44, 44]);
    expect(mrzCard(PERSON).map((l) => l.length)).toEqual([30, 30, 30]);
    for (const l of [...mrzPassport(PERSON), ...mrzCard(PERSON)]) expect(l).toMatch(/^[A-Z0-9<]+$/);
  });
});

describe("suggestions", () => {
  it("finds the coded lines, also when half the fillers are misread", () => {
    expect(isMrzLine("P<UTOSPECIMEN<<TES TY<FAKENAME<<<<<<<cccccccc")).toBe(true);
    expect(isMrzLine("Date of birth Place of birth Holder")).toBe(false);
    expect(isMrzLine("a < b")).toBe(false);
  });

  it("reads the number from passport and card lines", () => {
    expect(mrzNumber(mrzPassport(PERSON))).toBe("X90417352");
    expect(mrzNumber(mrzCard({ ...PERSON, number: "UT7604182" }))).toBe("UT7604182");
    expect(mrzNumber([])).toBe("");
  });

  it("covers the coded lines and the same number elsewhere, even misread by a letter or two", () => {
    const got = find([["PASSPORT", 400, 50], ["X9O4I7352", 900, 120], ["SPECIMEN", 400, 200], ["01 JAN 1990", 400, 260], ...mrzPassport(PERSON).map((l, i) => [l, 40, 800 + i * 50])]);
    expect(got.map((b) => b.kind).sort()).toEqual(["mrz", "number"]);
    const mrz = got.find((b) => b.kind === "mrz");
    expect(covers(mrz, 41, 801) && covers(mrz, 560, 869)).toBe(true);
    expect(got.find((b) => b.kind === "number").why).toMatch(/coded lines/);
  });

  it("covers the neighbouring rows when only one coded line was read", () => {
    const [mrz] = find([[mrzPassport(PERSON)[1], 40, 850]]);
    expect(covers(mrz, 100, 820) && covers(mrz, 100, 900)).toBe(true);
  });

  it("still covers badly read coded lines on a tilted photo", () => {
    const wide = (t) => t.padEnd(70, " .");
    const [mrz] = find([["UTOPIA", 400, 50], [wide("tncnnone S80"), 40, 700], [wide("502 sansa 2<< cece"), 40, 740], [wide("p08 eae"), 40, 780]]);
    expect(mrz.kind).toBe("mrz");
    expect(covers(mrz, 60, 705) && covers(mrz, 60, 795)).toBe(true);
  });

  it("finds a street whose house number was misread", () => {
    expect(find([["wt Imaginary Street", 40, 90], ["Nowhere Town", 40, 122]]).map((b) => b.kind)).toEqual(["address"]);
  });

  it("uses a number label beside or above the number", () => {
    expect(find([["Document No.", 400, 100], ["UT76 0418", 400, 130]]).map((b) => b.why)).toEqual(["Printed next to a number label"]);
    expect(find([["Licence number    AB123456", 400, 100]]).map((b) => b.kind)).toEqual(["number"]);
  });

  it("finds spaced numbers but not dates", () => {
    const words = (s) => page([[s, 0, 0]]).words;
    expect(numberRuns(words("UTO85 730264 SM9XX")).map((r) => r.text)).toEqual(["UTO85 730264 SM9XX"]);
    for (const d of ["01.03.2024", "12/07/1985", "01 JAN 1990", "12 07 1985", "1985-07-12", "UTOPIA"]) expect(numberRuns(words(d)), d).toEqual([]);
  });

  it("covers a whole address and stops at the next field", () => {
    const got = find([["Address", 40, 60], ["14 Imaginary Street", 40, 90], ["Nowhere Town", 40, 122], ["ZZ9 9ZZ", 40, 154], ["Date of birth", 40, 240]]);
    expect(got.map((b) => b.kind)).toEqual(["address"]);
    expect(covers(got[0], 41, 91) && covers(got[0], 100, 170)).toBe(true);
    expect(covers(got[0], 41, 245)).toBe(false);
  });

  it("does not run an address into the field beside it", () => {
    const [a] = find([["14 Imaginary Street          UTOPIA OFFICE", 40, 90]]);
    expect(covers(a, 500, 100)).toBe(false);
  });

  it("covers codes and links the printed number to them", () => {
    const got = find([["AB1234567", 40, 60]], [{ text: "https://id.example/AB1234567", format: "QRCode", box: { x: 800, y: 300, w: 100, h: 100 } }]);
    expect(got.map((b) => [b.kind, b.label])).toEqual([["code", "QR code"], ["number", "Document number"]]);
    expect(got[0].x).toBeLessThan(800);
  });

  it("finds nothing on an empty page, and never leaves the picture", () => {
    expect(find([])).toEqual([]);
    for (const b of find(mrzPassport(PERSON).map((l, i) => [l, 0, 940 + i * 40]))) expect([b.x >= 0, b.y >= 0, b.x + b.w <= SIZE.w, b.y + b.h <= SIZE.h]).toEqual([true, true, true, true]);
  });

  it("grows a barcode box from the scanned strip to the whole bars", () => {
    const width = 200, height = 100, data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 20; y < 80; y++) for (let x = 20; x < 180; x++) if ((x >> 1) % 2) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    const b = growBarcode({ data, width, height }, { x: 20, y: 48, w: 160, h: 2 });
    expect([b.y, b.y + b.h]).toEqual([20, 80]);
  });

  it("places the signature box by the printed word, or gives up", () => {
    expect(signatureSpot(page([["Holder's signature", 700, 600]]), SIZE).y).toBeGreaterThan(600);
    expect(signatureSpot({ words: [] }, SIZE)).toBeNull();
  });

  it("turns boxes with the picture: four turns bring them back", () => {
    let r = { x: 10, y: 20, w: 30, h: 40 }, s = { w: 200, h: 100 };
    expect(turnRect(r, s)).toEqual({ x: 40, y: 10, w: 40, h: 30 });
    for (let i = 0; i < 4; i++) { r = turnRect(r, s); s = { w: s.h, h: s.w }; }
    expect(r).toEqual({ x: 10, y: 20, w: 30, h: 40 });
  });

  it("compares numbers by edit distance", () => { expect(distance("ABC", "ABC")).toBe(0); expect(distance("ABC", "AXCD")).toBe(2); });
});

describe("stamp", () => {
  const date = "Dec 2026";
  it("always reads For … only, with the date", () => {
    expect(stampText({ purpose: "rental application", date })).toEqual({ text: "For rental application only, Dec 2026", lines: ["For rental application only, Dec 2026"] });
    expect(stampText({ purpose: "job application", recipient: "Example Ltd", date }).lines).toEqual(["For job application only", "Example Ltd, Dec 2026"]);
    for (const [id, , words] of PURPOSES) if (id !== "other") expect(stampText({ purpose: words, date }).text).toMatch(/^For .+ only, Dec 2026$/);
  });
  it("needs a purpose, and tidies what people type", () => {
    for (const p of ["", "   ", "only", "<<<", "for ", "for only"]) expect(stampText({ purpose: p, date }), p).toBeNull();
    expect(cleanPurpose("For a visa only")).toBe("a visa");
    expect(cleanText("A\nB\u202e<b>C</b>\t d")).toBe("A B b C /b d");
    expect(cleanText("x".repeat(99))).toHaveLength(TEXT_MAX);
    expect(cleanText("Zoë & Söhne (Köln)")).toBe("Zoë & Söhne (Köln)");
  });
  it("uses today's date, short or exact", () => {
    const d = new Date(2026, 8, 3);
    expect([stampDate("month", d), stampDate("day", d)]).toEqual(["Sep 2026", "3 Sep 2026"]);
  });
  it("has limits that keep it visible", () => {
    expect(LIMITS.opacity.min).toBeGreaterThanOrEqual(30);
    expect(LIMITS.size.min).toBeGreaterThanOrEqual(2);
    expect(COLOURS).toHaveLength(3);
  });
});

describe("opening and naming files", () => {
  const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  it("goes by the bytes, not the name", () => {
    expect(sniff(bytes("\xff\xd8\xff\xe0"))).toBe("jpg");
    expect(sniff(bytes("\x89PNG\r\n\x1a\n"))).toBe("png");
    expect(sniff(bytes("\0\0\0\x18ftypheic"))).toBe("heic");
    expect(sniff(bytes("junk\n%PDF-1.7"))).toBe("pdf");
    expect(sniff(bytes("GIF89a"))).toBe("");
    expect(sniff(new Uint8Array())).toBe("");
  });
  it("reads the size from the header before decoding", () => {
    const png = new Uint8Array(24); new DataView(png.buffer).setUint32(16, 40000); new DataView(png.buffer).setUint32(20, 30000);
    expect(headerPixels(png, "png")).toBe(1.2e9);
    expect(headerPixels(bytes("\xff\xd8\xff\xe0\0\x04ab\xff\xc0\0\x11\x08\x75\x30\x9c\x40\0\0"), "jpg")).toBe(1.2e9);
    expect(headerPixels(bytes("\xff\xd8\xff"), "jpg")).toBe(0);
  });
  it("refuses empty, oversized and unknown files in plain words", async () => {
    const no = (f, room) => openFile(f, { room, askPassword: async () => null }).then(() => "", (e) => e.message);
    expect(await no(new File([], "a.jpg"))).toBe("This file is empty.");
    expect(await no({ size: 60 * 1048576 })).toBe("This file is 60 MB. The limit is 50 MB.");
    expect(await no(new File(["hello"], "a.jpg"))).toMatch(/isn't a JPG, PNG, HEIC or PDF/);
    expect(await no(new File(["x"], "a.jpg"), 0)).toBe("You can add up to 10 pages.");
  });
  it("saves under a name that says nothing about you", () => {
    expect([fileName("jpg", 1, 1), fileName("png", 2, 3), fileName("pdf", 1, 3)]).toEqual(["id-copy.jpg", "id-copy-2.png", "id-copy.pdf"]);
  });
});
