// Scam link checker (Veilmend). Paste a link, a whole message or a QR code picture; see the real site name and any
// warning signs. The checked links are text only: never an href, never opened, prefetched or looked up. The result is one
// of three fixed phrases, and none of them says a link is safe.
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CornerDownRight, OctagonAlert, QrCode, RotateCcw, Search, Unlink } from "lucide-react";
import { Button } from "../../ui/Button.jsx";
import { Progress } from "../Progress.jsx";
import { useFileDrop } from "../pdf/useFileDrop.js";
import { NOT_SAFE, VERDICT, checkText } from "../../../lib/privacy/links/check.js";
import { MAX_LINKS, MAX_TEXT } from "../../../lib/privacy/links/extract.js";
import { ADVICE } from "../../../lib/privacy/links/advice.js";
import { checkFile, explainDecodeError } from "../../../lib/image/errors.js";
import "../veilmend.css";
import "./scam-link-checker.css";

const EXAMPLE = "Royal Mail: your parcel is waiting. Pay the £1.99 fee at https://royalmail.com.redelivery-fee.example/pay?id=48213";
const TONE = { strong: "high", some: "medium", none: "low", note: "low" };
const SHOW_CHARS = 600; // of a very long address
const num = (n) => n.toLocaleString("en-GB");

/** Text with [links] in it, for our own advice only. */
function Linked({ text, links = [] }) {
  let n = 0;
  return text.split(/\[([^\]]+)\]/).map((part, i) => (i % 2 ? <a key={i} href={links[n++]} target="_blank" rel="noopener noreferrer">{part}</a> : part));
}

function Advice({ open }) {
  const uid = useId();
  return (
    <section className="slc-advice" aria-labelledby={uid}>
      <h2 id={uid}>What to do next</h2>
      <p>Advice for the UK. The links go to public bodies, police and not-for-profit organisations.</p>
      <div className="slc-advice-list">
        {ADVICE.map((a, i) => (
          <details key={a.id} className="tk-card" open={open && i === 0}>
            <summary>{a.title}</summary>
            <ul>{a.steps.map((s) => <li key={s.text}><Linked {...s} /></li>)}</ul>
          </details>
        ))}
      </div>
    </section>
  );
}

/** The part of the address that says who is behind it, large. */
function Site({ r, label }) {
  if (r.kind === "code") return <p className="slc-label">This isn't a website address</p>;
  if (r.kind === "broken") return <p className="slc-label">No real site name can be read from this</p>;
  return (
    <>
      <p className="slc-label">{label}</p>
      <p className="slc-site" translate="no"><bdi dir="ltr">{r.site}</bdi></p>
      {r.siteAscii && <p className="slc-code">Written in code as <span translate="no">{r.siteAscii}</span></p>}
    </>
  );
}

function Signs({ signs }) {
  const real = signs.filter((s) => s.level !== "note"), notes = signs.filter((s) => s.level === "note");
  return (
    <>
      {real.length > 0 && <ul className="slc-signs">{real.map((s) => (
        <li key={s.id}><span className={`vm-sev ${TONE[s.level]}`}>{s.level === "strong" ? "Strong" : "Some"}</span><div><b>{s.title}</b><p>{s.detail}</p></div></li>
      ))}</ul>}
      {notes.length > 0 && <div className="slc-notes"><h4>Also worth knowing</h4><ul>{notes.map((s) => <li key={s.id}><b>{s.title}.</b> {s.detail}</li>)}</ul></div>}
    </>
  );
}

function LinkCard({ r, many }) {
  const long = r.shown.length > SHOW_CHARS;
  const hops = []; // every step, so an address several links deep is still named
  for (let h = r.next; h; h = h.next) hops.push(h);
  return (
    <li className="slc-link wb-panel">
      {many && <h3 className={`vm-sev ${TONE[r.level]}`}>{VERDICT[r.level]}</h3>}
      <Site r={r} label="The real site name is" />
      <div className="slc-full">
        <span>Full address, as text</span>
        <code translate="no" dir="ltr">{long ? `${r.shown.slice(0, SHOW_CHARS)}…` : r.shown}</code>
        {long && <small>Showing the first {SHOW_CHARS} of {num(r.shown.length)} characters.</small>}
      </div>
      {hops.map((h, i) => (
        <div className="slc-hop" key={i}>
          <CornerDownRight size={20} aria-hidden="true" />
          <div><Site r={h} label="It then sends you on to" /><code translate="no" dir="ltr">{h.shown.slice(0, SHOW_CHARS)}</code><Signs signs={h.signs} /></div>
        </div>
      ))}
      <Signs signs={r.signs} />
      {many && r.level === "none" && <p className="slc-notsafe">{NOT_SAFE}</p>}
    </li>
  );
}

function Results({ found, source, head, onAgain }) {
  const { results, level, cut, more } = found;
  const n = results.length;
  return (
    <div className="slc-results">
      <section className={`slc-verdict wb-panel lift ${level}`} role="status">
        <span className="slc-mark" aria-hidden="true" />
        <div>
          <h2 ref={head} tabIndex={-1}>{VERDICT[level]}</h2>
          {level === "none" ? <p><b>{NOT_SAFE}</b> Our checks only read the address. A new scam site with an ordinary name shows nothing here.</p>
            : <p>{level === "strong" ? "Don't open it. " : "Be careful with this one. "}{n > 1 ? "The most worrying link is first." : "The reasons are below."}</p>}
          <p className="slc-meta">{n} link{n === 1 ? "" : "s"} checked{source ? `, from ${source}` : ""}. Nothing was opened.</p>
        </div>
        <Button onClick={onAgain}><RotateCcw size={16} aria-hidden="true" />Check another</Button>
      </section>
      {(cut || more) && <p className="vm-review" role="note"><span><b>Not everything was checked.</b> {cut && `That was a lot of text, so only the first ${num(MAX_TEXT)} characters were read. `}{more && `Only the first ${MAX_LINKS} links are shown.`}</span></p>}
      <ol className="slc-links">{results.map((r) => <LinkCard key={r.shown} r={r} many={n > 1} />)}</ol>
    </div>
  );
}

export default function ScamLinkChecker() {
  const uid = useId();
  const file = useRef(null), area = useRef(null), head = useRef(null), job = useRef(0);
  const [text, setText] = useState("");
  const [found, setFound] = useState(null);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const clear = () => { job.current++; setText(""); setFound(null); setSource(""); setError(""); setBusy(false); };
  useEffect(() => { // nothing may come back from the page cache
    const bye = () => flushSync(clear);
    addEventListener("pagehide", bye);
    return () => removeEventListener("pagehide", bye);
  }, []);
  useEffect(() => { if (found) head.current?.focus(); }, [found]);

  const check = (value, from = "") => {
    setError("");
    if (!value.trim()) return;
    const r = checkText(value);
    if (r.results.length) { setSource(from); setFound(r); return; }
    setFound(null);
    setError(from ? "The code holds text but no web link. What it says is in the box below." : "There's no web link in that text. Paste the whole message, or the address on its own.");
  };

  const openPicture = async (f) => {
    if (!f || busy) return;
    const mine = ++job.current;
    setFound(null); setError("");
    const bad = checkFile(f);
    if (bad) return setError(bad);
    setBusy(true);
    try {
      const { readCodesFromFile } = await import("../../../lib/privacy/codes.js");
      const codes = await readCodesFromFile(f);
      if (mine !== job.current) return;
      if (!codes.length) return setError("No QR code found in that picture. Try a sharper, closer photo with the whole code in view.");
      const value = codes.map((c) => c.text).join("\n");
      setText(value);
      check(value, codes.length === 1 ? "the code in your picture" : `${codes.length} codes in your picture`);
    } catch (e) {
      if (mine === job.current) setError(explainDecodeError(e, f));
    } finally { if (mine === job.current) setBusy(false); }
  };
  const drag = useFileDrop(openPicture);

  const again = () => { clear(); requestAnimationFrame(() => area.current?.focus()); };

  return (
    <div className={`slc vmx tk${drag ? " drag" : ""}`}>
      <p className="slc-mem"><Unlink size={18} aria-hidden="true" /><span><b>We never open the link.</b> It's read as plain text on your device and isn't sent anywhere.</span></p>
      {error && <p className="tk-alert warn" role="alert"><OctagonAlert size={18} aria-hidden="true" /><span>{error}</span></p>}

      {found ? <Results found={found} source={source} head={head} onAgain={again} /> : (
        <section className="slc-in tk-card wb-panel lift" aria-labelledby={`${uid}-h`}>
          <header className="tsx-ph">
            <h2 id={`${uid}-h`}>{drag ? "Drop the picture of the code" : "Paste a link or a whole message"}</h2>
            {!text && !busy && <button type="button" className="tsx-link" onClick={() => { setText(EXAMPLE); setError(""); area.current?.focus(); }}>Try an example</button>}
          </header>
          <label htmlFor={`${uid}-t`} className="ui-sr-only">Link or message to check</label>
          <textarea id={`${uid}-t`} ref={area} value={text} readOnly={busy} spellCheck={false} autoComplete="off" autoCapitalize="none" autoCorrect="off" translate="no"
            placeholder={"Paste a text, email or web address.\nYou can paste a picture of a QR code too."}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => { const pic = [...e.clipboardData.files].find((f) => f.type.startsWith("image/")); if (pic && !e.clipboardData.getData("text/plain")) { e.preventDefault(); openPicture(pic); } }}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); check(text); } }} />
          {busy ? <div role="status" className="slc-busy"><p>Reading the code…</p><Progress label="Reading the code" /></div> : (
            <div className="slc-acts">
              <Button variant="primary" disabled={!text.trim()} onClick={() => check(text)}><Search size={17} aria-hidden="true" />Check for warning signs</Button>
              <Button onClick={() => file.current?.click()}><QrCode size={17} aria-hidden="true" />Open a QR code picture</Button>
              <input ref={file} type="file" accept="image/*,.heic,.heif" className="ui-sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; openPicture(f); }} />
              <span className="slc-hint">On a phone, press and hold the message to copy it. Don't tap the link.</span>
            </div>
          )}
        </section>
      )}
      <Advice key={found ? "after" : "start"} open={!!found} />
    </div>
  );
}
