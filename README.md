# My Findings

Research notes, one topic per route. Built with React + Vite, deployed to GitHub Pages on every push to `main`.

## Topics
- `/#/ai-jobs` Which Human Jobs Can AI Replace? (2026-12-18)

## Add a new topic
1. Create `src/topics/<slug>/index.jsx` (default export a component, keep data/styles in the same folder).
2. Register it in `src/topics/index.js` (slug, title, summary, date, tags, lazy component).
3. Push to `main`.

## Dev
```
npm install
npm run dev
npm run build
```
