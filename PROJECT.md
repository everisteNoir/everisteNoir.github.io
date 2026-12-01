# EveristeNoir Swarm Engine — Project Index

**Selected package:** `v6.0.10`

Project documentation is split into four maintained files:

- [`README.md`](README.md) — project overview, integration instructions, production configuration and test commands.
- [`CHANGELOG.md`](CHANGELOG.md) — full release history from v3.1 through v6.0.10, including the experimental v5.9.x line and the selected v6 DOM-native line.
- [`ENGINE-NOTES.md`](ENGINE-NOTES.md) — current source-DOM architecture, renderer boundary, scheduler, ruler, performance rules and historical notes.
- [`TEST-REPORT.md`](TEST-REPORT.md) — consolidated historical verification and v6.0.10 regression evidence, including dynamic DOM discovery and pause/resume/destroy lifecycle.

## Non-negotiable project rules

1. The original website is the authoritative design. The swarm may only reveal what the live DOM scan measured; it must never create a second page and force it to match the source.
2. Never trade source-site accuracy for animation polish or throughput.
3. Scan before building: DOM order, ancestry, computed style, exact geometry, grapheme Range rectangles, font size, baseline, clipping, links, media and scroll context.
4. Reveal the original elements, original text nodes and original media objects in place. Canvas may render agents, trails, rulers and tool marks only; it must never paint page content.
5. Build the restored visible viewport first. Keep offscreen unfinished layers pending and masked until they enter the viewport; preserve completed task state across scroll.
6. Preserve source font sizes and text anchors from the first glyph, including micro-copy below 7px. No artificial 18px entry phase or post-typing zoom.
7. Keep typing cadence independent from agent/build speed. Preserve the source-anchored caret, punctuation timing, corrections, formatting and hyperlink actions.
8. Type first in the computed website default font, white, upright and regular. Then visibly select each authored run and apply its font family, bold, italic and decoration on the original DOM owner. Do not drop the editor sequence to imitate a visual reference.
9. Agents remain luminous particles. Tool semantics are represented by small rings, ruler marks and selection details, not pointer silhouettes.
10. The horizontal top ruler and vertical left ruler slide in only when active measuring/alignment work requires them, then retract after the snap tail.
11. WebKit must use its source-anchored glyph fallback when CSS Custom Highlight painting is unreliable; never leave original text transparent without a visible fallback. Format selection must also visibly paint source-Range selection chrome before applying authored formatting.
12. No root opacity morph, page snapshot, cloned page tree, cloned media layer or canvas-rendered replacement page is permitted in the selected v6 line.

All project source, comments, tests, diagnostics and documentation are written in English.

## Release and deployment status

The v6.0.10 package is a locally verified package built in this working session. The GitHub `draft` branch has not been fetched, modified, committed or deployed here. Integrate and compare against the live branch before publishing.
