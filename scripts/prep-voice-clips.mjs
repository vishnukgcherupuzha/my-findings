// Prepares the voice clips for Finding #007 (/why-rent-my-voice).
//   node scripts/prep-voice-clips.mjs <folder>
// The folder holds your recordings, named by clip id (rented-hello.mp3, home-end.wav ...; the ids are in
// src/topics/why-rent-my-voice/transcripts.js). You can run it with only some of them. Each one becomes a small mono MP3 at
// the same loudness with no metadata, in public/findings/007/, and its waveform and length go into clips.json.
// Needs ffmpeg and ffprobe. A clip that fails is listed at the end (exit code 1); the others are still made.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CLIPS } from "../src/topics/why-rent-my-voice/transcripts.js";

const LUFS = -16, PEAK = -1, RATE = 44100, BARS = 48;
const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "public/findings/007");
const jsonFile = path.join(root, "src/topics/why-rent-my-voice/clips.json");
const die = (msg) => { console.error(`\nStopped: ${msg}`); process.exit(1); };

/** Loudness (LUFS) and true peak (dBTP) in mono, from ffmpeg's loudnorm meter. It reports on stderr, so not execFileSync. */
function measure(file) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-i", file, "-map", "0:a:0", "-af", "aformat=channel_layouts=mono,loudnorm=print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  const json = r.stderr?.match(/\{[^{}]*"input_i"[^{}]*\}/)?.[0];
  if (r.status !== 0 || !json) throw new Error(`ffmpeg can't read it\n${(r.stderr ?? r.error.message).slice(-400)}`);
  const m = JSON.parse(json), lufs = Number(m.input_i);
  if (!(lufs > -70)) throw new Error("silent, or too short to measure");
  return { lufs, peak: Number(m.input_tp) };
}
/** One mono MP3 without tags: louder by `gain` dB, with peaks held under `limit` dBTP (limited at 4x the rate, to catch peaks between samples). */
const encode = (src, out, gain, limit) => execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", src, "-map", "0:a:0", "-vn",
  "-af", `aformat=channel_layouts=mono,aresample=${RATE * 4},volume=${gain.toFixed(2)}dB,alimiter=limit=${(10 ** (limit / 20)).toFixed(4)}:attack=5:release=50:level=0:latency=1,aresample=${RATE}`,
  "-c:a", "libmp3lame", "-b:a", "96k", "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
  "-write_id3v1", "0", "-id3v2_version", "0", "-write_xing", "0", out]);
const probe = (file) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-show_chapters", "-of", "json", file], { encoding: "utf8" }));
const samples = (file) => { const b = execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 256e6 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/** Loudness (RMS) of each of the 48 slices, scaled so the loudest is 1. */
function peaks(pcm) {
  const size = pcm.length / BARS;
  const rms = Array.from({ length: BARS }, (_, i) => { const s = pcm.subarray(Math.floor(i * size), Math.floor((i + 1) * size)); return Math.sqrt(s.reduce((a, x) => a + x * x, 0) / (s.length || 1)); });
  const top = Math.max(...rms);
  return rms.map((x) => Math.round((x / top) * 100) / 100);
}

const folder = process.argv[2];
if (!folder) die("say which folder has the recordings: node scripts/prep-voice-clips.mjs <folder>");
let names;
try { names = readdirSync(folder).filter((f) => !f.startsWith(".")); } catch (e) { die(`can't open ${folder} (${e.code})`); }
for (const tool of ["ffmpeg", "ffprobe"]) if (spawnSync(tool, ["-version"]).error) die(`${tool} isn't installed`);

const found = new Map(), failed = [];
for (const f of names) {
  const [, id, ext] = f.match(/^(.+)\.([^.]+)$/) ?? [];
  if (!Object.hasOwn(CLIPS, id ?? "") || !/^(mp3|wav|m4a)$/i.test(ext)) { console.warn(`Skipped ${f}: not a clip this page knows.`); continue; }
  found.set(id, [...(found.get(id) ?? []), path.resolve(folder, f)]);
}
if (!found.size) die(`no clips in ${folder}. Expected names: ${Object.keys(CLIPS).join(", ")}`);

/** Makes one clip in `tmp`, checks it, then puts it in place. */
function make(id, files, tmp) {
  if (files.length > 1) throw new Error(`more than one file: ${files.map((f) => path.basename(f)).join(", ")}. Keep one.`);
  const [src] = files;
  // The limiter and the MP3 encoder both shift the level a little, so encode, measure the miss, correct and encode again.
  let gain = LUFS - measure(src).lufs, limit = PEAK - 0.5, now;
  for (let i = 0; i < 8; i++) {
    encode(src, tmp, gain, limit);
    now = measure(tmp);
    if (Math.abs(now.lufs - LUFS) <= 0.1 && now.peak <= PEAK) break;
    gain += LUFS - now.lufs;
    if (now.peak > PEAK) limit -= now.peak - PEAK + 0.1;
  }
  if (Math.abs(now.lufs - LUFS) > 0.3 || now.peak > PEAK) throw new Error(`came out at ${now.lufs} LUFS with a ${now.peak} dBTP peak, not ${LUFS} and ${PEAK}. Is it mostly silence with a loud bang?`);

  const info = probe(tmp), pcm = samples(tmp), s = info.streams[0];
  const seconds = pcm.length / 8000, tags = { ...info.format.tags, ...s.tags };
  if (info.streams.length !== 1 || s.channels !== 1 || Number(s.sample_rate) !== RATE) throw new Error("isn't a single mono 44.1 kHz stream");
  if (Math.abs(Number(info.format.duration) - seconds) > 0.15) throw new Error(`says it lasts ${info.format.duration} s but plays for ${seconds} s`);
  if (Object.keys(tags).length || info.chapters.length) throw new Error(`still has metadata: ${JSON.stringify({ tags, chapters: info.chapters })}`);

  const v = createHash("sha256").update(readFileSync(tmp)).digest("hex").slice(0, 8);
  const all = { ...JSON.parse(readFileSync(jsonFile, "utf8")), [id]: { seconds: Math.round(seconds * 100) / 100, peaks: peaks(pcm), v } };
  mkdirSync(outDir, { recursive: true });
  copyFileSync(tmp, path.join(outDir, `${id}.mp3`));
  writeFileSync(jsonFile, `{\n${Object.keys(all).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(all[k])}`).join(",\n")}\n}\n`);
  console.log(`${id}: ${now.lufs} LUFS, peak ${now.peak} dBTP, ${seconds.toFixed(1)} s, ${Math.round(Number(info.format.size) / 1024)} KB, no tags`);
}

const work = mkdtempSync(path.join(tmpdir(), "voice-clips-")); // never inside public/
try {
  for (const [id, files] of [...found].sort()) {
    try { make(id, files, path.join(work, `${id}.mp3`)); } catch (e) { failed.push(`${id}: ${e.message}`); }
  }
} finally { rmSync(work, { recursive: true, force: true }); }

const ready = Object.keys(JSON.parse(readFileSync(jsonFile, "utf8")));
const missing = Object.keys(CLIPS).filter((id) => !ready.includes(id));
console.log(missing.length ? `\nStill showing "Audio coming": ${missing.join(", ")}` : "\nAll clips are ready.");
if (failed.length) die(`${failed.length} not made (any earlier version is unchanged):\n${failed.join("\n")}`);
