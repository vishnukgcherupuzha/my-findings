import { Camera, Check, Clapperboard, Code, Eye, FileText, Film, Link as LinkIcon, Play, Scissors, Send, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CLIP, SCORE_KEYS, SECTIONS } from "./data";
import { Briefs, Crew, Kitchen, SceneCode, SortJobs, Tools, Transcript } from "./games.jsx";
import Builder from "./Builder.jsx";
import ClipFrame from "./ClipFrame.jsx";
import { renderScoreCard } from "./shareCard";
import TopicOutro from "../../components/TopicOutro.jsx";
import "../how-ai-thinks/styles.css";
import "./styles.css";

const SLUG = "how-ai-edits-video";
const TITLE = "How Does AI Actually Edit a Video?";
const STORE = "how-ai-edits-video:v1";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- rewards (same as #005) ---------- */
function confetti() {
  if (typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "think-confetti";
  const colors = ["#CBF53D", "#7FB7A4", "#E8B04B", "#C9B6F2", "#F4A3A3", "#9FD0F0"];
  for (let i = 0; i < 44; i++) {
    const s = document.createElement("i");
    s.style.left = `${Math.random() * 100}%`;
    s.style.background = colors[i % colors.length];
    s.style.setProperty("--dx", `${(Math.random() - 0.5) * 200}px`);
    s.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
    s.style.animationDelay = `${Math.random() * 0.25}s`;
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}
function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4);
    });
    setTimeout(() => ctx.close(), 900);
  } catch { /* no audio */ }
}

/* ---------- the big idea (hero + recap) ---------- */
function BigIdea() {
  return (
    <div className="big-idea">
      <div className="bi-col"><span className="label">Traditional editing</span><p>You drive the timeline with a mouse.</p></div>
      <div className="bi-col ai"><span className="label">AI editing</span><p>You write the rules and direct a crew. The AI turns the video into text (a timed transcript, a silence map, a few sample frames), edits that text, then rebuilds the video from code.</p></div>
    </div>
  );
}

/* ---------- recap ---------- */
const JOURNEY = [
  { icon: <Film size={22} />, title: "Raw clip", body: "60 seconds of me, umms and all." },
  { icon: <FileText size={22} />, title: "Transcript", body: "Speech becomes timed text, plus a silence map and 5 frames." },
  { icon: <Scissors size={22} />, title: "Cut plan", body: "A list of start and end times to remove. 60s becomes 35s." },
  { icon: <Code size={22} />, title: "Scenes as code", body: "Titles and captions written like tiny web pages." },
  { icon: <Clapperboard size={22} />, title: "Render", body: "FFmpeg cuts, a renderer draws every frame. One at a time." },
  { icon: <Eye size={22} />, title: "Review", body: "Fresh eyes check stills, captions and loudness, then fix." },
  { icon: <Send size={22} />, title: "Post", body: "With a cover in the same look. Next clip, same rules." },
];
function Journey() {
  const [step, setStep] = useState(JOURNEY.length);
  const running = useRef(false);
  const play = async () => {
    if (running.current) return;
    running.current = true;
    for (let i = 0; i <= JOURNEY.length; i++) { setStep(i); await wait(i === 0 ? 150 : 800); }
    running.current = false;
  };
  return (
    <section className="journey" id="recap">
      <span className="label">The whole journey</span>
      <h2>What just happened to “{CLIP.title}”</h2>
      <ol>
        {JOURNEY.map((j, i) => (
          <li key={j.title} className={i < step ? "on" : ""}>
            <span className="j-icon" aria-hidden="true">{j.icon}</span>
            <div><b>{j.title}</b><div className="j-body">{j.body}</div></div>
          </li>
        ))}
      </ol>
      <button className="btn ghost" onClick={play}><Play size={16} aria-hidden="true" className="ic" /> Replay the journey</button>
      <p className="punch">The AI never watched your video. It read it, edited the words, and rebuilt it from code.</p>
      <BigIdea />
    </section>
  );
}

/* ---------- score ---------- */
const verdict = (p) => (p >= 85 ? "Director. The crew would follow you anywhere" : p >= 60 ? "Showrunner in training" : p >= 35 ? "Promising runner" : "Still dragging clips with a mouse");
function ScoreCard({ answers, onReset }) {
  const total = SCORE_KEYS.length;
  const answered = SCORE_KEYS.filter((k) => k in answers).length;
  const right = SCORE_KEYS.filter((k) => answers[k]).length;
  const p = Math.round((right / total) * 100);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = typeof location !== "undefined" ? `${location.origin}/${SLUG}` : `/${SLUG}`;
  const text = `I scored ${right}/${total} on “How does AI actually edit a video?”. ${verdict(p)}.`;
  const share = async () => {
    setBusy(true);
    try {
      const blob = await renderScoreCard({ verdict: verdict(p), right, total, url: (typeof location !== "undefined" && location.host) || "vshnoooooo.uk" });
      const file = new File([blob], "my-ai-edit-score.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, url });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    } catch { /* cancelled */ } finally { setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ } };
  return (
    <section className="score" id="score">
      {answered < total ? (
        <>
          <span className="label">Your score so far</span>
          <div className="score-big">{right}/{total}</div>
          <p>Answer {total - answered} more question{total - answered === 1 ? "" : "s"} to unlock your result.</p>
        </>
      ) : (
        <>
          <span className="label">Your result</span>
          <div className="score-big"><span>{right}/{total}</span></div>
          <p className="score-verdict">{verdict(p)}</p>
          <div className="row">
            <button className="btn primary big-tap" onClick={share} disabled={busy}>{busy ? "Making card…" : <><Camera size={18} aria-hidden="true" className="ic" /> Share my score card</>}</button>
            <button className="btn ghost big-tap" onClick={copy}>{copied ? <><Check size={18} aria-hidden="true" className="ic" /> Copied</> : <><LinkIcon size={18} aria-hidden="true" className="ic" /> Copy text + link</>}</button>
          </div>
        </>
      )}
      <button className="link reset" onClick={onReset}>Start over</button>
    </section>
  );
}

/* ---------- page ---------- */
const COMPONENTS = [SortJobs, Transcript, SceneCode, Kitchen, Crew, Tools, Briefs, Builder];
const WIDE = new Set(["famous-tools", "build-plugin"]);
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };

export default function HowAiEditsVideo() {
  const [done, setDone] = useState({});
  const [answers, setAnswers] = useState({});
  const [sound, setSound] = useState(true);
  const [run, setRun] = useState(0);
  const ready = useRef(false);

  useEffect(() => {
    const s = load();
    setDone(s.done || {}); setAnswers(s.answers || {}); setSound(s.sound !== false);
    ready.current = true;
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, []);
  useEffect(() => { if (ready.current) localStorage.setItem(STORE, JSON.stringify({ done, answers, sound })); }, [done, answers, sound]);

  const record = (key, ok) => setAnswers((a) => (key in a ? a : { ...a, [key]: ok }));
  const complete = (i) => {
    const id = SECTIONS[i].id;
    if (done[id]) return;
    confetti(); if (sound) chime();
    setDone((d) => ({ ...d, [id]: true }));
    if (id === "build-plugin") return; // let them keep playing with the builder
    const next = SECTIONS.slice(i + 1).find((l) => !done[l.id])?.id || "recap";
    setTimeout(() => document.getElementById(next)?.scrollIntoView({ behavior: "smooth", block: "start" }), 700);
  };
  const reset = () => { setDone({}); setAnswers({}); setRun((r) => r + 1); history.replaceState(null, "", location.pathname); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const count = SECTIONS.filter((l) => done[l.id]).length;
  const nextUp = SECTIONS.find((l) => !done[l.id])?.id;

  return (
    <main className="page think vid">
      <header className="think-head vid-head">
        <div>
          <span className="label">Finding #006 · Learn by playing</span>
          <h1>How does AI <span className="hl">actually</span> edit a video?</h1>
          <p className="muted">The AI never watched your video. Here's what it did instead. Follow one raw clip, <b>“{CLIP.title.replace("Raw clip: ", "")}”</b>, through 8 tiny games.</p>
        </div>
        <ClipFrame pose="talk" t={0} label={`${CLIP.title} · 1:00 · talking head`} className="hero-clip" />
      </header>
      <BigIdea />

      <nav className="progress" aria-label="Steps">
        {SECTIONS.map((l, i) => (
          <a key={l.id} href={`#${l.id}`} className={done[l.id] ? "done" : nextUp === l.id ? "now" : ""} title={l.label} aria-label={`Step ${i + 1}: ${l.label}${done[l.id] ? " (done)" : ""}`}>
            {done[l.id] ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : i + 1}
          </a>
        ))}
        <span className="p-count">{count}/{SECTIONS.length}</span>
        <button className="snd" onClick={() => setSound(!sound)} aria-label={sound ? "Mute sounds" : "Unmute sounds"}>{sound ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}</button>
      </nav>

      {SECTIONS.map((l, i) => {
        const C = COMPONENTS[i];
        return (
          <section key={`${l.id}-${run}`} id={l.id} aria-labelledby={`${l.id}-h`} className={`level ${WIDE.has(l.id) ? "wide" : ""} ${done[l.id] ? "is-done" : ""} ${nextUp === l.id ? "is-next" : ""}`}>
            <div className="lvl-side">
              <div className="lvl-top">
                <span className="lvl-n">{done[l.id] ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : i + 1}</span>
                <h2 id={`${l.id}-h`}><span className="fun">{l.label}</span><span className="tech">{l.title}</span></h2>
                {nextUp === l.id && count > 0 && <span className="up-next">Up next</span>}
              </div>
              <p className="analogy">{l.sub}</p>
              {done[l.id] && (
                <div className="takeaway">
                  <p><b>What just happened?</b> {l.happened}</p>
                </div>
              )}
            </div>
            <div className="lvl-play"><C record={record} onDone={() => complete(i)} /></div>
          </section>
        );
      })}

      <Journey />
      <ScoreCard answers={answers} onReset={reset} />
      <p className="foot">Simplified for fun. The transcript and clip are examples. Tools and commands change; check the official links. Progress is saved only in your browser.</p>
      <TopicOutro slug={SLUG} title={TITLE} />
    </main>
  );
}
