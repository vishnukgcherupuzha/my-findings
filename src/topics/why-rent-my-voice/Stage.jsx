// The picture that explains voice cloning. One drawing whose parts move as `step` changes (see .rv-stage in styles.css).
// Decorative for screen readers: the text beside it says the same.
const SENTENCE = ["Penguins would", "make terrible", "postmen."];
const WAVE = Array.from({ length: 44 }, (_, i) => Math.round((0.16 + 0.84 * Math.abs(Math.sin(i * 0.61) * Math.cos(i * 0.23 + 0.5))) * 100) / 100);
const CODES = [412, 87, 903, 265, 731, 518, 46, 684, 329, 870, 157];

/** A drawn waveform inside the box x, y, w, h. `flip` turns the same bars around, so "new" never looks like a copy. */
export function Wave({ x = 0, y = 0, w, h, flip = false, className = "" }) {
  const gap = w / WAVE.length;
  return (
    <g className={`rv-wave ${className}`}>
      {(flip ? [...WAVE].reverse() : WAVE).map((p, i) => <rect key={i} x={(x + i * gap).toFixed(1)} y={(y + (h - p * h) / 2).toFixed(1)} width={(gap * 0.56).toFixed(1)} height={(p * h).toFixed(1)} rx={(gap * 0.28).toFixed(1)} style={{ "--i": i }} />)}
    </g>
  );
}

// Each trait gets its own kind of line: a slow curve, uneven beats, a leaning zigzag, separate shapes.
const TRAITS = [
  ["Tone", <path key="p" d="M2 0C25-26 48-26 73 0s48 26 71 0 48-26 71 0" />],
  ["Rhythm", <path key="p" d="M4 0h20M42 0h4M62 0h4M84 0h40M142 0h4M162 0h22M202 0h14" />],
  ["Accent", <path key="p" d="M2 8 26-12 34 10 64-14 72 6 104-8 112 12 142-14 150 8 180-10 188 10 216-12" />],
  ["Pronunciation", <path key="p" d="M4 10V-10M22 0a10 10 0 1 0 20 0 10 10 0 1 0-20 0M60-10 74 10 88-10M106 10V-10h18M142 0h20M180 10a10 10 0 0 1 20-20M216-10V10" />],
];

/** Scene 3: recording, traits, typed sentence, new sound. */
export function CloneStage({ step, className = "" }) {
  return (
    <svg className={`rv-stage rv-clone ${className}`} data-step={step} viewBox="0 0 440 400" aria-hidden="true">
      <g className="s-rec"><Wave x={30} y={130} w={380} h={140} /></g>
      <g className="s-reclabel"><circle cx="37" cy="-6" r="6" /><text x="52">My recording</text></g>
      {TRAITS.map(([name, line], i) => (
        <g key={name} className="s-trait" style={{ "--n": i }}>
          <text className="s-name">{name}</text>
          <g className="s-line">{line}</g>
        </g>
      ))}
      <g className="s-text">
        <rect x="222" y="14" width="206" height="176" rx="14" />
        {SENTENCE.map((l, r) => [...l].map((c, i) => c !== " " && (
          <text key={`${r}-${i}`} x={(237 + i * 12.6).toFixed(1)} y={62 + r * 40} style={{ "--i": SENTENCE.slice(0, r).join("").length + i }}>{c}</text>
        )))}
        <path className="s-caret" d="M342 122v26" />
      </g>
      <g className="s-flow">
        {TRAITS.map(([name], i) => <path key={name} d={`M192 ${41 + i * 48}h20`} />)}
        <path d="M325 196v18m-6-7 6 7 6-7M325 270v20m-6-7 6 7 6-7" />
      </g>
      <g className="s-ai"><rect x="206" y="222" width="222" height="44" rx="4" /><text x="317" y="250" textAnchor="middle">ElevenLabs' AI (private)</text></g>
      <g className="s-new"><text x="20" y="284">New sound</text><Wave x={20} y={302} w={400} h={86} flip /></g>
    </svg>
  );
}

/** Scene 4: speech becomes codes, the next codes are predicted, codes become sound. */
export function HomeStage({ step }) {
  return (
    <svg className="rv-stage rv-homestage" data-step={step} viewBox="0 0 440 270" aria-hidden="true">
      <Wave className="h-in" x={20} y={20} w={176} h={66} />
      {CODES.map((n, i) => (
        <g key={n} className={i < 5 ? "h-code" : "h-code h-next"} style={{ "--i": i < 5 ? i : i - 5 }}>
          <rect x={18 + i * 37} y="112" width="34" height="42" rx="7" /><text x={35 + i * 37} y="138" textAnchor="middle">{n}</text>
        </g>
      ))}
      <Wave className="h-out" x={204} y={180} w={218} h={74} flip />
    </svg>
  );
}

/** Scene 3e: a recording goes in, a performer does the voice. */
export function Mimic() {
  return (
    <svg className="rv-mimic" viewBox="0 0 640 300" aria-hidden="true">
      <path className="m-light" d="M282 0h76l84 272H198z" />
      <ellipse className="m-floor" cx="320" cy="272" rx="122" ry="14" />
      <g className="m-tape">
        <rect x="24" y="104" width="136" height="88" rx="12" /><circle cx="64" cy="140" r="15" /><circle cx="120" cy="140" r="15" /><path d="M64 155h56M52 192l8-14h64l8 14" />
        <path className="m-dots" d="M178 128q38-34 78-24" />
      </g>
      <g className="m-man">
        <path d="M284 104c-2-40 14-58 38-58s38 20 36 54c-2 32-18 48-36 48s-36-18-38-44Z" />
        <path className="m-fill" d="M283 92c-6-34 14-56 44-54 26 2 36 20 32 40-14-2-22-8-28-18-10 14-26 22-48 32Z" />
        <path d="M300 96q7-7 14 0M334 96q7-7 14 0M325 100l4 12h-7" />
        <ellipse className="m-fill" cx="329" cy="127" rx="9" ry="8" />
        <path d="M283 100c-12-6-16 14-2 18" />
        <path d="M310 146v12M334 146v12M322 166l-18-10v20zM322 166l18-10v20z" />
        <path d="M304 160c-34 6-44 24-46 52l-2 58M340 160c34 6 42 24 44 50l4 60" />
        <path d="M262 196c-22-18-26-52-6-82M256 114q4-12 14-14M258 122q6-8 14-8" />
        <path d="M380 192c14-10 14-28-6-42M364 150l14-8" />
        <path d="M352 140 384 162" /><circle className="m-fill" cx="350" cy="137" r="10" />
      </g>
      <g className="m-voice">
        <path className="m-bubble" d="M432 68h162a18 18 0 0 1 18 18v84a18 18 0 0 1-18 18H458l-34 22 8-36a18 18 0 0 1-10-16V86a18 18 0 0 1 10-18Z" />
        <Wave x={442} y={94} w={152} h={68} flip />
      </g>
    </svg>
  );
}
