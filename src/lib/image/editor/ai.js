// Picmend on-device AI: one honest description per model. The editor shows this before anything downloads,
// and the AI & privacy page lists the same entries, so what we say and what we run never drift apart.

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
    source: "https://huggingface.co/andraniksargsyan/migan", size: { webgpu: 28, wasm: 28 },
    limits: "Best on small and medium objects. Large areas can look smudged.", status: "soon",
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
    source: "https://huggingface.co/Xenova/swin2SR-lightweight-x2-64", size: { webgpu: 4, wasm: 4 },
    limits: "It cannot invent detail that was never there. Faces can look smooth.", status: "soon",
  },
  faces: {
    tool: "Hide faces", does: "Finds every face and blurs it, for privacy before you share.",
    model: "BlazeFace", maker: "Google MediaPipe", licence: "Apache-2.0", repo: "mediapipe/blaze_face_short_range",
    source: "https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector", size: { webgpu: 1, wasm: 1 },
    limits: "Tiny or side-on faces can be missed. Always check before sharing.", status: "soon",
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
export function removeBackground(source, onProgress) {
  return new Promise((resolve, reject) => {
    const c = document.createElement("canvas");
    c.width = source.width; c.height = source.height;
    c.getContext("2d").drawImage(source, 0, 0);
    c.toBlob((blob) => {
      if (!blob) return reject(new Error("Couldn't read the photo."));
      bgWorker ??= new Worker(new URL("../bg.worker.js", import.meta.url), { type: "module" });
      const w = bgWorker;
      w.onmessage = async ({ data: m }) => {
        if (m.type === "progress") onProgress?.({ phase: "download", loaded: m.loaded, total: m.total });
        else if (m.type === "status") onProgress?.({ phase: "run", text: m.text });
        else if (m.type === "error") reject(new Error(m.message));
        else if (m.type === "done") {
          const bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(m.data), m.width, m.height));
          resolve(bmp);
        }
      };
      w.onerror = (e) => { bgWorker = null; reject(new Error(e.message || "The AI model failed to load.")); };
      onProgress?.({ phase: "run", text: "Loading the AI model…" });
      w.postMessage({ id: 1, blob, kind: "best" });
    }, "image/png");
  });
}
