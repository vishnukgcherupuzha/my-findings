# Brief: next tool category (non-PDF)

## Research findings
- remove.bg shut down 1 Dec 2026, site now redirects to Canva where background removal is a Pro (paid) feature. Huge orphaned search demand ("remove background", "remove.bg alternative").
- Competing removers charge per image (~$0.15-0.20) or $5-13/month. Most upload photos to servers.
- Our edge: everything runs in the browser, no upload, no watermark, free (matches existing privacy tools).

## Proposed shortlist (new "Image" category, all client-side)
1. **Background remover** (open-source model, e.g. RMBG/BiRefNet via ONNX/transformers.js in browser). Highest value.
2. **Image compressor** (JPG/PNG/WebP quality + target size).
3. **Image resizer / cropper** (presets: passport, Instagram, YouTube thumbnail).
4. **Image converter** (HEIC/PNG/JPG/WebP/AVIF). HEIC to JPG is a top iPhone query.
5. Later: photo upscaler, video to GIF, audio/video trimmer (ffmpeg.wasm).

## Open questions
1. Approve the "Image" category with items 1-4, or change order/scope?
2. Background remover: OK to load a ~40-170 MB model on first use (cached)? Smaller model = faster, rougher edges.
3. Free with ads like other tools, or any paid tier?

## Decisions so far (2026-12-21)
- Scope confirmed: start image tools now. Free (user: "we have sop there").
- Brand: proposed **Cutmend** (checked free). Rejected: Pixmend (Amazon brand, near PixMind/PixMeld), Edgemend (EdgeMend Inc. owns edgemend.com).
- Pending user: confirm name, first tools (bg remover, compressor, resizer, converter), model size OK.
- User suggested **Picmend**: checked, no software conflict (only a small videographer Instagram account). Recommended over Cutmend. Awaiting confirmation.
- CONFIRMED by user 15:14: brand **Picmend**, logo created (`src/assets/brand/picmend-logo.svg`, sky-blue tile sibling of Linemend's lime tile), start building.
