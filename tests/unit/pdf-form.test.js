import { describe, it, expect } from "vitest";
import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import { readFields, writeFields } from "../../src/lib/pdf/form.js";

async function makeForm() {
  const doc = await PDFDocument.create();
  const p1 = doc.addPage([600, 800]);
  const p2 = doc.addPage([600, 800]);
  const form = doc.getForm();
  const name = form.createTextField("applicant.first_name");
  name.addToPage(p1, { x: 50, y: 700, width: 200, height: 20 });
  name.acroField.dict.set(PDFName.of("TU"), PDFString.of("First name"));
  form.createTextField("notes").addToPage(p1, { x: 50, y: 500, width: 200, height: 20 });
  form.createCheckBox("agree").addToPage(p2, { x: 50, y: 700, width: 15, height: 15 });
  const r = form.createRadioGroup("plan");
  r.addOptionToPage("basic", p2, { x: 50, y: 600, width: 15, height: 15 });
  r.addOptionToPage("pro", p2, { x: 100, y: 600, width: 15, height: 15 });
  const d = form.createDropdown("country");
  d.addOptions(["UK", "India"]);
  d.addToPage(p2, { x: 50, y: 500, width: 100, height: 20 });
  return doc.save();
}

describe("pdf form", () => {
  it("reads fields in page order with labels", async () => {
    const f = await readFields(await makeForm());
    expect(f.map((x) => [x.name, x.kind, x.page])).toEqual([
      ["applicant.first_name", "text", 0], ["notes", "text", 0], ["agree", "check", 1], ["plan", "radio", 1], ["country", "select", 1],
    ]);
    expect(f[0].label).toBe("First name");
    expect(f[3].options).toEqual(["basic", "pro"]);
  });

  it("writes values back and can flatten", async () => {
    const bytes = await makeForm();
    const out = await writeFields(bytes, { "applicant.first_name": "Vishnu", agree: true, plan: "pro", country: "India" }, false);
    const f = Object.fromEntries((await readFields(out)).map((x) => [x.name, x.value]));
    expect(f).toMatchObject({ "applicant.first_name": "Vishnu", agree: true, plan: "pro", country: "India" });
    const flat = await writeFields(bytes, { notes: "x" }, true);
    expect(await readFields(flat)).toEqual([]);
  });

  it("returns no fields for a flat PDF", async () => {
    const doc = await PDFDocument.create(); doc.addPage();
    expect(await readFields(await doc.save())).toEqual([]);
  });
});
