// Approximate global shares. For fun: traits are treated as independent, which they are not always.
export const WORLD = 8.1e9;

export const REGIONS = [
  { label: "Anywhere on Earth", pop: 8.1e9 },
  { label: "India", pop: 1.44e9 },
  { label: "Kerala", pop: 3.6e7 },
  { label: "United Kingdom", pop: 6.9e7 },
  { label: "United States", pop: 3.4e8 },
  { label: "Gulf (GCC)", pop: 6.0e7 },
  { label: "Europe", pop: 7.4e8 },
];

// p can be a number or a function of previous answers (by question id -> option label)
export const QUESTIONS = [
  { id: "sex", q: "Sex", options: [{ label: "Male", p: 0.504 }, { label: "Female", p: 0.496 }] },
  {
    id: "age", q: "Age group", options: [
      { label: "Under 15", p: 0.25 }, { label: "15-24", p: 0.15 }, { label: "25-34", p: 0.15 }, { label: "35-44", p: 0.135 },
      { label: "45-54", p: 0.115 }, { label: "55-64", p: 0.095 }, { label: "65+", p: 0.105 },
    ],
  },
  {
    id: "blood", q: "Blood type", short: "Blood", options: [
      { label: "O+", p: 0.38 }, { label: "A+", p: 0.27 }, { label: "B+", p: 0.22 }, { label: "AB+", p: 0.06 },
      { label: "O-", p: 0.03 }, { label: "A-", p: 0.02 }, { label: "B-", p: 0.01 }, { label: "AB-", p: 0.005 },
    ],
  },
  { id: "hand", q: "Which hand do you write with?", short: "Hand", options: [{ label: "Right", p: 0.89 }, { label: "Left", p: 0.1 }, { label: "Both (ambidextrous)", p: 0.01 }] },
  {
    id: "eyes", q: "Eye colour", short: "Eyes", options: [
      { label: "Brown", p: 0.7 }, { label: "Blue", p: 0.09 }, { label: "Hazel", p: 0.05 }, { label: "Amber", p: 0.05 },
      { label: "Green", p: 0.02 }, { label: "Grey", p: 0.01 }, { label: "Two different colours", p: 0.002 },
    ],
  },
  {
    id: "hair", q: "Natural hair colour", short: "Hair", options: [
      { label: "Black", p: 0.6 }, { label: "Brown", p: 0.3 }, { label: "Blonde", p: 0.03 }, { label: "Red", p: 0.015 },
    ],
  },
  { id: "bday", q: "Birthday", short: "Birthday", options: [{ label: "Any normal date", p: 1 / 365.25 }, { label: "29 February", p: 1 / 1461 }] },
  { id: "twin", q: "Are you a twin?", short: "Twin", options: [{ label: "Yes", p: 0.024 }, { label: "No", p: 0.976 }] },
  {
    id: "colour", q: "Colour blind?", short: "Colour blind", options: [
      { label: "Yes", p: (a) => (a.sex === "Male" ? 0.08 : a.sex === "Female" ? 0.005 : 0.043) },
      { label: "No", p: (a) => (a.sex === "Male" ? 0.92 : a.sex === "Female" ? 0.995 : 0.957) },
    ],
  },
  { id: "milk", q: "Can you drink milk with no trouble?", short: "Milk OK", options: [{ label: "Yes", p: 0.35 }, { label: "No, lactose intolerant", p: 0.65 }] },
  { id: "sneeze", q: "Do you sneeze when you look at bright sun?", short: "Sun sneeze", options: [{ label: "Yes", p: 0.25 }, { label: "No", p: 0.75 }] },
  { id: "coriander", q: "Does coriander taste like soap?", short: "Coriander = soap", options: [{ label: "Yes", p: 0.12 }, { label: "No", p: 0.88 }] },
  { id: "wisdom", q: "Born without a wisdom tooth (at least one)?", short: "Missing wisdom tooth", options: [{ label: "Yes", p: 0.22 }, { label: "No", p: 0.78 }] },
  { id: "langs", q: "Languages you speak", short: "Languages", options: [{ label: "One", p: 0.4 }, { label: "Two", p: 0.43 }, { label: "Three or more", p: 0.17 }] },
];

export const SOURCES =
  "UN World Population Prospects (population, age), blood bank donor data, handedness meta-analyses (~10% left), eye and hair colour surveys, twin birth rates, colour vision deficiency rates (8% men, 0.5% women), global lactase persistence (~35%), photic sneeze reflex studies, OR6A2 coriander gene studies, third molar agenesis meta-analyses (~22%), multilingualism estimates.";
