// Screenshot scrubber: face finder adapter.
// TODO(lead): Picmend's on-device face finder (src/lib/image/editor/faces.js, MediaPipe, on topic/image-editor-ai)
// isn't merged yet. Once it is, set FACES_AVAILABLE = true and implement findFaces with
// `const { detectFaces } = await import("../image/editor/faces.js")` plus its model loader. Until then the
// tool shows "Find faces" disabled with an honest note, and people cover faces by hand.

export const FACES_AVAILABLE = false;

/**
 * @param {HTMLCanvasElement} _canvas full picture
 * @returns {Promise<{ x: number, y: number, w: number, h: number, confidence?: number }[]>} face rects in canvas pixels
 */
export async function findFaces(_canvas) {
  return [];
}
