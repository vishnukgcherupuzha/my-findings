import LucideIcon from "./LucideIcon.jsx";
import { toolIconSvg } from "../lib/toolIcon.js";
import { useEffect, useRef, useState } from "react";
import { TOPICS } from "../topics/index.js";
import { PROFILE } from "../profile.js";
import { TOOLS } from "../tools.js";
import { TUTORIALS, TUTORIALS_URL, tutorialUrl, thumb, durationLabel } from "../tutorials.js";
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
// Lead with the two flagship editors (Linemend PDF, Picmend image), then one tool per remaining category (Veilmend privacy, ...).
const FLAGSHIPS = ["pdf-editor", "image-editor"].map((s) => TOOLS.find((t) => t.slug === s)).filter(Boolean);
const firstPerCategory = TOOLS.filter((t, i) => TOOLS.findIndex((x) => x.category === t.category) === i);
const HOME_TOOLS = [...new Set([...FLAGSHIPS, ...firstPerCategory, ...TOOLS])].slice(0, ROW);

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
          <p className="lede">I research questions about AI, work and money with real data, then build the <span className="hl">free tools</span> people actually need: <strong>Linemend</strong> for PDFs, <strong>Picmend</strong> for images and <strong>Veilmend</strong> for privacy. Read the <strong>articles</strong>, play with the <strong>findings</strong>, and use the <strong>tools</strong> right in your browser, no sign-up.</p>
          <ul className="hero-stats">
            <li><b>{TOOLS.length}</b> free tools</li>
            <li><b>{articles.length}</b> articles</li>
            <li><b>{TOPICS.length}</b> findings</li>
          </ul>
          <div className="cta">
            <a href="/tools" className="btn primary">Try the tools <Line name="arrow" size={18} /></a>
            <a href="/findings" className="btn ghost">Play with the findings</a>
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

      <section className="lm-feature" aria-labelledby="lm-feature-h">
        <div className="lm-f-txt">
          <p className="lm-f-kicker"><span className="lm-f-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22"><rect x="1" y="1" width="22" height="22" rx="6" fill="var(--lime)" /><path d="M6 8.5h12M6 15.5h6.5M15.5 12.5v6" stroke="var(--on-lime)" strokeWidth="2.1" strokeLinecap="round" fill="none" /></svg>
          </span><b>Linemend</b> by vshnoooooo</p>
          <h2 id="lm-feature-h">Edit any line of a PDF. Nothing uploaded.</h2>
          <p>Click a line, retype it, and the layout stays put. Plus merge, split, compress and convert, all in your browser.</p>
        </div>
        <div className="lm-f-cta">
          <a href="/tools/pdf/pdf-editor" className="btn primary">Open the PDF editor <Line name="arrow" size={18} /></a>
          <a href="/tools/pdf" className="btn ghost">All PDF tools</a>
        </div>
      </section>

      <section className="lm-feature pm-feature" aria-labelledby="pm-feature-h">
        <div className="lm-f-txt">
          <p className="lm-f-kicker"><span className="lm-f-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22"><rect x="1" y="1" width="22" height="22" rx="6" fill="var(--lime)" /><circle cx="9" cy="9" r="2" fill="var(--on-lime)" /><path d="M4.5 18l5-5 3 3 3-3.5 4 5.5" stroke="var(--on-lime)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" fill="none" /></svg>
          </span><b>Picmend</b> by vshnoooooo</p>
          <h2 id="pm-feature-h">Edit photos in your browser. Nothing uploaded.</h2>
          <p>Crop, fix light and colour, blur and add text. Remove backgrounds with AI on your device, then compress, resize or convert.</p>
        </div>
        <div className="lm-f-cta">
          <a href="/tools/image/image-editor" className="btn primary">Open the image editor <Line name="arrow" size={18} /></a>
          <a href="/tools/image" className="btn ghost">All image tools</a>
        </div>
      </section>

      <section className="lm-feature vm-feature" aria-labelledby="vm-feature-h">
        <div className="lm-f-txt">
          <p className="lm-f-kicker"><span className="lm-f-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22"><rect x="1" y="1" width="22" height="22" rx="6" fill="var(--lime)" /><path d="M12 4.8l6 2.1v4.4c0 3.7-2.5 6.3-6 7.6-3.5-1.3-6-3.9-6-7.6V6.9z" stroke="var(--on-lime)" strokeWidth="2" strokeLinejoin="round" fill="none" /><path d="M9 11.6h6" stroke="var(--on-lime)" strokeWidth="2.4" strokeLinecap="round" /></svg>
          </span><b>Veilmend</b> by vshnoooooo</p>
          <h2 id="vm-feature-h">Hide personal details before you share. Nothing uploaded.</h2>
          <p>Remove location data from photos and hide names, emails and card numbers before you paste text into AI. You check every match before you share.</p>
        </div>
        <div className="lm-f-cta">
          <a href="/tools/privacy/text-scrubber" className="btn primary">Open the text scrubber <Line name="arrow" size={18} /></a>
          <a href="/tools/privacy" className="btn ghost">All privacy tools</a>
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="track">{[...MARQUEE, ...MARQUEE].map((m, i) => <span key={i}>{m} <i /></span>)}</div>
      </div>

      <Row id="tools" label="01 · Tools" title={<>Free <span className="it">tools</span></>} total={TOOLS.length} more="/tools" moreLabel="More tools">
        {HOME_TOOLS.map((t) => (
          <a key={t.slug} href={t.url} className="tcard">
            {toolIconSvg(t.slug) ? <span className="t-ic t-ic-x" dangerouslySetInnerHTML={{ __html: toolIconSvg(t.slug, "ti-flat") }} /> : <span className="t-ic"><LucideIcon name={t.icon} size={24} /></span>}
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

      <Row id="tutorials" label="03 · Watch" title={<>Video <span className="it">tutorials</span></>} total={TUTORIALS.length} more={TUTORIALS_URL} moreLabel="More tutorials">
        {TUTORIALS.slice(0, ROW).map((t) => (
          <a key={t.slug} href={tutorialUrl(t)} className="acard vcard">
            <div className="v-pv" aria-hidden="true">
              <img src={thumb(t.id)} alt="" loading="lazy" width="480" height="360" />
              <span className="v-play">▶</span>
              <span className="v-dur">{durationLabel(t.duration)}</span>
            </div>
            <span className="label">Linemend</span>
            <h3>{t.name}</h3>
            <p>{t.summary}</p>
          </a>
        ))}
      </Row>

      <Row id="findings" label="04 · The lab" title={<>Latest <span className="it">findings</span></>} total={TOPICS.length} more="/findings" moreLabel="More findings">
        {TOPICS.slice(0, ROW).map((t, i) => <FindingCard key={t.slug} t={t} i={i} />)}
      </Row>

      <section className="section about">
        <header className="sec-head">
          <span className="label">05 · Who's behind this</span>
          <h2>About <span className="it">me</span></h2>
        </header>
        <div className="about-grid">
          <div className="about-card big">
            <p>I'm <strong>{PROFILE.name}</strong>, a <span className="hl">lead software engineer</span> by day with 10+ years of shipping web platforms, and a content creator the rest of the time. I research big questions properly, turn the answers into something visual, and build the free tools I wish already existed.</p>
            <p className="muted">The findings mix real research with my own estimates, so enjoy them, question them, and come argue with me in the comments. The tools are the serious part: free, private, and they run in your browser.</p>
            <a className="more" href="/about">More about me</a>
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
