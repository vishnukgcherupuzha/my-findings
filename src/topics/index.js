import { lazy } from "react";

// Register every finding here. Newest first.
// To add a topic: create src/topics/<slug>/ with an index.jsx default export, then add an entry below.
export const TOPICS = [
  {
    slug: "your-rung-2036",
    title: "Where's Your Rung in 2036?",
    summary: "Pick your role and see where your coding job sits on the ladder in 10 years, what your day looks like, and what to learn next.",
    date: "2026-12-18",
    tags: ["AI", "Jobs", "Career"],
    preview: ["#9AAA88","#9AAA88","#CBF53D","#CBF53D","#7FB7A4","#E8B04B","#9AAA88","#CBF53D","#CBF53D","#7FB7A4","#7FB7A4","#E8B04B","#CBF53D","#CBF53D","#CBF53D","#7FB7A4","#7FB7A4","#E8B04B","#CBF53D","#7FB7A4","#7FB7A4","#7FB7A4","#E8B04B","#E8B04B"],
    component: lazy(() => import("./your-rung-2036/index.jsx")),
  },
  {
    slug: "ai-tools-cost",
    title: "What Does Your AI Stack Really Cost?",
    summary: "Pick the AI tools you pay for and see your monthly bill, your 5-year total and what else that money could buy.",
    date: "2026-12-18",
    tags: ["AI", "Money", "Calculator"],
    preview: ["#CBF53D","#CBF53D","#CBF53D","#9AAA88","#E8B04B","#7FB7A4","#CBF53D","#CBF53D","#9AAA88","#9AAA88","#E8B04B","#DFE5D3","#CBF53D","#9AAA88","#E8B04B","#E8B04B","#7FB7A4","#DFE5D3","#CBF53D","#DFE5D3","#E8B04B","#7FB7A4","#DFE5D3","#DFE5D3"],
    component: lazy(() => import("./ai-tools-cost/index.jsx")),
  },
  {
    slug: "how-rare-are-you",
    title: "How Rare Are You?",
    summary: "Pick your traits and watch 8.1 billion people shrink down to the few who are exactly like you.",
    date: "2026-12-18",
    tags: ["Fun", "Probability", "Quiz"],
    preview: ["#CBF53D","#9AAA88","#9AAA88","#DFE5D3","#9AAA88","#DFE5D3","#DFE5D3","#9AAA88","#DFE5D3","#DFE5D3","#DFE5D3","#9AAA88","#DFE5D3","#DFE5D3","#9AAA88","#DFE5D3","#DFE5D3","#DFE5D3","#DFE5D3","#9AAA88","#DFE5D3","#DFE5D3","#DFE5D3","#DFE5D3"],
    component: lazy(() => import("./how-rare-are-you/index.jsx")),
  },
  {
    slug: "ai-jobs",
    title: "Which Human Jobs Can AI Replace?",
    summary: "Heatmap of 270 occupations, unskilled to expert, scored by AI replacement probability.",
    date: "2026-12-18",
    tags: ["AI", "Jobs", "Economy"],
    preview: ["#d73027","#fc8d59","#d73027","#fee08b","#fc8d59","#91cf60","#d73027","#fee08b","#1a9850","#fc8d59","#91cf60","#1a9850","#fc8d59","#d73027","#fee08b","#91cf60","#d73027","#1a9850","#fee08b","#fc8d59","#1a9850","#91cf60","#d73027","#fee08b"],
    component: lazy(() => import("./ai-jobs/index.jsx")),
  },
];
