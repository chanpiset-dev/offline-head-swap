# Phase 6.1F — Full-screen accessibility review

Date: 2026-12-18 (Asia/Shanghai)
Reviewed stabilization commit: `83fef284637bf9e05d75c48ee9b13a50a3372456`.
Status: confirmed defect; correction proposed, not implemented.

## Evidence and reproduction

Isolated GitHub Actions run: https://github.com/chanpiset-dev/offline-head-swap/actions/runs/50256184754 (job 155003198811).
QA-only branch: `qa/phase-6.1f-focus-83fef28`, workflow commit `9ea1e10ce4897a4c5c36c1ce5c52290ef8915faa`.
Standard Ubuntu 24.04 hosted runner on the public repository, Chromium 134.0.6998.35; no deployment, artifacts or paid runner. Checkout verified the exact commit. Node suite 7/7 passed (19 sequential mock checks). Only built-in fictional artwork was used.

| Observation | Desktop 1348 × 936 | Narrow 390 × 844 |
| --- | --- | --- |
| Focus before entry | enterFsBtn | enterFsBtn |
| Enter opens editor | Yes | Yes |
| Immediately after entry | BODY (no active editor control) | BODY |
| Tab | maskTab | maskTab |
| Shift+Tab | mirrorTarget, outside visible full-screen controls | mirrorTarget |
| 22 subsequent forward Tabs | 8 background-control focus events plus one BODY stop | Same |
| Enter on Done closes editor | Yes | Yes |
| Focus immediately after exit | BODY; opener not restored | BODY |
| Application page errors | 0 | 0 |

Background controls reached during forward traversal: reset, faceMode, headMode, sourcePickBtn, mirrorSource, resetMask, overlay, targetPickBtn. Browser job succeeds when observation completes; this is **not** a pass of accessibility acceptance. Narrow viewport is Chromium emulation, not a physical phone or Safari. The earlier live desktop review also confirmed visually that the Target Mirror button is obscured by the overlay.

## Root cause

- `src/main-v530.js:219–379`: full-screen mode is implemented by body class, fixed result panel and toolbars, z-index and display rules. Only the Result panel header/footer are hidden. The rest of the workspace remains present and keyboard-focusable beneath the overlay.
- `src/main-v530.js:416–474`: the opening control is inside the Result header, which becomes display:none; Done and the full-screen toolbar are appended separately to body.
- `src/main-v530.js:483–491`: toggleFullscreen updates mode, CSS class, buttons and render, but neither saves/restores focus, makes background regions inert, nor contains keyboard traversal.
- `index.html:19–134`: settings and result are descendants of main/workspace/grid; top bar, inset and optional alignment banner are separate dynamically created roots. Making main, workspace or the whole grid inert would disable active full-screen controls too.
- `src/main-v530.js:825–983,1018–1026`: tool buttons are regenerated when switching category; the ruler already owns Arrow/Home/End/Page key handling. Do not interfere with those keys or rely on a stale list of tabbable controls.

## Minimal proposed correction (approval required)

Option A (recommended): keep the current CSS/DOM layout and add a focused keyboard lifecycle around toggleFullscreen.

1. On a genuine entry transition, remember the opening control, mark only obscured background regions inert (page header, illustration heading, mode notice, Source and Target sections), and preserve their prior inert values for restoration. Do not mark main, workspace, grid, result, settings, full-screen top bar, source inset or active banner inert.
2. After the existing mode/render transition completes, focus the visible Done button as a safe predictable first stop.
3. While full-screen is active, contain forward/reverse Tab traversal across enabled visible controls in the top bar, settings and any visible banner/inset/result controls. Recompute candidates on every Tab because categories and history buttons change. Preserve logical order and existing focus indicators; skip disabled/display-hidden/inert elements; recover safely if an active element disappears. Do not intercept the ruler's adjustment keys.
4. On Done, restore prior inert state and focus the opening control (or a sensible remaining visible control if it no longer exists). Entry/exit must be idempotent and must not reset editor data.
5. Optional separate approval: Escape as a keyboard equivalent to Done, using the same close path. The proposed core fix does not require changing visible controls or adding a new shortcut.

The W3C ARIA Authoring Practices modal-dialog keyboard guidance supports initial focus, contained Tab order, inert background, visible close control and restored invoking focus: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/. The distributed full-screen regions are not currently a single dialog; do not add aria-modal or a dialog role to an incomplete region. A future semantic grouping is larger scope, not required to fix the confirmed keyboard defect.

Option B: restructure the entire full-screen editor as a native dialog with all controls grouped. Could improve semantic modal behavior, but moves DOM/changes stacking, layout and pointer behavior; not recommended for feature freeze.
Option C: only call focus() on entry. Insufficient: subsequent Tab may still escape and exit restoration remains missing.

## Acceptance gates for explicitly approved implementation

- Real browser on desktop 1348 × 936 and narrow 390 × 844 (also 320 if available); keyboard entry moves to visible Done, repeated forward and reverse traversal stays within enabled visible full-screen controls, wraps correctly; hidden background cannot receive focus.
- Category change and history enabled/disabled states do not break containment; ruler keyboard adjustments and existing visible keyboard controls continue to work; Done closes and restores focus; repeated entry/exit does not leave background inert or interfere with normal tab order.
- If Escape is approved, verify it uses the same close path without modifying editor state.
- No changes to artwork, editing algorithms, input compatibility, export, appearance, or validated panel alignment. Existing tests and Phase 6.1E layout gates must remain green; use fictional artwork only.
- Report remaining assistive-technology and physical-device/Safari gaps. Do not claim formal accessibility conformance from Chromium checks.

No runtime source was edited in this review. No merge or publication authorized.
