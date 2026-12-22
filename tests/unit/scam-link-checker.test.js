import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BRANDS } from "../../src/lib/privacy/links/brands.js";
import { ADVICE } from "../../src/lib/privacy/links/advice.js";
import { CONFUSABLES } from "../../src/lib/privacy/links/confusables.js";
import { NOT_SAFE, VERDICT, checkLink, checkText, reveal } from "../../src/lib/privacy/links/check.js";
import { MAX_LINKS, MAX_TEXT, extractLinks } from "../../src/lib/privacy/links/extract.js";
import { distance, fold, onlyLures, skeleton } from "../../src/lib/privacy/links/names.js";
import { toUnicode } from "../../src/lib/privacy/links/punycode.js";
import { HOLD_GENUINE, HOLD_TRICKS, TUNE_GENUINE, TUNE_TRICKS } from "./scam-link-checker.set.js";

const links = (t) => extractLinks(t).links.map((l) => l.text);
const ids = (l) => checkText(l).results[0].signs.map((s) => s.id);
const site = (l) => checkText(l).results[0].site;

describe("the test sets", () => {
  it("has at least 60 of each to tune on", () => { expect(TUNE_TRICKS.length).toBeGreaterThanOrEqual(60); expect(TUNE_GENUINE.length).toBeGreaterThanOrEqual(60); });
  it.each(TUNE_TRICKS)("flags %s (%s)", (l) => expect(checkText(l).level).not.toBe("none"));
  it.each([...TUNE_GENUINE, ...HOLD_GENUINE])("doesn't flag %s", (l) => expect(checkText(l).level).toBe("none"));
  it("misses only the two held-out tricks nothing in the name gives away", () => {
    expect(HOLD_TRICKS.filter(([l]) => checkText(l).level === "none").map(([, k]) => k)).toEqual(["no brand at all (expected miss)", "brand only in the path (expected miss)"]);
  });
  it("uses no trick address that could be somebody's site", () => {
    for (const [l, k] of [...TUNE_TRICKS, ...HOLD_TRICKS]) {
      if (/short link|redirect|free hosting|backslash|data:|javascript/.test(k)) continue;
      const r = checkText(l).results[0];
      expect(r.kind === "ip" || /\.(?:example|test)$/.test(r.host), l).toBe(true);
    }
  });
});

describe("wording", () => {
  const all = [...TUNE_TRICKS.map(([l]) => l), ...HOLD_TRICKS.map(([l]) => l), ...TUNE_GENUINE, ...HOLD_GENUINE].flatMap((l) => checkText(l).results).flatMap((r) => r.signs.flatMap((s) => [s.title, s.detail]));
  it("has exactly three results and never vouches for a link", () => {
    expect(Object.values(VERDICT)).toEqual(["Strong warning signs", "Some warning signs", "No warning signs found"]);
    expect(NOT_SAFE).toBe("This does not mean the link is safe.");
    for (const t of all) expect(t).not.toMatch(/\b(?:safe|verified|legit|legitimate|trusted|trustworthy|secure)\b(?![.-]\w)/i);
  });
  it("only links to official UK sites in the advice, one address per marked phrase", () => {
    const ok = /^https:\/\/(?:www\.)?(?:ncsc\.gov\.uk|gov\.uk|ofcom\.org\.uk|stopscamsuk\.org\.uk|reportfraud\.police\.uk|scotland\.police\.uk|citizensadvice\.org\.uk|psr\.org\.uk)\//;
    for (const s of ADVICE.flatMap((a) => a.steps)) { expect((s.text.match(/\[/g) ?? []).length).toBe((s.links ?? []).length); for (const l of s.links ?? []) expect(l).toMatch(ok); }
  });
});

describe("finding links", () => {
  it("reads whole messages", () => {
    expect(links("Royal Mail: pay at https://royalmail-fee.example/pay?id=1. Or visit www.evri.com, thanks!")).toEqual(["https://royalmail-fee.example/pay?id=1", "www.evri.com"]);
    expect(links("(see https://a.example/x_(y)) and [link](https://b.example/z)")).toEqual(["https://a.example/x_(y)", "https://b.example/z"]);
    expect(links("<a href=\"https://c.example/?a=1&amp;b=2\">www.paypal.com</a>")).toEqual(["https://c.example/?a=1&amp;b=2", "www.paypal.com"]);
    expect(links("Link:parcel.example/a,b.example")).toEqual(["parcel.example/a,b.example"]);
  });
  it("undoes hxxp and [.]", () => {
    for (const t of ["hxxps://a.b.example/x", "hXXps://a[.]b[.]example/x", "h**ps://a(.)b{.}example/x", "hxxps[:]//a[dot]b[dot]example/x"]) expect(links(t), t).toEqual(["https://a.b.example/x"]);
  });
  it("joins links split by characters you can't see, and shows where they were", () => {
    for (const c of ["\u200b", "\u200c", "\u200d", "\u2060", "\ufeff", "\u00ad", "\u202e", "\ufe0f"]) {
      const { links: [l] } = extractLinks(`pay https://roy${c}almail-fee.example now`);
      expect(l.text).toBe("https://royalmail-fee.example");
      expect(reveal(l.shown)).toBe("https://roy[hidden]almail-fee.example");
    }
    expect(ids("\u200ehttps://www.evri.com/track\u200e")).not.toContain("bidi"); // outside the link: ordinary in chat apps
  });
  it("leaves ordinary writing alone", () => {
    for (const t of ["", "   ", "No links here. Honest.", "Thanks.It was great", "Mr.Smith at 10.30", "notes.md and archive.zip", "me@royalmail.com", "john.smith@gmail.com", "v1.2.3.4", "e.g. this", "metadata: fine", "£1.99", "javascript: the good parts"]) expect(links(t), t).toEqual([]);
  });
  it("keeps the @ trick apart from an email address", () => {
    expect(site("www.paypal.com@login.example")).toBe("login.example");
    expect(site("paypal.com@login.example/pay")).toBe("login.example");
  });
});

describe("the real site name", () => {
  it.each([
    ["https://www.royalmail.com.redelivery.example/x", "redelivery.example"], ["https://a.b.co.uk/", "b.co.uk"], ["https://someone.github.io/x", "someone.github.io"],
    ["https://www.gov.uk/", "www.gov.uk"], ["http://3405803777/", "203.0.113.1"], ["http://0313.0.0161.01/", "203.0.113.1"], ["http://0xCB007101/", "203.0.113.1"],
    ["https://PAYPAL.example./", "paypal.example"], ["https://user:pw@x.example:444/", "x.example"],
  ])("%s is %s", (l, want) => expect(site(l)).toBe(want));
  it("shows both forms of an international name", () => {
    const r = checkText("https://p\u0430ypal.example/").results[0];
    expect([r.site, r.siteAscii]).toEqual(["p\u0430ypal.example", new URL("https://p\u0430ypal.example").hostname]);
    expect(checkText(`https://${r.siteAscii}/`).results[0].site).toBe(r.site);
  });
  it("decodes punycode the way the browser encodes it", () => {
    for (const h of ["m\u00fcnchen.de", "\u4f8b\u3048.jp", "\u0430\u0440\u0440\u04cf\u0435.example", "b\u00fccher-\u00e4.example", "\ud55c\uad6d.kr", "\u{20bb7}.jp"]) expect(toUnicode(new URL(`https://${h}`).hostname)).toBe(h);
    for (const bad of ["xn--", "xn--a", "xn--99999999999", "xn--\u00e9"]) expect(() => toUnicode(bad)).not.toThrow();
  });
});

describe("signs", () => {
  it.each([
    ["https://www.paypal.com@x.example", "at"], ["http://203.0.113.9/", "ip"], ["http://192.168.1.1/", "ip-home"], ["http://[::1]/", "ip-home"], ["http://3405803777/", "ip-disguised"], ["http://0x7f.1/", "ip-disguised"],
    ["https://x.example:8080/", "port"], ["https://bit.ly/abc", "short"], ["https://roy\u200balmail.example", "invisible"], ["https://x.example/\u202efdp.exe", "bidi"], ["https://%72oyalmail.example/", "coded-host"],
    ["https://\uff50\uff41\uff59pal.com/", "dressed-up"], ["https://m\u00fcnchen.de", "international"], ["https://bank.com.login.example/", "decoy"], ["https://docs.google.com/forms/d/x", "publish"], ["https://x.pages.dev/", "hosted"], ["http://x.example/", "http"],
    ["https://exa mple", "broken"], [`https://${"a.".repeat(200)}example/`, "too-long"],
  ])("%s has %s", (l, id) => expect(id === "broken" ? checkLink(l).signs.map((s) => s.id) : ids(l)).toContain(id));
  it("standard ports aren't unusual", () => { expect(ids("https://x.example:443/")).not.toContain("port"); expect(ids("http://x.example:80/")).not.toContain("port"); });
  it("follows destinations hidden inside, however they are coded", () => {
    for (const l of ["https://a.example/?url=https://royalmail-fee.example", "https://a.example/?url=https%3A%2F%2Froyalmail-fee.example", "https://a.example/?x=1&next=%252F%252Froyalmail-fee.example", "https://a.example/#/go?to=royalmail-fee.example/x",
      `https://a.example/?u=${btoa("https://royalmail-fee.example/")}`, "https://a.example/r/https://royalmail-fee.example/"]) {
      const r = checkText(l).results[0];
      expect([r.site, r.next?.site, r.level], l).toEqual(["a.example", "royalmail-fee.example", "strong"]);
    }
    const nest = checkText("https://a.example/?u=https%3A%2F%2Fb.example%2F%3Fu%3Dhttps%253A%252F%252Fhmrc-refund.example").results[0];
    expect([nest.next.site, nest.next.next.site, nest.level]).toEqual(["b.example", "hmrc-refund.example", "strong"]);
    expect(checkText("https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.evri.com%2F&data=05").level).toBe("none");
  });
  it("names a foreign letter that looks the same on screen", () => { expect(checkText("https://p\u0430ypal.example").results[0].signs.find((s) => s.id === "lookalike").detail).toContain("a Cyrillic letter"); });
  it("puts the worst link first", () => { const r = checkText("https://www.evri.com https://bit.ly/x https://evri-fee.example"); expect(r.results.map((x) => x.level)).toEqual(["strong", "some", "none"]); expect(r.level).toBe("strong"); });
});

describe("names", () => {
  it("folds lookalikes together", () => { for (const w of ["paypa1", "paypal", "p\u0430ypal", "PAYPAL", "p\u00e1ypal"]) expect(fold(w)).toBe("paypal"); expect(fold("arnazon")).toBe("amazon"); expect(skeleton("\u0430\u0440\u0440\u04cf\u0435")).toBe("apple"); });
  it("counts edits, with a swap as one", () => { expect(distance("natwset", "natwest", 2)).toBe(1); expect(distance("abc", "abc", 1)).toBe(0); expect(distance("abcdef", "uvwxyz", 2)).toBe(3); });
  it("splits bait words", () => { expect(onlyLures("securelogin")).toBe(true); expect(onlyLures("mybank")).toBe(false); expect(onlyLures("sports")).toBe(false); expect(onlyLures("")).toBe(false); });
  it("keeps Unicode's licence with its data", () => { expect(readFileSync("src/lib/privacy/links/confusables.js", "utf8")).toContain("UNICODE LICENSE V3"); expect(CONFUSABLES.get("\u0430")).toBe("a"); });
  it("every brand's own addresses raise nothing", () => { for (const b of BRANDS) for (const d of b.domains) for (const h of [d, `www.${d}`, `help.${d}`]) expect(checkLink(`https://${h}/`).level, h).toBe("none"); });
});

describe("hostile input", () => {
  const inTime = (label, text, ms = 1500) => { const t = performance.now(); const r = checkText(text); expect(performance.now() - t, label).toBeLessThan(ms); return r; };
  it("caps very long text and long lists, and says so", () => {
    expect(inTime("long", "a ".repeat(MAX_TEXT)).cut).toBe(true);
    const many = inTime("many", Array.from({ length: 400 }, (_, i) => `https://royalmail-${i}.example/`).join(" "));
    expect([many.results.length, many.more]).toEqual([MAX_LINKS, true]);
  });
  it("stays quick on text built to stall pattern matching", () => {
    const n = MAX_TEXT;
    for (const s of ["a", "a.", "a-", ".", "-", "@", "a@", "%25", "%", "(", ")", "[.]", "[dot]", "https:", "https://", "https://a.example/?u=", "h", "hxxp", "data:", "1.", "0x1.", "\u200b", "\u200ba", "\u202e.", "\u0430.", "xn--", "login", "a.b@", "//", "\\", "&u=", "__", "](", "'"])
      { inTime(JSON.stringify(s), s.repeat(Math.floor(n / s.length))); inTime(`${JSON.stringify(s)} in a link`, `https://x.example/${s.repeat(Math.floor((n - 20) / s.length))}`); inTime(`${JSON.stringify(s)} as host`, `https://${s.repeat(Math.floor((n - 20) / s.length))}.example`); }
  }, 30_000);
  it("treats HTML as text", () => {
    const r = checkText("https://x.example/<img src=x onerror=alert(1)>").results[0];
    expect(r.shown).toBe("https://x.example/");
    expect(checkText("https://x.example/?q=%3Cscript%3E").results[0].shown).toBe("https://x.example/?q=%3Cscript%3E");
  });
  it("never throws on noise", () => {
    let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const bits = ["https://", "http:", "//", ".", "@", ":", "%", "%2", "%2F", "xn--", "[", "]", "::", "example", "test", "com", "co.uk", "paypal", "\u202e", "\u200b", "\u0430", "\ud83d", "\udc00", "0x", "999", "/", "\\", "?u=", "#", "&", "=", " ", "\n", "data:", "\u3002"];
    for (let i = 0; i < 20000; i++) { const s = Array.from({ length: 1 + rnd(12) }, () => bits[rnd(bits.length)]).join(""); expect(() => checkText(s), JSON.stringify(s)).not.toThrow(); }
  });
});

describe("found by the security review", () => {
  const one = (l) => checkText(l).results[0];
  it("reads every address inside a link, not only the first", () => {
    const r = one("https://www.google.com/url?sa=https://www.google.com&q=https://evil-shop.test/login");
    expect(r.level).toBe("some");
    expect(r.next.site).toBe("evil-shop.test");
    expect(one("https://www.google.com/url?a=https://www.bbc.co.uk/x&q=https://royalmail.parcel-fee.example/pay").level).toBe("strong"); // the worst one is shown
  });
  it("says so when there are too many to read", () => {
    const decoys = Array.from({ length: 14 }, (_, i) => `a${i}=https://www.google.com/${i}`).join("&");
    expect(ids(`https://www.google.com/url?${decoys}&q=https://evil-shop.test/`)).toContain("crowded");
    expect(ids(`https://www.google.com/url?${"a=1&".repeat(300)}q=https://evil-shop.test/`)).toContain("crowded");
  });
  it.each([
    "itms-services://?action=download-manifest&url=https://evil-shop.test/a.plist", "ms-word:ofe|u|https://evil-shop.test/a.docx",
    "search-ms:query=x&crumb=location:\\\\evil-shop.test\\s", "view-source:https://evil-shop.test/", "intent://evil-shop.test/x#Intent;scheme=https;end",
  ])("shows an app link whole, with a strong sign: %s", (l) => {
    const r = one(l);
    expect(r).toMatchObject({ level: "strong", kind: "code", shown: l });
  });
  it("flags other app links, wherever they sit", () => {
    expect(one("steam://run/1").level).toBe("some");
    expect(one("Open microsoft-edge:https://evil-shop.test/ now").level).toBe("some");
    expect(one("https://www.google.com/url?q=itms-services://?url=https://evil-shop.test/a").level).toBe("strong");
    expect(one("htp://royalmail.parcel-fee.example/pay").level).toBe("strong"); // a mistyped http still gets its site read
  });
  it("doesn't take ordinary words with a colon for app links", () => {
    expect(one("Link:https://www.bbc.co.uk/news").level).toBe("none");
    expect(links("mail mailto:a@bbc.co.uk or tel:0800123")).toEqual([]);
  });
  it("reads Google's page copies and Bing's coded links", () => {
    expect(one("https://www.google.com/amp/s/evil-shop.test/login").next.site).toBe("evil-shop.test");
    expect(one(`https://www.bing.com/ck/a?p=1&u=a1${Buffer.from("https://evil-shop.test/x").toString("base64url")}`).next.site).toBe("evil-shop.test");
  });
  it("splits links joined by a comma, and flags a name with a comma in it", () => {
    expect(links("https://bbc.co.uk,https://evil-shop.test/x")).toEqual(["https://bbc.co.uk", "https://evil-shop.test/x"]);
    expect(ids("https://bbc.co.uk,evil-shop.test/x")).toContain("odd-host");
  });
  it("never passes over what it didn't read", () => {
    const wrap = (l, n) => { for (let i = 0; i < n; i++) l = `https://www.google.com/url?q=${encodeURIComponent(l)}`; return l; };
    for (let n = 1; n < 9; n++) expect(one(wrap("https://evil-shop.test/x", n)).level, `${n} deep`).not.toBe("none");
    for (let n = 1; n < 9; n++) expect(one(wrap("https://royalmail.parcel-fee.example/x", n)).level, `${n} deep`).not.toBe("none");
  });
  it.each([
    ["long padding", (e) => `https://www.google.com/url?q=https://www.google.com/${"a".repeat(5000)}?q=${encodeURIComponent(e)}`],
    ["a long path", (e) => `https://www.google.com/${"a".repeat(5000)}/${e}`],
    ["a semicolon", (e) => `https://www.google.com/url?a=1;q=${e}`],
    ["many layers of coding", (e) => `https://www.google.com/url?q=${[1, 2, 3, 4, 5, 6, 7].reduce((a) => encodeURIComponent(a), e)}`],
    ["a broken code", (e) => `https://www.google.com/url?z=%ff%zz&q=%zz${encodeURIComponent(`;${e}`)}`],
    ["the part after #", (e) => `https://www.google.com/#/a?x=1&q=${e}`],
  ])("finds an address behind %s", (_, hide) => {
    const sites = [];
    for (let r = one(hide("https://evil-shop.test/x")).next; r; r = r.next) sites.push(r.site);
    expect(sites.at(-1)).toBe("evil-shop.test");
  });
  const hopsOf = (l) => { const out = []; for (let r = one(l).next; r; r = r.next) out.push(r.site); return out; };
  it.each(["%252F", "%253F", "%2523", "%25252F", "%5C", "%255C"])("reads the address as each stage of decoding leaves it: %s before an @", (c) => {
    const l = `https://www.google.com/url?q=https://www.bbc.co.uk${c}@royalmail.parcel-fee.example/`;
    expect(one(l).level, l).toBe("strong");
    expect(one(`https://www.google.com/${encodeURIComponent(`https://www.bbc.co.uk${c}@royalmail.parcel-fee.example/`)}`).level).toBe("strong");
  });
  it.each(["+", "%20", "++", "%2B%20", "%09"])("treats an address behind only spaces as a destination: %s", (c) => {
    expect(hopsOf(`https://www.google.com/url?q=${c}https://evil-shop.test/x`)).toEqual(["evil-shop.test"]);
  });
  it("names an address in a message, without calling it a destination", () => {
    const r = one("https://wa.me/?text=Look%20at%20https://evil-shop.test/news");
    expect(r.level).toBe("none");
    expect(r.signs.find((s) => s.id === "mentions").detail).toContain("evil-shop.test");
  });
  it("reads https: without its slashes, as browsers do", () => {
    expect(links("https://www.bbc.co.uk,https:evil-shop.test/x")).toHaveLength(2);
    expect(hopsOf("https://www.google.com/url?q=https:evil-shop.test/x")).toEqual(["evil-shop.test"]);
    expect(hopsOf("https://www.google.com/url?a=1;q=https:evil-shop.test/x")).toEqual(["evil-shop.test"]);
  });
  const G = "https://www.google.com/url?q=";
  it.each([
    ["https:203.0.113.9/x", "203.0.113.9"], ["https:a@evil-shop.test/x", "evil-shop.test"], ["https:%09//evil-shop.test/x", "evil-shop.test"], ["ht%0Atps://evil-shop.test/x", "evil-shop.test"],
    ["%01https://evil-shop.test/x", "evil-shop.test"], ["%20%0D%0Ahttps://evil-shop.test/x", "evil-shop.test"], ["//www.bbc.co.uk@evil-shop.test/x", "evil-shop.test"], ["//203.0.113.9/x", "203.0.113.9"],
    ["/%09/evil-shop.test/x", "evil-shop.test"], ["https:%5C%5Cevil-shop.test/x", "evil-shop.test"], ["https:///evil-shop.test/x", "evil-shop.test"], ["h%09ttps%3A%2F%2Fevil-shop.test", "evil-shop.test"],
  ])("reads %s as a browser would", (v, site) => {
    expect(hopsOf(G + v)).toEqual([site]);
    expect(hopsOf(`https://www.google.com/x?a=1;q=${v}`)).toEqual([site]);
  });
  it("reads tabs inside an address in the path and after #", () => {
    expect(hopsOf("https://www.google.com/r/ht%09tps://evil-shop.test/x")).toEqual(["evil-shop.test"]);
    expect(hopsOf("https://www.google.com/#ht%09tps://evil-shop.test/?a=b")).toEqual(["evil-shop.test"]);
  });
  it("doesn't split on a comma when an invisible character sits before the @", () => {
    expect(checkText("https://www.paypal.com,https:\ufeff@evil-shop.test/").results.map((r) => r.site)).toEqual(["evil-shop.test"]);
  });
  it.each(["https://www.example.com/a?time=12:30&note=https:", "https://www.bbc.co.uk/x?ref=page.html&v=1.2.3", "https://www.gov.uk/search?q=what+is+https", "https://www.bbc.co.uk/a;b=c?d=//x"])("finds nothing hidden in %s", (l) => expect(hopsOf(l)).toEqual([]));
  it("keeps a comma inside a user name as part of one link", () => {
    for (const u of ["https:@", "https:x@", "https:x,y@"]) expect(checkText(`https://www.paypal.com,${u}evil-shop.test/`).results.map((r) => r.site), u).toEqual(["evil-shop.test"]);
  });
  it("isn't fooled by a longer lookalike of an address already read", () => {
    const pad = "a".repeat(90);
    expect(one("https://www.google.com/url?q=https://royalmail.parcel-fee.example.bbc.co.uk/&z=1;https://royalmail.parcel-fee.example").level).toBe("strong");
    expect(one(`https://www.google.com/url?q=https://${pad}@www.bbc.co.uk/&z=1;https://${pad}@royalmail.parcel-fee.example/`).level).toBe("strong");
  });
  it("leaves a shared message alone unless the address in it has signs", () => {
    expect(one("https://wa.me/?text=Look%20at%20https://www.bbc.co.uk/news").level).toBe("none");
    expect(one("https://wa.me/?text=Pay%20https://royalmail.parcel-fee.example/pay").level).toBe("strong");
  });
  it("checks every address in an app link", () => {
    const l = "steam://open?a=https://www.bbc.co.uk/x&b=https://royalmail.parcel-fee.example/pay";
    expect(one(l)).toMatchObject({ level: "strong", shown: l });
    expect(one(l).next.site).toBe("parcel-fee.example");
    expect(one("steam://open?a=https://www.bbc.co.uk&u=" + Buffer.from("https://royalmail.parcel-fee.example/p").toString("base64url")).level).toBe("strong");
  });
  it("doesn't split a comma that sits before an @", () => {
    const r = checkText("https://www.paypal.com,https:@evil-shop.test/");
    expect(r.results).toHaveLength(1);
    expect(r).toMatchObject({ level: "strong", results: [{ site: "evil-shop.test" }] });
  });
  it("stays quick on long hostile text", () => {
    const t = performance.now();
    for (const h of ["ms-".repeat(16000), `${"a-".repeat(25000)}://`, "x://".repeat(12000), "view-source:".repeat(4000), "|".repeat(50000), `https://a.test/?${"u=https://a.test/%3Fu%3D".repeat(2000)}`]) checkText(h);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

// The browser's own parser says where each scrambled value really goes; the checker must never miss that site.
describe("scrambled redirect values, against the browser's parser", () => {
  let seed = +(process.env.SEED ?? 20261222);
  const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  const pick = (a) => a[rnd(a.length)];
  const BITS = ["https:", "http:", "HTTPS:", "//", "/", "\\", "\\\\", "@", ":", ",", ";", "|", ".", "\t", "\n", " ", "+", "%2F", "%5C", "%40", "%09", "%252F", "\u200b", "\ufeff", "\u0001", "www.bbc.co.uk", "a", "?", "#", "&", "="];
  const EVIL = "evil-shop.test";
  const reaches = (v) => { try { const u = new URL(v, "https://www.google.com/url"); return /^https?:$/.test(u.protocol) && u.hostname === EVIL; } catch { return false; } };
  const named = (r) => { for (; r; r = r.next) if (r.site === EVIL || r.signs.some((s) => `${s.title} ${s.detail}`.includes(EVIL) || s.id === "crowded")) return true; return false; };
  /** A value a redirect page would send on to the trick site, however it was scrambled. */
  const value = () => { for (;;) { const v = [...Array.from({ length: rnd(6) }, () => pick(BITS)), EVIL, ...Array.from({ length: rnd(3) }, () => pick(BITS))].join(""); if (reaches(v)) return v; } };
  it("in a query value, coded once or twice, in a path-like tail and as a pasted link", { timeout: 300_000 }, () => {
    const missed = [];
    for (let i = 0; i < +(process.env.FUZZ ?? 1500); i++) {
      const v = value(), once = encodeURIComponent(v);
      for (const l of [`https://www.google.com/url?q=${once}`, `https://www.google.com/url?a=https://www.bbc.co.uk&q=${encodeURIComponent(once)}`, `https://www.google.com/x?a=1;q=${once}`, `https://www.google.com/#${once}`]) {
        if (!checkText(l).results.some(named)) missed.push([v, l]);
      }
    }
    expect(missed.slice(0, 12), `${missed.length} missed`).toEqual([]);
  });
});
