import { useEffect, useMemo, useRef, useState } from "react";
import { QUESTIONS, REGIONS, SOURCES, WORLD } from "./data";
import { renderResultCard } from "./shareCard";
import Icon from "../../components/Icon.jsx";
import "./styles.css";

const DOTS = 480;
const fmt = (n) => (n >= 1e6 ? new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n) : Math.round(n).toLocaleString("en"));
const verdict = (n) =>
  n >= 1e8 ? "Pretty common" : n >= 1e6 ? "Uncommon" : n >= 1e4 ? "Rare" : n >= 100 ? "Very rare" : n >= 1 ? "Ultra rare" : "One of a kind";

function useTween(target) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = Math.log10(Math.max(from.current, 0.01)), b = Math.log10(Math.max(target, 0.01));
    const t0 = performance.now();
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 4);
      const cur = Math.pow(10, a + (b - a) * e);
      setV(cur);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return v;
}

export default function HowRare() {
  const [region, setRegion] = useState(0);
  const [ans, setAns] = useState({});
  const [copied, setCopied] = useState(false);

  const { count, picked } = useMemo(() => {
    let c = REGIONS[region].pop, n = 0;
    for (const q of QUESTIONS) {
      const o = q.options.find((x) => x.label === ans[q.id]);
      if (!o) continue;
      c *= typeof o.p === "function" ? o.p(ans) : o.p;
      n++;
    }
    return { count: c, picked: n };
  }, [region, ans]);

  const shown = useTween(count);
  const lit = count < 1 ? 1 : Math.max(1, Math.round(DOTS * (Math.log10(count) / Math.log10(WORLD))));
  const oneIn = REGIONS[region].pop / Math.max(count, 1e-9);
  const toggle = (id, label) => setAns((a) => { const n = { ...a }; if (n[id] === label) delete n[id]; else n[id] = label; return n; });

  const place = region ? `in ${REGIONS[region].label}` : "on Earth";
  const [busy, setBusy] = useState(false);
  const makeCard = () => renderResultCard({
    count, countText: fmt(count), oneInText: fmt(oneIn), verdict: verdict(count), place,
    traits: [REGIONS[region].label, ...QUESTIONS.filter((q) => ans[q.id]).map((q) => `${q.short || q.q}: ${ans[q.id]}`)],
    url: location.host || "vshnoooooo.uk",
  });
  const download = async () => {
    setBusy(true);
    try {
      const blob = await makeCard();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "how-rare-am-i.png"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } finally { setBusy(false); }
  };
  const share = async () => {
    setBusy(true);
    try {
      const blob = await makeCard();
      const file = new File([blob], "how-rare-am-i.png", { type: "image/png" });
      const text = `I'm 1 in ${fmt(oneIn)} people ${place}. How rare are you?`;
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, url: location.href });
      else { await navigator.clipboard.writeText(`${text} ${location.href}`); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* share cancelled */ } finally { setBusy(false); }
  };
  const canShareFiles = typeof navigator !== "undefined" && !!navigator.canShare;
  const [linkCopied, setLinkCopied] = useState(false);
  const pageUrl = `${location.origin}${location.pathname}#/how-rare-are-you`;
  const shareText = picked ? `I'm 1 in ${fmt(oneIn)} people ${place}. How rare are you?` : "How rare are you? Find out in 30 seconds.";
  const enc = encodeURIComponent;
  const SOCIAL = [
    { name: "WhatsApp", href: `https://wa.me/?text=${enc(`${shareText} ${pageUrl}`)}` },
    { name: "X", href: `https://twitter.com/intent/tweet?text=${enc(shareText)}&url=${enc(pageUrl)}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(pageUrl)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(pageUrl)}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${enc(pageUrl)}&text=${enc(shareText)}` },
  ];
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(pageUrl); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 1800); } catch { /* clipboard blocked */ }
  };

  return (
    <main className="page rare">
      <header className="rare-head">
        <span className="label">Finding #002 · Fun with probability</span>
        <h1>How <span className="it">rare</span> are <span className="hl">you?</span></h1>
        <div className="privacy">
          <span className="shield" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></svg></span>
          <p><strong>Your data stays with you.</strong> Nothing you pick is saved, sent or tracked. This is a static site built just for fun, and all the maths happens right here in your browser.</p>
        </div>
        <p className="muted">Pick what's true about you. Every answer filters the {fmt(WORLD)} people on Earth down to the ones exactly like you.</p>
      </header>

      <div className="rare-layout">
        <aside className="result">
          <span className="label">{picked ? `${picked} trait${picked > 1 ? "s" : ""} picked` : "Start picking"}</span>
          <div className="count">{count < 1 ? "< 1" : fmt(shown)}</div>
          <div className="count-sub">{count < 1 ? "Statistically, you might be the only one" : `people ${region ? `in ${REGIONS[region].label}` : "on Earth"} like you`}</div>
          <div className="verdict"><i className="dot" /> {verdict(count)} · 1 in {fmt(oneIn)}</div>
          <div className="crowd" aria-hidden="true">
            {Array.from({ length: DOTS }, (_, i) => <i key={i} className={i < lit ? "on" : ""} style={{ transitionDelay: `${(i % 40) * 6}ms` }} />)}
          </div>
          <div className="result-actions">
            <button className="btn primary" onClick={download} disabled={!picked || busy}>Download image</button>
            <button className="btn ghost" onClick={share} disabled={!picked || busy}>{copied ? "Copied!" : canShareFiles ? "Share" : "Copy text"}</button>
            </div>
          {picked > 0 && <button className="reset" onClick={() => setAns({})}>Reset all answers</button>}
          <div className="share-row">
            <span className="label">Share</span>
            <button className={`soc copy ${linkCopied ? "ok" : ""}`} onClick={copyLink} title="Copy link" aria-label="Copy link">
              {linkCopied
                ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>}
              <span>{linkCopied ? "Copied" : "Copy link"}</span>
            </button>
            {SOCIAL.map((s) => (
              <a key={s.name} className="soc" href={s.href} target="_blank" rel="noreferrer" title={`Share on ${s.name}`} aria-label={`Share on ${s.name}`}>
                <Icon name={s.name} size={18} />
              </a>
            ))}
          </div>
          <p className="share-tip">Instagram tip: download the image, then post it to your story.</p>
        </aside>

        <section className="questions">
          <div className="q">
            <h3>Where do you live?</h3>
            <div className="opts">
              {REGIONS.map((r, i) => (
                <button key={r.label} className={region === i ? "on" : ""} onClick={() => setRegion(i)}>
                  {r.label} <small>{fmt(r.pop)}</small>
                </button>
              ))}
            </div>
          </div>
          {QUESTIONS.map((q) => (
            <div key={q.id} className={`q ${ans[q.id] ? "done" : ""}`}>
              <h3>{q.q}</h3>
              <div className="opts">
                {q.options.map((o) => {
                  const p = typeof o.p === "function" ? o.p(ans) : o.p;
                  return (
                    <button key={o.label} className={ans[q.id] === o.label ? "on" : ""} onClick={() => toggle(q.id, o.label)}>
                      {o.label} <small>{p >= 0.01 ? `${Math.round(p * 100)}%` : `${(p * 100).toFixed(2)}%`}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>

      <footer className="foot">
        <b>For fun:</b> this multiplies rough global percentages together, assuming each trait is independent. In real life some traits go together (eye colour and region, for example), so treat your number as a playful estimate, not science.<br />
        <b>Sources:</b> {SOURCES}
      </footer>
    </main>
  );
}
