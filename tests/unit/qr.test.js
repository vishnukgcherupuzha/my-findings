import { describe, it, expect } from "vitest";
import jsQR from "jsqr";
import { buildPayload, makeMatrix, contrastRatio, scanWarnings, qrGeometry, toSvg } from "../../src/lib/qr/qr.js";

/** Rasterise a matrix to RGBA (4 px per module, 4-module quiet zone) and decode it with jsQR. Optionally blank a logo box. */
function decode(m, box) {
  const s = 4, q = 4, n = (m.size + q * 2) * s;
  const px = new Uint8ClampedArray(n * n * 4).fill(255);
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) {
    const inLogo = box && r + q >= box.y - box.pad && r + q < box.y + box.size + box.pad && c + q >= box.x - box.pad && c + q < box.x + box.size + box.pad;
    if (!m.isDark(r, c) || inLogo) continue;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (((r + q) * s + y) * n + (c + q) * s + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
  }
  return jsQR(px, n, n)?.data;
}

describe("buildPayload", () => {
  it("url adds https:// when missing", () => {
    expect(buildPayload("url", { url: "vshnoooooo.uk/tools" })).toBe("https://vshnoooooo.uk/tools");
    expect(buildPayload("url", { url: "http://a.com" })).toBe("http://a.com");
    expect(buildPayload("url", { url: " " })).toBe("");
  });
  it("wifi escapes special characters", () => {
    expect(buildPayload("wifi", { ssid: 'My;Net', password: 'p:a,ss"\\', security: "WPA" })).toBe('WIFI:T:WPA;S:My\\;Net;P:p\\:a\\,ss\\"\\\\;;');
    expect(buildPayload("wifi", { ssid: "Open", security: "nopass", password: "ignored" })).toBe("WIFI:T:nopass;S:Open;;");
    expect(buildPayload("wifi", { ssid: "H", password: "x", security: "WEP", hidden: true })).toBe("WIFI:T:WEP;S:H;P:x;H:true;;");
  });
  it("email, phone, sms", () => {
    expect(buildPayload("email", { to: "a@b.com", subject: "Hi there", body: "A&B" })).toBe("mailto:a@b.com?subject=Hi%20there&body=A%26B");
    expect(buildPayload("phone", { phone: "+44 (0) 7700-900123" })).toBe("tel:+4407700900123");
    expect(buildPayload("sms", { phone: "07700 900123", message: "On my way" })).toBe("SMSTO:07700900123:On my way");
  });
  it("vcard escapes and includes fields", () => {
    const v = buildPayload("vcard", { firstName: "Jo", lastName: "Bloggs", org: "Acme, Ltd", phone: "07700 900123", email: "jo@acme.com", address: "1 High St; Leeds" });
    expect(v.split("\r\n")).toEqual(["BEGIN:VCARD", "VERSION:3.0", "N:Bloggs;Jo;;;", "FN:Jo Bloggs", "ORG:Acme\\, Ltd", "TEL;TYPE=CELL:07700900123", "EMAIL:jo@acme.com", "ADR:;;1 High St\\; Leeds;;;;", "END:VCARD"]);
    expect(buildPayload("vcard", {})).toBe("");
  });
});

describe("makeMatrix round-trips through a real decoder", () => {
  for (const text of ["https://vshnoooooo.uk/tools/everyday/qr-code-generator", "WIFI:T:WPA;S:Home;P:secret;;", "Café ☕ 日本語"]) {
    it(`decodes ${JSON.stringify(text)}`, () => expect(decode(makeMatrix(text, "M"))).toBe(text));
  }
  it("still decodes with a 22% logo cut out at level H", () => {
    const text = "https://vshnoooooo.uk/tools";
    const m = makeMatrix(text, "H");
    const geo = qrGeometry(m, { margin: 4, style: "square", logoScale: 0.22 });
    expect(decode(m, geo.logo)).toBe(text);
  });
  it("rejects content that is too long", () => expect(() => makeMatrix("x".repeat(4000), "H")).toThrow(/too much/));
});

describe("warnings", () => {
  it("contrast ratio", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#888888")).toBeLessThan(1.5);
  });
  it("flags close colours, inverted, small margin and big logo", () => {
    const lv = (o) => scanWarnings({ fg: "#000000", bg: "#ffffff", margin: 4, logoScale: 0.2, hasLogo: false, ...o }).map((w) => w.level);
    expect(lv({})).toEqual([]);
    expect(lv({ fg: "#999999", bg: "#aaaaaa" })).toContain("danger");
    expect(lv({ fg: "#ffffff", bg: "#000000" })).toEqual(["warn"]);
    expect(lv({ margin: 1 })).toEqual(["warn"]);
    expect(lv({ hasLogo: true, logoScale: 0.35 })).toEqual(["danger"]);
  });
});

describe("svg", () => {
  it("is a self-contained SVG with no remote references", () => {
    const svg = toSvg(qrGeometry(makeMatrix("hi"), { margin: 4, style: "rounded", logoScale: 0.2 }), { fg: "#000000", bg: "#ffffff", px: 512, logo: "data:image/png;base64,AAAA" });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('href="data:image/png');
    expect(svg).not.toMatch(/href="https?:/);
  });
});
