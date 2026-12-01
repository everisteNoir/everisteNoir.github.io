# Dot Swarm Engine v6.1.1

A standalone swarm-driven page-construction engine for static websites and GitHub Pages. Unlike snapshot-based rebuilders, v6 renders the **original website in place**: the scanned DOM, text nodes, media elements and authored CSS remain the page. Agents progressively reveal those same objects; the canvas only renders the primary agent dots, compact active-tool marks, edge rulers and temporary selection/copy marks; secondary dust, satellite particles and trails are removed.

## What makes v6 different

- **No replacement page:** no cloned page tree, canvas screenshot, copied media or final clone-to-source morph. WebKit uses only temporary source-anchored glyph spans, not a cloned text tree.
- **Source-native surfaces:** original elements reveal through per-element CSS masks; original text nodes remain authoritative: Chromium/Firefox reveal through `Range` and CSS Custom Highlight; WebKit uses a temporary source-anchored DOM-glyph fallback when highlight painting is unreliable.
- **Authored clip preservation:** an existing `clip-path` remains intact. When the source element has no authored `mask-image`, the engine composes an independent progressive mask with that clip. If the page already owns a mask or the browser cannot safely compose one, the engine keeps the source visible instead of hiding it and making it appear atomically later.
- **Editor-like typography:** type first in the computed site-default font using a theme-aware base color (black in light mode, white in dark mode), regular/upright; then visibly select each authored run and apply its actual font family, bold, italic and other recorded style to the original DOM owner. Source font sizes and text nodes remain original.
- **Viewport-first scheduling:** restored scroll position is preserved; visible tasks with ready dependencies are prioritized; an unfinished task leaving the viewport is suspended at its exact progress/frontier and resumes from that same point when it returns. Existing WebKit glyph nodes and source anchors are retained.
- **WebKit scroll stability:** ordinary document scrolling moves the entire glyph/caret wrapper with one compositor `translate3d()` operation. Individual glyph `left/top` coordinates stay pinned to the captured source ranges; only sticky/nested scrollers use live Range remeasurement.
- **On-demand rulers:** a full-width top scale and full-height left scale slide in from the viewport edges only while measurement/alignment work exists, then retract after the snap-history interval. The ruler uses the same paper/sepia palette in Mathematics and Magic modes. Their panel, labels, ticks and target markers keep the same fixed paper/sepia colors in light and dark themes. No long crosshair projections or worker-to-handle leader lines are drawn.
- **Lower render cost:** caret, selection, hyperlink and ruler-target geometry is cached outside the frame loop; recent guide history is bounded; worker state is compact and no particle-trail/dust field is simulated.

## Package layout

```text
README.md                   Integration guide and current release overview
PROJECT.md                  Project index and non-negotiable rules
CHANGELOG.md                Complete history from v3.1 through v6.1.1
ENGINE-NOTES.md              Current architecture and historical notes
TEST-REPORT.md               Consolidated verification history
SHA256SUMS.txt               Integrity hashes for the packaged files
index.html                   Éveriste portfolio integration page
css/style.css                Sample page styles
js/main.js                   Sample page interactions
js/dot-swarm-engine.js     v6.1.1 engine
js/dot-swarm-engine.js  Backward-compatible loader for the previous asset path
previews/                    Source-DOM, typography, copy-tool and ruler captures
tests/                       Historical invariants, v6.1.1 release invariants and Chromium regression fixtures
examples/                    Versioned portfolio integration snapshot
```

The root `index.html` is the current Éveriste portfolio. Its CSS and theme-toggle logic are inline so the page remains a single-file integration; the engine itself stays in `js/dot-swarm-engine.js`. `css/style.css` and `js/main.js` are retained from the previous engine sample package for reference and are not loaded by the current root page.

## Integrate with an existing site

Keep the existing semantic website and CSS. Do not replace its page content with the sample page. Copy only `js/dot-swarm-engine.js` into the site and add one configuration block plus one engine script tag after the site's own styles and content scripts.

For a clean first paint, add the `swarm-dom-boot` class to the `<html>` element in the initial markup and include the temporary boot-cloak rule **before** the page content is painted. The engine removes that class after the source element and text masks are installed. The root itself is never hidden, resized or replaced.

```html
<html class="swarm-dom-boot">
<head>
  <style>
    html.swarm-dom-boot [data-site-shell] > * {
      filter: opacity(0) !important;
      pointer-events: none !important;
    }
  </style>
  <script>
    const compact = window.matchMedia('(max-width: 700px)').matches;
    window.DotSwarmEngineConfig = {
      root: '[data-site-shell], main, body',
      version: '6.1.1',
      buildTextColor: 'auto',
      lightBuildTextColor: '#111111',
      darkBuildTextColor: '#FFFFFF',
      themeTransitionDuration: 1180,
      showThemeTransition: true,
      showAmbientGeometry: true,
      typingFontFamily: 'site-default',
      buildPolicy: 'visible-viewport-only',
      buildViewportMargin: 0.035,
      workers: compact ? 5 : 8,
      maxWorkers: compact ? 6 : 10,
      speed: 3.0,
      agentSpeed: 2.8,
      typingSpeed: 4.2,
      workerBudgetMs: compact ? 8 : 9.5,
      agentDots: compact ? 6 : 10,
      idleFps: 42,
      showHud: false,
      showInspector: false,
      showLiveStatus: false,
      showGuides: true,
      showCanvasTools: true,
      showAgentLabels: false,
      showTaskLabels: false,
      continuousIdle: true
    };
  </script>
  <script src="js/dot-swarm-engine.js" defer></script>
</head>
```

Use a stable root such as `[data-site-shell]` when possible. Keep exactly one engine instance. Do not add a visitor-facing skip button. The animation runs on every page load and intentionally does not consult `prefers-reduced-motion`, as requested for this project.

### Worker and pace settings

| Setting | Desktop | Compact viewport | Purpose |
|---|---:|---:|---|
| Base workers | 8 | 5 | Initial concurrent agents |
| Maximum workers | 10 | 6 | Adaptive concurrency ceiling |
| Detailed agent dots | 10 | 6 | Active agent detail |
| Build speed | 3.0 | 3.0 | Non-typing reveal pace |
| Agent speed | 2.8 | 2.8 | Travel and steering pace |
| Typing speed | 4.2 | 4.2 | Rapid grapheme cadence with short punctuation pauses |
| Worker frame budget | 9.5 ms | 8 ms | Adaptive workload budget |
| Idle cadence | 42 fps | 42 fps | Ambient animation cadence |

The initial pool is raised to 8/5 with a 10/6 adaptive ceiling. The typewriter schedule uses short key intervals and sharply reduced post-typing, formatting, color and hyperlink phases. The canvas now shows transient crop grids, transform handles, dimension brackets, pen nodes and one focused text-tool ribbon; these are tool marks only and never repaint page content. Particle count controls only the primary agents; no dust/satellite count is maintained.

## Rapid build choreography and canvas tools (v6.0.16)

The build is intentionally brisker than the earlier 6.0 line. The typewriter uses a 4.2 speed preset (configurable up to 5.5), with shorter space/punctuation pauses, a 130 ms caret settle and a 260 ms blink cycle. Formatting, color review and hyperlink attachment are condensed into short consecutive editing actions rather than long pauses. Geometry and worker routing are also faster, with 8 desktop / 5 compact base workers and adaptive ceilings of 10 / 6.

Canvas remains a transparent tool overlay, not a page renderer. `showCanvasTools: true` enables short-lived crop thirds and corner grips, transform handles on bounded source elements, dimension brackets, vector/pen anchors, control activation rings and one focused contextual text toolbar at a time. Borderless semantic wrappers use only small corner ticks, not a synthetic full-size frame. The source DOM remains the only page content surface. These effects are bounded to active visible tasks and do not reintroduce dust, satellites or trails. Diagnostics include `canvasToolPaintCount`, `cropGridPaintCount`, `dimensionCalloutPaintCount`, `penToolPaintCount` and `textToolbarPaintCount`.

`window.DotSwarmEngine` and `window.DotSwarmEngineConfig` are the preferred public names. `window.EveristeNoirSwarm` and its config remain as compatibility aliases.

## Theme-aware typography and Mathematics / Magic transition (v6.1.0)

`buildTextColor: 'auto'` is the default in v6.1.0 and later. New build/typing text uses `#111111` in light mode and `#FFFFFF` in dark mode, with independent `lightBuildTextColor` and `darkBuildTextColor` overrides. An explicit six-digit `buildTextColor` remains a fixed override for older integrations. The engine recognizes common `data-theme`, `data-color-mode` and `data-mode` attributes, theme classes, computed `color-scheme`, system preference and background luminance.

For a theme toggle, update the root presentation first and then dispatch the event below. Theme switching is a palette transaction; it does not rescan or rebuild the source task graph:

```js
document.documentElement.dataset.theme = 'dark';
document.documentElement.style.colorScheme = 'dark';
window.dispatchEvent(new CustomEvent('dot-swarm:themechange', {
  detail: { theme: 'dark', source: 'theme-toggle' }
}));
```

The public `DotSwarmEngine.notifyThemeChange(theme, metadata)` API is also available after initialization. The canvas runs a compact theme-transition construction (calibration rings, rotating wireframe, Tetractys and constellation connections) while the page remains the original source DOM.

## Fixed-color ruler and polyhedron-free portfolio update (v6.1.1)

The restored `CHANGELOG.md` retains the complete historical release sequence from v3.1 through v6.0.16, with v6.1.0 and v6.1.1 appended rather than replacing earlier entries. `ENGINE-NOTES.md` preserves the accumulated architecture and historical implementation notes, while `PROJECT.md` records the current release invariants and source/deployment state. These documents remain part of the distributable project.

The viewport-edge rulers now use a dedicated invariant paper/sepia palette. Panel, border, number labels, major/minor ticks and target notches use the same colors in light and dark modes; they do not borrow the website's active theme palette. This keeps the ruler visually recognizable as one persistent instrument while the surrounding page changes between Mathematics and Magic modes. `metrics.rulerColorMode` reports `fixed-paper-sepia`.

The bundled Éveriste `index.html` removes the faulty 3D/Platonic-solid illustrations and their runtime projection code. The hero uses a mathematically exact two-dimensional compass-and-straightedge regular-hexagon construction instead; the Pythagorean Tetractys remains. The navigation and page flow are simplified to About, Interests and Selected Work, with DDpdf as the only featured project.

## Offscreen suspend / exact resume (v6.0.14)

An agent that leaves the visible build viewport is suspended, not discarded. The task saves the exact normalized progress and text/caret frontier, freezes while offscreen, and resumes from those saved values when it returns. WebKit keeps the same DOM glyph nodes and source anchors mounted but hidden; the overlay is shown again without recreating glyphs from the new scroll position. Frame/media tasks use the same rule. A task at 50% therefore resumes at 50%, not from zero.

The engine emits `everiste:swarm:tasksuspend` and `everiste:swarm:taskresume`. Use `metrics.suspendedTaskCount`, `taskSuspendCount`, `taskResumeCount` and the per-task fields `suspendedProgress`, `suspendedSourceVisibleCount`, `resumeFromProgress`, `resumeFromVisibleCount`, `suspendCount`, `resumeCount`, `wasSuspended` and `typingMirrorRetained` to inspect the transition.

## Agent appearance (v6.0.14)

Secondary dust, satellite dots, orbit particles, ambient motes, trailing particles and inter-particle links have been removed. The main agents remain small crisp luminous dots without diffuse halos. Compact reticles/rings appear only during actual tool work such as selection, measurement, alignment and copy/paste. Ambient agents continue their subtle motion without a cloud of particles around them. `metrics.dustParticleCount` and `ambientMoteCount` remain zero.

## Typography sequence (v6.0.14)

1. The engine resolves `typingFontFamily: 'site-default'` from the computed `font-family` on the configured content `root`. If the root inherits its typeface, this naturally resolves to the site's body font. For a `ShadowRoot`, the host element is used. An explicit `typingFontFamily` still overrides this behavior.
2. During typing, the original text owners temporarily use that site-default family with `font-weight: 400`, `font-style: normal` and normal font variants. Source font size, line-height, letter spacing, original DOM nodes and element dimensions are not replaced by a cloned text layer.
3. After text entry, the engine creates a visible selection for one contiguous authored-style run at a time: CSS Custom Highlight on Blink/Gecko, measured selection chrome on WebKit.
4. The apply pass restores the run's authored font family and original weight/style (including bold and italic) on the original owner element. It then moves to the next run. The temporary selection is cleared only after that run is applied.
5. A typography-driven ResizeObserver measurement is accepted as part of the edit operation; it must not restart the same text task. The engine refreshes source geometry for subsequent caret/ruler work.

This is deliberately an editor-like sequence, not a permanent conversion of the website's typography to Arial. The dedicated fixture deliberately uses Arial on `body` and Trebuchet MS on the configured content root. It verifies that typing and the pre-commit selections use Trebuchet MS, then the original Georgia, bold 700 and italic styles return to their respective source owners.

## Safari / WebKit text compatibility (v6.0.14)

Some WebKit versions expose `CSS.highlights` but fail to paint particular ranges in nested inline, flex and anonymous text-box structures. The source text is intentionally masked during construction, so a missing highlight can look like missing text. v6.0.9+ routes WebKit rendering engines through `webkit-dom-glyph-fallback`: each revealed grapheme is represented by a temporary `aria-hidden` span positioned from the original DOM `Range` geometry. The span uses the configured content-root font, source font size and baseline; it follows the same character/typo/caret timeline. It is not a cloned page or copied text tree, and is removed when the original text owner is restored.

The fallback also restores authored font, bold, italic, decoration and color after each visible format-selection step. Selection rectangles are drawn as temporary editor chrome underneath the glyph layer; the WebKit fixture observes 9 painted grapheme rectangles during a selected format run. The canvas still does not paint page text. The fallback caret is absolutely positioned at the measured source insertion boundary, so `typingCaretInline` is false while `typingCaretAnchored` remains true and `typingCaretRenderMode` reports `absolute-source-anchor`. Chromium/Blink and desktop Firefox/Gecko keep the existing CSS Custom Highlight path. All AppleWebKit clients, including iOS browsers whose product names differ from Safari, use the WebKit path; Chromium/Blink user agents are excluded.

The automated `safari-typing` and `safari-site` fixtures use a Safari user-agent in Chromium to exercise the WebKit-selected code path, including the production site shell. The suspend/resume WebKit-UA case also verifies that the same glyph node returns at the exact same measured position after scroll-away/return. These are branch/geometry regressions, not substitutes for a final test on an actual Safari/WebKit runtime.

## Rendering and accuracy contract

1. Scan the live DOM before construction: DOM order, parent/child relationships, computed styles, exact boxes, grapheme `Range` rectangles, source font sizes and baselines, links/media, clipping and scroll ancestry.
2. The blueprint is a measurement/index of the existing document, not a second layout. It must not create a detached page that is later aligned to the source.
3. Non-text tasks reveal the same source element. Text tasks operate on the original text nodes through measured `Range` geometry. Chromium/Firefox use CSS Custom Highlight; WebKit uses source-anchored, aria-hidden DOM glyph spans in the overlay because some WebKit highlight paint paths can omit text.
4. Existing `clip-path` values are never overwritten. When safe, the engine adds a separate `mask-image` reveal that intersects the authored clip. If an authored `mask-image` already exists or CSS mask composition is unavailable, the source element remains visible rather than being hidden and revealed in one atomic snap.
5. The engine never mutates source width/height, forces a font-fit reflow or shifts the visitor's scroll position. Restoring an authored typeface may cause the browser's natural line/grid reflow; the engine remeasures that result without replaying completed tasks.
6. Build only the visible frontier. Offscreen pending content must not be pre-revealed.
7. Preserve original links, controls and media. A plain URL string is not turned into a hyperlink unless the DOM provides an authoritative destination.
8. Never draw page backgrounds, frame fills, media pixels or glyphs into canvas in the selected source-DOM renderer.

## Runtime API and diagnostics

```js
DotSwarmEngine.version
DotSwarmEngine.state
DotSwarmEngine.progress
DotSwarmEngine.taskCount
DotSwarmEngine.completedCount
DotSwarmEngine.workerCount
DotSwarmEngine.pendingCount
DotSwarmEngine.taskStates
DotSwarmEngine.agents
DotSwarmEngine.supervisors
DotSwarmEngine.metrics
DotSwarmEngine.refresh()
DotSwarmEngine.add(elementOrSelector, optionalMode)
DotSwarmEngine.setSpeed(1.25)
DotSwarmEngine.pause()
DotSwarmEngine.resume()
DotSwarmEngine.destroy()
```

Important diagnostics include `metrics.renderMode`, `sourceDomMode`, `typingCompatibilityMode`, `suspendedTaskCount`, `taskSuspendCount`, `taskResumeCount`, `dustParticleCount`, `copyRenderCount`, `copyToolPaintCount`, `duplicateFrameCount`, `sourceCanvasContentPaintCount`, `finishSnapshotValid`, `morphTransitionCount`, `handoffMode`, `averageFrameMs`, `lastFrameCostMs`, `rulerMode`, `rulerVisible`, `rulerProgress`, `rulerGeometry` and `rulerShellMeasureCount` (kept at zero because ruler rendering no longer measures the shell). `taskStates` exposes `elementId`, `sourceMaskMode`, `typingModel`, `typingCaretAnchored`, `typingCaretRenderMode`, `suspendedProgress`, `suspendedSourceVisibleCount`, `resumeFromProgress`, `resumeFromVisibleCount`, `suspendCount`, `resumeCount`, `wasSuspended`, `typingMirrorRetained`, progress, `duplicateMasterElementId`, `duplicateIndex`, `copyToolStage`, `copyToolProgress` source-typing diagnostics and `linkReview` stage/progress/commit details.

The engine emits `everiste:swarm:tasksuspend` when an agent leaves the build viewport and `everiste:swarm:taskresume` when it returns. The saved progress is applied before the next task timeline tick.

## Optional semantic hints

Ordinary styled HTML is discovered automatically. Hints can resolve ambiguous visual roles:

```html
<h2 data-cs="type">A heading</h2>
<p data-cs="words">Longer text content.</p>
<img src="diagram.png" alt="Diagram" data-cs="media">
<button data-cs="pop">Open</button>
<div data-cs="shape" aria-label="Decorative shape"></div>
<aside data-cs="skip">Exclude this subtree from reconstruction.</aside>
```

An explicit visual hint is authoritative: one source element must not be given two competing frame/shape masks. Existing `<a href="…">` anchors retain their actual destination and receive the hyperlink tool sequence.

## Test locally

Requirements: Node.js, Python 3, Playwright and Chromium. The `safari-typing` case sets a Safari user-agent in Chromium to exercise the WebKit fallback; it does not provide a real Safari/WebKit test.

```bash
node --check js/dot-swarm-engine.js
node tests/engine-invariants.test.cjs
node tests/v6.1.1-release-invariants.test.cjs
python -m py_compile tests/run-playwright-regressions.py
python tests/run-playwright-regressions.py --only source-dom
python tests/run-playwright-regressions.py --only source-elements
python tests/run-playwright-regressions.py --only typing
python tests/run-playwright-regressions.py --only typography
python tests/run-playwright-regressions.py --only copy-paste
python tests/run-playwright-regressions.py --only desktop-top
python tests/run-playwright-regressions.py --only desktop-bottom
python tests/run-playwright-regressions.py --only mobile-top
python tests/run-playwright-regressions.py --only mobile-bottom
python tests/run-playwright-regressions.py --only structure
python tests/run-playwright-regressions.py --only ruler
python tests/run-playwright-regressions.py --only dynamic-lifecycle
python tests/run-playwright-regressions.py --only safari-typing
python tests/run-playwright-regressions.py --only safari-site
python tests/run-playwright-regressions.py --only suspend-resume
python tests/run-playwright-regressions.py --only suspend-resume-gecko
python tests/run-playwright-regressions.py --only suspend-resume-webkit
python tests/run-playwright-regressions.py --only suspend-resume-frame
```

Run each browser scenario as a separate process. Fresh Chromium instances isolate canvas/compositor state. The `dynamic-lifecycle` case additionally checks no-scroll ambient motion, MutationObserver discovery, a second ambient handoff, pause/resume frame control and destroy cleanup. A fixture pass does not replace validation on the actual target site.

## Visual previews

The `previews/` directory contains captures of the same source nodes during reveal and after the ruler retracts:

- `source-dom-ruler-active.png` — page construction with the top and left viewport-edge scales active.
- `source-dom-ruler-retracted.png` — original page after the ruler retracts while offscreen work remains queued.
- `source-frame-active.png` and `source-image-active.png` — in-place frame and image reveal.
- `source-clipped-active.png` — a source element with an authored polygon clip revealed through a separate mask.
- `typography-site-default-typing.png` — original source text appearing in white with the source-anchored caret, using the configured content-root font.
- `typography-format-selection.png`, `typography-bold-selection.png` and `typography-italic-selection.png` — visible run-by-run selection before authored formatting is committed.
- `typography-formatted-final.png` — authored typeface, bold and italic restored after the selection pass.
- `copy-transfer-active.png` and `ruler-active.png` — repeated-frame copy wireframe and on-demand edge ruler choreography.
- `safari-glyph-typing-compat.png`, `safari-glyph-format-selection.png` and `safari-production-typing.png` — WebKit fallback glyph reveal, format-selection stage and the actual portfolio CSS/site-shell integration under Safari UA.

## Compatibility boundaries

CSS Custom Highlight is used by Blink/Gecko for native text Range reveal. WebKit bypasses its unreliable highlight paint path and uses source-anchored glyph spans. Browsers without either path must retain visible, functional source text rather than switch to a cloned page renderer. When an element already owns a CSS mask that cannot safely be composed, the engine leaves that source element visible instead of hiding it. Closed Shadow DOM, cross-origin iframe internals, protected media and arbitrary Canvas/WebGL drawing commands remain outside ordinary page-script inspection.

## Release lineage and deployment status

The v5.9.0–v5.9.1 entries are an archived exploratory branch. The v5.8.8–v5.8.9 records describe the selected v5.8 maintenance path. v6.0.0 introduced source-DOM-native rendering; v6.0.1–v6.0.3 hardened text style, caret/selection geometry and the render loop; v6.0.4 composes reveal masks with authored clipping and uses viewport-edge scales for alignment; v6.0.5 adds a canvas-only master-to-target copy gesture for repeated sibling frames while revealing the original target DOM in place. v6.0.6 adds the site-default typing and native authored-format selection pass. v6.0.7 removes resolved geometry from DOM-native content signatures, so font-induced grid reflow is remeasured without replaying completed source tasks. v6.0.8 resolves the default typeface from the configured content root (including a ShadowRoot host) and exposes/verifies the complete hyperlink editor action through the committed `link-attached` stage. v6.0.9 bypasses WebKit Custom Highlight painting for typing and uses source-Range-anchored glyph spans. v6.0.10 adds the missing WebKit selection rectangles beneath those glyphs and verifies that selected format runs visibly paint before authored font/bold/italic commit. v6.0.14 removes secondary dust, satellites, trails and diffuse glow sprites; adds exact offscreen task suspension/resumption; and projects the WebKit glyph layer through one compositor wrapper transform during ordinary document scrolling. v6.0.16 fixes source-text masking on the WebKit glyph path, paints line-merged selection rectangles beneath the glyphs, normalizes engine-authored typography signatures to prevent false task resets, and commits custom-font shaping only after the existing glyph is refitted to its source Range. Progress and text frontier freeze while hidden, the existing WebKit glyph node is retained, and work resumes at the saved position without restarting.

This v6.1.1 project archive is a locally prepared source release. It has **not** been committed to the remote `draft` branch or deployed to GitHub Pages.


## Mid-task continuation and simplified agent appearance (v6.0.14)

An offscreen task is a suspended state, not a restart. The regression now deliberately waits until a text or frame task is at or above 47% progress before scrolling away. It records the exact normalized task progress, visible grapheme count, typing/caret frontiers and renderer identity; verifies that all values remain frozen offscreen; then verifies that the same task resumes from the saved checkpoint and advances beyond it. WebKit must return the same glyph DOM object at the same source-anchored position (maximum measured drift 1.5 px); Blink/Gecko retain their native source Range/highlight frontier and source caret.

Agent rendering is simplified to crisp point cores. Diffuse radial glow sprites and their canvas cache have been removed, as have secondary dust, satellites, ambient motes, detached sparks, trails and inter-particle links. Compact tool reticles remain only while the agent is measuring, aligning, selecting or copying. `metrics.dustParticleCount`, `ambientMoteCount` and `metrics.diffuseGlowCount` are zero.


## v6.0.14 font-shape and WebKit glyph fitting

- Font readiness is resolved through `FontFaceSet.check()` plus matching loaded `FontFace` objects. Platform/system families are accepted when the browser confirms them ready, instead of waiting forever for a registered face that does not exist.
- Glyph text is written before any width measurement; typo/backspace replacement remeasures the same glyph node before the next paint.
- Font-family, weight, style, variation, ligature, numeric, optical-sizing and font-size-adjust properties are applied as one style transaction. The same glyph node is measured in the committed face and fitted to its source Range anchor before it is revealed again.
- A font commit does not create an additional glyph or crossfade a fallback glyph over the custom glyph.


## v6.0.16 WebKit source mask, selection and font commit

- The source-text visibility stylesheet is installed for both renderer paths. The WebKit glyph fallback no longer leaves the original live text visible underneath its overlay; original text is transparent only while a measured glyph fallback is mounted and is restored at the single source-DOM handoff.
- WebKit format selection is represented by merged per-line rectangles derived from original Range anchors. The selection layer shares the glyph wrapper's scroll projection and is painted below the glyphs, avoiding per-character highlight gaps and selection drift.
- Engine-authored typography changes are normalized out of task identity signatures, including equivalent CSSOM unit representations. This prevents scroll-band discovery from mistaking the engine's own source mask/font transaction for an author DOM change and resetting a partially typed task.
- Custom font commit waits for FontFaceSet readiness, applies the complete OpenType descriptor, writes current glyph content before measuring, refits the existing glyph node to the source Range width/baseline, and reveals the updated shape without a clone or crossfade.
- The dedicated WebKit-UA regression verifies the hidden source owner, visible glyph overlay, merged selection, font commit, exact source anchor, and one-time source-DOM handoff. Native Safari still requires confirmation on a real Safari/WebKit runtime.
