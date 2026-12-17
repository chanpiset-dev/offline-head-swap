# Phase 6.1E — Isolated browser regression verification

Date: 2026-12-17 (Asia/Phnom Penh)
Pinned application commit: `701a1dd3f5dc71a74845d23128edbc224aa40c76`
Status: PASS for the panel-alignment acceptance criteria in Chromium. No merge or deployment.

## Execution and cost scope

Repository is public. GitHub's standard hosted runners for public repositories are free under the documented Actions billing policy (https://docs.github.com/en/actions/concepts/billing-and-usage). Used a separate branch `qa/phase-6.1e-browser-701a1dd` with one CI-only workflow, read-only repository token, 10-minute timeout per run, no uploaded artifacts or paid/larger runner. No billing statement was audited.

- Initial run: https://github.com/chanpiset-dev/offline-head-swap/actions/runs/50089884319 — pinned checkout and 7 Node tests passed; browser dependency installation failed because ubuntu-latest selected Ubuntu 26.04, incompatible with Playwright 1.51.1. No layout data produced.
- Corrected CI-only workflow: `cedd2db0202588f4fb05f0958fa929caede886db` pins standard ubuntu-24.04 without changing the application target or checks.
- Successful run: https://github.com/chanpiset-dev/offline-head-swap/actions/runs/50090053065 (job 154433499552). Checkout verified exact SHA, Node suite 7/7 passed (19 mock checks); Chromium 134.0.6998.35.
- Browser served the pinned application on runner loopback. Used only built-in fictional artwork, no external image uploads or deployment.

## Measured browser results

All values in CSS pixels, measured via getBoundingClientRect. At desktop widths all three previews should align; below 751 px only Source/Target should align, because Result intentionally occupies the next row.

| Viewport (w × h) | Source top | Target top | Result top | Alignment difference | Source/Target picker height | Horizontal overflow | Min footer gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1348 × 936 | 405 | 405 | 405 | 0 | 36 | 0 | 12 |
| 1440 × 900 | 405 | 405 | 405 | 0 | 36 | 0 | 12 |
| 1024 × 768 | 424.5 | 424.5 | 424.5 | 0 | 36 | 0 | 12 |
| 750 × 900 | 416.5 | 416.5 | 952.5 | 0 | 36 | 0 | 12 |
| 500 × 844 | 383 | 383 | 765.375 | 0 | 36 | 0 | 6 |
| 390 × 844 | 415 | 415 | 735.5 | 0 | 36 | 0 | 6 |
| 320 × 685 | 457 | 457 | 738.125 | 0 | 36 | 0 | 6 |

Each viewport passed seven checks (49/49): three-child structure and header control placement, nonzero preview bounds, intended alignment within 2 px, no preview/footer overlap, picker height <=56 px, no horizontal document overflow, and no application page errors.

## Desktop before/after at 1348 × 936

Before values are rounded measurements from deployed baseline 7fe86df in previous Chrome session. After values are from the pinned corrected application in headless Chromium; different browser environments, same viewport.

| Metric | Before | After |
| --- | ---: | ---: |
| Picker height | ~425 px | 36 px |
| Source/Target preview top | 800 px | 405 px |
| Result preview top | 361 px | 405 px |
| Preview alignment difference | 439 px | 0 px |
| Footer overlap | Observed, footer started 12 px before preview top | None; min footer gap 12 px |
| Source/Target direct children | 4 | 3 |

## Limits and decision

The approved minimal layout correction meets the measured alignment gates in desktop and narrow Chromium viewport sizes. Narrow desktop viewport emulation is not a real mobile OS, Safari or touch-device test. No screenshots were archived; numeric measurements and check outcomes are in the successful workflow log. Full-screen focus escape remains untouched; physical mobile accessibility, full-screen narrow toolbar, memory, export pixel fidelity and other engines remain separate verification items. The application runtime, main, original branch and existing GitHub Pages publishing settings were not modified in this phase. No merge or publication was initiated.
