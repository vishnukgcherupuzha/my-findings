// Background removal worker. Runs an open-licence segmentation model with transformers.js (ONNX Runtime Web).
// Models (downloaded once from this site, then cached by the browser):
//   best:  onnx-community/ormbg-ONNX (Apache-2.0, ISNet-based), any subject, ~44 MB int8 (wasm) / 88 MB fp16 (webgpu)
//   quick: Xenova/modnet (Apache-2.0), people/portraits, ~13 MB
import { pipeline, env, RawImage } from "@huggingface/transformers";
import { HF_HOST, ORT_WASM_PATHS } from "../ai/assets.js";

// Everything loads from this site (/ai/*, see src/lib/ai/assets.js): the models under a Hugging Face-style path, so
// transformers.js only needs a new host, and the ONNX Runtime wasm (~27 MB, kept in R2 as it is over the 25 MiB asset limit).
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = `${self.location.origin}${HF_HOST}`;
env.remotePathTemplate = "{model}/resolve/{revision}/";
env.backends.onnx.wasm.wasmPaths = { mjs: self.location.origin + ORT_WASM_PATHS.mjs, wasm: self.location.origin + ORT_WASM_PATHS.wasm };
const MODELS = {
  best: { id: "onnx-community/ormbg-ONNX", dtype: { wasm: "int8", webgpu: "fp16" } },
  quick: { id: "Xenova/modnet", dtype: { wasm: "fp32", webgpu: "fp16" } },
};
const cache = {};

async function load(kind, device) {
  const key = `${kind}:${device}`;
  if (!cache[key]) {
    const m = MODELS[kind];
    cache[key] = pipeline("background-removal", m.id, {
      device, dtype: m.dtype[device],
      progress_callback: (p) => {
        if (p.status === "progress" && p.file?.endsWith(".onnx")) self.postMessage({ type: "progress", loaded: p.loaded, total: p.total });
      },
    }).catch((e) => { delete cache[key]; throw e; });
  }
  return cache[key];
}

self.onmessage = async ({ data }) => {
  const { id, blob, kind } = data;
  try {
    const gpu = !!self.navigator?.gpu && !!(await self.navigator.gpu.requestAdapter().catch(() => null));
    let seg;
    try { seg = await load(kind, gpu ? "webgpu" : "wasm"); } catch (e) { if (!gpu) throw e; seg = await load(kind, "wasm"); }
    self.postMessage({ type: "status", text: "Finding the subject…" });
    const img = await RawImage.fromBlob(blob);
    const out = await seg(img);
    const rgba = out.channels === 4 ? out : out.rgba();
    self.postMessage({ type: "done", id, width: rgba.width, height: rgba.height, data: rgba.data.buffer }, [rgba.data.buffer]);
  } catch (e) {
    self.postMessage({ type: "error", id, message: e?.message || String(e) });
  }
};
