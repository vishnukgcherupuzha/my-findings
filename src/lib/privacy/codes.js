// QR codes and barcodes in a picture, read on the device with zxing-wasm (MIT). Import this module dynamically: the
// 1 MB engine should load only when a picture is opened. zxing-wasm's default is a CDN, so the file is set to our own.
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";

let ready;
const load = () => (ready ??= prepareZXingModule({ overrides: { locateFile: (p, prefix) => (p.endsWith(".wasm") ? wasmUrl : prefix + p) }, fireImmediately: true })
  .catch((e) => { ready = null; throw e; }));

/**
 * @param {ImageData} image
 * @param {{ qrOnly?: boolean, max?: number }} [o]
 * @returns {Promise<{ text: string, format: string, box: { x: number, y: number, w: number, h: number } }[]>} box in image pixels
 */
export async function readCodes(image, { qrOnly = false, max = 16 } = {}) {
  await load();
  const found = await readBarcodes(image, { formats: qrOnly ? ["QRCode", "MicroQRCode"] : [], tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: max });
  return found.filter((r) => r.isValid).map((r) => {
    const ps = Object.values(r.position), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { text: r.text, format: String(r.format), box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } };
  });
}

/** Read codes from a picture file (screenshot or photo of a code). @param {Blob} file */
export async function readCodesFromFile(file, opts) {
  const { decode, capSize, draw, isHeic } = await import("../image/core.js");
  // decode() falls back to heic2any, which the strict policy on these pages blocks, and then it never answers. So HEIC opens
  // only where the browser can do it itself (Safari); elsewhere this rejects and the page says so.
  const src = isHeic(file) ? await createImageBitmap(file, { imageOrientation: "from-image" }) : await decode(/** @type {File} */ (file));
  const { w, h } = capSize(src.width, src.height, 2400);
  const c = draw(src, { w, h, dx: 0, dy: 0, dw: w, dh: h }, "#fff");
  src.close?.();
  return readCodes(c.getContext("2d").getImageData(0, 0, w, h), opts);
}
