# Linemend logo

Source of truth: `src/assets/brand/linemend-logo.svg` (120x120 viewBox). Every icon is generated from it:

```bash
node scripts/linemend-icons.mjs   # writes public/linemend/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png, icon.svg, favicon.svg
```

Colours: lime `#D7F35B`, lime shade `#9DB83A`, ink `#1F2A14`, app background `#14160F`.

## Prompt for a rendered 3D version (Gemini, ChatGPT, Midjourney)

Attach `public/linemend/icon-512.png` as the reference image, then:

> Create a 3D app icon based exactly on the attached reference. A rounded square tile, like a thick soft-plastic or matte clay block, about 20% corner radius, viewed straight-on with a very slight top-down tilt so the bottom and right edges show depth. Tile colour: bright lime green #D7F35B, with the side faces in a deeper olive-lime #9DB83A. On the front face, two raised dark olive (#1F2A14) rounded bars: a long horizontal bar near the top, and a shorter horizontal bar below it on the left, with a short vertical bar (a text cursor) standing just to the right of the short bar. The bars are slightly embossed with soft rounded edges, like pill-shaped inlays. Soft studio lighting from the top-left, a gentle highlight along the top-left edge, subtle ambient occlusion where the bars meet the tile, and a soft contact shadow underneath. Minimal, friendly, premium, in the style of modern 3D app icons (Apple / Figma / Notion 3D icon sets). No text, no letters, no extra objects, no background scene. Transparent background (or plain off-white #F1EDE1 if transparency isn't possible). Centred, square 1:1, 2048x2048, sharp edges, no noise or grain.

Variations to try if the first pass is off:

- Too shiny: add "matte finish, no gloss, no reflections".
- Wrong symbol: add "keep the exact symbol from the reference: one long bar on top, one short bar below-left, and one short vertical cursor to its right. Nothing else."
- Too tilted: add "front-facing orthographic view, only 10 degrees of tilt".
- Hero illustration (bigger scene for the landing page or social images): "the same 3D lime tile floating above a white paper document page, one line of text on the page highlighted in lime as if it is being edited, a dark text cursor beside it, soft shadows, off-white #F1EDE1 background, 16:9, 2400x1350".

Clean-up before use: remove the background (remove.bg or Photoshop), crop square with even padding, and export a 1024px PNG and a 512px WebP. Use the rendered PNG for big placements (landing hero, social images, App Store style tiles). Keep the flat SVG for the favicon and the nav, because a rendered image goes muddy below 64px.
