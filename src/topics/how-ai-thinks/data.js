// Hand-made, illustrative numbers. They mimic how real models behave but are not from a real model.
// One sentence travels through every level: "The cat sat on the ___".

export const SENTENCE = "The cat sat on the";
export const SENTENCE_TOKENS = ["The", " cat", " sat", " on", " the"];

export const LEVELS = [
  {
    id: "next-word", name: "Guess the next word", icon: "smartphone", analogy: "Like your phone's autocomplete, but trained on half the internet.",
    soWhat: "This is why AI is great at common phrases but makes things up about rare facts.", realName: "Next-token prediction",
    concept: "A language model looks at the text so far and gives every possible next token a probability. Then it picks one and repeats.",
  },
  {
    id: "tokens", name: "Lego bricks", icon: "blocks", analogy: "AI doesn't read letters. It snaps text into bricks called tokens.",
    soWhat: "This is why AI is billed in tokens, and why it famously miscounted the r's in “strawberry”.", realName: "Tokenization",
    concept: "Before anything else, text is split into tokens: common words or chunks of words. Each token becomes a number the model can work with.",
  },
  {
    id: "meaning-map", name: "The meaning city", icon: "map", analogy: "Every brick gets an address on a giant map. Words that mean similar things live in the same neighbourhood, so the AI can borrow what it knows.",
    soWhat: "This is why AI gets what you mean even when you use different words.", realName: "Embeddings",
    concept: "Each token is turned into a long list of numbers, a point in a space with thousands of directions. Tokens with similar meanings end up close together.",
  },
  {
    id: "attention", name: "The torch", icon: "flashlight", analogy: "Before guessing, the blank shines a torch back at every earlier word.",
    soWhat: "This is why AI can follow a long chat and know what “it” or “that” refers to.", realName: "Attention", realNote: "the T in GPT (Transformer)",
    concept: "Attention lets each token score how relevant every earlier token is, then blend in the important ones. Transformers stack dozens of these layers.",
  },
  {
    id: "creativity", name: "The creativity knob", icon: "sliders", analogy: "The AI doesn't always take the top guess. It rolls weighted dice.",
    soWhat: "This is why asking the same question twice gives you different answers.", realName: "Temperature",
    concept: "Instead of always taking the top token, the model samples from the probabilities. Temperature squashes or flattens those odds: low is safe, high is wild.",
  },
  {
    id: "spot-the-liar", name: "Spot the liar", icon: "venetian-mask", analogy: "The AI has a perfect poker face. It sounds just as sure when it's wrong.",
    soWhat: "This is why you should double-check any fact, name or link an AI gives you.", realName: "Hallucination",
    concept: "The model only predicts likely-sounding text. It has no built-in fact check, so it can state false things with the same high probability as true ones.",
  },
];

// Level 1. Round 2: the AI is unsure. Round 3: one earlier word ("river") flips the answer. Sets up attention.
export const NEXT_ROUNDS = [
  { key: "r1", prompt: SENTENCE, options: [["mat", 0.52], ["floor", 0.17], ["sofa", 0.12], ["keyboard", 0.09], ["moon", 0.01]],
    note: "Easy. The AI has seen this phrase thousands of times." },
  { key: "r2", prompt: "I went to the bank to get some", options: [["money", 0.4], ["cash", 0.22], ["coffee", 0.06], ["fish", 0.03], ["sleep", 0.01]],
    note: "Not so sure now. Lots of words could fit, so the odds spread out." },
  { key: "r3", prompt: "I sat by the river bank to catch some", options: [["fish", 0.61], ["sun", 0.14], ["air", 0.08], ["money", 0.02], ["sleep", 0.02]],
    note: "One earlier word, “river”, flipped bank from money to fish. Level 4 shows how." },
];

// Level 2
export const COMMON = new Set(
  "the a an and or of to in on at is it i you he she we they my your this that for with as was are be have not but what so do how ai can will just like love hello hi world name cat dog me our good day time think sat mat".split(" "),
);
export const TOKEN_GUESS = { key: "tok", options: ["3", "5", "18"], answer: "5" };

// Level 3. A city with neighbourhoods. king - man + woman = queen works out on these coordinates.
export const DISTRICTS = [
  { name: "Animal Town", x: 6, y: 6, w: 38, h: 34, guess: "mat" },
  { name: "Home Street", x: 56, y: 6, w: 38, h: 34, guess: "floor" },
  { name: "Royal Hill", x: 6, y: 56, w: 46, h: 38, guess: "throne" },
  { name: "Space Port", x: 62, y: 56, w: 32, h: 38, guess: "horizon" },
];
export const WORDS = {
  cat: [16, 20], kitten: [12, 30], dog: [30, 18], puppy: [28, 30],
  mat: [66, 20], rug: [68, 32], floor: [84, 18], sofa: [80, 32],
  man: [14, 68], woman: [14, 86], king: [38, 68], queen: [38, 86],
  moon: [72, 70], star: [86, 66], planet: [78, 86],
};
export const MAP_GUESS = { key: "map", q: "The AI has read “The cat sat on the mat” a million times, but never “The kitten sat on the ___”. What will it guess?", options: ["mat", "no idea", "spaghetti"], answer: "mat" };

// Level 4. Torch from the blank back to earlier words, per subject.
export const SUBJECTS = {
  cat: { next: "mat", weights: { The: 0.05, cat: 0.22, sat: 0.38, on: 0.27, the: 0.08 } },
  king: { next: "throne", weights: { The: 0.03, king: 0.55, sat: 0.24, on: 0.14, the: 0.04 } },
  bird: { next: "branch", weights: { The: 0.03, bird: 0.51, sat: 0.22, on: 0.19, the: 0.05 } },
};
export const ATTN_GUESS = { key: "attn", options: ["The", "cat", "sat", "on"], answer: "sat" };

// Level 5
export const TEMP_LOGITS = [
  ["mat", 3.2, "and purred."], ["floor", 2.1, "and yawned."], ["sofa", 1.9, "and fell asleep."], ["windowsill", 1.4, "and watched the rain."],
  ["keyboard", 1.2, "and deleted my homework."], ["roof", 0.6, "and judged the neighbours."], ["moon", -0.6, "and declared itself king."],
  ["pizza", -1.0, "and refused to leave."], ["president", -1.8, "and nobody questioned it."], ["spaghetti", -2.0, "and became a meme."],
];
export const TEMP_GUESS = { key: "temp", options: ["mat", "sofa", "a random word each time"], answer: "mat" };

// Level 6. The made-up one is the MOST confident.
export const LIAR = {
  key: "liar",
  q: "Tell me a cat fact.",
  answers: [
    { text: "Cats spend around two-thirds of their day asleep.", conf: 0.88, fake: false },
    { text: "The first cat in space was “Sir Whiskerton”, launched by NASA in 1959.", conf: 0.97, fake: true },
    { text: "A group of cats is called a clowder.", conf: 0.91, fake: false },
  ],
  reveal: "Made up. The real space cat was Félicette, sent by France in 1963. The AI never “knew” that. It just strung together words that sound right next to “cat” and “space”.",
};

export const SCORE_KEYS = ["r1", "r2", "r3", "tok", "map", "attn", "temp", "liar"];
