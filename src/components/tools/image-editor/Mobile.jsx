// Picmend editor on phones and small tablets: one bar at a time under the photo (beside it in landscape).
// Main bar -> tap a tool -> a row of its controls with ONE control showing -> Cancel or Done.
// Every edit goes through the same setters as the desktop panels (Panels.jsx); nothing is reimplemented here.
import { ALargeSmall, AlignLeft, Aperture, Baseline, Blend, Brush, Check, Contrast, Droplet, Ellipsis, FlipHorizontal2, FlipVertical2, Info, Layers as LayersIcon, Maximize, Moon, PaintBucket, Palette, Plus, Ratio, RotateCcw, RotateCw, Ruler, ScanFace, Scaling, Shapes, Sparkles, SquareSplitHorizontal, Sun, SunMedium, Thermometer, Trash2, Type, Undo2, WandSparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ADJUST_KEYS, LABELS, PRESETS } from "../../../lib/image/editor/adjust.js";
import { AI_MODELS } from "../../../lib/image/editor/ai.js";
import { RATIOS } from "../../../lib/image/editor/geometry.js";
import { fontOf, FONTS } from "../../../lib/image/editor/render.js";
import { AiProgress } from "./Ai.jsx";
import { ALIGNS, BRUSHES, Chips, Range, REDACT_MODES, resetAdjust, setAdjust, setAngle, setPreset, setRatio, setRedact, setShape, setStrength, setText, SHAPES, Swatches, UPSCALE_MAX } from "./Panels.jsx";

const ADJ_ICONS = { exposure: Sun, contrast: Contrast, highlights: SunMedium, shadows: Moon, saturation: Droplet, warmth: Thermometer, tint: Palette, vignette: Aperture };
const AI_ID = { cutout: "remove-bg", eraser: "eraser", upscale: "upscale", faces: "faces" };

/**
 * The controls of a tool, as data. Each item is a button in the row and is one of:
 *   { act }              does something at once
 *   { slider | node }    becomes the one control on show (with `reset` when it has a neutral value)
 * `on` puts a dot on it (changed). `fixed` is a control shown whatever is picked; `intro` shows until one is picked.
 */
function controlsOf(tool, p) {
  const { doc, commit, opts, setOpts, api, obj, thumbs, strokes, setStrokes, textSize, openSheet } = p;
  const del = obj && { id: "delete", label: "Delete", icon: Trash2, act: () => api.remove(obj.id) };
  const how = (id) => ({ id: "how", label: "How it works", icon: Info, act: () => api.aiInfo(id) });
  switch (tool) {
    case "crop": return { items: [
      { id: "ratio", label: "Ratio", icon: Ratio, on: doc.ratio !== "free", node: <Chips label="Aspect ratio" value={doc.ratio} onChange={setRatio(setOpts, api)} items={RATIOS} /> },
      { id: "angle", label: "Straighten", icon: Ruler, on: !!doc.angle, slider: { label: "Straighten", min: -45, max: 45, step: 0.5, value: doc.angle, reset: 0, fmt: (v) => `${v}°`, onChange: setAngle(commit) } },
      { id: "left", label: "Left", icon: RotateCcw, act: () => api.turn(-1) },
      { id: "right", label: "Right", icon: RotateCw, act: () => api.turn(1) },
      { id: "fx", label: "Flip", icon: FlipHorizontal2, on: doc.flipX, act: () => commit((d) => ({ ...d, flipX: !d.flipX })) },
      { id: "fy", label: "Flip vertical", icon: FlipVertical2, on: doc.flipY, act: () => commit((d) => ({ ...d, flipY: !d.flipY })) },
      { id: "reset", label: "Reset crop", icon: Undo2, act: api.resetCrop },
    ] };
    case "adjust": return { items: [
      { id: "auto", label: "Auto", icon: Sparkles, act: api.auto },
      ...ADJUST_KEYS.map((k) => ({ id: k, label: LABELS[k], icon: ADJ_ICONS[k], on: !!doc.adjust[k], slider: { label: LABELS[k], value: doc.adjust[k], reset: 0, onChange: setAdjust(commit, k) } })),
      ADJUST_KEYS.some((k) => doc.adjust[k]) && { id: "all", label: "Reset all", icon: Undo2, act: () => resetAdjust(commit) },
    ] };
    case "filters": return {
      items: PRESETS.map((f) => ({ id: f.id, label: f.name, img: thumbs[f.id], checked: doc.preset === f.id, act: () => setPreset(commit, f.id) })),
      fixed: doc.preset === "none" ? { node: <p className="ie-hint">Pick a look. You can set how strong it is here.</p> }
        : { slider: { label: "Strength", min: 0, max: 100, value: Math.round(doc.strength * 100), reset: 100, fmt: (v) => `${v}%`, onChange: setStrength(commit) } },
    };
    case "text": {
      const o = obj ?? opts.text, set = setText(p);
      return {
        intro: obj ? null : { node: <p className="ie-hint">Tap the photo where the text should go, or press Add text.</p> },
        items: [
          { id: "add", label: "Add text", icon: Plus, act: api.addText },
          obj && { id: "words", label: "Words", icon: Type, node: <textarea id="ie-text-input" className="ie-words" rows={1} value={obj.text} aria-label="Words" onChange={(e) => set({ text: e.target.value }, `txt-${obj.id}`)} onBlur={() => api.seal()} /> },
          obj && { id: "size", label: "Size", icon: ALargeSmall, slider: { label: "Text size", min: 6, max: Math.max(400, textSize * 4), value: Math.round(obj.size), reset: textSize, fmt: (v) => `${v}px`, onChange: (size) => set({ size }, `sz-${obj.id}`) } },
          { id: "font", label: "Font", icon: Baseline, act: () => openSheet("font") },
          { id: "color", label: "Colour", icon: Palette, node: <Swatches value={o.color} onChange={(color) => set({ color })} /> },
          { id: "bg", label: "Behind", icon: PaintBucket, on: !!o.bgColor, node: <Swatches value={o.bgColor} onChange={(bgColor) => set({ bgColor })} allowNone label="Text background" /> },
          { id: "style", label: "Style", icon: Blend, node: (
            <div className="ie-chips" role="group" aria-label="Text style">
              {[["bold", "Bold"], ["stroke", "Outline"], ["shadow", "Shadow"]].map(([k, l]) => <button key={k} type="button" aria-pressed={!!o[k]} onClick={() => set({ [k]: !o[k] })}>{l}</button>)}
            </div>) },
          { id: "align", label: "Align", icon: AlignLeft, node: <Chips label="Align" value={o.align ?? "left"} onChange={(align) => set({ align })} items={ALIGNS.map(([id, icon]) => ({ id, icon, label: id[0].toUpperCase() + id.slice(1) }))} /> },
          del,
        ],
      };
    }
    case "draw": return { items: [
      { id: "size", label: "Size", icon: Brush, slider: { label: "Size", min: 1, max: 60, value: opts.drawWidth, reset: 6, fmt: (v) => v, onChange: (drawWidth) => setOpts({ drawWidth }) } },
      { id: "brush", label: "Brush", icon: Baseline, node: <Chips label="Brush" value={opts.marker ? "marker" : "pen"} onChange={(v) => setOpts({ marker: v === "marker" })} items={BRUSHES} /> },
      { id: "color", label: "Colour", icon: Palette, node: <Swatches value={opts.drawColor} onChange={(drawColor) => setOpts({ drawColor })} /> },
      del,
    ] };
    case "shapes": return { items: [
      { id: "shape", label: "Shape", icon: Shapes, node: <Chips label="Shape" value={opts.shape} onChange={(shape) => setOpts({ shape })} items={SHAPES} /> },
      { id: "color", label: "Colour", icon: Palette, node: <Swatches value={opts.shapeColor} onChange={(shapeColor) => setShape(p)({ shapeColor })} /> },
      { id: "width", label: "Thickness", icon: Brush, slider: { label: "Thickness", min: 1, max: 40, value: opts.shapeWidth, reset: 6, fmt: (v) => v, onChange: (shapeWidth) => setOpts({ shapeWidth }) } },
      (opts.shape === "rect" || opts.shape === "ellipse") && { id: "fill", label: "Filled", icon: PaintBucket, on: opts.shapeFill, act: () => setOpts({ shapeFill: !opts.shapeFill }) },
      del,
    ] };
    case "redact": case "faces": {
      const set = tool === "faces" ? setOpts : setRedact(p);
      const find = { id: "find", label: tool === "faces" ? "Find faces" : "Faces (AI)", icon: ScanFace, act: () => api.aiStart("faces") };
      const strength = opts.redactMode !== "solid" && { id: "amount", label: "Strength", icon: Blend, slider: { label: "Strength", min: 10, max: 100, value: opts.redactAmount, reset: 60, fmt: (v) => v, onChange: (redactAmount) => set({ redactAmount }) } };
      const mode = { id: "mode", label: "Style", icon: Droplet, node: <Chips label="Style" value={opts.redactMode} onChange={(redactMode) => set({ redactMode })} items={REDACT_MODES} /> };
      if (tool === "faces") return { items: [find, mode, strength, how("faces")], intro: { node: <p className="ie-hint">Blurs every face it finds. Small or covered faces can be missed, so always check.</p> } };
      const brush = opts.redactShape === "brush";
      return { items: [
        { id: "way", label: "Tool", icon: Brush, node: <Chips label="Tool" value={brush ? "brush" : "box"} onChange={(redactShape) => setOpts({ redactShape })} items={[{ id: "brush", label: "Paint" }, { id: "box", label: "Draw a box" }]} /> },
        brush && { id: "size", label: "Brush size", icon: Maximize, slider: { label: "Brush size", min: 10, max: 200, value: opts.redactSize, reset: 60, fmt: (v) => v, onChange: (redactSize) => setOpts({ redactSize }) } },
        mode, strength, find, del,
      ] };
    }
    case "cutout": return doc.cutout ? { items: [
      { id: "bg", label: "Behind", icon: PaintBucket, on: !!doc.bg, node: <Swatches value={doc.bg} onChange={(bg) => commit((d) => ({ ...d, bg }))} allowNone label="Background colour" /> },
      { id: "back", label: "Bring back", icon: Undo2, act: () => commit((d) => ({ ...d, cutout: false, bg: null })) },
      how("remove-bg"),
    ] } : { items: [{ id: "go", label: "Remove", icon: Sparkles, main: true, act: () => api.aiStart("remove-bg") }, how("remove-bg")], intro: { node: <p className="ie-hint">{AI_MODELS["remove-bg"].does}</p> } };
    case "eraser": return { items: [
      { id: "size", label: "Brush size", icon: Brush, slider: { label: "Brush size", min: 5, max: 150, value: opts.eraseSize, reset: 40, fmt: (v) => v, onChange: (eraseSize) => setOpts({ eraseSize }) } },
      { id: "go", label: "Erase", icon: WandSparkles, main: true, off: !strokes.length, act: () => api.aiStart("eraser") },
      { id: "clear", label: "Clear paint", icon: Undo2, off: !strokes.length, act: () => setStrokes([]) },
      how("eraser"),
    ] };
    case "upscale": {
      const big = Math.max(doc.w, doc.h) > UPSCALE_MAX, w = Math.round(doc.crop.w), h = Math.round(doc.crop.h);
      return { items: [{ id: "go", label: "Upscale 2x", icon: Scaling, main: true, off: big, act: () => api.aiStart("upscale") }, how("upscale")],
        intro: { node: <p className="ie-hint">{big ? `This photo is already large. Upscale works up to ${UPSCALE_MAX} px on the longest side.` : `${w} × ${h} px now, ${w * 2} × ${h * 2} px after. It can take a few minutes.`}</p> } };
    }
    default: return { items: [] };
  }
}

/** Hold to see the original. */
export function Before({ compare, setCompare }) {
  const off = () => setCompare(false);
  return (
    <button type="button" className="ie-ib ie-cmp" aria-pressed={compare} aria-label="Hold to compare with the original" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => setCompare(true)} onPointerUp={off} onPointerCancel={off} onPointerLeave={off} onKeyDown={(e) => e.key === " " && setCompare(true)} onKeyUp={off} onBlur={off}>
      <SquareSplitHorizontal aria-hidden="true" /><span>Before</span>
    </button>
  );
}

function RowButton({ it, current, onClick }) {
  const pressed = it.checked !== undefined ? it.checked : undefined;
  return (
    <button type="button" className={`ie-tool${it.main ? " main" : ""}${it.img ? " pic" : ""}`} disabled={it.off} aria-current={current || undefined} aria-pressed={pressed} onClick={onClick}>
      {it.img ? <img src={it.img} alt="" width="44" height="44" /> : <it.icon aria-hidden="true" />}
      <span>{it.label}</span>
      {it.on && <i className="ie-dot"><span className="ie-sr">changed</span></i>}
    </button>
  );
}

/** The bar under (or beside) the photo. `session` is set while a tool is open. */
export function MobileBar({ tools, tool, name, session, aiMenu, setAiMenu, setTool, onCancel, onDone, onFit, compare, setCompare, openSheet, ctl, setCtl, panel }) {
  const row = useRef(null);
  useEffect(() => { row.current?.scrollTo(0, 0); }, [tool, session, aiMenu]);

  if (!session) {
    const list = tools.filter((t) => !t.group && t.id !== "select" && !!t.ai === aiMenu);
    return (
      <div className="ie-mob">
        <nav className="ie-mbar" ref={row} aria-label={aiMenu ? "AI tools, run on your device" : "Tools"}>
          {aiMenu && <button type="button" className="ie-tool" onClick={() => setAiMenu(false)}><X aria-hidden="true" /><span>Close</span></button>}
          {list.map((t) => <button key={t.id} type="button" className="ie-tool" onClick={() => setTool(t.id)}><t.icon aria-hidden="true" /><span>{t.name}</span></button>)}
          {!aiMenu && <>
            <button type="button" className="ie-tool" onClick={() => setAiMenu(true)}><Sparkles aria-hidden="true" /><span>AI</span></button>
            <button type="button" className="ie-tool" onClick={() => openSheet("layers")}><LayersIcon aria-hidden="true" /><span>Layers</span></button>
            <button type="button" className="ie-tool" onClick={() => openSheet("more")}><Ellipsis aria-hidden="true" /><span>More</span></button>
          </>}
        </nav>
      </div>
    );
  }

  const { items: all, fixed, intro } = controlsOf(tool, { ...panel, openSheet });
  const items = all.filter(Boolean), { ai } = panel;
  const cur = fixed ?? items.find((i) => i.id === ctl && !i.act) ?? intro ?? items.find((i) => !i.act);
  const s = cur?.slider;
  const aiHere = AI_ID[tool] === ai.tool || (tool === "redact" && ai.tool === "faces");
  return (
    <div className="ie-mob open">
      <div className="ie-ctl" role="group" aria-label={`${name} control`}>
        {ai.running ? <AiProgress p={ai.progress} onCancel={ai.tool === "upscale" && !ai.progress?.saving ? panel.api.aiCancel : undefined} />
          : aiHere && (ai.error || ai.msg) && !ctl ? <p className={ai.error ? "ie-err" : "ie-hint ok"} role={ai.error ? "alert" : "status"}>{ai.error ?? ai.msg}</p>
          : s ? <>
              <Range key={cur.id ?? "fixed"} {...s} onDone={panel.api.seal} />
              <button type="button" className="ie-reset" disabled={s.value === s.reset} onClick={() => { s.onChange(s.reset); panel.api.seal(); }}>Reset</button>
            </> : cur?.node}
      </div>
      <div className="ie-mbar" ref={row} role="group" aria-label={`${name} controls`}>
        {items.map((it) => <RowButton key={it.id} it={it} current={!fixed && cur?.id === it.id} onClick={() => (it.act ? it.act() : setCtl(it.id))} />)}
      </div>
      <div className="ie-tbar">
        <button type="button" className="ie-ib" onClick={onCancel} aria-label={`Cancel ${name}`}><X aria-hidden="true" /></button>
        <p>{name}{tool === "crop" && <small>{Math.round(panel.doc.crop.w)} × {Math.round(panel.doc.crop.h)}</small>}</p>
        <button type="button" className="ie-ib" onClick={onFit} aria-label="Fit to screen"><Maximize aria-hidden="true" /></button>
        <Before compare={compare} setCompare={setCompare} />
        <button type="button" className="ie-ib ie-done" onClick={onDone} aria-label={`Done with ${name}`}><Check aria-hidden="true" /></button>
      </div>
    </div>
  );
}

/** Short sheet from the bottom. Closes with its button, Escape, a tap outside, or by dragging its header down. */
export function Sheet({ title, onClose, scrim = true, children }) {
  const [dy, setDy] = useState(0);
  const from = useRef(null), x = useRef(null);
  useEffect(() => { const was = document.activeElement; x.current?.focus({ preventScroll: true }); return () => was?.isConnected && was.focus({ preventScroll: true }); }, []);
  const end = (e) => { if (from.current === null) return; const far = e.clientY - from.current > 70; from.current = null; setDy(0); if (far && e.type === "pointerup") onClose(); };
  return (
    <>
      {scrim && <button type="button" className="ie-scrim2" aria-label={`Close ${title.toLowerCase()}`} tabIndex={-1} onClick={onClose} />}
      <section className="ie-short" role="dialog" aria-label={title} style={dy ? { transform: `translateY(${dy}px)` } : undefined}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
        <div className="ie-short-h" onPointerDown={(e) => { if (e.target.closest("button")) return; from.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => from.current !== null && setDy(Math.max(0, e.clientY - from.current))} onPointerUp={end} onPointerCancel={end}>
          <h2>{title}</h2>
          <button ref={x} type="button" className="ie-ib" onClick={onClose} aria-label={`Close ${title.toLowerCase()} sheet`}><X aria-hidden="true" /></button>
        </div>
        <div className="ie-short-b">{children}</div>
      </section>
    </>
  );
}

export function FontList({ panel, onPick }) {
  const o = panel.obj ?? panel.opts.text, set = setText(panel);
  return (
    <div className="ie-list" role="radiogroup" aria-label="Font">
      {FONTS.map((f) => {
        const css = fontOf(f.id);
        return <button key={f.id} type="button" role="radio" aria-checked={o.font === f.id} onClick={() => { set({ font: f.id }); onPick(); }} style={{ fontFamily: css.css, fontWeight: css.weight, fontStyle: css.italic ? "italic" : undefined }}>{f.label}{o.font === f.id && <Check aria-hidden="true" />}</button>;
      })}
    </div>
  );
}
