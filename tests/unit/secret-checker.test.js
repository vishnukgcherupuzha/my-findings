// Secret checker: the view model's masking and overlap guarantees on top of the shared engine (src/lib/detect),
// plus the rendered results. The engine itself is tested in detect*.test.js. Fake keys only; PEM markers are built
// at runtime.
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { redactText } from "../../src/lib/detect/index.js";
import { SAMPLE, scan, looksBinary, maskInPlace, safeMask, redactedName, summarise } from "../../src/components/tools/privacy/secretChecker.model.js";
import { guardMask, unionOverlaps } from "../../src/components/tools/privacy/secretSafety.js";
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
const withValues = (text, findings) => findings.map((f) => ({ ...f, value: text.slice(f.start, f.end) }));

describe("scan view model (engine)", () => {
  const r = scan(TEXT);
  it("finds every fake key with label, rule, severity, line and column", () => {
    const by = Object.fromEntries(r.findings.map((f) => [f.label, f]));
    expect(by["AWS access key ID"]).toMatchObject({ rule: "aws-access-key-id", line: 2, column: 14 });
    expect(by["GitHub token"]).toMatchObject({ line: 3, column: 10, severity: "high" });
    expect(by["OpenAI API key"]).toMatchObject({ line: 4, column: 16 });
    expect(by["JSON Web Token"]).toMatchObject({ line: 6 });
    expect(by["Private key"]).toMatchObject({ line: 8, endLine: 11, type: "PRIVATE_KEY", masked: `${PEM("BEGIN")} … (4 lines hidden)` });
    expect(r.findings).toHaveLength(7);
  });
  it("contains no full secret anywhere, and keeps line numbers", () => {
    const json = JSON.stringify(r.findings) + r.display;
    for (const s of SECRETS) expect(json).not.toContain(s);
    for (const f of r.findings) expect(f).not.toHaveProperty("value");
    expect(r.lines).toBe(TEXT.split("\n").length);
    expect(r.display.split("\n")[1]).toBe('const aws = "AKI…PLE";');
    expect(summarise(r.findings).total).toBe(7);
  });
  it("redacts every finding from start/end plus the original text", () => {
    const out = redactText(TEXT, withValues(TEXT, r.findings));
    for (const s of SECRETS) expect(out).not.toContain(s);
    expect(out).toContain("const region = 'eu-west-2';");
    const block = redactText(TEXT, withValues(TEXT, r.findings), { style: "block" });
    expect(block.split("\n")).toHaveLength(TEXT.split("\n").length);
  });
  it("finds keys across chunk boundaries in a large file, once each, with progress", () => {
    const filler = "INFO request ok id=12345 path=/api/orders status=200\n".repeat(30000); // ~1.6 MB
    const big = `${filler}${TEXT}\n${filler}aws=${KEYS.aws}\n`;
    const calls = [];
    const b = scan(big, (d, t) => calls.push(d / t));
    expect(b.findings).toHaveLength(8);
    expect(b.findings.at(-1)).toMatchObject({ label: "AWS access key ID", line: 60000 + TEXT.split("\n").length + 1 });
    expect(calls.length).toBeGreaterThan(2);
    expect(calls.at(-1)).toBe(1);
    for (const s of SECRETS) expect(b.display).not.toContain(s);
  });
  it("handles empty text", () => {
    expect(scan("")).toMatchObject({ findings: [], lines: 1, display: "" });
  });
});

describe("guarantees whatever the detector returns", () => {
  it("merges partial overlaps into their union and never trusts the detector's preview", () => {
    const t = "a FAKEsecretVALUE0123456789 b\nk=FAKEotherSECRET000111222333 c";
    const bad = (chunk) => [
      { type: "SECRET", label: "x", rule: "leaky", severity: "medium", start: chunk.indexOf("FAKEsecret"), end: chunk.indexOf("FAKEsecret") + 12, masked: "FAKEsecretVALUE0123456789", value: "FAKEsecretVA" },
      { type: "SECRET", label: "Tail", rule: "tail", severity: "high", start: chunk.indexOf("FAKEsecret") + 8, end: chunk.indexOf(" b"), masked: "FAKEsecretVALUE0123456789" },
      { type: "SECRET", label: "x", rule: "other", severity: "low", start: chunk.indexOf("FAKEother"), end: chunk.indexOf(" c"), masked: "FAKEotherSECRET000111222333" },
    ];
    const r = scan(t, null, bad);
    expect(r.findings).toHaveLength(2);
    expect(r.findings[0]).toMatchObject({ rule: "tail", severity: "high", start: 2, end: t.indexOf(" b") });
    const out = JSON.stringify(r.findings) + r.display;
    expect(out).not.toContain("FAKEsecretVALUE0123456789");
    expect(out).not.toContain("FAKEotherSECRET000111222333");
    expect(redactText(t, withValues(t, r.findings))).toBe("a [SECRET_1] b\nk=[SECRET_2] c");
  });
  it("unionOverlaps keeps the most severe metadata and PRIVATE_KEY over SECRET", () => {
    const u = unionOverlaps([
      { start: 0, end: 10, severity: "low", type: "SECRET" },
      { start: 5, end: 20, severity: "medium", type: "PRIVATE_KEY" },
      { start: 20, end: 25, severity: "high", type: "SECRET" }, // touching, not overlapping
    ], "x".repeat(30));
    expect(u).toMatchObject([{ start: 0, end: 20, type: "PRIVATE_KEY" }, { start: 20, end: 25 }]);
    expect(u[0].value).toHaveLength(20);
  });
  it("guardMask rejects a preview that contains the value or any key line", () => {
    expect(guardMask("FAKEsecret00001", "FAKEsecret00001")).toBe("••••");
    expect(guardMask("FA…01", "FAKEsecret00001")).toBe("FA…01");
    expect(guardMask(`x ${PEM_BODY[1]}`, `${PEM("BEGIN")}\n${PEM_BODY[1]}\n${PEM("END")}`)).toBe("••••");
  });
});

describe("PEM markers", () => {
  it("never shows key material that shares a line with a marker", () => {
    const body = "MIIEfakeBODYonHEADERline0000EXAMPLE";
    for (const v of [
      `${PEM("BEGIN")}${body}\n${PEM_BODY[0]}\n${body}${PEM("END")}`,
      `-----BEGIN ${body}-----\n${PEM_BODY[0]}\n${PEM("END")}`, // mixed-case "marker" is not a marker
    ]) {
      expect(safeMask(v)).not.toContain(body.slice(0, 8));
      expect(maskInPlace(v)).not.toContain(body.slice(0, 8));
      expect(maskInPlace(v)).not.toContain(PEM_BODY[0].slice(0, 8));
    }
  });
  it("keeps exact markers and line breaks, dots out the body", () => {
    const v = `${PEM("BEGIN")}\n${PEM_BODY.join("\n")}\n${PEM("END")}`;
    const m = maskInPlace(v).split("\n");
    expect(m).toEqual([PEM("BEGIN"), "••••••••••••", "••••••••••••", PEM("END")]);
    expect(safeMask(v)).toBe(`${PEM("BEGIN")} … (4 lines hidden)`);
  });
});

describe("Results render", () => {
  const r = scan(TEXT);
  const props = { result: r, source: { name: "demo.env" }, onCopy() {}, onDownload() {}, onAgain() {}, onEdit() {} };
  it("rendered HTML never contains a full secret, even with a finding selected", () => {
    const pk = r.findings.findIndex((f) => f.type === "PRIVATE_KEY");
    for (const initialSelected of [null, 0, pk]) {
      const html = renderToString(createElement(Results, { ...props, initialSelected }));
      expect(html).toContain("Private key");
      expect(html).toContain("AKI…PLE");
      expect(html).toContain('class="vm-sev high"');
      for (const s of SECRETS) expect(html).not.toContain(s);
    }
  });
  it("the built-in example is detected and masked", () => {
    const s = scan(SAMPLE);
    expect(s.findings.map((f) => f.rule)).toEqual(["aws-access-key-id", "github", "generic-assignment", "openai", "url-secret-param", "private-key"]);
    const html = renderToString(createElement(Results, { ...props, result: s, source: { pasted: true } }));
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
