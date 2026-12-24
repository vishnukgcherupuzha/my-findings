// Detection engine: personal, financial and network details. All data here is made up or a published test value.
import { describe, it, expect } from "vitest";
import { detect, mask, redactText, placeholders, restore, TYPES, RULES } from "../../src/lib/detect/index.js";

const types = (text, opts) => detect(text, opts).map((m) => `${m.type}:${m.value}`);
const hit = (type, value, text = `x ${value} y`) => it(`${type} matches ${JSON.stringify(value)}`, () => expect(types(text)).toContain(`${type}:${value}`));
const miss = (type, text) => it(`${type} ignores ${JSON.stringify(text)}`, () => expect(detect(text).filter((m) => m.type === type)).toEqual([]));

describe("shape and TYPES", () => {
  it("returns contract fields, sorted and non-overlapping", () => {
    const f = detect("Mail jane.doe@example.com or call 07700 900123, card 4242 4242 4242 4242.");
    expect(f.map((x) => x.type)).toEqual(["EMAIL", "PHONE", "CARD"]);
    for (const x of f) {
      expect(Object.keys(x)).toEqual(expect.arrayContaining(["type", "label", "start", "end", "value", "severity", "group", "rule"]));
      expect(TYPES[x.type].group).toBe(x.group);
    }
    for (let i = 1; i < f.length; i++) expect(f[i].start).toBeGreaterThanOrEqual(f[i - 1].end);
  });
  it("has a TYPES entry for every rule and unique rule ids", () => {
    for (const r of RULES) expect(TYPES[r.type]).toBeDefined();
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });
  it("filters by types", () => {
    expect(types("jane@example.com 07700 900123", { types: ["PHONE"] })).toEqual(["PHONE:07700 900123"]);
  });
  it("handles empty input", () => expect(detect("")).toEqual([]));
});

describe("EMAIL", () => {
  hit("EMAIL", "jane.doe@example.com");
  hit("EMAIL", "a+tag@sub.example.co.uk");
  miss("EMAIL", "user@localhost");
});

describe("PHONE (UK and international)", () => {
  hit("PHONE", "07700 900123");
  hit("PHONE", "+44 7700 900123");
  hit("PHONE", "+447700900123");
  hit("PHONE", "+44 (0)20 7946 0018");
  hit("PHONE", "0044 7700 900123");
  hit("PHONE", "+1 415-555-2671");
  hit("PHONE", "415-555-2671");
  hit("PHONE", "415.555.2671");
  hit("PHONE", "(415) 555-2671");
  hit("PHONE", "+33 1 42 68 53 00");
  hit("PHONE", "01 42 68 53 00");
  hit("PHONE", "06.12.34.56.78");
  hit("PHONE", "+49 30 901820");
  hit("PHONE", "+91 98765 43210");
  miss("PHONE", "Invoice 2024-01-15 total 1234");
  miss("PHONE", "on 15.01.2024 at 10.30");
  miss("PHONE", "version 1.2.3 and 10.0.19045.1234");
  miss("PHONE", "order 12345678");
  miss("PHONE", "ISBN 978-0-306-40615-7");
  miss("PHONE", "id 550e8400-e29b-41d4-a716-446655440000");
});

describe("CARD (Luhn)", () => {
  hit("CARD", "4242 4242 4242 4242");
  hit("CARD", "4242424242424242");
  hit("CARD", "5555-5555-5555-4444");
  hit("CARD", "378282246310005");
  miss("CARD", "4242 4242 4242 4241");
  miss("CARD", "uuid 550e8400-e29b-41d4-a716-446655440000");
  miss("CARD", "colour #424242 and #ff0000");
  miss("CARD", "timestamp 1700000000000");
});

describe("IBAN (mod-97)", () => {
  hit("IBAN", "GB82 WEST 1234 5698 7654 32");
  hit("IBAN", "DE89370400440532013000");
  hit("IBAN", "FR1420041010050500013M02606");
  miss("IBAN", "GB82 WEST 1234 5698 7654 31");
});

describe("UK NI number (HMRC prefix rules)", () => {
  hit("NI", "JG 10 37 59 A");
  hit("NI", "AB123456C");
  // QQ is the prefix used in HMRC examples and is never issued, so it is correctly NOT matched.
  miss("NI", "QQ 12 34 56 C");
  miss("NI", "GB123456A");
  miss("NI", "AO123456A");
});

describe("sort code and account", () => {
  hit("SORT_CODE", "20-00-00");
  hit("ACCOUNT", "31926819", "Account no: 31926819");
  miss("ACCOUNT", "Order 31926819 shipped");
  miss("SORT_CODE", "date 2024-01-15");
});

describe("IP", () => {
  hit("IP", "192.0.2.10");
  hit("IP", "2001:db8::1");
  hit("IP", "2001:0db8:85a3:0000:0000:8a2e:0370:7334");
  miss("IP", "version 1.2.3");
  miss("IP", "at 10:30:15 today");
  miss("IP", "std::vector");
});

describe("POSTCODE", () => {
  hit("POSTCODE", "SW1A 1AA");
  hit("POSTCODE", "LS1 4AP");
  hit("POSTCODE", "94105", "San Francisco, CA 94105");
  hit("POSTCODE", "10001-1234", "New York NY 10001-1234");
  hit("POSTCODE", "90210", "ZIP: 90210");
  miss("POSTCODE", "We sold 94105 units");
  miss("POSTCODE", "PS5 console");
  it("labels US ZIP and UK postcodes differently", () => {
    expect(detect("Austin, TX 73301").find((f) => f.type === "POSTCODE").label).toBe("ZIP code");
  });
});

describe("ADDRESS (heuristic)", () => {
  hit("ADDRESS", "12 High Street");
  hit("ADDRESS", "10 Downing Street", "Send it to 10 Downing Street, London");
  hit("ADDRESS", "Flat 3, 27 Mill Lane");
  hit("ADDRESS", "1600 Pennsylvania Avenue NW");
  hit("ADDRESS", "221B Baker St", "x 221B Baker St. y");
  hit("ADDRESS", "PO Box 1234");
  hit("ADDRESS", "Hauptstraße 5");
  hit("ADDRESS", "Berliner Straße 12");
  hit("ADDRESS", "Keizersgracht 123");
  hit("ADDRESS", "12 rue de la Paix");
  hit("ADDRESS", "Via Roma 10");
  hit("ADDRESS", "Calle Mayor 5");
  miss("ADDRESS", "We had 3 great days in the park");
  miss("ADDRESS", "Chapter 5 Park");
  miss("ADDRESS", "Bring 5 apples");
  it("is medium severity", () => expect(detect("12 High Street").find((f) => f.type === "ADDRESS").severity).toBe("medium"));
});

describe("NAME", () => {
  hit("NAME", "Jane Doe", "Name: Jane Doe");
  hit("NAME", "Tom Baker", "Customer: Tom Baker, 07700 900123");
  hit("NAME", "Priya", "Dear Priya,\nThanks for...");
  hit("NAME", "Smith", "Dear Mr Smith,");
  hit("NAME", "Ana-María López", "Dr Ana-María López will see you");
  hit("NAME", "Seán O'Brien", "Hi Seán O'Brien!");
  hit("NAME", "Sam Patel", "Kind regards,\nSam Patel\nAcme Ltd");
  hit("NAME", "John A. Smith", "Full name: John A. Smith");
  miss("NAME", "Dear Sir or Madam,");
  miss("NAME", "Hi Team,");
  miss("NAME", "Hello World!");
  miss("NAME", "Dear Customer Services,");
  miss("NAME", "Name: not given");
  it("is low severity for cues and medium for the caller's own words", () => {
    expect(detect("Name: Jane Doe").find((f) => f.type === "NAME").severity).toBe("low");
    expect(detect("ask jane", { custom: ["Jane"] })[0]).toMatchObject({ type: "NAME", severity: "medium", rule: "custom" });
  });
  it("custom words beat other rules", () => {
    expect(types("Ann at ann@example.com", { custom: ["Ann"] })).toEqual(["NAME:Ann", "EMAIL:ann@example.com"]);
  });
  it("heuristics: false turns off name, address and ZIP guesses", () => {
    expect(types("Dear Priya, 12 High Street, Austin, TX 73301", { heuristics: false })).toEqual([]);
  });
});

describe("overlaps", () => {
  it("email wins over a postcode inside it", () => expect(types("write to sw1a1aa@example.com")).toEqual(["EMAIL:sw1a1aa@example.com"]));
  it("card wins over phone", () => expect(types("4242 4242 4242 4242")).toEqual(["CARD:4242 4242 4242 4242"]));
  it("postcode after an address stays separate", () => {
    expect(types("12 High Street, Leeds LS1 4AP")).toEqual(["ADDRESS:12 High Street", "POSTCODE:LS1 4AP"]);
  });
});

describe("mask", () => {
  it("never returns the full value and shows at most a third", () => {
    for (const v of ["a", "abcdefgh", "abcdefghijk", "abcdefghijkl", "sk_test_" + "x".repeat(24), "y".repeat(500)]) {
      const m = mask(v);
      expect(m).not.toBe(v);
      const shown = m.replace(/[…•]/g, "").length;
      expect(shown).toBeLessThanOrEqual(Math.floor(v.length / 3));
      expect(shown).toBeLessThanOrEqual(8);
    }
  });
  it("keeps 4 + 4 on long values", () => expect(mask("sk_test_" + "0".repeat(20) + "WXYZ")).toBe("sk_t…WXYZ"));
  it("fully masks short values", () => expect(mask("hunter2!x")).toBe("••••••••"));
});

describe("redactText and placeholders", () => {
  const text = "Jane (jane@example.com) and JANE@EXAMPLE.COM, tel 07700 900123.";
  const f = detect(text);
  it("placeholder style reuses tags per value", () => {
    expect(redactText(text, f)).toBe("Jane ([EMAIL_1]) and [EMAIL_1], tel [PHONE_1].");
  });
  it("block style keeps length and line breaks", () => {
    const t = "a\n-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----\nb";
    const out = redactText(t, detect(t), { style: "block" });
    expect(out.length).toBe(t.length);
    expect(out.split("\n").length).toBe(t.split("\n").length);
    expect(out).not.toContain("MIIB");
  });
  it("merges partly overlapping findings into one range instead of dropping one", () => {
    const f2 = [{ type: "NAME", start: 0, end: 4, value: "abcd" }, { type: "NAME", start: 2, end: 6, value: "cdef" }];
    expect(redactText("abcdefg", f2)).toBe("[NAME_1]g");
    expect(redactText("abcdefg", f2, { style: "block" })).toBe("██████g");
  });
  it("round-trips with restore", () => {
    const { text: out, mapping } = placeholders(text, f);
    expect(restore(out, mapping).text).toBe(text.replace("JANE@EXAMPLE.COM", "jane@example.com"));
  });
});

describe("performance and backtracking", () => {
  const time = (s) => { const t = performance.now(); detect(s); return performance.now() - t; };
  it("scans ~1 MB of mixed text quickly", () => {
    const para = "Dear Jane Doe, your order 1234 ships to 12 High Street, Leeds LS1 4AP. Call 07700 900123 or mail jane@example.com. Card 4242 4242 4242 4242, ref GB82 WEST 1234 5698 7654 32. api_key=Zx9!fake_value_42 version 1.2.3\n";
    const s = para.repeat(Math.ceil(1_000_000 / para.length));
    expect(time(s)).toBeLessThan(1500);
  });
  it.each([
    ["digits", "1".repeat(200_000)],
    ["digit groups", "12 ".repeat(100_000)],
    ["letters", "a".repeat(300_000)],
    ["capitals", "Aa ".repeat(100_000)],
    ["at signs", "a@".repeat(100_000)],
    ["dots", "1.".repeat(100_000)],
    ["colons", "a:".repeat(100_000)],
    ["dashes", "-".repeat(300_000)],
    ["key headers", "-----BEGIN RSA PRIVATE KEY-----\n".repeat(10_000)],
    ["assignments", "password=".repeat(30_000)],
    ["urls", "https://a:".repeat(30_000)],
    ["streets", "12 High High High ".repeat(20_000)],
    ["names", "Dear Jane Jane Jane ".repeat(20_000)],
  ])("adversarial %s stays fast", (_n, s) => expect(time(s)).toBeLessThan(1000));
});

describe("custom phrases across whitespace", () => {
  it("match when wrapped across lines or spaced with NBSP and repeated spaces, sharing one placeholder", () => {
    const text = "Ask Priya\nShah, then Priya\u00A0Shah, then Priya   Shah, then priya shah.";
    const f = detect(text, { custom: ["Priya Shah"] });
    expect(f.filter((x) => x.type === "NAME").map((x) => x.value)).toEqual(["Priya\nShah", "Priya\u00A0Shah", "Priya   Shah", "priya shah"]);
    expect(redactText(text, f)).toBe("Ask [NAME_1], then [NAME_1], then [NAME_1], then [NAME_1].");
  });
  it("matches a narrow no-break space too", () => {
    expect(types("Dr\u202FJane Okafor", { custom: ["Jane  Okafor", "Dr Jane"] })[0]).toBe("NAME:Dr\u202FJane");
  });
});
