# EveristeNoir Swarm Engine — Project Handbook

> **Non-negotiable design principle:** **The original website is the authoritative design; the swarm may only reproduce what it has scanned and must never invent a separate layout and force it to match the original.**
>
> **Accuracy standard:** **Never trade source-site accuracy for visual animation polish.**

This is the single, cumulative project document. Keep architecture notes, integration instructions, decisions, research references, test procedures, and release history here. Do not create a separate report, changelog, engine-notes, or README for each version. All project-owned documentation, source comments, test labels, fixture instructions, and diagnostics must be written in English.

## 1. Project contract

The engine scans the real website before any reconstruction animation starts. The scan is the source of truth and produces an immutable blueprint of the measured page: DOM order, text graphemes and their `Range` rectangles, element bounds, computed styles, media, links, layout relationships, and scroll/viewport context.

The renderer is a visual overlay driven by the blueprint. It may animate the way a measured item is drawn or typed, but it must not synthesize a second paragraph flow, invent different box dimensions, or reflow the page and then try to align that alternative layout with the original. The actual page remains the canonical design and is revealed at handoff.

Non-negotiable sequence:

1. **Scan** the live DOM and open shadow roots that the current engine can inspect.
2. **Measure** document-space bounds and per-grapheme Range geometry before hiding or changing visibility.
3. **Blueprint** tasks and parent/child dependencies in source DOM order.
4. **Schedule** only tasks whose measured boxes intersect the current visible viewport frontier; scroll position is restored before initial scheduling.
5. **Reconstruct** each task using the immutable measured geometry. For text, each glyph is anchored to its original Range rectangle and the caret uses the original insertion boundary. Every glyph starts at its source computed font size; font-size scaling and post-typing zoom are prohibited.
6. **Handoff** to the unmodified original website without introducing a replacement layout.

When a requested effect conflicts with the scanned geometry, preserve the source geometry. Do not "fix" the source by generating an alternative layout.

## 2. Architecture

- `js/everisteNoir-engine.js` — the standalone runtime engine.
- `index.html` — the current site integration and runtime configuration.
- `css/style.css` — site styling.
- `js/main.js` — site behavior, separate from the swarm engine.
- `tests/` — invariant tests, browser regression fixtures, and Chromium runner.

The engine uses a viewport-first task frontier, a dependency-aware task graph, an adaptive 6/10 desktop or 4/6 compact worker pool, scroll-velocity fan-out, internal per-task clocks, and a final particle handoff. Ruler-guide rendering uses a small lifecycle registry rather than rescanning the complete task graph on every paint frame. Text tasks use source-anchored grapheme spans. The renderer is separate from the site DOM; it does not clone whole text blocks and let a second browser layout determine positions.

## 3. Source-anchored typography and Structure recognition

### 3.1 Text geometry

At scan time the engine segments text into grapheme clusters (`Intl.Segmenter` where available), records one DOM `Range` per grapheme, and captures each Range rectangle in document coordinates. The typing mirror positions every visible grapheme at that captured source coordinate. On viewport or nested-scroll changes it reprojects the same source anchor; it does not recreate paragraph wrapping. Font-size audit samples are retained as lightweight task diagnostics after the temporary glyph layer is removed, so QA can verify the first glyph without keeping the overlay alive.

The caret uses the next grapheme's leading edge or the final grapheme's trailing edge. The caret and glyphs share the same source coordinate system. A single DOM caret is used while DOM typing is active; duplicate canvas insertion bars are prohibited.

### 3.2 Structure/heading detection

The engine combines semantic evidence and visual hierarchy rather than relying only on `H1`–`H6`:

- semantic headings (`H1`–`H6`, `role="heading"`, `aria-level`);
- explicit data hints (`data-swarm-role`, `data-cs-role`, `data-swarm-text-role`);
- identifying names/classes containing heading, headline, title, hero, section-title, or structure;
- short text with a large font ratio relative to the page's base font;
- weight, uppercase treatment, block display, and breathing room.

The result includes confidence and the signals that caused classification. A semantic heading is treated as a heading even if its class is unfamiliar. A short display-sized non-semantic heading may also enter the character-typing path.

### 3.3 Source font-size lock and baseline preservation

Every glyph uses the source element's computed `font-size` from the very first visible character, including legitimate small text below 7px; the renderer must not impose a minimum visual size. There is no miniature entry phase, no font-size step-up, and no post-typing zoom. The input typing face may begin as Arial and remains upright/regular/white, but each glyph keeps its source pixel size, measured source anchor, and source baseline. Horizontal advance is fitted to the original Range width; font size is never animated. Formatting may change weight, style, and semantic emphasis after typing, but it must not change the scanned font size or source line geometry.

Diagnostics include the measured box, source line count, heading confidence/signals, font-size lock state, source font size, baseline pin state, and anchor error.

## 4. Agent identity and choreography

Agents are **glowing dots**, not mouse-arrow silhouettes. Each worker has a colored luminous core, small white-hot center, a restrained halo, and a short bead-like trail. Satellite dots communicate swarm cohesion. The same point identity is preserved when idle, working, and gathering at the final lower-right constellation.

Tool semantics are shown around the light point, not by changing it into a cursor icon:

- box/media/control work: a small reticle/crosshair ring;
- line work: a pen-anchor ring and endpoint anchors;
- text selection/formatting: a restrained selection halo;
- duplication: `ALT + DRAG` marker;
- click/start: a short expanding ripple.

Motion uses a time-parameterized cubic Bezier approach path with a side arc, then hands over to spring steering. The spring uses near-critical damping. During the short approach phase, the Bezier route is target-dominant and flock forces are disabled so nearby workers cannot block one another from reaching assigned layers; text workers dock within a 64px radius because glyphs themselves are already rendered at exact source anchors, while non-text workers use a 40px radius. Full separation, velocity alignment, and cohesion resume after arrival. A soft mouse-avoidance field prevents the dots from colliding with the visitor pointer. Scroll velocity brings more workers into the visible frontier, while the frame-time budget reduces active workers under load. Idle workers keep moving and eventually form the small bottom-right cluster.

## 5. Runtime configuration

Current defaults in the site integration:

| Setting | Current value | Meaning |
|---|---:|---|
| `speed` | `1.75` | Overall task/build pace |
| `agentSpeed` | `1.88` | Worker movement multiplier |
| `typingSpeed` | `2.50` | Character timing multiplier |
| `workers` | `6 desktop / 4 mobile` | Base concurrent worker pool |
| `maxWorkers` | `10 desktop / 6 mobile` | Adaptive concurrency ceiling; scroll velocity and queue depth may raise the active pool, while frame pressure lowers the active budget |
| `agentDots` | `8 desktop / 5 mobile` | Maximum concurrent detailed tool overlays; legacy `agentCursors` remains an alias |
| `fontSizePolicy` | `source-size-from-first-glyph` | Source computed font size is locked from the first typed character; post-typing zoom is disabled |
| `buildPolicy` | `visible-viewport-only` | Only build visible frontier tasks |
| `buildViewportMargin` | `0.035` | Small viewport prefetch margin |
| `workerBudgetMs` | `8.5 desktop / 7.5 mobile` | Tighter adaptive worker frame-time budget |
| `glowIntensity` | `0.18` | Restrained halo intensity |
| `idleFps` | `40` | Idle animation cadence; active construction remains frame-driven |
| `showHud` / `showInspector` / `showLiveStatus` | `false` | Hide decorative status panels and percentage readouts |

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

Run each browser scenario in a fresh process. This avoids carrying Chromium canvas/compositor state between independent fixtures and keeps the measurements comparable.

The browser runner requires Python Playwright and an installed Chromium browser. Run each scenario in its own process to avoid carrying canvas/compositor state across cases. The current v5.8.8 verification was run this way. Initial reveal is gated by completion of the restored viewport only; a worker assigned to an offscreen layer cannot block that viewport handoff.

## 7. External research and reuse boundaries

Research notes below distinguish observed public behavior from code reuse:

- **[gost1930/cursor-swarm-build](https://github.com/gost1930/cursor-swarm-build)** — MIT-licensed independent implementation. Its README describes curved cursor routes with natural speed profiles, subtle tremor/lean, click ripple, named cursor tags, critically damped auto-scroll springs, reading-order layers, route chains with pauses, and a 6–14 worker schedule. These are useful choreography ideas. EveristeNoir deliberately uses a smaller adaptive pool (6 base / 10 maximum on desktop; 4 / 6 on compact viewports) to reduce contention and frame pressure while retaining task-selection breadth, source-order dependencies, and frame-time adaptation.
- **[DhvanilPatel/swarm-cursors](https://github.com/DhvanilPatel/swarm-cursors)** — public README describes a DOM snapshot-to-blueprint pipeline, classification of boxes/text/lines/media/repeated siblings, parent/master dependencies, ruler snapping, crosshair boxes, pen lines, Alt-drag duplicates, viewport following, scroll-driven worker fan-out, and flocking. Its README credits substantial motion work to Joel Califa and the repository has no explicit license listed. Treat it as a behavioral reference only; do not copy code or artwork.
- **[surfsky/swarm-cursors-js](https://github.com/surfsky/swarm-cursors-js)** — its public README/demo describes an 8-cursor default (2–12 supported), a DOM/computed-style blueprint, five task classes (boxes, text, lines, media, repeats), row-by-row unlocking, master-before-copy dependencies, and flocking with separation, attraction, and pointer avoidance. Its clear/rebuild/restore lifecycle is not adopted because EveristeNoir must keep the real source layout authoritative. The useful parts are bounded concurrency, row-frontier scheduling, repeat dependencies, and distinct tool actions.
- **[yancongya/swarm-builder](https://github.com/yancongya/swarm-builder)** — describes a single `requestAnimationFrame` clock, an overlay that avoids changing the host DOM structure, and an automatic performance mode that removes decorative work on dense pages. EveristeNoir retains source measurements and functional task choreography; its v5.8.8 optimizations instead reduce worker contention, avoid empty neighbor scans, and lower decorative particle draw calls without discarding blueprint detail.
- **[califa/swarm-site](https://github.com/califa/swarm-site)** — the uploaded `swarm-site-main(1).zip` contains a compiled production bundle, not the original modular source tree. Inspection of the bundle and public demo confirms viewport/distance-aware task picking, queue/dependency-aware task availability, curved task-specific travel, crosshair/text/path/duplicate actions, and flock steering. Use it as a behavioral reference; do not copy its minified code or assets.

Research-derived techniques should be reimplemented independently and documented here. Do not present an unlicensed upstream animation engine as reusable source code.

## 8. Cumulative release history

- **v5.8.1** — restored the v5.8 baseline and integrated the v5.9.1 typing behavior selectively.
- **v5.8.2** — removed duplicate/faint caret and synthetic border treatment for transparent structure sections; increased typing, agent, and build speed.
- **v5.8.3** — added visual hierarchy signals for large headings, baseline-aware font fitting, and early dot/route choreography improvements.
- **v5.8.4** — replaced clone/reflow typing with source-anchored per-grapheme placement and source-boundary caret geometry.
- **v5.8.5** — codified the scan-first/source-of-truth principle; improved semantic + visual Structure detection and diagnostics; added an experimental baseline-locked heading step-up; changed all agent identities to glowing dots; added cubic Bezier approach routes and near-critically-damped spring steering; renamed the runtime asset to `js/everisteNoir-engine.js`; consolidated documentation into this file.
- **v5.8.6** — embedded the source-of-truth principle in the runtime header; retained heading-recognition evidence from blueprint scan through typing diagnostics; added regressions for semantic headings, class-named Structure headings, and ordinary paragraphs; expanded research notes on row unlocking, lookahead, repeated-sibling dependencies, worker fan-out, and flocking.
- **v5.8.7** — removed the 18px heading entry and post-typing zoom; every grapheme, including micro-copy below 7px, uses its source computed font size from the first character, with source Range anchoring and baseline locking. Increased the adaptive worker pool to 12/20 desktop and 8/14 compact viewports, increased the assignment candidate window, and raised build/agent/typing pace while retaining frame-budget throttling. Preserved lightweight font and geometry diagnostics after temporary overlay cleanup, corrected the font-audit key regression, and fixed viewport-local initial reveal so distant active tasks cannot block the visible frontier. Converted project documentation, comments, and test descriptions to English.
- **v5.8.8** — reduced concurrency to 6/10 desktop and 4/6 mobile; reduced scroll/queue fan-out sensitivity and tightened frame-time budgets; retires only trailing idle workers after a cooldown; cuts decorative satellites and avoids empty neighbor scans during target-dominant approach; removes the task progress rail and hyperlink progress bar and disables HUD/inspector/live-status chrome. Internal task clocks, queue candidate breadth, blueprint, geometry, typography, dependency graph, and viewport frontier remain intact.

## 9. Verification record

The package is syntax-checked, invariant-tested, and browser-tested against the included regression fixtures. These are fixture-level results, not a claim that GitHub Pages has been committed or deployed. The current release must pass the source-font-size lock regression (including a 6px micro-label), the lower-concurrency / frame-budget checks, progress-chrome absence, and viewport-local first-reveal gating.

### v5.8.7 verification (historical)

All checks below were rerun against the files in this package. The browser tests use the included Chromium fixtures; they are not a live GitHub Pages deployment test.

| Check | Result | Recorded evidence |
|---|---|---|
| JavaScript syntax | PASS | `node --check js/everisteNoir-engine.js` |
| Engine invariants | PASS | All source-first, caret, viewport, typing, Structure, dot-agent, route, and compatibility assertions passed |
| Typing / caret geometry | PASS | 5/5 text tasks used source anchors; maximum anchor error 0px; 5/5 inline carets; 0 detached carets; 5/5 format runs completed |
| Structure recognition | PASS | Semantic H1 detected; non-semantic `.structure-title` detected with `heading-identity`; ordinary long paragraph correctly remained non-heading |
| Source font-size lock | PASS | First glyphs: H1 104.5/104.5px, custom Structure heading 66/66px, body 18/18px, small label 14/14px, micro-label 6/6px; source and rendered values match; no zoom phase is scheduled |
| Format / link sequence | PASS | 5/5 format runs applied; 1/1 hyperlink task completed; pending formats 0; console errors 0 |
| Desktop top-first | PASS | 17/17 initial completed tasks retained after scrolling; average frame 5.56ms; 12 base / 20 maximum workers; 13 workers initialized; console errors 0 |
| Desktop bottom-first | PASS | scroll restored to y=1734 before boot; 22/22 initial completed tasks retained; average frame 7.17ms; 12 base / 20 maximum workers; 13 workers initialized; console errors 0 |
| Mobile top-first | PASS | 19/19 initial completed tasks retained after scrolling; average frame 4.29ms; 8 base / 14 maximum workers; 9 workers initialized; console errors 0 |
| Mobile bottom-first | PASS | scroll restored to y=1528 before boot; 27/27 initial completed tasks retained; average frame 6.48ms; 8 base / 14 maximum workers; 9 workers initialized; console errors 0 |

The typing fixture includes a class-named, non-semantic `Structure` title and a normal paragraph as a negative control. The classification test asserts that the title is detected and the paragraph is not. The 6px micro-label is a minimum-size regression: its first glyph must remain 6px rather than being silently enlarged. Audit data persists after temporary overlay cleanup. Initial viewport exposure waits for visible tasks only and releases offscreen assignments first. Measured values are fixture-specific, not fixed predictions for every website or viewport.

Do not mark the live site as verified until the package has been applied to the actual repository and tested on GitHub Pages.



### v5.8.8 verification

The v5.8.8 verification was run against the included package fixtures using a fresh Chromium process per scenario. Worker counts are asserted at 6/10 desktop and 4/6 mobile; status panels and visual progress bars are disabled; typing/anchor/font locks and original source scan invariants remain unchanged.

| Check | Result | Recorded evidence |
|---|---|---|
| JavaScript syntax | PASS | `node --check js/everisteNoir-engine.js` |
| Python runner syntax | PASS | `python -m py_compile tests/run-playwright-regressions.py` |
| Engine invariants | PASS | All scan-first, source geometry, typing, caret, Structure, agent, worker, and progress-chrome assertions passed |
| Typing / caret geometry | PASS | 5/5 text tasks source-anchored; maximum anchor error 0px; 5/5 inline carets; 0 detached carets; 5/5 format runs applied; 1/1 hyperlink completed; console errors 0 |
| Source font-size lock | PASS | First glyphs match source: H1 104.5px, custom Structure heading 66px, body 18px, label 14px, micro-label 6px; no font-size zoom phase |
| Progress UI | PASS | HUD, inspector, live-status panel, task progress rail, and hyperlink progress bar are disabled; internal task progress and completion state remain active |
| Desktop top-first | PASS | 6 workers initialized (6 base / 10 max); 17/17 initial completed tasks retained after scrolling; average frame 3.45ms; console errors 0 |
| Desktop bottom-first | PASS | Scroll restored to y=1734 before boot; 6 workers initialized; 22/22 initial completed tasks retained; average frame 4.60ms; console errors 0 |
| Mobile top-first | PASS | 4 workers initialized (4 base / 6 max); 19/19 initial completed tasks retained; average frame 2.57ms; console errors 0 |
| Mobile bottom-first | PASS | Scroll restored to y=1528 before boot; 4 workers initialized; 27/27 initial completed tasks retained; average frame 3.73ms; console errors 0 |

The frame measurements are fixture observations on the test runner, not guarantees for every device. The task-guide registry and indexed worker loop pass source invariants; guide candidate selection no longer filters or sorts the full task list each animation frame. Compared with the v5.8.7 fixture record, the v5.8.8 averages were lower in all four tested viewport scenarios. The scheduler retains the full 128-task candidate window; the performance reduction comes from fewer concurrent workers, bounded worker fan-out, idle-worker retirement, reduced decorative draw work, skipping empty neighbor scans during target-dominant approach, a lifecycle-indexed guide renderer, removal of a per-frame worker-array allocation, and removal of non-essential status/progress rendering. No source measurements, typography, parent/child dependencies, queue candidate breadth, or viewport rules were reduced.

The uploaded `swarm-site-main(1).zip` is a compiled production bundle rather than the original modular source tree. It was inspected directly and used as behavioral research. In the bundle, available tasks are gated by a moving viewport frontier and completed dependencies; `pick()` prioritizes tasks inside the viewport, then nearby tasks above it, and adds distance from the agent. Each cursor owns a short action generator for travel, click, wait, type, path, rectangle, guide, duplicate, or text-edit work. Travel uses eased progress plus a perpendicular sinusoidal bend, while the worker manager grows from scroll velocity and queue depth, rate-limits spawns, and retires idle surplus agents. The flock uses separation, velocity alignment, cohesion, and pointer avoidance around a moving target. EveristeNoir independently applies relevant scheduling and choreography concepts while retaining its own immutable source-geometry blueprint; no compiled source, code, or artwork was copied.

Do not mark the live site as verified until the package has been applied to the actual repository and tested on GitHub Pages.
