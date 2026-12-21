// Magic eraser worker. Runs MI-GAN (MIT, Picsart AI Research) with ONNX Runtime Web. The model file comes from
// Hugging Face once and is kept in the browser cache. Pre and post processing are inside the model:
//   in:  image uint8 [1,3,H,W] RGB planes, mask uint8 [1,1,H,W] (0 = fill this, 255 = keep)
//   out: result uint8 [1,3,H,W]
// Same ONNX Runtime build as transformers.js, so the runtime wasm downloaded for Remove BG is reused.
import * as ort from "onnxruntime-web/webgpu";
import { fetchModel } from "./fetch-model.js";

// The ONNX Runtime wasm is ~27 MB, over Cloudflare's 25 MiB asset limit, so load it from jsDelivr (pinned version).
const ORT = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions?.web ?? "1.31.0-dev.20260914-8d85527a0"}/dist/`;
ort.env.wasm.wasmPaths = { mjs: `${ORT}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${ORT}ort-wasm-simd-threaded.asyncify.wasm` };
const MODEL = "https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx";
let session;

// Processor (wasm) only: in testing, WebGPU was 60 to 85 times slower for this model than wasm (0.7 s).
function load() {
  session ??= fetchModel(MODEL, (p) => self.postMessage({ type: "progress", loaded: p.loaded, total: p.total }), 28_100_000)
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
