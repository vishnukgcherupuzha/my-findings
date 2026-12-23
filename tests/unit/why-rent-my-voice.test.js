import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test } from "vitest";
import clips from "../../src/topics/why-rent-my-voice/clips.json";
import { PRICES } from "../../src/topics/why-rent-my-voice/prices.js";
import { HonestBill } from "../../src/topics/why-rent-my-voice/scenes.jsx";
import { sentences } from "../../src/topics/why-rent-my-voice/VoiceClip.jsx";
import { CLIPS } from "../../src/topics/why-rent-my-voice/transcripts.js";
import { TOPICS } from "../../src/topics/index.js";

const DIR = "public/findings/007";
const saved = structuredClone(PRICES);
afterEach(() => Object.assign(PRICES, structuredClone(saved)));
const bill = () => renderToStaticMarkup(createElement(HonestBill)).replace(/<br\/>/g, " ").replace(/<[^>]+>/g, "");

test("every clip has a voice, a language and at most 60 words", () => {
  expect(Object.keys(CLIPS)).toHaveLength(6);
  for (const [id, c] of Object.entries(CLIPS)) {
    expect(["rented", "home"], id).toContain(c.voice);
    expect(c.lang, id).toBe("en");
    expect(c.text.split(/\s+/).length, id).toBeLessThanOrEqual(60);
  }
  expect(CLIPS["rented-same"].text).toBe(CLIPS["home-same"].text);
});

test("clips.json and the MP3 files on disk are the same set", () => {
  const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".mp3")).map((f) => f.slice(0, -4)) : [];
  expect(files.sort()).toEqual(Object.keys(clips).sort());
  for (const [id, c] of Object.entries(clips)) {
    expect(CLIPS, id).toHaveProperty(id);
    expect(c.seconds, id).toBeGreaterThan(0);
    expect(c.peaks, id).toHaveLength(48);
    expect(c.peaks.every((p) => p >= 0 && p <= 1), id).toBe(true);
    expect(c.v, id).toBe(createHash("sha256").update(readFileSync(`${DIR}/${id}.mp3`)).digest("hex").slice(0, 8));
  }
});

test("caption times match the sentences and the recording", () => {
  for (const [id, c] of Object.entries(CLIPS).filter(([, c]) => c.starts)) {
    expect(c.starts, id).toHaveLength(sentences(c.text).length);
    expect(c.starts, id).toEqual([...c.starts].sort((a, b) => a - b));
    if (clips[id]) expect(c.starts.at(-1), id).toBeLessThan(clips[id].seconds);
  }
});

test("the bill is built from prices.js", () => {
  for (const s of ["Starter $6", "30,000 credits", "Creator $22", "121,000 credits", "About 1,000 credits a minute.", "Checked December 2026.", "$0 a month", "About 10 GB of disk."]) expect(bill()).toContain(s);
  Object.assign(PRICES, { checked: "May 2030", creditsPerMinute: 2500, plans: [{ name: "Solo", usd: 9, credits: 45000 }], home: { usd: 1, diskGB: 33 } });
  for (const s of ["Solo $9", "45,000 credits", "About 2,500 credits a minute.", "Checked May 2030.", "$1 a month", "About 33 GB of disk."]) expect(bill()).toContain(s);
});

test("it is finding #007", () => expect(TOPICS.length - TOPICS.findIndex((t) => t.slug === "why-rent-my-voice")).toBe(7));
