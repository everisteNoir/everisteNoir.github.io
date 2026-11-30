# EveristeNoir Swarm Engine — Project Handbook

> **Nguyên tắc bất biến:** **website gốc là bản thiết kế chuẩn; swarm chỉ tái hiện lại những gì đã quét được, không tự tạo ra một layout khác rồi cố gắng ép nó khớp với bản gốc.**

This is the single, cumulative project document. Keep architecture notes, integration instructions, decisions, research references, test procedures, and release history here. Do not create a separate report, changelog, engine-notes, or README for each version.

## 1. Project contract

The engine scans the real website before any reconstruction animation starts. The scan is the source of truth and produces an immutable blueprint of the measured page: DOM order, text graphemes and their `Range` rectangles, element bounds, computed styles, media, links, layout relationships, and scroll/viewport context.

The renderer is a visual overlay driven by the blueprint. It may animate the way a measured item is drawn or typed, but it must not synthesize a second paragraph flow, invent different box dimensions, or reflow the page and then try to align that alternative layout with the original. The actual page remains the canonical design and is revealed at handoff.

Non-negotiable sequence:

1. **Scan** the live DOM and open shadow roots that the current engine can inspect.
2. **Measure** document-space bounds and per-grapheme Range geometry before hiding or changing visibility.
3. **Blueprint** tasks and parent/child dependencies in source DOM order.
4. **Schedule** only tasks whose measured boxes intersect the current visible viewport frontier; scroll position is restored before initial scheduling.
5. **Reconstruct** each task using the immutable measured geometry. For text, each glyph is anchored to its original Range rectangle and the caret uses the original insertion boundary.
6. **Handoff** to the unmodified original website without introducing a replacement layout.

When a requested effect conflicts with the scanned geometry, preserve the source geometry. Do not "fix" the source by generating an alternative layout.

## 2. Architecture

- `js/everisteNoir-engine.js` — the standalone runtime engine.
- `index.html` — the current site integration and runtime configuration.
- `css/style.css` — site styling.
- `js/main.js` — site behavior, separate from the swarm engine.
- `tests/` — invariant tests, browser regression fixtures, and Chromium runner.

The engine uses a viewport-first task frontier, task dependency graph, worker pool, scroll-velocity fan-out, per-task progress, and a final particle handoff. Text tasks use source-anchored grapheme spans. The renderer is separate from the site DOM; it does not clone whole text blocks and let a second browser layout determine positions.

## 3. Source-anchored typography and Structure recognition

### 3.1 Text geometry

At scan time the engine segments text into grapheme clusters (`Intl.Segmenter` where available), records one DOM `Range` per grapheme, and captures each Range rectangle in document coordinates. The typing mirror positions every visible grapheme at that captured source coordinate. On viewport or nested-scroll changes it reprojects the same source anchor; it does not recreate paragraph wrapping.

The caret uses the next grapheme's leading edge or the final grapheme's trailing edge. The caret and glyphs share the same source coordinate system. A single DOM caret is used while DOM typing is active; duplicate canvas insertion bars are prohibited.

### 3.2 Structure/heading detection

The engine combines semantic evidence and visual hierarchy rather than relying only on `H1`–`H6`:

- semantic headings (`H1`–`H6`, `role="heading"`, `aria-level`);
- explicit data hints (`data-swarm-role`, `data-cs-role`, `data-swarm-text-role`);
- identifying names/classes containing heading, headline, title, hero, section-title, or structure;
- short text with a large font ratio relative to the page's base font;
- weight, uppercase treatment, block display, and breathing room.

The result includes confidence and the signals that caused classification. A semantic heading is treated as a heading even if its class is unfamiliar. A short display-sized non-semantic heading may also enter the character-typing path.

### 3.3 Font step-up and baseline lock

Large headings begin at the configured input size (default `18px`). The engine estimates baseline offsets from canvas font metrics, uses the source Range's vertical geometry as the baseline reference, and changes each glyph's font size while re-positioning it to the same source baseline. Source line geometry is retained; the engine does not let an Arial mirror create new line breaks.

Diagnostics include the measured box, source line count, heading confidence/signals, baseline pin state, initial and target font sizes, and anchor error.

## 4. Agent identity and choreography

Agents are **glowing dots**, not mouse-arrow silhouettes. Each worker has a colored luminous core, small white-hot center, a restrained halo, and a short bead-like trail. Satellite dots communicate swarm cohesion. The same point identity is preserved when idle, working, and gathering at the final lower-right constellation.

Tool semantics are shown around the light point, not by changing it into a cursor icon:

- box/media/control work: a small reticle/crosshair ring;
- line work: a pen-anchor ring and endpoint anchors;
- text selection/formatting: a restrained selection halo;
- duplication: `ALT + DRAG` marker;
- click/start: a short expanding ripple.

Motion uses a time-parameterized cubic Bezier approach path with a side arc, then hands over to spring steering. The spring uses near-critical damping; flocking combines separation, velocity alignment, and cohesion. A soft mouse-avoidance field prevents the dots from colliding with the visitor pointer. Scroll velocity brings more workers into the visible frontier, while the frame-time budget reduces active workers under load. Idle workers keep moving and eventually form the small bottom-right cluster.

## 5. Runtime configuration

Current defaults in the site integration:

| Setting | Current value | Meaning |
|---|---:|---|
| `speed` | `1.58` | Overall task/build pace |
| `agentSpeed` | `1.72` | Worker movement multiplier |
| `typingSpeed` | `2.35` | Character timing multiplier |
| `agentDots` | `8` | Limit for detailed task/tool overlays; the worker pool itself can scale dynamically up to `maxWorkers`. Legacy `agentCursors` remains an alias |
| `typingInitialFontSize` | `18` | Initial size for large/heading text |
| `typingFontGrowMs` | `520` | Font step-up duration after typing |
| `buildPolicy` | `visible-viewport-only` | Only build visible frontier tasks |
| `buildViewportMargin` | `0.035` | Small viewport prefetch margin |
| `glowIntensity` | `0.18` | Restrained halo intensity |

Prefer changing site configuration first. Do not fork the engine merely to change a site-specific speed value.

## 6. Integration

Use the engine asset name `js/everisteNoir-engine.js` in the page's script tag:

```html
<script src="js/everisteNoir-engine.js" defer></script>
```

Example configuration already lives in `index.html`. Preserve the initial source page and engine boot order. Do not insert generated layout markup into the source page. Do not set reduced-motion handling; the requested reconstruction effect runs on each page load.

To test locally:

```bash
node --check js/everisteNoir-engine.js
node tests/engine-invariants.test.cjs
python tests/run-playwright-regressions.py --only typing
python tests/run-playwright-regressions.py --only structure
python tests/run-playwright-regressions.py --only desktop-top
python tests/run-playwright-regressions.py --only desktop-bottom
python tests/run-playwright-regressions.py --only mobile-top
python tests/run-playwright-regressions.py --only mobile-bottom
```

The browser runner requires Python Playwright and an installed Chromium browser. Each scenario should be run in an isolated browser process to avoid carrying canvas/compositor state across cases.

## 7. External research and reuse boundaries

Research notes below distinguish observed public behavior from code reuse:

- **[gost1930/cursor-swarm-build](https://github.com/gost1930/cursor-swarm-build)** — MIT-licensed independent implementation. Its README describes curved cursor routes with natural speed profiles, subtle tremor/lean, click ripple, named cursor tags, critically damped auto-scroll springs, reading-order layers, route chains with pauses, and a 6–14 worker schedule. These are useful choreography ideas. EveristeNoir implements its own route/spring/dot renderer; do not copy the repository's code or assets wholesale.
- **[DhvanilPatel/swarm-cursors](https://github.com/DhvanilPatel/swarm-cursors)** — public README describes a DOM snapshot-to-blueprint pipeline, classification of boxes/text/lines/media/repeated siblings, parent/master dependencies, ruler snapping, crosshair boxes, pen lines, Alt-drag duplicates, viewport following, scroll-driven worker fan-out, and flocking. Its README credits substantial motion work to Joel Califa and the repository has no explicit license listed. Treat it as a behavioral reference only; do not copy code or artwork.
- **[surfsky/swarm-cursors-js](https://github.com/surfsky/swarm-cursors-js)** — an independent public implementation that documents a two-row lookahead, row-based task unlocking, a clear/rebuild/restore lifecycle, repeated sibling master/copy recognition, and flocking with separation/alignment/cohesion/mouse avoidance. This informs the scheduling and grouping roadmap; preserve EveristeNoir's stronger source-geometry invariant rather than adopting any clear/reflow technique that creates a second layout.
- **[califa/swarm-site](https://github.com/califa/swarm-site)** — original visual/motion reference previously identified in the project. Study the public demo and descriptions; do not copy source or assets unless an explicit license grants permission.

Research-derived techniques should be reimplemented independently and documented here. Do not present an unlicensed upstream animation engine as reusable source code.

## 8. Cumulative release history

- **v5.8.1** — restored the v5.8 baseline and integrated the v5.9.1 typing behavior selectively.
- **v5.8.2** — removed duplicate/faint caret and synthetic border treatment for transparent structure sections; increased typing, agent, and build speed.
- **v5.8.3** — added visual hierarchy signals for large headings, baseline-aware font fitting, and early dot/route choreography improvements.
- **v5.8.4** — replaced clone/reflow typing with source-anchored per-grapheme placement and source-boundary caret geometry.
- **v5.8.5** — codified the scan-first/source-of-truth principle; improved semantic + visual Structure detection and diagnostics; added baseline-locked heading step-up; changed all agent identities to glowing dots; added cubic Bezier approach routes and near-critically-damped spring steering; renamed the runtime asset to `js/everisteNoir-engine.js`; consolidated documentation into this file.
- **v5.8.6** — preserved the exact Vietnamese source-of-truth principle in the runtime header; retained heading-recognition evidence from blueprint scan through typing diagnostics; corrected `agentDots` documentation; added a dedicated regression for semantic headings, class-named Structure headings, and ordinary paragraphs; deepened external research notes on row unlocking, lookahead, repeated-sibling dependencies, worker fan-out, and flocking.

## 9. Verification record

The package is syntax-checked, invariant-tested, and browser-tested against the included regression fixtures. Results are recorded below for this release. These are fixture-level results, not a claim that GitHub Pages has been committed or deployed.

### v5.8.6 verification

All checks below were rerun against the files in this package. The browser tests use the included Chromium fixtures; they are not a live GitHub Pages deployment test.

| Check | Result | Recorded evidence |
|---|---|---|
| JavaScript syntax | PASS | `node --check js/everisteNoir-engine.js` |
| Engine invariants | PASS | All source-first, caret, viewport, typing, Structure, dot-agent, route, and compatibility assertions passed |
| Typing / caret geometry | PASS | 4/4 active text tasks used source anchors; maximum anchor error 0px; 4/4 inline carets; 0 detached carets |
| Structure recognition | PASS | Semantic H1 detected; non-semantic `.structure-title` detected with `heading-identity`; ordinary long paragraph correctly remained non-heading |
| Heading entry / growth | PASS | H1: 18px entry, 104.5px measured target; `.structure-title`: 18px entry, 66px measured target; both remained on source anchors with baseline error 0px |
| Format / link sequence | PASS | 5/5 format runs applied; 1/1 hyperlink task completed; pending formats 0; console errors 0 |
| Desktop top-first | PASS | 17/17 initial completed tasks retained after scrolling; average frame 4.60ms; console errors 0 |
| Desktop bottom-first | PASS | scroll restored to y=1734 before boot; 22/22 initial completed tasks retained; average frame 5.80ms; console errors 0 |
| Mobile top-first | PASS | 19/19 initial completed tasks retained after scrolling; average frame 3.84ms; console errors 0 |
| Mobile bottom-first | PASS | scroll restored to y=1528 before boot; 27/27 initial completed tasks retained; average frame 4.78ms; console errors 0 |

The typing fixture includes a class-named, non-semantic `Structure` title and a normal paragraph as a negative control. The classification test asserts that the title is detected and the paragraph is not. Measured values are fixture-specific, not fixed predictions for every website or viewport.

Do not mark the live site as verified until the package has been applied to the actual repository and tested on GitHub Pages.
