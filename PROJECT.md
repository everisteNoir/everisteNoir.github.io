# EveristeNoir Swarm Engine — Project Index

**Selected package:** `v6.0.5`

Project documentation is split into four maintained files:

- [`README.md`](README.md) — project overview, integration instructions, production configuration and test commands.
- [`CHANGELOG.md`](CHANGELOG.md) — full release history from v3.1 through v6.0.5, including the experimental v5.9.x line and the selected v6 DOM-native line.
- [`ENGINE-NOTES.md`](ENGINE-NOTES.md) — current source-DOM architecture, renderer boundary, scheduler, ruler, performance rules and historical notes.
- [`TEST-REPORT.md`](TEST-REPORT.md) — consolidated historical verification and v6.0.5 regression evidence.

## Non-negotiable project rules

1. The original website is the authoritative design. The swarm may only reveal what the live DOM scan measured; it must never create a second page and force it to match the source.
2. Never trade source-site accuracy for animation polish or throughput.
3. Scan before building: DOM order, ancestry, computed style, exact geometry, grapheme Range rectangles, font size, baseline, clipping, links, media and scroll context.
4. Reveal the original elements, original text nodes and original media objects in place. Canvas may render agents, trails, rulers and tool marks only; it must never paint page content.
5. Build the restored visible viewport first. Keep offscreen unfinished layers pending and masked until they enter the viewport; preserve completed task state across scroll.
6. Preserve source font sizes and text anchors from the first glyph, including micro-copy below 7px. No artificial 18px entry phase or post-typing zoom.
7. Keep typing cadence independent from agent/build speed. Preserve the inline source caret, punctuation timing, corrections, formatting and hyperlink actions.
8. Agents remain luminous particles. Tool semantics are represented by small rings, ruler marks and selection details, not pointer silhouettes.
9. The horizontal top ruler and vertical left ruler slide in only when active measuring/alignment work requires them, then retract after the snap tail.
10. No root opacity morph, page snapshot, cloned page tree, cloned media layer or canvas-rendered replacement page is permitted in the selected v6 line.

All project source, comments, tests, diagnostics and documentation are written in English.

## Release and deployment status

The v6.0.5 package is a locally verified package built in this working session. The GitHub `draft` branch has not been fetched, modified, committed or deployed here. Integrate and compare against the live branch before publishing.
