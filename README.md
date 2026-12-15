# HEAD / LAB 5.0.1

An offline, AI-free fictional character illustration editor and separate two-slot photo editor. No external libraries, external runtime requests, model weights or API keys.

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

The illustration studio remains SVG-only; the photo editor processes each photo independently without identity swapping.

## Phase 4.1 QA

- Existing Node geometry tests: 3 passed.
- Local Chromium smoke test using retrieved application source with inline test harness: both SVG imports, invalid-file rejection, independent mirrors, mask dragging, all four resize handles, overlay toggle, preview modes, cleanup toggle, character swap/reset and 640 × 720 PNG download passed.
- No page errors or external HTTP requests during this local test.
- Viewport widths 320, 390, 768 and 1440 px: no horizontal document overflow; desktop preview tops aligned after CSS fix.
- Pending import results cannot replace a later dropdown selection or swap; stale import messages are cleared. Export is temporarily disabled during PNG generation.
- Physical-device touch gestures, other browser engines and hosted deployment remain separate checks.

## Phase 4.2: Photo editor

Open Photo editor in the illustration studio header, or open photo.html. Import JPEG/JPG, PNG or WebP up to 20 MiB. HEIC/HEIF is conditional on the browser decoder and recognized file signatures. The working image is limited to 2048 pixels per side after decoding; the preview is limited to 900. Initial native decoding can still use additional memory. Crop width and height, position and zoom control the selected rectangle; rotation is in 90-degree increments. Mirror, brightness, contrast and saturation are available. Save PNG exports the edited working image even if the original comparison is displayed. The original file is unchanged. No photo layers or transfers between the two modes. Animated files are handled as a still image.

Local Chromium QA (inline harness using local source; offline context): JPEG/JPG/PNG/WebP imports, oversized/corrupt/unsupported file rejection, downsampling, mirror, rotation, crop, zoom, brightness, contrast, saturation, original comparison and PNG export passed in desktop and mobile-sized emulation. No external HTTP requests or page errors. Layout widths 320/390/768/1440 passed overflow checks. Existing geometry tests 3/3 and illustration browser smoke test passed again. Actual HEIC decoding, physical iOS devices, other browser engines and the deployed page remain separate verification tasks.

## Phase 4.3: compact photo workspace

Two independent photo slots, each with its own image, crop, rotation, mirror, color settings and original comparison. Select a photo to edit it. The compact bottom toolbar uses Adjust/Crop groups, circular controls and one native range input; no photo compositing or identity transfer. Export saves the selected photo only. Existing SVG illustration features remain unchanged. The 20 MiB limit and 2048-pixel working resolution apply per photo. Browser regression testing and physical iOS verification are pending for this release.

## Phase 4.3.1

Versioned photo CSS and JavaScript URLs prevent reuse of stale v4.2 assets with v4.3 markup. Startup status remains visible if initialization does not complete or the matching stylesheet is missing. No editing operations changed. Live Safari verification pending.

## Phase 4.4

Photo mode: per-slot horizontal/vertical mirror and 90° rotation buttons, Transform tab with fine rotation ±45°, draggable centered ruler (drag left to increase; keyboard arrows supported), independent undo/redo (60 edits; reset is undoable, imports start fresh history). Rotation expands the output bounds to preserve corners and may introduce transparency. Photo slots remain independent, no real-person identity transfers. The illustration studio adds drag-to-position on the composite, adjustable SVG mask feathering and undo/redo. Versioned entry points prevent reuse of old UI assets. Browser/device verification is not implied by the source commit.

## Phase 5.0 — Illustrated Face & Head Compositing

Face Swap retains the target vector head beneath a masked source region. Full Head Swap replaces the target head and uses a larger selection preset. Switching modes resets mask and placement (undoable); the geometric selection does not semantically identify hair or facial anatomy. Mask handles and result drag remain available; the Mask / Transform / Blend dock has a single keyboard- and pointer-operated ruler. Existing restricted SVG imports, independent mirrors, feathering, preview modes and labeled PNG export remain. PHOTO / LAB is unchanged. Versioned main assets prevent mixed-release caching. Automated mock interaction tests are not a substitute for actual browser rendering and physical touch testing.

## Phase 5.0.1

HEAD / LAB no longer checks total SVG file bytes or text length against a fixed cap. Unsupported file formats have a separate error. Simple vector shapes, 400-element / depth-16 complexity limits, attribute length limits, namespace and attribute restrictions, and the 320 × 360 viewBox remain mandatory. Actual memory and parser limits depend on the browser. PHOTO / LAB and its 20 MiB per-photo limit are unchanged. No raster compositing added.

## Phase 5.0.2 — Photo editor 4.4.1

PHOTO / LAB no longer rejects files based on a fixed byte-size limit. JPEG/JPG, PNG, WebP and browser-supported HEIC/HEIF retain extension and signature validation. Images are still resized to at most 2048 pixels per side for editing after native decoding; very large files may exceed browser memory. Both photo slots remain independent and local. The illustration studio remains restricted to fictional vector artwork. The new script filename and photo link version prevent reuse of the old capped importer.

## Phase 5.1 — Unified image studio

The root index.html now opens the Photos workspace by default, with native JPG/JPEG, PNG, WebP and browser-supported HEIC/HEIF selection, two independent photo slots, crop, zoom, mirror, rotation, color controls, undo/redo and PNG export. There is no fixed file-byte cap; the existing 2048 px editing resolution and native decoder limits remain. The Illustrated characters tab retains the existing SVG-only compositing editor. Both workspaces remain in the same page, preserving their session state when switching tabs. Old photo.html links remain usable. Ordinary photographs are edited independently, not composited or transferred between slots. No external runtime requests are added.

## Phase 5.2 — Three-panel photo workspace

The default Photos workspace now shows the original Photo 1 and Photo 2 alongside a dedicated Result panel displaying only the selected photo, with Original/Edited comparison. Existing independent adjustment settings and PNG export are preserved. Both uploads support JPG, PNG and WebP, plus supported HEIC/HEIF; no fixed file-byte cap. Illustrated character compositing is unchanged. This layout borrows the three-panel workflow from the supplied reference, not its photographic identity-transfer algorithm.

## Phase 5.3 — Character studio only

The general photo editing workspace and navigation tabs have been removed from the active application. The root page opens directly to the three-panel Source / Target / Result fictional character studio. Legacy photo.html links redirect to the root. Historical photo editor source is retained for recovery, but is not loaded by the current interface. SVG import validation, mask and placement controls, preview and labeled export remain unchanged. Ordinary raster photo identity transfer is not supported.

## Phase 5.3.1 — Source readability

Active HTML, JavaScript, CSS and regression tests have been reformatted with indentation and explanatory comments. Character studio behavior and SVG validation are unchanged. The interaction suite now targets the active main script. Historical editor versions remain intact.
