# Dot Swarm Engine — Project Index

**Selected package:** `v6.1.1`

Project documentation is split into four maintained files:

- [`README.md`](README.md) — project overview, integration instructions, production configuration and test commands.
- [`CHANGELOG.md`](CHANGELOG.md) — full release history from v3.1 through v6.1.1, including the experimental v5.9.x line and the selected v6 DOM-native line.
- [`ENGINE-NOTES.md`](ENGINE-NOTES.md) — current source-DOM architecture, renderer boundary, scheduler, ruler, performance rules and historical notes.
- [`TEST-REPORT.md`](TEST-REPORT.md) — consolidated historical verification and v6.1.1 regression evidence, including dynamic DOM discovery and pause/resume/destroy lifecycle.

## Non-negotiable project rules

1. The original website is the authoritative design. The swarm may only reveal what the live DOM scan measured; it must never create a second page and force it to match the source.
2. Never trade source-site accuracy for animation polish or throughput.
3. Scan before building: DOM order, ancestry, computed style, exact geometry, grapheme Range rectangles, font size, baseline, clipping, links, media and scroll context.
4. Reveal the original elements, original text nodes and original media objects in place. Canvas may render primary agent dots, rulers and temporary tool/selection marks only; it must never paint page content.
5. Build the restored visible viewport first. Keep offscreen unfinished layers pending and masked until they enter the viewport; suspend the exact progress/frontier and resume it without restarting. Retain WebKit glyph nodes/anchors across scroll suspension.
6. Preserve source font sizes and text anchors from the first glyph, including micro-copy below 7px. No artificial 18px entry phase or post-typing zoom.
7. Keep typing cadence independent from agent/build speed. Preserve the source-anchored caret, punctuation timing, corrections, formatting and hyperlink actions.
8. Type first in the computed website default font, upright and regular, using `#111111` in light mode or `#FFFFFF` in dark mode by default. Then visibly select each authored run and apply its font family, bold, italic and decoration on the original DOM owner. Do not drop the editor sequence to imitate a visual reference.
9. Agents remain crisp point dots with compact colored/white cores. Remove diffuse halos, secondary dust, satellites, ambient motes, trails, inter-particle links and diffuse radial glow sprites. Agents are crisp point cores; tool semantics are represented only by compact reticles, ruler marks and selection details, not pointer silhouettes.
10. The horizontal top ruler and vertical left ruler slide in only when active measuring/alignment work requires them, then retract after the snap tail. Their dark graphite v6.0.x palette is invariant across light and dark themes; no ruler fill, label, tick or marker may read the page theme palette.
11. WebKit must use its source-anchored glyph fallback when CSS Custom Highlight painting is unreliable; never leave original text transparent without a visible fallback. Format selection must also visibly paint source-Range selection chrome before applying authored formatting.
12. No root opacity morph, page snapshot, cloned page tree, cloned media layer or canvas-rendered replacement page is permitted in the selected v6 line.

All project source, comments, tests, diagnostics and documentation are written in English.

## Release and deployment status

The v6.1.1 project is a locally prepared source release. The remote GitHub `draft` branch has not been modified, committed or deployed from this session.


## v6.0.12 acceptance invariants

- Scroll-away is a suspension, not a reset: `progress`, `sourceVisibleCount`, typing/caret frontiers and renderer state are captured exactly.
- Scroll-return starts from the saved frontier. A WebKit glyph node that existed before suspension remains the same DOM object and returns at the same source-anchored rectangle.
- The same invariant applies to frame/media tasks, not only text tasks.
- Secondary dust/satellite/trail/orbit particle effects are absent. The core agent dots and concrete tool marks remain. Ambient agents still move without requiring scroll.
- Changes to original website content remain observable. Only engine-owned style mutations are normalized out of task identity; this is not a blanket suppression of author mutations.


## v6.0.12 acceptance additions

- The regression suspends text and frame tasks at a measured mid-task checkpoint (progress >= 0.47), not merely during the first few characters.
- Offscreen progress and visible grapheme frontier remain frozen; returning resumes at the exact saved normalized progress and character boundary.
- WebKit keeps the same glyph node and source-anchored position across repeated scroll-away/return cycles. Blink and Gecko keep their original Range highlight/caret frontier and do not replay earlier characters.
- Agent visuals contain only crisp primary point cores and compact active-tool reticles. Diffuse glow sprites, satellites, dust, ambient motes, detached sparks, trails and inter-particle links are absent.


## v6.0.14 scroll-projection invariant

- For ordinary document scrolling, WebKit glyph and caret nodes stay at immutable local source coordinates; one wrapper transform applies the scroll delta. No per-glyph `left/top` rewriting occurs on normal window scroll. In-view 48 px scroll regression must return the same glyph to its original rectangle.
- A glyph created while the visitor is already scrolled uses the mirror's base scroll offset, so it does not receive the offset twice.
- Sticky/nested-scroll content uses the explicit `dynamic-range` path and continues to rely on measured source Range geometry.
- Offscreen suspension preserves the same mirror and resumes its exact source frontier; no task is replayed from zero.

## v6.0.14 typography invariant

A glyph is never measured before its current text and complete font descriptor are applied. Font readiness is checked against the browser FontFaceSet; explicit web fonts must be loaded, while available platform/system fonts do not require a synthetic FontFace entry. After a style commit the existing glyph node is refit to the immutable source Range geometry before the next visible frame.


## v6.0.15 acceptance invariants

- WebKit glyph fallback always installs the source-text mask before a glyph is shown; source text and glyph overlay must never paint simultaneously. The original source text node remains unchanged and is revealed exactly once at handoff.
- WebKit selection is painted as continuous line-grouped rectangles derived from source Range anchors, below the glyph layer and inside the same scroll-projected wrapper.
- Font commit is atomic: wait for the intended font, apply the full OpenType descriptor, measure the current glyph content, refit the same glyph node to its immutable source anchor/baseline, and do not crossfade or create replacement glyphs.
- Engine-authored mask and typography mutations are normalized in task signatures; they must not trigger a false blueprint refresh or reset text progress. Genuine author content/layout mutations remain observable.
- Offscreen tasks freeze exact progress and text/caret frontiers. WebKit preserves the existing glyph node; Blink/Gecko preserve their source Range frontier. Returning resumes from the saved checkpoint.
- The five existing Markdown documents are maintained in place; no additional `.md` files are part of this release.


## v6.0.16 acceptance invariants

- Keep the source DOM as the only page-content renderer; the canvas may draw tool marks only.
- Keep visible-viewport scheduling and exact offscreen suspend/resume.
- Accelerate keystrokes and shorten post-typing/editor phases without separating the caret from its source text frontier.
- Keep the WebKit source-anchored glyph fallback and atomic font readiness/fit transaction.
- Canvas additions must be short-lived, active-task scoped and limited to crop, vector, transform, dimension and text-tool marks; no dust, satellites, trails or large page-copy panels.
- Prefer `DotSwarmEngine` / `DotSwarmEngineConfig`; retain the old EveristeNoir API names as aliases.


## v6.1.1 acceptance invariants

- Build text color defaults to `#111111` in light mode and `#FFFFFF` in dark mode. A valid explicit `buildTextColor` remains a fixed override; separate per-theme override settings remain supported.
- A theme toggle is a palette/presentation transaction. It must not rebuild the task graph or replay completed tasks; ResizeObserver may still remeasure real layout changes.
- The viewport-edge ruler uses only `RULER_PALETTE`; no part of its panel, labels, ticks or target marker may branch on `activeThemeName` or use the page palette. `metrics.rulerColorMode` must equal `fixed-dark-instrument`.
- The bundled portfolio must contain no Platonic-solid gallery, polyhedron vertex/edge generator, `data-solid` renderer or hero polyhedron. The 2D Euclidean compass construction and Tetractys are allowed.
- The portfolio remains anonymous, English-only, and features DDpdf as its single project with GitHub as its only public channel.
- The complete `README.md`, `CHANGELOG.md`, `ENGINE-NOTES.md`, `PROJECT.md` and `TEST-REPORT.md` are required in every full project archive. Historical release notes through v6.0.16 must be retained when v6.1.x notes are appended.


## Documentation preservation

The full `README.md`, `CHANGELOG.md`, `ENGINE-NOTES.md`, `PROJECT.md` and `TEST-REPORT.md` are required in every full project package. The complete historical development notes through v6.0.16 must remain intact when v6.1.x notes are appended; do not replace the long-form history with a short release-only changelog.
