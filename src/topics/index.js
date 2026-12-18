import { lazy } from "react";

// Register every finding here. Newest first.
// To add a topic: create src/topics/<slug>/ with an index.jsx default export, then add an entry below.
export const TOPICS = [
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
