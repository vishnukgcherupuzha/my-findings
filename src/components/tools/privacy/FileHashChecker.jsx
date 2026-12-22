// File hash checker (Veilmend). Works out a file's hashes in a worker, a piece at a time, and compares them with one the
// person pasted. SHA-256 is worked out straight away; the others when asked for, or when a hash of that type is pasted.
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CircleCheck, CircleHelp, CircleX, FileUp, OctagonAlert, Square } from "lucide-react";
import { Button } from "../../ui/Button.jsx";
import { Progress } from "../Progress.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { CopyButton } from "./shared/CopyButton.jsx";
import { FilePick } from "./shared/FilePick.jsx";
import { runJob } from "../../../lib/privacy/stream.js";
import { HASH_TYPES, isWeak, readExpected } from "../../../lib/privacy/hash/compare.js";
import "../veilmend.css";
import "./file-hash-checker.css";

const ERRORS = {
  read: "The file couldn't be read. It may have been moved, changed or deleted, or it's a folder. Choose it again.",
  memory: "Your device ran out of memory. Close other tabs and try again.",
  failed: "Something went wrong while reading the file. Try again.",
};
const size = (n) => {
  if (n < 1000) return `${n} byte${n === 1 ? "" : "s"}`;
  const i = Math.min(4, Math.floor(Math.log10(n) / 3));
  return `${(n / 1000 ** i).toFixed(i > 1 ? 1 : 0)} ${["", "KB", "MB", "GB", "TB"][i]}`;
};

function Verdict({ expected, actual, waiting, onWork }) {
  if (expected.state === "empty") return <p className="hint">Paste the hash from the site or person that gave you the file. Spaces, capitals and labels are fine.</p>;
  if (expected.state === "bad") {
    return (
      <p className="tk-alert warn"><CircleHelp size={20} aria-hidden="true" /><span><b>Not a hash we can check.</b> {
        expected.reason === "other" ? `That looks like ${expected.detail}, which this tool doesn't work out. It checks SHA-256, SHA-512, SHA-1 and MD5.`
        : expected.reason === "length" ? `That has ${expected.digits} characters. MD5 has 32, SHA-1 has 40, SHA-256 has 64 and SHA-512 has 128, so part of it may be missing.`
        : "A hash is a long run of the digits 0 to 9 and the letters a to f."}</span></p>
    );
  }
  const { name, hashes, listed, named } = expected;
  if (!actual) {
    return waiting ? <p className="hint">That's the length of {name}. Working it out now…</p>
      : <div className="fhx-ask"><p className="hint">That's the length of {name}, which hasn't been worked out yet.</p><Button onClick={onWork}>Work out {name}</Button></div>;
  }
  const from = named && listed > 1 ? " We used the line that names your file." : listed > 1 ? ` You pasted ${listed} hashes, and none of the lines names your file.` : "";
  return hashes.includes(actual) ? (
    <div className="tk-alert ok fhx-v"><CircleCheck size={22} aria-hidden="true" /><div>
      <b>Match</b>
      <p>This file's {name} is {hashes.length > 1 ? "one of the hashes" : "the same as the one"} you pasted.{from}</p>
      {isWeak(name) && <p>{name} can be faked, so this only rules out accidental damage. Ask for a SHA-256.</p>}
    </div></div>
  ) : (
    <div className="tk-alert danger fhx-v"><CircleX size={22} aria-hidden="true" /><div>
      <b>No match</b>
      <p>This file's {name} is different from {hashes.length > 1 ? "every hash" : "the one"} you pasted.{from} It may be another version, a damaged download or a changed file. Don't open it. Download it again from the official source and check again.</p>
    </div></div>
  );
}

function Checker({ file, onFile }) {
  const uid = useId();
  const input = useRef(/** @type {HTMLInputElement|null} */ (null));
  const stop = useRef(/** @type {AbortController|null} */ (null));
  const heading = useRef(/** @type {HTMLHeadingElement|null} */ (null));
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []); // the file button has gone: say where we are now
  const [pasted, setPasted] = useState("");
  const [hashes, setHashes] = useState(/** @type {Record<string, string>} */ ({}));
  const [queue, setQueue] = useState(["SHA-256"]);
  const [share, setShare] = useState(0);
  const [error, setError] = useState("");
  const expected = readExpected(pasted, file.name);
  const job = queue[0];

  const pick = (f) => {
    if (!f) return;
    const e = readExpected(pasted, f.name);
    setHashes({}); setError(""); setShare(0);
    setQueue([...new Set([...(e.state === "ok" ? [e.name] : []), "SHA-256"])]);
    onFile(f);
  };
  const drag = useFileDrop(pick);

  useEffect(() => {
    if (!job) return;
    const c = stop.current = new AbortController();
    runJob({ op: "hash", file, names: [job] }, { onProgress: setShare, signal: c.signal }).then(
      (r) => { if (!c.signal.aborted) { setHashes((h) => ({ ...h, ...r })); setQueue((q) => q.slice(1)); setShare(0); } },
      (e) => { if (!c.signal.aborted) { setError(ERRORS[e?.code] ?? ERRORS.failed); setQueue([]); setShare(0); } },
    );
    return () => c.abort();
  }, [file, job]);

  const work = (name) => { setError(""); setQueue((q) => (q.includes(name) ? q : [...q, name])); };
  const paste = (text) => {
    setPasted(text);
    const e = readExpected(text, file.name);
    if (e.state === "ok" && !hashes[e.name]) work(e.name);
  };
  const cancel = () => { stop.current?.abort(); setQueue([]); setShare(0); };

  return (
    <div className={`fhx vmx tk${drag ? " drag" : ""}`}>
      <div className="fhx-bar wb-bar">
        <div className="fhx-file"><b><bdi>{file.name}</bdi></b><span>{size(file.size)}{file.size === 0 && ". This file is empty"}</span></div>
        <Button onClick={() => input.current?.click()}><FileUp size={16} aria-hidden="true" />Choose another file</Button>
        <input ref={input} type="file" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {error && <p className="tk-alert danger" role="alert"><OctagonAlert size={18} aria-hidden="true" /><span><b>Couldn't work out the hash.</b> {error}</span></p>}

      <div className="fhx-grid">
        <section className="wb-panel lift fhx-card" aria-labelledby={`${uid}-c`}>
          <h2 id={`${uid}-c`} ref={heading} tabIndex={-1}>Compare</h2>
          <label htmlFor={`${uid}-t`}>The hash you were given</label>
          <textarea id={`${uid}-t`} rows={4} value={pasted} onChange={(e) => paste(e.target.value)} spellCheck={false} autoComplete="off" autoCapitalize="none" translate="no" />
          <div role="status">
            <Verdict expected={expected} actual={expected.state === "ok" ? hashes[expected.name] : undefined} waiting={expected.state === "ok" && queue.includes(expected.name)} onWork={() => expected.state === "ok" && work(expected.name)} />
          </div>
        </section>

        <section className="wb-panel fhx-card" aria-labelledby={`${uid}-h`}>
          <h2 id={`${uid}-h`}>This file's hashes</h2>
          <ul>
            {HASH_TYPES.map(({ name, weak }) => (
              <li key={name}>
                <div className="fhx-row">
                  <h3>{name}</h3>
                  {weak && <span className="vm-sev medium">Not for security</span>}
                  {hashes[name] ? <CopyButton size="sm" value={hashes[name]} label="Copy" aria-label={`Copy ${name}`} />
                    : job === name ? <Button size="sm" onClick={cancel} aria-label={`Cancel ${name}`}><Square size={13} aria-hidden="true" />Cancel</Button>
                    : <Button size="sm" onClick={() => work(name)} disabled={queue.includes(name)} aria-label={`Work out ${name}`}>{queue.includes(name) ? "Next" : "Work out"}</Button>}
                </div>
                {hashes[name] && <code translate="no">{hashes[name]}</code>}
                {job === name && !hashes[name] && <div className="fhx-prog"><Progress label={`Working out ${name}`} value={share * 100} /><span>{Math.round(share * 100)}%</span></div>}
              </li>
            ))}
          </ul>
          <p className="hint">SHA-1 and MD5 can be faked. Use them only to spot accidental damage.</p>
        </section>
      </div>

      <p className="vm-review" role="note"><span><b>A match only proves the file fits that hash.</b> It doesn't prove the file is safe. Get the hash from a source you trust, not from the same page or message as the file: someone who can swap the file there can swap the hash too.</span></p>
    </div>
  );
}

export default function FileHashChecker() {
  const [file, setFile] = useState(/** @type {File|null} */ (null));
  useEffect(() => {
    const clear = () => flushSync(() => setFile(null));
    addEventListener("pagehide", clear);
    return () => removeEventListener("pagehide", clear);
  }, []);
  return file ? <Checker file={file} onFile={setFile} /> : (
    <div className="fhx-pick">
      <FilePick artLabel={["FILE", "HASH"]} onFile={setFile} title="Choose a file to check" button="Choose a file" facts={[["Any file type.", "It's read a piece at a time, so big files work too."], ["Four types.", "SHA-256, SHA-512, SHA-1 and MD5."], ["Stays here.", "The file never leaves your device."]]} />
    </div>
  );
}
