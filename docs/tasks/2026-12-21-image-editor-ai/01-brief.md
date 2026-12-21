# Brief: Picmend editor AI tools (Faces, Eraser, Upscale)

Confirmed by the user on 2026-12-21 (scope question answered "All three", plan approved).

## Goal
Make the three editor tools marked "Coming soon" real: **Faces**, **Eraser**, **Upscale**. All run on the device. No photo is uploaded.

## Acceptance criteria
1. Faces: one tap finds faces and adds an ordinary blur box per face (movable, resizable, deletable). One undo step. Clear message when none are found. Also reachable from the Blur panel.
2. Eraser: paint over an object, press Erase, the area is filled. Undo and redo work. Works together with Remove BG.
3. Upscale: doubles the photo's size. Progress and Cancel. Text, shapes, blur boxes and crop stay aligned. Undo works. Photos too large get a plain message.
4. Each tool shows the existing AI card before its first download, with correct model, licence and size. Models are listed and deletable in Settings.
5. Reloading the tab restores the edited photo (erased or upscaled pixels included).
6. No "coming soon" copy remains for these tools in the editor, the AI privacy page, variants or articles.
7. Works without WebGPU (slower). Phone layout works.

## Out of scope
Smart select (SlimSAM). Batch use of these tools. Face recognition of any kind.

## Constraints
Open-licence models only. Cloudflare asset limit 25 MiB per file. `npm run lint` and `npm run build` pass.
