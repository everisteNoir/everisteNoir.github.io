# EveristeNoir Swarm Engine — Project Index

**Selected package:** `v5.8.9`

Project documentation is split into four maintained files:

- [`README.md`](README.md) — project overview, current integration instructions, configuration and test commands.
- [`CHANGELOG.md`](CHANGELOG.md) — full user-authored release history from v3.1 through v5.9.1, plus the selected v5.8.8–v5.8.9 maintenance branch.
- [`ENGINE-NOTES.md`](ENGINE-NOTES.md) — current v5.8.9 architecture, source-DOM handoff, viewport scheduler, typography, worker/ruler optimization, plus historical subsystem notes.
- [`TEST-REPORT.md`](TEST-REPORT.md) — historical verification from v3.4.1 and the current v5.8.8–v5.8.9 regression record.

## Non-negotiable project rules

1. The original website is the authoritative design. The swarm may only reproduce what the live DOM scan measured; it must never invent another layout and force it to match.
2. Never trade source-site accuracy for animation polish.
3. Scan before reconstructing: DOM order, computed style, exact geometry, grapheme Range boxes, font size, baseline, links/media, ancestry, clipping and scroll context.
4. Build the currently visible viewport first; preserve the restored scroll position and mask offscreen unfinished layers until they enter view.
5. Preserve exact source font sizes and text anchors from the first glyph, including micro-copy below 7px. No 18px entry phase and no post-typing zoom.
6. Agents remain luminous dots. Tool actions are expressed by guide rings/labels, not pointer silhouettes.
7. v5.8.9 hands directly to the original source DOM. Snapshot-to-DOM crossfade and per-task morph transitions are removed.
8. Edge rulers appear only while alignment/measurement work exists and retract after it finishes.

All source code, comments, tests and documentation in the project are written in English. The current local package has not been committed to the GitHub `draft` branch or deployed to Pages; the branch could not be fetched in this session.
