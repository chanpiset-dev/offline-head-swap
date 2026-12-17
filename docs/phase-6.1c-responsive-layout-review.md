# Phase 6.1C — Responsive layout and accessibility review

Date: 2026-12-17 (Asia/Phnom Penh)
Reviewed deployment: `7fe86df48542db6fec06371ef21e439c32bd9201`.
Reviewed stabilization branch: `9a9f748ee8cdac7d199e3478b1b2d798a56e2a7c`.
Status: investigation complete; proposed correction awaiting explicit approval. No application change.

## Confirmed desktop geometry

Chrome, 1348 × 936 CSS px viewport; built-in fictional artwork; default mode. Values rounded from live DOM bounding rectangles, with y positions in the observed viewport.

| Panel | Direct child order | Picker height | Preview top | Preview height | Footer top |
| --- | --- | ---: | ---: | ---: | ---: |
| Source | header, picker, SVG, footer | 425 px | 800 px | 415 px | 788 px |
| Target | header, picker, SVG, footer | 425 px | 800 px | 415 px | 788 px |
| Result | header, SVG, footer | n/a | 361 px | 415 px | 788 px |

Viewport width and document scroll width both 1348 px. Preview top difference: 439 px. Source/Target footers start 12 px above the corresponding preview top and overlap its upper portion. The oversized picker is not a requested design decision or a file-import failure.

## Root cause

- `index.html:48–106`: initial panel structure is three direct children (panel-top, SVG, panel-footer).
- `src/styles/main-v500.css:234–248`: desktop breakpoint uses a parent three-row grid and sections spanning three shared subgrid rows, intended for those three children.
- `src/main-v530.js:396–406`: dynamic setup inserts each picker as a sibling immediately before its SVG, creating a fourth direct child in Source and Target while Result still has three.
- `src/main-v530.js:175–191`: picker has width:100% and ordinary padding, but no independently bounded height. The auto-placed picker occupies the row intended for the Result preview and stretches to the size of that row. Source/Target SVGs occupy the subsequent row; the remaining child is placed in the constrained grid area, causing the measured overlap.
- The problem follows from DOM/grid structure rather than image aspect ratio or decoding. It is supported by measured child order, positions and the source layout rules.

## Proposed minimal correction (NOT IMPLEMENTED)

Option A (recommended): place the existing dynamically created Source and Target picker buttons inside their respective existing `.panel-top` containers rather than as direct section children. Keep the same button IDs, class, text, handlers and import policy. This restores the original three-child contract and lets the existing shared desktop grid align SVG previews naturally. Retain existing styling unless a separately reviewed small spacing adjustment is necessary.

Option B: explicitly redesign the grid to allocate another shared row and align the Result with that row. This adds layout-specific complexity and is not recommended for a minimal correction.

Option C: only add a max-height or align-self rule to the picker. This may shrink the button visually but does not repair the four-child/three-row mismatch or guarantee footer alignment.

Do not change image handling, editing behavior, other layout decisions or export. Do not implement even Option A until approved.

## Accessibility review

### Confirmed desktop keyboard defect: full-screen focus escape

1. Open full-screen editor with built-in fictional artwork.
2. Press Tab; focus visibly reported on Mask tab.
3. Press Shift+Tab; accessibility focus reported on `mirrorTarget` behind the full-screen overlay, while the control was not visible in the screenshot.
4. Exit via Done. This is separate from panel alignment and must not be silently included in the minimal correction.

Other observed positives: accessible slider name and value; keyboard ruler and ordinary buttons function; visible full-screen Done control. The dynamically generated picker accessible names are "+ Pic 1" and "+ Pic 2"; more descriptive labels could be considered separately. Native selects and some help are hidden from the rendered accessibility tree; do not restore them by accident during the layout fix.

### Mobile source review (not emulated or device-tested)

- `main-v500.css:165–187,380–424`: two columns below 750 px, followed by an earlier one-column rule below 500 px that is overridden by a later two-column rule. Effective narrow layout is Source/Target side by side, Result across both. Preserve this existing intent unless the user authorizes a redesign.
- Compact footer buttons have reduced padding, tool symbols 38 px, and the ruler is 42 px; inspect actual targets and text wrapping at 320 and 390 px. A project target of about 44 CSS px for primary touch controls is recommended for a future separately approved accessibility pass.
- Source/Result SVG touch-action is none during editing, so scrolling from the artwork surface may be impeded; verify a comfortable scroll path on a physical touch device.
- Full-screen top bar groups five controls with nowrap button labels; check for overflow and safe-area compatibility at 320 px. Fixed preview padding and bottom controls may reduce artwork space on short screens.
- Existing responsive controls and focus styling are positive, but source inspection cannot establish practical accessibility, mobile Safari support, or a formal accessibility conformance claim.
- Browser session did not expose viewport resizing or device emulation; mobile results remain source-review hypotheses, not measured passes/failures.

## Acceptance gates if Option A is approved

Use fictional artwork exclusively for testing. Before/after at desktop widths (e.g. 1024 and 1348/1440) and responsive widths (320, 390, 500, 750), when an appropriate browser environment is available:
- Exactly three direct structural children per panel; existing picker buttons present and keyboard-focusable.
- On desktop, same-aspect built-in artwork previews begin within 2 CSS px of one another; footer bounds do not overlap preview bounds; picker no longer fills an artwork row.
- No horizontal document overflow, clipping, or accidental breakpoint/layout change.
- Preserve existing button identities and callbacks, full-screen behavior, history, reset, editing modes and export behavior. Re-run established fictional-artwork regression tests; report real-browser results separately.
- Identify any behavior change or mock fixture changes explicitly. Do not claim mobile/physical-device acceptance without testing.
- Full-screen focus escape and any touch target redesign need their own scope/approval unless the user specifically includes them.

Only documentation is authorized by this phase. Original branch, main, runtime source, deployment and Pages settings remain untouched.
