# Phase 6.1D — Minimal panel alignment correction

Date: 2026-12-17 (Asia/Phnom Penh)
Approval: Option A from Phase 6.1C.
Baseline: `a91c6ec664fd664a6f7c6d33e9510ee5225028d4` on refactor/phase-6-stabilization.

## Scope

One runtime line changed in src/main-v530.js. The already-created picker button is appended to its existing panel header instead of inserted as a direct sibling of the SVG. IDs, labels, styles, click handlers, input policy, artwork, state, editing operations, export and full-screen focus handling are unchanged. CSS and HTML are unchanged. No merge or deployment initiated.

## Regression evidence (fictional artwork only)

Node.js v24.24.0:
- Original suite on pinned source: 7 passed, 0 failed; 18 sequential checks in phase5 suite.
- Added a fixture footer and new test asserting exactly three direct structural children, expected header/SVG/footer order, picker or full-screen control inside header, and runtime handlers still present.
- Red test against unchanged runtime: source panel must have exactly three direct children (4 !== 3); 6 top-level passed, 1 failed as expected.
- Green test after the one-line correction: 7 top-level passed, 0 failed; 19 sequential checks in phase5 suite.
- Node syntax checks for changed test and runtime passed.

```sh
node --check src/main-v530.js
node --check tests/phase5.test.cjs
node --test tests/*.test.cjs
```

The added structural test uses the simulated DOM fixture, not rendered CSS or browser pixels. Existing assertions were retained.

## Before/after

Before: actual deployed Chrome measurements at 1348 × 936 CSS px from Phase 6.1C. After: structure verified in the local regression fixture; actual browser pixel values NOT measured.

| Metric | Before | After |
| --- | --- | --- |
| Source/Target direct section children | 4 / 4 | 3 / 3 (mock verified) |
| Result direct section children | 3 | 3 (mock verified) |
| Picker location | Direct section child | Inside existing panel header (mock verified) |
| Source/Target picker height | 425 px each | Pending actual browser |
| Source/Target preview top | 800 px | Pending actual browser |
| Result preview top | 361 px | Pending actual browser |
| Top-position difference | 439 px | Pending actual browser; target <=2 px at desktop for same-aspect fictional artwork |
| Footer/preview overlap | Observed | Pending actual browser |

The correction removes the documented structural mismatch; exact responsive layout and CSS sizing are still subject to rendering verification. The local Chromium executable remains unavailable, and the previous loopback connection from the remote browser was refused. Existing public deployment remains at the unmodified original source and is not evidence of the changed runtime. Do not publish merely to obtain measurements.

## Acceptance and known issues

- Structural correction and automated regression checks passed.
- Real after-fix desktop and mobile viewport measurements remain pending; do not mark visual acceptance as passed.
- The confirmed separate full-screen keyboard focus escape was intentionally untouched.
- Next gate: run a local browser test against the changed branch, or separately approve an isolated CI browser test (no publication). Use built-in fictional artwork, measure panel bounds at desktop and narrow widths, and report actual rendering evidence. No merge/deployment authorized.
