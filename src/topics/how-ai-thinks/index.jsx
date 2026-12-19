import { useMemo, useState } from "react";
import { ATTN, ATTN_SENTENCE, CHAIN, COMMON, EQUATIONS, HALLUC, LEVELS, NEXT_ROUNDS, TEMP_LOGITS, TEMP_PROMPT, WORDS } from "./data";
import TopicOutro from "../../components/TopicOutro.jsx";
import "./styles.css";

const SLUG = "how-ai-thinks";
const TITLE = "How Does AI Actually Think?";
const pct = (p) => (p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

function Bars({ options, highlight }) {
  const max = Math.max(...options.map((o) => o[1]));
  return (
    <div className="bars">
      {options.map(([w, p]) => (
        <div key={w} className={`bar ${highlight === w ? "me" : ""}`}>
          <span className="bar-w">{w}</span>
          <span className="bar-track"><i style={{ width: `${Math.max(1.5, (p / max) * 100)}%` }} /></span>
          <span className="bar-p">{pct(p)}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- Level 1: next word ---------- */
function NextWord({ onDone }) {
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState(null);
  const [hits, setHits] = useState(0);
  const r = NEXT_ROUNDS[round];
  const top = r.options[0][0];
  const choose = (w) => { if (pick) return; setPick(w); if (w === top) setHits((h) => h + 1); };
  const next = () => {
    if (round + 1 < NEXT_ROUNDS.length) { setRound(round + 1); setPick(null); } else onDone();
  };
  return (
    <>
      <p className="ask">You are the AI. Finish the sentence.</p>
      <div className="sentence">{r.prompt} <span className="blank">{pick || "____"}</span></div>
      {!pick ? (
        <div className="chips">{[...r.options].sort((a, b) => a[0].localeCompare(b[0])).map(([w]) => <button key={w} onClick={() => choose(w)}>{w}</button>)}</div>
      ) : (
        <>
          <p className="verdict-line">{pick === top ? "🎯 Same pick as the AI!" : `The AI would say "${top}".`} Here's what it "sees":</p>
          <Bars options={r.options} highlight={pick} />
          <button className="btn primary go" onClick={next}>{round + 1 < NEXT_ROUNDS.length ? "Next sentence →" : `Done (${hits}/${NEXT_ROUNDS.length} matched)`}</button>
        </>
      )}
    </>
  );
}

/* ---------- Level 2: tokens ---------- */
function tokenize(text) {
  const out = [];
  for (const m of text.matchAll(/\s*[A-Za-z]+|\s*\d|\s*[^\sA-Za-z\d]/g)) {
    const raw = m[0], word = raw.trim();
    if (COMMON.has(word.toLowerCase()) || word.length <= 3 || !/[A-Za-z]/.test(word)) { out.push(raw); continue; }
    const lead = raw.slice(0, raw.length - word.length);
    let i = 0, first = true;
    while (i < word.length) {
      const n = word.length - i <= 4 ? word.length - i : (i + word.length) % 2 ? 3 : 4;
      out.push((first ? lead : "") + word.slice(i, i + n)); i += n; first = false;
    }
  }
  return out;
}
const tokId = (t) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 50000; return h; };
function Tokens({ onDone }) {
  const [text, setText] = useState("Hello, my name is Vishnu");
  const [ids, setIds] = useState(false);
  const [tried, setTried] = useState(false);
  const toks = useMemo(() => tokenize(text), [text]);
  const straw = text.trim().toLowerCase() === "strawberry";
  return (
    <>
      <p className="ask">Type anything. Watch the AI chop it up.</p>
      <input className="tok-in" value={text} maxLength={80} onChange={(e) => { setText(e.target.value); setTried(true); }} />
      <div className="toks">
        {toks.map((t, i) => <span key={i} className={`tok c${tokId(t) % 6}`}>{ids ? tokId(t) : t.replace(/ /g, "·")}</span>)}
      </div>
      <div className="row">
        <span className="muted">{text.length} letters → <b>{toks.length} tokens</b></span>
        <button className="link" onClick={() => setIds(!ids)}>{ids ? "Show text" : "Show what AI actually sees"}</button>
        <button className="link" onClick={() => { setText("strawberry"); setTried(true); }}>Try "strawberry" 🍓</button>
      </div>
      {straw && <p className="callout">The AI sees <b>{tokenize("strawberry").map((t) => `[${t}]`).join(" ")}</b>, not 10 letters. Ask it "how many r's?" and it has to guess. That's why AIs famously got this wrong.</p>}
      {tried && <button className="btn primary go" onClick={onDone}>Got it →</button>}
    </>
  );
}

/* ---------- Level 3: meaning map ---------- */
function MeaningMap({ onDone }) {
  const [eq, setEq] = useState(0);
  const [step, setStep] = useState(0);
  const [solved, setSolved] = useState(0);
  const e = EQUATIONS[eq];
  const A = WORDS[e.a], M = WORDS[e.minus], P = WORDS[e.plus];
  const mid = [A[0] - M[0] + 18, A[1] - M[1] + 50]; // shown as "somewhere abstract"
  const end = [A[0] - M[0] + P[0], A[1] - M[1] + P[1]];
  const pts = [A, mid, end];
  const cur = pts[Math.min(step, 2)];
  const lit = new Set([e.a, step >= 1 && e.minus, step >= 2 && e.plus, step >= 3 && e.answer].filter(Boolean));
  const advance = () => {
    if (step < 3) { const s = step + 1; setStep(s); if (s === 3) setSolved((n) => n + 1); }
    else { setEq((eq + 1) % EQUATIONS.length); setStep(0); }
  };
  const label = ["Start at", `Subtract "${e.minus}"`, `Add "${e.plus}"`, "Land on"][step];
  return (
    <>
      <p className="ask">Do maths with meanings. Press the button and watch.</p>
      <div className="eq">
        <b>{e.a}</b> − <b className={step >= 1 ? "on" : ""}>{e.minus}</b> + <b className={step >= 2 ? "on" : ""}>{e.plus}</b> = <b className={`ans ${step >= 3 ? "on" : ""}`}>{step >= 3 ? e.answer : "?"}</b>
      </div>
      <svg className="map" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
        {Object.entries(WORDS).map(([w, [x, y]]) => (
          <g key={w} className={lit.has(w) ? "lit" : ""}>
            <circle cx={x} cy={y} r={lit.has(w) ? 2.2 : 1.4} />
            <text x={x} y={y - 3.2} textAnchor="middle">{w}</text>
          </g>
        ))}
        {step >= 1 && <line className="path" x1={A[0]} y1={A[1]} x2={mid[0]} y2={mid[1]} />}
        {step >= 2 && <line className="path" x1={mid[0]} y1={mid[1]} x2={end[0]} y2={end[1]} />}
        <circle className="cursor" cx={cur[0]} cy={cur[1]} r="3.2" />
      </svg>
      <div className="row">
        <button className="btn primary" onClick={advance}>{step < 3 ? `${label} →` : "Try another equation ↻"}</button>
        {solved >= 1 && <button className="btn ghost" onClick={onDone}>I see it →</button>}
      </div>
    </>
  );
}

/* ---------- Level 4: attention ---------- */
function Attention({ onDone }) {
  const [end, setEnd] = useState("big");
  const [on, setOn] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const w = ATTN[end];
  const who = end === "big" ? "trophy" : "suitcase";
  return (
    <>
      <p className="ask">What does <b>"it"</b> mean? Tap it, then flip the last word.</p>
      <div className="attn">
        {ATTN_SENTENCE.map((t, i) => {
          const a = on ? w[t] || 0 : 0;
          return t === "it" ? (
            <button key={i} className={`word it ${on ? "on" : ""}`} onClick={() => setOn(true)}>it</button>
          ) : (
            <span key={i} className="word" style={{ "--a": a }}>{t}{on && a > 0.05 && <sup>{pct(a)}</sup>}</span>
          );
        })}
        <span className="flip">
          {["big", "small"].map((x) => <button key={x} className={end === x ? "on" : ""} onClick={() => { setEnd(x); if (on && x !== end) setFlipped(true); }}>{x}</button>)}
        </span>.
      </div>
      {on && <p className="verdict-line">"it" is paying <b>{pct(w[who])}</b> of its attention to <b>{who}</b>.{!flipped && " Now flip big ↔ small."}</p>}
      {flipped && <><p className="callout">One word changed and the spotlight jumped. Every token does this with every other token, in dozens of layers.</p><button className="btn primary go" onClick={onDone}>Mind blown →</button></>}
    </>
  );
}

/* ---------- Level 5: temperature ---------- */
function Temperature({ onDone }) {
  const [t, setT] = useState(0.7);
  const [samples, setSamples] = useState([]);
  const probs = useMemo(() => {
    const T = Math.max(t, 0.05);
    const ex = TEMP_LOGITS.map(([w, l]) => [w, Math.exp(l / T)]);
    const s = ex.reduce((a, b) => a + b[1], 0);
    return ex.map(([w, e]) => [w, e / s]);
  }, [t]);
  const sample = () => {
    const out = [];
    for (let k = 0; k < 5; k++) {
      let r = Math.random(), w = probs[0][0];
      for (const [x, p] of probs) { r -= p; if (r <= 0) { w = x; break; } }
      out.push(t < 0.08 ? probs[0][0] : w);
    }
    setSamples(out);
  };
  const mood = t < 0.3 ? "🤖 Robotic" : t < 1 ? "🙂 Natural" : t < 1.5 ? "🎨 Creative" : "🤪 Chaos";
  return (
    <>
      <p className="ask">Drag the knob, then hit generate.</p>
      <div className="temp-row">
        <span>🧊</span>
        <input type="range" min="0" max="2" step="0.05" value={t} onChange={(e) => setT(+e.target.value)} />
        <span>🔥</span>
        <b className="mood">{mood} · {t.toFixed(2)}</b>
      </div>
      <Bars options={probs} />
      <button className="btn primary" onClick={sample}>Generate 5 stories ✨</button>
      {samples.length > 0 && (
        <ul className="samples">{samples.map((w, i) => <li key={i}>{TEMP_PROMPT} <b>{w}</b>…</li>)}</ul>
      )}
      {samples.length > 0 && <button className="btn ghost go" onClick={onDone}>Next →</button>}
    </>
  );
}

/* ---------- Level 6: hallucination ---------- */
function Halluc({ onDone }) {
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState(null);
  const [score, setScore] = useState(0);
  const h = HALLUC[i];
  const answer = (fake) => { if (guess !== null) return; setGuess(fake); if (fake === h.fake) setScore((s) => s + 1); };
  const next = () => { if (i + 1 < HALLUC.length) { setI(i + 1); setGuess(null); } else onDone(); };
  return (
    <>
      <p className="ask">Real fact or made up? The AI sounds equally sure either way.</p>
      <div className="chat">
        <div className="msg user">{h.q}</div>
        <div className="msg bot">{h.a}<span className="conf">confidence: very high ✅</span></div>
      </div>
      {guess === null ? (
        <div className="row"><button className="btn ghost" onClick={() => answer(false)}>✅ Real</button><button className="btn ghost" onClick={() => answer(true)}>🎭 Made up</button></div>
      ) : (
        <>
          <p className="callout">{guess === h.fake ? "Correct! " : "Fooled you! "}{h.why}</p>
          <button className="btn primary go" onClick={next}>{i + 1 < HALLUC.length ? "Next question →" : `Finish (${score}/${HALLUC.length})`}</button>
        </>
      )}
    </>
  );
}

/* ---------- Finale ---------- */
function Finale() {
  const [words, setWords] = useState([]);
  const last = words[words.length - 1];
  const done = last && /\.$/.test(last);
  const opts = done ? [] : CHAIN[last || "START"] || [];
  return (
    <section className="finale">
      <span className="label">Final boss</span>
      <h2>Now think like an AI.</h2>
      <p className="ask">Build a sentence one token at a time. Pick the safe bet or go rogue.</p>
      <div className="sentence big">{words.join(" ") || "…"}{!done && <span className="caret" />}</div>
      {!done ? <Bars options={opts} /> : null}
      <div className="chips">
        {opts.map(([w]) => <button key={w} onClick={() => setWords([...words, w])}>{w}</button>)}
      </div>
      {done && (
        <div className="win">
          <div className="win-big">🧠 You just thought like GPT.</div>
          <p>Tokens in, a map of meaning, attention, probabilities, a dash of randomness, one word at a time. That's it. Billions of times a day.</p>
          <button className="link" onClick={() => setWords([])}>Write another ↻</button>
        </div>
      )}
    </section>
  );
}

const COMPONENTS = [NextWord, Tokens, MeaningMap, Attention, Temperature, Halluc];

export default function HowAiThinks() {
  const [done, setDone] = useState([]);
  const [open, setOpen] = useState(0);
  const finish = (i) => {
    setDone((d) => (d.includes(i) ? d : [...d, i]));
    setOpen(i + 1);
    setTimeout(() => document.getElementById(`lvl-${i + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const all = done.length === LEVELS.length;
  return (
    <main className="page think">
      <header className="think-head">
        <span className="label">Finding #005 · Learn by playing</span>
        <h1>How does AI <span className="hl">actually</span> think?</h1>
        <p className="muted">No essays. Six tiny games. Play them and you'll know.</p>
        <div className="progress">
          {LEVELS.map((l, i) => <i key={l.id} className={done.includes(i) ? "done" : open === i ? "now" : ""} title={l.name} />)}
          <span>{done.length}/{LEVELS.length} unlocked</span>
        </div>
      </header>

      {LEVELS.map((l, i) => {
        const C = COMPONENTS[i];
        const locked = i > done.length;
        return (
          <section key={l.id} id={`lvl-${i}`} className={`level ${locked ? "locked" : ""} ${done.includes(i) ? "is-done" : ""}`}>
            <div className="lvl-top">
              <span className="lvl-n">{done.includes(i) ? "✓" : i + 1}</span>
              <h2>{l.name}</h2>
              {done.includes(i) && open !== i && <button className="link" onClick={() => setOpen(i)}>Replay</button>}
            </div>
            {locked ? <p className="muted">🔒 Finish level {i} to unlock.</p>
              : open === i ? <C onDone={() => finish(i)} />
              : <p className="lesson">💡 {l.lesson}</p>}
            {open === i && done.includes(i) && <p className="lesson">💡 {l.lesson}</p>}
          </section>
        );
      })}

      {all && <Finale />}
      <p className="foot">Numbers are simplified illustrations of how large language models behave, not outputs from a real model.</p>
      <TopicOutro slug={SLUG} title={TITLE} />
    </main>
  );
}
