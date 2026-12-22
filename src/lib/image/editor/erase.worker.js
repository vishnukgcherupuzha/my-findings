// Magic eraser worker. Runs MI-GAN (MIT, Picsart AI Research) with ONNX Runtime Web. The model file comes from
// this site once and is kept in the browser cache. Pre and post processing are inside the model:
//   in:  image uint8 [1,3,H,W] RGB planes, mask uint8 [1,1,H,W] (0 = fill this, 255 = keep)
//   out: result uint8 [1,3,H,W]
// Same ONNX Runtime build as transformers.js, so the runtime wasm downloaded for Remove BG is reused.
import * as ort from "onnxruntime-web/webgpu";
import { fetchModel } from "./fetch-model.js";
import { AI_ASSETS, ORT_WASM_PATHS } from "../../ai/assets.js";

// The runtime wasm and the model come from this site (/ai/*, see src/lib/ai/assets.js).
ort.env.wasm.wasmPaths = { mjs: self.location.origin + ORT_WASM_PATHS.mjs, wasm: self.location.origin + ORT_WASM_PATHS.wasm };
const MODEL = self.location.origin + AI_ASSETS.migan.path;
let session;

// Processor (wasm) only: in testing, WebGPU was 60 to 85 times slower for this model than wasm (0.7 s).
function load() {
  session ??= fetchModel(MODEL, (p) => self.postMessage({ type: "progress", loaded: p.loaded, total: p.total }), AI_ASSETS.migan.bytes)
    .then((buf) => {
      self.postMessage({ type: "status", text: "Loading the AI model…" });
      return ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ["wasm"] });
    })
    .catch((e) => { session = null; throw e; });
  return session;
}

self.onmessage = async ({ data }) => {
  const { rgb, mask, w, h } = data;
  try {
    const s = await load();
    self.postMessage({ type: "status", text: "Filling the area…" });
    const out = await s.run({ image: new ort.Tensor("uint8", rgb, [1, 3, h, w]), mask: new ort.Tensor("uint8", mask, [1, 1, h, w]) });
    const res = new Uint8Array(out.result.data);
    self.postMessage({ type: "done", data: res.buffer }, [res.buffer]);
  } catch (e) {
    self.postMessage({ type: "error", message: e?.message || String(e) });
  }
};
