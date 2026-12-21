// Read and write a PDF's interactive (AcroForm) fields with pdf-lib. Used by Fill PDF form.

/**
 * @typedef {{ name: string, label: string, kind: "text" | "check" | "radio" | "select", value: string | boolean,
 *   options?: string[], multiline?: boolean, readOnly?: boolean, page: number, y: number }} Field
 */

/** Pretty label from a field name like "applicant.first_name[0]". */
const labelOf = (name) => {
  const last = name.split(".").filter((p) => !/^\d+$/.test(p)).pop() || name;
  return last.replace(/\[\d+\]$/, "").replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim() || name;
};

/** @param {Uint8Array} bytes @returns {Promise<Field[]>} */
export async function readFields(bytes) {
  const { PDFDocument, PDFName, PDFString, PDFHexString, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pages = doc.getPages();
  const pageOf = (ref) => Math.max(0, pages.findIndex((p) => p.ref === ref));
  /** @type {Field[]} */
  const out = [];
  for (const f of doc.getForm().getFields()) {
    const name = f.getName();
    const w = f.acroField.getWidgets()[0];
    const rect = w?.getRectangle();
    const pRef = w?.P();
    const page = pRef ? pageOf(pRef) : 0;
    // TU is the field's tooltip, usually a readable label like "First name".
    const tip = f.acroField.dict.lookup(PDFName.of("TU"));
    const label = (tip instanceof PDFString || tip instanceof PDFHexString ? tip.decodeText().trim() : "") || labelOf(name);
    const base = { name, label, page, y: rect ? -rect.y : 0, readOnly: f.isReadOnly() };
    if (f instanceof PDFTextField) out.push({ ...base, kind: "text", value: f.getText() || "", multiline: f.isMultiline() });
    else if (f instanceof PDFCheckBox) out.push({ ...base, kind: "check", value: f.isChecked() });
    else if (f instanceof PDFRadioGroup) out.push({ ...base, kind: "radio", value: f.getSelected() || "", options: f.getOptions() });
    else if (f instanceof PDFDropdown || f instanceof PDFOptionList) out.push({ ...base, kind: "select", value: f.getSelected()[0] || "", options: f.getOptions() });
  }
  // Page order, then top to bottom.
  return out.sort((a, b) => a.page - b.page || a.y - b.y);
}

/** @param {Uint8Array} bytes @param {Record<string, string | boolean>} values @param {boolean} flatten */
export async function writeFields(bytes, values, flatten) {
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const form = doc.getForm();
  for (const [name, v] of Object.entries(values)) {
    const f = form.getFieldMaybe(name);
    if (!f || f.isReadOnly()) continue;
    if (f instanceof PDFTextField) {
      const max = f.getMaxLength();
      f.setText(max ? String(v).slice(0, max) : String(v));
    } else if (f instanceof PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
    else if (f instanceof PDFRadioGroup) { if (v) f.select(String(v)); else f.clear(); }
    else if (f instanceof PDFDropdown || f instanceof PDFOptionList) { if (v) f.select(String(v)); else f.clear(); }
  }
  if (flatten) form.flatten();
  return doc.save();
}
