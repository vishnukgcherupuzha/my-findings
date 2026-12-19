import { useState } from "react";
import { FONTS, HIGHLIGHTS, KINDS, MOD, SWATCHES, kindOf, labelOf, round } from "./util.js";

/* ---------------- Left: pages + layers ---------------- */

export function LeftPanel({ doc, sel, view, api, goPage }) {
  const [tab, setTab] = useState("pages");
  const [q, setQ] = useState("");
  const pi = view;
  const page = doc.pages[pi];
  const layers = [...(page?.items || [])].reverse().filter((it) => !q || labelOf(it).toLowerCase().includes(q.toLowerCase()));

  return (
    <aside className="pe-left" aria-label="Pages and layers">
      <div className="pe-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "pages"} className={tab === "pages" ? "on" : ""} onClick={() => setTab("pages")}>Pages <span>{doc.pages.length}</span></button>
        <button role="tab" aria-selected={tab === "layers"} className={tab === "layers" ? "on" : ""} onClick={() => setTab("layers")}>Layers <span>{page?.items.length || 0}</span></button>
      </div>

      {tab === "pages" ? (
        <div className="pe-pages">
          {doc.pages.map((p, i) => (
            <div key={p.id} className={`pe-thumb${i === pi ? " on" : ""}`}>
              <button type="button" className="pe-thumb-img" onClick={() => goPage(i)} aria-label={`Go to page ${i + 1}`} style={{ aspectRatio: `${p.w} / ${p.h}` }}>
                {p.thumb ? <img src={p.thumb} alt="" /> : <span className="blank">Blank</span>}
                {p.items.some((it) => !it.origin) && <em title="Has added elements">edited</em>}
              </button>
              <div className="pe-thumb-bar">
                <span>{i + 1}</span>
                <div className="acts">
                  <button type="button" title="Move up" disabled={i === 0} onClick={() => api.movePage(i, -1)}>↑</button>
                  <button type="button" title="Move down" disabled={i === doc.pages.length - 1} onClick={() => api.movePage(i, 1)}>↓</button>
                  <button type="button" title="Duplicate page" onClick={() => api.duplicatePage(i)}>⧉</button>
                  <button type="button" title="Delete page" disabled={doc.pages.length < 2} onClick={() => api.deletePage(i)}>✕</button>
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
                  <button type="button" className="pick" onClick={(e) => api.select(pi, [it.id], e.shiftKey)}>
                    <i className={`ico k-${kindOf(it)}`}>{KINDS[kindOf(it)]?.icon}</i>
                    <span>{labelOf(it)}</span>
                  </button>
                  <button type="button" className="eye" title={it.hidden ? "Show" : "Hide"} aria-pressed={!!it.hidden} onClick={() => api.update(pi, [it.id], { hidden: !it.hidden })}>
                    {it.hidden ? "◌" : "●"}
                  </button>
                </li>
              );
            })}
            {!layers.length && <li className="empty">{q ? "No matches on this page." : "Nothing on this page yet. Press T and click to add text."}</li>}
          </ul>
        </div>
      )}
    </aside>
  );
}

/* ---------------- Right: inspector ---------------- */

const Num = ({ label, value, onChange, step = 1, min, suffix }) => (
  <label className="pe-num">
    <span>{label}</span>
    <input type="number" step={step} min={min} value={value ?? ""} onChange={(e) => e.target.value !== "" && onChange(+e.target.value)} />
    {suffix && <em>{suffix}</em>}
  </label>
);

function Colors({ value, onChange, list = SWATCHES, allowNone }) {
  return (
    <div className="pe-colors">
      {allowNone && <button type="button" className={`sw none${value === "transparent" ? " on" : ""}`} title="None" onClick={() => onChange("transparent")} />}
      {[...new Set(list)].map((c) => (
        <button type="button" key={c} className={`sw${value?.toLowerCase() === c.toLowerCase() ? " on" : ""}`} style={{ background: c }} title={c} onClick={() => onChange(c)} />
      ))}
      <label className="sw custom" title="Custom colour">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value || "") ? value : "#000000"} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

function Section({ title, children, aside }) {
  return (
    <section className="pe-sec">
      <header><h3>{title}</h3>{aside}</header>
      {children}
    </section>
  );
}

export function Inspector({ doc, sel, view, api, onExport }) {
  const page = doc.pages[sel.page];
  const items = page ? page.items.filter((it) => sel.ids.includes(it.id)) : [];
  const it = items.length === 1 ? items[0] : null;
  const set = (patch) => api.update(sel.page, sel.ids, patch);

  if (!items.length) return <DocPanel doc={doc} view={view} api={api} onExport={onExport} />;

  const kind = it ? kindOf(it) : null;
  return (
    <aside className="pe-right" aria-label="Properties">
      <div className="pe-ihead">
        <span className={`ico k-${kind || "multi"}`}>{kind ? KINDS[kind].icon : items.length}</span>
        <div>
          <strong>{it ? KINDS[kind].name : `${items.length} elements`}</strong>
          <small>{it?.origin ? "From the original PDF" : it ? "Added by you" : `On page ${sel.page + 1}`}</small>
        </div>
      </div>

      {it?.type === "text" && (
        <>
          <Section title="Text">
            <textarea className="pe-text" rows={Math.min(6, it.text.split("\n").length + 1)} value={it.text}
              onFocus={() => api.checkpoint()} onChange={(e) => api.update(sel.page, [it.id], { text: e.target.value }, { history: false })} />
          </Section>
          <Section title="Typography">
            <select className="pe-select" value={FONTS.some((f) => f.value === it.font) ? it.font : "__orig"} onChange={(e) => set({ font: e.target.value === "__orig" ? it.origFont || it.font : e.target.value, sx: 1 })}>
              {(it.origFont || !FONTS.some((f) => f.value === it.font)) && <option value="__orig">Original font (from PDF)</option>}
              {FONTS.map((f) => <option key={f.label} value={f.value}>{f.label}</option>)}
            </select>
            <div className="pe-row">
              <Num label="Size" value={it.size} min={4} step={0.5} onChange={(v) => set({ size: v, baseSize: v })} />
              <div className="pe-seg" role="group" aria-label="Style">
                <button type="button" aria-pressed={!!it.bold} className={it.bold ? "on" : ""} onClick={() => set({ bold: !it.bold })}><b>B</b></button>
                <button type="button" aria-pressed={!!it.italic} className={it.italic ? "on" : ""} onClick={() => set({ italic: !it.italic })}><i>I</i></button>
                <button type="button" aria-pressed={!!it.underline} className={it.underline ? "on" : ""} onClick={() => set({ underline: !it.underline })}><u>U</u></button>
              </div>
            </div>
            <Colors value={it.color} onChange={(c) => set({ color: c })} />
            <label className="pe-check">
              <input type="checkbox" checked={!!it.w} onChange={(e) => {
                const el = document.querySelector(`[data-id="${it.id}"]`);
                set(e.target.checked ? { w: round(Math.max(120, (el?.offsetWidth || 200) * (it.sx || 1))), sx: 1 } : { w: undefined });
              }} />
              <span>Wrap text in a box</span>
            </label>
            {it.w && (
              <div className="pe-seg wide" role="group" aria-label="Alignment">
                {["left", "center", "right", "justify"].map((a) => (
                  <button type="button" key={a} className={(it.align || "left") === a ? "on" : ""} onClick={() => set({ align: a })}>{a[0].toUpperCase() + a.slice(1)}</button>
                ))}
              </div>
            )}
            {it.w && (
              <div className="pe-fit">
                <label className="pe-check">
                  <input type="checkbox" checked={!!it.boxH && it.autoFit !== false} onChange={(e) => {
                    const el = document.querySelector(`[data-id="${it.id}"]`);
                    set(e.target.checked
                      ? { autoFit: true, boxH: it.boxH || round(Math.max(it.size * 1.4, el?.offsetHeight || 40)), baseSize: it.baseSize || it.size }
                      : { autoFit: false, size: it.baseSize || it.size });
                  }} />
                  <span>Shrink text to fit the box</span>
                </label>
                {it.boxH && it.autoFit !== false && (
                  <p className="pe-hint">
                    {it.size < (it.baseSize || it.size) - 0.1
                      ? <>Shrunk from {round(it.baseSize)} to {round(it.size)} so it fits. Drag the bottom handle to give it more room.</>
                      : <>Text shrinks automatically when it gets longer than the box.</>}
                  </p>
                )}
              </div>
            )}
            <div className="pe-row">
              <span className="pe-lbl">Background</span>
              <Colors value={it.bg || "transparent"} list={["#FFFFFF", ...HIGHLIGHTS.slice(0, 3)]} allowNone onChange={(c) => set({ bg: c === "transparent" ? undefined : c })} />
            </div>
          </Section>
        </>
      )}

      {it?.type === "rect" && (
        <Section title="Fill">
          <Colors value={it.fill} allowNone list={kind === "highlight" ? HIGHLIGHTS : ["#FFFFFF", ...SWATCHES]} onChange={(c) => set({ fill: c })} />
          {kind === "rect" && (
            <>
              <div className="pe-row"><span className="pe-lbl">Border</span><Num label="W" value={it.strokeWidth || 0} min={0} step={0.5} onChange={(v) => set({ strokeWidth: v })} /></div>
              <Colors value={it.stroke} onChange={(c) => set({ stroke: c })} />
              <Num label="Corner radius" value={it.radius || 0} min={0} onChange={(v) => set({ radius: v })} />
            </>
          )}
          {kind === "whiteout" && <p className="pe-hint">Covers whatever is underneath. Match the fill to the page background to erase.</p>}
        </Section>
      )}

      {it?.type === "image" && (
        <Section title="Image">
          <img className="pe-imgprev" src={it.src} alt="" />
        </Section>
      )}

      {it && (
        <Section title="Layout">
          <div className="pe-grid2">
            <Num label="X" value={round(it.x)} onChange={(v) => set({ x: v })} />
            <Num label="Y" value={round(it.y)} onChange={(v) => set({ y: v })} />
            {it.type !== "text" && <Num label="W" value={round(it.w)} min={1} onChange={(v) => set({ w: v })} />}
            {it.type !== "text" && <Num label="H" value={round(it.h)} min={1} onChange={(v) => set({ h: v })} />}
            <Num label="Rotate" value={it.angle || 0} suffix="°" onChange={(v) => set({ angle: v })} />
          </div>
        </Section>
      )}

      <Section title="Opacity" aside={<span className="pe-val">{Math.round((it ? it.opacity ?? 1 : 1) * 100)}%</span>}>
        <input className="pe-range" type="range" min="0" max="1" step="0.05" value={it ? it.opacity ?? 1 : 1}
          onPointerDown={() => api.checkpoint()} onChange={(e) => api.update(sel.page, sel.ids, { opacity: +e.target.value }, { history: false })} />
      </Section>

      <Section title="Arrange">
        <div className="pe-seg wide">
          <button type="button" onClick={() => api.reorder(sel.page, sel.ids, "front")} title={`${MOD} ]`}>To front</button>
          <button type="button" onClick={() => api.reorder(sel.page, sel.ids, "back")} title={`${MOD} [`}>To back</button>
        </div>
        <div className="pe-actions">
          <button type="button" className="ghost" onClick={() => api.duplicate(sel.page, sel.ids)}>Duplicate <kbd>{MOD} D</kbd></button>
          <button type="button" className="danger" onClick={() => api.remove(sel.page, sel.ids)}>Delete <kbd>⌫</kbd></button>
        </div>
      </Section>
    </aside>
  );
}

function DocPanel({ doc, view, api, onExport }) {
  const [find, setFind] = useState("");
  const [rep, setRep] = useState("");
  const p = doc.pages[view];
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
    <aside className="pe-right" aria-label="Document">
      <Section title="Document">
        <input className="pe-title" value={doc.title} onChange={(e) => api.setTitle(e.target.value)} aria-label="Document title" />
        <dl className="pe-facts">
          <div><dt>Pages</dt><dd>{doc.pages.length}</dd></div>
          <div><dt>Page {view + 1}</dt><dd>{Math.round(p.w * 0.75)} × {Math.round(p.h * 0.75)} pt</dd></div>
        </dl>
      </Section>

      <Section title="Find and replace">
        <input className="pe-search" placeholder="Find text" value={find} onChange={(e) => setFind(e.target.value)} />
        <input className="pe-search" placeholder="Replace with" value={rep} onChange={(e) => setRep(e.target.value)} />
        <button type="button" className="ghost full" disabled={!count} onClick={replaceAll}>
          {find ? (count ? `Replace ${count} line${count === 1 ? "" : "s"}` : "No matches") : "Replace all"}
        </button>
      </Section>

      <Section title="Export">
        <button type="button" className="btn primary full" onClick={() => onExport("pdf")}>Save as PDF</button>
        <button type="button" className="ghost full" onClick={() => onExport("html")}>Download HTML</button>
        <p className="pe-hint">PDF uses your browser's print dialog. Choose "Save as PDF" as the destination.</p>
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
    </aside>
  );
}
