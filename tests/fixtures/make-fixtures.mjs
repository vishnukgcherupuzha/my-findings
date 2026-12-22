// Builds test photos with known, nasty metadata so the metadata remover can be proved to work.
// Run: node tests/fixtures/make-fixtures.mjs  (uses Playwright's Chromium to encode the base pixels once)
// Output: tests/fixtures/photo-*.{jpg,png,webp}, transparent.png, corrupt.jpg, not-an-image.jpg. These are committed, so tests don't need a browser to make them.
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import zlib from "node:zlib";

const dir = new URL("./", import.meta.url);
const enc = (s) => new TextEncoder().encode(s);
const cat = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

/** Big-endian TIFF writer. ifds: { ifd0: [[tag,type,value]], exif: [...], gps: [...] }. Types: 2 ASCII, 3 SHORT, 4 LONG, 5 RATIONAL[] */
export function buildTiff({ ifd0, exif = [], gps = [] }) {
  const size = (t, v) => (t === 2 ? v.length + 1 : t === 3 ? 2 * (Array.isArray(v) ? v.length : 1) : t === 4 ? 4 : 8 * v.length);
  const plan = (entries) => entries.slice().sort((a, b) => a[0] - b[0]);
  const e0 = plan([...ifd0, ...(exif.length ? [[0x8769, 4, 0]] : []), ...(gps.length ? [[0x8825, 4, 0]] : [])]);
  const ex = plan(exif), gp = plan(gps);
  const ifdLen = (e) => 2 + e.length * 12 + 4;
  const dataLen = (e) => e.reduce((n, [, t, v]) => { const s = size(t, v); return n + (s > 4 ? s + (s & 1) : 0); }, 0);
  const o0 = 8, oEx = o0 + ifdLen(e0) + dataLen(e0), oGp = oEx + (ex.length ? ifdLen(ex) + dataLen(ex) : 0);
  const total = oGp + (gp.length ? ifdLen(gp) + dataLen(gp) : 0);
  const b = new Uint8Array(total), dv = new DataView(b.buffer);
  b.set([0x4d, 0x4d, 0, 42]); dv.setUint32(4, o0);
  const write = (entries, at) => {
    dv.setUint16(at, entries.length);
    let data = at + ifdLen(entries);
    entries.forEach(([tag, t, v], i) => {
      const e = at + 2 + i * 12;
      if (tag === 0x8769) v = oEx; if (tag === 0x8825) v = oGp;
      const s = size(t, v), count = t === 2 ? v.length + 1 : t === 5 ? v.length : Array.isArray(v) ? v.length : 1;
      dv.setUint16(e, tag); dv.setUint16(e + 2, t); dv.setUint32(e + 4, count);
      let p = e + 8;
      if (s > 4) { dv.setUint32(e + 8, data); p = data; data += s + (s & 1); }
      if (t === 2) b.set(enc(v), p);
      else if (t === 3) [].concat(v).forEach((x, k) => dv.setUint16(p + k * 2, x));
      else if (t === 4) dv.setUint32(p, v);
      else v.forEach(([n, d], k) => { dv.setUint32(p + k * 8, n); dv.setUint32(p + k * 8 + 4, d); });
    });
    dv.setUint32(at + 2 + entries.length * 12, 0);
  };
  write(e0, o0); if (ex.length) write(ex, oEx); if (gp.length) write(gp, oGp);
  return b;
}

const tiff = (orientation) => buildTiff({
  ifd0: [[0x010f, 2, "Apple"], [0x0110, 2, "iPhone 15 Pro"], [0x0112, 3, orientation], [0x0131, 2, "17.2"], [0x0132, 2, "2024:06:01 14:22:05"]],
  exif: [[0x9003, 2, "2024:06:01 14:22:05"], [0xa434, 2, "iPhone 15 Pro back camera 6.86mm f/1.78"]],
  gps: [[0x0001, 2, "N"], [0x0002, 5, [[51, 1], [30, 1], [0, 1]]], [0x0003, 2, "W"], [0x0004, 5, [[0, 1], [7, 1], [12, 1]]]],
});
const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" exif:GPSLatitude="51,30.0N" exif:GPSLongitude="0,7.2W" photoshop:City="London"/></rdf:RDF></x:xmpmeta>`;
// A tiny but valid ICC profile header is enough to prove the APP2 ICC block is kept untouched.
const ICC = cat(enc("ICC_PROFILE\0"), new Uint8Array([1, 1]), new Uint8Array(128).fill(7));

const seg = (marker, payload) => { const h = new Uint8Array([0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]); return cat(h, payload); };

function jpegWithMeta(base, orientation) {
  const afterSoi = base.subarray(2);
  return cat(base.subarray(0, 2),
    seg(0xe1, cat(enc("Exif\0\0"), tiff(orientation))),
    seg(0xe1, cat(enc("http://ns.adobe.com/xap/1.0/\0"), enc(XMP))),
    seg(0xe2, ICC),
    seg(0xed, cat(enc("Photoshop 3.0\0"), enc("8BIM\x04\x04\0\0\0\0\0\x0b\x1c\x02\x5a\0\x06London"))),
    seg(0xfe, enc("Taken at 221B Baker Street")),
    afterSoi,
    enc("TRAILING-SECRET-GPS 51.5,-0.12"));
}

const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (u) => { let c = 0xffffffff; for (const x of u) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const pngChunk = (type, data) => { const b = new Uint8Array(12 + data.length), dv = new DataView(b.buffer); dv.setUint32(0, data.length); b.set(enc(type), 4); b.set(data, 8); dv.setUint32(8 + data.length, crc(b.subarray(4, 8 + data.length))); return b; };

function pngWithMeta(base) {
  const ihdrEnd = 8 + 25;
  return cat(base.subarray(0, ihdrEnd),
    pngChunk("sRGB", new Uint8Array([0])),
    pngChunk("eXIf", tiff(1)),
    pngChunk("tEXt", enc("Author\0Jane Doe")),
    pngChunk("zTXt", cat(enc("Comment\0\0"), zlib.deflateSync(Buffer.from("GPS 51.5,-0.12")))),
    pngChunk("iTXt", cat(enc("XML:com.adobe.xmp\0\0\0\0\0"), enc(XMP))),
    pngChunk("tIME", new Uint8Array([0x07, 0xe8, 6, 1, 14, 22, 5])),
    base.subarray(ihdrEnd));
}

function webpWithMeta(base, w, h, orientation) {
  // Canvas WebP is a simple VP8 file. Wrap it in VP8X so EXIF and XMP chunks are allowed.
  const body = base.subarray(12);
  const vp8x = new Uint8Array(18), dv = new DataView(vp8x.buffer);
  vp8x.set(enc("VP8X")); dv.setUint32(4, 10, true); vp8x[8] = 0x08 | 0x04;
  const w1 = w - 1, h1 = h - 1;
  vp8x.set([w1 & 255, (w1 >> 8) & 255, (w1 >> 16) & 255, h1 & 255, (h1 >> 8) & 255, (h1 >> 16) & 255], 12);
  const chunk = (id, data) => { const c = new Uint8Array(8 + data.length + (data.length & 1)); c.set(enc(id)); new DataView(c.buffer).setUint32(4, data.length, true); c.set(data, 8); return c; };
  const all = cat(vp8x, body, chunk("EXIF", tiff(orientation)), chunk("XMP ", enc(XMP)));
  const head = new Uint8Array(12); head.set(enc("RIFF")); new DataView(head.buffer).setUint32(4, 4 + all.length, true); head.set(enc("WEBP"), 8);
  return cat(head, all);
}

const browser = await chromium.launch();
const page = await browser.newPage();
const W = 96, H = 48; // landscape pixels, so orientation 6 must display as 48x96 portrait
const imgs = await page.evaluate(async ({ W, H }) => {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#d33"; x.fillRect(0, 0, W / 2, H); x.fillStyle = "#33d"; x.fillRect(W / 2, 0, W / 2, H);
  x.fillStyle = "#ff0"; x.fillRect(0, 0, 12, 12); // top-left marker
  const out = {};
  for (const [k, t, q] of [["jpg", "image/jpeg", 0.92], ["png", "image/png"], ["webp", "image/webp", 0.9]]) {
    const b = await new Promise((r) => c.toBlob(r, t, q));
    out[k] = Array.from(new Uint8Array(await b.arrayBuffer()));
  }
  // A logo with real transparency: clear background, opaque disc, half-transparent ring.
  const t = document.createElement("canvas"); t.width = 128; t.height = 128;
  const g = t.getContext("2d");
  g.fillStyle = "#1a7f5a"; g.beginPath(); g.arc(64, 64, 40, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "rgba(255,170,0,0.5)"; g.lineWidth = 12; g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
  out.transparent = Array.from(new Uint8Array(await (await new Promise((r) => t.toBlob(r, "image/png"))).arrayBuffer()));
  return out;
}, { W, H });
await browser.close();

const u = (a) => new Uint8Array(a);
writeFileSync(new URL("photo-iphone-rot6.jpg", dir), jpegWithMeta(u(imgs.jpg), 6));
writeFileSync(new URL("photo-upright.jpg", dir), jpegWithMeta(u(imgs.jpg), 1));
writeFileSync(new URL("photo.png", dir), pngWithMeta(u(imgs.png)));
writeFileSync(new URL("photo-rot6.webp", dir), webpWithMeta(u(imgs.webp), W, H, 6));
writeFileSync(new URL("photo.heic", dir), cat(new Uint8Array([0, 0, 0, 24]), enc("ftypheic"), new Uint8Array(12)));
// Error-path fixtures for the image tools.
writeFileSync(new URL("transparent.png", dir), u(imgs.transparent));
writeFileSync(new URL("corrupt.jpg", dir), u(imgs.jpg).subarray(0, Math.floor(imgs.jpg.length / 2))); // truncated JPEG
writeFileSync(new URL("not-an-image.jpg", dir), enc("This is a text file with a .jpg name, not a picture.\n"));
console.log("fixtures written");
