// One frame of the running example clip. Illustrated placeholder by default.
// To use a real still, pass `src` (e.g. "/findings/006/frame-08.jpg"). That's the only change needed.
const mmss = (t) => `0:${String(Math.floor(t)).padStart(2, "0")}`;

const FACES = {
  talk: { eyes: "M41 40h4M55 40h4", mouth: "M45 52q5 5 10 0", brows: "M40 35h6M54 35h6" },
  offcam: { eyes: "M43 40h3M57 40h3", mouth: "M46 53h8", brows: "M40 34h6M54 34h6", look: 4 },
  pause: { eyes: "M41 40h4M55 40h4", mouth: "M46 53h8", brows: "M40 36h6M54 36h6" },
  oops: { eyes: "M41 41l4-2M55 39l4 2", mouth: "M45 54q5-4 10 0", brows: "M40 33l6 2M54 35l6-2" },
  smile: { eyes: "M41 41q2-3 4 0M55 41q2-3 4 0", mouth: "M43 50q7 9 14 0", brows: "M40 34h6M54 34h6" },
};

export default function ClipFrame({ src, alt, pose = "talk", t, label, accent = "#CBF53D", className = "", children }) {
  const f = FACES[pose] || FACES.talk;
  const name = alt || `Frame at ${t != null ? mmss(t) : "the clip"}${label ? `: ${label}` : ""}`;
  return (
    <figure className={`clip-frame ${className}`}>
      {src ? (
        <img src={src} alt={name} loading="lazy" decoding="async" />
      ) : (
        <svg viewBox="0 0 100 56.25" role="img" aria-label={`${name} (illustration)`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="cf-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#23271C" /><stop offset="1" stopColor="#14160F" /></linearGradient>
          </defs>
          <rect width="100" height="56.25" fill="url(#cf-bg)" />
          <rect x="72" y="8" width="18" height="26" rx="2" fill="#2D3324" />
          <rect x="10" y="12" width="12" height="20" rx="1.5" fill="#2D3324" />
          <circle cx="16" cy="18" r="3" fill={accent} opacity=".35" />
          <g transform={`translate(${f.look || 0} 0)`}>
            <path d="M26 56.25q4-14 24-14t24 14z" fill="#7FB7A4" />
            <circle cx="50" cy="42" r="15" fill="#E8C9A6" transform="translate(0 -2)" />
            <path d="M35 36q2-14 15-14t15 13q-6-5-15-5t-15 6z" fill="#3A2F25" />
            <g stroke="#1b1f16" strokeWidth="1.4" strokeLinecap="round" fill="none">
              <path d={f.brows} /><path d={f.eyes} /><path d={f.mouth} />
            </g>
          </g>
          {pose === "pause" && <text x="62" y="26" fontSize="6" fill="#DFE5D3" fontFamily="JetBrains Mono, monospace">…</text>}
          {pose === "oops" && <text x="63" y="26" fontSize="7" fill="#F4A3A3" fontFamily="Inter, sans-serif" fontWeight="800">!?</text>}
        </svg>
      )}
      {children}
      {t != null && <span className="cf-time">{mmss(t)}</span>}
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}
