// Dates of birth, NHS, passport and driving licence numbers, card expiry dates and addresses in the Text scrubber.
import { describe, expect, it } from "vitest";
import { detect, scrub, restore } from "../../src/lib/scrub/scrub.js";
import { detect as detectAll } from "../../src/lib/detect/index.js";

const types = (text) => detect(text).map((m) => `${m.type}:${m.value}`);

describe("catches", () => {
  it.each([
    ["DOB: 12/03/1985", "DOB:12/03/1985"],
    ["dob 12-3-85", "DOB:12-3-85"],
    ["D.O.B. 12.03.1985", "DOB:12.03.1985"],
    ["Date of birth (DD/MM/YYYY): 12/03/1985", "DOB:12/03/1985"],
    ["Date of Birth\n1985-03-12", "DOB:1985-03-12"],
    ["She was born on 12th March 1985.", "DOB:12th March 1985"],
    ["Born: March 12, 1985", "DOB:March 12, 1985"],
    ["DOB 12-Mar-1985", "DOB:12-Mar-1985"],
    ["NHS number: 943 476 5919", "NHS:943 476 5919"],
    ["NHS No. 9434765919", "NHS:9434765919"],
    ["My NHS number is 943-476-5919", "NHS:943-476-5919"],
    ["Passport number: 123456789", "PASSPORT:123456789"],
    ["passport no AB1234567", "PASSPORT:AB1234567"],
    ["Passport: C01X00T47", "PASSPORT:C01X00T47"],
    ["my licence is MORGA657054SM9IJ", "LICENCE:MORGA657054SM9IJ"],
    ["MORGA 657054 SM9IJ 35", "LICENCE:MORGA 657054 SM9IJ 35"],
    ["Driver's license: D123-4567-8901", "LICENCE:D123-4567-8901"],
    ["Licence number: 99123456", "LICENCE:99123456"],
    ["Expiry 12/27", "EXPIRY:12/27"],
    ["exp: 03/2028", "EXPIRY:03/2028"],
    ["Expiry date: 3/28", "EXPIRY:3/28"],
    ["Valid thru 09/29", "EXPIRY:09/29"],
    ["I live at 10 Downing Street, London", "ADDRESS:10 Downing Street"],
    ["Flat 3, 12A Mill Lane", "ADDRESS:Flat 3, 12A Mill Lane"],
    ["123 Main St. NW, Washington", "ADDRESS:123 Main St. NW"],
    ["12 St. John's Road, Reading", "ADDRESS:12 St. John's Road"],
    ["12 Dr. Martin Luther King Jr. Blvd", "ADDRESS:12 Dr. Martin Luther King Jr. Blvd"],
    ["45 John F. Kennedy Drive", "ADDRESS:45 John F. Kennedy Drive"],
    ["45 J.F. Kennedy Drive", "ADDRESS:45 J.F. Kennedy Drive"],
    ["123 N.W. Main Street", "ADDRESS:123 N.W. Main Street"],
    ["12 Upper St. Martin's Lane", "ADDRESS:12 Upper St. Martin's Lane"],
    ["8 Old Mt. Pleasant Road", "ADDRESS:8 Old Mt. Pleasant Road"],
  ])("%s", (text, want) => expect(types(text)).toEqual([want]));

  it("everything in one message, and puts it back", () => {
    const text = "Tom, DOB: 12/03/1985, NHS number 943 476 5919, passport number 123456789, driving licence MORGA657054SM9IJ, 12 High Street, Leeds LS1 4AP. Card 4111 1111 1111 1111 exp 12/27.";
    const r = scrub(text, detect(text));
    expect(r.text).toBe("Tom, DOB: [DOB_1], NHS number [NHS_1], passport number [PASSPORT_1], driving licence [LICENCE_1], [ADDRESS_1], Leeds [POSTCODE_1]. Card [CARD_1] exp [EXPIRY_1].");
    expect(restore(r.text, r.mapping).text).toBe(text);
  });
});

describe("an address stops at the end of its sentence", () => {
  it.each([
    ["I live at 14B High Street. Please call.", "I live at [ADDRESS_1]. Please call."],
    ["I live at 14B High St. Please call.", "I live at [ADDRESS_1]. Please call."],
    ["Go to 14 High Street. The Drive is closed.", "Go to [ADDRESS_1]. The Drive is closed."],
    ["Go to 14 High St. The Drive is closed.", "Go to [ADDRESS_1]. The Drive is closed."],
  ])("%s", (text, want) => {
    const r = scrub(text, detect(text));
    expect(r.text).toBe(want);
    expect(restore(r.text, r.mapping).text).toBe(text);
  });
});

describe("leaves ordinary text alone", () => {
  it.each([
    "Meeting on 12/03/2025 at 10:30", "Passport photo 35 x 45 mm", "Passport office opens 2026", "NHS waiting list 2024",
    "NHS 111 or 999", "Born in 1985 in Leeds", "10 years experience, 12/25 done", "The offer expires 12/03/2027",
    "a stubborn 12/03/1985 bug", "Driving licence renewal takes 3 weeks", "MIT licence, version 2024", "Dear Priya, call me",
    "export 12/27 files", "Austin, TX 73301",
  ])("%s", (text) => expect(types(text)).toEqual([]));
});

it("a long run of labels and spaces is quick", () => {
  const text = `${"DOB ".repeat(20000)}${"passport no " + " ".repeat(50000)}${"NHS number (".repeat(20000)}${"driver's license 1-".repeat(20000)}${"A".repeat(50000)}`;
  const t = performance.now();
  detectAll(text);
  expect(performance.now() - t).toBeLessThan(2000);
});
