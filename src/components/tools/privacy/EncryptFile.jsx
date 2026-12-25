// Encrypt a file (Veilmend). One screen locks any file with a password, or opens one that was locked before.
// Format: age v1. The work happens in a worker (lib/privacy/stream.js). Nothing can be downloaded until the whole file
// has been checked. The password lives only in this component's state and is dropped when the work ends or the page closes.
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Download } from "lucide-react";
import { FilePick } from "./shared/FilePick.jsx";
import { Button } from "../../ui/Button.jsx";
import { Progress, Stamp } from "../Progress.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { downloadBlob, fmtBytes } from "../../../lib/pdf/engine/files.js";
import { runJob } from "../../../lib/privacy/stream.js";
import { MIN_PASSWORD, limitFor, lockedName, openedName, passwordAdvice, peek } from "../../../lib/privacy/encrypt/model.js";
import "../veilmend.css";
import "./encrypt-file.css";
import { toolHref } from "../../../lib/toolHref.js";

const SCRIPT = "/tools/privacy/veilmend-decrypt.mjs";
const OPEN_ERRORS = {
  failed: "Wrong password, or the file is damaged. Check caps lock and try again.",
  memory: "Your browser ran out of space for a file this big. The password isn't the problem. Close this tab, open the page again and retry. Private windows have less space.",
  read: "Your browser couldn't read the file. It may have been moved, or it's still downloading from the cloud.",
};
const LOCK_ERRORS = { ...OPEN_ERRORS, failed: "Something went wrong and nothing was saved. Your original file hasn't changed." };
const REFUSE = {
  key: "This file is locked for a key, not a password. Open it with the age app and that key.",
  armor: "This is the text form of an age file, which this page can't read. Open it with the age app.",
  costly: "This file asks for more memory than a browser tab should use. Open it with the age app.",
};

export default function EncryptFile() {
  const [job, setJob] = useState(/** @type {null | { file: File, lock: boolean, n: number }} */ (null));
  const [error, setError] = useState("");
  const n = useRef(0);

  // Leaving the page drops everything, so nothing comes back from the browser's page cache.
  useEffect(() => {
    const bye = () => flushSync(() => setJob(null)); // now, not on the next frame: the page may be frozen by then
    addEventListener("pagehide", bye);
    return () => removeEventListener("pagehide", bye);
  }, []);

  async function open(file) {
    setError("");
    const limit = limitFor(navigator.userAgent, /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (file.size > limit) return setError(`It's ${fmtBytes(file.size)}. The most we've tested in this browser is ${fmtBytes(limit)}. For bigger files, use the age app.`);
    let kind;
    try { ({ kind } = await peek(file)); } catch { return setError(OPEN_ERRORS.read); }
    if (REFUSE[kind]) return setError(REFUSE[kind]);
    if (kind === "plain" && /\.age$/i.test(file.name)) return setError("Its name ends in .age, but it isn't an age file. It may be damaged or only partly downloaded.");
    setJob({ file, lock: kind === "plain", n: ++n.current });
  }

  return job
    ? <Work key={job.n} file={job.file} lock={job.lock} onOther={() => setJob(null)} onFile={open} openError={error} />
    : <FilePick onFile={open} title="Drop a file to lock it, or a .age file to open it" button="Choose a file" artLabel={["FILE", "LOCKED"]} error={error}
        facts={[["Any file.", "Photos, documents, zips, videos."], ["Opens without us.", <>The free <a href="https://age-encryption.org" rel="noopener noreferrer" target="_blank">age app</a> or our <a href={SCRIPT} download="veilmend-decrypt.mjs">small script</a> can open it too.</>], ["Stays on your device.", "The file and password are never sent."]]} />;
}

function Work({ file, lock, onOther, onFile, openError }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(/** @type {null | { share: number }} */ (null));
  const [error, setError] = useState("");
  const [out, setOut] = useState(/** @type {Blob | null} */ (null));
  const stop = useRef(/** @type {AbortController | null} */ (null));
  const heading = useRef(/** @type {HTMLHeadingElement | null} */ (null));
  const drag = useFileDrop((f) => { if (f && !stop.current) onFile(f); });
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { heading.current?.focus(); }, [out]); // on opening too, so a screen reader hears the new screen

  const name = lock ? lockedName(file.name) : openedName(file.name);
  const advice = lock ? passwordAdvice(pw) : null;
  const mismatch = lock && !!pw2 && pw !== pw2;
  const ready = !busy && (lock ? !!advice?.ok && pw === pw2 && agreed : !!pw);

  const todo = !lock || busy || !advice?.ok || mismatch ? "" : !pw2 ? "Next: type the password again." : !agreed ? "Next: tick the box to confirm you'll keep the password." : "";

  async function run() {
    if (!ready || stop.current) return;
    const ctl = stop.current = new AbortController();
    setBusy({ share: 0 }); setError("");
    try {
      const blob = await runJob({ op: lock ? "encrypt" : "decrypt", file, password: pw }, { signal: ctl.signal, onProgress: (share) => setBusy({ share }) });
      setPw(""); setPw2(""); setShow(false);
      setOut(blob);
    } catch (e) {
      if (e?.name !== "AbortError") setError((lock ? LOCK_ERRORS : OPEN_ERRORS)[e?.code] ?? LOCK_ERRORS.failed);
    } finally { stop.current = null; setBusy(null); }
  }
  const save = () => downloadBlob(out, name);
  const field = { spellCheck: false, autoCapitalize: "none", autoCorrect: "off", translate: /** @type {"no"} */ ("no"), type: show ? "text" : "password", disabled: !!busy };

  return (
    <div className={`p2h stage pwst vmx vef${drag ? " drag" : ""}${busy ? " busy" : ""}`}>
      <div className="pw-art" aria-hidden="true">
        <Padlock open={lock ? !out : !!out} />
        <span className="pw-file"><b translate="no">{out ? name : file.name}</b><small>{fmtBytes(out ? out.size : file.size)}{!lock && !out ? " · locked" : ""}</small></span>
      </div>

      {out ? (
        <div className="copy pw-form">
          <Stamp />
          <h2 ref={heading} tabIndex={-1}>{lock ? "Your file is locked" : "Your file is open"}</h2>
          <p className="vef-name" translate="no">{name}</p>
          <button type="button" className="btn primary pick" onClick={save}><Download size={18} aria-hidden="true" /> {lock ? "Download locked file" : "Download opened file"}</button>
          {lock ? (
            <div className="vm-review" role="note"><span><b>Test it before you delete the original.</b> Download the locked file, choose it here and open it with your password. This page never changes or deletes your original.</span></div>
          ) : <p className="hint">Every part of the file passed its check. The download isn't locked any more.</p>}
          {lock && <p className="hint">Want to be able to open it even if this site is offline? Keep our <a href={SCRIPT} download="veilmend-decrypt.mjs">small Node.js script</a>, or use the free <a href="https://age-encryption.org" rel="noopener noreferrer" target="_blank">age app</a>.</p>}
          <Button variant="ghost" onClick={onOther}>{lock ? "Test it, or lock another file" : "Open or lock another file"}</Button>
        </div>
      ) : (
        <form className="copy pw-form" autoComplete="off" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <h2 ref={heading} tabIndex={-1}>{lock ? "Choose a password" : "Enter the password"}</h2>
          <label className="pw-field">
            <span>{lock ? "New password" : "Password"}</span>
            <span className="pw-input">
              <input {...field} aria-label={lock ? "New password" : "Password"} autoComplete="off" value={pw} minLength={lock ? MIN_PASSWORD : undefined} aria-describedby={lock ? "vef-advice" : undefined} onChange={(e) => { setPw(e.target.value); setError(""); }} />
              <button type="button" className="wb-btn pw-eye" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>
          {lock && <>
            <p id="vef-advice" className="hint" aria-live="polite">{advice?.text ?? <>Six or more random words work well. <a href={toolHref("/tools/privacy/password-generator")} target="_blank">Make one</a> (opens in a new tab).</>}</p>
            <label className="pw-field">
              <span>Type it again</span>
              <span className="pw-input"><input {...field} autoComplete="off" value={pw2} aria-invalid={mismatch} onChange={(e) => setPw2(e.target.value)} /></span>
              {mismatch && <small className="pw-err" role="alert">The passwords don't match.</small>}
            </label>
            <label className="vef-agree"><input type="checkbox" className="tk-check" checked={agreed} disabled={!!busy} onChange={(e) => setAgreed(e.target.checked)} />
              <span><b>If I lose this password, nobody can open the file.</b> Not even this site. There is no reset.</span></label>
          </>}
          <button type="submit" className="btn primary pick" disabled={!ready}>{lock ? "Lock this file" : "Open this file"}</button>
          {lock && <p className="hint" role="status">{todo}</p>}
          {busy && <div className="vef-busy">
            <p role="status">{busy.share > 0 ? (lock ? (busy.share > .5 ? "Checking the locked copy opens" : "Locking your file") : "Checking and opening your file") : "Turning your password into a key. This takes a few seconds on purpose."}</p>
            <Progress label={lock ? "Locking your file" : "Opening your file"} value={busy.share > 0 ? busy.share * 100 : undefined} />
            <Button size="sm" onClick={() => stop.current?.abort()}>Stop</Button>
          </div>}
          {(error || openError) && <p className="err" role="alert">{error || openError}</p>}
          <ul className="facts">
            {lock && /\.pdf$/i.test(file.name) && <li><b>Sending a PDF?</b> <a href={toolHref("/tools/pdf/protect-pdf")}>Protect PDF</a> makes one that opens in any PDF reader.</li>}
            {lock ? <li><b>The name and size still show.</b> Rename the file first if its name is private.</li>
              : <li><b>Other ways to open it.</b> Use the <a href="https://age-encryption.org" rel="noopener noreferrer" target="_blank">age app</a>, or our <a href={SCRIPT} download="veilmend-decrypt.mjs">small Node.js script</a>.</li>}
            <li><b>Stays on your device.</b> <button type="button" className="pw-link" disabled={!!busy} onClick={onOther}>Use another file</button></li>
          </ul>
        </form>
      )}
    </div>
  );
}

const INK = "#1F2A14";
const Padlock = ({ open }) => (
  <svg className="pw-ic" viewBox="0 0 96 96" width="120" height="120">
    <ellipse cx="48" cy="88" rx="30" ry="4.5" fill={INK} opacity=".18" />
    <path d={open ? "M30 44V30a18 18 0 0 1 35-6" : "M30 44V32a18 18 0 0 1 36 0v12"} fill="none" stroke="var(--ink)" strokeWidth="6" strokeLinecap="round" />
    <rect x="24" y="46" width="56" height="40" rx="8" fill="#D9566F" stroke={INK} strokeWidth="2.5" />
    <rect x="20" y="42" width="56" height="40" rx="8" fill="#FF8FA8" stroke={INK} strokeWidth="2.5" />
    <circle cx="48" cy="58" r="5" fill={INK} /><path d="M48 60v10" stroke={INK} strokeWidth="4" strokeLinecap="round" />
  </svg>
);
