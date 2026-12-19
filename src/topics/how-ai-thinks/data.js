// Hand-made, illustrative numbers. They mimic real model behaviour but are not from a real model.

export const LEVELS = [
  { id: "next", name: "Guess the next word", lesson: "An AI is a next-word guesser. That's the whole trick, repeated very fast." },
  { id: "tokens", name: "Words become tokens", lesson: "AI doesn't read letters. It reads chunks called tokens, which is why spelling puzzles trip it up." },
  { id: "map", name: "Meaning is a map", lesson: "Every token becomes a point in space. Similar meanings sit close, and directions carry meaning." },
  { id: "attention", name: "The attention spotlight", lesson: "Each word looks back at the others to decide what it means. One word can flip the whole picture." },
  { id: "temp", name: "The creativity knob", lesson: "AI doesn't always pick the top word. Temperature decides how adventurous it gets." },
  { id: "halluc", name: "Spot the made-up answer", lesson: "AI predicts what sounds right, not what is true. Confidence is not evidence." },
];

export const NEXT_ROUNDS = [
  { prompt: "The cat sat on the", options: [["mat", 0.52], ["floor", 0.17], ["sofa", 0.12], ["keyboard", 0.09], ["moon", 0.01]] },
  { prompt: "I'd like a cup of", options: [["coffee", 0.41], ["tea", 0.38], ["water", 0.08], ["sugar", 0.03], ["socks", 0.001]] },
  { prompt: "Twinkle twinkle little", options: [["star", 0.94], ["bat", 0.02], ["light", 0.01], ["one", 0.01], ["potato", 0.0005]] },
];

// Common whole-word tokens. Anything else gets chopped into pieces.
export const COMMON = new Set(
  "the a an and or of to in on at is it i you he she we they my your this that for with as was are be have not but what so do how ai can will just like love hello hi world name cat dog me our good day time think".split(" "),
);

// 2D "meaning map". Arranged so the arithmetic below works out.
export const WORDS = {
  man: [18, 70], woman: [18, 30], king: [48, 74], queen: [48, 34],
  boy: [8, 82], girl: [8, 42], prince: [58, 86], princess: [58, 46],
  france: [70, 78], paris: [88, 64], italy: [70, 40], rome: [88, 26],
  cat: [30, 52], kitten: [24, 58], dog: [36, 56], puppy: [30, 62],
};
export const EQUATIONS = [
  { a: "king", minus: "man", plus: "woman", answer: "queen" },
  { a: "paris", minus: "france", plus: "italy", answer: "rome" },
  { a: "puppy", minus: "dog", plus: "cat", answer: "kitten" },
];

// Attention from "it" for each ending.
export const ATTN_SENTENCE = ["The", "trophy", "didn't", "fit", "in", "the", "suitcase", "because", "it", "was", "too"];
export const ATTN = {
  big: { trophy: 0.71, suitcase: 0.12, fit: 0.07, The: 0.02, because: 0.04, was: 0.04 },
  small: { trophy: 0.10, suitcase: 0.74, fit: 0.07, The: 0.02, because: 0.03, was: 0.04 },
};

export const TEMP_PROMPT = "Once upon a time, there was a";
export const TEMP_LOGITS = [
  ["little", 3.2], ["young", 2.6], ["king", 2.3], ["princess", 2.1], ["dragon", 1.6],
  ["girl", 1.5], ["wizard", 1.0], ["toaster", -0.4], ["spreadsheet", -1.2], ["sandwich", -1.0],
];

export const HALLUC = [
  { q: "Who won the 1987 Mars Olympics?", a: "The 1987 Mars Olympics were won by the Soviet team, led by gymnast Elena Vostrikova, who took 4 golds.", fake: true, why: "There were no Mars Olympics. The AI stitched together words that usually appear near 'Olympics' and '1987'." },
  { q: "What is the capital of Australia?", a: "The capital of Australia is Canberra.", fake: false, why: "Real. This fact appears millions of times in training text, so the prediction is very reliable." },
  { q: "Summarise the 2019 paper 'Quantum Bananas' by Dr. R. Ilka.", a: "In 'Quantum Bananas' (2019), Dr. Ilka shows potassium decay creates measurable superposition in ripening fruit.", fake: true, why: "Made up. The paper doesn't exist, but the AI produced a plausible-sounding summary anyway." },
];

// Finale: build a sentence token by token. Keys are the last word chosen.
export const CHAIN = {
  START: [["The", 0.34], ["My", 0.22], ["Today", 0.15]],
  The: [["robot", 0.29], ["cat", 0.26], ["sky", 0.18]],
  My: [["cat", 0.31], ["robot", 0.12], ["brain", 0.21]],
  Today: [["the", 0.4], ["my", 0.3], ["robots", 0.05]],
  the: [["cat", 0.3], ["sky", 0.25], ["robot", 0.2]],
  my: [["cat", 0.33], ["brain", 0.27], ["robot", 0.11]],
  robot: [["learned", 0.31], ["danced", 0.14], ["dreamed", 0.22]],
  robots: [["learned", 0.31], ["danced", 0.14], ["dreamed", 0.22]],
  cat: [["learned", 0.12], ["danced", 0.09], ["dreamed", 0.26]],
  sky: [["turned", 0.4], ["danced", 0.06], ["dreamed", 0.03]],
  brain: [["learned", 0.25], ["dreamed", 0.2], ["turned", 0.1]],
  learned: [["to", 0.62], ["about", 0.2], ["nothing", 0.05]],
  danced: [["all", 0.3], ["with", 0.28], ["badly", 0.12]],
  dreamed: [["of", 0.5], ["about", 0.3], ["in", 0.1]],
  turned: [["pink", 0.3], ["into", 0.25], ["green", 0.1]],
  to: [["dance.", 0.2], ["think.", 0.25], ["fly.", 0.15]],
  about: [["tokens.", 0.1], ["love.", 0.3], ["pizza.", 0.12]],
  nothing: [["today.", 0.5], ["at all.", 0.3], ["new.", 0.1]],
  all: [["night.", 0.6], ["day.", 0.3], ["alone.", 0.05]],
  with: [["joy.", 0.3], ["a cat.", 0.2], ["the moon.", 0.1]],
  badly: [["again.", 0.4], ["but happily.", 0.2], ["forever.", 0.05]],
  of: [["electric sheep.", 0.3], ["pizza.", 0.2], ["the sea.", 0.15]],
  in: [["colour.", 0.4], ["tokens.", 0.1], ["silence.", 0.15]],
  pink: [["again.", 0.3], ["slowly.", 0.25], ["forever.", 0.1]],
  into: [["music.", 0.2], ["a cat.", 0.1], ["code.", 0.15]],
  green: [["again.", 0.3], ["slowly.", 0.25], ["forever.", 0.1]],
};
