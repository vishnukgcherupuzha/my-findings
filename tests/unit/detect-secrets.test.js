// Detection engine: secrets. Every key here is fake: built from repeated characters or a published documentation
// example (AWS's AKIAIOSFODNN7EXAMPLE), so it is format-valid but grants nothing.
import { describe, it, expect } from "vitest";
import { detect, detectSecrets, mask, redactText } from "../../src/lib/detect/index.js";

const r = (s, n) => s.repeat(Math.ceil(n / s.length)).slice(0, n);
const FAKE = {
  anthropic: "sk-ant-api03-" + r("FAKEfake0", 40),
  openai: "sk-proj-" + r("TESTtest1", 40),
  github: "ghp_" + r("Fake0", 36),
  githubPat: "github_pat_" + r("FAKE_fake_1", 40),
  gitlab: "glpat-" + r("fakeFAKE2", 20),
  awsId: "AKIAIOSFODNN7EXAMPLE",
  awsSecret: r("fAKE/Secret+0", 40),
  google: "AIza" + r("FakeKey_-9", 35),
  slack: "xoxb-" + r("0", 12) + "-" + r("fakefake", 24),
  slackHook: "https://hooks.slack.com/services/T00000000/B00000000/" + r("FAKEfake", 24),
  stripe: "sk_test_" + r("FAKEfake3", 24),
  stripePk: "pk_test_" + r("FAKEfake3", 24),
  twilioSid: "SK" + r("0f", 32),
  sendgrid: "SG." + r("fakeFAKE", 22) + "." + r("FAKEfake_", 43),
  npm: "npm_" + r("FakeNpm4", 36),
  pypi: "pypi-AgEIcHlwaS5vcmc" + r("FAKEfake5", 60),
  hf: "hf_" + r("FakeHug", 34),
  discord: "M" + r("FAKEfake6", 23) + "." + r("Fake7_", 6) + "." + r("FAKEfake8", 27),
  telegram: "123456789:" + r("AAFakeTelegram_", 35),
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlLXVzZXIifQ." + r("FakeSig9_", 43),
};

const one = (text) => detectSecrets(text);
const ruleOf = (text) => one(text).map((f) => f.rule);

describe("provider tokens", () => {
  it.each([
    ["anthropic", FAKE.anthropic, "high"],
    ["openai", FAKE.openai, "high"],
    ["github", FAKE.github, "high"],
    ["github", FAKE.githubPat, "high"],
    ["gitlab", FAKE.gitlab, "high"],
    ["aws-access-key-id", FAKE.awsId, "medium"],
    ["google-api-key", FAKE.google, "high"],
    ["slack", FAKE.slack, "high"],
    ["slack-webhook", FAKE.slackHook, "high"],
    ["stripe-secret", FAKE.stripe, "high"],
    ["stripe-publishable", FAKE.stripePk, "low"],
    ["twilio-api-key", FAKE.twilioSid, "medium"],
    ["sendgrid", FAKE.sendgrid, "high"],
    ["npm", FAKE.npm, "high"],
    ["pypi", FAKE.pypi, "high"],
    ["huggingface", FAKE.hf, "high"],
    ["discord-bot", FAKE.discord, "high"],
    ["telegram-bot", FAKE.telegram, "high"],
    ["jwt", FAKE.jwt, "medium"],
  ])("%s", (rule, key, severity) => {
    const f = one(`const k = ${key}; // end`);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule, value: key, severity, type: "SECRET", group: "secret" });
  });

  it("AWS secret access key only with context", () => {
    const f = one(`aws_secret_access_key = ${FAKE.awsSecret}`);
    expect(f[0]).toMatchObject({ rule: "aws-secret-access-key", value: FAKE.awsSecret, severity: "high" });
    expect(one(`blob ${FAKE.awsSecret}`)).toEqual([]);
  });
  it("Twilio auth token with context", () => {
    expect(ruleOf(`TWILIO_AUTH_TOKEN=${r("0a1b", 32)}`)).toEqual(["twilio-auth-token"]);
  });
});

describe("private keys", () => {
  const body = Array.from({ length: 5 }, (_, i) => r(`FAKEKEY${i}`, 64)).join("\n");
  it.each(["RSA PRIVATE KEY", "PRIVATE KEY", "EC PRIVATE KEY", "ENCRYPTED PRIVATE KEY", "OPENSSH PRIVATE KEY", "PGP PRIVATE KEY BLOCK"])("%s block", (label) => {
    const block = `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`;
    const f = one(`key:\n${block}\ndone`);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ type: "PRIVATE_KEY", rule: "private-key", severity: "high", value: block, line: 2, column: 1 });
    expect(f[0].masked).toBe(`-----BEGIN ${label}----- … (7 lines hidden)`);
  });
  it("covers a JSON-escaped key on one line", () => {
    const v = `-----BEGIN PRIVATE KEY-----\\n${r("FAKE", 64)}\\n-----END PRIVATE KEY-----\\n`;
    const f = one(`{"private_key": "${v}"}`);
    expect(f[0].type).toBe("PRIVATE_KEY");
    expect(f[0].value).toContain("-----END PRIVATE KEY-----");
  });
  it("covers a truncated key up to the last base64 line, not the prose after it", () => {
    const f = one(`-----BEGIN RSA PRIVATE KEY-----\n${body}\n\nThanks, Sam`);
    expect(f[0].value.endsWith(body.slice(-10))).toBe(true);
  });
  it("mask never shows body text, even on the header line", () => {
    const v = `-----BEGIN PRIVATE KEY-----MIIEvFAKEBODY${r("x", 40)}-----END PRIVATE KEY-----`;
    expect(mask(v)).not.toMatch(/MIIE|FAKEBODY|xxxx/);
    expect(one(v)[0].masked).not.toMatch(/MIIE|FAKEBODY/);
  });
  it("ignores public keys", () => {
    expect(one(`-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----`)).toEqual([]);
  });
});

describe("passwords in links and connection strings", () => {
  it.each([
    ["postgres://app:S3cr3t-Pa55@db.example.com:5432/app", "db-connection-string"],
    ["mongodb+srv://admin:Fak3Pass!@cluster0.example.net/test", "db-connection-string"],
    ["redis://:Fak3RedisPw@cache.example.com:6379", "db-connection-string"],
    ["https://bob:Fak3Pass@example.com/private", "basic-auth-url"],
  ])("%s", (url, rule) => {
    const f = one(`url ${url} end`);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule, value: url, severity: "high" });
  });
  it("skips documentation placeholders", () => {
    expect(one("postgres://user:password@localhost/db and https://u:****@h.example.com")).toEqual([]);
  });
  it("flags a link with a token in the query", () => {
    expect(ruleOf("see https://example.com/reset?token=Fake123abc.")).toEqual(["url-secret-param"]);
  });
  it("a known key in a link plus a second secret param: the whole link is covered", () => {
    const url = `https://api.example.com/v1?key=${FAKE.stripe}&session_token=Fake9Session8Token7`;
    const f = one(`GET ${url} 200`);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule: "stripe-secret", value: url });
    expect(redactText(`GET ${url} 200`, f)).toBe("GET [SECRET_1] 200");
  });
});

describe("generic assignments", () => {
  it.each([
    ['password = "Summer2024!xy"', "Summer2024!xy"],
    ["DB_PASSWORD=Hunter2Fake9", "Hunter2Fake9"],
    ["api_key: Zx9-fake-value-42", "Zx9-fake-value-42"],
    ['"client_secret": "a8F3kq0ZpL2mX7wB"', "a8F3kq0ZpL2mX7wB"],
    ["secret => 'p4ss w0rd with spaces'", "p4ss w0rd with spaces"],
    ['token = "abc\\"def123"', 'abc\\"def123'],
    ["auth_token: mytoken_realvalue9", "mytoken_realvalue9"],
  ])("%s", (line, value) => {
    const f = one(line);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule: "generic-assignment", value, severity: "medium" });
  });
  it("matches each query parameter separately (stops at &)", () => {
    const f = one("jdbc:x;user=a?password=Fake1Pass&secret=Fake2Secret");
    expect(f.map((x) => x.value)).toEqual(["Fake1Pass", "Fake2Secret"]);
  });
  it.each([
    "password = ${DB_PASSWORD}",
    "password: process.env.DB_PASSWORD",
    "api_key = <your-api-key>",
    "api_key = your_api_key_here",
    "token: placeholder",
    "secret = changeme",
    "password = ********",
    "password = getPassword()",
    "password: config.db.password",
    "token = xxxxxxxxxx",
    "the secret: Ingredients",
    "password=summer",
    "tokenizer = new Tokenizer()",
  ])("skips %s", (line) => expect(one(line)).toEqual([]));
  it("bearer tokens", () => {
    expect(ruleOf("Authorization: Bearer Fake0Bearer1Token2Value3")).toEqual(["bearer-token"]);
  });
});

describe("line and column", () => {
  it("are 1-based and point at the secret", () => {
    const text = `line one\n  two ${FAKE.github}\r\nthree\n\tpassword="Fake9Value8!"`;
    const f = one(text);
    expect(f.map(({ line, column }) => [line, column])).toEqual([[2, 7], [4, 12]]);
    for (const x of f) expect(text.split("\n")[x.line - 1].slice(x.column - 1)).toMatch(new RegExp(`^${x.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  });
});

describe("masked output", () => {
  it("never contains the full value", () => {
    const all = Object.values(FAKE).join("\n");
    for (const f of one(all)) {
      expect(f.masked).not.toContain(f.value);
      expect(f.masked.replace(/[…•]/g, "").length).toBeLessThanOrEqual(Math.min(8, Math.floor(f.value.length / 3)));
    }
  });
  it("keeps the documented shape", () => expect(one(FAKE.stripe)[0].masked).toBe(`sk_t…${FAKE.stripe.slice(-4)}`));
});

describe("negatives (not secrets)", () => {
  it.each([
    "id 550e8400-e29b-41d4-a716-446655440000",
    "colour #ff8fa8 and #b0244e",
    "commit 7d071ec3a1b2c4d5e6f708192a3b4c5d6e7f8091",
    "sha256 " + r("ab12", 64),
    "version 1.2.3-beta.4",
    "the task-list is short",
    "sk-short",
  ])("%s", (text) => expect(one(text)).toEqual([]));
});

describe("detect() includes secrets", () => {
  it("in priority order before personal details", () => {
    expect(detect(`mail ${FAKE.openai} jane@example.com`).map((f) => f.type)).toEqual(["SECRET", "EMAIL"]);
  });
  it("block redaction hides every character", () => {
    const t = `key=${FAKE.stripe}`;
    expect(redactText(t, detectSecrets(t), { style: "block" })).toBe("key=" + "█".repeat(FAKE.stripe.length));
  });
});

describe("performance", () => {
  it("scans ~1 MB of code-like text quickly", () => {
    const chunk = `const a = 1; // ${FAKE.github}\npassword = "Fake9Value8!"\nfetch("https://example.com/x?page=2")\n`;
    const s = r(chunk, 1_000_000);
    const t = performance.now();
    detectSecrets(s);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});
