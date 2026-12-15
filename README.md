# HEAD / LAB 3

An offline, AI-free fictional character illustration editor. Four original built-in vector characters; no photo uploads, external libraries, network requests, model weights or API keys.

## Run

Open index.html in a modern browser, or serve the repository as a static website.

## Workflow

1. Select source and target characters.
2. Mirror either character independently if desired.
3. Drag the source ellipse or its four handles; sliders provide keyboard-accessible alternatives.
4. Adjust placement, rotation and scale.
5. Compare composite, original target and mask-only views.
6. Export a labeled PNG. Edge cleanup excludes the source backdrop using the existing transparent vector shapes, rather than photo segmentation.

## Layout

- index.html — accessible three-panel interface
- src/styles/main.css — responsive layout
- src/editor/artwork.js — built-in fictional vector assets
- src/editor/mask.js — selection geometry and pointer interaction
- src/main.js — state, preview and export
- tests/mask.test.cjs — geometry checks, run with node --test

This is an illustration editor, not a photographic identity swap application.
