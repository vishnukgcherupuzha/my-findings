// Fill PDF form: reads the PDF's interactive (AcroForm) fields with pdf-lib, shows them as a plain web form,
// then writes the answers back (with appearances, so they show in every viewer). Optional flatten.
// Flat forms with no fields are sent to Add text to PDF. Nothing leaves the device.
import { useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, pdfBlob, fmtBytes, plural } from "../../../lib/pdf/engine/files.js";
import { readFields, writeFields } from "../../../lib/pdf/form.js";
import { toolHref } from "../../../lib/toolHref.js";
/** @typedef {import("../../../lib/pdf/form.js").Field} Field */

export default function FillPdf() {
  const [file, setFile] = useState(/** @type {{ f: File, bytes: Uint8Array, fields: Field[] } | null} */ (null));
  const [error, setError] = useState(/** @type {any} */ (""));
  const [busy, setBusy] = useState(/** @type {string | null} */ (null));

  async function open([f]) {
    if (!f) return;
    setError("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    setBusy("Reading the form…");
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const fields = await readFields(bytes);
      if (!fields.length) {
        setError(<>"{f.name}" has no fillable fields. It is a flat form, so <a href={toolHref("/tools/pdf/add-text-to-pdf")}>type on it with Add text to PDF</a> instead.</>);
        return;
      }
      setFile({ f, bytes, fields });
    } catch (e) {
      const msg = String(e?.message || e);
      setError(/encrypt/i.test(msg)
        ? <>"{f.name}" is password-protected. <a href={toolHref("/tools/pdf/unlock-pdf")}>Unlock it</a> first, then fill it here.</>
        : `Couldn't read "${f.name}": ${msg}`);
    } finally { setBusy(null); }
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });

  if (!file) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={busy} error={error}
          title="Drop a PDF form to fill it in" button="Choose a PDF" seam={["BLANK", "FILLED"]}
          facts={[["Real form fields.", "Text, ticks, options and dropdowns."], ["Flat form?", "We'll point you to the right tool."]]} />
      </div>
    );
  }
  return <Workspace key={file.f.name + file.f.size} file={file} pick={pick} input={input} />;
}

function Workspace({ file, pick, input }) {
  const [values, setValues] = useState(() => Object.fromEntries(file.fields.map((f) => [f.name, f.value])));
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const set = (name, v) => { setValues((o) => ({ ...o, [name]: v })); setDone(""); };
  const outName = `${baseName(file.f.name)}_filled.pdf`;
  const pages = new Set(file.fields.map((f) => f.page));

  async function save() {
    setBusy(true); setError(""); setDone("");
    try {
      const out = await writeFields(file.bytes, values, flatten);
      downloadBlob(pdfBlob(out), outName);
      setDone(`Saved ${outName} (${fmtBytes(out.length)}).`);
    } catch (e) { setError(`Couldn't save: ${e?.message || e}`); }
    finally { setBusy(false); }
  }

  return (
    <div className="pk fill">
      {input}
      <div className="pk-bar wb-bar">
        <p className="pk-stat"><b title={file.f.name}>{file.f.name}</b> · {plural(file.fields.length, "field")}{pages.size > 1 ? ` on ${plural(pages.size, "page")}` : ""}</p>
        <button type="button" className="wb-btn pk-link" onClick={pick}>Use another PDF</button>
      </div>
      <form className="fill-list wb-panel lift" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {file.fields.map((f, i) => {
          const head = pages.size > 1 && f.page !== file.fields[i - 1]?.page ? <h3 className="fill-page">Page {f.page + 1}</h3> : null;
          const id = `ff-${f.name}`;
          const v = values[f.name];
          let control;
          if (f.kind === "check") control = <label className="fill-check"><input type="checkbox" id={id} checked={!!v} disabled={f.readOnly} onChange={(e) => set(f.name, e.target.checked)} /><span>{f.label}</span></label>;
          else if (f.kind === "radio") control = (
            <fieldset className="fill-radio"><legend>{f.label}</legend>
              {f.options.map((o) => <label key={o}><input type="radio" name={id} checked={v === o} disabled={f.readOnly} onChange={() => set(f.name, o)} /> {o}</label>)}
            </fieldset>
          );
          else if (f.kind === "select") control = (
            <label className="pk-field"><span>{f.label}</span>
              <select id={id} value={String(v)} disabled={f.readOnly} onChange={(e) => set(f.name, e.target.value)}>
                <option value="">Choose…</option>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          );
          else control = (
            <label className="pk-field"><span>{f.label}</span>
              {f.multiline
                ? <textarea id={id} rows={3} value={String(v)} readOnly={f.readOnly} onChange={(e) => set(f.name, e.target.value)} />
                : <input type="text" id={id} value={String(v)} readOnly={f.readOnly} onChange={(e) => set(f.name, e.target.value)} />}
            </label>
          );
          return <div key={f.name} className="fill-item">{head}{control}</div>;
        })}
        <div className="pk-out">
          <label className="fill-check"><input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} /><span>Flatten, so the answers can't be changed</span></label>
          <button type="submit" className="btn primary pk-go" disabled={busy}>{busy ? "Saving…" : "Download filled PDF"}</button>
        </div>
        {busy && <Progress label="Saving" />}
        {error && <p className="pk-rerr" role="alert">{error}</p>}
        {done && <p className="pk-note" role="status"><Stamp /> {done} Need to sign it? <a href={toolHref("/tools/pdf/sign-pdf")}>Open Sign PDF</a>.</p>}
      </form>
    </div>
  );
}
