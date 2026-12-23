// Makes signed.pdf: one page with a real digital signature from a throwaway certificate made here with openssl.
// Run: node tests/fixtures/make-signed.mjs   Check: pdfsig tests/fixtures/signed.pdf
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts } from "pdf-lib";

const ROOM = 8192, FILL = 9999999999;
const doc = await PDFDocument.create({ updateMetadata: false }), { context: ctx } = doc, page = doc.addPage([400, 300]);
page.drawText("Signed by a test", { x: 50, y: 230, size: 18, font: await doc.embedFont(StandardFonts.Helvetica) });
const look = ctx.register(ctx.stream("0 0 1 RG 0.5 0.5 149 39 re S", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 150, 40] }));
const value = ctx.register(ctx.obj({ Type: "Sig", Filter: "Adobe.PPKLite", SubFilter: "adbe.pkcs7.detached", Name: PDFString.of("Test Signer"), ByteRange: [0, FILL, FILL, FILL], Contents: PDFHexString.of("0".repeat(ROOM * 2)) }));
const field = ctx.register(ctx.obj({ Type: "Annot", Subtype: "Widget", FT: "Sig", T: PDFString.of("Signature"), V: value, Rect: [50, 50, 200, 90], F: 132, P: page.ref, AP: { N: look } }));
page.node.set(PDFName.of("Annots"), ctx.obj([field]));
doc.catalog.set(PDFName.of("AcroForm"), ctx.obj({ Fields: [field], SigFlags: 3 }));

let pdf = Buffer.from(await doc.save({ useObjectStreams: false })).toString("latin1");
const start = pdf.indexOf(`<${"0".repeat(ROOM * 2)}>`), end = start + ROOM * 2 + 2;
const range = /\/ByteRange \[[^\]]*\]/.exec(pdf)[0];
pdf = pdf.replace(range, `/ByteRange [ 0 ${start} ${end} ${pdf.length - end} ]`.padEnd(range.length));

const dir = mkdtempSync(path.join(tmpdir(), "sign-")), at = (n) => path.join(dir, n);
try {
  writeFileSync(at("in"), Buffer.from(pdf.slice(0, start) + pdf.slice(end), "latin1"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", at("key"), "-out", at("cert"), "-days", "3650", "-subj", "/CN=Test Signer"], { stdio: "ignore" });
  execFileSync("openssl", ["cms", "-sign", "-binary", "-in", at("in"), "-signer", at("cert"), "-inkey", at("key"), "-md", "sha256", "-outform", "DER", "-out", at("sig")]);
  const sig = readFileSync(at("sig")).toString("hex");
  writeFileSync(new URL("signed.pdf", import.meta.url), Buffer.from(`${pdf.slice(0, start)}<${sig.padEnd(ROOM * 2, "0")}>${pdf.slice(end)}`, "latin1"));
} finally { rmSync(dir, { recursive: true }); }
