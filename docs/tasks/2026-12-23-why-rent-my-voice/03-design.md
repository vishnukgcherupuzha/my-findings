# Design: /why-rent-my-voice (Finding #007)
Read 02-plan.md first: its Copy section is FINAL and approved. Use it word for word (numerals and labels included). Do not add claims, numbers, jokes or quotes. If something needs words that are not there (button labels, aria text), keep them plain and minimal.
Never read, copy or use anything from ~/Movies. Never create stand-in audio in public/ or commit test tones.

## Files
- src/topics/index.js: new first entry. slug why-rent-my-voice; title "Why Am I Renting My Own Voice?"; summary "I paid ElevenLabs to sound like me. Then I found my Mac could do it. Hear both voices, and see how voice cloning really works."; date 2026-12-23; tags AI, Fun, Learn; a 24-colour preview using amber #E8B04B, lime #CBF53D, #9AAA88, #DFE5D3.
- src/pages/[topic].astro: import + literal `client:idle` line. MoreTopics gets limit 2 on this slug only (must yield #006 and #005). For this slug the JSON-LD type is Article (headline, description, url, datePublished, author, image), not WebApplication.
- src/topics/why-rent-my-voice/
  - transcripts.js: exports CLIPS keyed by id (rented-hello, rented-same, home-same, rented-how, home-hello, home-malayalam, home-end): { voice: "rented"|"home", lang: "en"|"ml", text }. Scripts below. home-malayalam text is "" until Vishnu writes it; header comment tells him how to edit.
  - prices.js: checked "December 2026", creditsPerMinute 1000, plans [{Starter,6,30000},{Creator,22,121000}], home {monthly 0, diskGB 21}. All prices on the page come from here.
  - clips.json: {} now; written by the script: { id: { seconds, peaks:[~48 values 0..1], v: short hash of the output file } }.
  - VoiceClip.jsx, scenes.jsx, index.jsx, styles.css.
- scripts/prep-voice-clips.mjs: `node scripts/prep-voice-clips.mjs <folder>`. For each known id with an <id>.mp3|wav|m4a in the folder: ffmpeg two-pass loudnorm to -16 LUFS / -1.5 dBTP, mono 44.1 kHz, MP3 ~96k, `-map_metadata -1 -map_chapters -1 -vn`, no ID3/encoder tag as far as ffmpeg allows (-write_id3v2 0, -id3v2_version 0, -write_xing 0 only if duration stays correct, -fflags +bitexact, -flags:a +bitexact). Writes public/findings/007/<id>.mp3, peaks and duration into clips.json (merge, sorted keys). Unknown files: warn. Use execFileSync with argument arrays. After writing, re-measure and print LUFS and any remaining tags. Fail loudly.
- src/topics/how-ai-edits-video/data.js + games.jsx: on the ElevenLabs card, the approved #006 line, with "Why am I renting my own voice?" linking to /why-rent-my-voice (same tab, not the external-link icon).
- tests/unit/why-rent-my-voice.test.js and tests/why-rent-my-voice.spec.js.

## Clip scripts
rented-hello: Hi. I sound like Vishnu, but I live on someone else's computer. He pays for every sentence I say.
rented-same / home-same: Same words, same person. Different computer, different AI.
rented-how: Here's a secret. Nobody trained me on Vishnu. I already knew how to talk. I listened to him for a short while, and now I copy how he sounds.
home-hello: And I'm the one who lives at home. Same trick, but I run on his Mac. He can ask me to repeat a line fifty times, and I never send a bill.
home-end: So, should you stop paying? Maybe. If you like fixing things, bring your voice home. If you don't, renting is fine. Just know what you're paying for.

## VoiceClip
- Ready = id in clips.json. Ready: a real <button> (min 48px, play/pause icon, aria-label "Play the rented voice" etc., aria-pressed not needed since the label changes), a waveform from the real peaks filling with progress, time. No <audio src> until the first press: create `new Audio()` on press with /findings/007/<id>.mp3?v=<v>. One module-level "current" stops any other clip. Pause on unmount. A play() failure shows "Couldn't play. Try again." in a role=status.
- Captions: while playing, show the current sentence large; sentence timing is estimated from its share of the characters over the duration. aria-hidden, since the words are available below.
- Always present, both states: chip "AI version of my voice", voice name (The rented voice / The home voice), and <details> "Read the words" with the transcript (lang="ml" where needed; hide when text is empty). 
- Not ready: flat waveform, "Audio coming" text, no button.
- home-malayalam with audio but no text must not break.
- Rented = amber, home = lime, as --v / --on-v custom properties. Check text contrast in light and dark themes: never amber or lime text on a light surface.

## Page
main.page.think.voice. Import ../how-ai-thinks/styles.css, own CSS scoped to .voice. No quiz, score, progress nav, chime, localStorage.
A story: roomy full-width scenes, one big visual each, large type (Fraunces used as on #005/#006 for the closing/punch lines). Not a stack of identical cards. Small scene label ("1 · The bill") above each h2. Correct heading order.
1. Receipt: paper strip with torn zigzag edge, slightly tilted, mono type, prints in (slides/clips down) once when seen.
2. Two large equal panels side by side at >=700px, stacked under it, each with its VoiceClip; amber | lime.
3. Largest scene. Desktop: sticky visual (left, about 55%) and steps 3a-3d scrolling on the right, each step ~70vh tall, IntersectionObserver sets the active step. Mobile: visual sticky under the site nav (~40vh), steps scroll beneath, never overlapping text. Visual (SVG/HTML, one stage that morphs): (a) a waveform labelled "My recording"; (b) it splits into four labelled strands: Tone, Rhythm, Accent, Pronunciation; (c) the sentence is typed in a text box while the strands wait beside it; (d) strands flow through the sentence and a new waveform emerges in amber, "New sound". rented-how goes with 3d. Then the surprise 3e as a big moment (mimicry artist: a simple original line drawing, recording -> performer -> voice, no real person), then 3f as a visibly quieter aside. No drawing of the model's insides: only a plain box marked "ElevenLabs' AI (private)".
4. The same stage component replayed inside a Mac outline (laptop frame), lime, steps: codes -> predicts next codes -> sound; a small crossed-out cloud with "Nothing sent out". Auto-advances once when seen, with a Replay button. Codes are drawn as small tiles, unlabelled numbers marked aria-hidden. Confession in a small tilted note.
5. "10 languages" as ten chips (Chinese, English, Japanese, Korean, German, French, Russian, Portuguese, Spanish, Italian) and an eleventh dashed "മലയാളം" chip that hops over to a ZONOS3-Mini card. home-malayalam clip.
6. One short loop-free animation: a take moves past three listeners (Words, Accent, Same voice); first take fails one, a retry passes all. Replay button. Text carries the meaning.
7. Two receipts side by side (stack on phones), equal size and dignity. Then two short lines: home gains / pay if. Build text from prices.js.
8. home-end clip, punch line, the rule, Sources list (the 7 links in the plan, target _blank rel noreferrer), then TopicOutro. Newsletter and Play next come from the page template.
Motion: only transform/opacity, plays once in view. prefers-reduced-motion: no movement; scene 3 shows each step with its own finished still, not sticky; scenes 4 and 6 show the finished state and hide Replay. No JS: SSR HTML must contain all copy and readable finished visuals (do not hide content waiting for JS).
No horizontal scroll at 320, 390, 1280. Touch targets >=44px. Visible focus.
Keep the code compact and in the style of the neighbouring topics; no new dependencies.

## Tests
Unit: every id in the transcripts has a voice; clips.json keys are known ids and each has its file on disk (and no mp3 on disk is missing from clips.json); prices render from config; approved word limits (<=60) if copy lives in data.
Browser at 390 and 1280: h1, eight scenes, no console errors, no horizontal overflow, all seven clips say "Audio coming" while clips.json is empty; Play next shows exactly #006 and #005; reduced motion shows everything; keyboard reaches controls. Player behaviour (no request before press, one at a time, captions, words) must be tested without leaving fake audio in the repo: e.g. route-stub the mp3 and a test-only way to inject clip metadata that never ships as page behaviour, or a component-level test. Say which you chose.
Use Node 24 (~/.nvm/versions/node/v24.24.0/bin on PATH) for all npm commands. Do not update other pages' screenshot baselines; report any that change.
