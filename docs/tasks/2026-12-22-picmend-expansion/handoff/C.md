# C. blur-face: handoff for the lead

Branch `topic/picmend-c` (worktree, based on fb63291). Shared-file edits below are **already applied in the worktree** so build and tests run. The lead copies them across. `render.js` and `privacy/paint.js` are **not** edited. Their patches are below and were checked by applying them, running the tests, then reverting.

## Files owned by C (new)
- `src/lib/image/blur-face/effects.js`: filter-free `applyEffect(ctx|canvas, box, {kind, strength, colour})` and the pure `applyEffectData(Uint8ClampedArray, W, H, box, opts)`. It fills transparency with the box's opaque average colour first. Blur shrinks the box to 3–14 cells, scales it back up, runs 3 box-blur passes and adds 2–5 levels of noise (never zero) to each pixel. Pixelate uses blocks of at least max(8, side/12). Solid is an opaque fill.
- `src/lib/image/blur-face/boxes.js`: clamp, move, resize, handle drag, centre/plate boxes, face padding, numbering, fitArea, output type.
- `src/lib/image/blur-face/render.js`: `renderPhoto(src, boxes, look, scale, out?, bg?)`.
- `src/components/tools/image/blur-face/BlurFace.jsx` and `blur-face.css`.
- `src/pages/tools/image/blur-face.astro`: now `<ToolLayout slug="blur-face">`. The URL is unchanged.
- `src/assets/tool-icons/blur-face.svg`, `tests/blur-face.spec.js`, `tests/unit/blur-face.test.js`.

## src/tools.js
Insert after the `convert-image` entry; the lead can reorder for the home band. The entry is the full block in the worktree's `src/tools.js` (search `slug: "blur-face"`). Copy comes from F 2.7, with two changes:
- The plate FAQ names the button "Add number plate".
- There is one extra FAQ, "Why aren't number plates found automatically?", because the brief says the page must explain why.

`icon: "scan-eye"` is used because `LucideIcon.jsx` has no `scan-face`. If you add `ScanFace` there, use `"scan-face"`.

## src/picmendVariants.js
- Remove the whole `blur-face` variant entry and `VARIANT_SHOTS["blur-face"]`. The editor screenshot no longer matches, and no new shot was taken because we have no licensed face photos.
- Siblings that pointed at `blur-face` (F 1c):
  - `youtube-thumbnail-size`: `["instagram-image-size", "add-text-to-photo", "crop-image"]`
  - `crop-image`: `["instagram-image-size", "remove-object-from-photo", "add-text-to-photo"]`
  - `add-text-to-photo`: `["youtube-thumbnail-size", "crop-image", "instagram-image-size"]`
  - `remove-object-from-photo`: `["upscale-image", "crop-image", "white-background"]` (F's final version `["crop-image", "white-background", "add-text-to-photo"]` applies once E moves upscale-image).
- `TOOL_GUIDES`: remove `blur-faces-in-photo` from `image-editor` and add `"blur-face": ["blur-faces-in-photo", "redact-screenshot-before-sharing", "remove-location-from-photos"]`.
- There were no aliases or redirects for blur-face. `LinemendCallout slugs={["blur-face", …]}` in two articles now resolves to the tool. No other code uses the variant id.

## tests/unit/image-core.test.js
The image category list gains `"blur-face"`. Each new tool will break this exact-order assertion; consider `toEqual(expect.arrayContaining([...]))`.

## Patch: src/lib/privacy/paint.js (fixes the WebKit scrubber privacy bug)
With this applied, `screenshot-scrubber.spec.js` passes in desktop, firefox and webkit (15/15). Before, WebKit had 5.6% original pixels.
```diff
-const mk = (w, h) => { ... };
-/** Average colour ... */ function average(src, r) { ... }
-function effect(ctx, src, r, mode) { ...canvas filter / downsample... }
+import { applyEffect } from "../image/blur-face/effects.js";
+
+const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
+
+/** Apply one box with the filter-free effects (same pixels in every browser; solid replaces, blur/pixelate never keep originals). */
+function effect(ctx, r, mode) {
+  if (r.w < 1 || r.h < 1) return;
+  applyEffect(ctx, r, mode === "solid" ? { kind: "solid", colour: "#000000" } : { kind: mode === "pixelate" ? "pixelate" : "blur", strength: 70 });
+}
 ...in paint():
-  const soft = on.filter((b) => b.mode !== "solid");
-  if (soft.length) { const base = ...; for (const b of soft) effect(ctx, base, rect(b), b.mode); }
-  for (const b of on.filter((b) => b.mode === "solid")) effect(ctx, src, rect(b), "solid");
+  for (const b of on.filter((b) => b.mode !== "solid")) effect(ctx, rect(b), b.mode);
+  for (const b of on.filter((b) => b.mode === "solid")) effect(ctx, rect(b), "solid");
```
(`mk` is still used by `render()`.) Update the file's header comment to "uses lib/image/blur-face/effects.js".

## Patch: src/lib/image/editor/render.js `redact()`
```diff
+import { applyEffect } from "../blur-face/effects.js";
 ...
 function redact(ctx, base, o, s) {
   const r = norm(o), x = r.x * s, y = r.y * s, w = r.w * s, h = r.h * s;
   if (w < 1 || h < 1) return;
-  const amt = Math.max(1, (o.amount ?? 60) / 100);
   ctx.save();
   ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
   if (o.mode === "solid") { ctx.fillStyle = o.color ?? "#111"; ctx.fillRect(x, y, w, h); }
-  else if (o.mode === "pixelate") { ... } else { ...ctx.filter blur / downsample... }
+  else {
+    // Filter-free blur/pixelate (same result in every browser), from the untouched `base` pixels of this box.
+    ctx.drawImage(base, x, y, w, h, x, y, w, h);
+    applyEffect(ctx, { x, y, w, h }, { kind: o.mode === "pixelate" ? "pixelate" : "blur", strength: o.amount ?? 60 });
+  }
   ctx.restore();
 }
```
Checked: lint is clean, and image-editor.spec passes in desktop. In webkit, the only failure is the known session-restore one after reload. Cost: `renderFinal` now runs a JS blur for each redact box on every frame. That is fine at preview size, but if dragging large boxes feels slow, cache the effect per box (key: rect, mode and amount).

## faces-adapter.js (small and safe, not applied)
```js
export const FACES_AVAILABLE = true;
export async function findFaces(canvas) {
  const { findFaces: run } = await import("../image/editor/ai.js");
  return (await run(canvas)).map(({ x, y, w, h, score }) => ({ x, y, w, h, confidence: score }));
}
```
Caveat: the scrubber's "Find faces" would then download about 14 MB (BlazeFace plus the MediaPipe wasm) with no notice or progress. Show `<ModelGate model={AI_MODELS.faces} …>` first, or at least the size in the button.

## For F (copy) and the lead
- Button and label names for the `blur-faces-in-photo.mdx` rewrite:
  - Buttons: **Add box**, **Add number plate**, **Draw a box**, **Check the result**, **Back to editing**, **Download JPG/PNG/WEBP**, **Next photo**, **Skip this photo**.
  - Effects: **Solid cover (recommended)**, **Blur**, **Pixelate**, with cover colours Black, White and Grey.
  - The tick reads "I have checked that every face and plate is covered".
  - The face finder card button reads "Download 14 MB and start".
- `VeilmendHub.astro` line 29: the note "Find and blur every face automatically." should become "Find faces, cover them and number plates." The URL is already right.
- Hub prose "blur a face: use the image editor" → link `/tools/image/blur-face` (F 3).
- ToolNav: add blur-face to the Edit section (F 1c).

## Left out
- No automatic plate detection (C-plate-models.md).
- No tool screenshot for the page (`TOOL_SHOTS`), because there are no licensed face photos.
- The per-box strength is shared per photo; only the effect type can be overridden per box.
- Very large photos are worked on at up to 50 MP (16 MP on iOS), and the page says so when that happens.
