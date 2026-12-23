import { Pause, Play } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import ready from "./clips.json";
import { CLIPS } from "./transcripts.js";
import { SceneHeading } from "./useStory.js";

const NAMES = { rented: "The rented voice", home: "The home voice" };
const FLAT = Array(48).fill(0);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
let current = null; // the one clip that may be playing

export const sentences = (text) => (text.match(/[^.?!]+[.?!]*/g) ?? []).map((p) => p.trim());
/** Index of the sentence being said at `t`: from its start times, or guessed from each sentence's share of the letters. */
function sentenceAt(parts, t, seconds, starts) {
  if (starts) return Math.max(0, starts.findLastIndex((s) => s <= t));
  let left = (t / seconds) * parts.join("").length;
  const i = parts.findIndex((p) => (left -= p.length) < 0);
  return i < 0 ? parts.length - 1 : i;
}

/** One recorded clip. It has no file until scripts/prep-voice-clips.mjs adds it to clips.json. */
export default function VoiceClip({ id }) {
  const { voice, lang, text, starts } = CLIPS[id];
  const clip = ready[id];
  const heading = useContext(SceneHeading);
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => { audio.current?.pause(); }, []);
  useEffect(() => {
    if (!playing) return;
    let raf = requestAnimationFrame(function tick() { setT(audio.current?.currentTime ?? 0); raf = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const fail = (a) => {
    if (audio.current !== a) return;
    audio.current = null; // the next press starts afresh
    if (current === a) current = null; // or the next press would "stop" it and look paused
    setPlaying(false); setT(0); setFailed(true);
  };
  const toggle = () => {
    if (playing) return audio.current?.pause();
    setFailed(false);
    let a = audio.current;
    if (!a) {
      a = audio.current = new Audio(`/findings/007/${id}.mp3?v=${clip.v}`); // nothing is downloaded before this press
      a.onplay = () => { // also fires for media keys and headsets
        if (current !== a) current?.pause();
        current = a;
        setPlaying(true);
      };
      a.onpause = () => setPlaying(false);
      a.onended = () => { setPlaying(false); setT(0); };
      a.onerror = () => fail(a);
    }
    a.play().catch((e) => { if (e.name !== "AbortError") fail(a); }); // AbortError: paused before it began
  };

  const peaks = clip?.peaks ?? FLAT;
  const parts = sentences(text);
  const now = playing || t > 0 ? sentenceAt(parts, t, clip.seconds, starts) : -1;
  return (
    <div className={`rv-clip is-${voice}`} data-clip={id}>
      <p className="rv-clip-top"><b>{NAMES[voice]}</b> <span className="rv-ai">AI version of my voice</span></p>
      <div className={`rv-play ${clip ? "" : "is-waiting"}`}>
        {clip && (
          <button type="button" onClick={toggle} aria-describedby={heading} aria-label={`${playing ? "Pause" : "Play"} ${NAMES[voice].toLowerCase()}`}>
            {playing ? <Pause size={24} fill="currentColor" aria-hidden="true" /> : <Play size={24} fill="currentColor" aria-hidden="true" />}
          </button>
        )}
        <span className="rv-bars" aria-hidden="true">
          {peaks.map((p, i) => <i key={i} className={clip && t > 0 && i / peaks.length <= t / clip.seconds ? "on" : undefined} style={{ height: `${Math.max(6, p * 100)}%` }} />)}
        </span>
        <span className="rv-time">{clip ? clock(t > 0 ? t : Math.round(clip.seconds)) : "Audio coming"}</span>
      </div>
      {/* Every sentence shares one spot, so the longest sets the height and the page never moves. The first waits there, dimmed. */}
      {clip && text && <p className="rv-caption" lang={lang} aria-hidden="true">{parts.map((p, i) => <span key={i} className={i === now ? "on" : now < 0 && i === 0 ? "next" : undefined}>{p}</span>)}</p>}
      {clip && <p className="rv-fail" role="status">{failed && "Couldn't play. Try again."}</p>}
      {text && <details><summary aria-describedby={heading}>Read the words</summary><p lang={lang}>{text}</p></details>}
    </div>
  );
}
