// Picmend editor: on-device face finder (MediaPipe BlazeFace, short range). Runs on the main thread; the model
// takes milliseconds. This module and its runtime (served from our own site) load only on first use.
import { FaceDetector } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

const TILE = 320, STEP = 224; // small tiles overlap by ~100 px, so a face cut by one edge is whole in the next tile
let detector;
function load(getModel) {
  detector ??= getModel()
    .then((buf) => FaceDetector.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetBuffer: new Uint8Array(buf), delegate: "CPU" },
      runningMode: "IMAGE", minDetectionConfidence: 0.5,
    }))
    .catch((e) => { detector = null; throw e; });
  return detector;
}

const iou = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  const i = w * h;
  return i / (a.w * a.h + b.w * b.h - i);
};

/** Share of the smaller box that lies inside the other (a half face at a tile edge inside the whole one). */
const inside = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w <= 0 || h <= 0 ? 0 : (w * h) / Math.min(a.w * a.h, b.w * b.h);
};

/**
 * Faces in a canvas, as boxes in its pixels: [{ x, y, w, h, score }].
 * The model sees a 128 px input and is made for faces that fill much of it, so the photo is also checked in a 2x2
 * grid of large tiles and then in small overlapping tiles (TILE px), where faces of about 30 to 60 px show up.
 */
export async function detectFaces(canvas, getModel) {
  const det = await load(getModel);
  const W = canvas.width, H = canvas.height, found = [];
  // small: in small tiles, skip boxes too big for the tile or cut by an inner tile edge (part of a bigger face).
  const run = (img, ox, oy, small) => {
    for (const d of det.detect(img).detections) {
      const b = d.boundingBox;
      if (!b || b.width <= 0 || b.height <= 0) continue;
      if (small) {
        const m = 2, cut = (b.originX < m && ox > 0) || (b.originY < m && oy > 0) || (b.originX + b.width > img.width - m && ox + img.width < W) || (b.originY + b.height > img.height - m && oy + img.height < H);
        if (cut || b.width > img.width * 0.4) continue;
      }
      // keypoints (BlazeFace: eyes, nose tip, mouth, ears) in canvas pixels; the passport maker uses the eyes for tilt.
      const keypoints = (d.keypoints || []).map((k) => ({ x: k.x * img.width + ox, y: k.y * img.height + oy }));
      found.push({ x: b.originX + ox, y: b.originY + oy, w: b.width, h: b.height, score: d.categories?.[0]?.score ?? 0, keypoints });
    }
  };
  run(canvas, 0, 0);
  const t = document.createElement("canvas"), x = t.getContext("2d");
  const tiles = (tw, th, xs, ys, small) => {
    t.width = tw; t.height = th;
    for (const oy of ys) for (const ox of xs) { x.clearRect(0, 0, tw, th); x.drawImage(canvas, ox, oy, tw, th, 0, 0, tw, th); run(t, ox, oy, small); }
  };
  if (Math.max(W, H) > 1024) {
    const tw = Math.ceil(W * 0.6), th = Math.ceil(H * 0.6);
    tiles(tw, th, [0, W - tw], [0, H - th]);
  }
  if (Math.max(W, H) > TILE * 1.5) {
    const at = (n) => { if (n <= TILE) return [0]; const o = []; for (let s = 0; ; s += STEP) { o.push(Math.min(s, n - TILE)); if (s + TILE >= n) break; } return o; };
    tiles(Math.min(TILE, W), Math.min(TILE, H), at(W), at(H), true);
  }
  // The same face seen more than once (whole image, big and small tiles): keep the more confident box.
  const keep = [];
  for (const f of found.sort((a, b) => b.score - a.score)) if (!keep.some((k) => iou(k, f) > 0.3 || inside(f, k) > 0.6)) keep.push(f);
  return keep;
}
