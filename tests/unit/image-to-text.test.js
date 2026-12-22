import { describe, expect, it } from "vitest";
import { LANGS, LOW_CONFIDENCE, ocrToText, unsureWords, txtName, combineTxt, charAccuracy, normaliseScript } from "../../src/lib/image/image-to-text/text.js";
import { LANG_PATHS } from "../../src/lib/privacy/ocr.js";
import { fakeOcr } from "../../src/lib/privacy/ocr-fake.js";
import { existsSync, statSync } from "node:fs";

const line = (text, y, h = 20) => ({ text, bbox: { x: 0, y, w: 100, h }, words: [] });

describe("ocrToText", () => {
  it("joins lines with newlines", () => expect(ocrToText(fakeOcr(["Hello there", "Second  line"]))).toBe("Hello there\nSecond line"));
  it("puts a blank line before a line after a big gap", () => {
    expect(ocrToText({ lines: [line("One", 0), line("Two", 26), line("Three", 100)] })).toBe("One\nTwo\n\nThree");
  });
  it("is empty for nothing read", () => { expect(ocrToText({ words: [], lines: [] })).toBe(""); expect(ocrToText(null)).toBe(""); });
});

describe("unsureWords", () => {
  it("lists words under the threshold", () => {
    const o = fakeOcr(["a b c"]);
    o.words[1].confidence = 59; o.words[2].confidence = LOW_CONFIDENCE;
    expect(unsureWords(o)).toEqual([1]);
  });
});

describe("txtName and combineTxt", () => {
  it("swaps the extension and strips paths", () => {
    expect(txtName("scan.final.JPG")).toBe("scan.final.txt");
    expect(txtName("C:\\x\\photo.png")).toBe("photo.txt");
    expect(txtName("")).toBe("image-text.txt");
  });
  it("puts each file's text under a header with its name", () => {
    expect(combineTxt([{ name: "a.png", text: "Hi\n" }, { name: "b.jpg", text: "" }])).toBe("===== a.png =====\n\nHi\n\n===== b.jpg =====\n\n\n");
  });
});

describe("normaliseScript", () => {
  it("turns old-style Malayalam chillus into atomic ones and drops a word-final ZWNJ", () => {
    expect(normaliseScript("ഞങ്ങള\u0D4D\u200D എല്ലാ")).toBe("ഞങ്ങൾ എല്ലാ");
    expect(normaliseScript("ഇന്ന\u0D4D\u200C നല്ല")).toBe("ഇന്ന് നല്ല");
    expect(normaliseScript("Plain text")).toBe("Plain text");
  });
});

describe("charAccuracy", () => {
  it("is 1 for a match, ignoring spacing, and drops by edits", () => {
    expect(charAccuracy("a b\nc", "a  b c")).toBe(1);
    expect(charAccuracy("abcd", "abed")).toBe(0.75);
    expect(charAccuracy("", "")).toBe(1);
  });
});

describe("languages", () => {
  it("every offered language has its data file, under 25 MiB, with a NOTICE", () => {
    for (const { code } of LANGS) {
      const dir = new URL(`../../public${LANG_PATHS[code]}/`, import.meta.url);
      const f = new URL(`${code}.traineddata.gz`, dir);
      expect(existsSync(f), code).toBe(true);
      expect(statSync(f).size).toBeLessThan(25 * 1024 * 1024);
      expect(existsSync(new URL("NOTICE.txt", dir))).toBe(true);
    }
  });
});
