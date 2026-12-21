// Picmend on-device AI: one honest description per model. The editor shows this before anything downloads,
// and the AI & privacy page lists the same entries, so what we say and what we run never drift apart.

import { applyMatrix, invertMatrix, sourceMatrix } from "./geometry.js";
import { fetchModel } from "./fetch-model.js";

export { fetchModel };

export const AI_MODELS = {
  "remove-bg": {
    tool: "Remove background",
    does: "Finds the main subject and makes everything else see-through, or puts a colour behind it.",
    model: "ORMBG (based on ISNet)",
    maker: "Schirrmacher Labs",
    licence: "Apache-2.0",
    licenceUrl: "https://huggingface.co/onnx-community/ormbg-ONNX",
    source: "https://huggingface.co/onnx-community/ormbg-ONNX",
    repo: "onnx-community/ormbg-ONNX",
    size: { webgpu: 88, wasm: 44 },
    limits: "Fine hair, fur and glass can come out soft. Busy backgrounds may need a second try.",
    status: "live",
  },
  eraser: {
    tool: "Magic eraser", does: "Paint over a person, wire or blemish and it fills the gap with what should be behind it.",
    model: "MI-GAN", maker: "Picsart AI Research", licence: "MIT", repo: "andraniksargsyan/migan",
    source: "https://huggingface.co/andraniksargsyan/migan", licenceUrl: "https://huggingface.co/andraniksargsyan/migan",
    size: { webgpu: 27, wasm: 27 }, cpu: "Your processor. Usually about a second.",
    limits: "Best on small and medium objects. Large areas can look smudged. Paint a little past the edges.", status: "live",
  },
  select: {
    tool: "Smart select", does: "Click an object and it is outlined precisely, ready to cut, blur or adjust.",
    model: "SlimSAM (Segment Anything)", maker: "Zigeng Chen et al.", licence: "Apache-2.0", repo: "Xenova/slimsam-77-uniform",
    source: "https://huggingface.co/Xenova/slimsam-77-uniform", size: { webgpu: 14, wasm: 14 },
    limits: "Click again to add or take away parts.", status: "soon",
  },
  upscale: {
    tool: "Upscale 2x", does: "Doubles the size of small or soft photos and restores some detail.",
    model: "Swin2SR lightweight", maker: "Conde et al.", licence: "Apache-2.0", repo: "Xenova/swin2SR-lightweight-x2-64",
    source: "https://huggingface.co/caidas/swin2SR-lightweight-x2-64", licenceUrl: "https://huggingface.co/caidas/swin2SR-lightweight-x2-64",
    size: { webgpu: 8, wasm: 8 }, cpu: "Your processor. About 6 seconds for each 256 px part, so a large photo takes several minutes.",
    limits: "It cannot invent detail that was never there. Faces can look smooth. Works on photos up to 2048 px on the longest side, and a large photo takes several minutes.", status: "live",
  },
  faces: {
    tool: "Hide faces", does: "Finds every face and blurs it, for privacy before you share.",
    model: "BlazeFace (short range)", maker: "Google MediaPipe", licence: "Apache-2.0", repo: "litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range",
    source: "https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range",
    licenceUrl: "https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range",
    size: { webgpu: 14, wasm: 14 }, cpu: "Your processor. Usually under a second.", from: "the 0.2 MB model from Hugging Face and the face finder engine from this site",
    limits: "Small, side-on or covered faces can be missed. Always check before sharing.", status: "live",
  },
};

const SEEN = "pm-ai-seen";
export const aiSeen = (id) => { try { return JSON.parse(localStorage.getItem(SEEN) || "[]").includes(id); } catch { return false; } };
export const markAiSeen = (id) => {
  try { const s = new Set(JSON.parse(localStorage.getItem(SEEN) || "[]")); s.add(id); localStorage.setItem(SEEN, JSON.stringify([...s])); } catch { /* private mode */ }
};

export async function hasWebGpu() {
  try { return !!navigator.gpu && !!(await navigator.gpu.requestAdapter()); } catch { return false; }
}

/** Models already in the browser cache (transformers.js stores them under "transformers-cache"). Returns { repo: bytes }. */
export async function cachedModels() {
  const out = {};
  try {
    if (!("caches" in self)) return out;
    const c = await caches.open("transformers-cache");
    for (const req of await c.keys()) {
      const m = Object.values(AI_MODELS).find((x) => req.url.includes(x.repo));
      if (!m) continue;
      const res = await c.match(req);
      const n = Number(res?.headers.get("content-length")) || (await res?.clone().blob())?.size || 0;
      out[m.repo] = (out[m.repo] ?? 0) + n;
    }
  } catch { /* cache API blocked */ }
  return out;
}

/** Delete one model's files from the cache. */
export async function deleteModel(repo) {
  if (!("caches" in self)) return;
  const c = await caches.open("transformers-cache");
  await Promise.all((await c.keys()).filter((r) => r.url.includes(repo)).map((r) => c.delete(r)));
}

let bgWorker;
/**
 * Background removal with the existing Picmend worker. Resolves to a mask canvas (alpha = subject).
 * onProgress({ phase: "download"|"run", loaded?, total?, text? })
 */
export async function removeBackground(source, onProgress, signal) {
  const c = mk(source.width, source.height);
  c.getContext("2d").drawImage(source, 0, 0);
  const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read the photo."))), "image/png"));
  onProgress?.({ phase: "run", text: "Loading the AI model…" });
  const m = await job(() => (bgWorker ??= new Worker(new URL("../bg.worker.js", import.meta.url), { type: "module" })), () => { bgWorker = null; },
    { id: 1, blob, kind: "best" }, [], onProgress, signal);
  return createImageBitmap(new ImageData(new Uint8ClampedArray(m.data), m.width, m.height));
}

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const FACE_MODEL = "https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range/resolve/main/blaze_face_short_range.tflite";

/** Faces in a canvas, as boxes in its pixels. The detector module and its runtime load on first use. */
export async function findFaces(canvas, onProgress) {
  onProgress?.({ phase: "run", text: "Loading the face finder…" });
  const { detectFaces } = await import("./faces.js");
  const boxes = await detectFaces(canvas, () => fetchModel(FACE_MODEL, onProgress, 230_000).then((b) => { onProgress?.({ phase: "run", text: "Looking for faces…" }); return b; }));
  return boxes;
}

/** Run a worker job once. Messages: progress / status / done / error, like the background removal worker. */
function job(get, drop, msg, transfer, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const w = get();
    const stop = () => { w.terminate(); drop(); reject(new DOMException("Stopped", "AbortError")); };
    if (signal?.aborted) return stop();
    signal?.addEventListener("abort", stop, { once: true });
    const end = () => signal?.removeEventListener("abort", stop);
    w.onmessage = ({ data: m }) => {
      if (m.type === "progress") onProgress?.({ phase: "download", loaded: m.loaded, total: m.total });
      else if (m.type === "status") onProgress?.({ phase: "run", text: m.text, loaded: m.loaded, total: m.total });
      else if (m.type === "error") { end(); reject(new Error(m.message)); }
      else if (m.type === "done") { end(); resolve(m); }
    };
    w.onerror = (e) => { end(); w.terminate(); drop(); reject(new Error(e.message || "The AI model failed to load.")); };
    w.postMessage(msg, transfer);
  });
}

let eraseWorker;
/**
 * Magic eraser. `strokes` are brush strokes in turned-space ({ pts, width }). They are mapped back onto the source
 * photo, only an area around them goes to the model, and only painted pixels change. Resolves to a full-size canvas.
 */
export async function eraseArea(bmp, doc, strokes, onProgress, signal) {
  const I = invertMatrix(sourceMatrix(doc)), sc = Math.hypot(I[0], I[1]);
  const SW = bmp.width, SH = bmp.height;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) {
    const r = (s.width / 2) * sc;
    for (let i = 0; i < s.pts.length; i += 2) {
      const [x, y] = applyMatrix(I, s.pts[i], s.pts[i + 1]);
      x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
    }
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(SW, x1); y1 = Math.min(SH, y1);
  if (!(x1 > x0 && y1 > y0)) throw new Error("Paint over something on the photo first.");
  // Give the model context: about 3x the painted area, at least 512 px, inside the photo.
  const cw = Math.round(Math.min(SW, Math.max(512, (x1 - x0) * 3))), ch = Math.round(Math.min(SH, Math.max(512, (y1 - y0) * 3)));
  const cx = Math.round(Math.max(0, Math.min(SW - cw, (x0 + x1) / 2 - cw / 2))), cy = Math.round(Math.max(0, Math.min(SH - ch, (y0 + y1) / 2 - ch / 2)));
  const k = Math.min(1, 1536 / Math.max(cw, ch)), mw = Math.max(8, Math.round(cw * k)), mh = Math.max(8, Math.round(ch * k));
  // Mask at model size: the strokes drawn through turned-space -> source -> crop -> model scale.
  const mc = mk(mw, mh), mx = mc.getContext("2d", { willReadFrequently: true });
  mx.setTransform(k, 0, 0, k, -cx * k, -cy * k); mx.transform(...I);
  mx.strokeStyle = "#fff"; mx.lineCap = "round"; mx.lineJoin = "round";
  for (const s of strokes) {
    mx.lineWidth = s.width; mx.beginPath(); mx.moveTo(s.pts[0], s.pts[1]);
    if (s.pts.length === 2) mx.lineTo(s.pts[0] + 0.01, s.pts[1]);
    for (let i = 2; i < s.pts.length; i += 2) mx.lineTo(s.pts[i], s.pts[i + 1]);
    mx.stroke();
  }
  const ic = mk(mw, mh), ix = ic.getContext("2d", { willReadFrequently: true });
  ix.drawImage(bmp, cx, cy, cw, ch, 0, 0, mw, mh);
  const px = ix.getImageData(0, 0, mw, mh).data, ma = mx.getImageData(0, 0, mw, mh).data, n = mw * mh;
  const rgb = new Uint8Array(n * 3), mask = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    rgb[i] = px[i * 4]; rgb[n + i] = px[i * 4 + 1]; rgb[2 * n + i] = px[i * 4 + 2];
    const fill = ma[i * 4 + 3] > 0; mask[i] = fill ? 0 : 255; any ||= fill;
  }
  if (!any) throw new Error("Paint over something on the photo first.");
  onProgress?.({ phase: "run", text: "Loading the AI model…" });
  const m = await job(() => (eraseWorker ??= new Worker(new URL("./erase.worker.js", import.meta.url), { type: "module" })), () => { eraseWorker = null; },
    { rgb, mask, w: mw, h: mh }, [rgb.buffer, mask.buffer], onProgress, signal);
  const res = new Uint8Array(m.data), out = new ImageData(mw, mh);
  for (let i = 0; i < n; i++) { out.data[i * 4] = res[i]; out.data[i * 4 + 1] = res[n + i]; out.data[i * 4 + 2] = res[2 * n + i]; out.data[i * 4 + 3] = 255; }
  // Keep only the painted pixels (the stroke's soft edge blends them in), then paste back at full size.
  const rc = mk(mw, mh), rx = rc.getContext("2d");
  rx.putImageData(out, 0, 0);
  rx.globalCompositeOperation = "destination-in"; rx.drawImage(mc, 0, 0);
  const full = mk(SW, SH), fx = full.getContext("2d");
  fx.drawImage(bmp, 0, 0);
  fx.imageSmoothingQuality = "high";
  fx.drawImage(rc, 0, 0, mw, mh, cx, cy, cw, ch);
  return full;
}

let upWorker;
/** Upscale 2x on the device. Resolves to a canvas twice the size. Aborting the signal stops the worker. */
export async function upscale2x(bmp, onProgress, signal) {
  const w = bmp.width, h = bmp.height;
  const c = mk(w, h), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  const src = x.getImageData(0, 0, w, h);
  let alpha = false;
  for (let i = 3; i < src.data.length; i += 4) if (src.data[i] < 255) { alpha = true; break; }
  onProgress?.({ phase: "run", text: "Loading the AI model…" });
  const m = await job(() => (upWorker ??= new Worker(new URL("./upscale.worker.js", import.meta.url), { type: "module" })), () => { upWorker = null; },
    { data: src.data.buffer, w, h }, [src.data.buffer], onProgress, signal);
  const img = new ImageData(new Uint8ClampedArray(m.data), m.width, m.height);
  if (alpha) {
    // The model only does colour; see-through areas are scaled the ordinary way.
    const a = mk(m.width, m.height), ax = a.getContext("2d", { willReadFrequently: true });
    ax.imageSmoothingQuality = "high"; ax.drawImage(bmp, 0, 0, m.width, m.height);
    const ad = ax.getImageData(0, 0, m.width, m.height).data;
    for (let i = 3; i < ad.length; i += 4) img.data[i] = ad[i];
  }
  const out = mk(m.width, m.height);
  out.getContext("2d").putImageData(img, 0, 0);
  return out;
}
