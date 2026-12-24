import { describe, expect, it } from "vitest";
import { E, editorReducer } from "../../src/components/tools/pdf-editor/state/editorReducer.js";
import { rotateModel } from "../../src/components/tools/pdf-editor/rotate.js";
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
    expect(docName({ title: "Annual report", pages: [page] }, "scan.pdf").title).toBe("Annual report");
    expect(docName({ title: "undefined", pages: [page] }, "My letter.PDF").title).toBe("My letter");
    for (const f of ["undefined.pdf", "document (2).pdf", "3f2504e0-4f89-41d3-9a0c-0305e82c3301.pdf", "20260512.pdf"]) expect(docName({ title: "undefined", pages: [page] }, f).title).toBe("Employment Letter Full Stack");
  });
  it("still gives a name when the page has no text", () => {
    const empty = { h: 1000, items: [] };
    expect(docName({ title: "undefined", pages: [empty] }, "undefined.pdf").title).toBe("Document");
    expect(docName({ title: "", pages: [empty] }, "20260512.pdf").title).toBe("20260512");
  });
});

describe("a name taken from the heading", () => {
  const items = [{ id: "h", type: "text", text: "Offer for Jane Doe", size: 18, x: 50, y: 100, tw: 200 }, { id: "b", type: "text", text: "Body", size: 11, x: 50, y: 300, tw: 60 }];
  const model = { title: "undefined", pages: [{ id: "p1", h: 1000, items }, { id: "p2", h: 1000, items: [] }] };
  const start = () => editorReducer(undefined, E.load({ ...model, ...docName(model, "20260512.pdf") }));
  const then = (...actions) => actions.reduce(editorReducer, start()).doc.title;
  const box = (o) => E.addItems({ pi: 0, items: [{ id: "x", type: "rect", kind: "whiteout", x: 40, y: 95, w: 300, h: 30, ...o }] });

  it("goes when the heading is changed, removed, hidden or covered", () => {
    expect(start().doc.title).toBe("Offer for Jane Doe");
    expect(then(E.updateItems({ pi: 0, patches: { h: { text: "Offer" } } }))).toBe("20260512");
    expect(then(E.updateItems({ pi: 0, patches: { h: { hidden: true } } }))).toBe("20260512");
    expect(then(E.removeItems({ pi: 0, ids: ["h"] }))).toBe("20260512");
    expect(then(E.deletePage(0))).toBe("20260512");
    expect(then(box({}))).toBe("20260512");
    expect(then(box({ y: 500 }), E.updateItems({ pi: 0, patches: { x: { y: 100 } } }))).toBe("20260512");
  });
  it("goes when the heading is covered on a turned page", () => {
    const turned = editorReducer(start(), E.setPages({ pages: [rotateModel({ w: 800, ...model.pages[0] }), model.pages[1]] })), h = turned.doc.pages[0].items.find((i) => i.id === "h");
    expect(turned.doc.title).toBe("Offer for Jane Doe");
    expect(h.angle).toBeTruthy();
    expect(editorReducer(turned, box({ x: h.x - 20, y: h.y + 20, w: 40, h: 150 })).doc.title).toBe("20260512");
  });
  it("stays for other edits, comes back with undo, and never replaces a typed name", () => {
    expect(then(E.updateItems({ pi: 0, patches: { b: { text: "New" } } }), box({ y: 500 }), E.movePage({ pi: 0, dir: 1 }))).toBe("Offer for Jane Doe");
    expect(then(box({ kind: "highlight" }))).toBe("Offer for Jane Doe");
    expect(then(E.removeItems({ pi: 0, ids: ["h"] }), E.undo())).toBe("Offer for Jane Doe");
    expect(then(E.setTitle("My name for it"), E.removeItems({ pi: 0, ids: ["h"] }))).toBe("My name for it");
  });
});
