# EveristeNoir Swarm Engine — Release v6.0.8

## Main result

This release completes and verifies the native text-editor sequence requested for the project:

1. Read the computed default font from the configured page-content root (or a ShadowRoot host). An explicit `typingFontFamily` can still override it.
2. Reveal the original website text progressively in white, regular (400), upright style using the browser's original DOM text nodes and Range geometry.
3. Keep the inline caret attached to the active text boundary.
4. After typing, visibly select one authored run at a time, then apply its font family, bold, italic and other recorded styles to the original source owner.
5. Preserve source anchors and existing `href` values while the hyperlink editor action progresses to `link-attached`.

## Other preserved systems

- Source-DOM element/media reveal; no cloned page, snapshot, root opacity morph or canvas-rendered page content.
- Viewport-first scheduling and scroll-position restoration.
- Copy/paste gesture for repeated sibling frames, using a measured master and target.
- On-demand top/left viewport-edge rulers and alignment guides.
- Authored clip-path and mask composition.
- Continuous ambient particles; no integration with `prefers-reduced-motion`.

## Verification

Static checks pass: `node --check`, 14 invariant assertions/groups and Python runner compilation.

All 12 Chromium scenarios pass in isolated runs: source DOM, source element/media reveal, typing, typography, copy/paste, desktop top/bottom, mobile top/bottom, Structure recognition, ruler lifecycle, and dynamic DOM/ambient runtime lifecycle. The typography fixture deliberately sets body to Arial and content root to Trebuchet MS, proving the typing phase uses the content-root default instead of assuming body owns it. It then verifies Georgia, bold 700 and italic are applied only after visible selection. The typing fixture also verifies `link-attached` and original `href` preservation. The dynamic lifecycle fixture verifies ambient particle motion without scrolling, MutationObserver discovery (11 → 15 tasks), a second ambient handoff, pause/resume frame control, and destroy cleanup while preserving source node identity and link destinations.

Frame timings in `TEST-REPORT.md` are fixture measurements from the local Chromium environment, not hardware-independent guarantees.

## Integration

Use `README.md` for integration. Keep the site's existing HTML/CSS and load `js/everisteNoir-engine.js` once. Compare with the live GitHub branch before publishing: this package has not been committed or deployed to GitHub Pages.
