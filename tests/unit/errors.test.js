import { describe, expect, it } from "vitest";
import { accepts, acceptLabels, checkFile, checkPixels, explainDecodeError } from "../../src/lib/image/errors.js";

const f = (name, type = "", size = 1000) => ({ name, type, size });

describe("checkFile", () => {
  it("passes normal photos", () => {
    expect(checkFile(f("a.jpg", "image/jpeg"))).toBeNull();
    expect(checkFile(f("a.PNG", "image/png"))).toBeNull();
  });
  it("accepts HEIC with an empty mime type, by extension", () => expect(checkFile(f("IMG_1.HEIC"))).toBeNull());
  it("accepts a known mime with no extension", () => expect(checkFile(f("photo", "image/webp"))).toBeNull());
  it("rejects files that are not images", () => {
    expect(checkFile(f("notes.pdf", "application/pdf"))).toBe("This file is not an image we can open (PDF).");
    expect(checkFile(f("x", ""))).toBe("This file is not an image we can open (unknown type).");
  });
  it("rejects empty files", () => expect(checkFile(f("a.jpg", "image/jpeg", 0))).toBe("This file is empty."));
  it("rejects files over the size limit", () =>
    expect(checkFile(f("a.jpg", "image/jpeg", 300 * 1048576), { maxBytes: 200 * 1048576 })).toBe("This file is too big (300 MB). The limit is 200 MB."));
  it("names what the page takes when the image is the wrong kind", () =>
    expect(checkFile(f("a.jpg", "image/jpeg"), { accept: ".heic,.heif,image/heic,image/heif" })).toBe("This tool takes HEIC or HEIF files. This one is JPG."));
});

describe("accepts", () => {
  it("matches wildcards by extension too", () => expect(accepts(f("a.heic"), "image/*")).toBe(true));
  it("matches mime against an extension rule", () => expect(accepts(f("blob", "image/png"), ".png")).toBe(true));
  it("labels lists", () => expect(acceptLabels("image/png,.png,image/jpeg")).toBe("PNG or JPG"));
});

describe("checkPixels", () => {
  it("passes under the limit", () => expect(checkPixels(4000, 3000)).toBeNull());
  it("explains the limit", () =>
    expect(checkPixels(12000, 10000, 100e6)).toBe("This photo is too large to process on this device (120 MP). The limit is 100 MP."));
});

describe("explainDecodeError", () => {
  it("damaged photo", () => expect(explainDecodeError(new Error("InvalidStateError"), f("a.jpg", "image/jpeg"))).toBe("This photo looks damaged or incomplete."));
  it("HEIC failure (heic2any throws plain objects)", () => expect(explainDecodeError({ code: 2, message: "ERR_LIBHEIF" }, f("a.heic"))).toMatch(/^This HEIC photo could not be opened/));
  it("memory", () => expect(explainDecodeError(new RangeError("Array buffer allocation failed"), f("a.png", "image/png"))).toMatch(/too large to open/));
  it("cancel", () => expect(explainDecodeError(Object.assign(new Error("x"), { name: "AbortError" }), f("a.png"))).toBe("Cancelled."));
});
