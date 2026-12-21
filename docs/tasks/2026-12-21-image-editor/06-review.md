# Review

No blocking findings.

## Notes / follow-ups (non-blocking)
- Adjustments run on CPU at preview size (max 2048 px) and are debounced to animation frames. Smooth on test hardware; a WebGL path (as designed) is the next perf step for low-end phones.
- Exports above ~16.7 MP are scaled to fit Safari's canvas cap. Fine for phones, documented in code.
- Eraser, Upscale, Hide faces are visible as "Soon" with honest AI cards, so users see the roadmap and what each will download. Next: MI-GAN eraser (28 MB, MIT).
- Swin2SR lightweight licence not stated on its HF card; verify before shipping Upscale.
- Visual baselines for 6 unrelated mobile pages were already failing on HEAD.
