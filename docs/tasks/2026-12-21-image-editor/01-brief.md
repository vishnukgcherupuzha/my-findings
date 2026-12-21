# Brief: Picmend Image Editor

## Goal
A free, modern image editor at `/tools/image/image-editor`, the Picmend sibling of the Linemend PDF editor. Everything runs in the browser. Best-in-class ease of use on phone, tablet and desktop.

## Users
Everyday people fixing a photo (crop, brighten, remove an object, add text), creators making social images, privacy-minded users redacting screenshots.

## Must have (from user, 2026-12-21)
1. **3-panel layout** on desktop: tools left, canvas centre, properties right. Adapts to tablet and phone.
2. **All browser-feasible features**, shipped in phases (see 02-plan).
3. **Transparent AI.** Because we promise privacy, every AI feature must say plainly what it is, where it runs, what it downloads and what it never does. No hidden network calls with the image.
4. **Easy.** A first-time user edits and saves in under 30 seconds without reading anything.
5. **All devices.** Mouse, trackpad, touch, pen, keyboard; 360px phones to 4K; Chrome, Safari (incl. iOS), Firefox, Edge.

## AI transparency rules (proposed, defaults applied)
- Nothing AI happens until the user taps an AI tool. Models never auto-download.
- First use shows a short **"How this AI works"** card: model name + licence, download size, "runs on your device (GPU/CPU)", "your photo is never uploaded", cached for next time, button to delete cached models.
- Every AI tool wears a small **"On-device AI"** chip; tapping it reopens the card.
- Live progress during download and processing; a cancel button.
- Result is always a new layer / undoable, so AI never silently changes the original.
- A permanent **"AI & privacy"** page and a section in Settings listing every model, size, licence, source URL, and cache status.
- Honest limits: e.g. "Works best on small objects", "May blur fine textures".

## Acceptance
- Lighthouse a11y >= 95, keyboard operable, touch targets >= 44px on touch.
- Open a 12 MP photo and see the first edit in < 1 s on a mid phone; sliders preview at >= 30 fps.
- Zero image bytes leave the device (verified with Playwright network log).
- Works offline after first load (except first model download).

## Out of scope (v1)
Accounts/cloud sync, generative fill from text prompts (models too big for the browser), RAW files, video.

## Assumed defaults (change any)
- Route `/tools/image/image-editor`, plus SEO landing pages that open the editor on a tool.
- Free with ads, like other tools. Ads never shown inside the editing canvas.
- Phase order: Core editing -> AI tools -> Pro tools.
