// Finding cards (tilt on hover). Shared by the home page row and the /findings page.
import { useRef } from "react";
import { TOPICS } from "../topics/index.js";
import { Line } from "./Line.jsx";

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

export function FindingCard({ t, i }) {
  return (
    <TiltCard to={`/${t.slug}`}>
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
  );
}

/** All findings plus the "next topic" placeholder (for /findings). */
/** @param {{ limit?: number, next?: boolean }} props */
export default function FindingCards({ limit = undefined, next = true }) {
  const list = limit ? TOPICS.slice(0, limit) : TOPICS;
  return (
    <div className="findings">
      {list.map((t, i) => <FindingCard key={t.slug} t={t} i={i} />)}
      {next && (
        <div className="finding soon">
          <span className="label">#{String(TOPICS.length + 1).padStart(3, "0")}</span>
          <h3>Next topic loading<span className="dots"><i>.</i><i>.</i><i>.</i></span></h3>
          <p>Something new is cooking. Follow along so you don't miss it.</p>
        </div>
      )}
    </div>
  );
}
