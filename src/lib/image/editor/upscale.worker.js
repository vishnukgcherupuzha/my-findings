// Upscale worker. Swin2SR lightweight x2 (Apache-2.0, Conde et al.) with transformers.js, downloaded once from
// this site. The photo is done in 256 px tiles that overlap, blended at the seams, so memory stays small and
// progress can be shown. Cancel = the page terminates this worker.
import { pipeline, env, RawImage } from "@huggingface/transformers";
import { HF_HOST, ORT_WASM_PATHS } from "../../ai/assets.js";

// Everything loads from this site (/ai/*, see src/lib/ai/assets.js): the models under a Hugging Face-style path, so
// transformers.js only needs a new host, and the ONNX Runtime wasm (~27 MB, kept in R2 as it is over the 25 MiB asset limit).
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = `${self.location.origin}${HF_HOST}`;
env.remotePathTemplate = "{model}/resolve/{revision}/";
env.backends.onnx.wasm.wasmPaths = { mjs: self.location.origin + ORT_WASM_PATHS.mjs, wasm: self.location.origin + ORT_WASM_PATHS.wasm };
const MODEL = "Xenova/swin2SR-lightweight-x2-64";
const TILE = 256, OVERLAP = 32;
let up;

/** Is the model file already in the browser cache? Then there is no download to show. */
async function stored() {
  try { return (await (await caches.open("transformers-cache")).keys()).some((r) => r.url.includes(MODEL) && r.url.endsWith(".onnx")); } catch { return false; }
}

// Processor (wasm) only: in testing, WebGPU was far slower for this model than wasm (about 6 s per part).
async function load() {
  if (!up) {
    const quiet = await stored();
    if (quiet) self.postMessage({ type: "status", text: "Loading the AI model…" });
    up = pipeline("image-to-image", MODEL, {
      device: "wasm", dtype: "fp32",
      progress_callback: (p) => {
        if (!quiet && p.status === "progress" && p.file?.endsWith(".onnx")) self.postMessage({ type: "progress", loaded: p.loaded, total: p.total });
      },
    }).catch((e) => { up = null; throw e; });
  }
  return up;
}

/** Tile start positions along one side: every TILE - OVERLAP px, the last one flush with the edge. */
function starts(n) {
  if (n <= TILE) return [0];
  const out = [];
  for (let s = 0; ; s += TILE - OVERLAP) { out.push(Math.min(s, n - TILE)); if (s + TILE >= n) break; }
  return out;
}

self.onmessage = async ({ data }) => {
  const { data: buf, w, h } = data;
  try {
    const src = new Uint8ClampedArray(buf);
    const run = await load();
    const W = w * 2, H = h * 2, out = new Uint8ClampedArray(W * H * 4).fill(255);
    const xs = starts(w), ys = starts(h), total = xs.length * ys.length;
    let done = 0;
    self.postMessage({ type: "status", text: `Upscaling: 0 of ${total} parts`, loaded: 0, total });
    for (let yi = 0; yi < ys.length; yi++) {
      for (let xi = 0; xi < xs.length; xi++) {
        const tx = xs[xi], ty = ys[yi], tw = Math.min(TILE, w), th = Math.min(TILE, h);
        const rgb = new Uint8ClampedArray(tw * th * 3);
        for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
          const s = ((ty + y) * w + tx + x) * 4, d = (y * tw + x) * 3;
          rgb[d] = src[s]; rgb[d + 1] = src[s + 1]; rgb[d + 2] = src[s + 2];
        }
        const img = new RawImage(rgb, tw, th, 3);
        const res = await run(img);
        // Blend into what the tiles to the left and above already wrote: weight ramps 0 to 1 across the overlap.
        const ovx = xi ? (xs[xi - 1] + TILE - tx) * 2 : 0, ovy = yi ? (ys[yi - 1] + TILE - ty) * 2 : 0;
        const rd = res.data, rc = res.channels, rw = res.width;
        for (let y = 0; y < th * 2; y++) {
          const wy = ovy ? Math.min(1, (y + 0.5) / ovy) : 1;
          for (let x = 0; x < tw * 2; x++) {
            const a = (ovx ? Math.min(1, (x + 0.5) / ovx) : 1) * wy;
            const s = (y * rw + x) * rc, d = ((ty * 2 + y) * W + tx * 2 + x) * 4;
            for (let c = 0; c < 3; c++) out[d + c] = a >= 1 ? rd[s + c] : out[d + c] + (rd[s + c] - out[d + c]) * a;
          }
        }
        done++;
        self.postMessage({ type: "status", text: `Upscaling: ${done} of ${total} parts`, loaded: done, total });
      }
    }
    self.postMessage({ type: "done", data: out.buffer, width: W, height: H }, [out.buffer]);
  } catch (e) {
    self.postMessage({ type: "error", message: e?.message || String(e) });
  }
};
