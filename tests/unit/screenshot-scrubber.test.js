// Screenshot scrubber: OCR words + findings -> boxes, and the metadata check on exported files.
// Uses the FAKE OCR (src/lib/privacy/ocr-fake.js) so word positions are known. All personal data is made up.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import exifr from "exifr";
import { fakeOcr, fakeRecognise } from "../../src/lib/privacy/ocr-fake.js";
import { buildText, findingsToBoxes, lineBoxes, faceBoxes, scaleOcr, clampRect, fitArea, ocrScale, preview } from "../../src/lib/privacy/boxes.js";
import { detect, mask } from "../../src/lib/detect/index.js";
import { cleanExport, metadataBlocks } from "../../src/lib/privacy/clean-export.js";
import { flatten } from "../../src/lib/privacy/ocr-flatten.js";

const SIZE = { w: 800, h: 400 };
// Fake, provider-shaped keys are built at runtime so secret scanners don't flag this file.
const FAKE_OPENAI = "sk-" + "proj-" + "FAKEfake".repeat(2) + "00001111";
const FAKE_GH = "ghp" + "_" + "FAKEfake".repeat(4) + "1234";
const scan = (lines, custom) => {
  const ocr = fakeOcr(lines);
  const built = buildText(ocr);
  return { ocr, built, boxes: findingsToBoxes(ocr, built, detect(built.text, { custom }), SIZE) };
};

describe("buildText", () => {
  it("joins words by spaces and lines by newlines, with offsets that point at each word", () => {
    const ocr = fakeOcr(["Call  me on", "07700 900123"]);
    const { text, spans } = buildText(ocr);
    expect(text).toBe("Call me on\n07700 900123");
    for (const s of spans) expect(text.slice(s.start, s.end)).toBe(ocr.words[s.word].text);
    expect(spans.map((s) => s.line)).toEqual([0, 0, 0, 1, 1]);
  });
});

describe("findingsToBoxes", () => {
  it("covers an email with one padded box over its word", () => {
    const { ocr, boxes } = scan(["Email jo.bloggs@example.com today"]);
    expect(boxes).toHaveLength(1);
    const b = boxes[0], w = ocr.words[1].bbox;
    expect(b).toMatchObject({ kind: "text", type: "EMAIL", mode: "solid", on: true });
    expect(b.x).toBeLessThan(w.x); expect(b.y).toBeLessThan(w.y);
    expect(b.x + b.w).toBeGreaterThan(w.x + w.w); expect(b.y + b.h).toBeGreaterThan(w.y + w.h);
    // does not spill onto the neighbouring words
    expect(b.x).toBeGreaterThan(ocr.words[0].bbox.x + ocr.words[0].bbox.w - 6);
  });

  it("joins a phone number split into two OCR words into one box", () => {
    const { ocr, boxes } = scan(["Tel: 07700 900123"]);
    const phone = boxes.filter((b) => b.type === "PHONE");
    expect(phone).toHaveLength(1);
    const [a, c] = [ocr.words[1].bbox, ocr.words[2].bbox];
    expect(phone[0].x).toBeLessThanOrEqual(a.x);
    expect(phone[0].x + phone[0].w).toBeGreaterThanOrEqual(c.x + c.w);
  });

  it("finds a card number (Luhn-valid test number) and an IBAN", () => {
    const { boxes } = scan(["Card 4111 1111 1111 1111", "IBAN GB82 WEST 1234 5698 7654 32"]);
    expect(boxes.map((b) => b.type).sort()).toEqual(["CARD", "IBAN"]);
  });

  it("gives one box per line when a match wraps onto the next line", () => {
    const ocr = fakeOcr(["Ask for Jo", "Bloggs at the desk"]);
    const built = buildText(ocr);
    const start = built.text.indexOf("Jo"), end = built.text.indexOf("Bloggs") + 6;
    const boxes = findingsToBoxes(ocr, built, [{ type: "NAME", label: "Name", start, end, value: "Jo\nBloggs" }], SIZE);
    expect(boxes).toHaveLength(2);
    expect(boxes[0].y).toBeLessThan(boxes[1].y);
  });

  it("covers the whole word when a match is only part of it", () => {
    const ocr = fakeOcr(["Contact:jo@example.com"]);
    const built = buildText(ocr);
    const [f] = detect(built.text);
    expect(f.type).toBe("EMAIL");
    const [b] = findingsToBoxes(ocr, built, [f], SIZE);
    expect(b.x).toBeLessThanOrEqual(ocr.words[0].bbox.x);
  });

  it("adds custom words (names) and keeps ids stable when detection re-runs", () => {
    const a = scan(["Jo Bloggs paid 4111 1111 1111 1111"]);
    const b = scan(["Jo Bloggs paid 4111 1111 1111 1111"], ["Jo Bloggs"]);
    expect(b.boxes.map((x) => x.type)).toEqual(["NAME", "CARD"]);
    expect(b.boxes.find((x) => x.type === "CARD").id).toBe(a.boxes[0].id);
  });

  it("clamps boxes to the picture", () => {
    const ocr = { words: [{ text: "jo@example.com", bbox: { x: 0, y: 0, w: 140, h: 20 }, confidence: 90, line: 0 }], lines: [{ text: "jo@example.com", bbox: { x: 0, y: 0, w: 140, h: 20 }, words: [0] }] };
    const built = buildText(ocr);
    const [b] = findingsToBoxes(ocr, built, detect(built.text), { w: 141, h: 21 });
    expect(b.x).toBe(0); expect(b.y).toBe(0);
    expect(b.x + b.w).toBeLessThanOrEqual(141); expect(b.y + b.h).toBeLessThanOrEqual(21);
  });

  it("never shows a whole key in the review list", () => {
    const key = FAKE_OPENAI;
    const { boxes } = scan([`key ${key}`]);
    expect(boxes[0].type).toBe("SECRET");
    expect(boxes[0].value).not.toContain(key);
    expect(preview("SECRET", key)).toBe(mask(key));
    expect(preview("SECRET", key)).not.toContain("FAKEfakeFAKEfake");
  });

  it("finds a National Insurance number and a key in a log line (fake values)", () => {
    const { boxes } = scan(["NI: JG 10 37 59 A", `2026-12-21 INFO auth token=${FAKE_GH} ok`]);
    expect(boxes.map((b) => b.type)).toEqual(expect.arrayContaining(["NI", "SECRET"]));
    expect(boxes.find((b) => b.type === "SECRET").value).not.toContain("FAKEfakeFAKE");
  });

  it("finds nothing in ordinary text", () => {
    expect(scan(["The meeting moved to Tuesday afternoon"]).boxes).toEqual([]);
  });
});

describe("other boxes", () => {
  it("lineBoxes covers every line not already inside a box", () => {
    const { ocr, boxes } = scan(["jo@example.com", "Hello there"]);
    const lines = lineBoxes(ocr, SIZE, boxes);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ kind: "line", value: "Hello there" });
  });
  it("faceBoxes default to blur", () => {
    expect(faceBoxes([{ x: 10, y: 10, w: 50, h: 60 }], SIZE)[0]).toMatchObject({ kind: "face", mode: "blur", on: true });
  });
  it("scaleOcr maps a resized read back to full size", () => {
    const o = scaleOcr(fakeOcr(["hi"]), 0.5);
    expect(o.words[0].bbox).toEqual({ x: 20, y: 20, w: 40, h: 40 });
  });
  it("clampRect normalises a box dragged up and left", () => {
    expect(clampRect({ x: 100, y: 100, w: -50, h: -20 }, SIZE)).toEqual({ x: 50, y: 80, w: 50, h: 20 });
    expect(clampRect({ x: 790, y: 390, w: 50, h: 50 }, SIZE)).toEqual({ x: 750, y: 350, w: 50, h: 50 });
  });
  it("fitArea and ocrScale handle huge and tiny pictures", () => {
    expect(fitArea(10000, 8000, 16e6)).toMatchObject({ w: 4472, h: 3577 });
    expect(fitArea(1170, 2532, 16e6).k).toBe(1);
    expect(ocrScale(8000, 6000)).toBeCloseTo(0.4);
    expect(ocrScale(400, 300)).toBe(2);
    expect(ocrScale(1170, 2532)).toBe(1);
  });
  it("fakeRecognise has the same shape as the real adapter", async () => {
    const r = await fakeRecognise(["a b"])(null, {});
    expect(r.words.map((w) => w.text)).toEqual(["a", "b"]);
    expect(r.lines[0].words).toEqual([0, 1]);
  });
});

describe("tesseract result flattening", () => {
  it("turns blocks > paragraphs > lines > words into words + lines with x/y/w/h", () => {
    const bb = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
    const page = { blocks: [{ paragraphs: [{ lines: [
      { bbox: bb(0, 0, 100, 20), words: [{ text: "Hi", bbox: bb(0, 0, 20, 20), confidence: 95 }, { text: " ", bbox: bb(0, 0, 0, 0) }, { text: "Jo", bbox: bb(30, 0, 50, 20), confidence: 90 }] },
      { bbox: bb(0, 30, 50, 50), words: [] },
    ] }] }] };
    const r = flatten(page);
    expect(r.words).toEqual([
      { text: "Hi", bbox: { x: 0, y: 0, w: 20, h: 20 }, confidence: 95, line: 0 },
      { text: "Jo", bbox: { x: 30, y: 0, w: 20, h: 20 }, confidence: 90, line: 0 },
    ]);
    expect(r.lines).toEqual([{ text: "Hi Jo", bbox: { x: 0, y: 0, w: 100, h: 20 }, words: [0, 1] }]);
  });
});

describe("exported files carry no metadata", () => {
  const fx = (n) => new Uint8Array(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));

  it("the fixtures really do have metadata", async () => {
    expect(metadataBlocks(fx("photo-upright.jpg")).length).toBeGreaterThan(0);
    expect(metadataBlocks(fx("photo.png")).length).toBeGreaterThan(0);
  });

  for (const name of ["photo-upright.jpg", "photo.png"]) {
    it(`cleanExport leaves nothing in ${name}`, async () => {
      const { bytes, left } = cleanExport(fx(name));
      expect(left).toEqual([]);
      expect(metadataBlocks(bytes)).toEqual([]);
      const r = await exifr.parse(bytes, { gps: true, xmp: true, iptc: true, icc: false }).catch(() => undefined);
      expect(r?.latitude).toBeUndefined();
      expect(r?.Make).toBeUndefined();
    });
  }

  it("leaves a plain canvas-style PNG alone", () => {
    const png = cleanExport(fx("image.png"));
    expect(png.left).toEqual([]);
  });
});
