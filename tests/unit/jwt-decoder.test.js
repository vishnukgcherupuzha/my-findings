// Every token is built here at run time from made-up claims.
import { describe, expect, it } from "vitest";
import { dateStatus, decodeJwt, formatDate, indentJson, makeSample, readDate, relative } from "../../src/lib/privacy/jwt/decode.js";

const b64 = (v) => Buffer.from(typeof v === "string" ? v : v instanceof Uint8Array ? v : JSON.stringify(v)).toString("base64url");
const token = (payload, header = { alg: "HS256", typ: "JWT" }, sig = b64("fake signature")) => [b64(header), b64(payload), sig].join(".");
const fail = (t) => { try { decodeJwt(t); } catch (e) { return [e.code, e.part ?? e.count]; } return "none"; };

describe("decodeJwt", () => {
  it("reads UTF-8 and the base64url-only characters", () => {
    const claims = { name: "Zoë 🔐 വിഷ്ണു", q: "???>>>~~~" };
    const t = token(claims);
    expect(t).toMatch(/[-_]/);
    expect(decodeJwt(t).payload.data).toEqual(claims);
    expect(decodeJwt(t).payload.text).toContain("വിഷ്ണു");
  });
  it("tolerates Bearer, a header name, quotes, padding and line breaks", () => {
    const t = token({ sub: "a" });
    for (const s of [`Bearer ${t}`, `bearer   ${t}\n`, `Authorization: Bearer ${t}`, `"${t}",`, t.replace(/(.{20})/g, "$1\r\n"), t.replace(".", "==.")]) expect(decodeJwt(s)?.payload.data, s).toEqual({ sub: "a" });
    for (const s of ["", "  \n", "Bearer "]) expect(decodeJwt(s)).toBeNull();
  });
  it("flags tokens nobody signed", () => {
    for (const alg of ["none", "None", "nOnE"]) expect(decodeJwt(token({}, { alg }, ""))).toMatchObject({ algNone: true, unsigned: true });
    expect(decodeJwt(token({}, { alg: "none" }))).toMatchObject({ algNone: true, unsigned: false });
    expect(decodeJwt(token({}))).toMatchObject({ algNone: false, unsigned: false });
  });
  it("gives one clear reason for each kind of bad token", () => {
    const ok = b64({ alg: "HS256" });
    expect(fail("a.b.c.d.e")).toEqual(["jwe", undefined]);
    expect(fail(`${ok}..iv.text.tag`)).toEqual(["jwe", undefined]);
    expect(fail("hello")).toEqual(["parts", 1]); expect(fail(`${ok}.${ok}`)).toEqual(["parts", 2]);
    expect(fail(`${ok}.a*b.x`)).toEqual(["base64", "payload"]); expect(fail(`${ok}.abcde.x`)).toEqual(["base64", "payload"]); expect(fail(`.${ok}.x`)).toEqual(["base64", "header"]);
    expect(fail(`${ok}.${b64(new Uint8Array([0x22, 0xff, 0xfe, 0x22]))}.x`)).toEqual(["utf8", "payload"]);
    expect(fail(`${ok}.${b64("{not json")}.x`)).toEqual(["json", "payload"]); expect(fail(`${b64("[".repeat(90_000))}.${ok}.x`)[0]).toBe("json");
    for (const v of ["[]", "null", "5", '"x"']) expect(fail(`${ok}.${b64(v)}.x`)).toEqual(["object", "payload"]);
    expect(fail("a".repeat(200_001))).toEqual(["long", undefined]);
  });
  it("keeps error messages free of token content", () => {
    try { decodeJwt(`${b64({})}.${b64("{MARKER")}.x`); } catch (e) { expect(String(e.message) + String(e.cause ?? "")).not.toContain("MARKER"); }
  });
});

describe("indentJson", () => {
  it("matches JSON.stringify for ordinary data", () => {
    const o = { a: [1, 2.5, -3e-7, { b: null }], e: {}, f: [], g: 'quote " \\ \n , : { } é', h: true, "": "" };
    expect(indentJson(JSON.stringify(o))).toBe(JSON.stringify(o, null, 2));
    expect(indentJson(JSON.stringify(o, null, 7))).toBe(JSON.stringify(o, null, 2));
  });
  it("doesn't round long numbers or drop repeated names", () => {
    const t = indentJson('{"id":12345678901234567890,"id":1.10}');
    expect(t).toBe('{\n  "id": 12345678901234567890,\n  "id": 1.10\n}');
  });
  it("shows characters that hide or reorder text, and keeps joiners", () => {
    expect(indentJson('{"a":"x\u202ey\u200b"}')).toContain("x\\u202ey\\u200b");
    expect(indentJson('{"a":"\u061c\u00ad\u{e0041}"}')).toContain("\\u061c\\u00ad\\udb40\\udc41");
    expect(indentJson('{"a":"👩\u200d💻"}')).toContain("👩\u200d💻");
  });
  it("limits indentation for very deep data", () => { const n = 3000; expect(indentJson("[".repeat(n) + "]".repeat(n)).length).toBeLessThan(n * 200); });
});

describe("dates", () => {
  const now = Date.UTC(2030, 0, 1), s = now / 1000;
  it("reads seconds, including fractions, and explains the rest", () => {
    expect(readDate(undefined)).toBeNull(); expect(readDate(s + 0.5)).toEqual({ ms: now + 500 }); expect(readDate(0)).toEqual({ ms: 0 });
    expect(readDate("1700000000")).toEqual({ bad: "type" }); expect(readDate(null)).toEqual({ bad: "type" });
    expect(readDate(now)).toEqual({ bad: "ms" }); expect(readDate(1e300)).toEqual({ bad: "range" });
  });
  it("never calls a token valid", () => {
    expect(dateStatus({ exp: s }, now)).toBe("expired"); expect(dateStatus({ exp: s + 1 }, now)).toBe("indate");
    expect(dateStatus({ exp: s + 9, nbf: s + 1 }, now)).toBe("early"); expect(dateStatus({ exp: s + 9, nbf: s }, now)).toBe("indate");
    expect(dateStatus({}, now)).toBe("noexpiry"); expect(dateStatus({ exp: "soon" }, now)).toBe("baddate"); expect(dateStatus({ exp: s - 9, nbf: "x" }, now)).toBe("expired");
  });
  it("writes dates in words, UTC and local", () => {
    expect(relative(now - 7200_000, now)).toBe("2 hours ago"); expect(relative(now + 90_000, now)).toBe("in 1 minute"); expect(relative(now, now)).toBe("now");
    expect(formatDate(now, "UTC")).toMatch(/Tue,? 1 Jan 2030,? (at )?00:00:00 UTC/);
    expect(formatDate(now, "Asia/Kolkata")).toMatch(/05:30:00/);
  });
  it("makes an expired sample", () => { const t = decodeJwt(makeSample(now)); expect(dateStatus(t.payload.data, now)).toBe("expired"); expect(t.payload.data.name).toBe("Zoë Example"); });
});
