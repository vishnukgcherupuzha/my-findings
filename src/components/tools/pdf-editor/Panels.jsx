import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, GripVertical, RotateCw, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { FONTS, HIGHLIGHTS, KINDS, MOD, SWATCHES, kindOf, labelOf, round } from "./util.js";
import { NumGesture } from "./numGesture.js";
import { ColorField, NumberField, Segmented, Select, Slider, SwitchRow, Tip, TipProvider } from "./ui.jsx";
import { Icons } from "./icons.js";
import { tableOps, tableWidth } from "./table.js";
import { cropImgCss, cropOf, hasCrop } from "../../../lib/pdf/convert.js";
import { cssObj } from "./util.js";
import { SheetHead } from "./mobile.jsx";
import EngageRow from "../EngageRow.jsx";

/** Scale (keeping shape) and centre an image item inside its page. */
function fitToPage(it, page) {
  const s = Math.min(page.w / it.w, page.h / it.h), w = it.w * s, h = it.h * s;
  return { x: round((page.w - w) / 2), y: round((page.h - h) / 2), w: round(w), h: round(h), angle: 0 };
}

/** Undo a crop: grow the box back to the full image, keeping the visible part where it is. */
function uncrop(it) {
  const c = cropOf(it), fw = it.w / (1 - c.l - c.r), fh = it.h / (1 - c.t - c.b);
  return { x: round(it.x - c.l * fw), y: round(it.y - c.t * fh), w: round(fw), h: round(fh), crop: null, cropping: false };
}

/** Live thumbnail for pages built from images (no rendered background): shows crops and moves immediately. */
function MiniPage({ p }) {
  const pc = (n, d) => `${(n / d) * 100}%`;
  return (
    <span className="pe-mini">
      {p.items.filter((it) => it.type === "image" && !it.hidden).map((it) => (
        <span key={it.id} style={{ left: pc(it.x, p.w), top: pc(it.y, p.h), width: pc(it.w, p.w), height: pc(it.h, p.h), opacity: it.opacity ?? 1, transform: it.angle ? `rotate(${it.angle}deg)` : undefined }}>
          <img src={it.src} alt="" style={hasCrop(it) ? cssObj(cropImgCss(it)) : undefined} />
        </span>
      ))}
    </span>
  );
}

/** Thumbnail of a reflowed page: the original thumbnail cut into the same slices as the page background. */
function SliceThumb({ p }) {
  const pc = (n) => `${(n / p.h) * 100}%`;
  return (
    <span className="pe-mini">
      {p.slices.map((s, i) => s.fill
        ? <img key={i} src={s.fill} alt="" style={{ position: "absolute", left: 0, width: "100%", top: pc(s.y), height: pc(s.h) }} />
        : <span key={i} style={{ position: "absolute", left: 0, width: "100%", top: pc(s.y), height: pc(s.h), overflow: "hidden" }}>
          <img src={p.thumb} alt="" style={{ position: "absolute", left: 0, width: "100%", maxWidth: "none", height: `${(p.h / s.h) * 100}%`, top: `${(-s.sy / s.h) * 100}%` }} />
        </span>)}
    </span>
  );
}

/* ---------------- Left: pages + layers ---------------- */

/* Phone: drag a page by its handle. The row under the finger shows where it will land. */
function usePageDrag(api) {
  const [drag, setDrag] = useState(null); // { from, to }
  const start = (e, from) => {
    e.preventDefault();
    const list = e.currentTarget.closest(".pe-left");
    let to = from, x = e.clientX, y = e.clientY;
    const find = () => {
      const i = [...list.querySelectorAll(".pe-thumb")].findIndex((r) => { const b = r.getBoundingClientRect(); return y >= b.top && y <= b.bottom && x >= b.left && x <= b.right; });
      if (i >= 0 && i !== to) { to = i; setDrag({ from, to }); }
    };
    setDrag({ from, to });
    const move = (ev) => { x = ev.clientX; y = ev.clientY; find(); };
    // Keep scrolling while the finger rests near the top or bottom of the sheet.
    const t = setInterval(() => {
      const b = list.getBoundingClientRect();
      const d = y < b.top + 90 ? -10 : y > b.bottom - 110 ? 10 : 0;
      if (d) { list.scrollTop += d; find(); }
    }, 16);
    const end = (ev) => {
      clearInterval(t);
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      setDrag(null);
      if (ev.type === "pointerup" && to !== from) api.movePage(from, to - from);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  };
  return [drag, start];
}

/** `mobile`: shown as a bottom sheet, one list at a time (`tab` picks it), with bigger page rows. */
export function LeftPanel({ doc, sel, view, api, goPage, mobile, tab: sheetTab, onClose }) {
  const [deskTab, setTab] = useState("pages");
  const tab = mobile ? sheetTab : deskTab;
  const [drag, startDrag] = usePageDrag(api);
  const [q, setQ] = useState("");
  const pi = view;
  const page = doc.pages[pi];
  const layers = [...(page?.items || [])].reverse().filter((it) => !q || labelOf(it).toLowerCase().includes(q.toLowerCase()));

  return (
    <aside className="pe-left" aria-label="Pages and layers">
      {mobile ? <SheetHead title={tab === "pages" ? "Pages" : `Layers on page ${pi + 1}`} onClose={onClose} /> : <div className="pe-tabs"><div className="wb-seg" role="tablist">
        <button role="tab" aria-selected={tab === "pages"} className={tab === "pages" ? "on" : ""} onClick={() => setTab("pages")}>Pages <span>{doc.pages.length}</span></button>
        <button role="tab" aria-selected={tab === "layers"} className={tab === "layers" ? "on" : ""} onClick={() => setTab("layers")}>Layers <span>{page?.items.length || 0}</span></button>
      </div></div>}

      {tab === "pages" ? (
        <div className="pe-pages">
          {doc.pages.map((p, i) => (
            <div key={p.id} className={`pe-thumb wb-tile${i === pi ? " on" : ""}${drag?.from === i ? " dragging" : drag?.to === i ? (drag.to > drag.from ? " drop-after" : " drop-before") : ""}`}>
              <button type="button" className="pe-thumb-img" onClick={() => goPage(i)} aria-label={`Go to page ${i + 1}`} style={{ aspectRatio: `${p.w} / ${p.h}` }}>
                {!p.bg && p.items.some((it) => it.type === "image") ? <MiniPage p={p} /> : p.slices && p.thumb ? <SliceThumb p={p} /> : p.thumb ? <img src={p.thumb} alt="" /> : <span className="blank">Blank</span>}
                {p.items.some((it) => !it.origin) && <em title="Has added elements">edited</em>}
              </button>
              <div className="pe-thumb-bar">
                <span>{mobile && "Page "}{i + 1}</span>
                {mobile && <button type="button" className="grip" aria-label={`Drag page ${i + 1} to reorder`} onPointerDown={(e) => startDrag(e, i)}><GripVertical size={18} aria-hidden="true" /></button>}
                <div className="acts">
                  <button type="button" title="Move up" disabled={i === 0} onClick={() => api.movePage(i, -1)}><ArrowUp size={14} aria-hidden="true" /></button>
                  <button type="button" title="Move down" disabled={i === doc.pages.length - 1} onClick={() => api.movePage(i, 1)}><ArrowDown size={14} aria-hidden="true" /></button>
                  {mobile && <button type="button" title="Rotate page" onClick={() => api.rotatePage(i)}><RotateCw size={14} aria-hidden="true" /></button>}
                  <button type="button" title="Duplicate page" onClick={() => api.duplicatePage(i)}><Copy size={14} aria-hidden="true" /></button>
                  <button type="button" title="Delete page" disabled={doc.pages.length < 2} onClick={() => api.deletePage(i)}><X size={14} aria-hidden="true" /></button>
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="pe-addpage" onClick={() => api.addPage(pi)}>+ Blank page after {pi + 1}</button>
        </div>
      ) : (
        <div className="pe-layers">
          <input className="pe-search" type="search" placeholder={`Find on page ${pi + 1}`} value={q} onChange={(e) => setQ(e.target.value)} />
          <ul>
            {layers.map((it) => {
              const on = sel.page === pi && sel.ids.includes(it.id);
              return (
                <li key={it.id} className={`${on ? "on" : ""}${it.hidden ? " hid" : ""}`}>
                  <button type="button" className="pick" title={labelOf(it)} onClick={(e) => api.select(pi, [it.id], e.shiftKey)}>
                    <i className={`ico k-${kindOf(it)}`}>{KINDS[kindOf(it)]?.icon}</i>
                    <span>{labelOf(it)}</span>
                  </button>
                  <button type="button" className="eye" title={it.hidden ? "Show" : "Hide"} aria-pressed={!!it.hidden} onClick={() => api.update(pi, [it.id], { hidden: !it.hidden })}>
                    {it.hidden ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
            {!layers.length && <li className="empty">{q ? "No matches on this page." : mobile ? "Nothing on this page yet." : "Nothing on this page yet. Press T and click to add text."}</li>}
          </ul>
        </div>
      )}
    </aside>
  );
}

/* ---------------- Right: inspector ---------------- */

function Section({ title, children, aside }) {
  return (
    <section className="pe-sec">
      <header><h3>{title}</h3>{aside}</header>
      {children}
    </section>
  );
}

/* A labelled row: fixed-width label column, control fills the rest. Keeps every row on one grid. */
const Field = ({ label, children }) => (
  <div className="pe-field"><span className="pe-field-label">{label}</span><div className="pe-field-ctl">{children}</div></div>
);

const ORIGINAL = "__original";

/** `mobile`: a bottom sheet with the selected element's properties, or find and replace when `find` is set. */
export function Inspector({ doc, sel, view, api, onExport, mobile, find, onClose }) {
  const page = doc.pages[sel.page];
  const items = page ? page.items.filter((it) => sel.ids.includes(it.id)) : [];
  const it = items.length === 1 ? items[0] : null;
  // During a number gesture (scrub, hold, typing) the first change checkpoints and the rest are live.
  const gesture = useRef({ on: false, dirty: false });
  const numCtx = useMemo(() => ({
    begin: () => { gesture.current = { on: true, dirty: false }; },
    end: () => { gesture.current = { on: false, dirty: false }; },
  }), []);
  const set = (patch) => {
    const gs = gesture.current;
    if (gs.on && !gs.dirty) { api.checkpoint(); gs.dirty = true; }
    api.update(sel.page, sel.ids, patch, gs.on ? { history: false } : undefined);
  };
  // Colour edits: checkpoint when a picker opens, then live updates without new undo steps.
  const color = (key, map = (c) => c) => ({
    onOpen: () => api.checkpoint(),
    onChange: (c, o) => api.update(sel.page, sel.ids, { [key]: map(c) }, o?.live ? { history: false } : undefined),
  });

  if (mobile && find) return (
    <aside className="pe-right" aria-label="Find and replace">
      <SheetHead title="Find and replace" onClose={onClose} />
      <section className="pe-sec"><FindReplace doc={doc} api={api} /></section>
    </aside>
  );
  if (mobile && !items.length) return <aside className="pe-right" aria-label="Properties" />;
  if (!items.length) return <DocPanel doc={doc} view={view} api={api} onExport={onExport} />;

  const kind = it ? kindOf(it) : null;
  const isKnownFont = it?.type === "text" && FONTS.some((f) => f.value === it.font);
  const fontOptions = [
    ...(it?.origFont ? [{ value: ORIGINAL, label: "Original (from PDF)", style: { fontFamily: it.origFont } }] : []),
    ...FONTS.map((f) => ({ value: f.value, label: f.label, style: { fontFamily: f.value } })),
  ];
  const styleValue = it ? ["bold", "italic", "underline"].filter((k) => it[k]) : [];
  const fitOn = !!it?.boxH && it?.autoFit !== false;

  return (
    <aside className="pe-right" aria-label="Properties">
      <NumGesture.Provider value={numCtx}><TipProvider>
        {mobile && <SheetHead title={it ? KINDS[kind].name : `${items.length} elements`} onClose={onClose} />}
        {!mobile && <div className="pe-ihead">
          <span className={`ico k-${kind || "multi"}`}>{kind ? KINDS[kind].icon : items.length}</span>
          <div>
            <strong>{it ? KINDS[kind].name : `${items.length} elements`}</strong>
            <small>{it?.origin ? "From the original PDF" : it ? "Added by you" : `On page ${sel.page + 1}`}</small>
          </div>
        </div>}

        {it?.type === "text" && (
          <>
            <Section title="Text">
              <textarea className="pe-text" rows={Math.min(6, it.text.split("\n").length + 1)} value={it.text}
                onFocus={() => api.checkpoint()} onChange={(e) => api.update(sel.page, [it.id], { text: e.target.value }, { history: false })} />
            </Section>

            <Section title="Typography">
              <Select label="Font" value={isKnownFont ? it.font : ORIGINAL} options={fontOptions}
                onChange={(v) => set({ font: v === ORIGINAL ? it.origFont : v, sx: 1 })} />
              <div className="pe-pair">
                <NumberField label="Size" value={round(it.size)} min={4} max={400} step={0.5} onChange={(v) => set({ size: v, baseSize: v })} />
                <Segmented type="multiple" label="Text style" value={styleValue} className="fill wb-seg"
                  onChange={(v) => set({ bold: v.includes("bold"), italic: v.includes("italic"), underline: v.includes("underline") })}
                  items={[
                    { value: "bold", title: "Bold", icon: <b>B</b> },
                    { value: "italic", title: "Italic", icon: <i style={{ fontFamily: "Georgia, serif" }}>I</i> },
                    { value: "underline", title: "Underline", icon: <u>U</u> },
                  ]} />
              </div>
              <Field label="Colour"><ColorField label="Text colour" value={it.color} swatches={SWATCHES} {...color("color")} /></Field>
              <Field label="Fill"><ColorField label="Background" value={it.bg || "transparent"} swatches={["#FFFFFF", ...HIGHLIGHTS]} allowNone {...color("bg", (c) => (c === "transparent" ? undefined : c))} /></Field>
            </Section>

            <Section title="Text box">
              <SwitchRow checked={!!it.w} hint="Lines wrap at the box edge"
                onChange={(on) => {
                  const el = document.querySelector(`[data-id="${it.id}"]`);
                  set(on ? { w: round(Math.max(120, (el?.offsetWidth || 200) * (it.sx || 1))), sx: 1 } : { w: undefined, boxH: undefined, autoFit: false });
                }}>Wrap text</SwitchRow>
              {it.w && (
                <>
                  <Segmented label="Alignment" value={it.align || "left"} className="fill wb-seg" onChange={(v) => set({ align: v })}
                    items={["left", "center", "right", "justify"].map((a) => ({ value: a, title: `Align ${a}`, icon: Icons[a] }))} />
                  <SwitchRow checked={fitOn}
                    hint={fitOn && it.size < (it.baseSize || it.size) - 0.1 ? `Shrunk from ${round(it.baseSize)} to ${round(it.size)}` : "Keeps long text inside the box"}
                    onChange={(on) => {
                      const el = document.querySelector(`[data-id="${it.id}"]`);
                      set(on
                        ? { autoFit: true, boxH: it.boxH || round(Math.max(it.size * 1.4, el?.offsetHeight || 40)), baseSize: it.baseSize || it.size }
                        : { autoFit: false, size: it.baseSize || it.size });
                    }}>Shrink to fit</SwitchRow>
                </>
              )}
            </Section>
          </>
        )}

        {it?.type === "rect" && (
          <Section title={kind === "highlight" ? "Highlight" : kind === "whiteout" ? "Eraser" : "Box"}>
            <Field label="Fill"><ColorField label="Fill" value={it.fill} allowNone={kind !== "whiteout"} swatches={kind === "highlight" ? HIGHLIGHTS : SWATCHES} {...color("fill")} /></Field>
            {kind === "rect" && (
              <>
                <Field label="Border"><ColorField label="Border colour" value={it.stroke} swatches={SWATCHES} {...color("stroke")} /></Field>
                <div className="pe-pair even">
                  <NumberField label="Border" value={it.strokeWidth || 0} min={0} max={40} step={0.5} onChange={(v) => set({ strokeWidth: v })} />
                  <NumberField label="Radius" value={it.radius || 0} min={0} max={200} onChange={(v) => set({ radius: v })} />
                </div>
              </>
            )}
            {kind === "whiteout" && <p className="pe-hint">Download PDF takes out the text underneath. Pictures and drawings may only be covered. Use the page colour as the fill.</p>}
          </Section>
        )}

        {it?.type === "table" && (
          <>
            <Section title="Table">
              <div className="pe-pair even">
                <NumberField label="Rows" value={it.cells.length} min={1} max={60} onChange={(v) => set(tableOps.grid(it, Math.round(v), it.cols.length))} />
                <NumberField label="Cols" value={it.cols.length} min={1} max={20} onChange={(v) => set(tableOps.grid(it, it.cells.length, Math.round(v)))} />
              </div>
              <div className="pe-pair even">
                <button type="button" className="pe-btn wb-btn" onClick={() => set(tableOps.insertRow(it, it.cells.length))}>{Icons.plus}Add row</button>
                <button type="button" className="pe-btn wb-btn" onClick={() => set(tableOps.insertCol(it, it.cols.length))}>{Icons.plus}Add column</button>
              </div>
              <div className="pe-pair even">
                <NumberField label="Width" value={round(tableWidth(it))} min={40} onChange={(v) => set(tableOps.resize(it, v))} />
                <button type="button" className="pe-btn wb-btn" onClick={() => set(tableOps.distribute(it))}>Equal columns</button>
              </div>
              <p className="pe-hint">Right-click a cell to insert or delete rows and columns. Double-click a cell to type, Tab moves to the next cell.</p>
            </Section>
            <Section title="Style">
              <SwitchRow checked={!!it.header} onChange={(v) => set({ header: v })}>Header row</SwitchRow>
              {it.header && <Field label="Header"><ColorField label="Header fill" value={it.headerFill} swatches={["#DFE5D3", "#9ECBDC", "#F6E94B", "#CBF53D", "#FFFFFF", "#1C1F16"]} {...color("headerFill")} /></Field>}
              <Field label="Border"><ColorField label="Border colour" value={it.stroke} swatches={SWATCHES} {...color("stroke")} /></Field>
              <div className="pe-pair even">
                <NumberField label="Border" value={it.strokeWidth ?? 1} min={0} max={8} step={0.5} onChange={(v) => set({ strokeWidth: v })} />
                <NumberField label="Padding" value={it.pad ?? 6} min={0} max={30} onChange={(v) => set({ pad: v })} />
              </div>
              <div className="pe-pair">
                <NumberField label="Size" value={round(it.size)} min={6} max={48} step={0.5} onChange={(v) => set({ size: v })} />
                <Select label="Font" value={FONTS.some((f) => f.value === it.font) ? it.font : FONTS[0].value} options={FONTS.map((f) => ({ value: f.value, label: f.label, style: { fontFamily: f.value } }))} onChange={(v) => set({ font: v })} />
              </div>
              <Field label="Text"><ColorField label="Text colour" value={it.color} swatches={SWATCHES} {...color("color")} /></Field>
            </Section>
          </>
        )}

        {it?.type === "image" && (
          <Section title="Image">
            <img className="pe-imgprev" src={it.src} alt="" />
            <div className="pe-pair even">
              <button type="button" className={`pe-btn wb-btn${it.cropping ? " on" : ""}`} onClick={() => { api.update(sel.page, [it.id], { cropping: !it.cropping }, { history: false }); if (mobile) onClose(); }}>
                {it.cropping ? "Done cropping" : "Crop"}
              </button>
              <button type="button" className="pe-btn wb-btn" onClick={() => set(fitToPage(it, page))}>Fit to page</button>
            </div>
            {hasCrop(it) && <button type="button" className="pe-btn wb-btn" onClick={() => set(uncrop(it))}>Reset crop</button>}
            <p className="pe-hint">{it.cropping ? "Drag the corners to crop. Double-click or press Done when finished." : "Double-click the image to crop it. Hold Shift while resizing to keep its shape."}</p>
          </Section>
        )}

        {it && (
          <Section title="Position">
            <div className="pe-pair three">
              <NumberField label="X" value={round(it.x)} onChange={(v) => set({ x: v })} />
              <NumberField label="Y" value={round(it.y)} onChange={(v) => set({ y: v })} />
              <NumberField label="↻" title="Rotation in degrees" value={it.angle || 0} suffix="°" min={-360} max={360} onChange={(v) => set({ angle: v })} />
            </div>
            {it.type !== "text" && it.type !== "table" && (
              <div className="pe-pair even">
                <NumberField label="W" value={round(it.w)} min={1} onChange={(v) => set({ w: v })} />
                <NumberField label="H" value={round(it.h)} min={1} onChange={(v) => set({ h: v })} />
              </div>
            )}
          </Section>
        )}

        {kind !== "whiteout" && (
          <Section title="Opacity" aside={<span className="pe-val">{Math.round((it ? it.opacity ?? 1 : 1) * 100)}%</span>}>
            <Slider label="Opacity" value={it ? it.opacity ?? 1 : 1} step={0.05} onStart={() => api.checkpoint()}
              onChange={(v) => api.update(sel.page, sel.ids, { opacity: v }, { history: false })} />
          </Section>
        )}

        <Section title="Arrange">
          <div className="pe-pair even">
            <Tip label={`${MOD} ]`}><button type="button" className="pe-btn wb-btn" onClick={() => api.reorder(sel.page, sel.ids, "front")}>{Icons.front}To front</button></Tip>
            <Tip label={`${MOD} [`}><button type="button" className="pe-btn wb-btn" onClick={() => api.reorder(sel.page, sel.ids, "back")}>{Icons.back}To back</button></Tip>
            <Tip label={`${MOD} D`}><button type="button" className="pe-btn wb-btn" onClick={() => api.duplicate(sel.page, sel.ids)}>{Icons.copy}Duplicate</button></Tip>
            <Tip label="Delete or Backspace"><button type="button" className="pe-btn wb-btn danger" onClick={() => api.remove(sel.page, sel.ids)}>{Icons.trash}Delete</button></Tip>
          </div>
        </Section>
      </TipProvider></NumGesture.Provider>
      {!mobile && <EngageRow app="Linemend" className="pe-engage" btn="pe-btn wb-btn" />}
    </aside>
  );
}

function FindReplace({ doc, api }) {
  const [find, setFind] = useState("");
  const [rep, setRep] = useState("");
  const count = find ? doc.pages.reduce((n, pg) => n + pg.items.filter((it) => it.type === "text" && it.text.includes(find)).length, 0) : 0;

  function replaceAll() {
    if (!find) return;
    api.checkpoint();
    doc.pages.forEach((pg, i) => {
      const ids = pg.items.filter((it) => it.type === "text" && it.text.includes(find)).map((it) => it.id);
      if (ids.length) api.update(i, ids, (it) => ({ text: it.text.split(find).join(rep) }), { history: false });
    });
  }

  return (
    <>
      <input className="pe-search" placeholder="Find text" aria-label="Find text" value={find} onChange={(e) => setFind(e.target.value)} />
      <input className="pe-search" placeholder="Replace with" aria-label="Replace with" value={rep} onChange={(e) => setRep(e.target.value)} />
      <button type="button" className="pe-btn wb-btn" disabled={!count} onClick={replaceAll}>
        {find ? (count ? `Replace ${count} line${count === 1 ? "" : "s"}` : "No matches") : "Replace all"}
      </button>
    </>
  );
}

function DocPanel({ doc, view, api, onExport }) {
  const p = doc.pages[view];
  return (
    <aside className="pe-right" aria-label="Document">
      <Section title="Document">
        <input className="pe-title" value={doc.title} onChange={(e) => api.setTitle(e.target.value)} aria-label="Document title" />
        <dl className="pe-facts">
          <div><dt>Pages</dt><dd>{doc.pages.length}</dd></div>
          <div><dt>Page {view + 1}</dt><dd>{Math.round(p.w * 0.75)} × {Math.round(p.h * 0.75)} pt</dd></div>
        </dl>
      </Section>

      <Section title="Find and replace">
        <FindReplace doc={doc} api={api} />
      </Section>

      <Section title="Export">
        <button type="button" className="pe-btn wb-btn" onClick={() => onExport("html")}>Download HTML</button>
        <p className="pe-hint">For a PDF, use Download PDF at the top. To print, open the command menu and choose Print.</p>
      </Section>

      <Section title="Shortcuts">
        <ul className="pe-keys">
          <li><kbd>V</kbd> Select <kbd>T</kbd> Text <kbd>R</kbd> Box</li>
          <li><kbd>H</kbd> Highlight <kbd>E</kbd> Eraser <kbd>I</kbd> Image</li>
          <li><kbd>Double-click</kbd> edit text in place</li>
          <li><kbd>Double-click</kbd> a table cell or blank space to type there</li>
          <li><kbd>/</kbd> or <kbd>{MOD} K</kbd> commands</li>
          <li><kbd>{MOD} Z</kbd> undo, <kbd>{MOD} ⇧ Z</kbd> redo</li>
          <li><kbd>{MOD} scroll</kbd> zoom, <kbd>⇧ drag</kbd> straight line</li>
        </ul>
      </Section>
      <EngageRow app="Linemend" className="pe-engage" btn="pe-btn wb-btn" />
    </aside>
  );
}
