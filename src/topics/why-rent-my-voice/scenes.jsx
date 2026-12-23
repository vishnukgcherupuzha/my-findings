import { AudioLines, Check, CloudOff, Laptop, RotateCcw, Server, Speech, SpellCheck, UserRoundCheck, X } from "lucide-react";
import { useContext } from "react";
import { CloneStage, HomeStage, Mimic, Wave } from "./Stage.jsx";
import VoiceClip from "./VoiceClip.jsx";
import { PRICES, num } from "./prices.js";
import { SceneHeading, useScrollStep, useStory } from "./useStory.js";

const TOTAL = 7;
function Scene({ n, id, title, className = "", children }) {
  return (
    <section id={id} className={`rv-scene ${className}`} aria-labelledby={`${id}-h`}>
      <header className="rv-head"><span className="label">{n} / {TOTAL}</span><h2 id={`${id}-h`}>{title}</h2></header>
      <SceneHeading value={`${id}-h`}>{children}</SceneHeading>
    </section>
  );
}
const Replay = ({ onClick }) => <button type="button" className="rv-replay" aria-describedby={useContext(SceneHeading)} onClick={onClick}><RotateCcw size={16} aria-hidden="true" /> Replay</button>;

/* ---------- 1. The bill ---------- */
export function Bill() {
  const [ref, step] = useStory(0);
  return (
    <Scene n={1} id="bill" title="The bill" className="rv-bill">
      <div className="rv-printer" ref={ref} data-step={step}>
        <div className="rv-slip">
          <div className="rv-receipt">
            <p className="rv-r-head">VOICE RENTAL</p>
            <p className="rv-r-big">One voice.<br />Mine.</p>
            <p className="rv-r-row">Monthly.</p>
            <svg viewBox="0 0 220 44" aria-hidden="true"><Wave w={220} h={44} /></svg>
            <p className="rv-r-foot">See you next month!</p>
          </div>
        </div>
      </div>
      <div className="rv-text">
        <p>I use ElevenLabs to make voiceovers that sound like me. It's good at it. Then I looked at the bill and had a silly thought.</p>
        <p className="rv-punch">Why am I renting my own voice?</p>
        <VoiceClip id="rented-hello" />
      </div>
    </Scene>
  );
}

/* ---------- 2. Meet the two voices ---------- */
export function TwoVoices() {
  return (
    <Scene n={2} id="voices" title="Meet the two voices">
      <p className="rv-lede">Same sentence, two voices. Both are AI copies of me. No trick and no test. Just listen.</p>
      <div className="rv-duo">
        <div className="rv-half is-rented">
          <Server size={88} strokeWidth={1.1} aria-hidden="true" />
          <p><b>The rented voice:</b> made by ElevenLabs, on its computers.</p>
          <VoiceClip id="rented-same" />
        </div>
        <div className="rv-half is-home">
          <Laptop size={88} strokeWidth={1.1} aria-hidden="true" />
          <p><b>The home voice:</b> made on my Mac.</p>
          <VoiceClip id="home-same" />
        </div>
      </div>
    </Scene>
  );
}

/* ---------- 3. How cloning works ---------- */
export function Cloning() {
  const [ref, step] = useScrollStep();
  const steps = [
    ["It hears me", <p key="p">First, a short recording of me talking.</p>],
    ["It picks up how I sound", <p key="p">Not what I say. How I say it: my tone, rhythm, accent and pronunciation.</p>],
    ["I type something new", <p key="p">A sentence I've never said out loud.<span className="rv-sr"> Penguins would make terrible postmen.</span></p>],
    ["Out comes “me”", <div key="p"><p>New sound, shaped by those same traits.</p><VoiceClip id="rented-how" /></div>],
  ];
  return (
    <Scene n={3} id="cloning" title="How cloning works">
      <div className="rv-scrolly">
        <div className="rv-pin"><CloneStage step={step} /></div>
        <ol className="rv-steps" ref={ref}>
          {steps.map(([title, body], i) => (
            <li key={title}>
              <CloneStage step={i} className="rv-still" />
              <h3>{title}</h3>
              {body}
            </li>
          ))}
        </ol>
      </div>

      <div className="rv-surprise">
        <span className="label">The surprise</span>
        <h3>It never trained on me.</h3>
        <Mimic />
        <div className="rv-surprise-text">
          <p>Picture a mimicry artist who has practised for years. He hears you for a minute, then does you. You didn't teach him to speak.</p>
          <p>An instant clone is like that. The AI already knows how to talk. My recording guides it, every time.</p>
        </div>
      </div>

      <aside className="rv-aside">
        <h3>Side note: the other kind</h3>
        <p>A professional clone does train. ElevenLabs fine-tunes its model on your voice. It asks for at least 30 minutes of audio, and training usually takes 3 to 6 hours.</p>
        <p>ElevenLabs keeps its models private, so this shows what its guides say, not what's inside.</p>
      </aside>
    </Scene>
  );
}

/* ---------- 4. At home ---------- */
export function AtHome() {
  const [ref, step, replay] = useStory(2, 2000);
  return (
    <Scene n={4} id="at-home" title="So I tried it at home" className="rv-athome">
      <div className="rv-text">
        <p>Same idea, but it all happens inside my Mac. Qwen3-TTS, an open model, copies a voice from a short sample. No training needed.</p>
        <ol className="rv-three">
          {["Speech becomes codes.", "It predicts the next codes in my voice.", "Codes become sound."].map((s, i) => <li key={s} className={i <= step ? "on" : undefined}>{s}</li>)}
        </ol>
      </div>
      <div className="rv-machine" ref={ref}>
        <div className="rv-mac">
          <div className="rv-screen"><HomeStage step={step} /></div>
        </div>
        <p className="rv-cloud"><CloudOff size={22} aria-hidden="true" /> Nothing sent out</p>
        <Replay onClick={replay} />
      </div>
      <div className="rv-athome-foot">
        <VoiceClip id="home-hello" />
        <p className="rv-note"><b>Confession:</b> my British accent is borrowed. A free AI voice supplied it, then my Mac made it sound like me.</p>
      </div>
    </Scene>
  );
}

/* ---------- 5. AI checking AI ---------- */
// [step it is judged at, passed]. Take 1 trips on the accent, take 2 passes everything.
const TAKES = [[[0, true], [1, false]], [[3, true], [4, true], [5, true]]];
export function Checking() {
  const [ref, step, replay] = useStory(5, 750);
  const listeners = [["Words", SpellCheck], ["Accent", Speech], ["Same voice", UserRoundCheck]];
  return (
    <Scene n={5} id="checking" title="AI checking AI">
      <p className="rv-lede">The home voice sometimes fluffs a line. So other AI models listen to each take.</p>
      <div className="rv-judges" ref={ref} aria-hidden="true">
        <div className="rv-lane rv-listeners">{listeners.map(([name, I]) => <div key={name}><span><I size={30} strokeWidth={1.6} /></span><b>{name}</b></div>)}</div>
        {TAKES.map((marks, t) => {
          const at = marks.findLastIndex(([s]) => step >= s);
          return (
            <div key={t} className={`rv-lane rv-take ${at < 0 ? "is-off" : ""} ${at >= 0 && !marks[at][1] ? "is-out" : ""}`}>
              <i className="rv-token" style={{ "--at": Math.max(at, 0) }}><AudioLines size={26} /></i>
              {listeners.map(([name], i) => <span key={name} className="rv-cell">{i <= at && (marks[i][1] ? <Check className="yes" size={26} strokeWidth={3} /> : <X className="nope" size={26} strokeWidth={3} />)}</span>)}
            </div>
          );
        })}
      </div>
      <Replay onClick={replay} />
      <div className="rv-split">
        <p className="rv-lede">Are the words right? Is the accent right? Is it still the same voice?</p>
        <p className="rv-punch">If one says no, it tries again. Nobody sighs.</p>
      </div>
    </Scene>
  );
}

/* ---------- 6. The honest bill ---------- */
export function HonestBill() {
  const { plans, creditsPerMinute, checked, home } = PRICES;
  return (
    <Scene n={6} id="honest-bill" title="The honest bill">
      <div className="rv-bills">
        <div className="rv-slip is-rented">
          <div className="rv-receipt">
            <h3 className="rv-r-head">ElevenLabs, a month</h3>
            {plans.map((p) => <p key={p.name} className="rv-r-plan"><span>{p.name}</span> <b>${p.usd}</b><small>{num(p.credits)} credits</small></p>)}
            <p className="rv-r-foot">About {num(creditsPerMinute)} credits a minute.<br />Checked {checked}.</p>
          </div>
        </div>
        <div className="rv-slip is-home">
          <div className="rv-receipt">
            <h3 className="rv-r-head">Home</h3>
            <p className="rv-r-plan"><b>${home.usd}</b> <span>a month</span></p>
            <p className="rv-r-row">About {home.diskGB} GB of disk.</p>
            <p className="rv-r-row">A good computer.</p>
            <p className="rv-r-row">Setup time.</p>
          </div>
        </div>
      </div>
      <div className="rv-split rv-verdict">
        <p className="is-home">Home gives me unlimited retakes, and my voice stays on my Mac.</p>
        <p className="is-rented">Pay if you have no capable computer, no patience, or want it easy.</p>
      </div>
      <p className="rv-limit"><b>One limit:</b> at home, only English works well. The open model I tried for Malayalam didn't sound natural.</p>
    </Scene>
  );
}

/* ---------- 7. The last word ---------- */
const SOURCES = [
  ["ElevenLabs, how cloning works", "https://elevenlabs.io/docs/eleven-api/concepts/voice-cloning"],
  ["ElevenLabs, professional cloning", "https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning/professional-voice-cloning"],
  ["ElevenLabs pricing", "https://elevenlabs.io/pricing"],
  ["Qwen3-TTS paper", "https://arxiv.org/abs/2601.15621"],
  ["Qwen3-TTS language list", "https://github.com/QwenLM/Qwen3-TTS"],
];
export function LastWord() {
  return (
    <Scene n={7} id="last-word" title="The last word">
      <p className="rv-punch rv-final">So, rent or own? Both are fair. Just know what you're paying for.</p>
      <div className="rv-split">
        <VoiceClip id="home-end" />
        <p className="rv-rule"><b>One rule:</b> only clone your own voice, or get clear permission first.</p>
      </div>
      <div className="rv-sources">
        <h3>Sources</h3>
        <ul>{SOURCES.map(([l, u]) => <li key={u}><a href={u} target="_blank" rel="noreferrer">{l}</a></li>)}</ul>
      </div>
    </Scene>
  );
}
