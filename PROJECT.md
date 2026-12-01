# EveristeNoir Swarm Engine — Project Index

**Selected package:** `v6.0.13`

Project documentation is split into four maintained files:

- [`README.md`](README.md) — project overview, integration instructions, production configuration and test commands.
- [`CHANGELOG.md`](CHANGELOG.md) — full release history from v3.1 through v6.0.13, including the experimental v5.9.x line and the selected v6 DOM-native line.
- [`ENGINE-NOTES.md`](ENGINE-NOTES.md) — current source-DOM architecture, renderer boundary, scheduler, ruler, performance rules and historical notes.
- [`TEST-REPORT.md`](TEST-REPORT.md) — consolidated historical verification and v6.0.13 regression evidence, including dynamic DOM discovery and pause/resume/destroy lifecycle.

## Non-negotiable project rules

1. The original website is the authoritative design. The swarm may only reveal what the live DOM scan measured; it must never create a second page and force it to match the source.
2. Never trade source-site accuracy for animation polish or throughput.
3. Scan before building: DOM order, ancestry, computed style, exact geometry, grapheme Range rectangles, font size, baseline, clipping, links, media and scroll context.
4. Reveal the original elements, original text nodes and original media objects in place. Canvas may render primary agent dots, rulers and temporary tool/selection marks only; it must never paint page content.
5. Build the restored visible viewport first. Keep offscreen unfinished layers pending and masked until they enter the viewport; suspend the exact progress/frontier and resume it without restarting. Retain WebKit glyph nodes/anchors across scroll suspension.
6. Preserve source font sizes and text anchors from the first glyph, including micro-copy below 7px. No artificial 18px entry phase or post-typing zoom.
7. Keep typing cadence independent from agent/build speed. Preserve the source-anchored caret, punctuation timing, corrections, formatting and hyperlink actions.
8. Type first in the computed website default font, white, upright and regular. Then visibly select each authored run and apply its font family, bold, italic and decoration on the original DOM owner. Do not drop the editor sequence to imitate a visual reference.
9. Agents remain crisp point dots with compact colored/white cores. Remove diffuse halos, secondary dust, satellites, ambient motes, trails, inter-particle links and diffuse radial glow sprites. Agents are crisp point cores; tool semantics are represented only by compact reticles, ruler marks and selection details, not pointer silhouettes.
10. The horizontal top ruler and vertical left ruler slide in only when active measuring/alignment work requires them, then retract after the snap tail.
11. WebKit must use its source-anchored glyph fallback when CSS Custom Highlight painting is unreliable; never leave original text transparent without a visible fallback. Format selection must also visibly paint source-Range selection chrome before applying authored formatting.
12. No root opacity morph, page snapshot, cloned page tree, cloned media layer or canvas-rendered replacement page is permitted in the selected v6 line.

All project source, comments, tests, diagnostics and documentation are written in English.

## Release and deployment status

The v6.0.13 package is a locally verified package built in this working session. The GitHub `draft` branch has not been fetched, modified, committed or deployed here. Integrate and compare against the live branch before publishing.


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


## v6.0.13 scroll-projection invariant

- For ordinary document scrolling, WebKit glyph and caret nodes stay at immutable local source coordinates; one wrapper transform applies the scroll delta. No per-glyph `left/top` rewriting occurs on normal window scroll. In-view 48 px scroll regression must return the same glyph to its original rectangle.
- A glyph created while the visitor is already scrolled uses the mirror's base scroll offset, so it does not receive the offset twice.
- Sticky/nested-scroll content uses the explicit `dynamic-range` path and continues to rely on measured source Range geometry.
- Offscreen suspension preserves the same mirror and resumes its exact source frontier; no task is replayed from zero.
