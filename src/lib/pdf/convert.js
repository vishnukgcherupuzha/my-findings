// PDF -> faithful HTML, entirely in the browser (PDF.js, Apache-2.0).
//
// Each PDF page becomes a fixed-size box with three layers:
//   1. background: the page rendered by PDF.js with all text-drawing operators filtered out
//      (so vectors, images, shading are pixel-exact and text is NOT baked in),
//   2. text: absolutely positioned <span>s using the PDF's own embedded fonts, colour sampled
//      from the page, horizontally scaled so each run is exactly as wide as in the PDF,
//   3. links: <a> elements for URI annotations.
// The output is a single self-contained HTML document (fonts + backgrounds inlined).

import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const { OPS, Util } = pdfjs;
const TEXT_OPS = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);
const BG_SCALE = 2; // background raster resolution relative to CSS px (crisp on retina)
export const MAX_BYTES = 50 * 1024 * 1024;

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const r2 = (n) => Math.round(n * 100) / 100;

function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function renderCanvas(page, viewport, filter) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const canvasContext = canvas.getContext("2d", { willReadFrequently: true });
  await page.render({ canvas, canvasContext, viewport, operationsFilter: filter }).promise;
  return { canvas, ctx: canvasContext };
}

// Colour of a text run = average of pixels that differ most between the full render and the text-less background.
function sampleColor(full, bg, x, y, w, h, scale) {
  const X = Math.max(0, Math.floor(x * scale)), Y = Math.max(0, Math.floor(y * scale));
  const W = Math.min(full.canvas.width - X, Math.ceil(w * scale)), H = Math.min(full.canvas.height - Y, Math.ceil(h * scale));
  if (W <= 0 || H <= 0) return "#000";
  const a = full.ctx.getImageData(X, Y, W, H).data, b = bg.ctx.getImageData(X, Y, W, H).data;
  let best = 0, r = 0, g = 0, bl = 0, n = 0;
  const diffs = new Float32Array(a.length / 4);
  for (let i = 0, p = 0; i < a.length; i += 4, p++) {
    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    diffs[p] = d;
    if (d > best) best = d;
  }
  if (best < 30) return "#000";
  for (let i = 0, p = 0; i < a.length; i += 4, p++) {
    if (diffs[p] >= best * 0.85) { r += a[i]; g += a[i + 1]; bl += a[i + 2]; n++; }
  }
  const hex = (v) => Math.round(v / n).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

const measureCtx = () => document.createElement("canvas").getContext("2d");
let uid = 0;
export const newId = (p = "el") => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;

// PDF.js returns text in fragments (often one per word or glyph run). Join fragments that sit on the
// same baseline with the same style into one line, so each line is a single editable element.
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const sameColor = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 90; };
function mergeRuns(runs) {
  const out = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (
      last && !last.angle && !r.angle && last.font === r.font && sameColor(last.color, r.color) &&
      Math.abs(last.size - r.size) < 0.6 && Math.abs(last.y - r.y) < r.size * 0.25
    ) {
      const gap = r.x - (last.x + last.tw);
      if (gap > -r.size * 0.3 && gap < r.size * 1.2) {
        last.text += (gap > r.size * 0.12 && !last.text.endsWith(" ") && !r.text.startsWith(" ") ? " " : "") + r.text;
        last.tw = r.x + r.tw - last.x;
        continue;
      }
    }
    out.push({ ...r });
  }
  return out;
}

/**
 * Parse a PDF into an editable page model.
 * Page units are CSS px at 96 dpi. Text items are absolutely positioned lines.
 * @returns {Promise<{title:string, fontCss:string, warnings:string[], pages:Array<{w:number,h:number,bg:string,thumb:string,items:any[],links:any[]}>}>}
 */
export async function extractPdf(data, { onProgress, password, signal } = {}) {
  const task = pdfjs.getDocument({ data, password, fontExtraProperties: true, isEvalSupported: false });
  const doc = await task.promise;
  const fonts = new Map(); // loadedName -> {family, css}
  const pages = [];
  const warnings = [];
  const mctx = measureCtx();
  let title = "";
  try {
    const meta = await doc.getMetadata().catch(() => null);
    title = meta?.info?.Title || "";

    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const page = await doc.getPage(n);
      const cssScale = 96 / 72; // PDF points -> CSS px
      const view = page.getViewport({ scale: cssScale });
      const raster = page.getViewport({ scale: cssScale * BG_SCALE });

      const bg = await renderCanvas(page, raster, (i, list) => !TEXT_OPS.has(list.fnArray[i]));
      const full = await renderCanvas(page, raster);
      const text = await page.getTextContent();

      // Register fonts used on this page (data is available after render).
      for (const name of Object.keys(text.styles)) {
        if (fonts.has(name)) continue;
        let family = null, css = "", psName = "";
        try {
          const f = page.commonObjs.get(name);
          psName = (f?.name || "").replace(/^[A-Z]{6}\+/, "");
          if (f?.data && !f.missingFile) {
            family = `pdf_${name}`;
            const mime = f.mimetype || "font/opentype";
            css = `@font-face{font-family:"${family}";src:url(data:${mime};base64,${toBase64(f.data)});}`;
            const face = new FontFace(family, f.data);
            await face.load();
            document.fonts.add(face);
          }
        } catch { family = null; }
        fonts.set(name, { family, css, psName });
      }

      const runs = [];
      for (const item of text.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const style = text.styles[item.fontName] || {};
        const tx = Util.transform(view.transform, item.transform);
        let angle = Math.atan2(tx[1], tx[0]);
        if (style.vertical) angle += Math.PI / 2;
        const size = Math.hypot(tx[2], tx[3]);
        if (size < 0.5) continue;
        const ascent = style.ascent ? style.ascent : style.descent ? 1 + style.descent : 0.8;
        const x = angle === 0 ? tx[4] : tx[4] + size * ascent * Math.sin(angle);
        const y = angle === 0 ? tx[5] - size * ascent : tx[5] - size * ascent * Math.cos(angle);
        const tw = (style.vertical ? item.height : item.width) * cssScale;
        const fam = fonts.get(item.fontName)?.family;
        const font = `${fam ? `"${fam}",` : ""}${style.fontFamily || "sans-serif"}`;
        const color = sampleColor(full, bg, x, y, Math.max(tw, 1), size * 1.2, BG_SCALE);
        runs.push({ text: item.str, x, y, size, font, psName: fonts.get(item.fontName)?.psName || style.fontFamily || "", color, tw, angle: r2((angle * 180) / Math.PI) });
      }

      const items = mergeRuns(runs).map((r) => {
        mctx.font = `${r.size}px ${r.font}`;
        const measured = mctx.measureText(r.text).width;
        const sx = measured > 0 && r.tw > 0 ? r.tw / measured : 1;
        return {
          id: newId("t"), type: "text", text: r.text, x: r2(r.x), y: r2(r.y), size: r2(r.size), font: r.font, psName: r.psName, tw: r2(r.tw), color: r.color,
          angle: r.angle || 0, sx: Math.abs(sx - 1) > 0.005 && sx > 0.5 && sx < 2 ? Math.round(sx * 1000) / 1000 : 1,
          bold: false, italic: false, underline: false, opacity: 1, origin: true,
        };
      });

      const links = [];
      let annots = [];
      try { annots = await page.getAnnotations(); } catch { warnings.push(`Page ${n}: links could not be read`); }
      for (const a of annots) {
        // Typed-on text (FreeText annotations, e.g. filled-in forms): its appearance is text, so the text-free
        // background drops it. Add it back as a normal editable text item.
        if (a.subtype === "FreeText" && a.rect && (a.textContent?.length || a.contentsObj?.str)) {
          const [ax, ay] = view.convertToViewportPoint(a.rect[0], a.rect[1]);
          const [bx, by] = view.convertToViewportPoint(a.rect[2], a.rect[3]);
          const [x1, y1, x2] = Util.normalizeRect([ax, ay, bx, by]);
          const lines = a.textContent?.length ? a.textContent : a.contentsObj.str.split(/\r\n?|\n/);
          const da = /([\d.]+)\s+Tf/.exec(a.defaultAppearanceData?.fontSize ? "" : a.defaultAppearance || "");
          const size = (a.defaultAppearanceData?.fontSize || (da ? +da[1] : 0) || 12) * cssScale;
          const rgb = a.defaultAppearanceData?.fontColor;
          const color = rgb ? `#${[...rgb].map((v) => v.toString(16).padStart(2, "0")).join("")}` : "#000000";
          lines.forEach((t, i) => {
            if (!t.trim()) return;
            mctx.font = `${size}px Helvetica, Arial, sans-serif`;
            items.push({
              id: newId("t"), type: "text", text: t, x: r2(x1 + 2 * cssScale), y: r2(y1 + 2 * cssScale + i * size * 1.15), size: r2(size),
              font: "Helvetica, Arial, sans-serif", psName: "Helvetica", tw: r2(Math.min(mctx.measureText(t).width, x2 - x1)), color,
              angle: 0, sx: 1, bold: false, italic: false, underline: false, opacity: 1, origin: true,
            });
          });
          continue;
        }
        if (a.subtype !== "Link" || !a.url || !a.rect) continue;
        // PDF.js v6 has no convertToViewportRectangle: map both corners, then normalise.
        const [ax, ay] = view.convertToViewportPoint(a.rect[0], a.rect[1]);
        const [bx, by] = view.convertToViewportPoint(a.rect[2], a.rect[3]);
        const [x1, y1, x2, y2] = Util.normalizeRect([ax, ay, bx, by]);
        links.push({ url: a.url, x: r2(x1), y: r2(y1), w: r2(x2 - x1), h: r2(y2 - y1) });
      }

      if (!items.length) warnings.push(`Page ${n} has no text layer (scanned image?)`);
      const tc = document.createElement("canvas");
      tc.width = 160; tc.height = Math.round((160 * full.canvas.height) / full.canvas.width);
      tc.getContext("2d").drawImage(full.canvas, 0, 0, tc.width, tc.height);
      pages.push({
        id: newId("p"), w: r2(view.width), h: r2(view.height),
        bg: bg.canvas.toDataURL("image/png"), thumb: tc.toDataURL("image/jpeg", 0.7), items, links,
      });
      bg.canvas.width = full.canvas.width = 0; // free memory
      page.cleanup();
      onProgress?.(n, doc.numPages);
    }
  } finally {
    await task.destroy();
  }
  return { title, warnings, pages, fontCss: [...fonts.values()].map((f) => f.css).join("\n") };
}

const px = (n) => `${r2(n)}px`;

// Reflowed pages (see pdf-editor/reflow.js) draw the background in horizontal slices.
function bgHtml(p) {
  if (!p.bg) return "";
  if (!p.slices) return `<img class="bg" alt="" src="${p.bg}">`;
  return `<div class="bgs" style="--bg:url('${p.bg}');--bh:${px(p.h)}">${p.slices.map((s) => s.fill
    ? `<img class="bf" alt="" src="${s.fill}" style="top:${px(s.y)};height:${px(s.h)}">`
    : `<div class="bs" style="top:${px(s.y)};height:${px(s.h + 0.5)};background-position:0 ${px(-s.sy)}"></div>`).join("")}</div>`;
}

/** CSS declarations for one element; shared by the editor canvas (as a style object source) and the HTML export. */
export function itemCss(it) {
  const t = [];
  if (it.angle) t.push(`rotate(${it.angle}deg)`);
  if (it.type === "text" && it.sx && it.sx !== 1) t.push(`scaleX(${it.sx})`);
  const base = [`left:${px(it.x)}`, `top:${px(it.y)}`];
  if (t.length) base.push(`transform:${t.join(" ")}`);
  if (it.opacity != null && it.opacity !== 1) base.push(`opacity:${it.opacity}`);
  if (it.type === "text") {
    base.push(`font-size:${px(it.size)}`, `font-family:${it.font}`, `color:${it.color}`);
    if (it.bold) base.push("font-weight:700");
    if (it.italic) base.push("font-style:italic");
    if (it.underline) base.push("text-decoration:underline");
    if (it.w) base.push(`width:${px(it.w)}`, "white-space:pre-wrap", "overflow-wrap:anywhere", `text-align:${it.align || "left"}`, "line-height:1.3");
    if (it.bg) base.push(`background:${it.bg}`);
  } else if (it.type === "table") {
    base.push(`width:${px(it.cols.reduce((a, b) => a + b, 0))}`, `font-size:${px(it.size)}`, `font-family:${it.font}`, `color:${it.color}`);
  } else {
    base.push(`width:${px(it.w)}`, `height:${px(it.h)}`);
    if (it.type === "rect") {
      base.push(`background:${it.fill || "transparent"}`);
      if (it.stroke && it.strokeWidth) base.push(`border:${px(it.strokeWidth)} solid ${it.stroke}`);
      if (it.radius) base.push(`border-radius:${px(it.radius)}`);
      if (it.blend) base.push(`mix-blend-mode:${it.blend}`);
    }
  }
  return base.join(";");
}

/** Crop of an image item: fractions trimmed from each side of the source image. */
export const cropOf = (it) => {
  const c = it.crop || {};
  return { l: c.l || 0, t: c.t || 0, r: c.r || 0, b: c.b || 0 };
};
export const hasCrop = (it) => { const c = cropOf(it); return c.l + c.t + c.r + c.b > 0; };

/** CSS for the <img> inside a cropped image box: the full image, offset so only the crop shows. */
export function cropImgCss(it) {
  const c = cropOf(it), fw = 1 - c.l - c.r, fh = 1 - c.t - c.b, pct = (n) => `${Math.round(n * 1e4) / 100}%`;
  return `position:absolute;max-width:none;left:${pct(-c.l / fw)};top:${pct(-c.t / fh)};width:${pct(1 / fw)};height:${pct(1 / fh)}`;
}

/** CSS for one table cell (row r). Shared by the editor and the export so both look identical. */
export function tableCellCss(it, r) {
  const pad = it.pad ?? 6;
  const out = [`border:${px(it.strokeWidth ?? 1)} solid ${it.stroke || "#1C1F16"}`, `padding:${px(pad)}`, `height:${px(it.size * 1.3 + pad * 2)}`,
    "vertical-align:top", "white-space:pre-wrap", "overflow-wrap:anywhere", "text-align:left"];
  if (it.header && r === 0) out.push(`background:${it.headerFill || "#DFE5D3"}`, "font-weight:700");
  return out.join(";");
}

const tableHtml = (it, style) =>
  `<table class="tb" style="${style}"><colgroup>${it.cols.map((w) => `<col style="width:${px(w)}">`).join("")}</colgroup><tbody>${it.cells
    .map((row, r) => `<tr>${row.map((c) => `<td style="${esc(tableCellCss(it, r))}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

/** Render the page model to one self-contained HTML document. `print` lays pages out 1:1 for Save as PDF. */
export function renderHtml(model, { print = false } = {}) {
  const pages = model.pages.map((p, i) => {
    const els = p.items.filter((it) => !it.hidden).map((it) => {
      const style = esc(itemCss(it));
      if (it.type === "text") return `<span class="t" style="${style}">${esc(it.text)}</span>`;
      if (it.type === "image") return hasCrop(it)
        ? `<div class="im" style="${style};overflow:hidden"><img alt="" src="${it.src}" style="${cropImgCss(it)}"></div>`
        : `<img class="im" alt="" src="${it.src}" style="${style}">`;
      if (it.type === "table") return tableHtml(it, style);
      return `<div class="r" style="${style}"></div>`;
    }).join("");
    const links = (p.links || []).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener" style="left:${px(l.x)};top:${px(l.y)};width:${px(l.w)};height:${px(l.h)}"></a>`).join("");
    return `<section class="pg" style="--w:${p.w};--h:${p.h}" data-page="${i + 1}"><div class="pi" style="width:${px(p.w)};height:${px(p.h)}">${bgHtml(p)}<div class="tx">${els}</div><div class="ln">${links}</div></div></section>`;
  }).join("\n");
  const first = model.pages[0] || { w: 816, h: 1056 };
  const layout = print
    ? `@page{size:${px(first.w)} ${px(first.h)};margin:0}html,body{margin:0;background:#fff}.pg{width:calc(var(--w)*1px);height:calc(var(--h)*1px);position:relative;overflow:hidden;break-after:page;background:#fff}.pg:last-child{break-after:auto}.pi{position:absolute;left:0;top:0}`
    : `html,body{margin:0;background:#e9e9ec}body{padding:16px 0}.pg{width:min(calc(100% - 16px),calc(var(--w)*1px));aspect-ratio:var(--w)/var(--h);margin:0 auto 16px;position:relative;overflow:hidden;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2)}.pi{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(var(--s,1))}`;
  const script = print ? "" : `<script>(function(){function f(){document.querySelectorAll('.pg').forEach(function(p){p.style.setProperty('--s',p.clientWidth/parseFloat(p.style.getPropertyValue('--w')))})}addEventListener('resize',f);f()})()</script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(model.title || "Converted PDF")}</title>
<style>${model.fontCss || ""}
${layout}
.bg{position:absolute;inset:0;width:100%;height:100%;user-select:none}
.bgs{position:absolute;inset:0;overflow:hidden}.bs{position:absolute;left:0;width:100%;background-image:var(--bg);background-size:100% var(--bh);background-repeat:no-repeat}.bf{position:absolute;left:0;width:100%}
.tx>*{position:absolute;transform-origin:0 0}.t{white-space:pre;line-height:1}.im{object-fit:fill}
.tb{border-collapse:collapse;table-layout:fixed;line-height:1.3}
.ln a{position:absolute}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
</style></head><body>
${pages}
${script}
</body></html>`;
}

/** One-shot PDF -> HTML (used by the PDF to HTML tool). */
export async function convertPdf(data, opts = {}) {
  const model = await extractPdf(data, opts);
  return { html: renderHtml(model), pages: model.pages.length, title: model.title, warnings: model.warnings, thumbs: model.pages.map((p) => p.thumb) };
}

export const PasswordException = pdfjs.PasswordException;
