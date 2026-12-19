import LucideIcon from "./LucideIcon.jsx";
import { useEffect, useRef, useState } from "react";
import { TOPICS } from "../topics/index.js";
import { PROFILE } from "../profile.js";
import { SECTIONS } from "../sections.js";
import Icon from "../components/Icon.jsx";
import { Line } from "../components/Line.jsx";

function useTypewriter(words, speed = 70, hold = 1600) {
  const [i, setI] = useState(0);
  const [text, setText] = useState("");
  const [del, setDel] = useState(false);
  useEffect(() => {
    const w = words[i % words.length];
    const t = setTimeout(() => {
      if (!del && text === w) { setDel(true); return; }
      if (del && text === "") { setDel(false); setI((n) => n + 1); return; }
      setText(del ? w.slice(0, text.length - 1) : w.slice(0, text.length + 1));
    }, !del && text === w ? hold : del ? speed / 2 : speed);
    return () => clearTimeout(t);
  }, [text, del, i, words, speed, hold]);
  return text;
}

function Spotlight() {
  const ref = useRef(null);
  useEffect(() => {
    const move = (e) => {
      ref.current?.style.setProperty("--mx", `${e.clientX}px`);
      ref.current?.style.setProperty("--my", `${e.clientY}px`);
    };
    addEventListener("pointermove", move);
    return () => removeEventListener("pointermove", move);
  }, []);
  return <div ref={ref} className="spotlight" aria-hidden="true" />;
}

function TiltCard({ children, to }) {
  const ref = useRef(null);
  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
    ref.current.style.setProperty("--gx", `${(x + 0.5) * 100}%`);
    ref.current.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
  };
  return (
    <a ref={ref} href={to} className="finding" onMouseMove={onMove} onMouseLeave={() => (ref.current.style.transform = "")}>
      {children}
    </a>
  );
}

const MARQUEE = ["AI", "Data", "Jobs", "Future", "Tech", "Culture", "Science", "Money", "Weird Questions", "Heatmaps", "Experiments"];

export default function Home() {
  const role = useTypewriter(PROFILE.roles);
  const yt = PROFILE.socials.find((s) => s.name === "YouTube");
  return (
    <main className="landing">
      <div className="dotgrid" aria-hidden="true" />
      <Spotlight />
      <div className="grain" aria-hidden="true" />

      <section className="hero">
        <div className="hero-left">
          <div className="chip"><i className="dot" /> Findings live now · Articles & tools coming</div>
          <h1 className="hero-title">
            <span className="hi">Hey, I'm</span>
            <span className="name">{PROFILE.name}<b>.</b></span>
          </h1>
          <p className="role"><span className="mono">&gt;</span> {role}<span className="caret" /></p>
          <p className="lede">I dig into <span className="it">weird</span> questions, crunch the data, and turn the answers into things you can <span className="hl">play with</span>. <strong>My Findings</strong> is my playground: part research, part entertainment, all curiosity.</p>
          <div className="cta">
            <a href="#findings" className="btn primary" onClick={(e) => { e.preventDefault(); document.getElementById("findings").scrollIntoView({ behavior: "smooth" }); }}>Explore findings <Line name="down" size={18} /></a>
            <a href={yt.url} target="_blank" rel="noreferrer" className="btn ghost"><Icon name="YouTube" size={18} /> Watch on YouTube</a>
          </div>
        </div>

        <div className="orbit" aria-hidden="true">
          <div className="ring r1"><b><Line name="bot" size={22} /></b></div>
          <div className="ring r2"><b><Line name="chart" size={22} /></b></div>
          <div className="ring r3"><b><Line name="telescope" size={22} /></b></div>
          <div className="core">
            <span className="core-num">{String(TOPICS.length).padStart(2, "0")}</span>
            <span className="core-lbl">findings</span>
          </div>
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="track">{[...MARQUEE, ...MARQUEE].map((m, i) => <span key={i}>{m} <i /></span>)}</div>
      </div>

      <section className="section pillars-sec" aria-labelledby="pillars-h">
        <header className="sec-head">
          <span className="label">00 · What's here</span>
          <h2 id="pillars-h">One site, <span className="it">three</span> ways to learn</h2>
        </header>
        <div className="pillars">
          {SECTIONS.map((x, i) => (
            <a key={x.id} href={x.href} className={`pillar ${x.status}`}>
              <div className="p-top">
                <span className="p-emoji"><LucideIcon name={x.icon} size={26} /></span>
                <span className={`p-status ${x.status}`}>{x.status === "live" ? `● Live · ${TOPICS.length}` : x.eta}</span>
              </div>
              <span className="label">Step {i + 1}</span>
              <h3>{x.name}</h3>
              <p><b>{x.tagline}</b> {x.blurb}</p>
              <span className="p-go">{x.status === "live" ? "Play now ↓" : "See what's coming →"}</span>
            </a>
          ))}
        </div>
      </section>

      <section id="findings" className="section">
        <header className="sec-head">
          <span className="label">01 · The lab</span>
          <h2>Latest <span className="it">findings</span></h2>
        </header>
        <div className="findings">
          {TOPICS.map((t, i) => (
            <TiltCard key={t.slug} to={`/${t.slug}`}>
              <div className="f-top">
                <span className="label">#{String(TOPICS.length - i).padStart(3, "0")}</span>
                <span className="label">{t.date}</span>
              </div>
              {t.preview && <div className="f-preview">{t.preview.map((c, k) => <i key={k} style={{ background: c }} />)}</div>}
              <h3>{t.title}</h3>
              <p>{t.summary}</p>
              <div className="f-foot">
                <div className="tags">{t.tags.map((g) => <span key={g}>{g}</span>)}</div>
                <span className="arrow"><Line name="arrow" size={18} /></span>
              </div>
            </TiltCard>
          ))}
          <div className="finding soon">
            <span className="label">#{String(TOPICS.length + 1).padStart(3, "0")}</span>
            <h3>Next topic loading<span className="dots"><i>.</i><i>.</i><i>.</i></span></h3>
            <p>Something new is cooking. Follow along so you don't miss it.</p>
          </div>
        </div>
      </section>

      <section className="section about">
        <header className="sec-head">
          <span className="label">02 · Who's behind this</span>
          <h2>About <span className="it">me</span></h2>
        </header>
        <div className="about-grid">
          <div className="about-card big">
            <p>I'm <strong>{PROFILE.name}</strong>, a <span className="hl">software developer</span> by day and a content creator the rest of the time. I love taking a big question, researching it properly, and turning the answer into something visual and fun.</p>
            <p className="muted">This site is purely for fun and entertainment. The numbers come from real research mixed with my own estimates, so enjoy them, question them, and come argue with me in the comments.</p>
          </div>
          <div className="about-card stat dark"><Line name="code" size={40} /><span>writes code</span></div>
          <div className="about-card stat lime"><Line name="play" size={40} /><span>makes reels</span></div>
          <div className="about-card stat"><Line name="spark" size={40} /><span>asks questions</span></div>
        </div>
      </section>

      <section className="section">
        <header className="sec-head">
          <span className="label">03 · Say hi</span>
          <h2>Follow the <span className="it">journey</span></h2>
        </header>
        <div className="socials">
          {PROFILE.socials.map((s) => (
            <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="social">
              <Icon name={s.name} size={26} />
              <div><b>{s.name}</b><span>{s.handle}</span></div>
              <span className="arrow"><Line name="arrow" size={16} /></span>
            </a>
          ))}
        </div>
      </section>

    </main>
  );
}
