import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import { DEFAULT_FONT, HIGHLIGHTS, clamp, cssObj, fitSize, round, styleObj } from "./util.js";
import { cropImgCss, cropOf, hasCrop, newId } from "../../../lib/pdf/convert.js";
import { cellAt, cellAtSync, preloadCells, rowImage, rowInfo, rowInfoSync, slotIn } from "./cells.js";
import { baseH, continuationOf, detectBands, footOf, growRow, guessH, rowCells, rowExt, rowKey, headOf, rootOf, settle, shiftBody, slicesOf, srcYAt, withBands } from "./reflow.js";
import TableItem from "./TableItem.jsx";
import { CanvasMenu } from "./Menus.jsx";
import { makeTable, tableOps } from "./table.js";

const DRAW_DEFAULTS = {
  rect: { type: "rect", kind: "rect", fill: "rgba(203,245,61,.25)", stroke: "#1C1F16", strokeWidth: 1.5, radius: 6 },
  highlight: { type: "rect", kind: "highlight", fill: HIGHLIGHTS[0], blend: "multiply", radius: 2 },
  whiteout: { type: "rect", kind: "whiteout", fill: "#FFFFFF" },
};

/** Place the caret where the user double-clicked (falls back to selecting everything). */
function focusEditable(el, point, selectAll) {
  el.focus({ preventScroll: true });
  const sel = getSelection();
  let range = null;
  if (!selectAll && point) {
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(point.x, point.y);
      if (p && el.contains(p.offsetNode)) { range = document.createRange(); range.setStart(p.offsetNode, p.offset); }
    } else if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(point.x, point.y);
      if (r && el.contains(r.startContainer)) range = r;
    }
  }
  if (!range) {
    range = document.createRange();
    range.selectNodeContents(el);
    // Touch: caret at the end, so the first key doesn't wipe the line.
    if (!selectAll && matchMedia("(pointer: coarse)").matches) range.collapse(false);
  }
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Height the text needs at its current size, ignoring the fixed cell box. */
function naturalH(el) {
  el.classList.add("measuring");
  const prev = el.style.height;
  el.style.height = "auto";
  const h = el.scrollHeight;
  el.style.height = prev;
  el.classList.remove("measuring");
  return h;
}

/** Split text at a word boundary so the first part fits in boxH; measures on the live element. */
function splitFit(el, text, boxH) {
  const cuts = [];
  for (let i = 1; i < text.length; i++) if (/\s/.test(text[i]) && !/\s/.test(text[i - 1])) cuts.push(i);
  const fits = (i) => { el.textContent = text.slice(0, i); return naturalH(el) <= boxH + 1; };
  let lo = -1, hi = cuts.length - 1;
  while (lo < hi) { const m = Math.ceil((lo + hi + 1) / 2); if (fits(cuts[m])) lo = m; else hi = m - 1; }
  if (lo < 0) { el.textContent = text; return null; }
  const head = text.slice(0, cuts[lo]), rest = text.slice(cuts[lo]).replace(/^\s+/, "");
  el.textContent = rest;
  const restH = naturalH(el);
  el.textContent = text;
  return rest ? { head, rest, restH } : null;
}

/** Split a table cell's text so the first part fits in h px (measured with a hidden copy of the cell). */
function fitText(td, text, h) {
  if (!td || !text) return { head: "", rest: text || "" };
  const m = td.cloneNode(false);
  m.removeAttribute("contenteditable");
  Object.assign(m.style, { position: "absolute", visibility: "hidden", left: "0", top: "0", display: "block", boxSizing: "border-box", width: `${td.offsetWidth}px`, height: "auto" });
  td.closest(".pe-it").appendChild(m);
  const fits = (i) => { m.textContent = text.slice(0, i); return m.offsetHeight <= h; };
  const cuts = [];
  for (let i = 1; i < text.length; i++) if (/\s/.test(text[i]) && !/\s/.test(text[i - 1])) cuts.push(i);
  cuts.push(text.length);
  let lo = -1, hi = cuts.length - 1;
  while (lo < hi) { const mid = Math.ceil((lo + hi + 1) / 2); if (fits(cuts[mid])) lo = mid; else hi = mid - 1; }
  m.remove();
  if (lo < 0) return { head: "", rest: text };
  return { head: text.slice(0, cuts[lo]), rest: text.slice(cuts[lo]).replace(/^\s+/, "") };
}

const Item = memo(function Item({ it, pi, selected, editing, single, h: H, caretAt }) {
  const onDown = (e, x) => H.down(e, x, pi), onDbl = (e, x) => H.dbl(e, x, pi), onCommit = (x, t, sz, more) => H.commit(pi, x, t, sz, more), onFit = (x, patch) => H.fit(pi, x, patch), onHandle = (e, x, k) => H.handle(e, x, pi, k), onTap = (e) => H.tap(e, it, pi);
  const ref = useRef(null);
  const liveSize = useRef(null);
  const [over, setOver] = useState(false);
  const fitting = it.type === "text" && it.w && it.boxH && it.autoFit !== false;
  // Leaving crop mode: deselecting an image ends cropping.
  useEffect(() => { if (!selected && it.cropping) onFit(it, { cropping: false }); }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (editing && ref.current) focusEditable(ref.current, caretAt.current, it.fresh);
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-fit: whenever the text or its styling changes, pick the largest size that fits the cell.
  useLayoutEffect(() => {
    if (!fitting || editing || !ref.current) { setOver(false); return; }
    const r = fitSize(ref.current, it.baseSize || it.size, it.boxH);
    setOver(r.over);
    if (Math.abs(r.size - it.size) > 0.1) onFit(it, { size: r.size });
  }, [fitting, editing, it.text, it.font, it.bold, it.italic, it.baseSize, it.w, it.boxH, it.align]); // eslint-disable-line react-hooks/exhaustive-deps

  // While typing: shrink live so the text never spills out of the cell.
  const onInput = (e) => {
    H.typing(pi, it.id, { text: e.currentTarget.innerText.replace(/\n$/, "") });
    if (!fitting) return;
    if (it.grow) {
      // Growing cell: keep the chosen size and make the cell (and the page below it) taller instead.
      const el = e.currentTarget;
      el.style.fontSize = `${it.baseSize || it.size}px`;
      liveSize.current = it.baseSize || it.size;
      const need = naturalH(el);
      if (Math.abs(need - it.boxH) > 0.5) H.grow(pi, it.id, need).then((ok) => setOver(!ok && need > it.boxH + 0.5));
      return;
    }
    const r = fitSize(e.currentTarget, it.baseSize || it.size, it.boxH);
    e.currentTarget.style.fontSize = `${r.size}px`;
    liveSize.current = r.size;
    setOver(r.over);
  };

  const cls = `${over ? "over " : ""}${fitting && (selected || editing) ? "boxed " : ""}pe-it k-${it.type === "rect" ? it.kind || "rect" : it.type}${selected ? " sel" : ""}${editing ? " editing" : ""}${it.hidden ? " hid" : ""}`;
  const handles = selected && single && !editing && (
    it.type === "text"
      ? <>{it.w ? <i className="h e" onPointerDown={(e) => onHandle(e, it, "e")} /> : null}{it.boxH ? <i className="h s" onPointerDown={(e) => onHandle(e, it, "s")} /> : null}<i className="h se" onPointerDown={(e) => onHandle(e, it, "scale")} /></>
      : ["nw", "ne", "sw", "se"].map((h) => <i key={h} className={`h ${h}`} onPointerDown={(e) => onHandle(e, it, h)} />)
  );

  if (it.type === "image") {
    const cropping = !!it.cropping && selected && single;
    const inner = hasCrop(it) || cropping ? cssObj(cropImgCss(it)) : undefined;
    return (
      <div className={`${cls}${cropping ? " cropping" : ""}`} style={styleObj(it)} data-id={it.id} onPointerDown={(e) => onDown(e, it)} onClick={onTap} onDoubleClick={(e) => onDbl(e, it)}>
        {cropping && <img className="ghost" src={it.src} alt="" draggable={false} style={inner} />}
        <div className="clip"><img src={it.src} alt="" draggable={false} style={inner} /></div>
        {handles}
      </div>
    );
  }
  if (it.type === "rect") {
    return <div className={cls} style={styleObj(it)} data-id={it.id} onPointerDown={(e) => onDown(e, it)} onClick={onTap}>{handles}</div>;
  }
  return (
    <span
      key={editing ? "e" : "v"}
      ref={ref}
      className={cls}
      style={fitting && (selected || editing) ? { ...styleObj(it), "--boxh": `${it.boxH}px` } : styleObj(it)}
      data-id={it.id}
      data-over={over ? "Too long for this cell. Drag the bottom handle or make the box wider." : undefined}
      onInput={onInput}
      contentEditable={editing ? "plaintext-only" : undefined}
      suppressContentEditableWarning
      spellCheck={editing}
      onPointerDown={(e) => onDown(e, it)}
      onClick={onTap}
      onDoubleClick={(e) => onDbl(e, it)}
      onBlur={editing ? (e) => {
        const el = e.currentTarget, raw = el.innerText;
        // A growing cell that hit the footer: the lines that don't fit continue on the next page.
        const sp = it.grow && naturalH(el) > it.boxH + 1 ? splitFit(el, raw.replace(/\n$/, ""), it.boxH) : null;
        onCommit(it, sp ? sp.head : raw, liveSize.current, sp);
        liveSize.current = null;
      } : undefined}
      onKeyDown={editing ? (e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey && !it.w)) { e.preventDefault(); e.currentTarget.blur(); }
      } : undefined}
    >
      {it.text}
      {handles}
    </span>
  );
});

/** Page background; reflowed pages draw it as slices of the original raster (see reflow.js). */
const PageBg = memo(function PageBg({ p }) {
  if (!p.bg) return null;
  if (!p.slices) return <img className="pe-bg" src={p.bg} alt="" draggable={false} />;
  return (
    <div className="pe-bgs">
      {[...p.slices.filter((s) => !s.fixed), ...p.slices.filter((s) => s.fixed)].map((s, i) => s.fill
        ? <img key={i} className="pe-bf" src={s.fill} alt="" draggable={false} style={{ top: s.y, height: s.h }} />
        : <div key={i} className="pe-bslice" style={{ top: s.y, height: s.h + 0.5 }}><img src={p.bg} alt="" draggable={false} style={{ top: -s.sy, height: p.h }} /></div>)}
    </div>
  );
});

const TAP_REACH = 16; // screen px a finger may miss a line by
const SMALL_DOC = 8; // up to this many pages, everything stays rendered

export default function Canvas({ doc, sel, editing, zoom, tool, api, setTool, onView, scrollRef, setZoom, onImageTool, clip, onPaste }) {
  const [marquee, setMarquee] = useState(null); // {page, x, y, w, h} in page units
  const [hoverCell, setHoverCell] = useState(null); // detected table cell under the pointer
  const [menu, setMenu] = useState(null); // context for the right-click menu: { pi, at, item?, table? }
  const tableCell = useRef(null); // { pi, id, r, c } last focused table cell
  const hoverRaf = useRef(0);
  const caretAt = useRef(null);
  const zoomRef = useRef(zoom);
  const pinched = useRef(false); // a second finger joined: the gesture is a zoom, not a drag or a drawing
  const down = useRef(null); // last touch: { id, already, moved }
  const openedAt = useRef(0); // when a tap last opened a line for typing
  useLayoutEffect(() => { zoomRef.current = zoom; }, [zoom]);

  // Long PDFs: every page keeps its box (so scrolling and positions are exact), but only pages near
  // the screen get their content. Saving and printing use the document itself, never this view.
  const windowed = doc.pages.length > SMALL_DOC;
  const virt = useVirtualizer({
    count: doc.pages.length, enabled: windowed, overscan: 2, gap: 36, paddingStart: 40,
    getScrollElement: () => scrollRef.current, estimateSize: (i) => doc.pages[i].h * zoom,
  });
  useLayoutEffect(() => { if (windowed) virt.measure(); }, [windowed, zoom, doc.pages]); // eslint-disable-line react-hooks/exhaustive-deps
  const near = windowed ? new Set([...virt.getVirtualItems().map((v) => v.index), sel.page]) : null;

  // Report which page is in view.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const mid = el.getBoundingClientRect().top + el.clientHeight / 3;
      let best = 0;
      el.querySelectorAll(".pe-page").forEach((p, i) => { if (p.getBoundingClientRect().top <= mid) best = i; });
      onView(best);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener("scroll", onScroll);
  }, [scrollRef, onView, doc.pages.length]);

  // Pinch / ctrl+wheel zoom around the pointer, like a design tool.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const z0 = zoomRef.current;
      const z1 = clamp(z0 * Math.exp(-e.deltaY * 0.01), 0.2, 4);
      const r = el.getBoundingClientRect();
      const ox = e.clientX - r.left + el.scrollLeft, oy = e.clientY - r.top + el.scrollTop;
      setZoom(z1);
      requestAnimationFrame(() => { el.scrollLeft = ox * (z1 / z0) - (e.clientX - r.left); el.scrollTop = oy * (z1 / z0) - (e.clientY - r.top); });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    // Two-finger pinch on touch screens, anchored between the fingers.
    let pinch = null;
    const onFirst = (e) => { if (e.isPrimary) pinched.current = false; };
    el.addEventListener("pointerdown", onFirst, true);
    const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) });
    const onTs = (e) => {
      if (e.touches.length !== 2) return;
      pinched.current = true;
      const m = mid(e.touches), r = el.getBoundingClientRect();
      pinch = { z0: zoomRef.current, d0: m.d, ox: m.x - r.left + el.scrollLeft, oy: m.y - r.top + el.scrollTop };
    };
    const onTm = (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const m = mid(e.touches), r = el.getBoundingClientRect();
      const z1 = clamp(round(pinch.z0 * (m.d / pinch.d0) * 100) / 100, 0.2, 4);
      if (z1 === zoomRef.current) return;
      const k = z1 / pinch.z0;
      setZoom(z1);
      requestAnimationFrame(() => { el.scrollLeft = pinch ? pinch.ox * k - (m.x - r.left) : el.scrollLeft; el.scrollTop = pinch ? pinch.oy * k - (m.y - r.top) : el.scrollTop; });
    };
    const onTe = (e) => { if (e.touches.length < 2) pinch = null; };
    el.addEventListener("touchstart", onTs, { passive: true });
    el.addEventListener("touchmove", onTm, { passive: false });
    el.addEventListener("touchend", onTe);
    el.addEventListener("touchcancel", onTe);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onFirst, true);
      el.removeEventListener("touchstart", onTs); el.removeEventListener("touchmove", onTm);
      el.removeEventListener("touchend", onTe); el.removeEventListener("touchcancel", onTe);
    };
  }, [scrollRef, setZoom]);

  const pagePoint = (e, pageEl) => {
    const r = pageEl.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoomRef.current, y: (e.clientY - r.top) / zoomRef.current };
  };

  // Generic pointer drag: calls move(dx, dy, ev) in page units, end(moved) on release.
  const track = (e, move, end) => {
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const mm = (ev) => {
      if (pinched.current || ev.pointerId !== e.pointerId) return;
      const dx = (ev.clientX - sx) / zoomRef.current, dy = (ev.clientY - sy) / zoomRef.current;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = true;
      move(dx, dy, ev);
    };
    const up = (ev) => { removeEventListener("pointermove", mm); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); end?.(moved, ev); };
    addEventListener("pointermove", mm);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  };

  /* Touch works on tap (click), not on finger down, so a swipe that starts on a line still scrolls.
     One tap on a line, or just beside it, starts typing; other items are selected first. After Done the line
     stays selected, so it can be dragged. flushSync keeps the focus inside the tap, which phones require
     before they open the keyboard. */
  function editByTap(e, id, pi) {
    const r = scrollRef.current.querySelector(`[data-id="${id}"]`)?.getBoundingClientRect();
    // The finger may have landed beside the line: put the caret at the nearest place inside it.
    caretAt.current = r ? { x: clamp(e.clientX, r.left + 1, r.right - 1), y: clamp(e.clientY, r.top + 1, r.bottom - 1) } : null;
    openedAt.current = performance.now();
    flushSync(() => { api.select(pi, [id]); api.edit(id); });
  }
  // Second half of a double tap. Opening a line zooms in, so that tap can land beside it and must not close it again.
  const secondTap = () => editing && performance.now() - openedAt.current < 450;

  /** The text line closest to a tap on empty page, if it is near enough. Fitted to a phone, a line is only about 7 px tall. */
  function lineNear(e) {
    let best = null, min = TAP_REACH;
    for (const n of e.currentTarget.querySelectorAll(".pe-it.k-text:not(.hid)")) {
      const r = n.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (d <= min) { min = d; best = n.dataset.id; }
    }
    return best;
  }

  function onTap(e, it, pi) {
    const d = down.current;
    // iOS moves the click of a near miss onto the closest item, although the finger pressed the page (id null).
    if (!d || (d.id !== null && d.id !== it.id) || tool !== "select" || editing === it.id) return;
    down.current = null;
    e.stopPropagation();
    if (d.moved || secondTap()) return;
    if (editing) document.activeElement?.blur?.();
    if (it.type === "text") editByTap(e, it.id, pi);
    else if (!d.already) { caretAt.current = null; api.select(pi, [it.id]); }
  }

  function onPageTap(e, pi) {
    const d = down.current;
    if (!d || d.id || e.target.closest(".pe-it")) return;
    down.current = null;
    if (pinched.current || secondTap()) return;
    const p0 = pagePoint(e, e.currentTarget);
    if (editing) document.activeElement?.blur?.();
    if (tool === "text") {
      flushSync(() => addTextAt(pi, p0, cellAtSync(doc.pages[pi], p0.x, p0.y)));
      setTool("select");
    } else if (tool === "image") { onImageTool(pi, p0); setTool("select"); }
    else {
      const id = tool === "select" && !editing ? lineNear(e) : null; // while typing, a tap beside the text only finishes it
      if (id) editByTap(e, id, pi);
      else api.select(pi, []);
    }
  }

  function onItemDown(e, it, pi) {
    down.current = null;
    if (editing === it.id) return; // let the caret work
    if (tool !== "select") return; // drawing tools pass through to the page
    e.stopPropagation();
    if (e.button !== 0 || !e.isPrimary) return;
    const already = sel.page === pi && sel.ids.includes(it.id);
    // Touch: the first tap only selects (onTap), so a swipe over the page still scrolls. Drag once selected.
    if (e.pointerType === "touch") {
      down.current = { id: it.id, already };
      if (!already) return;
    }
    e.preventDefault();
    if (e.shiftKey) { api.select(pi, [it.id], true); return; }
    const ids = already ? sel.ids : [it.id];
    if (!already) api.select(pi, ids);
    const start = Object.fromEntries(doc.pages[pi].items.filter((x) => ids.includes(x.id)).map((x) => [x.id, { x: x.x, y: x.y }]));
    let first = true;
    track(e, (dx, dy, ev) => {
      if (first) { api.checkpoint(); first = false; if (down.current) down.current.moved = true; }
      // Shift locks to the dominant axis.
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      api.update(pi, ids, (x) => ({ x: round(start[x.id].x + dx), y: round(start[x.id].y + dy) }), { history: false });
    });
  }

  function onDbl(e, it, pi) {
    if (it.type === "image" && tool === "select") {
      e.stopPropagation();
      api.select(pi, [it.id]);
      api.update(pi, [it.id], { cropping: !it.cropping }, { history: false });
      return;
    }
    if (it.type !== "text" || tool !== "select") return;
    e.stopPropagation();
    caretAt.current = { x: e.clientX, y: e.clientY };
    api.select(pi, [it.id]);
    api.edit(it.id);
  }

  // Text being typed goes to the browser copy after a short pause, so a reload mid-line keeps it.
  const typeT = useRef(0);
  const onTyping = (pi, id, patch) => {
    clearTimeout(typeT.current);
    if (patch) typeT.current = setTimeout(() => api.typing({ pi, id, patch }), 250);
    else api.typing(null);
  };
  useEffect(() => () => clearTimeout(typeT.current), []);

  function onCommit(pi, it, raw, size, more) {
    onTyping();
    const text = raw.replace(/\n$/, "");
    api.edit(null);
    if (more?.rest) continueCell(pi, it, text, more);
    if (!text.trim() && it.type === "text") { api.remove(pi, [it.id]); return; }
    const patch = { text, fresh: undefined };
    if (size && Math.abs(size - it.size) > 0.1) patch.size = size;
    if (text !== it.text || it.fresh || patch.size) api.update(pi, [it.id], patch);
  }

  function onHandle(e, it, pi, h) {
    e.stopPropagation();
    e.preventDefault();
    // Touch: on a short line the handle covers the text, so a tap that doesn't drag still counts as a tap on the item.
    down.current = e.pointerType === "touch" && e.isPrimary ? { id: it.id, already: true } : null;
    const begin = () => { api.checkpoint(); if (down.current) down.current.moved = true; };
    const el = e.currentTarget.parentElement;
    const h0 = el.offsetHeight || it.size, w0 = it.w || el.offsetWidth;
    const s = { x: it.x, y: it.y, w: it.w, h: it.h, size: it.size, boxH: it.boxH };
    let first = true;
    // Turned elements: drag distances along the element's own sides, and its corner back in page units.
    const a = ((it.angle || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    const own = (dx, dy) => (a ? [dx * cos + dy * sin, dy * cos - dx * sin] : [dx, dy]);
    const corner = (x, y) => (a ? { x: round(s.x + (x - s.x) * cos - (y - s.y) * sin), y: round(s.y + (x - s.x) * sin + (y - s.y) * cos) } : { x: round(x), y: round(y) });
    if (it.type === "image" && it.cropping) {
      // Crop mode: handles move the crop edges; the full image stays where it is.
      const c = cropOf(it), fw = s.w / (1 - c.l - c.r), fh = s.h / (1 - c.t - c.b);
      const fx = s.x - c.l * fw, fy = s.y - c.t * fh, MIN = 8;
      track(e, (px, py) => {
        if (first) { begin(); first = false; }
        const [dx, dy] = own(px, py);
        let L = s.x, T = s.y, R = s.x + s.w, B = s.y + s.h;
        if (h.includes("w")) L = clamp(L + dx, fx, R - MIN);
        if (h.includes("e")) R = clamp(R + dx, L + MIN, fx + fw);
        if (h.includes("n")) T = clamp(T + dy, fy, B - MIN);
        if (h.includes("s")) B = clamp(B + dy, T + MIN, fy + fh);
        const f = (n) => Math.round(n * 1e4) / 1e4;
        api.update(pi, [it.id], {
          ...corner(L, T), w: round(R - L), h: round(B - T),
          crop: { l: f((L - fx) / fw), t: f((T - fy) / fh), r: f((fx + fw - R) / fw), b: f((fy + fh - B) / fh) },
        }, { history: false });
      });
      return;
    }
    track(e, (px, py, ev) => {
      if (first) { begin(); first = false; }
      const [dx, dy] = own(px, py);
      let patch;
      if (h === "scale") patch = { size: round(clamp(s.size * (h0 + dy) / h0, 4, 400)) };
      else if (h === "e") patch = { w: round(Math.max(20, w0 + dx)) };
      else if (h === "s") patch = { boxH: round(Math.max(10, s.boxH + dy)) };
      else {
        let { x, y, w, h: hh } = s;
        if (h.includes("e")) w = s.w + dx;
        if (h.includes("s")) hh = s.h + dy;
        if (h.includes("w")) { w = s.w - dx; x = s.x + dx; }
        if (h.includes("n")) { hh = s.h - dy; y = s.y + dy; }
        // Shift keeps an image's shape. There is no Shift on touch, so there it always does.
        if ((ev.shiftKey || ev.pointerType === "touch") && it.type === "image") {
          w = Math.max(12, w);
          hh = w * (s.h / s.w);
          if (h.includes("w")) x = s.x + s.w - w;
          if (h.includes("n")) y = s.y + s.h - hh;
        }
        if (w < 4) { x = x + w - 4; w = 4; }
        if (hh < 4) { y = y + hh - 4; hh = 4; }
        patch = { ...corner(x, y), w: round(w), h: round(hh) };
      }
      api.update(pi, [it.id], patch, { history: false });
    });
  }

  // New text: inside a detected table cell it becomes a wrapping box that fits the cell.
  function addTextAt(pi, p0, cell) {
    const base = { type: "text", text: "", font: DEFAULT_FONT, color: "#1C1F16", sx: 1, fresh: true };
    if (cell) {
      const slot = slotIn(cell, doc.pages[pi].items, 13);
      const room = cell.y + cell.h - slot.y - Math.min(6, cell.h * 0.1);
      // grow: typing past the bottom makes the cell taller and pushes the page down (reflow.js).
      const padB = round(cell.y + cell.h - slot.y - room);
      // Another cell of this row already has text: share its row so the row grows as one.
      const pg = doc.pages[pi];
      const mate = pg.items.find((x) => x.grow && Math.abs(x.y + x.boxH + (x.padB ?? 0) - (cell.y + cell.h)) < 3);
      const ext = mate ? rowExt(pg, rowKey(mate)) : 0;
      api.add(pi, { ...base, x: round(slot.x), y: round(slot.y), w: round(slot.w), size: round(slot.size), baseSize: round(slot.size), boxH: round(room), boxH0: round(room - ext), autoFit: true, cell: true, grow: true, padB, rowId: mate ? rowKey(mate) : undefined }, { editNow: true });
    } else {
      api.add(pi, { ...base, x: round(p0.x), y: round(p0.y - 9), size: 16 }, { editNow: true });
    }
    setHoverCell(null);
  }

  async function onPageDbl(e, pi) {
    if (tool !== "select" || e.target.closest(".pe-it") || secondTap()) return;
    const p0 = pagePoint(e, e.currentTarget);
    const cell = await cellAt(doc.pages[pi], p0.x, p0.y);
    addTextAt(pi, p0, cell);
  }

  function onPageMove(e, pi) {
    // Not for touch: iOS can drop the tap when a hover changes the page.
    if ((tool !== "select" && tool !== "text") || e.buttons || e.pointerType === "touch") return;
    const pageEl = e.currentTarget, onItem = !!e.target.closest(".pe-it");
    cancelAnimationFrame(hoverRaf.current);
    hoverRaf.current = requestAnimationFrame(() => {
      if (onItem) return setHoverCell(null);
      const p0 = pagePoint(e, pageEl);
      const c = cellAtSync(doc.pages[pi], p0.x, p0.y);
      setHoverCell((h) => (c ? (h && h.page === pi && h.x === c.x && h.y === c.y ? h : { page: pi, ...c }) : null));
    });
  }

  function onContext(e, pi) {
    const p0 = pagePoint(e, e.currentTarget);
    const el = e.target.closest(".pe-it");
    const item = el && doc.pages[pi].items.find((i) => i.id === el.dataset.id);
    if (item && !(sel.page === pi && sel.ids.includes(item.id))) api.select(pi, [item.id]);
    let table = null;
    const td = e.target.closest("td");
    if (item?.type === "table" && td) {
      const r = td.parentElement.rowIndex, c = td.cellIndex;
      table = { id: item.id, r, c, rows: item.cells.length, cols: item.cols.length };
      tableCell.current = { pi, id: item.id, r, c };
    }
    setMenu({ pi, at: p0, item, table });
  }

  function insertTable(pi, at, rows, cols) {
    const p = doc.pages[pi];
    const width = Math.min(p.w - 48, Math.max(240, cols * 110));
    const x = round(Math.min(Math.max(24, at.x), p.w - width - 24)), y = round(Math.max(24, at.y));
    api.add(pi, makeTable(rows, cols, { x, y, width, size: 12, font: DEFAULT_FONT, color: "#1C1F16" }));
  }

  const menuActions = {
    insertTable: (r, c) => insertTable(menu.pi, menu.at, r, c),
    insertText: () => addTextAt(menu.pi, menu.at, cellAtSync(doc.pages[menu.pi], menu.at.x, menu.at.y)),
    insertBox: () => api.add(menu.pi, { type: "rect", kind: "rect", fill: "rgba(203,245,61,.25)", stroke: "#1C1F16", strokeWidth: 1.5, radius: 6, x: round(menu.at.x), y: round(menu.at.y), w: 160, h: 90 }),
    insertImage: () => onImageTool(menu.pi, menu.at),
    canPaste: !!clip?.current?.length,
    paste: () => onPaste(menu.pi, menu.at),
    duplicate: () => api.duplicate(sel.page, sel.ids),
    front: () => api.reorder(sel.page, sel.ids, "front"),
    back: () => api.reorder(sel.page, sel.ids, "back"),
    removeSelected: () => api.remove(sel.page, sel.ids),
    table: (op, at) => {
      const t = doc.pages[menu.pi].items.find((i) => i.id === menu.table.id);
      const patch = t && tableOps[op](t, at);
      if (patch) api.update(menu.pi, [t.id], patch);
    },
    editCell: () => {
      const { pi, id, r, c } = tableCell.current || {};
      const td = scrollRef.current?.querySelector(`[data-id="${id}"] tr:nth-child(${r + 1}) td:nth-child(${c + 1})`);
      td?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      void pi;
    },
  };

  function onPageDown(e, pi) {
    if (e.button !== 0 || !e.isPrimary) return;
    down.current = null;
    // Touch: only drawing starts on finger down. Everything else waits for the tap (onPageTap).
    if (e.pointerType === "touch" && !DRAW_DEFAULTS[tool]) { down.current = { id: null }; return; }
    const pageEl = e.currentTarget;
    const p0 = pagePoint(e, pageEl);
    if (editing) { document.activeElement?.blur?.(); }

    if (tool === "text") {
      e.preventDefault();
      addTextAt(pi, p0, cellAtSync(doc.pages[pi], p0.x, p0.y));
      setTool("select");
      return;
    }
    if (tool === "image") { onImageTool(pi, p0); setTool("select"); return; }
    if (DRAW_DEFAULTS[tool]) {
      e.preventDefault();
      const id = api.add(pi, { ...DRAW_DEFAULTS[tool], x: round(p0.x), y: round(p0.y), w: 1, h: 1 });
      track(e, (dx, dy) => {
        api.update(pi, [id], { x: round(Math.min(p0.x, p0.x + dx)), y: round(Math.min(p0.y, p0.y + dy)), w: round(Math.max(1, Math.abs(dx))), h: round(Math.max(1, Math.abs(dy))) }, { history: false });
      }, (moved) => {
        if (pinched.current) { api.undo(); return; } // it was a zoom: take the started shape back
        if (!moved) api.update(pi, [id], tool === "highlight" ? { w: 160, h: 22 } : { w: 160, h: 90 }, { history: false });
        setTool("select");
      });
      return;
    }

    // Select tool on empty page: marquee selection.
    e.preventDefault();
    if (!e.shiftKey) api.select(pi, []);
    const before = e.shiftKey && sel.page === pi ? sel.ids : [];
    track(e, (dx, dy) => {
      const m = { page: pi, x: Math.min(p0.x, p0.x + dx), y: Math.min(p0.y, p0.y + dy), w: Math.abs(dx), h: Math.abs(dy) };
      setMarquee(m);
      const pr = pageEl.getBoundingClientRect(), z = zoomRef.current;
      const L = pr.left + m.x * z, T = pr.top + m.y * z, R = L + m.w * z, B = T + m.h * z;
      const hit = [...pageEl.querySelectorAll(".pe-it")].filter((n) => {
        const r = n.getBoundingClientRect();
        return r.right > L && r.left < R && r.bottom > T && r.top < B;
      }).map((n) => n.dataset.id);
      api.select(pi, [...new Set([...before, ...hit])]);
    }, () => setMarquee(null));
  }

  // Reflow: grow the cell of text item `id` so it is `need` px tall, pushing the page below it down
  // and spilling onto continuation pages that keep the header and footer. Calls are serialised.
  const growQ = useRef(Promise.resolve(true));
  const grewIn = useRef(null);
  function growTo(pi, id, need) {
    growQ.current = growQ.current.then(async () => {
      let pages = api.getDoc()?.pages;
      let p = pages?.[pi];
      const it = p?.items.find((x) => x.id === id);
      if (!it || it.angle) return false;
      const row = rowKey(it), cur = rowExt(p, row), base = baseH(p, it);
      // Each cell remembers how much extra room it wants; the row takes the largest.
      // Cells without a record (older edits) keep the room they have now.
      const want = Math.max(0, round(need - base));
      const others = rowCells(p, row).filter((x) => x.id !== id).map((x) => x.want ?? round(x.boxH - baseH(p, x)));
      if (Math.abs(want - (it.want ?? round(it.boxH - base))) < 0.5 && Math.abs(Math.max(want, ...others) - cur) < 0.5) return true;
      if (p.foot == null) {
        const info = await rowInfo(p);
        p = withBands(p, detectBands(p, info?.ink, hOf), hOf);
      }
      // The row may grow until its bottom border reaches the footer.
      const maxExt = round(cur + footOf(p) - 3 - (it.y + it.boxH + (it.padB ?? 6)));
      const capped = want > maxExt + 0.5;
      const target = Math.min(Math.max(want, ...others), maxExt);
      const src = cur > 0 ? null : await rowImage(p, it.y + base - 1);
      if (!cur && !src && target > 0) return false;
      if (api.getDoc()?.pages !== pages) return false; // document changed meanwhile; the next keystroke retries
      if (grewIn.current !== id) { api.checkpoint(); grewIn.current = id; }
      pages = [...pages];
      const grown = growRow(p, row, target, src);
      pages[pi] = { ...grown, items: grown.items.map((x) => (x.id === id ? { ...x, want: Math.min(want, maxExt) } : x)) };
      await rowInfo(p);
      api.setPages(settle(pages, pi, { hOf, rows: rowInfoSync }), { history: false });
      return !capped;
    }).catch(() => false);
    return growQ.current;
  }
  // The cell is full down to the footer: carry the rest of its text to the top of the continuation page,
  // drawn as the same table row (stretched interior between copies of the row's bottom border).
  // Every cell of the row continues in one shared block, each in its own column.
  function continueCell(pi, it, head, { rest, restH }) {
    growQ.current = growQ.current.then(async () => {
      const pages = [...api.getDoc().pages];
      const p = pages[pi], cur = p.items.find((x) => x.id === it.id);
      if (!cur) return;
      const row = rowKey(cur), key = `${row}~`;
      const fill = slicesOf(p).find((s) => s.fill && s.by === row)?.fill || await rowImage(p, cur.y + cur.boxH - 1);
      const lineY = srcYAt(p, cur.y + cur.boxH + (cur.padB ?? 6));
      if (!fill) return;
      if (pages[pi + 1]?.contOf !== rootOf(p)) pages.splice(pi + 1, 0, continuationOf(p));
      let n = pages[pi + 1];
      const pad = 4, B = 2, need = round(B + pad + restH + pad + B);
      const block = slicesOf(n).find((s) => s.fill && s.by === key);
      let top, inner;
      if (block) {
        top = round(block.y - B);
        const oldH = round(block.h + 2 * B), d = Math.max(0, round(need - oldH));
        if (d) {
          n = shiftBody(n, round(top + oldH - B), d, n.items.filter((x) => x.rowId === key).map((x) => x.id));
          n = { ...n, slices: slicesOf(n).map((s) => (s.fill && s.by === key ? { ...s, h: round(s.h + d) } : s)) };
        }
        inner = round(Math.max(oldH, need) - 2 * B - 2 * pad);
      } else {
        top = headOf(n);
        n = shiftBody(n, top, need);
        const border = (y) => (lineY == null ? [] : [{ sy: round(lineY - 0.5), y, h: B }]);
        n = { ...n, slices: [...slicesOf(n), ...border(top), { fill, y: round(top + B), h: round(need - 2 * B), by: key }, ...border(round(top + need - B))].sort((a, b) => a.y - b.y) };
        inner = round(restH);
      }
      const twin = { ...cur, id: `${row}~${Date.now().toString(36)}`, text: rest, y: round(top + B + pad), rowId: key, boxH: inner, boxH0: inner, want: undefined, fresh: undefined, origin: false, oid: undefined };
      // The block's other cells share the new height.
      n = { ...n, items: [...n.items.map((x) => (x.rowId === key ? { ...x, boxH: inner, boxH0: inner } : x)), twin] };
      pages[pi] = { ...p, items: p.items.map((x) => (x.id === it.id ? { ...x, text: head, fresh: undefined } : x)) };
      pages[pi + 1] = n;
      await rowInfo(p);
      api.setPages(settle(pages, pi + 1, { hOf, rows: rowInfoSync }));
    }).catch(() => {});
  }

  // Tables you add yourself: when one gets taller (typing, new rows) the content below it moves down.
  // With split, rows past the footer (and the end of a row that is too tall) continue as a second
  // table at the top of the next page, repeating the header row; everything after it follows.
  function flowTable(pi, id, split) {
    growQ.current = growQ.current.then(async () => {
      const pages = [...(api.getDoc()?.pages || [])];
      let p = pages[pi];
      const it = p?.items.find((x) => x.id === id);
      const el = scrollRef.current?.querySelector(`.pe-page [data-id="${id}"] table`);
      if (!it || !el || it.angle) return;
      const Ht = el.offsetHeight;
      if (it.flowH == null) { api.update(pi, [id], { flowH: Ht }, { history: false }); return; }
      const d = round(Ht - it.flowH);
      const overflow = p.foot != null ? it.y + Ht > p.foot + 1 : it.y + Ht > p.h - 30;
      if (Math.abs(d) < 0.5 && !overflow) return;
      if (p.foot == null) {
        const info = await rowInfo(p);
        p = withBands(p, detectBands(p, info?.ink, hOf), hOf);
      }
      if (!split && grewIn.current !== id) { api.checkpoint(); grewIn.current = id; }
      if (Math.abs(d) >= 0.5) p = shiftBody(p, round(it.y + it.flowH), d, id);
      let items = p.items.map((x) => (x.id === id ? { ...x, flowH: Ht } : x));
      const F = footOf(p);
      if (split && it.y + Ht > F + 1) {
        const rows = [...el.rows].map((r) => r.offsetHeight), hdr = it.header ? 1 : 0;
        const room = F - 4 - it.y;
        let acc = 0, k = 0;
        while (k < rows.length && acc + rows[k] <= room) acc += rows[k++];
        let keep = it.cells.slice(0, k), rest = it.cells.slice(k);
        // Split the row that crosses the footer when it is the only way forward or there is real room left.
        if (k < rows.length && (k <= hdr || room - acc > 40)) {
          const parts = it.cells[k].map((txt, c) => fitText(el.rows[k].cells[c], txt, room - acc));
          if (parts.some((x) => x.head)) {
            keep = [...keep, parts.map((x) => x.head)];
            rest = [parts.map((x) => x.rest), ...it.cells.slice(k + 1)];
            acc = room;
          }
        }
        if (keep.length > hdr && rest.length) {
          const hdrH = hdr ? rows[0] : 0, restH = round(Ht - acc + hdrH);
          const after = round(it.y + Ht);
          // Content after the table keeps its distance from the end of the (now split) table.
          const moved = shiftBody({ ...p, items }, after, round(F + restH - after), id);
          const twin = { ...it, id: newId("t"), y: round(F), cells: hdr ? [it.cells[0], ...rest] : rest, flowH: restH, contOf: it.contOf || it.id, origin: false, oid: undefined };
          items = [...moved.items.map((x) => (x.id === id ? { ...x, cells: keep, flowH: round(acc) } : x)), twin];
          p = { ...moved, items };
        }
      }
      pages[pi] = { ...p, items };
      await rowInfo(pages[pi]);
      // While typing only push things down; page breaks are worked out once the cell is committed.
      api.setPages(split ? settle(pages, pi, { hOf, rows: rowInfoSync }) : pages, { history: false });
    }).catch(() => {});
    return growQ.current;
  }

  // Rendered height of an item (unaffected by zoom); falls back to an estimate.
  function hOf(it) {
    if (it.type === "text" && it.boxH) return it.boxH + (it.padB ?? 0);
    if (it.type === "table" && it.flowH != null) return it.flowH;
    const el = scrollRef.current?.querySelector(`.pe-page [data-id="${it.id}"]`);
    return el ? el.offsetHeight : guessH(it);
  }
  useEffect(() => { if (!editing) grewIn.current = null; }, [editing]);

  // Stable handler table so memoised items only re-render when their own data changes.
  const live = useRef(null);
  // Auto-fit size changes are a consequence of an edit, not an edit of their own: no extra undo step.
  const onFit = (pi, it, patch) => api.update(pi, [it.id], patch, { history: false });
  useLayoutEffect(() => { live.current = { onItemDown, onTap, onDbl, onCommit, onHandle, onFit, growTo, flowTable, onTyping }; });
  const H = useMemo(() => ({
    down: (e, it, pi) => live.current.onItemDown(e, it, pi),
    tap: (e, it, pi) => live.current.onTap(e, it, pi),
    dbl: (e, it, pi) => live.current.onDbl(e, it, pi),
    commit: (pi, it, t, sz, more) => live.current.onCommit(pi, it, t, sz, more),
    fit: (pi, it, patch) => live.current.onFit(pi, it, patch),
    grow: (pi, id, need) => live.current?.growTo(pi, id, need) ?? Promise.resolve(true),
    flow: (pi, id, split) => { requestAnimationFrame(() => live.current?.flowTable(pi, id, split)); },
    handle: (e, it, pi, k) => live.current.onHandle(e, it, pi, k),
    patch: (pi, id, patch, opts) => api.update(pi, [id], patch, opts),
    edit: (id) => api.edit(id),
    typing: (pi, id, patch) => live.current.onTyping(pi, id, patch),
    select: (pi, id) => api.select(pi, [id]),
    checkpoint: () => api.checkpoint(),
    cellFocus: (pi, id, r, c) => { tableCell.current = { pi, id, r, c }; },
  }), [api]);

  return (
    <div className={`pe-canvas tool-${tool}`} ref={scrollRef}>
      <div className="pe-stack">
        {doc.pages.map((p, pi) => (
          <div className="pe-pagewrap" key={p.id}>
            <span className="pe-pnum">Page {pi + 1}</span>
            <CanvasMenu ctx={menu} actions={menuActions}>
            <div className="pe-page" data-i={pi} onContextMenu={(e) => onContext(e, pi)} style={{ width: p.w * zoom, height: p.h * zoom }} onPointerDown={(e) => onPageDown(e, pi)} onClick={(e) => onPageTap(e, pi)} onMouseDown={(e) => { if (tool === "text" || (editing && down.current)) e.preventDefault(); /* a tap elsewhere: keep the focus until the click, or the page zooms back under the finger */ }}
              onDoubleClick={(e) => onPageDbl(e, pi)} onPointerMove={(e) => onPageMove(e, pi)} onPointerEnter={() => preloadCells(p)} onPointerLeave={() => setHoverCell(null)}>
              {near && !near.has(pi) ? (p.thumb && <img className="pe-bg" src={p.thumb} alt="" draggable={false} />) : <div className="pe-pi" style={{ width: p.w, height: p.h, transform: `scale(${zoom})`, "--z": zoom }}>
                <PageBg p={p} />
                {p.items.map((it) => it.type === "table" ? (
                  <TableItem key={it.id} it={it} pi={pi} h={H} zoomRef={zoomRef}
                    selected={sel.page === pi && sel.ids.includes(it.id)} editing={editing === it.id} />
                ) : (
                  <Item
                    key={it.id}
                    it={it}
                    pi={pi}
                    h={H}
                    selected={sel.page === pi && sel.ids.includes(it.id)}
                    single={sel.ids.length === 1}
                    editing={editing === it.id}
                    caretAt={caretAt}
                  />
                ))}
                {hoverCell?.page === pi && !marquee && !editing && (
                  <div className="pe-cell" style={{ left: hoverCell.x, top: hoverCell.y, width: hoverCell.w, height: hoverCell.h }}>
                    <span>{tool === "text" ? "Click to type in this cell" : "Double-click to type"}</span>
                  </div>
                )}
                {marquee?.page === pi && <div className="pe-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
              </div>}
            </div>
            </CanvasMenu>
          </div>
        ))}
      </div>
    </div>
  );
}
