# Test report: /why-rent-my-voice (Finding #007)
## Recheck after fix round 1, with the six real clips (23 Dec 2026)
**Result: PASS.** F1, F2, F3 and M1 to M6 are fixed. No new failures; three things to look at below. Built and tested in scratch copies with the same source and clips as the working tree.

| Check | Result |
|---|---|
| Lint, build, unit file | Pass, with `clips.json` empty and with the six clips |
| Browser spec | Pass 64/64 with no clips and 64/64 with the real clips (Chromium at desktop and mobile, Firefox, WebKit; the last two through a scratch config, the repo runs Chromium only) |
| F1 / M5 hidden focus | Fixed: new spec test, all browsers |
| F2 stale picture | Fixed: new jump test, all browsers |
| F3 / B1 loudness | Fixed: the same 16 macOS-voice clips now all pass, -16.00 to -16.09 LUFS. A junk file no longer stops the good ones; it is listed and the script exits 1 |
| M1 temp files | Fixed: made outside the repo, none left after a failure |
| M2 media keys | Fixed: tested by calling play on the audio directly, not with a real key |
| M3 repeated names | Fixed: play, Replay and "Read the words" each carry their scene heading as a description |
| M4 page moving | Fixed: page height did not change on play for five clips, 3 browsers, 390 and 1280 |
| M6 no JS | Fixed: no play button shown |

### The six clips
Loudness and peak are the script's own readings. Tags left: none on any clip.

| Clip | LUFS | True peak | Source | Result |
|---|---|---|---|---|
| rented-hello | -16.06 | -1.50 dBTP | 7.04 s | 7.08 s |
| rented-same | -16.04 | -1.62 | 4.96 s | 4.99 s |
| home-same | -16.05 | -1.91 | 4.36 s | 4.39 s |
| rented-how | -16.02 | -1.53 | 9.84 s | 9.87 s |
| home-hello | -16.02 | -1.86 | 8.99 s | 9.04 s |
| home-end | -16.04 | -1.85 | 8.63 s | 8.67 s |

The extra 0.03 to 0.05 s is consistent with MP3 padding. A second meter (ffmpeg ebur128) reads -15.8 to -15.9, except home-same at -15.2.

On the page (Chromium, WebKit, Firefox at 390 and 1280): waveforms match `clips.json`, five clips play (home-same was not pressed in this pass; the spec presses it with a test tone), one at a time, captions show, nothing downloads before a press, and Malayalam says "Audio coming" with no button.

### To look at
1. **Empty space in the player before play, at 390: yes, it looks awkward.** 77px between the play button and "Read the words" on scenes 1, 2 and 8, and 106px on 3d and 4 (room for three caption lines). It reads as something missing. While playing it looks right. It is the cost of the M4 fix. One option: show the first sentence dimmed there before play. Also visible at 1280.
2. **Captions probably run a little early**, by up to about 0.7 s. This compares the estimated change times with pauses in the audio; nobody listened.
3. **The length is rounded down:** 4.99 s shows as 0:04.

### Not checked in the recheck
How the clips sound, and whether the spoken words match the transcripts (audio was muted, and no speech model was on this Mac). Real phones and a real screen reader.

The working tree now holds the six MP3s and a filled `clips.json`, identical to this test's own output. They were put there at the user's request. No test assumes `clips.json` is empty.
Screenshots: `/private/tmp/claude-501/s/220363344361/scratchpad/test/real/` (temporary).

---
# First run (before the fixes)
23 Dec 2026, Node 24. **Result: FAIL, back to stage 4** for F1 and F2 (both in scene 3) and F3 (clip script). All else checked passed.

## Findings
**F1. Keyboard focus is hidden behind the sticky picture (phone-width layout, under 860px). Fix.**
With clips ready, at 390x844, Shift+Tab to the "rented-how" play button puts it at y 334, fully behind the picture (72 to 434). "Read the words" is mostly covered; tabbing forwards, the play button is mostly covered too. Same in Chromium, WebKit and Firefox. Fine at 1280. The design asks for visible focus. Not visible today because no clip has a button yet, except for "Read the words". The spec does not cover it.

**F2. The scene 3 picture can be stale after a jump back. Fix, minor.**
`useScrollStep` only changes when a step crosses the 60% line, and nothing resets it above step 1. At 390x844, jump from step 3 to 184px above the scene's start: "It hears me" is on screen, but the picture still shows the typed penguin sentence 2.5 s later. All three browsers at 390; also 1440x900 (picture 62% visible). Ordinary wheel scrolling was right both ways; this needs a jump past step 1.

**F3. `prep-voice-clips.mjs` can reject a normal recording. Fix or accept.**
It targets -16 LUFS and stops if the result is more than 1 off. Peaky speech lands low: of 16 clips made with macOS voices, one came out at -17.16 and stopped the run; another clip reached -17.00, right on the limit. There is no way past it except changing the recording.

**Notes, not failures**
- Screen readers hear "Play the home voice" on four buttons and "Play the rented voice" on three; "Read the words" and "Replay" repeat too. Headings and regions separate them. This follows the design's wording.
- Scene labels read "1 / 8", not the design's "1 · The bill". "How cloning works" is a heading that is not in the approved copy.

## Results
| Check | Result |
|---|---|
| Lint, build | Pass (lint tail showed warnings in other files; not compared with main) |
| Unit file, new spec | Pass: 4/4, 24/24 |
| Approved copy | Pass. Compared sentence by sentence with the no-JS page; differences are only layout: capitals, list numbers and receipt separators drawn by CSS, curly quotes, plan labels ("Typed on screen:") left out |
| Layout | Pass: no sideways scroll, all stories finish, no control under 44px, in 3 browsers at 8 sizes from 320x640 to 1280x900 |
| Keyboard | **Fail: F1.** Otherwise every control is reached |
| Screen-reader names, heading order | Pass from the accessibility tree (see note) |
| Contrast | Pass for HTML text on solid backgrounds, light and dark; SVG text not measured. Only miss is the site's existing wordmark "o" |
| Reduced motion | Pass: no animation ran inside the story while scrolling; stills shown |
| No JS | Pass: all copy and four finished pictures (they finish drawing a moment after load) |
| Scene 3 fast and back scrolling | **Fail: F2** |
| Player, with real MP3s in a scratch build under `wrangler dev` | Pass in 3 browsers at 390 and 1280: no request before a press, one voice at a time, pause and resume, double press, Malayalam without words |
| Play next | Pass: #006, #005 only |
| Sitemap, RSS, llms.txt, findings list, Article data, 1200x630 share image | Pass |
| #006 line | Pass: right words, on the ElevenLabs card, same tab, link works |
| Clip script | Works on mp3, wav, m4a: mono 44.1 kHz 96k, no tags, merge and rerun stable, clear errors for missing, empty, silent, junk and duplicate files. **F3** |

## Not checked
- Vishnu's real recordings, the Malayalam line, or how anything sounds (audio was muted in the player checks).
- A real iPhone, Safari or Android phone, or a real screen reader. WebKit was Playwright's build; walking the keyboard there used Alt+Tab.
- Typecheck, the full unit run and other pages' screenshots (typecheck and unit are the coder's result). Whether the source links open or still support the facts. The live site.

## Left behind
No source, baseline or audio changes in the repo. `dist/` was rebuilt. Test servers stopped. Evidence: `/private/tmp/claude-501/s/220363344361/scratchpad/test/shots` (temporary).
