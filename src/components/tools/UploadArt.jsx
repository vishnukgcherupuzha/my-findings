// Artwork for every upload area: an inked paper (kind="pdf") or photo (kind="photo"), tilted like a sticker.
// `label` is an optional [from, to] pair printed on the paper. Styles: src/styles/upload-art.css.
const line = { stroke: "#1F2A14", strokeWidth: 2, vectorEffect: "non-scaling-stroke", strokeLinejoin: "round", strokeLinecap: "round" };

/** @param {{ kind?: "pdf" | "photo", label?: [string, string] }} p */
export function UploadArt({ kind = "pdf", label }) {
  const text = label ? label.join(" → ") : "PDF"; // sized to fit the 140-wide tag (monospace: 0.6em a character)
  return (
    <div className={`ua ua-${kind}`} aria-hidden="true">
      {kind === "photo" ? (
        <svg viewBox="0 0 240 210">
          <rect x="17" y="19" width="208" height="180" rx="12" className="ua-sh" />
          <rect x="10" y="12" width="208" height="180" rx="12" fill="#FBFAF4" {...line} />
          <rect x="24" y="26" width="180" height="126" rx="6" fill="#8FE3F5" {...line} />
          <circle cx="166" cy="56" r="13" fill="#FFF3C4" {...line} />
          <path d="M104 118l34-32 66 52v8a6 6 0 0 1-6 6H104z" fill="#FBFAF4" {...line} />
          <path d="M24 126l46-48 78 74H30a6 6 0 0 1-6-6z" fill="#3FA7C9" {...line} />
          <path d="M28 172h84M128 172h34" {...line} strokeWidth="6" vectorEffect="none" opacity=".35" />
        </svg>
      ) : (
        <svg viewBox="0 0 220 270">
          <path d="M27 21h122l48 48v188a10 10 0 0 1-10 10H27a10 10 0 0 1-10-10V31a10 10 0 0 1 10-10z" className="ua-sh" />
          <path d="M20 14h122l48 48v188a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10V24a10 10 0 0 1 10-10z" fill="#FBFAF4" {...line} />
          <path d="M142 14v38a10 10 0 0 0 10 10h38z" fill="#BFC5A4" {...line} />
          <path d="M32 58h70M32 92h130M32 116h130M32 140h84" stroke="#1F2A14" strokeWidth="6" strokeLinecap="round" opacity=".35" />
          <rect x="30" y="182" width="140" height="46" rx="10" fill="var(--lime)" {...line} />
          <text x="100" y="209.5" textAnchor="middle" fill="#1C1F16" fontFamily="JetBrains Mono Variable, monospace" fontWeight="700" fontSize={Math.min(13, 124 / (text.length * 0.6))}>{text}</text>
        </svg>
      )}
    </div>
  );
}
