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

/**
 * @param {ArrayBuffer} data
 * @param {{onProgress?: (done:number,total:number)=>void, password?: string, signal?: AbortSignal}} opts
 * @returns {Promise<{html: string, pages: number, title: string, warnings: string[]}>}
 */
export async function convertPdf(data, { onProgress, password, signal } = {}) {
  const task = pdfjs.getDocument({ data, password, fontExtraProperties: true, isEvalSupported: false });
  const doc = await task.promise;
  const fonts = new Map(); // loadedName -> {family, css}
  const pagesHtml = [];
  const warnings = [];
  const thumbs = []; // small JPEG previews of each page, for the sidebar navigator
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
        let family = null, css = "";
        try {
          const f = page.commonObjs.get(name);
          if (f?.data && !f.missingFile) {
            family = `pdf_${name}`;
            const mime = f.mimetype || "font/opentype";
            css = `@font-face{font-family:"${family}";src:url(data:${mime};base64,${toBase64(f.data)});}`;
            const face = new FontFace(family, f.data);
            await face.load();
            document.fonts.add(face);
          }
        } catch { family = null; }
        fonts.set(name, { family, css });
      }

      const spans = [];
      for (const item of text.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const style = text.styles[item.fontName] || {};
        const tx = Util.transform(view.transform, item.transform);
        let angle = Math.atan2(tx[1], tx[0]);
        if (style.vertical) angle += Math.PI / 2;
        const size = Math.hypot(tx[2], tx[3]);
        if (size < 0.5) continue;
        const ascent = style.ascent ? style.ascent : style.descent ? 1 + style.descent : 0.8;
        const left = angle === 0 ? tx[4] : tx[4] + size * ascent * Math.sin(angle);
        const top = angle === 0 ? tx[5] - size * ascent : tx[5] - size * ascent * Math.cos(angle);
        const target = (style.vertical ? item.height : item.width) * cssScale;

        const fam = fonts.get(item.fontName)?.family;
        const stack = `${fam ? `"${fam}",` : ""}${style.fontFamily || "sans-serif"}`;
        mctx.font = `${size}px ${stack}`;
        const measured = mctx.measureText(item.str).width;
        const sx = measured > 0 && target > 0 ? target / measured : 1;

        const color = sampleColor(full, bg, left, top, Math.max(target, 1), size * 1.2, BG_SCALE);
        let transform = "";
        if (angle) transform += `rotate(${r2((angle * 180) / Math.PI)}deg) `;
        if (Math.abs(sx - 1) > 0.005) transform += `scaleX(${r2(sx * 1000) / 1000})`;
        spans.push(
          `<span style="left:${r2(left)}px;top:${r2(top)}px;font-size:${r2(size)}px;font-family:${esc(stack)};color:${color}${transform ? `;transform:${transform.trim()}` : ""}">${esc(item.str)}</span>`,
        );
      }

      const links = [];
      let annots = [];
      try { annots = await page.getAnnotations(); } catch { warnings.push(`Page ${n}: links could not be read`); }
      for (const a of annots) {
        if (a.subtype !== "Link" || !a.url || !a.rect) continue;
        // PDF.js v6 has no convertToViewportRectangle: map both corners, then normalise.
        const [ax, ay] = view.convertToViewportPoint(a.rect[0], a.rect[1]);
        const [bx, by] = view.convertToViewportPoint(a.rect[2], a.rect[3]);
        const [x1, y1, x2, y2] = Util.normalizeRect([ax, ay, bx, by]);
        links.push(`<a href="${esc(a.url)}" target="_blank" rel="noopener" style="left:${r2(x1)}px;top:${r2(y1)}px;width:${r2(x2 - x1)}px;height:${r2(y2 - y1)}px"></a>`);
      }

      if (!spans.length) warnings.push(`Page ${n} has no text layer (scanned image?)`);
      const W = r2(view.width), H = r2(view.height);
      const bgUrl = bg.canvas.toDataURL("image/png");
      const tc = document.createElement("canvas");
      tc.width = 160; tc.height = Math.round((160 * full.canvas.height) / full.canvas.width);
      tc.getContext("2d").drawImage(full.canvas, 0, 0, tc.width, tc.height);
      thumbs.push(tc.toDataURL("image/jpeg", 0.7));
      pagesHtml.push(
        `<section class="pg" style="--w:${W};--h:${H}" data-page="${n}"><div class="pi" style="width:${W}px;height:${H}px"><img class="bg" alt="" src="${bgUrl}"><div class="tx">${spans.join("")}</div><div class="ln">${links.join("")}</div></div></section>`,
      );
      bg.canvas.width = full.canvas.width = 0; // free memory
      page.cleanup();
      onProgress?.(n, doc.numPages);
    }
  } finally {
    await task.destroy();
  }

  const fontCss = [...fonts.values()].map((f) => f.css).join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title || "Converted PDF")}</title>
<style>${fontCss}
html,body{margin:0;background:#e9e9ec}
body{padding:16px 0}
.pg{width:min(calc(100% - 16px),calc(var(--w)*1px));aspect-ratio:var(--w)/var(--h);margin:0 auto 16px;position:relative;overflow:hidden;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2)}
.pi{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(var(--s,1))}
.bg{position:absolute;inset:0;width:100%;height:100%;user-select:none}
.tx span{position:absolute;white-space:pre;line-height:1;transform-origin:0 0}
.ln a{position:absolute}
</style></head><body>
${pagesHtml.join("\n")}
<script>(function(){function f(){document.querySelectorAll('.pg').forEach(function(p){p.style.setProperty('--s',p.clientWidth/parseFloat(p.style.getPropertyValue('--w')))})}addEventListener('resize',f);f()})()</script>
</body></html>`;
  return { html, pages: pagesHtml.length, title, warnings, thumbs };
}

export const PasswordException = pdfjs.PasswordException;
