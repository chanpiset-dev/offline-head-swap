# Phase 6.1G — Minimal Full-screen Focus Correction

Date: 2026-12-18. Status: PASS (isolated Chromium). No merge or deployment.

## Scope and provenance

- Approved Option A from Phase 6.1F.
- Baseline: `8aeff9f028ed22fbeccfd57efebdd4ea46f6cee2`.
- Tested runtime: `1c9817121f3862a79c43ac30008ac42885f3f12d`.
- QA branch: `qa/phase-6.1g-focus-correction`, workflow commit `1efdd16395b7fda2edacc89abfd1ce0ad1eb24f1`.
- [GitHub Actions run 50257048182](https://github.com/chanpiset-dev/offline-head-swap/actions/runs/50257048182), [job 155006148650](https://github.com/chanpiset-dev/offline-head-swap/actions/runs/50257048182/job/155006148650): success.
- Standard Ubuntu runner, Playwright 1.51.1 Chromium, exact runtime checkout served on loopback. Only built-in fictional artwork used. No publication or real-person test inputs.

## Runtime change

Only the full-screen focus lifecycle in `src/main-v530.js` changes. Existing visible controls, styles, editing handlers, panel markup, and keyboard commands are preserved. During full-screen, covered background regions become inert; Done receives initial focus. Dynamic enabled/visible focus stops are recomputed on Tab/Shift+Tab, with wrapping and focus-in containment. On exit, listeners are removed, previous inert flags are restored, and focus returns to the existing opener. No new shortcut, including no new Escape behavior. QA workflow remains isolated from stabilization.

## Browser evidence

All 24 focus assertions passed at each viewport (72/72). Both forward and reverse traversals of 24 steps per viewport remained within visible enabled full-screen controls. Prior inert flags, including a pre-existing inert region, were restored exactly. No application page errors.

| Viewport | Assertions passed | Forward Tab | Reverse Tab | Restored focus |
|---|---:|---:|---:|---|
| 1348 × 936 | 24/24 | 24/24 | 24/24 | Yes |
| 390 × 844 | 24/24 | 24/24 | 24/24 | Yes |
| 320 × 685 | 24/24 | 24/24 | 24/24 | Yes |

Assertions (all passed at each tested width):

- keyboard entry: PASS
- initial focus Done: PASS
- background inert: PASS
- background programmatic focus blocked: PASS
- reverse wrap to ruler: PASS
- forward wrap to Done: PASS
- Tab traversal 24/24 within visible enabled controls: PASS
- Shift+Tab traversal 24/24 within visible enabled controls: PASS
- existing ruler keyboard adjustment: PASS
- history control enabled: PASS
- existing undo behavior: PASS
- focus recovers after history state change: PASS
- existing redo behavior: PASS
- category switch retained: PASS
- recomputed focus list after category rebuild: PASS
- Escape remains unchanged: PASS
- Done closes: PASS
- opener focus restored: PASS
- prior inert state restored: PASS
- normal workspace focus restored: PASS
- repeat entry focus: PASS
- repeat exit focus: PASS
- repeat exit restores inert state: PASS
- no application page errors: PASS

Phase 6.1F found body focus on entry/exit and traversal into covered controls. Phase 6.1G: entry focuses Done, boundary wrapping stays within full-screen, and exit focuses the opener.

## Panel layout regression

All 49 assertions passed at seven viewports. The validated three-child panel structure remains intact; picker height 36 CSS px; Source/Target alignment delta and horizontal viewport overflow both zero.

| Viewport | Alignment delta (px) | Horizontal overflow (px) | Picker height (px) | Assertions |
|---|---:|---:|---:|---:|
| 1348 × 936 | 0 | 0 | 36 | 7/7 |
| 1440 × 900 | 0 | 0 | 36 | 7/7 |
| 1024 × 768 | 0 | 0 | 36 | 7/7 |
| 750 × 900 | 0 | 0 | 36 | 7/7 |
| 500 × 844 | 0 | 0 | 36 | 7/7 |
| 390 × 844 | 0 | 0 | 36 | 7/7 |
| 320 × 685 | 0 | 0 | 36 | 7/7 |

Existing Node regression: 7/7 tests (19 mock checks), local and isolated CI. JavaScript syntax check passed locally. No new editing behavior tested beyond existing regression suite and explicit ruler/undo/redo/category checks in Chromium.

## Boundaries

This is actual headless Chromium evidence at desktop and narrow responsive viewports, not physical mobile Safari or screen-reader certification. No visual screenshot comparison archived; unchanged appearance is supported by unchanged CSS/HTML and layout measurements, not a pixel diff. No refactoring outside focus lifecycle. No merge, deployment, or Pages settings changes. The isolated workflow remains available on the QA branch; it is not part of the stabilization branch.
