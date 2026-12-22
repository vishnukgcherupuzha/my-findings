// Protect PDF and Unlock PDF: add or remove a password with qpdf (WebAssembly) in the browser.
// The file and the password never leave the device. Unlock needs the password: it is not a password cracker.
import { useState } from "react";
import { DropStage } from "./kit/Stage.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { usePdfInput } from "./kit/usePdfInput.jsx";
import { baseName, isPdfFile, MAX_BYTES } from "../../../lib/pdf/engine/client.js";
import { downloadBlob, fmtBytes, pdfBlob } from "../../../lib/pdf/engine/files.js";

const loadQpdf = async () => {
  const [lib, wasm] = await Promise.all([import("../../../lib/pdf/qpdf.js"), import("@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url")]);
  return { ...lib, wasmUrl: wasm.default };
};

/** @param {{ mode: "protect" | "unlock" }} p */
export default function PasswordPdf({ mode }) {
  const lock = mode === "protect";
  const [file, setFile] = useState(/** @type {{ f: File, bytes: Uint8Array } | null} */ (null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(/** @type {string | null} */ (null));

  async function open([f]) {
    if (!f) return;
    setError("");
    if (!isPdfFile(f)) return setError(`"${f.name}" isn't a PDF.`);
    if (f.size > MAX_BYTES) return setError(`"${f.name}" is larger than ${MAX_BYTES / 1048576} MB.`);
    setBusy("Opening your PDF");
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { isEncrypted } = await import("../../../lib/pdf/qpdf.js");
      const enc = isEncrypted(bytes);
      if (lock && enc) return setError(`"${f.name}" already has a password. Unlock it first, then protect it again.`);
      if (!lock && !enc) return setError(`"${f.name}" has no password, so there is nothing to unlock.`);
      setFile({ f, bytes });
    } catch (e) { setError(`Couldn't read "${f.name}": ${e?.message || e}`); }
    finally { setBusy(null); }
  }
  const { input, drag, pick } = usePdfInput({ onFiles: open });

  if (!file) {
    return (
      <div className="pk">
        <DropStage input={input} drag={drag} pick={pick} busy={busy} error={error}
          title={lock ? "Drop a PDF to password protect it" : "Drop a password-protected PDF"} button="Choose a PDF" seam={lock ? ["PDF", "LOCKED"] : ["LOCKED", "PDF"]}
          facts={lock
            ? [["AES-256.", "The strongest standard PDF encryption."], ["Optional limits.", "Block printing or copying."]]
            : [["You need the password.", "This removes it, it doesn't guess it."], ["Same file.", "Text, images and links stay as they were."]]} />
      </div>
    );
  }

  return <Workspace key={file.f.name + file.f.size} file={file} lock={lock} input={input} drag={drag} pick={pick} />;
}

/** Password form on the same card as the upload screen: lock art on the left, the form where the drop copy was. */
function Workspace({ file, lock, input, drag, pick }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [noPrint, setNoPrint] = useState(false);
  const [noCopy, setNoCopy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const mismatch = lock && pw2 && pw !== pw2;
  const canGo = !busy && pw && (!lock || pw === pw2);
  const outName = `${baseName(file.f.name)}_${lock ? "protected" : "unlocked"}.pdf`;

  async function run() {
    if (!canGo) return;
    setBusy(true); setError(""); setDone("");
    try {
      const { protectPdf, unlockPdf, wasmUrl } = await loadQpdf();
      const out = lock
        ? await protectPdf(file.bytes, { password: pw, allowPrint: !noPrint, allowCopy: !noCopy, wasmUrl })
        : await unlockPdf(file.bytes, { password: pw, wasmUrl });
      downloadBlob(pdfBlob(out), outName);
      setDone(`Saved ${outName} (${fmtBytes(out.length)}).`);
    } catch (e) {
      setError(e?.code === "wrong-password" ? "That password isn't right. Check caps lock and try again." : `Couldn't finish: ${e?.message || e}`);
    } finally { setBusy(false); }
  }

  return (
    <div className={`p2h stage pwst${drag ? " drag" : ""}${busy ? " busy" : ""}`}>
      {input}
      <div className="pw-art" aria-hidden="true">
        <span className="pw-ic" dangerouslySetInnerHTML={{ __html: lock ? LOCK_SVG : UNLOCK_SVG }} />
        <span className="pw-file"><b title={file.f.name}>{file.f.name}</b><small>{fmtBytes(file.f.size)}{lock ? "" : " · password-protected"}</small></span>
      </div>

      <form className="copy pw-form" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <h2>{done ? (lock ? "Protected." : "Unlocked.") : lock ? "Set a password" : "Enter the password"}</h2>
        <label className="pw-field">
          <span>{lock ? "New password" : "Password"}</span>
          <span className="pw-input">
            <input type={show ? "text" : "password"} autoComplete={lock ? "new-password" : "current-password"} value={pw} onChange={(e) => { setPw(e.target.value); setDone(""); }} autoFocus />
            <button type="button" className="wb-btn pw-eye" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
          </span>
        </label>
        {lock && (
          <label className="pw-field">
            <span>Type it again</span>
            <span className="pw-input"><input type={show ? "text" : "password"} autoComplete="new-password" value={pw2} aria-invalid={!!mismatch} onChange={(e) => { setPw2(e.target.value); setDone(""); }} /></span>
            {mismatch && <small className="pw-err" role="alert">The passwords don't match.</small>}
          </label>
        )}
        {lock && (
          <div className="pw-toggles" role="group" aria-label="Also block">
            <span>Also block</span>
            <button type="button" aria-pressed={noPrint} className={`wb-btn${noPrint ? " on" : ""}`} onClick={() => setNoPrint(!noPrint)}>Printing</button>
            <button type="button" aria-pressed={noCopy} className={`wb-btn${noCopy ? " on" : ""}`} onClick={() => setNoCopy(!noCopy)}>Copying text</button>
          </div>
        )}
        <button type="submit" className="btn primary pick" disabled={!canGo}>{busy ? (lock ? "Encrypting…" : "Unlocking…") : lock ? "Protect and download" : "Unlock and download"}</button>
        {error && <p className="err" role="alert">{error}</p>}
        {busy && <Progress label={lock ? "Encrypting" : "Unlocking"} />}
        {done && <p className="pw-done" role="status"><Stamp /> {done}</p>}
        <ul className="facts">
          {lock
            ? <><li><b>AES-256.</b> The strongest standard PDF encryption.</li><li><b>Keep it safe.</b> A lost password can't be recovered.</li></>
            : <><li><b>You need the password.</b> This removes it, it doesn't guess it.</li><li><b>Same file.</b> Text, images and links stay as they were.</li></>}
          <li><b>Stays on your device.</b> <button type="button" className="pw-link" onClick={pick}>Use another PDF</button></li>
        </ul>
      </form>
    </div>
  );
}

const UNLOCK_SVG = `<svg viewBox="0 0 96 96" width="120" height="120"><ellipse cx="48" cy="88" rx="30" ry="4.5" fill="#1F2A14" opacity=".18"/><path d="M30 44V30a18 18 0 0 1 35-6" fill="none" stroke="#1F2A14" stroke-width="6" stroke-linecap="round"/><rect x="20" y="42" width="56" height="40" rx="8" fill="#9DB83A" stroke="#1F2A14" stroke-width="2.5" transform="translate(3 3)"/><rect x="20" y="42" width="56" height="40" rx="8" fill="#D7F35B" stroke="#1F2A14" stroke-width="2.5"/><circle cx="48" cy="58" r="5" fill="#1F2A14"/><path d="M48 61v9" stroke="#1F2A14" stroke-width="3" stroke-linecap="round"/><path d="M26 48h12" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/></svg>`;
const LOCK_SVG = `<svg viewBox="0 0 96 96" width="120" height="120"><ellipse cx="48" cy="88" rx="30" ry="4.5" fill="#1F2A14" opacity=".18"/><path d="M30 44V32a18 18 0 0 1 36 0v12" fill="none" stroke="#1F2A14" stroke-width="6"/><rect x="20" y="42" width="56" height="40" rx="8" fill="#9DB83A" stroke="#1F2A14" stroke-width="2.5" transform="translate(3 3)"/><rect x="20" y="42" width="56" height="40" rx="8" fill="#D7F35B" stroke="#1F2A14" stroke-width="2.5"/><circle cx="48" cy="58" r="5" fill="#1F2A14"/><path d="M48 61v9" stroke="#1F2A14" stroke-width="3" stroke-linecap="round"/><path d="M26 48h12" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/></svg>`;
