# EveristeNoir Swarm Engine v5.8.3

A stability-focused update built on the local v5.8.2 engine. This release concentrates on fitting the initial typing face to its measured text box and making each swarm agent's editing tool easier to recognize.

## What changed

### Structure heading and input-font fit

The typing mirror previously copied the source element's large computed font size while replacing its typeface with Arial. A heading that was designed for a large display face could therefore enter the typing pass too large for the construction box.

The mirror now:

1. Captures the computed font size, line height, letter spacing, word spacing, and text indent for the source/clone element pairs.
2. Starts large headings at 18px (regular, upright, white) before the character-by-character typing pass.
3. Measures the clone's actual text range against the live source element's bounding box, including width and height.
4. Applies a fit scale with a second measurement after reflow, so the Arial input face stays inside the authored box.
5. Steps up smoothly to the measured safe target size after typing is complete; formatting and link actions still happen after the text is typed.

The fit scale never enlarges beyond the source's computed size. The target is bounded by the live text box and a small configurable padding (`typingFitPadding`, default 6px).

The regression fixture uses a large two-line `A quiet pursuit / of structure.` heading. At 1100px viewport width, the browser measured an 850 × 196.44px source box, a 104.5px computed input-size target, and an 89.55px fit-safe target (scale 0.8569). The mirror begins at 18px and only grows after typing. These are fixture measurements, not a claim that every viewport or page has the same dimensions.

### Swarm cursor choreography

The following interaction patterns are independently implemented in this engine, informed by public descriptions of swarm-based page reconstruction:

- **Task-aware tools:** crosshair reticles for frame/media/control tasks, a pen nib for line tasks, and an arrow pointer for general interaction. The DOM insertion caret remains the only text insertion bar.
- **Pen path construction:** line tasks reveal a fixed anchor, a moving endpoint, and a short rubber-band preview while the pen worker is active.
- **Copy choreography:** repeated frames move from a master into the duplicate slot, show a modifier-plus badge during the drag phase, and display the measured gap.
- **Ruler/alignment workflow:** the existing top/left rulers, ticks, guides, coordinate labels, and baseline snapping remain in place.
- **Flocking:** separation, alignment, cohesion, curved approach paths, orbiting idle workers, and a soft pointer-avoidance field are combined. Idle workers yield more widely than workers performing a task.
- **Scroll response:** the available worker count scales with scroll velocity and queue depth; the scroll threshold for adding workers is now 280px/s.
- **Viewport-first scheduling:** unfinished off-screen tasks remain masked and resume from saved progress when they re-enter the visible region.

The public reference describes a pipeline based on a page blueprint, per-task cursor choreography, crosshair box drawing, progressive text entry, pen anchors, ruler guides, master/duplicate operations, and flocking. This release uses those behavioral ideas as design references; it does not copy their source code, cursor artwork, or assets.

## Default tuning

| Setting | Default | Purpose |
|---|---:|---|
| `speed` | 1.58 | Overall construction tempo |
| `agentSpeed` | 1.72 | Worker movement speed |
| `typingSpeed` | 2.35 | Character-entry speed multiplier |
| `agentCursors` | 8 | Maximum active cursor glyphs shown |
| `typingInitialFontSize` | 18 | Initial size for large heading input |
| `typingFontGrowMs` | 520 | Step-up duration after typing |
| `typingFitPadding` | 6 | Inner padding for measured text fitting |
| `buildPolicy` | `visible-viewport-only` | Build only where the visitor can see |

## Regression results

Chromium regression tests were run independently to isolate compositor/runner state. All five scenarios passed:

| Scenario | Result | Notes |
|---|---|---|
| Typing / format / hyperlink | PASS | 4/4 active text tasks used inline DOM typing and caret; 0 detached caret; 4/4 formats applied; 1 hyperlink action completed; no console errors |
| Desktop, top-first | PASS | 17 initially completed tasks retained after scroll; one viewport refresh; no console errors |
| Desktop, bottom-first | PASS | Scroll restoration to y=1734 before boot; 22 initially completed tasks retained; no console errors |
| Mobile, top-first | PASS | 19 initially completed tasks retained after scroll; no console errors |
| Mobile, bottom-first | PASS | Scroll restoration to y=1528 before boot; 27 initially completed tasks retained; no console errors |

Additional static checks passed for font-fit helpers, viewport-first scheduling, pointer avoidance, crosshair/pen task cursors, duplicate modifier badge, and version/config defaults. JavaScript syntax validation passed (`node --check`).

These tests use the included local regression fixtures. They do not constitute a live-site acceptance test on GitHub Pages.

## Integration

1. Keep the existing website HTML/CSS and replace the engine asset at `js/swarm-rebuild.js` with this release's `js/swarm-rebuild.js`.
2. Keep or merge the `window.EveristeNoirSwarmConfig` defaults from the included `index.html`. Do not add a second engine script tag.
3. Preserve `buildPolicy: 'visible-viewport-only'`; do not change the root selector unless the website shell has a different stable wrapper.
4. Test the real page at desktop and mobile widths, starting at both the top and bottom of the page. Pay particular attention to the hero `structure` heading, italic spans, long lines, and nested sections.

## Scope and limitations

- This package was produced from the v5.8.2 engine and local website fixture available in the working session.
- The supplied repository URL could not be fetched by the connected GitHub/web reader during this run, so this package has not been committed to `everisteNoir/everisteNoir.github.io` and the live GitHub Pages deployment has not been changed.
- If the repository's current `js/swarm-rebuild.js` differs from the local v5.8.2 baseline, compare/merge the engine file before deployment rather than overwriting unrelated site changes.
- The reference repository's public README describes its behavior but does not provide a reuse license. This implementation is an independent behavioral adaptation.

## Release history

- **v5.8.3** — measured input-font fitting; 18px heading entry and fit-safe step-up; task-specific crosshair and pen cursors; visible pen anchors; duplicate modifier badge; mouse-avoiding flocking; faster scroll-driven worker fan-out; default build/agent speeds normalized to 1.58×/1.72×.
- **v5.8.2** — removed duplicate insertion caret and synthetic frames around borderless sections; increased typing and agent tempo.
- **v5.8.1** — restored the v5.8.0 engine baseline and integrated the v5.9.1 inline DOM typing subsystem selectively.
