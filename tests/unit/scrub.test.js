import { describe, it, expect } from "vitest";
import { detect, scrub, restore } from "../../src/lib/scrub/scrub.js";

const types = (text, opts) => detect(text, opts).map((m) => `${m.type}:${m.value}`);
const hit = (type, value, text = `x ${value} y`) => it(`${type} matches ${JSON.stringify(value)}`, () => expect(types(text)).toContain(`${type}:${value}`));
const miss = (type, text) => it(`${type} ignores ${JSON.stringify(text)}`, () => expect(detect(text).filter((m) => m.type === type)).toEqual([]));

describe("EMAIL", () => {
  hit("EMAIL", "jane.doe@example.com");
  hit("EMAIL", "a+tag@sub.example.co.uk");
  hit("EMAIL", "first_last@x-y.io", "<first_last@x-y.io>.");
  miss("EMAIL", "email me at jane at example dot com");
  miss("EMAIL", "@handle on twitter");
  miss("EMAIL", "user@localhost");
});

describe("PHONE", () => {
  hit("PHONE", "07700 900123");
  hit("PHONE", "07700900123");
  hit("PHONE", "020 7946 0018");
  hit("PHONE", "+44 7700 900123");
  hit("PHONE", "+44 (0)20 7946 0018");
  hit("PHONE", "+1 415-555-2671");
  hit("PHONE", "+33 1 42 68 53 00");
  hit("PHONE", "(415) 555-2671");
  hit("PHONE", "0161 496 0000");
  miss("PHONE", "Invoice 2024-01-15 total 1234");
  miss("PHONE", "version 1.2.3");
  miss("PHONE", "order 12345");
  miss("PHONE", "+12");
  miss("PHONE", "ISBN 978-0-306-40615-7");
});

describe("CARD (Luhn checked)", () => {
  hit("CARD", "4111 1111 1111 1111");
  hit("CARD", "4111-1111-1111-1111");
  hit("CARD", "5555555555554444");
  hit("CARD", "378282246310005");
  miss("CARD", "4111 1111 1111 1112");
  miss("CARD", "1234 5678 9012 3456");
  miss("CARD", "0000 0000 0000 0000");
  miss("CARD", "tracking 12345678901");
});

describe("SORT_CODE and ACCOUNT", () => {
  hit("SORT_CODE", "20-00-00");
  hit("SORT_CODE", "40 47 84", "sort code 40 47 84");
  hit("ACCOUNT", "31926819", "Account number: 31926819");
  hit("ACCOUNT", "31926819", "acc 31926819");
  hit("ACCOUNT", "31926819", "20-00-00 31926819");
  miss("SORT_CODE", "score 12 34 56 today");
  miss("SORT_CODE", "date 2024-01-15");
  miss("ACCOUNT", "Order 31926819 shipped");
  miss("ACCOUNT", "on 20240115");
});

describe("IBAN (mod-97 checked)", () => {
  hit("IBAN", "GB82 WEST 1234 5698 7654 32");
  hit("IBAN", "GB82WEST12345698765432");
  hit("IBAN", "DE89370400440532013000");
  miss("IBAN", "GB82 WEST 1234 5698 7654 33");
  miss("IBAN", "AB12 CDEF GHIJ");
});

describe("NI number", () => {
  hit("NI", "JG 10 37 59 A");
  hit("NI", "AB123456C");
  hit("NI", "ab123456c");
  miss("NI", "BG123456A");
  miss("NI", "GB123456A");
  miss("NI", "AB123456E");
  miss("NI", "QQ123456C");
  miss("NI", "DA123456A");
});

describe("UK POSTCODE", () => {
  hit("POSTCODE", "SW1A 1AA");
  hit("POSTCODE", "M1 1AE");
  hit("POSTCODE", "B33 8TH");
  hit("POSTCODE", "CR2 6XH");
  hit("POSTCODE", "DN55 1PT");
  hit("POSTCODE", "EC1A1BB");
  miss("POSTCODE", "The A1 road");
  miss("POSTCODE", "PS5 console");
  miss("POSTCODE", "sw1a 1aa is lowercase");
  miss("POSTCODE", "QQ1 1AA");
});

describe("IP", () => {
  hit("IP", "192.168.0.1");
  hit("IP", "8.8.8.8", "dns 8.8.8.8.");
  hit("IP", "2001:0db8:85a3:0000:0000:8a2e:0370:7334");
  hit("IP", "2001:db8::1");
  hit("IP", "fe80::1ff:fe23:4567:890a");
  miss("IP", "256.1.1.1");
  miss("IP", "version 1.2.3");
  miss("IP", "1.2.3.4.5");
  miss("IP", "at 10:30 today");
  miss("IP", "std::vector");
});

describe("URL with token or key", () => {
  hit("URL", "https://api.example.com/v1?api_key=abc123def");
  hit("URL", "https://example.com/reset?token=xyz789", "Reset: https://example.com/reset?token=xyz789.");
  hit("URL", "https://s3.amazonaws.com/b/o?X-Amz-Signature=abc&X-Amz-Credential=x");
  hit("URL", "https://app.example.com/cb?code=4/0AY0e&state=1");
  miss("URL", "See https://example.com/articles?page=2 for more");
  miss("URL", "https://vshnoooooo.uk/tools");
});

describe("SECRET (API keys)", () => {
  hit("SECRET", "sk-proj-abcDEF1234567890abcdefGHIJ");
  hit("SECRET", "sk-ant-api03-abcdefghijklmnopqrstuvwxyz012345");
  hit("SECRET", "sk-abcdefghijklmnopqrstuvwxyz123456");
  hit("SECRET", "ghp_abcdefghijklmnopqrstuvwxyz0123456789");
  hit("SECRET", "github_pat_11ABCDEFG0123456789_abcdefghijklmnop");
  hit("SECRET", "AKIAIOSFODNN7EXAMPLE");
  hit("SECRET", "AIzaSyA-1234567890abcdefghijklmnopqrstu");
  hit("SECRET", "xoxb-1234567890-abcdefghij");
  hit("SECRET", "sk_live_51H8abcdefghijklmnop");
  hit("SECRET", "glpat-abcdefghij1234567890");
  hit("SECRET", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U");
  miss("SECRET", "the task-list is short");
  miss("SECRET", "sk-short");
  miss("SECRET", "AKIA is a prefix");
  miss("SECRET", "ghp_tooShort");
});

describe("custom words", () => {
  it("matches case-insensitively on word boundaries", () => {
    expect(types("Ask Priya Shah at Acme Ltd. priya says hi.", { custom: ["Priya Shah", "Acme Ltd", "Priya"] }))
      .toEqual(["NAME:Priya Shah", "NAME:Acme Ltd", "NAME:priya"]);
  });
  it("does not match inside other words", () => {
    expect(types("Annabel and Ann", { custom: ["Ann"] })).toEqual(["NAME:Ann"]);
  });
  it("escapes regex characters", () => {
    expect(types("C++ (beta) team", { custom: ["(beta)"] })).toEqual(["NAME:(beta)"]);
  });
});

describe("scrub and restore", () => {
  const text = "Hi, I'm Sam (sam@ex.com, 07700 900123). Email sam@ex.com or SAM@EX.COM. Card 4111 1111 1111 1111.";
  const matches = detect(text, { custom: ["Sam"] });
  const { text: out, mapping } = scrub(text, matches);

  it("replaces with numbered placeholders and reuses them for the same value", () => {
    expect(out).toBe("Hi, I'm [NAME_1] ([EMAIL_1], [PHONE_1]). Email [EMAIL_1] or [EMAIL_1]. Card [CARD_1].");
    expect(mapping["[EMAIL_1]"]).toBe("sam@ex.com");
  });
  it("puts originals back in an AI reply", () => {
    const r = restore("Dear [NAME_1], we'll call [PHONE_1] and write to [ email_1 ]. [UNKNOWN_9] stays.", mapping);
    expect(r.text).toBe("Dear Sam, we'll call 07700 900123 and write to sam@ex.com. [UNKNOWN_9] stays.");
    expect(r.restored).toBe(3);
    expect(r.missing).toEqual(["[CARD_1]"]);
  });
  it("leaves unticked items alone", () => {
    const keep = matches.filter((m) => m.type !== "PHONE");
    expect(scrub(text, keep).text).toContain("07700 900123");
  });
  it("round-trips", () => {
    expect(restore(out, mapping).text).toBe(text.replace("SAM@EX.COM", "sam@ex.com"));
  });
  it("resolves overlaps: email wins over the postcode-looking text inside it", () => {
    expect(types("write to sw1a1aa@example.com")).toEqual(["EMAIL:sw1a1aa@example.com"]);
  });
});
