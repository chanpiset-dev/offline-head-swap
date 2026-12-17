# Phase 6.1 — Stable Baseline & Regression Recovery

## Scope and feature freeze

- Baseline: `7fe86df48542db6fec06371ef21e439c32bd9201` on `feature/visual-mask-editor`.
- Working branch: `refactor/phase-6-stabilization`.
- Only regression test infrastructure and this review record are changed. Application HTML, CSS, JavaScript, assets, import policy, controls and workflows remain untouched.
- No new features, major refactoring, merge or intentional deployment. No testing with real-person photographs.

## Evidence

Run from the repository root:

```sh
node --check src/main-v530.js
node --check src/editor/import-v501.js
node --check tests/phase5.test.cjs
node --test tests/*.test.cjs
```

Local Node.js v24.24.0:
- Baseline: 6 top-level tests passed, 1 failed at initialization because the DOM double lacked document.head.
- Revised tests: 7 top-level tests passed, 0 failed. The phase5 suite executes 18 sequential checks, including newly covered dynamic UI initialization. These are not 18 independent browser tests.
- Syntax checks passed.
- DOM double now models the attachment of static/dynamic controls, basic element insertion, document lookup, class toggles and parent relationships. It retains generated artwork SVG as text, not as a rendered DOM.
- Old expectations concerning SVG attribute formatting, removed mask IDs and feather markup were stale. Assertions were aligned with the existing baseline output, retaining geometry, mode, history and mask checks. No application logic was changed.
- Real-browser rendering, file decoding, export pixels, actual keyboard/touch dispatch, device memory and offline requests are NOT verified. A Chromium binary is unavailable in the local environment. Interaction tests use built-in fictional character artwork; static parser checks are source assertions, not security proof.

## Active architecture

| File | Role |
| --- | --- |
| index.html | Three-panel UI and script/style entry points |
| photo.html | Legacy redirect |
| src/main-v530.js | State, history, dynamic UI, rendering and export |
| src/editor/artwork.js | Built-in fictional artwork |
| src/editor/mask.js | Geometry helpers |
| src/editor/import-v501.js | File parsing and lifecycle |
| src/styles/main-v500.css, src/styles/studio-v530.css | Active styles |
| assets/character-template.svg | Fictional vector template |
| tests/*.test.cjs | Geometry, mock interaction and static checks |

## Open issues (review observations, not fixes)

- The main script mixes state, event handling, dynamic CSS/HTML and rendering.
- Older versioned entries and the README contain obsolete descriptions. Inventory dependencies before any deletion.
- Some controls are hidden by injected CSS; keyboard and assistive-technology behavior should be evaluated without automatically changing the UI.
- Imported resources can remain in the session library. Memory usage and resource cleanup are unmeasured.
- Local processing is indicated by source inspection; runtime network and browser sharing behavior are unverified.
- Document consent, edited-image disclosure and appropriate handling of personal images as separate safeguards; do not expand identity-transfer capability.

## Phase 6.2 proposal and acceptance criteria

Refactor general UI construction, state/history and resource lifecycle in small, separately verified commits. Consolidate styling only where the rendered fictional-artwork interface can be demonstrated unchanged. Do not remove an existing feature or change user-visible defaults without explicit approval.

Before accepting a later refactor:
1. All existing tests pass; any new test failures are explained rather than hidden.
2. Compare the changed paths against the baseline. For Phase 6.1, no runtime files may differ.
3. Verify fictional artwork workflows in a real browser, including keyboard interaction, history, reset, layout and local export; record browser/version and actual results.
4. Record mobile Safari and physical-device checks as pending until run; do not equate mock tests with browser sign-off.
5. No merge or deployment without explicit authorization.

Phase 6.1 restoration of mock tests is complete; real-browser acceptance remains pending.
