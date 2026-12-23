// The words of every clip on this page. The key is the clip id, and also the file name you give
// to scripts/prep-voice-clips.mjs (rented-hello.mp3 and so on).
// To change what "Read the words" and the captions show, edit `text`. Keep it the same as the recording.
// `starts` is when each sentence begins, in seconds. Update it with a new recording, or delete it and the captions guess.
export const CLIPS = {
  "rented-hello": { voice: "rented", lang: "en", starts: [0, 0.6, 4.76], text: "Hi. I sound like Vishnu, but I live on someone else's computer. He pays for every sentence I say." },
  "rented-same": { voice: "rented", lang: "en", starts: [0, 2.48], text: "Same words, same person. Different computer, different AI." },
  "home-same": { voice: "home", lang: "en", starts: [0, 2.3], text: "Same words, same person. Different computer, different AI." },
  "rented-how": { voice: "rented", lang: "en", starts: [0, 1.6, 3.76, 5.84], text: "Here's a secret. Nobody trained me on Vishnu. I already knew how to talk. I listened to him for a short while, and now I copy how he sounds." },
  "home-hello": { voice: "home", lang: "en", starts: [0, 2.24, 4.89], text: "And I'm the one who lives at home. Same trick, but I run on his Mac. He can ask me to repeat a line fifty times, and I never send a bill." },
  "home-end": { voice: "home", lang: "en", starts: [0, 2.03, 3.04, 6.2, 8.78], text: "So, should you stop paying? Maybe. If you like fixing things, bring your voice home. If you don't, renting is fine. Just know what you're paying for." },
};
