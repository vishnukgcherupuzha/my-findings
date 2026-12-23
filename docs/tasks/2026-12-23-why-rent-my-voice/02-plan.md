# Finding #007: Why Am I Renting My Own Voice? Plan and copy
Status: approved by Vishnu 23 Dec 2026 ("okay to all"): plan, copy, instant clone, ZONOS3 for Malayalam, accent confession, new "same" line.

## Build
- `src/topics/why-rent-my-voice/`: `index.jsx` (page), `scenes.jsx`, `VoiceClip.jsx` (player), `transcripts.js` (every clip's words, editable), `prices.js` (all prices + "Checked December 2026"), `clips.json` (made by the script), `styles.css`. Reuses the `.think` styles, tokens, icons and TopicOutro. No quiz, score, progress or saved state.
- `scripts/prep-voice-clips.mjs`: takes the MP3s Vishnu supplies, matches loudness, strips metadata, writes `public/findings/007/*.mp3` and the real waveform + length to `clips.json`. A clip missing from `clips.json` shows "audio coming".
- Colours: rented = amber #E8B04B, home = lime #CBF53D. Names are always written too, so colour is never the only clue.
- Player: real button, nothing autoplays, starting one stops the other, file requested only on play, captions while playing, "Read the words" always available, label "AI version of my voice".
- Scene 3: the picture stays put while four short steps scroll past. Scene 4 reuses it inside a Mac outline. Reduced motion or no JS: steps are still pictures in order.
- Register: `src/topics/index.js` + `[topic].astro` (findings list, sitemap, RSS, llms.txt and share image follow from that). Play next limited to #006 and #005 on this page.
- #006: one line on the ElevenLabs card.
- Checks: unit test for clips/prices, lint, typecheck, build, browser test at 390 and 1280 (keyboard, one clip at a time, no audio request before play, reduced motion, missing clip).

## Copy
### 0 Opening
Finding #007 · A short story with sound
# Why am I renting my own voice?
Two AI copies of my voice tell this story. One is rented. One lives on my Mac. Press play, or just read. It works either way.
### 1 The bill [clip: rented-hello]
Receipt: VOICE RENTAL / One voice. Mine. / Monthly. / See you next month!
I use ElevenLabs to make voiceovers that sound like me. It's good at it. Then I looked at the bill and had a silly thought.
Why am I renting my own voice?
### 2 Meet the two voices [clips: rented-same, home-same]
Same sentence, two voices. Both are AI copies of me. No trick and no test. Just listen.
The rented voice: made by ElevenLabs, on its computers.
The home voice: made on my Mac.
### 3a It hears me
First, a short recording of me talking.
### 3b It picks up how I sound
Not what I say. How I say it: my tone, rhythm, accent and pronunciation.
### 3c I type something new
A sentence I've never said out loud.
Typed on screen: Penguins would make terrible postmen.
### 3d Out comes "me" [clip: rented-how]
New sound, shaped by those same traits.
### 3e The surprise
It never trained on me.
Picture a mimicry artist who has practised for years. He hears you for a minute, then does you. You didn't teach him to speak.
An instant clone is like that. The AI already knows how to talk. My recording guides it, every time.
### 3f Side note: the other kind
A professional clone does train. ElevenLabs fine-tunes its model on your voice. It asks for at least 30 minutes of audio, and training usually takes 3 to 6 hours.
ElevenLabs keeps its models private, so this shows what its guides say, not what's inside.
### 4 So I tried it at home [clip: home-hello]
Same idea, but it all happens inside my Mac. Qwen3-TTS, an open model, copies a voice from a short sample. No training needed.
1 Speech becomes codes. 2 It predicts the next codes in my voice. 3 Codes become sound.
Confession: my British accent is borrowed. A free AI voice supplied it, then my Mac made it sound like me.
### 5 The Malayalam problem [clip: home-malayalam]
Qwen3-TTS speaks 10 languages. Malayalam isn't one of them. Awkward.
So a second open model, ZONOS3-Mini, got the job. It needed just 20 seconds of me, and this time the accent is all mine.
### 6 AI checking AI [no clip]
The home voice sometimes fluffs a line. So other AI models listen to each English take.
Are the words right? Is the accent right? Is it still the same voice?
If one says no, it tries again. Nobody sighs.
### 7 The honest bill [no clip]
ElevenLabs, a month: Starter $6, 30,000 credits. Creator $22, 121,000 credits. About 1,000 credits a minute. Checked December 2026.
Home: $0 a month. About 21 GB of disk. A good computer. Setup time.
Home gives me unlimited retakes, and my voice stays on my Mac.
Pay if you have no capable computer, no patience, or want it easy.
### 8 The last word [clip: home-end]
So, rent or own? Both are fair. Just know what you're paying for.
One rule: only clone your own voice, or get clear permission first.
### Line on #006
I later tried this at home: Why am I renting my own voice?

## Sources (all opened 23 Dec 2026)
- ElevenLabs, how cloning works: https://elevenlabs.io/docs/eleven-api/concepts/voice-cloning
- ElevenLabs, professional cloning (30 minutes, 3 to 6 hours): https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning/professional-voice-cloning (added)
- ElevenLabs pricing: https://elevenlabs.io/pricing
- Qwen3-TTS paper: https://arxiv.org/abs/2601.15621
- Qwen3-TTS language list: https://github.com/QwenLM/Qwen3-TTS (added)
- ZONOS3-Mini: https://github.com/Zyphra/ZONOS3-Mini
- ZONOS3-Mini language list, includes Malayalam: https://huggingface.co/Zyphra/ZONOS3-Mini (added; the GitHub page doesn't name it)
