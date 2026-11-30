# EveristeNoir Swarm Engine v5.8.4

## Release purpose

v5.8.4 changes the text reconstruction model so every typed grapheme appears at the position measured from the original website. The engine still scans the real page first, records its layout, and only then starts worker reconstruction. It no longer clones a full heading or paragraph and lets a second Arial layout decide where the typed text should flow.

## Source-first scan and reconstruction sequence

1. **Scan the original DOM.** Before workers begin, the engine discovers elements and builds the task graph from the original page. The source remains in the DOM; the reconstruction state hides it visually without removing it from layout measurement.
2. **Measure text at grapheme level.** `collectTextSegments()` creates one `Range` per grapheme. `setDocRect()` records each range's document-space rectangle (`x`, `y`, `w`, `h`) from the original page.
3. **Freeze the source geometry for a typing task.** When a text worker starts, `createTypingMirror()` snapshots those measured Range rectangles. These are the anchors for the entire typing pass.
4. **Type at the source anchors.** `createTypingGlyph()` creates a DOM span for each committed grapheme and positions it absolutely at the captured source rectangle. The paragraph is not cloned, reflowed, or laid out a second time.
5. **Keep the caret on the same source line.** The caret uses the next grapheme's measured leading edge, or the final grapheme's trailing edge at the end of the text. It does not run on an independent canvas track.
6. **Handle viewport movement.** Normal document text follows the captured document coordinates as `scrollX/scrollY` change. Sticky and nested-scroll text uses its updated measured range positions. Scroll projection is updated immediately when the viewport changes.
7. **Continue the normal edit workflow.** Typing remains white and upright first; the input face grows from the configured initial size while keeping the measured line-height; selection, formatting, color review and hyperlink actions remain later phases. The actual source page is handed off after its task is complete.

## Why this fixes the position drift

The previous v5.8.3 implementation copied the entire source element, replaced its typeface with Arial, and relied on the browser to lay out the clone. A different font width or line break could move a character away from its position in the original website even though the outer task box was correctly measured.

v5.8.4 uses the geometry captured from the original text `Range` objects. Each character's `left` and `top` are anchored to those source measurements. Its horizontal advance is normalized against the source grapheme rectangle, while the font-size step-up changes the glyph scale without recomputing paragraph flow. The source line-height is held constant so the baseline does not jump vertically during the step-up.

This is an overlay of typed glyphs on the original page's scanned geometry, not a second paragraph layout. The previous clone-specific helpers have been removed.

## What remains unchanged

- v5.8.3's visible-viewport-only task scheduler and off-screen masking.
- The scan/task graph, supervisor hierarchy, workers, particle renderer and task choreography.
- Desktop and mobile scroll restoration, including starting at the bottom of the page.
- Typing timeline, punctuation pauses, correction sequence, idle/blink phase, deferred formatting and hyperlink conversion.
- Task-specific crosshair/pen tools, ruler guides, duplicate choreography, flocking and mouse avoidance.
- No `prefers-reduced-motion` override is introduced.

## Defaults

| Setting | Default | Role |
|---|---:|---|
| `speed` | 1.58× | Overall build tempo |
| `agentSpeed` | 1.72× | Worker movement |
| `typingSpeed` | 2.35× | Character-entry cadence |
| `typingFontFamily` | Arial | Initial input face |
| `typingInitialFontSize` | 18px | Entry size for large headings |
| `typingFontGrowMs` | 520ms | Step-up duration after typing |
| `buildPolicy` | `visible-viewport-only` | Build where the visitor can see |

## Regression results

All tests were run against the included local Chromium fixtures, not the live GitHub Pages repository.

| Scenario | Result | Evidence |
|---|---|---|
| Typing / format / hyperlink | PASS | 4/4 active text tasks used source anchors; 4/4 inline carets; 0 detached carets; 4/4 formats applied; 1 hyperlink task completed; no console errors |
| Source-anchor geometry | PASS | Maximum measured overlay anchor error: 0px in the typing fixture |
| Desktop, top-first | PASS | 17 initial viewport tasks completed and retained after scroll; no console errors |
| Desktop, bottom-first | PASS | Scroll restored to `y=1734` before boot; 22 initial completed tasks retained after scroll; no console errors |
| Mobile, top-first | PASS | 19 initial viewport tasks retained after scroll; no console errors |
| Mobile, bottom-first | PASS | Scroll restored to `y=1528` before boot; 27 initial completed tasks retained after scroll; no console errors |
| Static invariants | PASS | Source-anchored mode present; clone-based paragraph mirror absent; visible-viewport policy retained |
| JavaScript syntax | PASS | `node --check js/swarm-rebuild.js` |

The desktop-bottom runner had intermittent Playwright `EPIPE` shutdowns when scenarios were launched consecutively; the scenario itself passed when run in isolation. This is recorded as test-runner instability, not a page JavaScript error.

## Integration

1. Replace `js/swarm-rebuild.js` with the file from this release.
2. Keep the existing website HTML/CSS and the single engine script tag. Do not add a second engine instance.
3. Preserve `buildPolicy: 'visible-viewport-only'` and the current root selector unless the site shell changes.
4. Test the actual site at desktop and mobile widths, starting from both the top and bottom. Pay special attention to the hero heading, italic spans, long paragraphs, transformed text and nested scroll containers.

## Source and deployment status

This package was built from the v5.8.3 source package available in the working session. The provided GitHub branch URL (`everisteNoir/everisteNoir.github.io/tree/draft`) could not be fetched by the connected GitHub/web reader during this run, so this release has **not** been committed to that repository and has **not** been deployed to GitHub Pages. Compare the engine file with the current `draft` branch before replacing the repository asset if that branch has moved independently.

## Release history

- **v5.8.4** — replaces cloned paragraph typing with source-anchored grapheme spans; uses original Range coordinates for glyphs and caret; preserves source line-height through font growth; reprojects anchors immediately on scroll; exposes source-anchor diagnostics; removes obsolete clone-based helpers.
- **v5.8.3** — fit-safe Arial input for large headings; task-specific crosshair and pen cursors; pen anchors; duplicate modifier badge; mouse-avoiding flocking; faster scroll-driven worker fan-out.
- **v5.8.2** — removes duplicate insertion caret and synthetic frames around borderless sections; increases typing and agent tempo.
- **v5.8.1** — restores the v5.8.0 engine baseline and selectively integrates the v5.9.1 inline typing subsystem.
