# HEAD / LAB 4.1

An offline, AI-free fictional character illustration editor. Four original built-in vector characters and custom SVG character imports; no photo uploads, external libraries, external runtime requests, model weights or API keys.

## Run

Open index.html in a modern browser, or serve the repository as a static website. Once loaded, editing needs no connection. The hosted site is not a service-worker-enabled offline installable app.

## Workflow

1. Select source and target characters, or use Import source artwork / Import target artwork to load your own illustrated SVG files.
2. Mirror either character independently if desired.
3. Drag the source ellipse or its four handles; sliders provide keyboard-accessible alternatives.
4. Adjust placement, rotation and scale.
5. Compare composite, original target and mask-only views.
6. Export a labeled PNG. Edge cleanup excludes the source backdrop using the existing transparent vector shapes, rather than photo segmentation.

## Custom artwork

Download assets/character-template.svg. Use a 320 × 360 viewBox and two top-level groups with IDs head and body. Each group must contain simple vector shapes. No raster image embedding, scripts, styles, external references or photographs. The editor validates files locally before rendering. Custom characters stay in the current browser session and can be selected in either panel. The template can be edited in a vector drawing application or text editor.

## Layout

- index.html — accessible three-panel interface
- src/styles/main.css — responsive layout
- src/editor/artwork.js — built-in fictional vector assets
- src/editor/import.js — restricted vector import parser
- assets/character-template.svg — editable starter artwork
- src/editor/mask.js — selection geometry and pointer interaction
- src/main.js — state, preview and export
- tests/mask.test.cjs — geometry checks, run with node --test

This is an illustration editor, not a photographic identity swap application.

## Phase 4.1 QA

- Existing Node geometry tests: 3 passed.
- Local Chromium smoke test using retrieved application source with inline test harness: both SVG imports, invalid-file rejection, independent mirrors, mask dragging, all four resize handles, overlay toggle, preview modes, cleanup toggle, character swap/reset and 640 × 720 PNG download passed.
- No page errors or external HTTP requests during this local test.
- Viewport widths 320, 390, 768 and 1440 px: no horizontal document overflow; desktop preview tops aligned after CSS fix.
- Pending import results cannot replace a later dropdown selection or swap; stale import messages are cleared. Export is temporarily disabled during PNG generation.
- Physical-device touch gestures, other browser engines and hosted deployment remain separate checks.
