// JWT decoder (Veilmend). Shows what is inside a JSON Web Token. It never checks the signature and says so at all times.
// Token content is drawn as React text only, never as HTML.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Clock, OctagonAlert, ShieldQuestion, X } from "lucide-react";
import { Button } from "../../ui/Button.jsx";
import { CopyButton } from "./shared/CopyButton.jsx";
import { dateStatus, decodeJwt, formatDate, makeSample, readDate, relative, TokenError } from "../../../lib/privacy/jwt/decode.js";
import "../veilmend.css";
import "./jwt-decoder.css";
import { toolHref } from "../../../lib/toolHref.js";

const DATES = [["exp", "Expires"], ["nbf", "Not valid before"], ["iat", "Issued"]];
const STATUS = {
  expired: ["high", "Expired", "Its expiry time has passed."],
  early: ["medium", "Not yet valid", "Its start time hasn't come yet."],
  baddate: ["medium", "Date problem", "One of its dates can't be read. See below."],
  noexpiry: ["medium", "No expiry date", "Nothing in it says when it stops working."],
  indate: ["low", "In date", "Going by its own dates and your device's clock."],
};
const BAD_DATE = {
  type: "Not a number, so it isn't a valid date.",
  range: "This number is too large to be a date.",
  ms: "This looks like milliseconds. Tokens should use seconds, so other software may read it wrongly.",
};

function explain(e) {
  if (!(e instanceof TokenError)) return "Something went wrong while reading this. Check that you copied the whole token.";
  const part = e.part === "header" ? "header (the first part)" : "payload (the second part)";
  return {
    long: "This is too long to be a token. The limit is 200,000 characters.",
    jwe: "This has five parts, so it's an encrypted token (JWE). Only someone with the key can read what's inside.",
    parts: `A token has three parts with a dot between them. This has ${e.count}. Check that you copied all of it.`,
    base64: `The ${part} has characters that don't belong in a token, or some are missing. Check that you copied all of it.`,
    utf8: `The ${part} isn't readable text.`,
    json: `The ${part} isn't valid JSON, so there's nothing to show. Part of the token may be missing.`,
    object: `The ${part} should hold a list of named values, but it doesn't.`,
  }[e.code];
}

function DateRow({ name, label, value, now }) {
  const d = readDate(value);
  if (!d) return null;
  return (
    <div>
      <dt>{label} <code>{name}</code></dt>
      {"ms" in d ? (
        <dd><b>{relative(d.ms, now)}</b><span>{formatDate(d.ms)}<small>Your time</small></span><span>{formatDate(d.ms, "UTC")}</span></dd>
      ) : <dd><b>Can't read this date</b><span>{BAD_DATE[d.bad]}</span></dd>}
    </div>
  );
}

function Json({ title, text }) {
  const id = useId();
  return (
    <section className="wb-panel jdx-card" aria-labelledby={id}>
      <header><h2 id={id}>{title}</h2><CopyButton size="sm" value={text} label="Copy" aria-label={`Copy ${title.toLowerCase()}`} /></header>
      <pre tabIndex={0} role="region" aria-labelledby={id} translate="no">{text}</pre>
    </section>
  );
}

function Result({ token }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const { header, payload, unsigned, algNone } = token;
  const claims = payload.data;
  const [level, title, detail] = STATUS[dateStatus(claims, now)];
  const issued = readDate(claims.iat);
  const hasDates = DATES.some(([k]) => claims[k] !== undefined);
  return (
    <>
      <section className="wb-panel lift jdx-card" aria-label="Summary">
        <div className="jdx-sum" role="status">
          <p><span className="vm-sev medium">Not verified</span> Anyone can write a token that looks like this.</p>
          <p><span className={`vm-sev ${level}`}>{title}</span> {detail}</p>
        </div>
        {(algNone || unsigned) && <p className="tk-alert danger"><OctagonAlert size={18} aria-hidden="true" /><span><b>This token has no signature.</b> {algNone ? 'Its header says "none", which means nobody signed it.' : "The third part is empty."} A server must never trust it.</span></p>}
        {issued && "ms" in issued && issued.ms > now + 60_000 && <p className="tk-alert warn"><Clock size={18} aria-hidden="true" /><span><b>Issued in the future.</b> Your device's clock or the server's may be wrong.</span></p>}
        {hasDates && <dl>{DATES.map(([k, label]) => <DateRow key={k} name={k} label={label} value={claims[k]} now={now} />)}</dl>}
      </section>
      <div className="jdx-grid">
        <Json title="Header" text={header.text} />
        <Json title="Payload" text={payload.text} />
      </div>
    </>
  );
}

export default function JwtDecoder() {
  const uid = useId();
  const [text, setText] = useState("");
  const area = useRef(/** @type {HTMLTextAreaElement|null} */ (null));
  const fill = (t) => { setText(t); area.current?.focus(); }; // the button pressed is replaced, so focus moves to the box
  const { token, error } = useMemo(() => { try { return { token: decodeJwt(text), error: "" }; } catch (e) { return { token: null, error: explain(e) }; } }, [text]);
  useEffect(() => {
    const clear = () => flushSync(() => setText(""));
    addEventListener("pagehide", clear);
    return () => removeEventListener("pagehide", clear);
  }, []);

  return (
    <div className="jdx vmx tk">
      <p className="vm-review jdx-note" role="note"><span><b>Decoding is not verifying.</b> This shows what a token says. It can't tell you whether it's genuine: that needs the issuer's key.</span></p>
      <section className="wb-panel jdx-card" aria-labelledby={`${uid}-in`}>
        <header>
          <h2 id={`${uid}-in`}>Token</h2>
          {text ? <Button size="sm" variant="ghost" onClick={() => fill("")}><X size={15} aria-hidden="true" />Clear</Button>
            : <button type="button" className="linkish" onClick={() => fill(makeSample())}>Try an example</button>}
        </header>
        <label htmlFor={`${uid}-t`}>Paste a JSON Web Token</label>
        <textarea ref={area} id={`${uid}-t`} rows={5} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off" autoCapitalize="none" translate="no" aria-invalid={!!error} aria-describedby={`${uid}-h`} />
        <p className="hint" id={`${uid}-h`}>A token that still works is like a password: don't share it or post it. To look for tokens in code or logs, use the <a href={toolHref("/tools/privacy/secret-checker")}>Secret checker</a>.</p>
        {error && <p className="tk-alert danger" role="alert"><OctagonAlert size={18} aria-hidden="true" /><span><b>Can't decode that.</b> {error}</span></p>}
      </section>
      {token ? <Result token={token} /> : !error && <p className="jdx-empty"><ShieldQuestion size={20} aria-hidden="true" /><span>The header, payload and dates appear here as soon as you paste a token.</span></p>}
    </div>
  );
}
