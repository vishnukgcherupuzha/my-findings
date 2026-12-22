import { useState } from "react";
import { PROFILE } from "../profile.js";
import { SITE } from "../site.js";
import Icon from "./Icon.jsx";
import { Wordmark } from "./Line.jsx";

// Shown at the bottom of every topic page: creator follow links + share-this-page.
// Not tied to the visitor's result.
export default function TopicOutro({ slug, title }) {
  const [copied, setCopied] = useState(false);
  const url = `${SITE.url}/${slug}`;
  const text = `${title} by @vshnoooooo`;
  const enc = encodeURIComponent;
  const follow = PROFILE.socials.filter((s) => ["Instagram", "YouTube", "Facebook"].includes(s.name));
  const share = [
    { name: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { name: "X", href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
  ];
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* blocked */ }
  };

  return (
    <section className="outro">
      <div className="outro-card follow">
        <span className="label">Made by</span>
        <h3><Wordmark /></h3>
        <p>Software developer and content creator. I turn curious questions into reels and fun little experiments like this one.</p>
        <div className="outro-links">
          {follow.map((s) => (
            <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="pill-link" style={{ minHeight: 44 }}>
              <Icon name={s.name} size={18} /> {s.name}
            </a>
          ))}
        </div>
      </div>

      <div className="outro-card sharepage">
        <span className="label">Share this page</span>
        <h3>Know someone who'd enjoy this?</h3>
        <div className="copybox">
          <span className="mono">{url.replace(/^https?:\/\//, "")}</span>
          <button onClick={copy} className={copied ? "ok" : ""} style={{ minHeight: 44 }}>{copied ? "Copied" : "Copy link"}</button>
        </div>
        <div className="outro-links">
          {share.map((s) => (
            <a key={s.name} href={s.href} target="_blank" rel="noreferrer" className="icon-link" style={{ width: 44, height: 44 }} title={`Share on ${s.name}`} aria-label={`Share this page on ${s.name}`}>
              <Icon name={s.name} size={18} />
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
