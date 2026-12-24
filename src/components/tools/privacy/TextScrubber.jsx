// Text scrubber for AI. Everything lives in React state only: no localStorage, cookies, IndexedDB or network.
// Refreshing or closing the page clears the text and the placeholder mapping.
//
// Layout: one "swap" view. Left: your text, with matches highlighted in place (a mirror layer behind a transparent
// textarea). Right: the safe version, placeholders shown as tokens. Found items are toggle chips under the editor.
import { useDeferredValue, useId, useMemo, useState } from "react";
import { detect, scrub, restore } from "../../../lib/scrub/scrub.js";

const SAMPLE = `Hi, I'm Priya Shah from Acme Ltd. Can you help me reply to this complaint?

Customer: Tom Baker, tom.baker@example.com, 07700 900123, 12 High Street, Leeds LS1 4AP.
He paid with card 4111 1111 1111 1111 and wants a refund to sort code 20-00-00, account number 31926819.
Our API key is sk-proj-abcDEF1234567890abcdefGHIJ, please don't share it.`;
const SAMPLE_WORDS = ["Priya Shah", "Acme Ltd", "Tom Baker", "Leeds"];

const keyOf = (m) => `${m.type}|${/NAME|EMAIL/.test(m.type) ? m.value.toLowerCase() : m.value.replace(/[\s-]/g, "")}`;
const RISK = { SECRET: "hi", CARD: "hi", IBAN: "hi", ACCOUNT: "hi", SORT_CODE: "hi", NI: "hi", DOB: "hi", NHS: "hi", PASSPORT: "hi", LICENCE: "hi", EXPIRY: "hi", URL: "hi", NAME: "name" };
const tone = (type) => RISK[type] || "mid";
const PH_RE = /(\[[A-Z_]+_\d+\])/g;

function useCopy() {
  const [done, setDone] = useState("");
  return [done, async (id, text) => {
    try { await navigator.clipboard.writeText(text); setDone(id); dispatchEvent(new CustomEvent("tool:copied")); setTimeout(() => setDone(""), 1800); } catch { setDone(""); }
  }];
}

/** Textarea with highlights drawn on a mirror layer behind it, so matches show in place while you type. */
function HighlightArea({ id, value, onChange, ranges, placeholder, label }) {
  const parts = [];
  let last = 0;
  ranges.forEach((r, i) => {
    if (r.start > last) parts.push(value.slice(last, r.start));
    parts.push(<mark key={i} className={`t-${r.tone}${r.off ? " is-off" : ""}`}>{value.slice(r.start, r.end)}</mark>);
    last = r.end;
  });
  parts.push(value.slice(last) + "\n");
  return (
    <div className="ts-area">
      <div className="ts-mirror" aria-hidden="true">{parts}</div>
      <textarea id={id} aria-label={label} value={value} placeholder={placeholder} spellCheck={false} autoComplete="off"
        onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Read-only view of text where some spans are tokens (placeholders or restored values). */
function TokenView({ id, text, isToken, empty, label }) {
  return (
    <div id={id} className="ts-view" role="textbox" aria-readonly="true" aria-multiline="true" aria-label={label} tabIndex={0}>
      {text ? text.split(PH_RE).map((p, i) => (isToken(p, i) ? <span key={i} className="ts-tok">{p}</span> : p)) : <span className="ts-empty">{empty}</span>}
    </div>
  );
}

function CopyIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" strokeWidth="2" /></svg>;
}

export default function TextScrubber() {
  const uid = useId();
  const [mode, setMode] = useState("scrub");
  const [text, setText] = useState("");
  const [words, setWords] = useState([]);
  const [draft, setDraft] = useState("");
  const [off, setOff] = useState(() => new Set());
  const [reply, setReply] = useState("");
  const [copied, copy] = useCopy();

  const dText = useDeferredValue(text);
  const custom = useMemo(() => [...words, draft.trim()].filter((s) => s.length >= 2), [words, draft]);
  const matches = useMemo(() => detect(dText, { custom }), [dText, custom]);
  const active = useMemo(() => matches.filter((m) => !off.has(keyOf(m))), [matches, off]);
  const result = useMemo(() => scrub(dText, active), [dText, active]);
  const restored = useMemo(() => restore(reply, result.mapping), [reply, result.mapping]);
  const swaps = Object.keys(result.mapping).length;

  const items = useMemo(() => {
    const map = new Map();
    for (const m of matches) {
      const k = keyOf(m);
      if (!map.has(k)) map.set(k, { key: k, type: m.type, label: m.label, value: m.value, count: 0 });
      map.get(k).count++;
    }
    const ph = new Map(active.map((m, i) => [keyOf(m), result.ids[i]]));
    return [...map.values()].map((it) => ({ ...it, ph: ph.get(it.key) }));
  }, [matches, active, result.ids]);

  const ranges = useMemo(() => (dText === text ? matches.map((m) => ({ start: m.start, end: m.end, tone: tone(m.type), off: off.has(keyOf(m)) })) : []), [dText, text, matches, off]);
  const replyRanges = useMemo(() => [...reply.matchAll(/\[\s*[A-Za-z_]+_\d+\s*\]/g)].map((m) => {
    const known = `[${m[0].replace(/[[\]\s]/g, "").toUpperCase()}]` in result.mapping;
    return { start: m.index, end: m.index + m[0].length, tone: known ? "ok" : "mid", off: !known };
  }), [reply, result.mapping]);

  const toggle = (k) => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const addWord = (w) => { const v = w.trim(); if (v.length >= 2 && !words.some((x) => x.toLowerCase() === v.toLowerCase())) setWords((s) => [...s, v]); setDraft(""); };
  const clearAll = () => { setText(""); setWords([]); setDraft(""); setReply(""); setOff(new Set()); setMode("scrub"); };
  const hiding = items.filter((i) => !off.has(i.key)).length;

  return (
    <div className="tsx">
      <div className="tsx-top">
        <div className="tsx-steps wb-seg" role="tablist" aria-label="Step">
          <button role="tab" id={`${uid}-t1`} aria-selected={mode === "scrub"} aria-controls={`${uid}-p1`} onClick={() => setMode("scrub")}>
            <span className="n" aria-hidden="true">1</span>Hide details
          </button>
          <button role="tab" id={`${uid}-t2`} aria-selected={mode === "restore"} aria-controls={`${uid}-p2`} onClick={() => setMode("restore")}>
            <span className="n" aria-hidden="true">2</span>Put them back
          </button>
        </div>
        <p className="tsx-mem"><b>Nothing is saved.</b> Text and swaps live in this tab only. Refresh and they're gone.</p>
        {(text || reply || words.length > 0) && <button type="button" className="tsx-clear wb-btn" onClick={clearAll}>Clear everything</button>}
      </div>

      {mode === "scrub" ? (
        <div id={`${uid}-p1`} role="tabpanel" aria-labelledby={`${uid}-t1`}>
          <div className="tsx-swap wb-panel lift">
            <section className="tsx-pane">
              <header className="tsx-ph">
                <h2 id={`${uid}-in-h`}>Your text</h2>
                {!text && <button type="button" className="tsx-link" onClick={() => { setText(SAMPLE); setWords(SAMPLE_WORDS); }}>Try an example</button>}
              </header>
              <HighlightArea id="tsc-in" label="Your text" value={text} onChange={setText} ranges={ranges} placeholder="Paste what you want to send to ChatGPT, Claude or Gemini." />
              <div className="tsx-words">
                <label htmlFor="tsc-custom">Also hide these names</label>
                <div className="tsx-tags">
                  {words.map((w) => (
                    <span key={w} className="tsx-tag">{w}<button type="button" aria-label={`Stop hiding ${w}`} onClick={() => setWords((s) => s.filter((x) => x !== w))}>×</button></span>
                  ))}
                  <input id="tsc-custom" type="text" aria-describedby="tsc-custom-note" value={draft} autoComplete="off" spellCheck={false}
                    placeholder={words.length ? "Add another" : "Type a name, company or town, press Enter"}
                    onChange={(e) => { const v = e.target.value; if (/[,\n]/.test(v)) v.split(/[,\n]/).forEach(addWord); else setDraft(v); }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); addWord(draft); }
                      else if (e.key === "Backspace" && !draft && words.length) setWords((s) => s.slice(0, -1));
                    }}
                    onBlur={() => draft && addWord(draft)} />
                </div>
                <p id="tsc-custom-note" className="tsx-hint">Town names aren't spotted automatically. Type yours here too.</p>
              </div>
            </section>

            <div className="tsx-rail" aria-hidden="true">
              <span className="tsx-count">{swaps}</span>
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>

            <section className="tsx-pane tsx-out">
              <header className="tsx-ph"><h2>Safe to paste</h2></header>
              <TokenView id="tsc-out" label="Scrubbed text, safe to paste into AI" text={result.text} isToken={(p) => p in result.mapping} empty="Your safe version shows up here, with private details swapped for tags like [EMAIL_1]." />
              <div className="tsx-actions">
                <button type="button" className="btn primary" disabled={!result.text} onClick={() => copy("out", result.text)}><CopyIcon />{copied === "out" ? "Copied" : "Copy safe text"}</button>
                {swaps > 0 && <button type="button" className="tsx-link" onClick={() => setMode("restore")}>Got a reply? Put the details back</button>}
                <p className="ui-sr-only" aria-live="polite">{copied === "out" ? "Safe text copied" : ""}</p>
              </div>
            </section>
          </div>

          {items.length > 0 && (
            <section className="tsx-found" aria-labelledby={`${uid}-f-h`}>
              <h3 id={`${uid}-f-h`}>Hiding {hiding} of {items.length}<span>Tap one to keep it in.</span></h3>
              <ul>
                {items.map((it) => {
                  const on = !off.has(it.key);
                  return (
                    <li key={it.key}>
                      <button type="button" role="checkbox" aria-checked={on} className={`tsx-chip t-${tone(it.type)}`} onClick={() => toggle(it.key)}
                        aria-label={`${it.label}: ${it.value}. ${on ? `Hidden as ${it.ph}` : "Kept"}`}>
                        <span className="k">{it.label}</span>
                        <span className="v">{it.value}</span>
                        <span className="p">{on ? it.ph : "kept"}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {text && !items.length && <p className="tsx-none">Nothing private spotted. Add any names above, they can't be found automatically.</p>}
          {text && <p className="tsx-none tsx-review">Automatic detection can miss things. Read the safe version and check the result before you share it.</p>}
        </div>
      ) : (
        <div id={`${uid}-p2`} role="tabpanel" aria-labelledby={`${uid}-t2`}>
          <div className="tsx-swap wb-panel lift">
            <section className="tsx-pane">
              <header className="tsx-ph"><h2>The AI's reply</h2></header>
              <HighlightArea id="tsc-reply" label="Paste the AI's reply" value={reply} onChange={setReply} ranges={replyRanges} placeholder="Paste the answer that contains [NAME_1], [EMAIL_1] and so on." />
              {!swaps && <p className="tsx-warn">Nothing to put back yet. Hide some details in step 1 first, in this same tab.</p>}
            </section>
            <div className="tsx-rail" aria-hidden="true">
              <span className="tsx-count">{restored.restored}</span>
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
            <section className="tsx-pane tsx-out">
              <header className="tsx-ph"><h2>With your details</h2></header>
              <TokenView id="tsc-restored" label="Reply with your details put back" text={reply ? restored.text : ""}
                isToken={() => false} empty="Your details go back in here." />
              <div className="tsx-actions">
                <button type="button" className="btn primary" disabled={!restored.text} onClick={() => copy("rest", restored.text)}><CopyIcon />{copied === "rest" ? "Copied" : "Copy reply"}</button>
                {reply && <span className="tsx-note">{restored.restored} put back{restored.missing.length ? `, ${restored.missing.length} not used in the reply` : ""}</span>}
                <p className="ui-sr-only" aria-live="polite">{copied === "rest" ? "Reply copied" : ""}</p>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
