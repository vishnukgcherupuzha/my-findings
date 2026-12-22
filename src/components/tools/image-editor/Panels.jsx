// Picmend editor: left panel contents for each tool, and the right panel (layers, history, selected item).
import { AlignCenter, AlignLeft, AlignRight, ArrowUpRight, Bold, ChevronDown, ChevronUp, Circle, Copy, Eye, FlipHorizontal2, ScanFace, FlipVertical2, Highlighter, Minus, Pencil, RotateCcw, RotateCw, Scaling, Sparkles, Square, Trash2, WandSparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import { ADJUST_KEYS, LABELS, PRESETS } from "../../../lib/image/editor/adjust.js";
import { AI_MODELS } from "../../../lib/image/editor/ai.js";
import { OBJECT_NAMES } from "../../../lib/image/editor/doc.js";
import { RATIOS } from "../../../lib/image/editor/geometry.js";
import { FONTS } from "../../../lib/image/editor/render.js";
import { AiChip, AiProgress } from "./Ai.jsx";

export const COLORS = ["#FFFFFF", "#111111", "#E5484D", "#F5A524", "#F5D90A", "#30A46C", "#3FA7C9", "#6E56CF", "#E93D82"];

/** Range slider with label, live value and a Reset button once it is changed. Double-click resets too. */
export function Range({ label, value, min = -100, max = 100, step = 1, onChange, onDone, reset = 0, fmt = (v) => (v > 0 ? `+${v}` : v), id }) {
  const rid = id ?? `ie-r-${label.replace(/\W/g, "")}`;
  // Double-tap resets on touch screens, where browsers do not reliably send a double-click for sliders.
  const tap = useRef({ t: 0, x: 0 });
  const input = useRef(null);
  const back = () => { if (value !== reset) { onChange(reset); onDone?.(); } };
  const pct = (v) => `${((v - min) / (max - min)) * 100}%`;
  const up = (e) => {
    onDone?.();
    if (e.pointerType !== "touch") return;
    const p = tap.current, twice = e.timeStamp - p.t < 350 && Math.abs(e.clientX - p.x) < 24;
    tap.current = { t: twice ? 0 : e.timeStamp, x: e.clientX };
    if (twice) setTimeout(() => { onChange(reset); onDone?.(); });
  };
  return (
    <div className={`ie-range${value !== reset ? " on" : ""}`}>
      <label htmlFor={rid} onDoubleClick={back} title="Double-click to reset">{label}</label>
      <output htmlFor={rid}>{fmt(value)}</output>
      {/* The button goes away once the slider is back at its start, so focus moves to the slider. */}
      {value !== reset && <button type="button" className="ie-range-reset" onClick={() => { back(); input.current?.focus({ preventScroll: true }); }} title={`Reset ${label.toLowerCase()}`} aria-label={`Reset ${label.toLowerCase()}`}><RotateCcw aria-hidden="true" /></button>}
      <input ref={input} id={rid} type="range" min={min} max={max} step={step} value={value}
        style={{ "--v": pct(value), "--z": min < 0 ? pct(0) : "0%" }} // filled from zero: the middle on two-way sliders, else the left end
        onChange={(e) => onChange(+e.target.value)} onPointerUp={up} onKeyUp={onDone} onBlur={onDone}
        onDoubleClick={back} />
    </div>
  );
}

export function Swatches({ value, onChange, label = "Colour", allowNone }) {
  return (
    <div className="ie-sw" role="radiogroup" aria-label={label}>
      {allowNone && <button type="button" role="radio" aria-checked={!value} className="none" onClick={() => onChange(null)} title="None" />}
      {COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={value?.toUpperCase() === c} style={{ "--c": c }} onClick={() => onChange(c)} title={c} />)}
      <label className="ie-sw-pick" title="Any colour"><input type="color" value={value || "#ffffff"} onChange={(e) => onChange(e.target.value)} aria-label="Pick any colour" /></label>
    </div>
  );
}

export function Chips({ items, value, onChange, label }) {
  return (
    <div className="ie-chips" role="radiogroup" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" role="radio" aria-checked={value === it.id} onClick={() => onChange(it.id)} title={it.title}>
          {it.icon}{it.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- edits shared by the desktop panels and the phone bar (Mobile.jsx) ---------------- */

export const setAdjust = (commit, k) => (v) => commit((d) => ({ ...d, adjust: { ...d.adjust, [k]: v } }), `adj-${k}`);
export const resetAdjust = (commit) => commit((d) => ({ ...d, adjust: Object.fromEntries(ADJUST_KEYS.map((k) => [k, 0])) }));
export const setAngle = (commit) => (v) => commit((d) => ({ ...d, angle: v }), "angle");
export const setRatio = (setOpts, api) => (id) => { const r = RATIOS.find((x) => x.id === id).r; setOpts({ cropRatio: r }); api.ratio(id, r); };
export const setPreset = (commit, id) => commit((d) => ({ ...d, preset: id, strength: d.preset === id ? d.strength : 1 }));
export const setStrength = (commit) => (v) => commit((d) => ({ ...d, strength: v / 100 }), "strength");
export const setText = ({ obj, update, opts, setOpts }) => (patch, tag) => (obj ? update(obj.id, patch, tag) : setOpts({ text: { ...opts.text, ...patch } }));
export const setShape = ({ obj, update, setOpts }) => (p) => { setOpts(p); if (obj && obj.type !== "redact") update(obj.id, { ...(p.shapeColor ? { color: p.shapeColor, fill: obj.fill ? p.shapeColor : null } : {}) }); };
export const setRedact = ({ obj, update, setOpts }) => (p) => { setOpts(p); if (obj?.type === "redact") update(obj.id, { ...(p.redactMode ? { mode: p.redactMode } : {}), ...(p.redactAmount ? { amount: p.redactAmount } : {}) }, "redact"); };

export const BRUSHES = [{ id: "pen", label: "Pen", icon: <Pencil /> }, { id: "marker", label: "Highlighter", icon: <Highlighter /> }];
export const SHAPES = [{ id: "arrow", label: "Arrow", icon: <ArrowUpRight /> }, { id: "rect", label: "Box", icon: <Square /> }, { id: "ellipse", label: "Circle", icon: <Circle /> }, { id: "line", label: "Line", icon: <Minus /> }];
export const REDACT_MODES = [{ id: "blur", label: "Blur" }, { id: "pixelate", label: "Pixelate" }, { id: "solid", label: "Solid box" }];
export const ALIGNS = [["left", <AlignLeft key="l" />], ["center", <AlignCenter key="c" />], ["right", <AlignRight key="r" />]];

const Sub = ({ children }) => <p className="ie-sub">{children}</p>;

/* ---------------- tool panels ---------------- */

export function CropPanel({ doc, commit, opts, setOpts, api }) {
  return (
    <>
      <Sub>Aspect ratio</Sub>
      <Chips label="Aspect ratio" value={doc.ratio} onChange={setRatio(setOpts, api)} items={RATIOS} />
      <Sub>Straighten</Sub>
      <Range label="Angle" min={-45} max={45} step={0.5} value={doc.angle} fmt={(v) => `${v}°`}
        onChange={setAngle(commit)} onDone={() => commit(null, "seal")} />
      <Sub>Rotate and flip</Sub>
      <div className="ie-row4">
        <button type="button" className="wb-btn ie-tbtn" onClick={() => api.turn(-1)}><RotateCcw />Left</button>
        <button type="button" className="wb-btn ie-tbtn" onClick={() => api.turn(1)}><RotateCw />Right</button>
        <button type="button" className="wb-btn ie-tbtn" onClick={() => commit((d) => ({ ...d, flipX: !d.flipX }))}><FlipHorizontal2 />Flip</button>
        <button type="button" className="wb-btn ie-tbtn" onClick={() => commit((d) => ({ ...d, flipY: !d.flipY }))}><FlipVertical2 />Flip</button>
      </div>
      <p className="ie-note">Drag the corners on the photo. {Math.round(doc.crop.w)} × {Math.round(doc.crop.h)} px.</p>
      <button type="button" className="ie-link" onClick={api.resetCrop}>Reset crop</button>
      <span hidden>{opts.cropRatio}</span>
    </>
  );
}

/** Live luminance + RGB histogram of the edited photo. Small, cheap, and the thing that makes Adjust feel like a real tool. */
export function Histogram({ tone }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !tone) return;
    const k = Math.min(1, 220 / Math.max(tone.width, tone.height));
    const t = document.createElement("canvas"); t.width = Math.max(1, Math.round(tone.width * k)); t.height = Math.max(1, Math.round(tone.height * k));
    const tx = t.getContext("2d", { willReadFrequently: true }); tx.drawImage(tone, 0, 0, t.width, t.height);
    const d = tx.getImageData(0, 0, t.width, t.height).data;
    const R = new Uint32Array(64), G = new Uint32Array(64), B = new Uint32Array(64), L = new Uint32Array(64);
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; R[d[i] >> 2]++; G[d[i + 1] >> 2]++; B[d[i + 2] >> 2]++; L[(d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 10]++; }
    const max = Math.max(1, ...L, ...R, ...G, ...B) * 0.9;
    const W = c.width = c.clientWidth * devicePixelRatio, H = c.height = c.clientHeight * devicePixelRatio;
    const x = c.getContext("2d"); x.clearRect(0, 0, W, H);
    const draw = (arr, col, mode) => {
      x.globalCompositeOperation = mode; x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
      for (let i = 0; i < 64; i++) x.lineTo((i / 63) * W, H - Math.min(1, arr[i] / max) * H);
      x.lineTo(W, H); x.closePath(); x.fill();
    };
    draw(R, "rgba(229,72,77,.55)", "source-over"); draw(G, "rgba(48,164,108,.55)", "lighter"); draw(B, "rgba(63,120,230,.6)", "lighter");
    draw(L, "rgba(255,255,255,.28)", "source-over");
  }, [tone]);
  return <div className="ie-histo" aria-hidden="true"><canvas ref={ref} /><span>Shadows</span><span>Highlights</span></div>;
}

const ADJ_GROUPS = [["Light", ["exposure", "contrast", "highlights", "shadows"]], ["Colour", ["saturation", "warmth", "tint"]], ["Effects", ["vignette"]]];

export function AdjustPanel({ doc, commit, api, tone }) {
  const seal = () => commit(null, "seal");
  const changed = ADJUST_KEYS.filter((k) => doc.adjust[k]).length;
  return (
    <>
      <Histogram tone={tone} />
      <button type="button" className="ie-auto" onClick={api.auto}><Sparkles aria-hidden="true" /><span>Auto enhance</span><small>One tap, fully undoable</small></button>
      {ADJ_GROUPS.map(([g, keys]) => (
        <div className="ie-group" key={g}>
          <p className="ie-sub">{g}</p>
          {keys.map((k) => <Range key={k} label={LABELS[k]} value={doc.adjust[k]} onChange={setAdjust(commit, k)} onDone={seal} />)}
        </div>
      ))}
      <div className="ie-foot-row">
        <span className="ie-note">{changed ? `${changed} adjusted · double-click a slider to reset` : "Double-click any slider to reset it"}</span>
        {changed > 0 && <button type="button" className="ie-link" onClick={() => resetAdjust(commit)}>Reset all</button>}
      </div>
    </>
  );
}

export function FiltersPanel({ doc, commit, thumbs }) {
  return (
    <>
      <div className="ie-presets" role="radiogroup" aria-label="Filters">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={doc.preset === p.id} onClick={() => setPreset(commit, p.id)}>
            <img src={thumbs[p.id]} alt="" width="84" height="84" />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      {doc.preset !== "none" && (
        <Range label="Strength" min={0} max={100} value={Math.round(doc.strength * 100)} reset={100} fmt={(v) => `${v}%`}
          onChange={setStrength(commit)} onDone={() => commit(null, "seal")} />
      )}
    </>
  );
}

export function TextPanel({ obj, update, opts, setOpts, api, textSize }) {
  const o = obj ?? opts.text;
  const set = setText({ obj, update, opts, setOpts });
  return (
    <>
      <button type="button" className="ie-auto" onClick={api.addText}>+ Add text</button>
      {obj && (
        <label className="ie-field">
          <span>Words</span>
          <textarea id="ie-text-input" rows={2} value={obj.text} onChange={(e) => set({ text: e.target.value }, `txt-${obj.id}`)} onBlur={() => api.seal()} />
        </label>
      )}
      <Sub>Style</Sub>
      <Chips label="Font" value={o.font} onChange={(font) => set({ font })} items={FONTS.map((f) => ({ id: f.id, label: f.label }))} />
      <Sub>Colour</Sub>
      <Swatches value={o.color} onChange={(color) => set({ color })} />
      <Sub>Background</Sub>
      <Swatches value={o.bgColor} onChange={(bgColor) => set({ bgColor })} allowNone label="Text background" />
      <div className="ie-toggles">
        <button type="button" aria-pressed={!!o.bold} onClick={() => set({ bold: !o.bold })} title="Bold"><Bold /></button>
        <button type="button" aria-pressed={!!o.stroke} onClick={() => set({ stroke: !o.stroke })}>Outline</button>
        <button type="button" aria-pressed={!!o.shadow} onClick={() => set({ shadow: !o.shadow })}>Shadow</button>
        <span className="ie-sep" />
        {ALIGNS.map(([a, ic]) => (
          <button key={a} type="button" aria-pressed={(o.align ?? "left") === a} onClick={() => set({ align: a })} title={`Align ${a}`}>{ic}</button>
        ))}
      </div>
      {obj && <Range label="Size" min={6} max={Math.max(400, Math.round(obj.size * 2))} value={Math.round(obj.size)} reset={textSize} fmt={(v) => `${v}px`} onChange={(size) => set({ size }, `sz-${obj.id}`)} onDone={api.seal} />}
      <p className="ie-note">{obj ? "Drag the text to move it. Drag a corner to resize." : "Tap the photo where the text should go."}</p>
    </>
  );
}

export function DrawPanel({ opts, setOpts }) {
  return (
    <>
      <Chips label="Brush" value={opts.marker ? "marker" : "pen"} onChange={(v) => setOpts({ marker: v === "marker" })}
        items={BRUSHES} />
      <Sub>Colour</Sub>
      <Swatches value={opts.drawColor} onChange={(drawColor) => setOpts({ drawColor })} />
      <Range label="Size" min={1} max={60} value={opts.drawWidth} reset={6} fmt={(v) => v} onChange={(drawWidth) => setOpts({ drawWidth })} />
      <p className="ie-note">Draw on the photo with a finger, pen or mouse. Each stroke can be moved or deleted later.</p>
    </>
  );
}

export function ShapesPanel({ opts, setOpts, obj, update, api }) {
  const set = setShape({ obj, update, setOpts });
  return (
    <>
      <Chips label="Shape" value={opts.shape} onChange={(shape) => setOpts({ shape })}
        items={SHAPES} />
      <Sub>Colour</Sub>
      <Swatches value={opts.shapeColor} onChange={(shapeColor) => set({ shapeColor })} />
      {(opts.shape === "rect" || opts.shape === "ellipse") && (
        <div className="ie-toggles"><button type="button" aria-pressed={opts.shapeFill} onClick={() => setOpts({ shapeFill: !opts.shapeFill })}>Filled</button></div>
      )}
      <Range label="Thickness" min={1} max={40} value={opts.shapeWidth} reset={6} fmt={(v) => v} onChange={(shapeWidth) => setOpts({ shapeWidth })} />
      <p className="ie-note">Drag on the photo to draw. Hold Shift for a perfect square or circle.</p>
      <span hidden>{api ? "" : ""}</span>
    </>
  );
}

export function RedactPanel({ opts, setOpts, obj, update, api, ai }) {
  const set = setRedact({ obj, update, setOpts });
  return (
    <>
      <Chips label="Style" value={opts.redactMode} onChange={(redactMode) => set({ redactMode })}
        items={REDACT_MODES} />
      {opts.redactMode !== "solid" && <div className="ie-gap" />}
      {opts.redactMode !== "solid" && <Range label="Strength" min={10} max={100} value={opts.redactAmount} reset={60} fmt={(v) => v} onChange={(redactAmount) => set({ redactAmount })} onDone={api.seal} />}
      <p className="ie-note">Drag a box over faces, number plates, names or anything private. Saved images contain only the hidden version.</p>
      {ai.running ? <div className="ie-gap"><AiProgress p={ai.progress} /></div> : (
        <button type="button" className="ie-teaser" onClick={() => api.aiStart("faces")}>
          <span className="ie-teaser-ic"><ScanFace aria-hidden="true" /></span>
          <span className="ie-teaser-t"><b>Hide faces automatically</b><small>On-device AI finds and blurs every face</small></span>
        </button>
      )}
      <AiResult ai={ai} id="faces" />
    </>
  );
}

export function CutoutPanel({ doc, commit, api, ai }) {
  if (ai.running) return <AiProgress p={ai.progress} />;
  return (
    <>
      <p className="ie-lead">{AI_MODELS["remove-bg"].does}</p>
      {!doc.cutout ? (
        <button type="button" className="ie-auto" onClick={() => api.aiStart("remove-bg")}><Sparkles aria-hidden="true" />Remove background</button>
      ) : (
        <>
          <Sub>Behind the subject</Sub>
          <Swatches value={doc.bg} onChange={(bg) => commit((d) => ({ ...d, bg }))} allowNone label="Background colour" />
          <p className="ie-note">{doc.bg ? "Filled with a colour." : "See-through. Save as PNG or WebP to keep it."}</p>
          <button type="button" className="ie-link" onClick={() => commit((d) => ({ ...d, cutout: false, bg: null }))}>Bring the background back</button>
        </>
      )}
      <AiResult ai={ai} id="remove-bg" />
      <AiChip label="How this AI works" onClick={() => api.aiInfo("remove-bg")} />
    </>
  );
}

/** Result or error line from the last AI run of this tool. */
function AiResult({ ai, id }) {
  if (ai.running || ai.tool !== id) return null;
  if (ai.error) return <p className="ie-err" role="alert">{ai.error}</p>;
  return ai.msg ? <p className="ie-note ok" role="status">{ai.msg}</p> : null;
}

export function FacesPanel({ opts, setOpts, api, ai }) {
  if (ai.running) return <AiProgress p={ai.progress} />;
  return (
    <>
      <p className="ie-lead">{AI_MODELS.faces.does}</p>
      <button type="button" className="ie-auto" onClick={() => api.aiStart("faces")}><ScanFace aria-hidden="true" />Find and blur faces</button>
      <AiResult ai={ai} id="faces" />
      <Sub>Style</Sub>
      <Chips label="Style" value={opts.redactMode} onChange={(redactMode) => setOpts({ redactMode })}
        items={REDACT_MODES} />
      {opts.redactMode !== "solid" && <div className="ie-gap" />}
      {opts.redactMode !== "solid" && <Range label="Strength" min={10} max={100} value={opts.redactAmount} reset={60} fmt={(v) => v} onChange={(redactAmount) => setOpts({ redactAmount })} />}
      <p className="ie-note">Each face gets its own blur box that you can move, resize or delete. Small, side-on or covered faces can be missed, so always check.</p>
      <AiChip label="How this AI works" onClick={() => api.aiInfo("faces")} />
    </>
  );
}

export function EraserPanel({ opts, setOpts, api, ai, strokes, setStrokes }) {
  if (ai.running) return <AiProgress p={ai.progress} />;
  return (
    <>
      <p className="ie-lead">{AI_MODELS.eraser.does}</p>
      <Range label="Brush size" min={5} max={150} value={opts.eraseSize} reset={40} fmt={(v) => v} onChange={(eraseSize) => setOpts({ eraseSize })} />
      <button type="button" className="ie-auto" disabled={!strokes.length} onClick={() => api.aiStart("eraser")}><WandSparkles aria-hidden="true" />Erase</button>
      {strokes.length > 0 && <button type="button" className="ie-link" onClick={() => setStrokes([])}>Clear what I painted</button>}
      <AiResult ai={ai} id="eraser" />
      <p className="ie-note">Paint over what you want gone, a little past its edges, then press Erase. Only the painted area changes.</p>
      <AiChip label="How this AI works" onClick={() => api.aiInfo("eraser")} />
    </>
  );
}

export const UPSCALE_MAX = 2048; // longest side the upscaler accepts (result at most 4096)

export function UpscalePanel({ doc, api, ai }) {
  if (ai.running) return <AiProgress p={ai.progress} onCancel={ai.tool === "upscale" && !ai.progress?.saving ? api.aiCancel : undefined} />;
  const big = Math.max(doc.w, doc.h) > UPSCALE_MAX;
  const cw = Math.round(doc.crop.w), ch = Math.round(doc.crop.h);
  // Runs on the processor: about 6 seconds per 256 px part (measured), parts step 224 px.
  const n = (v) => (v <= 256 ? 1 : Math.ceil((v - 256) / 224) + 1), secs = n(doc.w) * n(doc.h) * 6;
  const time = secs < 60 ? "under a minute" : secs < 90 ? "about a minute" : `about ${Math.round(secs / 60)} minutes`;
  return (
    <>
      <p className="ie-lead">{AI_MODELS.upscale.does}</p>
      {big ? (
        <p className="ie-note warn">This photo is already large ({doc.w} × {doc.h} px in full). Upscale works on photos up to {UPSCALE_MAX} px on the longest side.</p>
      ) : (
        <>
          <p className="ie-note">{cw} × {ch} px now, {cw * 2} × {ch * 2} px after.</p>
          <button type="button" className="ie-auto" onClick={() => api.aiStart("upscale")}><Scaling aria-hidden="true" />Upscale 2x</button>
          <p className="ie-note">It runs on your processor and takes {time} for this photo. You can cancel at any time.</p>
        </>
      )}
      <AiResult ai={ai} id="upscale" />
      <AiChip label="How this AI works" onClick={() => api.aiInfo("upscale")} />
    </>
  );
}

/* ---------------- right panel ---------------- */

const objLabel = (o) => (o.type === "text" ? o.text.split("\n")[0].slice(0, 28) || "Text" : o.type === "redact" ? `${o.mode === "pixelate" ? "Pixelate" : o.mode === "solid" ? "Solid box" : "Blur"}` : OBJECT_NAMES[o.type] ?? o.type);

export function Layers({ doc, sel, setSel, api, thumb, tab, setTab, hist }) {
  const list = [...doc.objects].reverse();
  const cur = doc.objects.find((o) => o.id === sel);
  return (
    <>
      <div className="ie-tabs wb-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "layers"} onClick={() => setTab("layers")}>Layers</button>
        <button type="button" role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>History</button>
      </div>
      {tab === "layers" ? (
        <div className="ie-rp-body">
          <ul className="ie-layers" aria-label="Layers, top first">
            {list.map((o) => (
              <li key={o.id} aria-selected={o.id === sel}>
                <button type="button" className="ie-layer" onClick={() => setSel(o.id)}>
                  <span className={`ie-lthumb t-${o.type}`} style={{ "--c": o.color ?? o.fill ?? "#3FA7C9" }}>{o.type === "text" ? "Aa" : ""}</span>
                  <span className="ie-lname">{objLabel(o)}<small>{o.type === "redact" ? "Privacy" : OBJECT_NAMES[o.type]}</small></span>
                </button>
                <span className="ie-lacts">
                  <button type="button" className="ie-ib" onClick={() => api.update(o.id, { hidden: !o.hidden })} aria-label={o.hidden ? "Show" : "Hide"} aria-pressed={!!o.hidden}><Eye /></button>
                </span>
              </li>
            ))}
            <li className="ie-base" aria-selected={false}>
              <span className="ie-layer static">
                <img className="ie-lthumb" src={thumb} alt="" width="44" height="32" />
                <span className="ie-lname">{doc.name}<small>Photo · {doc.w} × {doc.h}{doc.cutout ? " · background removed" : ""}</small></span>
              </span>
            </li>
          </ul>
          {cur && (
            <div className="ie-props">
              <p className="ie-sub">Selected: {objLabel(cur)}</p>
              <Range label="Opacity" min={5} max={100} value={Math.round((cur.opacity ?? 1) * 100)} reset={100} fmt={(v) => `${v}%`} onChange={(v) => api.update(cur.id, { opacity: v / 100 }, `op-${cur.id}`)} onDone={api.seal} />
              <div className="ie-row4">
                <button type="button" className="wb-btn ie-tbtn" onClick={() => api.order(cur.id, 1)}><ChevronUp />Forward</button>
                <button type="button" className="wb-btn ie-tbtn" onClick={() => api.order(cur.id, -1)}><ChevronDown />Back</button>
                <button type="button" className="wb-btn ie-tbtn" onClick={() => api.duplicate(cur.id)}><Copy />Copy</button>
                <button type="button" className="wb-btn ie-tbtn danger" onClick={() => api.remove(cur.id)}><Trash2 />Delete</button>
              </div>
            </div>
          )}
          {!list.length && <p className="ie-note pad">Text, drawings, shapes and blur boxes appear here. Each one stays editable until you save.</p>}
        </div>
      ) : (
        <div className="ie-rp-body">
          <ol className="ie-hist">
            <li className={hist.past === 0 ? "on" : ""}>Opened photo</li>
            {Array.from({ length: hist.past }, (_, i) => <li key={i} className={i === hist.past - 1 ? "on" : ""}>Edit {i + 1}</li>)}
            {Array.from({ length: hist.future }, (_, i) => <li key={`f${i}`} className="undone">Undone edit {hist.past + i + 1}</li>)}
          </ol>
          <p className="ie-note pad">Undo with <kbd>⌘Z</kbd> or <kbd>Ctrl Z</kbd>. Your work is saved on this device as you go.</p>
        </div>
      )}
    </>
  );
}
