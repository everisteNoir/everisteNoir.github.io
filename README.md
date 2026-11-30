# EveristeNoir Swarm Engine — Consolidated Integration Guide (through v5.9.1)

A standalone, framework-free, DOM-aware visual reconstruction engine for static websites and GitHub Pages. This guide consolidates all integration instructions, configuration references, semantic HTML hints, runtime APIs, and subsystem guides from `v5.5.0` through `v5.9.1`.

---

# Part I — Current Integration Guide (v5.9.1)

An original DOM-aware visual reconstruction engine. The live website remains the design source: the engine reads its DOM, computed styles and geometry, reconstructs the visible region with a geometric swarm, then hands completed layers back to the original interactive DOM.

## What's new in v5.9.1

### Inline caret and real progressive typing

- The caret is a zero-width inline insertion marker with a 2px left border. It belongs to the same text flow and line box as the characters.
- The caret no longer sweeps ahead on a separate track. It stays immediately after the last committed grapheme.
- The typing mirror inserts each committed grapheme into cloned DOM text nodes. Untyped characters are not present behind a transparent mask.
- Character, whitespace and punctuation timing, typo hold, Backspace correction, idle wait and blink remain state-machine driven.

### Hyperlink editing gesture

Existing semantic links (`<a href="...">`) receive a visible editing pass after their text has been typed: select text → open Insert Link → paste destination → apply hyperlink. The exact DOM layer is held back until the link gesture completes, after which the original live anchor is revealed and remains clickable.

Only real anchors are recognized. Bare URL-looking text is not automatically converted because the destination cannot be inferred reliably. Executable or unsupported URL schemes are ignored.

### Repeated blocks

Repeated sibling frames with matching tag/class signatures can reuse the first frame as a master. The copy animates from the master's geometry to the measured destination and displays COPY BLOCK → DRAG COPY → PASTE / ALIGN. Text/media descendants are dependency-gated until the frame lands. Add `data-no-swarm-duplicate` to opt out on a specific block.

## Existing behavior retained

- Viewport-first reconstruction: unseen regions remain masked until they enter view.
- Scroll does not rebuild the persistent task graph.
- The page's original DOM remains authoritative; no page reload or DOM replacement is performed.
- Ruler/alignment guides, typography fitting, phrase-level semantic emphasis, low-glow motes and stable ambient handoff remain in place.

## Install

1. Copy `js/swarm-rebuild.js` into your website's `js/` directory.
2. Load it after page CSS.
3. Set the reconstruction root before the engine loads:

```html
<script>
  window.EveristeNoirSwarmConfig = {
    root: 'body',
    buildPolicy: 'visible-viewport-only',
    buildViewportMargin: 0.035,
    workers: 6,
    maxWorkers: 12,
    workerBudgetMs: 9.5,
    initialViewportMorphMs: 360,
    taskMorphMs: 190,
    glowIntensity: 0.18,
    showHud: true,
    showGuides: true,
    continuousIdle: true
  };
</script>
<script src="js/swarm-rebuild.js" defer></script>
```

`root` may be a selector, Element or ShadowRoot. A dedicated `[data-site-shell]` is useful when external widgets or fixed portals should be excluded.

## Runtime API

```js
EveristeNoirSwarm.version
EveristeNoirSwarm.state
EveristeNoirSwarm.progress
EveristeNoirSwarm.taskCount
EveristeNoirSwarm.completedCount
EveristeNoirSwarm.workerCount
EveristeNoirSwarm.pendingCount
EveristeNoirSwarm.metrics
EveristeNoirSwarm.taskStates
EveristeNoirSwarm.agents
EveristeNoirSwarm.supervisors
EveristeNoirSwarm.refresh()
EveristeNoirSwarm.add(elementOrSelector, optionalMode)
EveristeNoirSwarm.setSpeed(1.25)
EveristeNoirSwarm.pause()
EveristeNoirSwarm.resume()
EveristeNoirSwarm.destroy()
```

The new `taskStates` diagnostics include hyperlink progress/tool stage and repeated-frame master/parent identifiers.

## Optional HTML hints

```html
<h2 data-cs="type">Heading</h2>
<p data-cs="words">Longer text content.</p>
<img src="diagram.png" alt="Diagram" data-cs="media">
<button data-cs="pop">Open</button>
<aside data-cs="skip">Do not reconstruct this subtree</aside>
```

Use `data-no-swarm-duplicate` to disable repeated-frame copying on an individual element.

## Tests

Requires Python 3 and Playwright:

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/run-regressions.py --suite typing
python tests/run-regressions.py --suite features
python tests/run-regressions.py --case desktop-top
python tests/run-regressions.py --case mobile-top
```

The runner uses a system Chromium executable when available. The included v5.9.1 report records the exact test cases executed in this patch release.

## Known limits

- Closed Shadow DOM and cross-origin iframe internals cannot be inspected by ordinary page JavaScript.
- WebGL/canvas, protected video frames and cross-origin media may need a placeholder or browser-provided snapshot.
- The engine reconstructs visible DOM geometry and styling; it is not a pixel-perfect browser screenshot clone or a second running copy of the site application.
- Repeated-frame grouping is heuristic and relies on sibling tag/class similarity. The live DOM is never cloned or replaced.
- Hyperlink animation requires an authored semantic anchor (`<a href>`); plain text URLs are not auto-linked.

---

# Part II — Core Subsystem Guides & Extended Configuration (v5.5.0 – v5.9.0)

## v5.9.0 — Core Behavior, Timing Table & Clean-Room Reference Note

An original DOM-aware visual reconstruction engine for the EveristeNoir site. It takes the existing website as the design source, snapshots the live DOM and computed styles, rebuilds the visible region with a geometric swarm, then morphs each completed layer back to the original DOM element.

## Core behavior

### Build the existing website, not a new design

- The live DOM is the source of truth for content, geometry, typography, borders, fills, shadows, backgrounds, and media metadata.
- The engine captures a blueprint of the existing page and draws task layers on a canvas inside an isolated Shadow DOM overlay.
- Completed task clones are crossfaded to the original live DOM element. The engine does not invent a different layout.
- Header, footer, cards, text, media, pseudo-elements, and common layout surfaces are discovered automatically; optional `data-cs` hints can select a build mode.

### Viewport-first reconstruction

- Initialization waits for browser scroll restoration, then starts at the actual visible viewport (top, middle, or bottom).
- Only visible/near-visible tasks are assigned to workers. Unseen layers remain masked until their region enters the viewport.
- Scrolling wakes tasks already present in the DOM index; it does not rebuild the task graph.
- A completed task stays complete when the visitor scrolls away and returns.
- New real DOM content is still picked up through MutationObserver and incrementally added to the graph.

### Word / Google Docs-like typing

The text mirror uses an inline caret rather than a separately positioned canvas bar.

| Detail | Behavior |
|---|---|
| Caret | 2px wide, `1.2em` high, inline after the current insertion point |
| During typing | Always visible; no blink |
| Idle delay | 500ms after the last key action |
| Blink | 1060ms cycle, 530ms on / 530ms off, `steps(1, end)` |
| Character delay | Random 35–95ms |
| After a space | Random 80–140ms |
| After punctuation | Random 250–450ms |
| Typo | One planned wrong character, 180ms pause, Backspace, correction |

Text is initially simulated in white, upright/normal styling. Bold, italic, and semantic accent formatting are selected and applied in later passes.

### Morph without page reload/stutter

- Per-layer morph uses Web Animations API effects rather than writing temporary opacity/transition values into the site's inline styles.
- Engine-owned `data-everiste-swarm-*` attributes are ignored by the content MutationObserver.
- Normal scroll events do not invoke a full task-graph rebuild.

## Install

1. Copy `js/swarm-rebuild.js` into your website's `js/` directory.
2. Load it after the page CSS and before site scripts that depend on the final DOM state.
3. Configure the reconstruction root before loading the engine:

```html
<script>
  window.EveristeNoirSwarmConfig = {
    root: 'body',
    buildPolicy: 'visible-viewport-only',
    buildViewportMargin: 0.035,
    workers: 6,
    maxWorkers: 12,
    workerBudgetMs: 9.5,
    initialViewportMorphMs: 360,
    taskMorphMs: 190,
    glowIntensity: 0.18,
    showHud: true,
    showGuides: true,
    continuousIdle: true
  };
</script>
<script src="js/swarm-rebuild.js" defer></script>
```

`root` may be a selector, an Element, or a ShadowRoot. Use `body` to cover the whole document. A dedicated `[data-site-shell]` can be used if the site intentionally excludes external widgets or fixed portals.

## Runtime API

After initialization, `window.EveristeNoirSwarm` exposes:

```js
EveristeNoirSwarm.state
EveristeNoirSwarm.progress
EveristeNoirSwarm.taskCount
EveristeNoirSwarm.completedCount
EveristeNoirSwarm.workerCount
EveristeNoirSwarm.pendingCount
EveristeNoirSwarm.metrics
EveristeNoirSwarm.taskStates
EveristeNoirSwarm.agents
EveristeNoirSwarm.supervisors
EveristeNoirSwarm.refresh()
EveristeNoirSwarm.add(elementOrSelector, optionalMode)
EveristeNoirSwarm.setSpeed(1.25)
EveristeNoirSwarm.pause()
EveristeNoirSwarm.resume()
EveristeNoirSwarm.destroy()
```

`refresh()` is for explicit application-driven DOM changes. It is not called merely because the visitor scrolls.

## Optional HTML hints

```html
<h2 data-cs="type">Heading</h2>
<p data-cs="words">Longer text content.</p>
<img src="diagram.png" alt="Diagram" data-cs="media" data-cs-dir="l">
<button data-cs="pop">Open</button>
<aside data-cs="skip">Do not reconstruct this subtree</aside>
```

Supported build modes include `frame`, `pop`, `type`, `words`, `media`, `line`, `shape`, `none`, and `skip`.

## Test

Requires Python 3 and Playwright:

```bash
python -m pip install playwright
python -m playwright install chromium
# Run the full suite, or one viewport at a time:
python tests/run-regressions.py --suite all
python tests/run-regressions.py --case desktop-top
python tests/run-regressions.py --case desktop-bottom
python tests/run-regressions.py --case mobile-top
python tests/run-regressions.py --case mobile-bottom
python tests/run-regressions.py --suite typing
```

The runner starts a fresh Chromium process per viewport case. A system Chromium executable is used automatically when available.

## Known limits

- Closed Shadow DOM and cross-origin iframe internals cannot be inspected by ordinary page JavaScript.
- WebGL/canvas, protected video frames, and cross-origin media may need a placeholder or browser-provided snapshot.
- The reconstruction layer is visual; it is not a second running copy of the website's application logic. The original DOM remains the interactive source after morph.
- Very large pages are bounded by `maxTasks` and `maxDiscoveryNodes` to protect performance.

## Reference and implementation note

The public `swarm-cursors` README describes a DOM snapshot, full-page overlay, crosshair cursors, drawn boxes, text, lines, ruler guides, and viewport-following workers. This project implements its own engine and choreography; it does not copy that repository's code or assets. The reference repository currently states that it has no license, so its source should not be reused without permission. See the public project README: https://github.com/DhvanilPatel/swarm-cursors.

---

## v5.8.0 — Viewport-First Behavior & Delayed Formatting Guide

A framework-free, DOM-aware reconstruction layer for GitHub Pages and static websites. The engine rebuilds the **existing** design from DOM structure, computed styles and layout geometry. It is not a site generator and does not invent a second design.

## What's new in v5.8.0

- Build only the content in the current viewport.
- Opening at the bottom (including browser history restoration) builds the bottom viewport first.
- Unseen unfinished layers remain masked until the visitor scrolls to them.
- Finished areas are not rebuilt when revisited.
- New content is discovered incrementally without a full-page scan on every scroll.
- Word-inspired typing: the caret glides ahead first, then the letters appear and catch up.
- Different typing pace per text box, with occasional bounded typo/backspace/correction in small fields.
- Text begins upright and white; bold/italic/decoration and authored accent treatments are applied afterward.
- Existing font-wrap repair, phrase-level color handling, soft particles, editor-like agents and stable ambient handoff are retained.

## Quick integration

1. Copy `js/swarm-rebuild.js` into your website.
2. Add the configuration before loading the engine.
3. Mark the main site wrapper with `data-site-shell` (or point `root` to your main content).
4. Load the engine with `defer`.

```html
<script>
  window.EveristeNoirSwarmConfig = {
    root: '[data-site-shell], main, body',
    buildTextColor: '#FFFFFF',
    buildPolicy: 'visible-viewport-only',
    buildViewportMargin: 0.035,
    workers: 6,
    maxWorkers: 12,
    maxTasks: 5000,
    maxDiscoveryNodes: 60000,
    workerBudgetMs: 9.5,
    glowIntensity: 0.18,
    showHud: true,
    showGuides: true,
    continuousIdle: true
  };
</script>

<div class="site-shell" data-site-shell>
  <!-- Your existing website. Keep its original HTML and CSS. -->
</div>

<script src="js/swarm-rebuild.js" defer></script>
```

The included `index.html` is a complete sample site. It also demonstrates the initial `swarm-building` guard and a boot watchdog so a failed asset does not leave the site hidden.

## Viewport-first behavior

The engine waits until browser `pageshow`/scroll restoration has settled before capturing geometry. It does not move the visitor to the top. If the restored viewport is at the bottom, the bottom area becomes the initial build target. After that viewport is reconstructed, the live page is exposed; unfinished offscreen layers remain individually masked. Scrolling into another area discovers/assigns work there. Returning to a completed area does not rebuild it.

For a manual test, open:

- `tests/viewport-first-regression.html?start=top`
- `tests/viewport-first-regression.html?start=bottom`

The small status strip shows current scroll Y, completed/active/pending tasks and refresh count.

## Typography behavior

1. Text is initially simulated as upright white characters.
2. The caret glides ahead during the lead phase, then the glyph reveal catches up behind it.
3. Longer text blocks type faster; short labels are more deliberate.
4. Small boxes can occasionally mistype a character, backspace and correct it.
5. After typing, original bold/italic/decoration/variant runs are selected and formatted.
6. Authored accent phrases can be selected and reviewed separately; regular text does not inherit an accent color.

Use `tests/typing-regression.html` to inspect the typing cadence and delayed formatting.

## Optional semantic hints

Use these when you want precise control:

```html
<!-- A phrase that may be considered for accent color review. -->
<span data-swarm-emphasis>structure</span>

<!-- Skip a complex subtree from reconstruction. -->
<aside data-cs="skip">Do not reconstruct this subtree</aside>

<!-- Force a construction type. -->
<img src="diagram.png" alt="Diagram" data-cs="media">
<button data-cs="pop">Open</button>
```

The site design remains the source of truth. Keep authored styles in your regular CSS; the engine's construction styles are temporary.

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
EveristeNoirSwarm.supervisors
EveristeNoirSwarm.metrics

EveristeNoirSwarm.refresh()
EveristeNoirSwarm.add(elementOrSelector, optionalMode)
EveristeNoirSwarm.setSpeed(1.25)
EveristeNoirSwarm.pause()
EveristeNoirSwarm.resume()
EveristeNoirSwarm.destroy()
```

`destroy()` removes the overlay and engine-owned temporary styles/markers, restoring the original live website.

## Run tests

Static invariants:

```bash
node tests/engine-invariants.test.cjs
node --check js/swarm-rebuild.js
```

Chromium runtime tests (optional):

```bash
pip install playwright
playwright install chromium
python tests/run-playwright-regressions.py --only desktop-top
python tests/run-playwright-regressions.py --only desktop-bottom
python tests/run-playwright-regressions.py --only mobile-top
python tests/run-playwright-regressions.py --only mobile-bottom
python tests/run-playwright-regressions.py --only typing
```

Run cases separately to isolate Chromium canvas/compositor state. Each case launches and closes its own Chromium process. The tests check top/bottom startup, hidden offscreen layers, scroll into another band, revisiting a completed band without task regression, and the Word-like caret/typing script. Chromium 144 runtime results are summarized in `TEST-REPORT-v5.8.0.md`.

## Package structure

- `index.html`, `css/style.css`, `js/main.js`: sample site
- `js/swarm-rebuild.js`: engine
- `tests/`: viewport, typing, font-wrap and semantic-color regression fixtures
- `CHANGELOG-v5.8.0.md`, `ENGINE-NOTES-v5.8.0.md`, `TEST-REPORT-v5.8.0.md`: release documentation

## Compatibility notes

- No framework or server is required; it can run on GitHub Pages.
- Closed shadow roots and cross-origin iframes cannot be inspected.
- Canvas/WebGL internals cannot be reconstructed from arbitrary drawing commands.
- This release was runtime-tested in Chromium 144 on desktop/mobile-sized viewports; validate separately in target browsers.
- `prefers-reduced-motion` is intentionally ignored as requested for this project.

---

## v5.7.0 — White-First Semantic Phrase Color Policy & Configuration

A standalone, DOM-aware reconstruction and editor-agent animation engine for static websites and GitHub Pages. The package has no framework, server dependency, build step, or npm runtime dependency.

## v5.7 at a glance

- **White-first typography:** every ordinary text run is painted in `#FFFFFF` during construction by default.
- **Semantic phrase coloring:** only specifically emphasized phrases receive a color-review sequence. An accent on one phrase can never recolor its entire paragraph or heading.
- **Palette review:** agents select the exact phrase, open a compact palette, preview options, evaluate contrast, and commit or preserve the original accent.
- **Cross-node phrase support:** an emphasized phrase split across nested inline elements is treated as one selection range.
- **Reversible implementation:** exact phrase colors use the CSS Custom Highlight API. The engine does not wrap text in new elements or set color on the parent block.
- **Preserved v5.5/v5.6 behavior:** font-wrap fitting, agent resize gestures, subdued particle glow, persistent page bands, bounded discovery, and stable reveal-to-ambient handoff.

## Package contents

- `index.html` — sample mathematics portfolio. Its word `structure` is the only accented phrase in the hero heading.
- `css/style.css` — responsive visual system.
- `js/main.js` — sample site interactions.
- `js/swarm-rebuild.js` — v5.7.0 engine.
- `README-INTEGRATION-v5.7.0.md` — integration, configuration, phrase-color policy and API.
- `ENGINE-NOTES-v5.7.0.md` — architecture and implementation notes.
- `CHANGELOG-v5.7.0.md` — changes from v5.6.0.
- `TEST-REPORT-v5.7.0.md` — Chromium 144 desktop/mobile regression results.
- `tests/semantic-color-regression.html` — focused phrase-scoped color regression fixture.
- `tests/font-wrap-regression.html` — font expansion/narrowing fixture.
- `tests/typing-demo.html` — synchronized typewriter and caret demo.
- `tests/engine-invariants.test.cjs` — dependency-free Node assertions.
- `tests/*regression*.png` — captured browser references.
- `tests/homepage-agent-preview.png` — screenshot of the sample homepage while the agent selects `structure` and opens its palette.

## Quick integration

For a new GitHub Pages site, copy `index.html`, `css/` and `js/` into the repository root. For an existing site, copy `js/swarm-rebuild.js`, add the configuration before the script, and load the engine after the page root exists:

```html
<script>
  window.EveristeNoirSwarmConfig = {
    root: '[data-site-shell], main, body',
    buildTextColor: '#FFFFFF',
    maxAccentPhrasesPerTask: 3,
    glowIntensity: 0.18,
    showHud: true,
    showGuides: true,
    continuousIdle: true
  };
</script>
<div class="site-shell" data-site-shell>
  <!-- Existing semantic website markup -->
</div>
<script src="js/swarm-rebuild.js"></script>
```

`buildTextColor` defaults to `#FFFFFF`. Ordinary words are always drawn white on the reconstruction canvas unless they belong to a registered emphasis phrase. The live DOM remains the semantic source of truth after reveal.

## White-first semantic color policy

The engine intentionally does **not** infer importance from bold weight alone. A phrase becomes a color-review target only when one of these signals exists:

1. A nested inline element (`em`, `strong`, `mark`, `b`, or `span`) has a computed text color that is meaningfully different from its owning text block; or
2. The author explicitly marks the phrase with one of:
   - `data-swarm-emphasis`
   - `data-color-emphasis`
   - `data-text-accent`
   - `data-swarm-accent`

Example — preserve a phrase that already has a designed accent:

```html
<h1>A quiet pursuit of <em style="color: var(--accent)">structure</em>.</h1>
```

Example — explicitly tell the agent that a currently white phrase should be considered for accent color:

```html
<p>We study <span data-swarm-emphasis>deliberate structure</span> in the proof.</p>
```

A normal paragraph remains white. A `<strong>` or `<b>` element with the same computed color as its parent is not color-selected. Links, buttons, code and ignored subtrees are excluded from broad phrase discovery.

Existing authored accent colors are evaluated first and preserved when the best alternative is visually close. Explicitly marked phrases that start white prefer the website's `--accent` color (or the configured accent palette), but only when it satisfies the contrast threshold. The engine may keep white if no suitable accent exists.

Phrases can span nested inline nodes. For example, `<em data-swarm-emphasis><span>deliberate </span><strong>contrast</strong></em>` is selected as one phrase. Selection is limited to the exact DOM Range; neighboring words are not recolored.

## Configuration

```js
window.EveristeNoirSwarmConfig = {
  root: '[data-site-shell], main, body',
  buildTextColor: '#FFFFFF',
  maxAccentPhrasesPerTask: 3,
  maxAccentPhraseChars: 72,
  maxAccentPhraseWords: 8,
  textEmphasisColorDistance: 0.075,
  textColorPalette: ['#b6a58a', '#8f3d32', '#4f6f91'],
  glowIntensity: 0.18,
  maxTasks: 5000,
  maxDiscoveryNodes: 60000,
  workerBudgetMs: 9.5,
  revealDurationMs: 680
};
```

- `buildTextColor`: default construction text color. Defaults to white.
- `maxAccentPhrasesPerTask`: maximum phrase reviews per text task (default 3; bounded 1–6).
- `maxAccentPhraseChars` / `maxAccentPhraseWords`: bounds a single candidate phrase.
- `textEmphasisColorDistance`: color-difference threshold used to detect an existing authored accent.
- `textColorPalette`: optional additional brand colors. The current page palette and `--accent` are sampled automatically.
- `glowIntensity`: subdued particle halo strength (default 0.18).

## API and events

`window.EveristeNoirSwarm` exposes `version`, `state`, `progress`, `taskCount`, `completedCount`, `workerCount`, `pendingCount`, `taskStates`, `supervisors`, `metrics`, `textColorPolicy`, `emphasizedPhraseCount`, `textColorReviewCount`, `textColorAppliedCount`, `textColorPreservedCount`, `refresh()`, `add()`, `pause()`, `resume()`, `setSpeed()` and `destroy()`.

Each `taskStates[]` entry contains `colorReviews[]` with the exact phrase text, character offsets, `explicit` / `forceAccent` flags, stage, chosen color, contrast before/after and commit state. The engine emits `everiste:swarm:textcolor` with `phrase`, `startIndex`, `endIndex`, `color`, `changed`, `preserved` and contrast metrics.

`destroy()` removes engine-owned custom highlights and styles, restores font-wrap adjustments, stops the renderer and removes the overlay. It does not rewrite the author's inline color styles.

## Browser support note

Phrase-level live color commits use the CSS Custom Highlight API (`CSS.highlights`, `Highlight`, and `::highlight`). The engine's build animation and exact phrase selection still run without it, but a browser lacking this API cannot commit the final live-DOM phrase color. The supplied regression fixtures were executed with Chromium 144. Test current Safari and Firefox builds before relying on phrase-color commits across all target browsers.

## Local test

Serve the package over HTTP rather than opening fixtures with `file://`:

```bash
python -m http.server 8000
```

Open `http://localhost:8000/tests/semantic-color-regression.html`. Run source invariants with:

```bash
node tests/engine-invariants.test.cjs
```

The engine intentionally ignores `prefers-reduced-motion`, per project requirements. It still suspends rendering while the browser tab is hidden and resumes when visible.

---

## v5.5.0 – v5.6.0 — Perceptual Layout, Font-Wrap Fitting, Hierarchical Swarm & Long-Page Budget

A standalone, DOM-aware perceptual reconstruction engine for static sites and GitHub Pages. It requires no framework, server, build step, npm install, or runtime dependency.

## Package contents

- `index.html` — editable sample portfolio.
- `css/style.css` — visual system and responsive styles.
- `js/main.js` — site-level interactions.
- `js/swarm-rebuild.js` — reconstruction engine.
- `ENGINE-NOTES-v5.6.0.md` — architecture, integration hints, API and boundaries.
- `CHANGELOG-v5.6.0.md` — staged text selection, palette review, contrast-aware color trials and reversible color commits.
- `TEST-REPORT-v5.6.0.md` — desktop/mobile Chromium regression results plus dedicated text-color review checks.
- `tests/smoke.html` — 47-assertion browser fixture for perceptual layout, typography, hierarchy, long-page revisits, off-window dynamic DOM, settlement continuity and lifecycle.
- `tests/agent-editing-preview.png` — visual reference of selection frames, agent cursors, guides and transform handles.
- `tests/typing-demo.html` — focused preview for the synchronized typewriter/caret animation.
- `tests/text-color-review.html` — dedicated fixture for selecting text, opening the palette, previewing alternatives, measuring contrast, committing a color and restoring the original DOM styles.
- `tests/color-review-preview.png` — live Chromium capture of the selection highlight, color palette, agent cursor and APPLY COLOR stage.
- `tests/font-wrap-regression.html` — wide and condensed local-font cases that verify box expansion/narrowing and orphan-line repair. Install DejaVu Sans Mono and Noto Sans Display ExtraCondensed to reproduce the exact CI metrics.
- `tests/font-wrap-regression.png` — Chromium capture of the fitted line layouts.
- The font-wrap fixture records live `resizing` agent stages frame by frame so the EXPAND/NARROW gesture can be regression-checked.
- `tests/agent-editing-preview-v5.5.0.png` — live capture of text-box selection and an EXPAND gesture with reduced particle bloom.
- `tests/color-review-preview.png` — live capture of the text highlight, palette, cursor and color-commit stage in v5.6.0.
- `tests/smoke-desktop-preview.png` and `tests/smoke-mobile-preview.png` — Chromium smoke-test captures from the base reconstruction fixture.
- `tests/engine-invariants.test.cjs` — dependency-free Node invariants.

## Integrating into GitHub Pages

For the included example, copy `index.html`, `css/` and `js/` into the repository root. Keep your existing `README.md` and `assets/` directory.

For an existing site, copy `js/swarm-rebuild.js`, merge the relevant engine styles from `css/style.css`, and wrap the page in a stable root:

```html
<div class="site-shell" data-site-shell>
  <!-- Your regular semantic HTML -->
</div>
<script src="js/swarm-rebuild.js"></script>
```

The engine discovers ordinary semantic HTML automatically. `data-cs` and `data-swarm` are optional hints, not requirements for every element. Keep the live root in layout. v5.5 hides it with `visibility: hidden` only during the first build (never `display: none` and never full-page opacity animation), then restores visibility beneath a cached blueprint snapshot. The canvas alone crossfades. After the first reveal, newly inserted content is reconstructed as a transparent live overlay; the existing page is never hidden again. Long-page task sets are additive and bounded, so returning to an already discovered band does not discard or replay completed layers.

## Motion behavior

The engine intentionally **does not read or obey** the operating system's `prefers-reduced-motion` setting. There is no media query, `matchMedia` check, or preference-change listener for it. Construction, worker movement and the ambient constellation run according to the engine configuration. The engine still suspends drawing while its document is hidden and resumes after the tab becomes visible. A developer can stop the engine with `EveristeNoirSwarm.destroy()`; this is not a visitor-facing Skip control.

## v5 reconstruction model

### Perceptual layout

The engine identifies semantic and layout boundaries, including sections, articles, landmarks, and substantial Grid/Flex containers. Tasks are placed in a visual-region graph; every task has a leaf supervisor and counters roll up through parent supervisors. Layout descriptors include grid/flex tracks, gaps, alignment, direction, writing mode, positioning, child count and aggregate bounds. Existing overflow clipping, nested scrolling, sticky and fixed geometry remain active.

### Typography reconstruction

The browser DOM Range remains the geometry source. Consecutive graphemes from the same text node, inline style and line are painted as a shaped text run, allowing the browser's Canvas text shaper to preserve normal kerning and contextual shaping within that run. The painter inherits supported Canvas font settings such as kerning, stretch, letter spacing, word spacing, direction and text rendering. Vertical writing still uses per-glyph placement from DOM Range geometry. Native DOM text remains the semantic source of truth once construction completes.

#### Font-wrap preservation after a face change

Before a replacement face is committed, the engine records the original Arial line map from DOM Range geometry. Once the target face is loaded, it measures the new line map and detects orphan lines (including a line containing only one letter), split words and larger-than-expected line-count changes. It evaluates bounded width candidates in both directions: expand the text box when a wider face needs more room, or narrow it when a condensed face collapses too many lines. The score prioritizes the original line count and word-break rhythm, penalizes newly orphaned single-letter lines and uses the smallest width adjustment as a tie-breaker. It never exceeds the available parent content width; adjustment is limited to a 20% expansion or 22% reduction. If no candidate improves the original layout enough, the authored width is preserved. Vertical/sideways writing is left untouched.

The correction is applied through a dedicated stylesheet rule scoped to that text element, not an inline style mutation. Centered boxes retain their centered alignment as width changes. Each temporary CSSOM rule is removed when the fit is invalidated or the engine is destroyed, so repeated font changes do not accumulate dead rules or trigger the content observer. `taskStates[].fontWrapFit` reports the chosen mode, baseline/original/fitted line counts, orphan counts and final width; `fontWrapFitCount` reports active adjustments.

### Text-color review after typing

A completed text pass does not assume the first color is final. The text agent selects the finished run, paints a restrained selection highlight, opens a compact palette and previews several candidate colors before applying a decision. The candidates are gathered from the page’s existing text colors and theme palette; `config.textColorPalette` can add up to 16 project-specific CSS colors.

Each candidate is scored against the nearest opaque text surface using contrast ratio, its distance from the authored color, reuse frequency across the site palette, and a light heading/accent or body/ink affinity. Original color is always retained as an option. If it is already close to the best score, the agent commits to preserving it instead of introducing an unnecessary change. The agent stages are `selecting-text`, `opening-palette`, `previewing-color`, `applying-color` and `color-committed`.

Color previews are painted on the reconstruction canvas. The final live-page color is committed with a dedicated stylesheet rule and a scoped marker attribute, not by overwriting author inline styles. The rules are reversible and are removed by `destroy()` or when a task is invalidated. The color marker is excluded from meaningful content mutations, so applying a color cannot trigger a fresh blueprint build. Links and interactive controls are excluded from the broad text recolor path to preserve their distinct affordances.

Example optional palette:

```js
window.EveristeNoirSwarmConfig = {
  textColorPalette: ['#24231f', '#8f3d32', '#4f6f91', '#77736c']
};
```

The runtime exposes `textColorReviewCount`, `textColorAppliedCount` and `textColorPreservedCount`; `taskStates[].colorReview` exposes stage, active/selected state, preview/chosen colors, candidate options and contrast before/after. Each completed review emits `everiste:swarm:textcolor` with the task ID, chosen color, changed/preserved flags and contrast values.

### Hierarchical swarm

Workers are associated with leaf supervisors and their ancestor regions. The scheduler balances travel distance, viewport relevance, semantic importance, waiting age, worker-role affinity, region fairness, supervisor continuity and the current frame budget. The runtime exposes supervisor IDs, parent/child relationships, depth, workload counters and worker membership.

### Editor-style agent actions

Active workers are rendered as labeled pointer agents with selection bounds, eight resize handles, rotation controls for media/frame tasks, dimension labels, click ripples and short commit marks. Agent stages are visible (`SELECT`, `MEASURE`, `MOVE`, `TYPE`, `CROP`, `ALIGN`, `COMMIT`). When font fitting adjusts a text box, the agent first approaches the text object, then moves to the appropriate side handle. The 560 ms resize clock begins only once the worker reaches the object; it uses a horizontal resize cursor, animates the selection frame to its fitted bounds and labels the action `EXPAND` or `NARROW`; layout workers use pointer cursors, text workers use an I-beam, and media workers use a crop cursor. Selection handles pulse, cursors leave a short tapered trail, and a small progress rail tracks the task. These are independent overlay gestures: the semantic DOM is not dragged or rewritten.

### Render pipeline and settlement / ambient handoff

Workers and persistent motes use cubic paths with the initial velocity carried into the curve and a zero-velocity arrival. A small side arc adds a sweeping trajectory without changing endpoint tangents. All workers and handoff motes are timed against the same future ambient phase. The exact particle objects and coordinates are transferred into ambient state; the engine does not respawn a random cloud or reposition workers at the handoff. This specifically removes the corner-arrival snap seen in previous builds.

## Configuration

Set this before loading the engine:

```html
<script>
  window.EveristeNoirSwarmConfig = {
    root: '[data-site-shell], main, body',
    workers: 6,
    maxWorkers: 12,
    maxTasks: 5000,
    maxDiscoveryNodes: 60000,
    trigger: 0.88,
    speed: 1,
    idleFps: 48,
    workerBudgetMs: 9.5,
    revealDurationMs: 680,
    glowIntensity: 0.18,
    // Optional: add brand colors; otherwise the page palette is sampled automatically.
    textColorPalette: ['#24231f', '#8f3d32', '#4f6f91', '#77736c'],
    showHud: true,
    showGuides: true,
    continuousIdle: true
  };
</script>
<script src="js/swarm-rebuild.js"></script>
```

`root` accepts a DOM element or a comma-separated priority list of selectors. `maxTasks` is bounded between 64 and 8000. `maxDiscoveryNodes` limits the live DOM discovery window (1000–100000 nodes). Each query scope is indexed once and child-list mutations update the index incrementally; the window advances with page scroll and previously discovered task states are cached for revisits. `workerBudgetMs` controls the approximate frame-cost threshold used by worker admission control. `glowIntensity` controls particle halo strength (default `0.18`, clamped to `0.04–0.45`); the v5.5 default favors a crisp geometric core and a short, subdued halo over a broad bloom. `maxDpr` caps the overlay canvas resolution (default 1.75) and `agentCursors` caps the number of detailed editor cursors rendered at once (default 3).

## Long-page stability and rendering budget

Each scroll band is discovered once. A newly visited band is merged into the existing task graph rather than replacing previously discovered tasks; revisiting a band reuses the same task objects and their completion state. The live graph is bounded by `maxTasks` and retains active, in-viewport and higher-priority work first. Disconnected or explicitly excluded elements are pruned.

ResizeObserver updates measured geometry and rebuilds the document-space paint-band index; it does not trigger a content discovery pass. MutationObserver remains the source for real content and relevant attribute changes. Newly inserted subtrees are placed in a bounded priority discovery queue, so an appended card near the end of a long page is discovered even when the current viewport remains near the top. New task geometry is measured before bounded-set ranking. The paint renderer queries only nearby vertical paint buckets and sticky/fixed tasks during scroll, rather than filtering every known task for each scroll event.

## Optional hints

```html
<h2 data-cs="type">A heading</h2>
<p data-cs="words">A paragraph revealed in word groups.</p>
<img src="diagram.png" alt="Diagram" data-cs="media" data-cs-dir="l">
<button data-cs="pop">Open</button>
<article data-swarm-priority="4">Important layer</article>
<aside data-cs="skip">Excluded subtree</aside>
```

Supported types: `frame`, `pop`, `type`, `words`, `media`, `line`, `shape`, `none`, and `skip`. `data-swarm-priority` or `data-cs-priority` accepts a numeric range from -2 to 5. `data-cs-copy="false"` disables repeated-frame grouping.

## Runtime API

```js
EveristeNoirSwarm.state
EveristeNoirSwarm.progress
EveristeNoirSwarm.taskCount
EveristeNoirSwarm.completedCount
EveristeNoirSwarm.workerCount
EveristeNoirSwarm.pendingCount
EveristeNoirSwarm.taskStates
EveristeNoirSwarm.agents
EveristeNoirSwarm.supervisors
EveristeNoirSwarm.motes
EveristeNoirSwarm.fontWrapFitCount
EveristeNoirSwarm.textColorReviewCount
EveristeNoirSwarm.textColorAppliedCount
EveristeNoirSwarm.textColorPreservedCount
EveristeNoirSwarm.metrics

EveristeNoirSwarm.refresh()
EveristeNoirSwarm.add(elementOrSelector, optionalMode)
EveristeNoirSwarm.setSpeed(1.25)
EveristeNoirSwarm.pause()
EveristeNoirSwarm.resume()
EveristeNoirSwarm.destroy()
```

`supervisors` exposes `id`, `parentId`, `childIds`, `depth`, `taskCount`, `directTaskCount`, status counters, worker IDs and layout bounds. `taskStates` includes `supervisorId`, the supervisor path in its layout metadata, and `fontWrapFit` diagnostics for any adjusted text box. `motes` exposes rounded diagnostic coordinates while particles are settling, revealing or in ambient mode. The public state sequence is `running` → `settling` → `revealing` → `ambient` (unless cancelled or reactivated). The `revealing` state and `revealProgress` property expose the live-page crossfade; `revealDurationMs` configures its duration (420–1200 ms). `metrics` includes frame cost, refresh cost, mutation counts, geometry measurements, active worker budget, page-band count, exact worker/mote coordinate deltas at the ambient handoff, how many discovery bands have been visited (`discoveredBands`), the visible candidate count, paint-band index size, index size, supervisor count and supervisor depth.

Lifecycle events use the `everiste:swarm:*` namespace, including `ready`, `phasechange`, `taskgraphchange`, `taskstart`, `taskcomplete`, `buildreactivated`, `settlingstart`, `pagerevealstart`, `buildcomplete`, `assetload`, `asseterror` and `error`.

## Verification

Run the dependency-free static checks:

```sh
node --check js/swarm-rebuild.js
node --check js/main.js
node tests/engine-invariants.test.cjs
```

Open `tests/smoke.html` in Chromium to exercise initial construction, Grid/Flex metadata, RTL and vertical text, long-page discovery, hierarchical supervisors, dynamic insertion, nested scrolling, the worker/mote handoff, the staged page reveal, observer self-mutation suppression and lifecycle methods. The release report records the tested desktop and mobile viewports. The current smoke fixture contains 47 assertions and is tested on both viewports. `tests/text-color-review.html` adds a 15-assertion color-selection and contrast-review regression fixture.

## Known boundaries

Closed shadow roots and cross-origin iframe contents cannot be inspected. Rectangular overflow clipping is supported; arbitrary clip paths, masks, perspective and complex transformed outlines are not reconstructed exactly. Canvas text runs preserve ordinary shaping within each same-node/style/line run, but Canvas is not a full DOM text rasterizer: complex script shaping, font feature overrides, variable-font axes and some bidi/inline edge cases may differ from native browser text. The live semantic DOM is restored after construction and remains the authoritative text rendering. The engine is capped by `maxTasks` and `maxDiscoveryNodes`; performance varies with device, GPU, page structure, fonts and media.

## Implementation and reference boundary

This is an original implementation informed by publicly described concepts from self-building-page and swarm projects. It does not bundle their source code, cursor artwork or proprietary assets. Check the current licenses of referenced projects before reusing any of their implementation code directly.


## v5.1.0 — synchronized typewriter and visual salience

The `type` build mode now uses one shared insertion frontier for both glyph
reveal and the caret. A shaped text run is painted as a whole and clipped to the
same DOM Range-derived caret coordinate, so the visible text cannot advance
past the `|` marker. The type cadence is slower and weighted for spaces,
capital letters, commas, dashes and sentence punctuation. The caret remains
visible while graphemes are advancing; word-mode reveal retains its slower
blink behavior.

Visual task priority now also considers foreground/background contrast,
heading scale and weight, interactive semantics, borders, shadows, image
surfaces and stacking context. This is a bounded heuristic, not a semantic
vision model. The supervisor API exposes each region's maximum visual salience
and role counts for diagnostics.

The release deliberately does not read `prefers-reduced-motion`.

Open `tests/typing-demo.html` to inspect the typewriter pass in isolation. The `|` marker and progressive text mask share the same DOM Range frontier; the renderer clips a complete shaped run at that coordinate instead of averaging alpha across an entire revealed prefix.


## v5.2.0 — seamless reveal and observer loop prevention

The final build state is captured into an offscreen snapshot exactly once. During `settling`, the renderer composites that cached image and draws only moving workers, cursors and sparks; during `revealing`, it crossfades the cached image while the same ambient swarm remains above it. It does not redraw the full task graph on every settling frame. The default crossfade is 680 ms and can be configured with `revealDurationMs`.

The root is hidden by `visibility` for the initial build, so geometry remains measurable without compositing an animated opacity layer over the full site. Once the first reveal completes, the page remains visible permanently; later mutations are shown as transparent in-place editing overlays instead of hiding the page again. The overlay host is mounted outside `body`, so a host-page rule cannot hide the renderer. The MutationObserver records `attributeOldValue` and ignores an `<html>` class change when removing/adding `swarm-building` is the only difference. That prevents the engine's own reveal marker from triggering a redundant blueprint refresh and reactivation.
