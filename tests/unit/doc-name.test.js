import { describe, expect, it } from "vitest";
import { docName, realTitle } from "../../src/lib/pdf/docName.js";

const page = { h: 1000, items: [
  { type: "text", text: "12 May 2026", size: 11, y: 40 },
  { type: "text", text: "Employment  Letter: Full Stack", size: 18, y: 120 },
  { type: "text", text: "Body text of the letter", size: 11, y: 200 },
  { type: "text", text: "HUGE FOOTER", size: 40, y: 900 },
] };

describe("the name of an opened PDF", () => {
  it("drops titles nobody typed", () => {
    for (const t of ["undefined", " Undefined ", "null", "Untitled", "Untitled-1", "about:blank", "undefined.pdf", "[object Object]", "", undefined, "https://example.com/x"]) expect(realTitle(t)).toBe("");
    expect(realTitle("Microsoft Word - Offer letter.docx")).toBe("Offer letter");
    expect(realTitle("Annual report 2026")).toBe("Annual report 2026");
  });
  it("uses the title, then the file name, then the heading", () => {
    expect(docName({ title: "Annual report", pages: [page] }, "scan.pdf")).toBe("Annual report");
    expect(docName({ title: "undefined", pages: [page] }, "My letter.PDF")).toBe("My letter");
    for (const f of ["undefined.pdf", "document (2).pdf", "3f2504e0-4f89-41d3-9a0c-0305e82c3301.pdf", "20260512.pdf"]) expect(docName({ title: "undefined", pages: [page] }, f)).toBe("Employment Letter Full Stack");
  });
  it("still gives a name when the page has no text", () => {
    const empty = { h: 1000, items: [] };
    expect(docName({ title: "undefined", pages: [empty] }, "undefined.pdf")).toBe("Document");
    expect(docName({ title: "", pages: [empty] }, "20260512.pdf")).toBe("20260512");
  });
});
