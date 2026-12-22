// Picmend self-hosted AI files. Every model and the ONNX Runtime wasm load from this site under /ai/*, never from
// huggingface.co or a CDN. In production /ai/* is served by the Worker from the R2 bucket "picmend-ai"
// (worker/index.js); locally from .ai-assets/ (astro.config.mjs, tests/serve.mjs), filled by `npm run ai:fetch`.
// Model files mirror Hugging Face's layout, /ai/hf/{repo}/resolve/main/{file}, so transformers.js only needs a new
// remoteHost, and the repo name stays in every cache key (cachedModels()/deleteModel() match on it).
// `source` is where scripts/fetch-ai-assets.mjs gets the file (npm: = copied from node_modules), checked by sha256.

/** Must equal node_modules/onnxruntime-web/package.json "version" (the build transformers.js uses). */
export const ORT_VERSION = "1.31.0-dev.20260914-8d85527a0";
export const HF_HOST = "/ai/hf/";
const ORT = `/ai/ort/${ORT_VERSION}/`;
export const ORT_WASM_PATHS = { mjs: `${ORT}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${ORT}ort-wasm-simd-threaded.asyncify.wasm` };

const hf = (repo, file, bytes, sha256, licence) => ({
  path: `${HF_HOST}${repo}/resolve/main/${file}`, bytes, sha256, licence, source: `https://huggingface.co/${repo}/resolve/main/${file}`,
});
const ORMBG = "onnx-community/ormbg-ONNX", MODNET = "Xenova/modnet", SWIN = "Xenova/swin2SR-lightweight-x2-64";

export const AI_ASSETS = {
  "ort-mjs": { path: ORT_WASM_PATHS.mjs, bytes: 53057, sha256: "0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611", licence: "MIT", source: `npm:onnxruntime-web@${ORT_VERSION}/dist/ort-wasm-simd-threaded.asyncify.mjs` },
  "ort-wasm": { path: ORT_WASM_PATHS.wasm, bytes: 26861777, sha256: "49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082", licence: "MIT", source: `npm:onnxruntime-web@${ORT_VERSION}/dist/ort-wasm-simd-threaded.asyncify.wasm` },
  // Remove background, best: int8 on wasm, fp16 on WebGPU (bg.worker.js).
  "ormbg-config": hf(ORMBG, "config.json", 27, "d0b94ab052ace79177085c66a00a3f014a973edb09999cb0108bb01e65ded060", "Apache-2.0"),
  "ormbg-preprocessor": hf(ORMBG, "preprocessor_config.json", 283, "ed502c6ea29c5fb8aafdafdc5bcf1657dfca09888ff753e5c358672ebcfd448d", "Apache-2.0"),
  "ormbg-int8": hf(ORMBG, "onnx/model_int8.onnx", 44315136, "905f6c0d4e10d64e9ee54216ab2ae0f6ee01f5ee017dadedaba120c4eb854714", "Apache-2.0"),
  "ormbg-fp16": hf(ORMBG, "onnx/model_fp16.onnx", 88117930, "06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57", "Apache-2.0"),
  // Remove background, quick: fp32 on wasm, fp16 on WebGPU.
  "modnet-config": hf(MODNET, "config.json", 83, "e144d8af9b1f09649785c77f592a76bbc69504ae02e43700663b2a9f00d9c8a2", "Apache-2.0"),
  "modnet-preprocessor": hf(MODNET, "preprocessor_config.json", 365, "07d83634b1fdd20142ca6e3fe55ab92b558f56d1b0f005ff3a7926f1c9e1165d", "Apache-2.0"),
  "modnet-fp32": hf(MODNET, "onnx/model.onnx", 25888640, "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9", "Apache-2.0"),
  "modnet-fp16": hf(MODNET, "onnx/model_fp16.onnx", 12984781, "25f165da9bfd30830a575f1f0490f1acd995975cb349bc02f3d79332e1fe5cf6", "Apache-2.0"),
  // Upscale 2x: fp32 on wasm only (upscale.worker.js).
  "swin2sr-config": hf(SWIN, "config.json", 801, "4d240283b55a5178c89555aecde586cf3ac6a5a4a2386515cd2c145aa2f5bdf8", "Apache-2.0"),
  "swin2sr-preprocessor": hf(SWIN, "preprocessor_config.json", 152, "cbc36266fcc93d5bc1e9ca69bcc648ae9d268918ad14cd3507216740f129cc4d", "Apache-2.0"),
  "swin2sr-fp32": hf(SWIN, "onnx/model.onnx", 8078888, "c2abbfe0cc8e685b5e11964970f8ebe3d24072e904fd5545a30ac31ec1e110db", "Apache-2.0"),
  // Magic eraser (erase.worker.js) and faces (ai.js findFaces) fetch one file each.
  migan: hf("andraniksargsyan/migan", "migan_pipeline_v2.onnx", 28079181, "6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b", "MIT"),
  blazeface: hf("litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range", "blaze_face_short_range.tflite", 229746, "b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f", "Apache-2.0"),
};

/** Same-origin path of one asset, e.g. aiUrl("migan") -> "/ai/hf/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx". */
export const aiUrl = (id) => AI_ASSETS[id].path;
