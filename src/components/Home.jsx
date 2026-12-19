import LucideIcon from "./LucideIcon.jsx";
import { useEffect, useRef, useState } from "react";
import { TOPICS } from "../topics/index.js";
import { PROFILE } from "../profile.js";
import { TOOLS } from "../tools.js";
import { FindingCard } from "./FindingCards.jsx";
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

const ROW = 4;

/** A home row: heading, up to ROW cards, and a "More" link only when there are more than ROW items. Hidden when empty. */
function Row({ id, label, title, total, more, moreLabel, children }) {
  if (!total) return null;
  return (
    <section id={id} className="section row-sec">
      <header className="sec-head row-head">
        <div>
          <span className="label">{label}</span>
          <h2>{title}</h2>
        </div>
        {total > ROW && <a href={more} className="btn ghost more">{moreLabel} <Line name="arrow" size={16} /></a>}
      </header>
      <div className="row-grid">{children}</div>
    </section>
  );
}

const MARQUEE = ["AI", "Data", "Jobs", "Future", "Tech", "Culture", "Science", "Money", "Weird Questions", "Heatmaps", "Experiments"];

/** @param {{ articles?: { id: string, title: string, description: string, date: any }[] }} props */
export default function Home({ articles = [] }) {
  const role = useTypewriter(PROFILE.roles);
  const yt = PROFILE.socials.find((s) => s.name === "YouTube");
  return (
    <main className="landing">
      <div className="dotgrid" aria-hidden="true" />
      <Spotlight />
      <div className="grain" aria-hidden="true" />

      <section className="hero">
        <div className="hero-left">
          <div className="chip"><i className="dot" /> Free tools, articles & findings</div>
          <h1 className="hero-title">
            <span className="hi">Hey, I'm</span>
            <span className="name">{PROFILE.name}<b>.</b></span>
          </h1>
          <p className="role"><span className="mono">&gt;</span> {role}<span className="caret" /></p>
          <p className="lede">I dig into <span className="it">weird</span> questions, crunch the data, and turn the answers into things you can <span className="hl">play with</span>. Here you\x27ll find <strong>free tools</strong>, plain-English <strong>articles</strong> and interactive <strong>findings</strong>: part research, part entertainment, all curiosity.</p>
          <div className="cta">
            <a href="/tools" className="btn primary">Try the tools <Line name="arrow" size={18} /></a>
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

      <Row id="tools" label="01 · Tools" title={<>Free <span className="it">tools</span></>} total={TOOLS.length} more="/tools" moreLabel="More tools">
        {TOOLS.slice(0, ROW).map((t) => (
          <a key={t.slug} href={t.url} className="tcard">
            <span className="t-ic"><LucideIcon name={t.icon} size={24} /></span>
            <h3>{t.name}</h3>
            <p>{t.blurb}</p>
            <span className="t-go">Open tool <Line name="arrow" size={16} /></span>
          </a>
        ))}
      </Row>

      <Row id="articles" label="02 · Reading" title={<>Latest <span className="it">articles</span></>} total={articles.length} more="/articles" moreLabel="More articles">
        {articles.slice(0, ROW).map((a) => (
          <a key={a.id} href={`/articles/${a.id}`} className="acard">
            <div className="a-pv" aria-hidden="true"><b>{a.title.split(/[:?]/)[0]}</b></div>
            <span className="label">{a.date}</span>
            <h3>{a.title}</h3>
            <p>{a.description}</p>
          </a>
        ))}
      </Row>

      <Row id="findings" label="03 · The lab" title={<>Latest <span className="it">findings</span></>} total={TOPICS.length} more="/findings" moreLabel="More findings">
        {TOPICS.slice(0, ROW).map((t, i) => <FindingCard key={t.slug} t={t} i={i} />)}
      </Row>

      <section className="section about">
        <header className="sec-head">
          <span className="label">04 · Who's behind this</span>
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
          <span className="label">05 · Say hi</span>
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
