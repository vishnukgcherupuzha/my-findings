// Secret checker: adapter contract and the masking guarantee. Fake keys only; PEM markers are built at runtime.
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { detectSecrets, mask, redactText } from "../../src/components/tools/privacy/secretsAdapter.js";
import { SAMPLE, scan, looksBinary, maskInPlace, redactedName, summarise } from "../../src/components/tools/privacy/secretChecker.model.js";
import { Results } from "../../src/components/tools/privacy/SecretChecker.jsx";

const PEM = (k) => `-----${k} RSA PRIVATE KEY-----`;
const KEYS = {
  aws: "AKIAIOSFODNN7EXAMPLE",
  github: "ghp_EXAMPLEexample0000FAKEfake1111abcdef",
  openai: "sk-proj-FAKEexampleKEY0000notREAL1234",
  stripeTest: "sk_test_FAKE0000example1111",
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlLXVzZXIifQ.FAKEsignatureEXAMPLE0000",
  password: "hunter2-but-longer-and-fake",
};
const PEM_BODY = ["MIIEowIBAAKCAQEAfakefakefakeEXAMPLEexampleONLYnotAREALkey000000", "Zm9vYmFyZmFrZWtleWV4YW1wbGVvbmx5bm90cmVhbDAwMDAwMDAwMDAwMDAw"];
const TEXT = [
  "const region = 'eu-west-2';",
  `const aws = "${KEYS.aws}";`,
  `  token: ${KEYS.github}`,
  `OPENAI_API_KEY=${KEYS.openai}`,
  `stripe = '${KEYS.stripeTest}'`,
  `Authorization: Bearer ${KEYS.jwt}`,
  `DB_PASSWORD="${KEYS.password}"`,
  PEM("BEGIN"), ...PEM_BODY, PEM("END"),
  "done",
].join("\n");
const SECRETS = [...Object.values(KEYS), ...PEM_BODY];

describe("detectSecrets (adapter)", () => {
  const found = detectSecrets(TEXT);
  it("finds every fake key with rule, severity, line and column", () => {
    const byRule = Object.fromEntries(found.map((f) => [f.rule, f]));
    expect(byRule["AWS access key ID"]).toMatchObject({ line: 2, column: 14, severity: "high", type: "SECRET" });
    expect(byRule["GitHub token"]).toMatchObject({ line: 3, column: 10, severity: "high" });
    expect(byRule["OpenAI API key"]).toMatchObject({ line: 4, column: 16 });
    expect(byRule["Stripe test secret key"]).toMatchObject({ line: 5, severity: "medium" });
    expect(byRule["JSON Web Token"]).toMatchObject({ line: 6 });
    expect(byRule["Password in config"]).toMatchObject({ line: 7, column: 14, value: KEYS.password });
    expect(byRule["RSA private key"]).toMatchObject({ line: 8, type: "PRIVATE_KEY", severity: "high" });
    expect(found).toHaveLength(7);
  });
  it("ignores placeholders and harmless config", () => {
    expect(detectSecrets("API_KEY=<your-key-here>\nPASSWORD=${DB_PASS}\nTOKEN=xxxxxxxxxx\nREGION=eu-west-2\nsecret_count=12345678")).toEqual([]);
  });
  it("masked previews never contain the full secret", () => {
    for (const f of found) {
      expect(f.masked).toBe(mask(f.value));
      for (const s of SECRETS) expect(f.masked).not.toContain(s);
    }
  });
});

describe("mask", () => {
  it("shows a short start and end only", () => {
    expect(mask(KEYS.openai)).toBe("sk-p…1234");
    expect(mask("short-secret-1")).toBe("sh…-1");
    expect(mask("tiny")).toBe("••••");
    expect(mask(`${PEM("BEGIN")}\nabc\n${PEM("END")}`)).toBe(`${PEM("BEGIN")} … (hidden)`);
  });
  it("keeps line breaks in place for multi-line keys", () => {
    const v = `${PEM("BEGIN")}\n${PEM_BODY.join("\n")}\n${PEM("END")}`;
    const m = maskInPlace(v);
    expect(m.split("\n")).toHaveLength(4);
    for (const b of PEM_BODY) expect(m).not.toContain(b.slice(0, 12));
  });
});

describe("redactText", () => {
  const found = detectSecrets(TEXT);
  it("removes every finding, placeholder style", () => {
    const out = redactText(TEXT, found);
    for (const s of SECRETS) expect(out).not.toContain(s);
    expect(out).toContain('const aws = "[REDACTED_SECRET]";');
    expect(out).toContain("[REDACTED_PRIVATE_KEY]");
    expect(out).toContain("const region = 'eu-west-2';");
  });
  it("block style keeps length and line breaks", () => {
    const out = redactText(TEXT, found, { style: "block" });
    expect(out).toHaveLength(TEXT.length);
    expect(out.split("\n")).toHaveLength(TEXT.split("\n").length);
    for (const s of SECRETS) expect(out).not.toContain(s);
  });
});

describe("scan view model", () => {
  it("contains no full secret anywhere, and keeps line numbers", () => {
    const r = scan(TEXT);
    const json = JSON.stringify(r.findings) + r.display;
    for (const s of SECRETS) expect(json).not.toContain(s);
    expect(r.lines).toBe(TEXT.split("\n").length);
    for (const f of r.findings) expect(f).not.toHaveProperty("value");
    expect(r.display.split("\n")[1]).toBe('const aws = "AK…LE";');
    expect(summarise(r.findings)).toEqual({ high: 5, medium: 2, low: 0, total: 7 });
  });
  it("finds keys across chunk boundaries in a large file, once each, with progress", () => {
    const filler = "INFO request ok id=12345 path=/api/orders status=200\n".repeat(30000); // ~1.6 MB
    const big = `${filler}${TEXT}\n${filler}aws=${KEYS.aws}\n`;
    const calls = [];
    const r = scan(big, (d, t) => calls.push(d / t));
    expect(r.findings).toHaveLength(8);
    expect(r.findings.at(-1)).toMatchObject({ rule: "AWS access key ID", line: 60000 + TEXT.split("\n").length + 1 });
    expect(calls.length).toBeGreaterThan(2);
    expect(calls.at(-1)).toBe(1);
    for (const s of SECRETS) expect(r.display).not.toContain(s);
  });
  it("handles empty text", () => {
    expect(scan("")).toMatchObject({ findings: [], lines: 1, display: "" });
  });
});

describe("Results render", () => {
  it("rendered HTML never contains a full secret, even with a finding selected", () => {
    const r = scan(TEXT);
    const pk = r.findings.findIndex((f) => f.type === "PRIVATE_KEY");
    for (const initialSelected of [null, 0, pk]) {
      const html = renderToString(createElement(Results, { result: r, source: { name: "demo.env" }, initialSelected, onCopy() {}, onDownload() {}, onAgain() {}, onEdit() {} }));
      expect(html).toContain("RSA private key");
      expect(html).toContain("AK…LE");
      for (const s of SECRETS) expect(html).not.toContain(s);
    }
  });
  it("the built-in example is detected and masked", () => {
    const r = scan(SAMPLE);
    expect(r.findings.map((f) => f.rule)).toEqual(["AWS access key ID", "GitHub token", "Password in config", "OpenAI API key", "Link with a key or token", "RSA private key"]);
    const html = renderToString(createElement(Results, { result: r, source: { pasted: true }, onCopy() {}, onDownload() {}, onAgain() {}, onEdit() {} }));
    expect(html).not.toContain("ghp_EXAMPLEexample0000FAKEfake1111abcdef");
    expect(html).not.toContain("FAKE0example0key0123");
  });
});

describe("helpers", () => {
  it("looksBinary", () => {
    expect(looksBinary(new TextEncoder().encode("KEY=value\n"))).toBe(false);
    expect(looksBinary(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]))).toBe(true);
    expect(looksBinary(new Uint8Array())).toBe(false);
  });
  it("redactedName", () => {
    expect(redactedName("config.env")).toBe("config.redacted.env");
    expect(redactedName(".env")).toBe(".env.redacted");
    expect(redactedName(undefined)).toBe("redacted.txt");
  });
});
