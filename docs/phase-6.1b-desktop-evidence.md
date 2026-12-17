# Phase 6.1B — Existing Pages desktop browser evidence

Date: 2026-12-17 (Asia/Phnom Penh)
Status: Desktop smoke checks executed; layout defect recorded; full acceptance remains pending.

## Provenance and scope

- Existing site: https://chanpiset-dev.github.io/offline-head-swap/
- GitHub Pages publishing source: feature/visual-mask-editor, root folder (read-only settings inspection).
- Deployment workflow: https://github.com/chanpiset-dev/offline-head-swap/actions/runs/49847539385 — success, head SHA `7fe86df48542db6fec06371ef21e439c32bd9201`.
- Stabilization branch before this report: `87687618f5d4dbc078ef6f67f868d6e64796ed44`. Comparison with deployment SHA shows only tests/docs changes, no runtime changes.
- Browser: Chrome cloud browser, desktop document viewport width 1348 CSS px. Exact browser version was not available in the observation scope.
- Built-in fictional artwork only. No real-person images uploaded, no new deployment, no Pages settings change.

## Observed browser checks

| Check | Result | Browser evidence |
| --- | --- | --- |
| Startup and rendered artwork | PASS | Three SVG panels have nonzero measured bounds (approx. 369 × 415 CSS px each); screenshots show existing fictional artwork and controls |
| Mode switch | PASS | Initial Full Head mode active; clicking Face mode updates its pressed state to true and Head mode false; result visibly renders fictional artwork |
| Keyboard mask ruler | PASS | Mask X starts 160, ArrowRight changes to 161 |
| Undo and redo | PASS | Undo returns 161 → 160; redo returns 160 → 161 |
| Pointer ruler | PASS | Mouse drag changed Mask X 160 → 170; undo returned to 160 |
| Independent mirror controls | PASS | Source click sets source true while target false; target click then sets target true |
| Full-screen entry and exit | PASS | Full-screen view shows result, source inset, Done and settings controls; Done restores normal workspace |
| Reset | PASS | Mode returns to Full Head, Mask X to 160 after edits |
| Export completion status | PASS (UI only) | Save PNG disabled while "Exporting…", then enabled; status shows "PNG exported (320×360)". Download contents/pixel fidelity not inspected |
| Desktop document horizontal overflow | PASS | documentElement.clientWidth and scrollWidth both 1348 CSS px |
| Desktop panel layout | FAIL | Source/Target picker buttons are each 424.734 CSS px tall; actual SVG previews are pushed below the Result preview. In the lower workspace view, footer controls visually overlap the upper area of the SVG panels. Recorded as existing baseline defect, not fixed |
| Console logs | No application-origin errors observed in sampled logs | Captured error entries came from a browser extension, not the application. This is not proof of zero errors across all workflows |

## Not verified

- Mobile viewport sizes and touch behavior, physical iOS/Safari, other engines.
- Network request audit and prolonged memory/resource use.
- Exported file contents, pixel fidelity and response to errors.
- Full keyboard accessibility and exhaustive feature coverage.

The application was reset to its default visible editing state at the end. The browser session did not alter repository source or deployment settings.

## Next gate

Use these observed results as the desktop baseline; do not equate them with exhaustive browser acceptance. Record the desktop panel layout issue as a separately approved future fix, rather than silently altering appearance during the feature freeze. Complete mobile and remaining checks when a suitable environment is available. No merge, deployment or runtime change is authorized by this report.
