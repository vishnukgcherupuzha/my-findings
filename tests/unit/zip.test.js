import { describe, expect, it } from "vitest";
import { makeZip, safeName, uniqueNames } from "../../src/lib/zip.js";

/** Read entry names (and stored sizes) back from the ZIP central directory. */
async function entries(blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), d = new DataView(b.buffer);
  const end = b.length - 22;
  expect(d.getUint32(end, true)).toBe(0x06054b50);
  const n = d.getUint16(end + 10, true);
  let p = d.getUint32(end + 16, true);
  const out = [];
  for (let i = 0; i < n; i++) {
    expect(d.getUint32(p, true)).toBe(0x02014b50);
    expect(d.getUint16(p + 10, true)).toBe(0); // stored, no compression
    const len = d.getUint16(p + 28, true), size = d.getUint32(p + 24, true);
    out.push([new TextDecoder().decode(b.subarray(p + 46, p + 46 + len)), size]);
    p += 46 + len;
  }
  return out;
}

describe("zip names", () => {
  it("strips folders and leading dots", () => {
    expect(safeName("../../etc/passwd")).toBe("etc_passwd");
    expect(safeName("a\\b/c.jpg")).toBe("a_b_c.jpg");
    expect(safeName(".hidden.png")).toBe("hidden.png");
    expect(safeName("...")).toBe("file");
  });
  it("makes names unique like a file manager", () =>
    expect(uniqueNames(["a.jpg", "a.jpg", "A.JPG", "a (2).jpg", "b"])).toEqual(["a.jpg", "a (2).jpg", "A (3).JPG", "a (2) (2).jpg", "b"]));
  it("writes safe, unique names into the central directory", async () => {
    const blob = (s) => new Blob([s]);
    const zip = await makeZip([{ name: "photo.jpg", blob: blob("one") }, { name: "photo.jpg", blob: blob("two!") }, { name: "x/../photo.jpg", blob: blob("") }]);
    expect(await entries(zip)).toEqual([["photo.jpg", 3], ["photo (2).jpg", 4], ["x_photo.jpg", 0]]);
  });
});
