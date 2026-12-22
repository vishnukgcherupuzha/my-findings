// ID photo protector: turn the chosen files into page pictures (canvases). JPG, PNG, HEIC and PDF; a PDF gives one picture
// per page. The type is read from the file itself, not its name. File names are dropped here and never used again.
import { capSize, decode } from "../../image/core.js";
import { explainDecodeError } from "../../image/errors.js";

export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_PAGES = 10;
export const MAX_SIDE = 3000; // sharper than any ID check needs, and 10 pages still fit in a phone's memory
const MAX_PIXELS = 100e6;
const HEIC_HELP = "This browser can't open HEIC photos on this page. Open the page in Safari, or turn the photo into a JPG first.";

/** An error whose message is written for the person using the tool. `heic` offers the converter. */
export class OpenError extends Error { heic = false; }
const heicError = () => Object.assign(new OpenError(HEIC_HELP), { heic: true });

const ascii = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));

/** @param {Uint8Array} b first bytes @returns {"jpg"|"png"|"heic"|"pdf"|""} */
export function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "png";
  if (ascii(b, 4, 4) === "ftyp" && /^(hei|hev|mif1|msf1)/.test(ascii(b, 8, 4))) return "heic";
  if (ascii(b, 0, Math.min(1024, b.length)).includes("%PDF-")) return "pdf";
  return "";
}

/** Width × height from a JPG or PNG header, before the browser is asked to hold the whole picture. 0 when unknown. */
export function headerPixels(b, kind) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (kind === "png") return b.length >= 24 ? dv.getUint32(16) * dv.getUint32(20) : 0;
  if (kind !== "jpg") return 0;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return dv.getUint16(i + 5) * dv.getUint16(i + 7);
    if (m === 0xda) return 0;
    i += 2 + dv.getUint16(i + 2);
  }
  return 0;
}

function toCanvas(src) {
  const sw = src.width, sh = src.height;
  if (sw * sh > MAX_PIXELS) { src.close?.(); throw new OpenError("This picture is too large to open here. Send a smaller copy, under 100 megapixels."); }
  const { w, h } = capSize(sw, sh, MAX_SIDE), c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d");
  if (!x) throw new OpenError("This device is out of memory. Close other tabs and try again.");
  x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, w, h);
  src.close?.();
  return c;
}

async function openPicture(file, kind, bytes) {
  if (headerPixels(bytes, kind) > MAX_PIXELS) throw new OpenError("This picture is too large to open here. Send a smaller copy, under 100 megapixels.");
  const plain = new File([file], `scan.${kind}`, { type: kind === "jpg" ? "image/jpeg" : `image/${kind}` });
  // heic2any, the shared HEIC converter, builds code from text. The security policy on these pages blocks that, and then it
  // never answers. So it isn't loaded here: HEIC opens only where the browser reads it itself (Safari, every iPhone browser).
  if (kind === "heic") {
    try { return toCanvas(await createImageBitmap(plain, { imageOrientation: "from-image" })); }
    catch (e) { throw e instanceof OpenError ? e : heicError(); }
  }
  try { return toCanvas(await decode(plain)); }
  catch (e) { throw e instanceof OpenError ? e : new OpenError(explainDecodeError(e, plain)); }
}

async function openPdfPages(file, room, askPassword) {
  const [{ rasterize }, { openPdf, isPasswordError }] = await Promise.all([import("../../pdf/rasterize.js"), import("../../pdf/engine/pdfjs.js")]);
  const data = new Uint8Array(await file.arrayBuffer());
  let doc, password;
  while (!doc) {
    try { doc = await openPdf(data, password); }
    catch (e) {
      if (!isPasswordError(e)) throw new OpenError("This PDF looks damaged or incomplete, so it can't be opened.");
      password = await askPassword(password !== undefined);
      if (!password) throw new OpenError("This PDF is locked. Open it again and type its password.");
    }
  }
  try {
    const n = doc.pdf.numPages;
    if (n > room) throw new OpenError(room < MAX_PAGES ? `This PDF has ${n} pages and there is room for ${room} more.` : `This PDF has ${n} pages. The limit is ${MAX_PAGES}. Save only the ID pages as a new PDF, then open that.`);
    const out = [];
    for (let p = 1; p <= n; p++) {
      const [x0, y0, x1, y1] = (await doc.pdf.getPage(p)).view;
      const dpi = Math.min(300, (MAX_SIDE * 72) / Math.max(1, x1 - x0, y1 - y0));
      const [{ blob }] = await rasterize(doc.pdf, { pages: [p], dpi, format: "png", base: "page" });
      out.push(toCanvas(await createImageBitmap(blob)));
    }
    return out;
  } catch (e) { throw e instanceof OpenError ? e : new OpenError("A page in this PDF couldn't be drawn, so it can't be opened here."); }
  finally { doc.close(); }
}

/**
 * @param {File} file @param {{ room?: number, askPassword: (retry: boolean) => Promise<string|null> }} o room: how many more pages fit
 * @returns {Promise<HTMLCanvasElement[]>} rejects with OpenError
 */
export async function openFile(file, { room = MAX_PAGES, askPassword }) {
  if (!file?.size) throw new OpenError("This file is empty.");
  if (file.size > MAX_BYTES) throw new OpenError(`This file is ${Math.round(file.size / 1048576)} MB. The limit is 50 MB.`);
  if (room < 1) throw new OpenError(`You can add up to ${MAX_PAGES} pages.`);
  let head;
  try { head = new Uint8Array(await file.slice(0, 262144).arrayBuffer()); } catch { throw new OpenError("This file couldn't be read. Choose it again."); }
  const kind = sniff(head);
  if (!kind) throw new OpenError("This isn't a JPG, PNG, HEIC or PDF file.");
  return kind === "pdf" ? openPdfPages(file, room, askPassword) : [await openPicture(file, kind, head)];
}
