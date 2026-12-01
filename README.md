# EveristeNoir Swarm Engine — README

**Current package:** `v5.8.9` · **Runtime:** vanilla JavaScript · **Target:** static sites and GitHub Pages

EveristeNoir is a source-DOM-first reconstruction engine. It measures the actual website, builds a geometry and typography blueprint from that scan, and animates a small swarm of luminous agents over the measured regions. The source page remains the only design authority and remains the final interactive page.

> **Non-negotiable accuracy rule:** The original website is the authoritative design. The swarm may reconstruct only what it has scanned; it must never invent a second layout and force that layout to imitate the source. Never trade source-site accuracy for animation polish.

## Current release at a glance

- **Direct source-DOM handoff:** no blueprint snapshot crossfade, no per-task fade-to-source morph, and no second layout replacing the source DOM.
- **Viewport-first build:** the browser-restored viewport is reconstructed first. Offscreen unfinished layers stay masked until their own viewport turn; completed layers retain their state when revisited.
- **Source-anchored typography:** glyphs use the measured source font size and Range anchors from the first character, including small text; baselines are pinned and post-typing zoom is disabled.
- **Faithful editing sequence:** typing retains its independent cadence, caret, typo correction, delayed formatting, semantic phrase color review, and hyperlink-tool pass.
- **On-demand edge rulers:** rulers and alignment guides slide in only while a measured task needs alignment, then retract after the guide tail expires. They are not an always-on edge frame.
- **Lower adaptive ceiling:** `6 / 8` workers desktop and `4 / 5` compact viewport (base / maximum). Worker rendering remains bounded by the frame-time budget.
- **No progress UI:** HUD, inspector, live status, task progress rail and hyperlink progress bar are disabled. Internal progress state and diagnostics remain available.
- **Persistent ambient swarm:** after build completion, the real page is visible and interactive while a restrained particle field continues to move.

## Package layout

```text
README.md                 Integration and project overview
CHANGELOG.md               Complete version history and branch lineage
ENGINE-NOTES.md            Current architecture plus historical subsystem notes
TEST-REPORT.md             Consolidated test history and v5.8.9 verification
PROJECT.md                 Documentation index and non-negotiable project rules
index.html                 Sample integration page
css/style.css              Sample site's visual styles
js/main.js                 Sample site interactions
js/everisteNoir-engine.js  Current v5.8.9 engine
tests/                     Node invariants and Chromium regression fixtures
```

## Install on GitHub Pages

Copy `index.html`, `css/`, and `js/` into the site root, or copy only the engine asset and integration snippet into an existing static site. Do not replace the site's existing content with the sample page. Keep the original semantic page in the live DOM.

Place the configuration before the engine script and load the engine once, after the site's CSS:

```html
<script>
  const compact = window.matchMedia('(max-width: 700px)').matches;
  window.EveristeNoirSwarmConfig = {
    root: '[data-site-shell], main, body',
    version: '5.8.9',
    buildPolicy: 'visible-viewport-only',
    buildViewportMargin: 0.035,
    workers: compact ? 4 : 6,
    maxWorkers: compact ? 5 : 8,
    speed: 2.3,
    agentSpeed: 2.4,
    typingSpeed: 2.5,
    workerBudgetMs: compact ? 7.5 : 8.5,
    agentDots: compact ? 5 : 8,
    idleFps: 36,
    glowIntensity: 0.18,
    showHud: false,
    showInspector: false,
    showLiveStatus: false,
    showGuides: true,
    continuousIdle: true
  };
</script>
<script src="js/everisteNoir-engine.js" defer></script>
```

The included `index.html` already has this configuration. Prefer changing the site-level configuration instead of forking engine internals. Do not add a second engine instance. Do not add a visitor-facing skip button. The requested animation runs on every page load and intentionally does not consult `prefers-reduced-motion`.

### Worker and pace settings

| Setting | Desktop | Compact viewport | Purpose |
|---|---:|---:|---|
| Base workers | 6 | 4 | Initial concurrent agents |
| Maximum workers | 8 | 5 | Adaptive concurrency ceiling, lower than v5.8.8's 10 / 6 |
| Detailed agent dots | 8 | 5 | Maximum detailed tool/dot overlays |
| Build speed | 2.3 | 2.3 | Non-typing task progress multiplier |
| Agent speed | 2.4 | 2.4 | Travel/steering pace |
| Typing speed | 2.5 | 2.5 | Preserved independent character cadence |
| Worker frame budget | 8.5 ms | 7.5 ms | Adaptive workload control |
| Idle frame rate | 36 fps | 36 fps | Lower-cost ambient cadence |

The 5.8.9 tuning restores the initial 6 / 4 pool after a measured throughput regression with 5 / 3, while keeping the adaptive maximum lower than v5.8.8. Text typing is not accelerated by the global build multiplier.

## Accuracy and behavior contract

1. Scan the live DOM before starting construction: DOM order, computed styles, exact boxes, text Range rectangles, font size and baseline, links/media, ancestry, clipping and scroll context.
2. Keep the scan blueprint immutable during the build. Refresh only the geometry or subtrees that actually changed; do not invent a detached page layout.
3. Prioritize the current visible viewport and preserve restored scroll position. Do not pre-build unseen sections.
4. Keep all source text at its measured font size from its first glyph, including micro-copy below 7px. Never add an 18px entry phase or a post-typing zoom.
5. Use inline caret/text progress anchored to the same scanned text flow; preserve the existing character, spacing and punctuation cadence.
6. Keep agents as luminous dots with restrained halos. Tool semantics belong in rings, guide marks and small labels, not pointer-arrow silhouettes.
7. Expose the original source DOM directly when a layer is finished. No snapshot-to-DOM fade or per-layer opacity morph is part of v5.8.9.
8. Draw rulers only around active or recently snapped guide tasks. Retract them when no measured alignment work remains.

## Runtime API

```js
EveristeNoirSwarm.version
EveristeNoirSwarm.state
EveristeNoirSwarm.progress
EveristeNoirSwarm.taskCount
EveristeNoirSwarm.completedCount
EveristeNoirSwarm.workerCount
EveristeNoirSwarm.pendingCount
EveristeNoirSwarm.taskStates
EveristeNoirSwarm.agents
EveristeNoirSwarm.supervisors
EveristeNoirSwarm.metrics
EveristeNoirSwarm.refresh()
EveristeNoirSwarm.add(elementOrSelector, optionalMode)
EveristeNoirSwarm.setSpeed(1.25)
EveristeNoirSwarm.pause()
EveristeNoirSwarm.resume()
EveristeNoirSwarm.destroy()
```

Useful v5.8.9 diagnostics include `metrics.handoffMode`, `metrics.morphTransitionCount`, `metrics.livePageExposed`, `metrics.averageFrameMs`, `metrics.lastFrameCostMs`, `metrics.rulerVisible`, `metrics.rulerProgress`, plus task-level source font, baseline, anchor, format and hyperlink records.

## Optional semantic hints

Ordinary styled HTML is discovered automatically. Hints are optional:

```html
<h2 data-cs="type">A heading</h2>
<p data-cs="words">Longer text content.</p>
<img src="diagram.png" alt="Diagram" data-cs="media">
<button data-cs="pop">Open</button>
<aside data-cs="skip">Exclude this subtree from reconstruction.</aside>
<p>Study <span data-swarm-emphasis>deliberate structure</span>.</p>
```

Existing anchors (`<a href="...">`) can receive the link-tool animation. Plain URL-looking text is not converted into a link because it has no authoritative destination. Use `data-no-swarm-duplicate` to opt a repeated frame out of master/copy grouping.

## Test locally

Requirements: Node.js, Python 3, Playwright and Chromium.

```bash
node --check js/everisteNoir-engine.js
node tests/engine-invariants.test.cjs
python -m py_compile tests/run-playwright-regressions.py
python tests/run-playwright-regressions.py --only desktop-top
python tests/run-playwright-regressions.py --only desktop-bottom
python tests/run-playwright-regressions.py --only mobile-top
python tests/run-playwright-regressions.py --only mobile-bottom
python tests/run-playwright-regressions.py --only typing
python tests/run-playwright-regressions.py --only structure
python tests/run-playwright-regressions.py --only handoff-ruler
```

Run the browser scenarios as separate processes. Each test launches a fresh Chromium instance to isolate canvas/compositor state.

## Known limits

Closed Shadow DOM, cross-origin iframe internals, protected video surfaces and the internal drawing commands of arbitrary Canvas/WebGL content are not inspectable by ordinary page JavaScript. Repeated-block matching is heuristic and uses sibling tag/class structure. This is a visual reconstruction overlay, not a functional clone of the host application; the original website scripts, links and interactive state remain in the original DOM.

## Release lineage

The repository contains an earlier experimental v5.9.0–v5.9.1 line. Those notes remain in the historical appendices and release log, but the package shipped here is **v5.8.9**, built from the selected v5.8.8 baseline because that line best preserves the scan-first geometry, source-anchored typography and exact source-DOM handoff requirements. Consult `CHANGELOG.md` for the complete v3.1–v5.9.1 history and the selected v5.8 maintenance branch.

## Source and deployment status

This package has been built locally from the v5.8.8 package and the supplied `swarm-site-main(1).zip` reference. The GitHub `draft` branch could not be fetched in this session, so these files have **not** been committed to `everisteNoir/everisteNoir.github.io` and have **not** been deployed to GitHub Pages. Compare the engine asset with the current branch before replacing a remote file.


The prior v5.9.x behavior is retained as historical context in `CHANGELOG.md` and `ENGINE-NOTES.md`. Use only the v5.8.9 configuration in this README when integrating the current package.
