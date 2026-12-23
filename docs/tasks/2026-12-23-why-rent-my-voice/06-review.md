# Finding #007: review
Uncommitted diff on `topic/why-rent-my-voice`, reviewed 23 Dec 2026. **Result after fix round 1: no blocking findings remain.** First pass: 1 blocking (B1), now fixed.
"Proved" = I ran it. "Read" = from the code only. The full test suites were not run here (stage 5 does that).

## BLOCKING
**B1. The clip script rejects some good recordings, then skips the rest.** `scripts/prep-voice-clips.mjs:58, 67, 80`
Proved on 30 ordinary spoken clips (macOS voices reading the real scripts). All 30 came out 0.35 to 1.12 LU too quiet, and one (`home-same`) stopped with "came out at -17.12 LUFS instead of -16". The likely cause is loudnorm dropping its linear mode when the -1.5 dBTP limit leaves no room.
Scenario: Vishnu supplies 7 good MP3s, one lands at -17.1, and that clip and every later one are not made. He has no setting to change. The two clips compared in scene 2 can also differ in loudness by up to about 1 LU.
Fix: after the first encode, correct the gain by the measured miss, with a limiter for peaks, and encode again before the check. Carry on with the other clips, list the failures at the end and exit 1.

## MINOR
**M1. A failed check can leave a temp MP3 in `public/`.** `prep-voice-clips.mjs:63, 22-26`. Read. `measure(tmp)` calls `die()`, which exits before the `catch` can delete `.<id>.tmp.mp3`. Scenario: ffmpeg fails while re-measuring; the file stays, could be published, and the unit test fails on it. Fix: throw inside `measure`, or make temp files in `os.tmpdir()`.

**M2. Two voices can play at once through media keys.** `VoiceClip.jsx:45, 50-51`. Read. Only the button stops the other clip. Scenario: a paused clip is resumed by a headset or system control while another plays. Fix: stop the other clip and set `current` inside `onplay`.

**M3. Player buttons share names.** `VoiceClip.jsx:61`. Read. Once audio exists, a screen reader's button list shows "Play the rented voice" 3 times and "Play the home voice" 4 times. This follows the design. Fix: add `aria-describedby` pointing to the scene heading.

**M4. Captions move the page while playing.** `VoiceClip.jsx:70`, `styles.css:54`. Read. The caption is added on play and removed at the end, and space is kept for 2 lines only. Scenario: on a phone, long lines in `home-hello` may need 3 lines, so the text below jumps. Fix: keep the space once a clip is ready, sized for its longest sentence.

**M5. The pinned picture can hide keyboard focus on narrow screens.** `styles.css:88, 104-108`. Read. Scenario: below 860px (or zoomed in), Shift+Tab back to "Read the words" in step 3d can put it under the pinned picture. Fix: `scroll-margin-top` of about `calc(40svh + 110px)` on that clip's controls.

**M6. Play does nothing without JavaScript.** `VoiceClip.jsx:60-64`. Read. Once clips exist, the server HTML has a dead button. Words and pictures still work. Fix: hide the button under `@media (scripting: none)`.

**M7. Scene labels differ from the design.** `scenes.jsx:12`. "1 / 8" instead of "1 · The bill". The title is just below, so this is fine if Vishnu likes it.

## Checked, no finding
- **Player:** audio pauses on unmount, animation frames are cancelled, pressing pause while loading is handled, a failed load can be retried, and nothing is requested before a press (all read).
- **Stories:** observers and timers are cleaned up. Proved: all four finish at 320x256, 320x568, 390x844, 844x390 and 1280x800, with no sideways scroll.
- **CSS:** every rule is under `.voice`; keyframes are prefixed `rv-`. No `.think` rule changed. The share cards look right.
- **Weight (gzip):** page HTML 21 KB, page script 8 KB, `clips.json` small. The new styles are about 4.6 KB and load on every finding, because all findings share one stylesheet (existing pattern).
- **Copy:** matches the approved text and design, with no added claims. Prices come from `prices.js`. The 7 source links match the plan; I did not reopen them.
- **Script:** no shell is used and paths are absolute. Proved: spaces in folder names work, title, artist and comment tags are removed, and junk or silent files stop with a clear message. The encoder's name (LAME) stays inside the audio data; it is not personal.
- **Page template:** Article data, Play next (#006, #005) and the #006 link are correct. No secrets or injection risks.

## Recheck after fix round 1 (23 Dec 2026)
Only the fixes were checked. "Proved" = run in a scratch copy or in Chromium with made-up clips. The real clips and the suites are the tester's.

| Item | Result |
|---|---|
| B1 / F3 | **Fixed, proved.** Four hard cases (the voice that failed before, very quiet, 30 dB too loud, near-silence with a click) landed at -16.01 to -16.09 LUFS, peaks under -1 dBTP. A junk file and a duplicate were listed at the end with exit 1, and the others were still made. A rerun gave the same `clips.json` |
| M1 | **Fixed, proved.** Temp files are in the system temp folder and were removed after a run with failures |
| M2 | **Fixed.** Stop-the-other now sits in `onplay` (media-key resume read only). Proved: a clip that fails while another plays, its retry, and switching back each leave one Pause button |
| M3 | **Fixed, read.** Buttons are described by their scene heading |
| M4 | **Fixed, read.** The longest sentence sets the caption height |
| M5 / F1 | **Fixed, proved** at 390x844 and 390x560 tabbing forwards; the new spec covers Shift+Tab. It is CSS only, so nothing listens to scrolling or touch. A mouse press did not move the page |
| M6 | **Fixed, read** |
| F2 | **Fixed, read.** The step is now counted from all steps above the line, so jumps are handled |
| M7 | Unchanged: Vishnu's choice |

New, both MINOR and optional:
- **N1.** `styles.css:110`: the focus margin still applies when the picture is hidden (screens under 560px high, reduced motion). Proved at 320x256, like 400% zoom: the focused play button is cut off by 11px at the bottom. Fix: set it to 0 in the block at line 261.
- **N2.** `prep-voice-clips.mjs:14`: the peak limit is now -1 dBTP; the design says -1.5. This is a normal limit for MP3. Update the design or accept.

## Gate
Review passes: **no blocking finding remains.** Next: the tester's rerun must pass, then Vishnu must say "yes, commit and push".
