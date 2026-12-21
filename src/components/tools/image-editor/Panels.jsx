// Picmend editor: left panel contents for each tool, and the right panel (layers, history, selected item).
import { AlignCenter, AlignLeft, AlignRight, ArrowUpRight, Bold, ChevronDown, ChevronUp, Circle, Copy, Eye, FlipHorizontal2, FlipVertical2, Highlighter, Minus, Pencil, RotateCcw, RotateCw, Sparkles, Square, Trash2 } from "lucide-react";
import { ADJUST_KEYS, LABELS, PRESETS } from "../../../lib/image/editor/adjust.js";
import { AI_MODELS } from "../../../lib/image/editor/ai.js";
import { OBJECT_NAMES } from "../../../lib/image/editor/doc.js";
import { RATIOS } from "../../../lib/image/editor/geometry.js";
import { FONTS } from "../../../lib/image/editor/render.js";
import { AiChip, AiProgress } from "./Ai.jsx";

export const COLORS = ["#FFFFFF", "#111111", "#E5484D", "#F5A524", "#F5D90A", "#30A46C", "#3FA7C9", "#6E56CF", "#E93D82"];

/** Range slider with label, live value, double-click to reset, keyboard friendly. */
export function Range({ label, value, min = -100, max = 100, step = 1, onChange, onDone, reset = 0, fmt = (v) => (v > 0 ? `+${v}` : v), id }) {
  const rid = id ?? `ie-r-${label.replace(/\W/g, "")}`;
  return (
    <div className={`ie-range${value !== reset ? " on" : ""}`}>
      <label htmlFor={rid} onDoubleClick={() => { onChange(reset); onDone?.(); }} title="Double-click to reset">{label}</label>
      <output htmlFor={rid}>{fmt(value)}</output>
      <input id={rid} type="range" min={min} max={max} step={step} value={value}
        style={{ "--p": `${((value - min) / (max - min)) * 100}%`, "--z": `${((reset - min) / (max - min)) * 100}%` }}
        onChange={(e) => onChange(+e.target.value)} onPointerUp={onDone} onKeyUp={onDone} onBlur={onDone}
        onDoubleClick={() => { onChange(reset); onDone?.(); }} />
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

const Sub = ({ children }) => <h3 className="ie-sub">{children}</h3>;

/* ---------------- tool panels ---------------- */

export function CropPanel({ doc, commit, opts, setOpts, api }) {
  return (
    <>
      <Sub>Shape</Sub>
      <Chips label="Aspect ratio" value={doc.ratio} onChange={(id) => { const r = RATIOS.find((x) => x.id === id).r; setOpts({ cropRatio: r }); api.ratio(id, r); }} items={RATIOS} />
      <Sub>Straighten</Sub>
      <Range label="Angle" min={-45} max={45} step={0.5} value={doc.angle} fmt={(v) => `${v}°`}
        onChange={(v) => commit((d) => ({ ...d, angle: v }), "angle")} onDone={() => commit(null, "seal")} />
      <Sub>Rotate and flip</Sub>
      <div className="ie-row4">
        <button type="button" className="ie-tbtn" onClick={() => api.turn(-1)}><RotateCcw />Left</button>
        <button type="button" className="ie-tbtn" onClick={() => api.turn(1)}><RotateCw />Right</button>
        <button type="button" className="ie-tbtn" onClick={() => commit((d) => ({ ...d, flipX: !d.flipX }))}><FlipHorizontal2 />Flip</button>
        <button type="button" className="ie-tbtn" onClick={() => commit((d) => ({ ...d, flipY: !d.flipY }))}><FlipVertical2 />Flip</button>
      </div>
      <p className="ie-note">Drag the corners on the photo. {Math.round(doc.crop.w)} × {Math.round(doc.crop.h)} px.</p>
      <button type="button" className="ie-link" onClick={api.resetCrop}>Reset crop</button>
      <span hidden>{opts.cropRatio}</span>
    </>
  );
}

export function AdjustPanel({ doc, commit, api }) {
  const set = (k) => (v) => commit((d) => ({ ...d, adjust: { ...d.adjust, [k]: v } }), `adj-${k}`);
  const seal = () => commit(null, "seal");
  return (
    <>
      <button type="button" className="ie-auto" onClick={api.auto}><Sparkles aria-hidden="true" />Auto enhance</button>
      {ADJUST_KEYS.map((k) => <Range key={k} label={LABELS[k]} value={doc.adjust[k]} onChange={set(k)} onDone={seal} />)}
      <p className="ie-note">Double-click a slider to reset it. Hold <kbd>\</kbd> or the compare button to see the original.</p>
      <button type="button" className="ie-link" onClick={() => commit((d) => ({ ...d, adjust: Object.fromEntries(ADJUST_KEYS.map((k) => [k, 0])) }))}>Reset all</button>
    </>
  );
}

export function FiltersPanel({ doc, commit, thumbs }) {
  return (
    <>
      <div className="ie-presets" role="radiogroup" aria-label="Filters">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={doc.preset === p.id} onClick={() => commit((d) => ({ ...d, preset: p.id, strength: d.preset === p.id ? d.strength : 1 }))}>
            <img src={thumbs[p.id]} alt="" width="84" height="84" />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      {doc.preset !== "none" && (
        <Range label="Strength" min={0} max={100} value={Math.round(doc.strength * 100)} reset={100} fmt={(v) => `${v}%`}
          onChange={(v) => commit((d) => ({ ...d, strength: v / 100 }), "strength")} onDone={() => commit(null, "seal")} />
      )}
    </>
  );
}

export function TextPanel({ obj, update, opts, setOpts, api }) {
  const o = obj ?? opts.text;
  const set = (patch, tag) => (obj ? update(obj.id, patch, tag) : setOpts({ text: { ...opts.text, ...patch } }));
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
        {[["left", <AlignLeft key="l" />], ["center", <AlignCenter key="c" />], ["right", <AlignRight key="r" />]].map(([a, ic]) => (
          <button key={a} type="button" aria-pressed={(o.align ?? "left") === a} onClick={() => set({ align: a })} title={`Align ${a}`}>{ic}</button>
        ))}
      </div>
      {obj && <Range label="Size" min={6} max={Math.max(400, Math.round(obj.size * 2))} value={Math.round(obj.size)} reset={Math.round(obj.size)} fmt={(v) => `${v}px`} onChange={(size) => set({ size }, `sz-${obj.id}`)} onDone={api.seal} />}
      <p className="ie-note">{obj ? "Drag the text to move it. Drag a corner to resize." : "Tap the photo where the text should go."}</p>
    </>
  );
}

export function DrawPanel({ opts, setOpts }) {
  return (
    <>
      <Chips label="Brush" value={opts.marker ? "marker" : "pen"} onChange={(v) => setOpts({ marker: v === "marker" })}
        items={[{ id: "pen", label: "Pen", icon: <Pencil /> }, { id: "marker", label: "Highlighter", icon: <Highlighter /> }]} />
      <Sub>Colour</Sub>
      <Swatches value={opts.drawColor} onChange={(drawColor) => setOpts({ drawColor })} />
      <Range label="Size" min={1} max={60} value={opts.drawWidth} reset={6} fmt={(v) => v} onChange={(drawWidth) => setOpts({ drawWidth })} />
      <p className="ie-note">Draw on the photo with a finger, pen or mouse. Each stroke can be moved or deleted later.</p>
    </>
  );
}

export function ShapesPanel({ opts, setOpts, obj, update, api }) {
  const set = (p) => { setOpts(p); if (obj && obj.type !== "redact") update(obj.id, { ...(p.shapeColor ? { color: p.shapeColor, fill: obj.fill ? p.shapeColor : null } : {}) }); };
  return (
    <>
      <Chips label="Shape" value={opts.shape} onChange={(shape) => setOpts({ shape })}
        items={[{ id: "arrow", label: "Arrow", icon: <ArrowUpRight /> }, { id: "rect", label: "Box", icon: <Square /> }, { id: "ellipse", label: "Circle", icon: <Circle /> }, { id: "line", label: "Line", icon: <Minus /> }]} />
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

export function RedactPanel({ opts, setOpts, obj, update, api }) {
  const set = (p) => { setOpts(p); if (obj?.type === "redact") update(obj.id, { ...(p.redactMode ? { mode: p.redactMode } : {}), ...(p.redactAmount ? { amount: p.redactAmount } : {}) }, "redact"); };
  return (
    <>
      <Chips label="Style" value={opts.redactMode} onChange={(redactMode) => set({ redactMode })}
        items={[{ id: "blur", label: "Blur" }, { id: "pixelate", label: "Pixelate" }, { id: "solid", label: "Solid box" }]} />
      {opts.redactMode !== "solid" && <Range label="Strength" min={10} max={100} value={opts.redactAmount} reset={60} fmt={(v) => v} onChange={(redactAmount) => set({ redactAmount })} onDone={api.seal} />}
      <p className="ie-note">Drag a box over faces, number plates, names or anything private. Saved images contain only the hidden version.</p>
      <div className="ie-soon"><AiChip label="Hide faces automatically" onClick={() => api.aiInfo("faces")} /><span>Coming soon</span></div>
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
      {ai.error && <p className="ie-err" role="alert">{ai.error}</p>}
      <AiChip label="How this AI works" onClick={() => api.aiInfo("remove-bg")} />
    </>
  );
}

export function AiSoonPanel({ id, api }) {
  const m = AI_MODELS[id];
  return (
    <>
      <p className="ie-lead">{m.does}</p>
      <p className="ie-soon-tag">Coming soon</p>
      <p className="ie-note">When it arrives it will run on your device like everything else here: about {m.size.wasm} MB downloaded once, your photo never uploaded.</p>
      <AiChip label="What it will use" onClick={() => api.aiInfo(id)} />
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
      <div className="ie-tabs" role="tablist">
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
              <h3 className="ie-sub">Selected: {objLabel(cur)}</h3>
              <Range label="Opacity" min={5} max={100} value={Math.round((cur.opacity ?? 1) * 100)} reset={100} fmt={(v) => `${v}%`} onChange={(v) => api.update(cur.id, { opacity: v / 100 }, `op-${cur.id}`)} onDone={api.seal} />
              <div className="ie-row4">
                <button type="button" className="ie-tbtn" onClick={() => api.order(cur.id, 1)}><ChevronUp />Forward</button>
                <button type="button" className="ie-tbtn" onClick={() => api.order(cur.id, -1)}><ChevronDown />Back</button>
                <button type="button" className="ie-tbtn" onClick={() => api.duplicate(cur.id)}><Copy />Copy</button>
                <button type="button" className="ie-tbtn danger" onClick={() => api.remove(cur.id)}><Trash2 />Delete</button>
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
