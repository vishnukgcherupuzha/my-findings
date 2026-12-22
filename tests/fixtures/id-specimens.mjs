// Draws made-up ID documents for the ID photo protector tests. Nothing here is, or is copied from, a real document:
// the country is Utopia (UTO, the test code in ICAO Doc 9303), the people don't exist, the portrait is a few shapes and
// every picture has SPECIMEN across it. Pictures are made when a test runs and never saved in the repo.
//   node tests/fixtures/id-specimens.mjs <folder>   writes them out to look at
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";

const require = createRequire(import.meta.url);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** ICAO 9303 check digit: weights 7, 3, 1; digits keep their value, A-Z are 10-35, filler is 0. */
export function checkDigit(s) {
  const val = (c) => (c === "<" ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55);
  return String([...s].reduce((n, c, i) => n + val(c) * [7, 3, 1][i % 3], 0) % 10);
}
const fill = (s, n) => s.padEnd(n, "<").slice(0, n);
const withCheck = (s) => s + checkDigit(s);

/** Passport lines: two of 44. */
export function mrzPassport({ surname, given, number, dob, sex, expiry }) {
  const n = withCheck(fill(number, 9)), b = withCheck(dob), e = withCheck(expiry), p = withCheck(fill("", 14));
  return [fill(`P<UTO${surname}<<${given.replace(/ /g, "<")}`, 44), `${n}UTO${b}${sex}${e}${p}${checkDigit(n + b + e + p)}`];
}
/** Card lines: three of 30. */
export function mrzCard({ surname, given, number, dob, sex, expiry }) {
  const a = `I<UTO${withCheck(fill(number, 9))}${fill("", 15)}`, b = withCheck(dob), e = withCheck(expiry);
  return [a, `${b}${sex}${e}UTO${fill("", 11)}${checkDigit(a.slice(5) + b + e + fill("", 11))}`, fill(`${surname}<<${given.replace(/ /g, "<")}`, 30)];
}

const PEOPLE = {
  passport: { surname: "SPECIMEN", given: "TESTY FAKENAME", number: "X90417352", dob: "900101", sex: "X", expiry: "350101" },
  card: { surname: "PLACEHOLDER", given: "NOBODY", number: "UT7604182", dob: "850215", sex: "X", expiry: "340215" },
  licence: { surname: "MADEUP", given: "SAMPLE", number: "UTO85 730264 SM9XX" },
};
const ADDRESS = ["14 Imaginary Street", "Nowhere Town", "ZZ9 9ZZ"];

const portrait = (x, y, w, h) => `<g transform="translate(${x} ${y}) scale(${w / 100} ${h / 130})"><rect width="100" height="130" fill="#cfd8dc"/><path d="M8 130c0-34 18-46 42-46s42 12 42 46z" fill="#546e7a"/><circle cx="50" cy="52" r="26" fill="#e0b48c"/><path d="M22 50c0-28 14-34 28-34s28 6 28 34c-8-14-18-18-28-18s-20 4-28 18z" fill="#4e342e"/><circle cx="41" cy="54" r="2.6"/><circle cx="59" cy="54" r="2.6"/><path d="M42 66q8 6 16 0" fill="none" stroke="#6d4c41" stroke-width="2"/></g>`;
const specimen = (W, H) => `<text x="${W / 2}" y="${H / 2}" transform="rotate(-24 ${W / 2} ${H / 2})" text-anchor="middle" font-family="Arial, Liberation Sans, sans-serif" font-weight="700" font-size="${W / 6.4}" fill="#c62828" opacity=".16">SPECIMEN</text>`;
const lines = (W, H, c) => Array.from({ length: 26 }, (_, i) => `<path d="M0 ${(i * H) / 24}q${W / 4} ${-H / 14} ${W / 2} 0t${W / 2} 0" fill="none" stroke="${c}" stroke-width="1.2" opacity=".35"/>`).join("");
const field = (x, y, label, value, size = 25) => `<text x="${x}" y="${y}" font-size="15" fill="#46606c">${esc(label)}</text><text x="${x}" y="${y + size + 3}" font-size="${size}" font-weight="700" fill="#15202b">${esc(value)}</text>`;
const mrz = (rows, x, y, W, size) => rows.map((r, i) => `<text x="${x}" y="${y + i * size * 1.5}" textLength="${W}" lengthAdjust="spacing" font-family="OCR-B, Courier New, Liberation Mono, monospace" font-weight="700" font-size="${size}" fill="#111">${esc(r)}</text>`).join("");
const doc = (W, H, body, bg, line) => `<rect width="${W}" height="${H}" rx="26" fill="${bg}"/>${lines(W, H, line)}<g font-family="Arial, Liberation Sans, sans-serif">${body}</g>${specimen(W, H)}`;

let writer;
async function code(text, format, x, y, w, h) {
  writer ??= prepareZXingModule({ overrides: { wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")).buffer }, fireImmediately: true });
  await writer;
  const r = await writeBarcode(text, { format, scale: 4 });
  if (r.error) throw new Error(r.error);
  const b64 = Buffer.from(await r.image.arrayBuffer()).toString("base64");
  return `<rect x="${x - 12}" y="${y - 12}" width="${w + 24}" height="${h + 24}" fill="#fff"/><image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" href="data:image/png;base64,${b64}"/>`;
}

/** @returns {Promise<{ W: number, H: number, body: string, number: string, mrz: string[], codes: string[], regions: Record<string, number[]> }>} regions: x, y, w, h in the drawing's units */
export async function specimenDoc(kind) {
  if (kind === "passport") {
    const p = PEOPLE.passport, W = 1250, H = 880, m = mrzPassport(p);
    return { W, H, number: p.number, mrz: m, codes: [], regions: { portrait: [50, 130, 330, 430], number: [810, 153, 230, 32], mrz: [50, 712, 1150, 90], name: [430, 233, 220, 30] },
      body: doc(W, H, `<text x="50" y="70" font-size="34" font-weight="700" fill="#1a3c5a">UTOPIA</text><text x="430" y="70" font-size="30" fill="#1a3c5a">PASSPORT</text>${portrait(50, 130, 330, 430)}
        ${field(430, 145, "Type", "P")}${field(560, 145, "Code", "UTO")}${field(810, 145, "Passport No.", p.number, 30)}
        ${field(430, 225, "Surname", p.surname)}${field(430, 305, "Given names", p.given)}${field(430, 385, "Nationality", "UTOPIAN")}
        ${field(430, 465, "Date of birth", "01 JAN 1990")}${field(810, 465, "Place of birth", "NOWHERE")}${field(430, 545, "Date of expiry", "01 JAN 2035")}${field(810, 545, "Holder's signature", "")}
        <path d="M820 600c30-50 40 20 60-10s20-30 40 0 30-30 60-10" fill="none" stroke="#1a237e" stroke-width="4"/>${mrz(m, 50, 740, 1150, 38)}`, "#e8f0ea", "#8fb3a2") };
  }
  if (kind === "card-front") {
    const p = PEOPLE.card, W = 1012, H = 638;
    return { W, H, number: p.number, mrz: [], codes: [], regions: { portrait: [40, 130, 270, 350], number: [360, 443, 240, 34], name: [360, 158, 260, 30] },
      body: doc(W, H, `<text x="40" y="70" font-size="32" font-weight="700" fill="#4a2f6b">UTOPIA IDENTITY CARD</text>${portrait(40, 130, 270, 350)}
        ${field(360, 150, "Surname", p.surname)}${field(360, 230, "Given names", p.given)}${field(360, 310, "Date of birth", "15 FEB 1985")}${field(680, 310, "Date of expiry", "15 FEB 2034")}${field(360, 435, "Document No.", p.number, 30)}`, "#efeaf6", "#a894c4") };
  }
  if (kind === "card-back") {
    const p = PEOPLE.card, W = 1012, H = 638, m = mrzCard(p), qr = `https://id.example/${p.number}`;
    return { W, H, number: p.number, mrz: m, codes: [qr], regions: { mrz: [40, 422, 932, 170], qr: [790, 60, 170, 170], address: [40, 80, 260, 110] },
      body: doc(W, H, `<text x="40" y="70" font-size="15" fill="#46606c">Address</text>${ADDRESS.map((a, i) => `<text x="40" y="${102 + i * 36}" font-size="26" font-weight="700" fill="#15202b">${a}</text>`).join("")}
        ${field(420, 70, "Authority", "UTOPIA OFFICE")}${await code(qr, "QRCode", 790, 60, 170, 170)}${mrz(m, 40, 455, 932, 40)}`, "#efeaf6", "#a894c4") };
  }
  if (kind === "licence") {
    const p = PEOPLE.licence, W = 1012, H = 638, bar = p.number.replace(/ /g, "");
    return { W, H, number: p.number, mrz: [], codes: [bar], regions: { portrait: [40, 110, 250, 320], number: [375, 348, 285, 30], address: [330, 420, 560, 34], bar: [330, 490, 620, 90], name: [330, 118, 160, 30] },
      body: doc(W, H, `<text x="40" y="64" font-size="32" font-weight="700" fill="#7a3b52">DRIVING LICENCE</text><text x="800" y="64" font-size="28" fill="#7a3b52">UTOPIA</text>${portrait(40, 110, 250, 320)}
        ${[["1.", p.surname, 142], ["2.", p.given, 190], ["3.", "12.07.1985 UTOPIA", 238], ["4a.", "01.03.2024", 286], ["5.", p.number, 372], ["8.", "14 Imaginary Street, Nowhere, ZZ9 9ZZ", 446]].map(([a, b, y]) => `<text x="330" y="${y}" font-size="19" fill="#7a3b52">${a}</text><text x="375" y="${y}" font-size="27" font-weight="700" fill="#15202b">${b}</text>`).join("")}
        ${await code(bar, "Code128", 330, 490, 620, 90)}`, "#f8e9ee", "#d9a3b5") };
  }
  throw new Error(`Unknown specimen: ${kind}`);
}

export const KINDS = ["passport", "card-front", "card-back", "licence"];

/**
 * A specimen as PNG bytes. `photo` makes it look like a phone picture: on a dark table, turned a little, unevenly lit.
 * @param {string} kind @param {{ width?: number, photo?: boolean, angle?: number }} [o]
 */
export async function specimenPng(kind, { width = 1400, photo = false, angle = 3 } = {}) {
  const d = await specimenDoc(kind), m = photo ? d.W * 0.12 : 0, W = d.W + m * 2, H = d.H + m * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="t" x2="1" y2="1"><stop stop-color="#6b5646"/><stop offset="1" stop-color="#3a2d24"/></linearGradient><linearGradient id="s" x2="1" y2=".7"><stop stop-color="#fff" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs>
    ${photo ? `<rect width="${W}" height="${H}" fill="url(#t)"/>` : ""}<g transform="translate(${m} ${m})${photo ? ` rotate(${angle} ${d.W / 2} ${d.H / 2})` : ""}">${d.body}</g>${photo ? `<rect width="${W}" height="${H}" fill="url(#s)"/>` : ""}</svg>`;
  const png = new Resvg(svg, { fitTo: { mode: "width", value: width }, background: "#fff", font: { loadSystemFonts: true } }).render().asPng();
  const k = width / W, at = ([x, y, w, h]) => ({ x: (x + m) * k, y: (y + m) * k, w: w * k, h: h * k });
  return { png: Buffer.from(png), number: d.number, mrz: d.mrz, codes: d.codes, regions: Object.fromEntries(Object.entries(d.regions).map(([n, r]) => [n, at(r)])) };
}

/** Put an EXIF block with a GPS position, a camera name and a description into a JPEG. */
export function addExif(jpeg, { description, make = "TESTCAM" }) {
  const text = (s) => Buffer.from(`${s}\0`, "latin1"), d = text(description), mk = text(make);
  const parts = [], ifd0 = 8, gps = ifd0 + 2 + 3 * 12 + 4, data = gps + 2 + 4 * 12 + 4;
  const entry = (tag, type, n, v) => { const b = Buffer.alloc(12); b.writeUInt16LE(tag, 0); b.writeUInt16LE(type, 2); b.writeUInt32LE(n, 4); if (Buffer.isBuffer(v)) v.copy(b, 8); else b.writeUInt32LE(v, 8); return b; };
  const n16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
  const deg = (a) => { const b = Buffer.alloc(24); a.forEach((v, i) => { b.writeUInt32LE(v, i * 8); b.writeUInt32LE(1, i * 8 + 4); }); return b; };
  const lat = data + d.length + mk.length, lon = lat + 24;
  parts.push(Buffer.from("II*\0\x08\0\0\0", "latin1"), n16(3), entry(0x010e, 2, d.length, data), entry(0x010f, 2, mk.length, data + d.length), entry(0x8825, 4, 1, gps), Buffer.alloc(4),
    n16(4), entry(1, 2, 2, Buffer.from("N\0")), entry(2, 5, 3, lat), entry(3, 2, 2, Buffer.from("W\0")), entry(4, 5, 3, lon), Buffer.alloc(4), d, mk, deg([51, 30, 26]), deg([0, 7, 39]));
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), ...parts]), head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = path.resolve(process.argv[2] ?? "id-specimens");
  mkdirSync(out, { recursive: true });
  for (const k of KINDS) for (const photo of [false, true]) writeFileSync(path.join(out, `${k}${photo ? "-photo" : ""}.png`), (await specimenPng(k, { photo })).png);
  process.stdout.write(`Specimens written to ${out}\n`);
}
