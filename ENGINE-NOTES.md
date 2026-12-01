# Dot Swarm Engine — ENGINE NOTES

**Selected runtime:** `v6.1.1` · **Architecture:** source-DOM-native in-place reveal · **Implementation:** standalone browser JavaScript

The selected v6.1.1 runtime continues the DOM-native v6 line. It layers theme-aware typing ink and theme-transition canvas choreography over the v6.0.16 renderer while keeping the viewport-edge ruler on a fixed dark graphite palette from v6.0.x, independent of the active website theme. The 3D/Platonic-solid artwork has been removed from the portfolio sample, not from the general mathematical engine canvas. Secondary dust/satellite/trail particles remain removed, offscreen suspend/resume is exact, and WebKit retains source-anchored glyph nodes. The current implementation builds on the v6.0.10 visible source-Range selection chrome and the v6.0.9 WebKit-specific, source-Range-anchored DOM-glyph fallback for browsers where CSS Custom Highlight exposes ranges but fails to paint some text structures. Chromium/Blink and desktop Firefox/Gecko retain the existing CSS Highlight path. Both paths preserve the site-default font typing → visible selection → authored font/bold/italic sequence, original text nodes and hyperlink stages. It also preserves v6.0.8 root-default typography/hyperlink diagnostics, v6.0.7 geometry retention, v6.0.5 repeated-frame copy gestures and v6.0.4 ruler/clip/mask behavior. v6.0.15 additionally installs the source-text mask for the WebKit glyph route, adds line-merged WebKit selection chrome, normalizes engine-owned typography mutations in task signatures, and refits glyphs atomically after font readiness. The historical v3–v5 subsystem notes are retained after this current architecture section; they are historical records, not instructions to re-enable the previous clone/canvas renderer.

## 1. The original website is the renderer

The original DOM is the actual website throughout construction. The engine scans it, builds an immutable geometry/semantic index, then progressively reveals the same source elements and text nodes. It never creates a replacement page, cloned page tree, copied media layer, canvas page screenshot or final snapshot handoff.

The scan records DOM order, ancestry, task dependencies, computed typography and paint, exact element boxes, grapheme Range rectangles, font sizes and baselines, clipping, stacking, link destinations, media objects and scroll ancestry. Geometry is refreshed only after initial scan or relevant content/layout invalidation; frame rendering consumes cached geometry.

## 2. Non-text source surfaces

Each task operates on the original source element. A generated stylesheet rule assigns a reveal property to that element; no canvas page painter is called in `SOURCE_DOM_MODE`. Frame/shape/control surfaces expand from their measured center; media and line-like surfaces reveal directionally. The original element retains its layout box and descendants.

An element that already has an authored `clip-path` is not given a replacement clip. When the browser supports CSS masks and the element has no authored `mask-image`, v6.0.4 adds a separate `mask-image` reveal. The authored `clip-path` and the engine mask intersect, preserving the original silhouette while the source object is revealed. If an authored `mask-image` already exists or mask composition is not supported, the source element remains visible (`source-visible-fallback`) rather than being hidden and then appearing as a completed block. Exact source fidelity takes precedence over a forced animation in that unsupported edge case.

The source task stylesheet records whether each rule uses `clip-path` or `mask-image`; stylesheet compaction preserves that mode. An existing task-owned rule is reused on repeated initialization calls, so the engine does not mistake its own mask for an author mask.

Explicit semantic hints are authoritative. An element explicitly tagged `data-cs="shape"` receives a shape task only; it must not also receive a duplicate inferred frame task that competes for the same source mask. Text ranges may coexist with a surface task on the same element because they control separate reveal channels.

## 3. Native text reveal, typography and caret

Text tasks always measure `Range` objects over the original text nodes. Chromium/Blink and desktop Firefox/Gecko use CSS Custom Highlight for progressive typing reveal with theme-aware default ink (`#111111` in light mode and `#FFFFFF` in dark mode). WebKit uses the `webkit-dom-glyph-fallback`: each committed grapheme is represented by a temporary `aria-hidden` span in the renderer overlay, positioned from its original measured Range rectangle and source baseline. This is not a cloned page tree or a copied text tree; original source text nodes remain the authoritative content and are restored at handoff.

The WebKit route exists because Custom Highlight API feature presence does not guarantee successful paint for every nested inline/flex/anonymous text-box structure. Since the source text owner is transparent during construction, a missed WebKit highlight can otherwise make text disappear. The fallback bypasses that paint path rather than weakening the source mask.

Both paths normalize the live source owner to the content-root default family, the theme-aware build ink (`#111111` in light mode or `#FFFFFF` in dark mode), weight 400 and normal style during typing. Each authored style run is visibly selected before its original family/weight/italic/decoration/color is restored. Chromium/Firefox selection uses Custom Highlight; the WebKit path draws measured selection chrome as an effect/tool mark. Fallback glyph styles are updated after commit so the overlay does not remain in its neutral typing style.

The caret uses cached grapheme rectangles. It does not call `Range.getBoundingClientRect()` during every paint frame. The CSS Highlight path uses an inline Range caret; WebKit uses an absolutely positioned caret at the same measured source insertion boundary (`typingCaretRenderMode: 'absolute-source-anchor'`). Character cadence (spaces, punctuation, pauses, mistakes, Backspace, format selection and hyperlink apply) remains independent of agent travel/build speed.

## 4. Canvas boundary

In `SOURCE_DOM_MODE`, the canvas is an effects/tool surface only. It may paint crisp primary agent dots with compact color/white cores, temporary tool/selection rings, edge rulers and compact source-task marks. It does not paint diffuse halos or generate secondary dust, satellites, ambient motes, trails, inter-particle links or orbit particles. It must never paint the page's background, cards, borders, controls, images or text. The native `renderBlueprint()` branch updates source masks and text Ranges and returns before the legacy canvas content painters.

Required diagnostics remain: `renderMode: 'source-dom-in-place'`, `sourceDomMode: true`, `copyRenderCount: 0`, `sourceCanvasContentPaintCount: 0`, `finishSnapshotValid: false` and `morphTransitionCount: 0`. Object identity checks (root, heading, text node, media node) are stronger evidence than counters.

## 5. Viewport-first task frontier

The blueprint may index the page, but task work is released only when it is in the restored visible viewport or its small configured margin and its dependencies are ready. Priority is current visible work, then nearby work in the scroll direction, then other eligible near-frontier work by worker distance. Offscreen unfinished tasks are suspended at an exact normalized progress/frontier, remain masked and freeze until visible again. The same task then resumes from that saved progress without resetting. Completed IDs remain complete on scroll away/back. The engine never jumps the visitor to the top.

## 6. Agents, orchestration and swarm movement

Agents are compact crisp point dots with a small colored core and white center. No diffuse glow/halo, secondary dust, satellite, trail or orbit particles are created. They are not arrow cursors. Task choreography is a state sequence (travel, click/select, wait, type, path/edge reveal, measure, align, link apply and duplicate/paste). Travel uses eased curved approach; flock separation, velocity alignment, cohesion and pointer avoidance remain active without preventing the target agent from arriving.

The supplied `swarm-site` archive was inspected as a compiled production bundle. Useful ideas were viewport-frontier scheduling, dependency-gated availability, task-level action generators, queue/scroll-aware worker growth, spawn/retire cooldown, flock steering and guide lifecycle. The implementation borrows those architectural patterns without copying its compiled source or artwork.

## 7. Worker and pace settings

| Setting | Desktop | Compact viewport |
|---|---:|---:|
| Base workers | 8 | 5 |
| Adaptive maximum | 10 | 6 |
| Detailed dots | 10 | 6 |
| Build speed | 3.0 | 3.0 |
| Agent speed | 2.8 | 2.8 |
| Typing speed | 4.2 | 4.2 |
| Worker frame budget | 9.5 ms | 8 ms |
| Idle cadence | 42 fps | 42 fps |

The pool starts at 8/5 with adaptive ceilings of 10/6. Typing cadence remains independent from agent travel and surface reveal speed; the editor phases are shortened without removing selection, formatting or hyperlink actions.

## 8. On-demand viewport-edge ruler

The ruler is a temporary measuring instrument, not a permanent grid and not a set of worker-to-object leader lines.

- The horizontal scale spans the viewport's top edge; the vertical scale spans the left edge.
- Both are positioned just outside the viewport when retracted: the horizontal scale spans the viewport width at the top, and the vertical scale spans the viewport height at the left. They slide inward only when an active task enters measuring/alignment/resizing/duplicate-alignment stages.
- Recent snap history keeps them visible for up to 700 ms after the last measuring task; then they slide back outside the viewport.
- Short ticks and compact coordinate labels sit on the scales. The scale surfaces are distinct from the page background but remain low-contrast. Only small notches identify the measured target; no long crosshair projections cut through the page.
- The ruler target is cached at geometry-measure time (`task.rulerAnchor`) and translated by the current scroll offset during rendering. The target calculation does not scan text segments each frame.
- No source-shell layout measurement is needed. `rulerShellMeasureCount` remains `0`; `rulerMode` is `viewport-edge-scales`.
- `recentGuideTasks` is a bounded recent registry, not a per-frame scan/sort of the full task graph.


**Theme invariance:** the viewport-edge ruler reads only from the immutable `RULER_PALETTE` (`fixed-dark-instrument`). Its panel, labels, ticks and target marks never branch on `activeThemeName` and never use the page palette. It remains visually identical in Mathematics and Magic modes.
## 9. Hot-path performance rules

Do not force synchronous layout from render code. Source element boxes, grapheme rectangles, caret position, text-selection boxes, hyperlink hit areas and ruler anchors are captured during scan/geometry invalidation. Scrolling only translates cached document-space points into viewport coordinates.

Reuse worker/editor/team-coordination scratch collections. Iterate bounded guide registries directly. Avoid per-frame `filter().sort().slice()` chains and new arrays/maps. Do not improve frame cost by dropping geometry, omitting dependencies, reducing source typography or revealing unseen content early.


## 10. Native typography editor pass (v6.0.6)

Text typography is a two-phase operation over the live page's original text nodes:

- `resolveTypingFontFamily()` resolves `site-default` from the configured content root's computed `font-family`; for a ShadowRoot it uses the host. If the root has no local declaration, its computed inherited value naturally falls back to the website's body font. Explicit site config can override it.
- `ensureSourceTextOwnerRule()` captures the original computed family, weight, font style and variable-font attributes for each source owner.
- `setOwnerTypographyRule(record, 'typing')` applies the temporary site font, regular 400 weight, upright style and neutral variants. It does not replace font size, line-height or the text node.
- `updateSourceTextReveal()` progressively adds the measured DOM Ranges to the white typing highlight and places the caret at the current measured source boundary.
- `updateTextFormatting()` resolves one currently active format run after evaluating all runs. This selection update occurs once per frame (not inside the per-run loop), avoiding a later queued run clearing the selected run.
- `updateSourceFormatSelection()` adds a native CSS Custom Highlight range for the authored run; the selection is visible while the source owner is still in the site-default, upright/regular typing style.
- At the apply threshold, `applySourceTextFormatting()` restores the original computed family/weight/style on the exact source owners represented by that run. The format selection is cleared only after the apply action.
- `measureTasks()` recognizes active engine-managed text typography overrides. Font-transition ResizeObserver measurements are accepted and update the source Range geometry instead of resetting the text task's progress. Genuine content/DOM mutations continue through the existing observer/refresh path.

The independent regression fixture uses a body font of Arial, a content root that sets Trebuchet MS, an authored Georgia heading, a `<strong>` run and an `<em>` run. It asserts Trebuchet MS/400/normal during typing and visible selection, then Georgia, weight 700 and italic after commit. This proves the engine follows the configured website content root rather than assuming `body` always owns the base typeface.

## 11. v6.0.6 telemetry additions

- `metrics.typingFontMode`, `metrics.typingDefaultFontFamily`
- `metrics.sourceFormatSelectionCount`, `metrics.sourceFormattedOwnerCount`
- Per task: `sourceVisibleCount`, `sourceOwnerTypography`, `sourceFormatSelected`, `sourceFormattedOwnerCount`, and each format run's flags/stage/applied state.


## 12. DOM-native geometry and signature retention (v6.0.7)

A page's computed grid tracks, flex sizing and element rectangles are live layout results, not content identity. A typeface change can legitimately alter a grid row from (for example) 320 px to 347 px without changing the source section or its semantics. Treating that result as a new task caused a completed frame to be reset and replayed after scrolling.

- `taskSignature()` omits measured width/height and resolved `gridTemplateColumns` / `gridTemplateRows` from DOM-native task identity. It continues to track semantic content, media sources, authored paint/style values and explicit build hints.
- `measureTasks()` always refreshes original document geometry, but a pure geometry delta never resets a source-DOM task. The reveal mask/caret/ruler can use the newly measured bounds while the task's progress and completion remain intact.
- Genuine text, child, media-source and relevant attribute changes continue through the indexed mutation/blueprint refresh and can reset the affected task. This change is not a blanket suppression of content updates.
- `taskStates[].sourceTypographyCommitted` and `metrics.sourceTypographyCommittedCount` expose text tasks that have completed the temporary site-default → authored typography commit.

Chromium verification retains all initially completed viewport tasks in top-first and bottom-first runs on desktop and mobile.

## 13. Repeated-frame copy tool (v6.0.5)

Repeated sibling frame tasks retain a master/copy dependency. The DOM-native renderer now visualizes the copy action explicitly:

1. `selecting-master` outlines the already measured source frame.
2. `duplicate-drag` moves an empty wireframe along a curved route from the source center to the destination center.
3. `aligning-duplicate` snaps the wireframe to the target's measured geometry and shows small alignment marks.
4. `committing-copy` retracts the tool mark while the original destination element is progressively revealed in place.

The wireframe contains no copied text, media, backgrounds, borders or page pixels. The target is not cloned and its geometry is not altered. The canvas is used only for the temporary tool path, outline, snap ticks and stage label. If source geometry cannot be measured or the target uses a source-visible fallback, the real source element remains authoritative.

New diagnostics: `metrics.copyToolPaintCount`, `metrics.duplicateFrameCount`, and `taskStates[].duplicateMasterElementId`, `duplicateIndex`, `copyToolStage`, `copyToolProgress`.

## 14. Runtime diagnostics

- Render/handoff: `metrics.renderMode`, `sourceDomMode`, `copyRenderCount`, `sourceCanvasContentPaintCount`, `finishSnapshotValid`, `morphTransitionCount`, `handoffMode`.
- Performance: `averageFrameMs`, `lastFrameCostMs`, `geometryMeasureCount`, `initialViewportBuildDurationMs`, `refreshCount`.
- Ruler: `rulerMode`, `rulerVisible`, `rulerProgress`, `rulerGeometry`, `rulerShellMeasureCount` (always zero in v6.0.7 and later).
- Tasks: `taskStates[].elementId`, `sourceMaskMode`, `suspendedProgress`, `suspendedSourceVisibleCount`, `resumeFromProgress`, `resumeFromVisibleCount`, `suspendCount`, `resumeCount`, `wasSuspended`, `typingMirrorRetained`, `duplicateMasterElementId`, `duplicateIndex`, `copyToolStage`, `copyToolProgress`, `linkReview.stage`, `linkReview.progress`, `linkReview.committed`, `sourceLayoutCaptured`, `sourceAnchorCount`, `typingAnchorErrorPx`, `typingFontSizeLocked`, `typingFrontier`, `caretFrontier`, `hyperlinkCount`, `formatRuns` and `deps`.

## 19. Dynamic DOM and API lifecycle (v6.0.8)

The dynamic-lifecycle fixture covers the complete post-build runtime, not only the initial reveal:

- Build all content in the initial viewport and enter `ambient` with the overlay still connected. Ambient primary agents continue moving when the visitor is not scrolling; no dust/motes are emitted.
- Insert a new semantic section into the original content root. MutationObserver/index discovery increments `refreshCount` once, adds the new frame/text tasks, and reactivates the renderer without reloading the page.
- Reveal the original inserted section and text nodes, then settle back to `ambient`. Existing root/header/text node identities and original link destinations remain unchanged.
- `pause()` changes state to `paused` and cancels the animation frame; the frame counter remains stable while paused.
- `resume()` restarts the frame loop and returns the completed page to ambient motion.
- `destroy()` disconnects observers, removes the overlay and engine-owned style/visibility state, and restores visible source DOM without replacing original nodes or rewriting links.

The regression asserts `ambientMoteCount === 0`, `motes.length === 0`, and moving primary agent dots, as well as `copyRenderCount === 0`, `sourceCanvasContentPaintCount === 0`, and `morphTransitionCount === 0` through dynamic discovery and the second ambient handoff. The fixture keeps its initial tasks in view because the scheduler intentionally does not complete offscreen pending work until the visitor reaches that viewport band; four separate viewport-first scenarios cover top/bottom entry on desktop/mobile.

## 15. Compatibility boundaries

Native text Range measurement is always used. CSS Custom Highlight is the preferred reveal path on Blink/Gecko. WebKit (including iOS WebKit browsers) uses source-anchored DOM glyph spans because highlight painting can omit some real-world structures; the original source text remains masked only while those visible fallback glyphs are present. If neither a safe native highlight nor the measured glyph overlay can be created for a task, preserve the source-visible state rather than hiding text or switching to a cloned page renderer. Existing author `mask-image` is not overwritten; if a clipped element also owns a mask that cannot be safely composed, preserve the source-visible state. Closed Shadow DOM, cross-origin iframe internals, protected media and arbitrary Canvas/WebGL drawing commands cannot be inspected through ordinary page JavaScript. Keep the original element and report the limitation instead of inventing an imitation.

## 16. Test workflow

Run from the package root:

```bash
node --check js/everisteNoir-engine.js
node tests/engine-invariants.test.cjs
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

Each Chromium scenario should run in its own process. Fixture passes are not a substitute for testing on the live target branch.

## 17. Repository and deployment status

This v6.1.1 package was prepared locally from the archived v6.0.16 project and v6.1.0 engine. The remote GitHub `draft` branch has not been modified, committed or deployed from this session.

## 21. Exact offscreen suspend/resume and source-anchor retention (v6.0.13)

The viewport scheduler is a suspend/resume scheduler, not a discard/recreate queue. When an active task leaves the build viewport, `releaseDistantAssignments()` records the task's exact normalized `progress`, `sourceVisibleCount`, `typingFrontier`, `caretFrontier`, suspension timestamp and suspend count. It masks the unfinished source, releases the worker, freezes the task in `pending`, and emits `everiste:swarm:tasksuspend`. The task does not advance while outside the active viewport.

The task's typing mirror is not destroyed. In the WebKit glyph path, its existing DOM glyph spans, caret state and source-Range anchors remain allocated in the overlay but hidden. When the page returns to the task, `assignTasks()` restores the saved progress before the next render tick, records `resumeFromProgress`/`resumeFromVisibleCount`, increments `resumeCount` and emits `everiste:swarm:taskresume`. The same existing glyph objects are made visible again. The text frontier then advances from the saved boundary. No source text is deleted/retyped, no Range is remeasured from the scrolled viewport, and no page layout is cloned. This same state-preservation mechanism applies to frames/media/other assigned tasks.

Engine-authored typography may legitimately change computed font weight, family, color, style and upstream Grid tracks during the editor sequence. `taskSignature()` therefore uses immutable source-style snapshots from `sourceTextOwnerRecords`/`textColorOriginals` for the affected text owner and frame/control signatures. It still tracks real source text, child, media, relevant attributes and author style changes. `measureTasks()` may refresh geometry without treating a typography-only layout delta as a new task identity.

The document body is not treated as a nested scroll container merely because `overflow-x: hidden` is set. `scrollAncestorsOf()` records only actual element scrollers whose scroll dimensions exceed their client dimensions. Document scroll therefore reprojects immutable document-space Range rectangles by the scroll offset; actual nested element scrollers continue to receive their own offsets. This avoids WebKit glyphs being remeasured against a moving viewport during ordinary page scroll.

Diagnostics: `metrics.suspendedTaskCount`, `taskSuspendCount`, `taskResumeCount`, `dustParticleCount`; `taskStates[].suspendedProgress`, `suspendedSourceVisibleCount`, `suspendedTypingFrontier`, `resumeFromProgress`, `resumeFromVisibleCount`, `suspendCount`, `resumeCount`, `wasSuspended` and `typingMirrorRetained`. Events: `everiste:swarm:tasksuspend` and `everiste:swarm:taskresume`.

## 22. Dustless agent rendering (v6.0.13)

`worker.satellites`, `ambientMotes`, `handoffMotes`, detached sparks, particle history trails and ambient mote links are no longer generated or drawn. `drawAmbientField()` paints only the primary clustered agent cores. Active agents retain a very restrained local core glow and a compact role-specific reticle while working (for example, selection/measurement around a text task); this is tool feedback, not an ambient dust cloud. `metrics.dustParticleCount === 0`, `ambientMoteCount === 0`, and `motes` is an empty array.

The current regression suite exercises exact text and frame suspension/resumption, two repeated offscreen cycles, frozen progress while hidden, WebKit glyph object identity/0 px position drift, and ambient motion with zero motes. The Safari/WebKit UA fixtures still execute in Chromium; a native Safari run on the user's actual WebKit version remains required for final platform acceptance.

# Historical Architecture Appendix

# EveristeNoir Swarm Engine — Historical Architecture Notes (v5.1.0–v5.9.1)

This appendix preserves the earlier architecture material supplied by the user. The v5.9.0–v5.9.1 sections describe experimental branches and are not v6 runtime instructions. The v5.8.8–v5.8.9 maintenance notes are also retained as historical context; the active runtime is documented before this appendix.

---

# Historical Appendix — Experimental v5.9.0–v5.9.1 Runtime Notes (Not Current)

## v5.9.1 — Sequential DOM Typing Mirror, Hyperlink Action & Repeated-Frame Copy/Paste

## Typing model

The supported-browser mirror no longer reveals characters by hiding the untyped range with CSS Highlights. It updates the cloned source Text nodes directly:

1. `collectTextSegments()` supplies grapheme records with source-node offsets.
2. `createTypingMirror()` maps source Text nodes to clone Text nodes and groups the grapheme records by source node.
3. `updateTypingMirror()` writes only the prefix through `visibleCount`, optionally replacing the active typo glyph.
4. A caret span is inserted at that same committed boundary. It is `display:inline`, has no content width, and draws its 2px stroke as `border-left`.

This makes the typed characters actual DOM text, not a fully present string covered by a paint mask. It also means the caret follows natural inline layout and wrapping. The caret is not allowed to sweep ahead independently. The current character appears when the insert key action completes; between key actions the caret remains after the last committed grapheme.

For browsers without the required mirror path, the canvas fallback still uses the progressive shaping/clipping renderer.

## Hyperlink action

`collectHyperlinkTargets()` recognizes semantic anchors inside each text owner, but only when the anchor's text is part of that task's collected text segments. Supported destinations include HTTP(S), `mailto:`, `tel:`, and fragment links. `javascript:` and other non-web executable schemes are not included.

A task with links receives a post-typing link phase in its schedule. `drawHyperlinkAction()` renders a selection and a compact link-tool panel with the sequence:

- Select link text
- Insert / Link
- Paste destination
- Apply hyperlink
- Link attached

The destination is displayed in abbreviated form. The live DOM already contains the author's real `href`; the animation delays exposing the exact DOM task layer until this edit gesture completes, then restores the real interactive link. This is a visual editor simulation, not a mutation of author content.

Plain text that resembles a URL is deliberately not transformed automatically. It has no authoritative destination metadata.

## Repeated frame copy / paste

`attachDependencies()` groups repeated sibling frames by matching tag name and class set (2–14 siblings), with the first frame as master. The copied frame animates from the master's measured rectangle to the target frame rectangle and uses the master's style/background recipe during the move. Its label progresses from COPY BLOCK to DRAG COPY to PASTE / ALIGN.

Child tasks depend on their containing frame. A copied frame itself depends on its master, so its text/media descendants cannot start until the frame has landed. Use `data-no-swarm-duplicate` on a repeated element to opt it out.

This is a DOM-aware visual copy/paste metaphor. It does not clone or replace the live application's component tree.

## Runtime diagnostics

- `taskStates[].typingModel`: `sequential-dom-text-node-reveal-v5` for the DOM mirror; `canvas-progressive-glyph-fallback` for the canvas fallback.
- `taskStates[].hyperlinkCount`, `hyperlinkStartProgress`, `hyperlinkEndProgress`, `hyperlinkProgress`, and `linkReview` expose link editing.
- `taskStates[].duplicateMaster`, `duplicateIndex`, and `parentId` expose repeated-frame dependencies.
- `metrics.hyperlinkTaskCount`, `metrics.hyperlinkCount`, and `metrics.duplicateFrameCount` summarize the new behavior.

## Validation scope

Validated with system Chromium using the bundled test runner. v5.9.1 tests include the typing fixture, the hyperlink/repeated-frame fixture, and viewport-first desktop-top and mobile-top cases. Desktop-bottom and mobile-bottom were covered by the v5.9.0 baseline but were not rerun for this patch release.

---

## v5.9.0 — Live DOM Source of Truth, Viewport Frontier & WAAPI Layer Handoff

## 1. Source of truth

The website's live DOM is the source design. During initialization the engine walks the configured root, records document geometry and computed styles, derives semantic/visual task metadata, and indexes elements once. For each task it builds a visual representation using the captured geometry/styles. When the task is complete, a clone is created from the original element and its computed style tree, then crossfaded into the original element.

The reconstruction is deliberately not a newly generated site layout. It is a staged visual rebuilding of the existing page. Original page JavaScript is never cloned into the overlay; the original DOM remains the interactive source after the layer morphs back.

## 2. Viewport frontier

- `bootAfterScrollRestore()` waits two animation frames after `pageshow`/document completion.
- Initial `scrollY` is sampled immediately before the first task frontier is created.
- Task geometry and indexes cover the configured root, but only viewport-intersecting/nearby tasks are eligible for worker assignment.
- Offscreen tasks keep `pending` state and remain masked.
- Scroll only updates viewport candidates and scheduler priorities. It must not call `scheduleRefresh()`.
- Revisited regions reuse the task graph and completed states.
- MutationObserver incrementally refreshes the graph only for real author DOM/content changes.

## 3. Text typing state machine

A text task uses a dedicated inline DOM mirror in the isolated overlay. The caret is inserted as an inline `<span>` at the current insertion boundary, so normal line wrapping determines its position.

Caret dimensions: width 2px; height `1.2em`; vertical alignment tuned to the text baseline.

State progression:

1. `typing`: caret opacity 1, no blink animation.
2. Every simulated key updates `lastInputAt` and resets idle time.
3. `idle-wait`: begins after typing stops; the caret stays fully visible for 500ms.
4. `blinking`: CSS `steps(1, end)` hard toggles opacity every 530ms for a 1060ms cycle.
5. `formatting`: after a complete blink hold, formatting runs are selected and applied.

Key scheduling is seeded per text task and contextual: ordinary characters 35–95ms, spaces 80–140ms, punctuation 250–450ms. Text box length/width selects a faster, normal, or compact pace profile. A deliberate correction sequence is represented in the task script: wrong character → 180ms hold → Backspace → correct insertion.

The initial typing layer forces a white, upright/normal face. The original computed bold/italic/color runs are applied later as selection/format passes. The final DOM morph restores the original site's computed style.

## 4. Per-layer handoff without observer feedback

The earlier handoff wrote temporary CSS variables and a `transition` declaration into live inline `style`. MutationObserver treated those as author changes and rebuilt the task graph, producing visible stutter. v5.9 uses the Web Animations API to animate the live element's opacity as a temporary animation effect. It does not alter the site's inline style. Engine-owned `data-everiste-swarm-*` attributes are ignored by the content observer.

Normal scroll no longer rebuilds the task graph. Tests assert `refreshCount === 0` after viewport changes.

## 5. Compatibility boundaries

Open Shadow DOM is traversed where accessible. Closed roots, browser-protected pages, cross-origin iframe internals, and protected canvas/video frames are not accessible to page JavaScript. A visual placeholder or available browser snapshot may be used for those elements. The overlay reproduces appearance, not application event handlers; original page behavior becomes live when each region morphs back.

---

# Historical Subsystem Specifications & Evolution (v5.1.0 – v5.8.0)

## v5.8.0 — Viewport-First Build Model, Blueprint-to-DOM Handoff & Word-Inspired Typing

## Product principle

The existing website is the design specification. The engine does not create a replacement site design. It indexes the site's real DOM, uses computed CSS and document geometry to construct a temporary visual blueprint, then reveals/morphs each completed layer back to the original live DOM. The live page remains the authoritative implementation for interaction, accessibility, links and responsive behavior.

## Viewport-first build model

1. **Scroll restoration gate** — wait for `pageshow` (or an already-complete document), then wait two `requestAnimationFrame` turns before initializing. This gives browser history/fragment restoration and responsive layout a chance to settle.
2. **Local discovery window** — the element index is maintained incrementally. Initial discovery samples around the current document/viewport position; it is not a sequential page-top timeline.
3. **Task eligibility** — a task must intersect the current viewport (with a small configurable margin) before a worker can start it. An offscreen ancestor cannot block a child that is visible now.
4. **First viewport** — keep the original site root hidden while the visible tasks are reconstructed. Once the current viewport's required tasks are done, cache the blueprint snapshot and reveal the live page.
5. **Unfinished layer masks** — after initial exposure, unfinished tasks outside the viewport remain masked. The root itself stays live; completed visible tasks are revealed, while hidden tasks are only opened after their own build.
6. **Scroll into a new band** — update the viewport frontier, run incremental discovery for that band, then assign workers. Previously completed tasks preserve their state.
7. **Return to a previous band** — completed tasks are not rebuilt. In-progress offscreen tasks retain progress and can resume when visible again.
8. **Dynamic content** — newly inserted nodes are placed in a priority discovery queue and are considered even when outside the current sampled band.

## Blueprint-to-DOM handoff

- The first viewport is rendered using the blueprint canvas and real DOM geometry.
- A static snapshot is captured for the transition.
- The live page is exposed after the initial viewport is built.
- Offscreen unfinished layers are masked individually rather than hiding/fading the whole website.
- In live-overlay mode, render work is limited to active and morphing task layers; the renderer does not repaint the entire document blueprint each frame.
- Worker and mote handoff diagnostics remain available through `metrics.handoffWorkerDeltaPx` and `metrics.handoffMoteDeltaPx`.

## Word-inspired typing pipeline

- Text is shaped as runs for rendering, but the caret and reveal frontier are distinct.
- During the opening lead phase, the caret moves quickly ahead while the visible glyph frontier remains at the start.
- During typing, the caret stays ahead while the glyph mask progressively reveals the shaped run.
- Punctuation adds pauses; spaces are lighter; capitals/digits and dashes have small timing weights.
- The script pace is based on text length: long paragraphs are faster, small labels are slower and more likely to contain a bounded correction.
- The simulated correction sequence inserts an alternative glyph, issues a backspace event, then inserts the intended character.

## White-first typography and delayed formatting

- Default construction color is `#FFFFFF` and style is upright/regular.
- The engine records source inline style runs but does not apply their bold/italic/decoration/variant styling during the initial typing pass.
- After typing, special runs enter a selection/format pass and the original computed formatting is applied.
- Authored accent phrases are handled separately by the semantic phrase color review; ordinary text remains white. A bold run alone is not automatically an accent target.

## Configuration

Typical settings (all optional):

```js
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
  initialViewportMorphMs: 360,
  taskMorphMs: 190,
  glowIntensity: 0.18,
  showHud: true,
  showGuides: true,
  continuousIdle: true
};
```

`buildPolicy` is fixed to `visible-viewport-only` in v5.8.0. The engine intentionally does not read or honor `prefers-reduced-motion`, per the project requirement.

## Runtime diagnostics

`EveristeNoirSwarm.metrics` includes:

- `initialViewportTaskCount`, `initialViewportExposedAt`, `livePageExposed`
- `taskStarts`, `taskCompletions`, `completed`, `activeCount`, `pendingCount`
- `refreshCount`, `discoveredBands`, `visibleCandidateCount`, `paintBandCount`
- `averageFrameMs`, `lastFrameCostMs`, `geometryMeasureCount`
- `typoTaskCount`, `formatRunCount`, `formatAppliedCount`
- `handoffWorkerDeltaPx`, `handoffMoteDeltaPx`

`EveristeNoirSwarm.taskStates` exposes each task's document Y position, state, hidden status, progress, typing phase, caret frontier, typing frontier, typo count, format runs and page-band identity.

## Known boundaries

- Closed shadow roots and cross-origin iframe DOM cannot be inspected by page JavaScript.
- Canvas/WebGL and protected media are represented using available metadata or safe approximations; they are not reconstructed from their internal drawing commands.
- The blueprint uses computed styles and browser geometry; it is not a screenshot-level pixel clone. The live DOM/CSS is revealed as the authoritative final page.
- Browser font shaping/rasterization details can vary by browser and installed font availability.
- Runtime validation in this release was performed with Chromium 144 on desktop and mobile-sized viewports. Other browsers and arbitrary third-party sites still require their own validation.

---

## v5.7.0 — White-First Semantic Phrase Color Review (CSS Custom Highlight API)

## Core design

EveristeNoir is a DOM-aware reconstruction engine. It indexes semantic DOM scopes, derives stable tasks from text/layout/media/control elements, organizes them into visual-region supervisors, and assigns role-based workers against a viewport frontier. The live DOM remains authoritative after the cached blueprint reveal. Long-page bands are additive and bounded; scrolling does not rebuild the whole task graph.

## Runtime stages

1. **Index / discover** — index configured roots and open Shadow DOM scopes; incremental child-list mutations update the index.
2. **Measure** — capture document geometry, text Range fragments, clipping ancestors, scroll ancestry, writing mode, grid/flex layout and visual salience.
3. **Plan** — build a supervisor tree from semantic regions and substantial layout containers; rank tasks by view relevance, semantic salience, role affinity, wait age, supervisor continuity and frame budget.
4. **Construct** — agents perform staged frame, media, shape, type and text-block construction gestures.
5. **Review typography** — measure replacement-font line maps and, when needed, expand or narrow the text box to preserve the original line rhythm.
6. **Review emphasis** — select only marked or authored-accent phrases, preview a small color palette and commit or preserve the phrase color.
7. **Settle / reveal** — agents and motes converge on a shared ambient phase; the cached blueprint crossfades above the existing live DOM without hiding/rebuilding the page a second time.
8. **Ambient** — only the low-cost particle/agent layer remains active.

## v5.7 — white-first semantic phrase color review

### Default text color

The construction painter uses `BUILD_TEXT_COLOR`, default `#FFFFFF`. A text run without an emphasis target always receives that color. Font weight, italic style or being a complete paragraph does not independently trigger accent review.

### Target discovery

`detectTextEmphasisTargets(task)` scans character-level DOM Range parts. It recognizes two classes of target:

- **Authored color difference:** a nested `em`, `strong`, `mark`, `b` or `span` has a computed color whose normalized RGB distance from the text task's base color is above `textEmphasisColorDistance`.
- **Explicit author marker:** an inline wrapper carries `data-swarm-emphasis`, `data-color-emphasis`, `data-text-accent` or `data-swarm-accent`.

The scanner excludes links, buttons, code/pre and ignored subtrees. It groups consecutive characters under the same outer wrapper and source color, including phrases split over nested text nodes. The default cap is three phrases per task, with configurable character/word bounds.

### Palette scoring

`getSharedTextPalette()` samples authored text colors and theme colors, including `--accent`; `textColorPalette` may add brand-specific options. `scoreTextColor()` checks contrast against the nearest opaque surface, distance from the authored color, palette reuse and semantic context. Existing authored accent colors are preserved when a candidate is sufficiently close. Explicitly marked phrases that start white receive a preference for the site's accent candidate, subject to the same contrast filter. If no accent satisfies the threshold, the original white is retained.

This is a deterministic design heuristic, not an NLP model. The engine does not independently decide that a random noun is important. Authors control emphasis through existing colored inline markup or explicit attributes.

### Exact phrase application

The v5.6 implementation used a broad marker on the text-bearing parent. That was too coarse: one phrase's accent could leak into neighboring words. v5.7 removes that approach.

- Each review stores `startIndex` / `endIndex` into the task's DOM Range parts.
- Canvas runs are split only at phrase boundaries; all ordinary text uses white.
- Agent selection and palette geometry target the phrase rectangle, not the whole paragraph.
- Live phrase color is committed through the CSS Custom Highlight API and a unique `::highlight(name)` rule.
- The engine never wraps text nodes, changes parent color, or sets a broad marker attribute.
- `destroy()` deletes only engine-owned highlight names and review stylesheet rules.

Browsers without CSS Custom Highlight support still render white-first construction and selection/palette animation, but cannot commit the final live-DOM phrase color. Chromium 144 is the tested runtime in this release.

## Typography and font-wrap preservation

Text placement is based on DOM Range geometry. Consecutive text fragments are grouped by node, inline style and baseline for Canvas shaping. The typewriter uses a shared text frontier and caret coordinate. The font-wrap fitter captures the fallback line map and tests bounded width expansion/contraction after the target font loads. It prioritizes original line count and word-break rhythm and penalizes new single-letter orphan lines. The resize gesture is shown as `EXPAND` or `NARROW`; author CSS is kept in a separate stylesheet rule and restored on invalidation/destroy.

Canvas text is not guaranteed to be pixel-identical to DOM text for all complex-script shaping, variable font features, text shadows or inline decorations.

## Rendering and long pages

The reconstruction uses a cached finish snapshot and a separate dynamic agent/particle layer. Scroll advances the viewport frontier and selects nearby paint buckets; it does not rebuild the entire task graph. Dynamic DOM insertions enter a priority discovery queue even when outside the current viewport. Resize remeasures geometry and paint bands without full discovery. Working sets are bounded by `maxTasks` and `maxDiscoveryNodes`.

Particle glow uses a crisp core and a subdued cached halo (`glowIntensity` default 0.18). The renderer suspends when the document is hidden. No operating-system reduced-motion preference is read.

## Public diagnostics

- `textColorPolicy`: `white-base-semantic-phrases-only`.
- `emphasizedPhraseCount`, `textColorReviewCount`, `textColorAppliedCount`, `textColorPreservedCount`.
- `taskStates[].colorReviews[]`: phrase text, character offsets, explicit/forceAccent flags, stage, chosen color, contrast and commit status.
- `everiste:swarm:textcolor`: event emitted on phrase commit/preserve.

## Known boundaries

- Closed Shadow Roots and cross-origin iframe documents cannot be inspected.
- Arbitrary clip-path/mask/perspective geometry is not reproduced exactly.
- Browser Canvas shaping may differ from native DOM rasterization for complex scripts and some advanced font features.
- CSS Custom Highlight API is required for committing exact live-DOM phrase color.
- Performance and visual fidelity should be validated on the target site and devices; fixture results are not universal guarantees.

---

## v5.5.0 – v5.6.0 — Perceptual Reconstruction, Hierarchical Workers, Font-Wrap Fitting & Color Review

## Design goals

- Reconstruct pages from semantic DOM, geometric layout boundaries and measured text ranges rather than from a fixed intro timeline.
- Preserve clipping, nested scrolling, sticky and fixed geometry.
- Paint typography as shaped runs while retaining DOM Range geometry as the source of placement.
- Organise work through a hierarchy of visual-region supervisors.
- Preserve momentum and particle identity through the settling-to-ambient transition.
- Keep the live semantic DOM interactive after construction while a compact lower-right constellation remains in motion.

## Runtime pipeline

1. Index DOM scopes and open shadow roots; discover semantic text, controls, media and painted boxes.
2. Create typed tasks with stable identity, signatures, parent dependencies, visual-region membership and semantic priority.
3. Measure document rectangles, text fragments, overflow clipping ancestors, nested scroll ancestry and layout metadata.
4. Build a supervisor tree from semantic landmarks and substantial Grid/Flex ancestors. Leaf supervisors own task assignments; parent supervisors aggregate descendant load and worker membership.
5. Wait for actual custom-font readiness. Keep the fallback and target font anchored to the same DOM Range geometry.
6. Advance a viewport frontier and score available work by viewport relevance, semantic importance, wait age, role affinity, travel cost, region fairness, supervisor continuity and frame budget.
7. Paint frames, controls, media, lines and shaped text runs while a geometric worker swarm performs construction.
8. Transfer workers and selected motes through velocity-continuous cubic curves into their exact ambient orbital coordinates. No fresh random particle cloud is created at the handoff.
9. Observe meaningful DOM mutations and nested scroll events; update changed geometry and preserve unaffected task state.

## Perceptual layout model

A task exposes document-space `docRect`, optional `clipRect`, `pageBand`, `longPage`, a layout descriptor and `supervisorPath`. Layout descriptors include display mode, grid track counts and templates, grid auto-flow, flex direction/wrap, gaps, alignment, direction, writing mode, positioning, child count and aggregate region bounds.

Visual boundaries are semantic landmarks (`main`, `header`, `nav`, `section`, `article`, `aside`, `footer`, `[role=region]`, `[data-swarm-region]`) or substantial Grid/Flex parents. A task is assigned to the nearest boundary as its leaf supervisor. Parent boundaries aggregate descendant task status and worker membership. The supervisor API therefore represents an actual ancestor tree, including `parentId`, `childIds`, `depth`, `directTaskCount` and rolled-up `taskCount`/status counters.

Clipping bounds are intersections of ancestor client boxes for axes whose overflow is not visible. `scrollAncestors` contains overflow-auto/scroll ancestors. Captured nested scroll events remeasure affected layers; sticky and fixed elements are remeasured as visual position changes. Rectangular overflow clips are supported. Arbitrary clip-paths, masks, complex rounded clipping, perspective and transformed vector outlines are not rasterized exactly.

## Typography model

Each grapheme remains attached to a browser `Range`, which supplies placement and line fragment geometry. Consecutive visible graphemes are grouped when they share the same Text node, inline style object and baseline. The painter sends the whole run to `CanvasRenderingContext2D.fillText`, allowing normal Canvas/browser shaping to retain kerning, standard ligatures and contextual joining inside the run; this avoids the old per-grapheme paint path that broke kerning and joined forms.

The style descriptor records font family, size, weight, style, stretch, kerning, optical sizing, variation/features, ligature/numeric variants, synthesis, letter/word spacing, text transform/decoration, direction, writing mode and text orientation. Canvas applies the properties supported by the active browser. Vertical text continues to use per-glyph placement from DOM Range geometry, including sideways rotation for Latin-like glyphs when requested.

The Canvas renderer is still not a complete DOM text rasterizer. Complex script shaping, CSS font-feature/variation controls, some bidirectional edge cases, text shadows and complex inline decorations can differ from native DOM painting. The text DOM is restored and remains authoritative after the build. This engine should not claim pixel-identical reproduction of the browser's final typography.

## Hierarchical worker system

Each worker has a role (`layout`, `type` or `media`) and a current leaf supervisor. Assignments register the worker in the leaf and each ancestor supervisor; task status counters update along the same path. The score includes:

- distance to the task and viewport relevance;
- semantic priority and wait age, preventing starvation;
- role affinity and task continuation;
- region fairness and supervisor continuity;
- estimated task duration and long-page band distance;
- current frame cost / `workerBudgetMs`.

The scheduler evaluates at most 96 ranked candidates per worker assignment. `workerBudgetMs` defines an approximate render-cost target. When measured cost exceeds the target, fewer new tasks are assigned; already active work is not abruptly discarded.

## Long-page discovery and mutation handling

Each light-DOM or open-shadow query scope is indexed once. Child-list records update the membership index incrementally, keeping document order for the sliding discovery window. Ordinary scrolling does not rebuild a full `querySelectorAll('*')` list. The live discovery window is capped by `maxDiscoveryNodes` (default 60000); the active task graph is capped by `maxTasks` (default 5000, configurable 64–8000). Previously discovered task objects are retained for revisits, and stale disconnected elements are removed from live indexes.

MutationObserver filters unrelated attributes and non-semantic child changes. Relevant changes are coalesced; task signatures use bounded text/style inspection and paint/layout-affecting properties. Unchanged tasks retain state; changed tasks can be reset locally. ResizeObserver and asset/font lifecycle events update geometry when required.

## Settlement animation and handoff

At build completion the worker pool and selected motes each receive a cubic Bezier path. The first control point carries the particle's current velocity, preserving its initial tangent; the last control point equals the target so arrival velocity eases to zero. A small `sin²` side arc adds curl while keeping endpoint tangents continuous. Workers share a duration ending on the same predicted orbital phase used by ambient mode.

The motes selected for persistence are retained by object identity. At handoff, their exact coordinates, phase, color, orbit and history are mapped into ambient state; worker coordinates are not reset. The ambient target formula is the same as the predicted finish target. This eliminates the visible second snap caused by the previous implementation respawning motes and relocating workers as ambient mode began.

## Configuration and hints

```js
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
  showHud: true,
  showGuides: true,
  continuousIdle: true
};
```

Optional `data-cs` hints: `frame`, `pop`, `type`, `words`, `media`, `line`, `shape`, `none`, `skip`. `data-swarm-priority` / `data-cs-priority` accepts -2 to 5. `data-cs-copy="false"` disables repeated-frame grouping.

## Runtime API

`window.EveristeNoirSwarm` exposes `version`, `state`, `revealing`, `revealProgress`, progress and task counts, `taskStates`, `agents`, `supervisors`, `motes`, `metrics`, `textColorReviewCount`, `textColorAppliedCount`, `textColorPreservedCount`, `layerKinds`, `buildModes`, and lifecycle methods `refresh()`, `add()`, `setSpeed()`, `pause()`, `resume()` and `destroy()`.

Notable metrics: `averageFrameMs`, `lastFrameCostMs`, `lastRefreshMs`, `ignoredMutationCount`, `coalescedMutationCount`, `nestedScrollCount`, `geometryMeasureCount`, `activeWorkerBudget`, `pageHeight`, `pageBands`, `indexedElements`, `indexedDiscoveryNodes`, `supervisorCount`, `activeSupervisorCount` and `supervisorDepth`.

## Motion behavior

The engine deliberately ignores `prefers-reduced-motion` completely. No `matchMedia` query, change listener or CSS media-query override is used for that preference. Animation runs for all visitors unless a site developer explicitly calls `destroy()`. The hidden-tab lifecycle still pauses rendering while `document.visibilityState === 'hidden'` and resumes when the page becomes visible.

## Known boundaries

- Closed shadow roots cannot be inspected; cross-origin iframe contents are outside the host page DOM.
- CORS-protected media, WebGL canvases and protected video frames may use placeholders.
- Arbitrary clip paths, masks, perspective and transformed vector outlines are not reconstructed exactly.
- Canvas shaping for complex scripts and CSS font-feature/variation controls can differ from native DOM text painting.
- Active tasks are capped by `maxTasks`; live discovery is capped by `maxDiscoveryNodes`. Performance varies by device, GPU, fonts, media and page structure.


## v5.1.0 — insertion-frontier typography

The earlier type renderer assembled a partial prefix and assigned one averaged
alpha to the whole shaped run. This could make the visible prefix appear to
advance faster than the insertion caret. The v5.1 renderer instead paints a
complete shaped run into a clipped region whose edge is calculated from the
same grapheme Range rectangle and timeline fraction used to position the caret.
Only text up to that frontier is visible. This preserves Canvas shaping for the
run while preventing the text and caret from using independent progress clocks.

The character timeline uses a lower, explicit cadence with longer weights for
sentence punctuation, shorter weights for whitespace, and a small deterministic
variation. `TYPE_REVEAL_FRACTION` reserves 72% of task progress for the type pass.
The API's `taskStates[].typingFrontier` is a diagnostic snapshot, not a control
surface.

## v5.1.0 — visual salience heuristic

Each discovered task receives a visual profile with its effective foreground /
nearest opaque background contrast, font scale and weight, semantic role,
interactive state, surface treatment, shadow, border and stacking context. The
bounded salience score contributes to queue priority and is summarized in
supervisor role counts. It is an intentionally explainable heuristic; it does
not perform screenshot-based computer vision or claim to understand arbitrary
visual semantics.


## v5.2.0 — staged reveal and observer self-mutation suppression

The settlement endpoint is no longer followed by an immediate render-mode swap. The engine first removes its optional `swarm-building` marker, seeds the ambient field from the exact handoff coordinates, and enters a `revealing` phase. During this phase, the opaque reconstruction blueprint is rendered with an alpha of `1 - smooth(progress)` while the live semantic DOM is visible beneath it. Ambient motes and worker glyphs are painted after the fading blueprint, keeping the corner constellation visible throughout. When the configured transition completes, the renderer enters steady `ambient` mode.

`revealDurationMs` defaults to 680 ms and is clamped to 420–1200 ms. The API exposes `revealing`, `revealProgress`, and the `pagerevealstart` event. The overlay host is mounted under `document.documentElement`, outside `body`, so site-shell suppression rules do not hide the canvas itself.

A second issue could imitate a page reload: the MutationObserver sees the engine removing `swarm-building` from `<html>`, treats the ancestor class mutation as a layout change, and schedules a graph rebuild. v5.2 records `attributeOldValue` and filters only a class mutation whose old and current token lists differ solely by `swarm-building`. Other theme, layout and content class changes remain observable.


## v5.4.0 — persistent page bands and editor gesture choreography

The discovery window advances through document-space page bands, but the active graph is no longer replaced by the newest window. Each band is requested once and merged into the current graph. Previously discovered task objects retain their status, signatures and supervisor linkage when the visitor returns to an earlier section. The live graph remains bounded by `maxTasks`; when the cap is exceeded, the scheduler retains active work, tasks in the current viewport and higher-priority pending work before distant low-priority tasks. Task objects not currently in the bounded graph remain in the element index until its own cleanup threshold, allowing them to be restored when their band becomes relevant again.

ResizeObserver now has a geometry-only role. It remeasures task rectangles, text fallback ranges and the paint-band index; it does not perform DOM discovery or rebuild the supervisor graph. MutationObserver owns content discovery. Scroll processing updates the viewport frontier, sticky/fixed geometry and a small set of nearby paint buckets. Normal scrolling does not filter the whole task collection.

The canvas paint list is indexed by document-space vertical bands. A tall task is registered in each band its rectangle overlaps; sticky/fixed tasks are maintained in a separate small list. This keeps viewport paint selection proportional to nearby content. The sample site no longer applies `backface-visibility:hidden` to the entire site shell, avoiding an unnecessary whole-page compositing hint.

Editor actions are staged and visible. Active layer selection uses a dashed selection frame and resize handles; frame/media tasks expose rotation and crop gestures; text tasks show an I-beam and a live insertion frontier; layout tasks show a pointer. Handles pulse, the active cursor leaves a short tapered trail, measurement labels identify the live dimensions/font metrics, and a progress rail tracks the selected task. The overlay is decorative and does not mutate the semantic page layout.


## v5.4.0 — off-window dynamic discovery and long-page rendering stability

Mutation-added elements and their insertion owner are retained in a bounded `pendingDiscoveryElements` set. This queue is merged into one discovery pass regardless of the moving scroll window, then task geometry is measured before max-task ranking. Once a node is represented in the task index, it leaves the pending queue. This prevents offscreen appended content from being missed without reverting to a full-page query on each scroll.

The long-page renderer keeps discovered page bands in an additive bounded graph. A document-space paint-band index limits per-scroll paint selection to nearby tasks and sticky/fixed layers. ResizeObserver refreshes geometry and paint buckets only.


## v5.5 — subdued particle lighting and baseline-preserving font fitting

- Particle cores remain crisp geometric marks. The ambient halo now uses a smaller cached sprite, a narrower radial falloff and a default `glowIntensity` of 0.18 (configurable from 0.04 to 0.45). Construction caret and media scan-line shadows were reduced as well, so the interface reads as precision tooling rather than an over-bloomed neon effect.
- Before a target typeface is applied, the engine captures the fallback Arial line map. After the target face loads, DOM Range line metrics detect one-letter orphan lines, split words and major line-count drift.
- A bounded candidate search tests width expansion and contraction against the parent content box. The objective prioritizes baseline line count and word-break rhythm, penalizes new single-letter lines, then prefers the smallest width correction. Expansion is capped at 20%; contraction at 22%.
- Text width corrections are stored in a dedicated scoped stylesheet rule, not author inline styles. Centered boxes keep their center anchor while expanding or contracting. Each CSSOM rule is deleted when its fit is invalidated or the engine is destroyed; repeated font changes do not accumulate unused rules or create content MutationObserver feedback.
- During a fit, the text agent temporarily enters `resizing`, targets the expansion/contraction edge, switches to a horizontal resize cursor and animates the selection frame between the old and fitted text-box geometry. The stage label reads `EXPAND` or `NARROW`. Vertical and sideways writing modes are excluded from width fitting.
- `fontWrapFitCount` and `taskStates[].fontWrapFit` expose fit diagnostics. The regression fixture uses a wide monospaced face to produce a one-letter orphan and a condensed face to exercise the opposite narrowing path.


## v5.5.0 — restrained glow and original-line font fitting

- Particle cores use a narrower, lower-intensity halo (`glowIntensity: 0.18` by default). Caret and media scan-line shadows are reduced to keep editing marks crisp.
- The engine captures the pre-switch Arial DOM Range line map, then tests bounded expansion and contraction candidates after the replacement face loads. Scoring prioritizes original line count and word-break rhythm and rejects new one-letter orphan lines.
- Centered boxes preserve auto margins. Width corrections use scoped CSSOM rules and are removed on invalidation or `destroy()`.
- When a correction is selected, the worker approaches the text object before the resize gesture begins. The text-box resize clock begins only after the worker reaches the object; the selection frame, side handle and horizontal resize cursor animate as `EXPAND` or `NARROW`.


## v5.6.0 — deliberate text-color review

A text task now has a post-typing color-review stage. The agent selects the completed text run, shows selection bounds and a restrained blue highlight, opens a compact palette, previews alternatives and commits the contrast-aware choice. The sequence is represented in worker/task state as `selecting-text`, `opening-palette`, `previewing-color`, `applying-color` and `color-committed`.

Palette candidates are drawn from the existing page text colors and the engine theme palette; `config.textColorPalette` can provide additional CSS colors. The scorer evaluates WCAG-style contrast ratio against the nearest opaque ancestor surface, distance from the authored color, palette reuse frequency, and a small semantic affinity (accent for headings, ink for body text). The authored color is always retained. If the top candidate is visually close to the authored value, the review preserves the original rather than recoloring for its own sake. This is a heuristic design review, not a universal model of brand taste.

During preview, shaped text runs are repainted with the active swatch on the reconstruction canvas. On commit, the engine creates a stylesheet rule scoped to the text-bearing parent nodes using a unique `data-everiste-swarm-colors` token. Original computed colors and prior marker attributes are tracked separately. No authored inline style is overwritten. `destroy()` removes every color rule and marker and restores the original rendering. Links and interactive controls are excluded from broad recoloring to preserve semantic contrast and affordance.

The marker attribute is intentionally excluded from content-significant mutation handling. Color commits therefore do not cause a blueprint refresh. `taskStates[].colorReview` exposes stage, active/selected state, progress, preview and chosen colors, options, applied/preserved status and contrast before/after. `textColorReviewCount`, `textColorAppliedCount` and `textColorPreservedCount` are available through the API and metrics. Each decision emits `everiste:swarm:textcolor`.


## 18. Root-default typography and hyperlink action diagnostics (v6.0.8)

- `site-default` is now resolved from the configured page content root's computed font stack. This supports design systems where `body` uses one fallback family but the actual site shell sets a different typography family. A ShadowRoot resolves through its host; an unstyled root inherits the normal body stack.
- The visible typing pass still forces white, regular (400), upright text only for the temporary entry phase. It does not replace source font size, line-height, text nodes or measured source anchors. Authored font family/bold/italic styles still return only after each run is visibly selected.
- `taskStates[].linkReview` exposes `{ stage, progress, display, committed }`. The hyperlink choreography has observable states: `select-link-text`, `insert---link`, `paste-destination`, `apply-hyperlink`, and `link-attached`. This is a rendering/interaction audit of the actual source anchor; the engine preserves the original `href` rather than guessing or rewriting destinations.
- Regression fixture intentionally differs the body and root fonts (Arial vs Trebuchet MS) and verifies typing and format selection use the root font, then checks final Georgia / bold / italic styles. The long-copy fixture waits for a committed `link-attached` state and confirms the source `href` is unchanged.


## 19. WebKit / Safari source-anchored typing fallback (v6.0.9)

- The failure mode was a mismatch between API support and paint reliability: some Safari/WebKit builds expose `window.Highlight` and `CSS.highlights`, but do not paint every range in particular anonymous, flex and nested inline text structures. The original source owner is temporarily masked, so a non-painted highlight appears as missing text.
- `IS_WEBKIT_ENGINE` is based on the AppleWebKit engine token, not the Safari product name. It therefore covers iOS browsers that use WebKit even when their UA contains `FxiOS`, `CriOS` or `EdgiOS`. Blink/Chromium UAs are excluded by their Chrome/Chromium token; desktop Gecko Firefox never matches AppleWebKit.
- `USE_WEBKIT_GLYPH_FALLBACK` bypasses `CSS.highlights` for progressive typing. `updateSourceTextReveal()` forwards the same visible-count, caret frontier, typo and timing state into `updateTypingMirror()`. `createTypingGlyph()` creates only the visible grapheme spans, using `sourceAnchorRect()` from the immutable source Range scan. Scroll changes reproject those cached source coordinates; they do not remeasure the whole text on every frame.
- `applyTypingGlyphStyle()` keeps fallback glyphs white/site-default/400/normal while typing, then applies the corresponding source-authored run only after `formatRun.applied`. Existing visible glyphs are restyled during the format commit, so Safari does not need a new key event to reflect bold/italic/font changes.
- The WebKit format selection uses measured canvas selection chrome, not CSS Custom Highlight. This is tool/selection artwork only; page glyphs are still DOM spans and the canvas never paints page text.
- The fallback caret is anchored to the same measured source insertion boundary, but is absolutely positioned rather than inline. Diagnostics distinguish `typingCaretInline`, `typingCaretAnchored` and `typingCaretRenderMode`. The fallback overlays are removed at the original source-DOM handoff.
- `tests/run-playwright-regressions.py --only safari-typing` applies a Safari user agent in Chromium to exercise the branch and checks visible white glyphs, source font/400/normal style, caret, six applied style runs, original DOM/text-node/link identity and cleanup. This is a UA-path test only; it does not certify actual WebKit paint. A real Safari pass on macOS/iOS is still required.


## 20. WebKit format-selection paint (v6.0.10)

- The source-DOM renderer returns before the legacy canvas text painter, by design. The WebKit fallback therefore cannot rely on the legacy text-selection drawing code that exists outside the source-DOM path.
- `drawSourceDomTextSelection(task)` is called after the source text reveal update for visible text tasks. It reads the active, unapplied `formatRuns[]` selection (or an active color-review range) and paints translucent blue rectangles from the cached original `Range` rectangles.
- The selection canvas is behind the `aria-hidden` glyph layer. It paints no glyphs, never changes the source DOM, and respects each task's measured clipping rectangle and viewport bounds.
- `sourceFormatSelectionPaintCount` records the per-frame total; each task exposes its own count in `taskStates[]`. Counts reset before painting and for tasks without an active selection, preventing stale diagnostic or visual state after commit.
- The dedicated Safari-UA fixture waits for a selected format run and requires a positive paint count before capturing `previews/safari-glyph-format-selection.png`. The current isolated Chromium simulation records 9 painted rectangles for the visible selected run.
- A Safari user-agent only chooses the WebKit path; the environment does not have a native WebKit runtime. Actual Safari/iOS verification remains a release acceptance step.


## 23. Midpoint resume and crisp-dot agent field (v6.0.12)

The suspend/resume fixture now waits for a measured text task to cross 47% normalized progress before scrolling it out of view; the frame fixture uses the same midpoint threshold. The assertion captures exact `progress`, `sourceVisibleCount`, `typingFrontier`, and `caretFrontier`, then checks they remain unchanged while suspended. On return, `resumeFromProgress` and `resumeFromVisibleCount` must match the captured values before the task advances. WebKit additionally retains the identical glyph node and its exact source-anchored rectangle across two repeated offscreen visits; Blink/Gecko retain their CSS Highlight ranges and source caret frontier.

Diffuse glow sprite generation and compositing have been removed from the agent render path. The canvas no longer allocates per-color radial glow sprites or draws blurred halos around each point. Only small crisp primary dots and a tiny white core are painted. Temporary compact reticles remain around an active agent only while a concrete edit/tool gesture is underway. Secondary dust/satellites/motes/trails/links remain absent.


## 24. Document-scroll compositor projection (v6.0.13)

For ordinary window scrolling, WebKit source-anchored glyphs are stored in the coordinate system captured when the typing mirror is created. The wrapper is a viewport overlay and receives one `translate3d(baseScroll - currentScroll)` projection. Individual glyphs and the caret remain at their original local coordinates. This makes document scrolling independent of animation-frame timing and avoids per-glyph layout writes that can produce visible jitter on WebKit.

Sticky elements and elements inside actual nested scroll containers keep the `dynamic-range` path: their live Range rectangles genuinely change with the nested scroll/positioning context, so the engine updates only those task anchors from measured source geometry. The `scrollProjectionMode` diagnostic makes the selected strategy visible in `taskStates`.

When new graphemes appear after a scroll, `sourceAnchorRect()` subtracts the mirror's captured base scroll rather than the current scroll. The new glyph is therefore positioned in the same immutable local coordinate system as all prior glyphs and receives the wrapper transform exactly once. The inline task caret uses that same anchor helper.


## 25. Font readiness and glyph-fit transaction (v6.0.14)

The original text nodes and Range boxes remain authoritative. The renderer writes the current grapheme into its existing glyph span before measuring. The style transaction applies the complete authored face descriptor (family, size, weight, style, stretch, kerning, ligatures, numeric/feature/variation settings, optical sizing, synthesis, size adjustment, spacing, rendering and direction) before measuring the browser's actual span advance. The same node is then fitted to the scanned source Range anchor and baseline. Text corrections and backspaces trigger the same remeasurement before paint.

`FontFaceSet.check()` is the readiness gate for platform/system fonts. If a family has explicit `FontFace` entries, the matching face must also be loaded. This prevents a false-not-ready state for system fonts and avoids late fallback-to-custom substitutions during typing. No glyph clone, page snapshot, or crossfade is introduced.


## 26. WebKit source-mask, selection and font-shape transaction (v6.0.15)

### Source masking and handoff

`applySourceTextMask(task)` installs the global layer-visibility stylesheet before selecting either the Custom Highlight path or the WebKit DOM-glyph fallback. This is required because the WebKit renderer bypasses `CSS.highlights`; without the shared stylesheet, source text would remain visible under the temporary glyph layer. The live source owner is masked for the full typing/selection/format sequence. At handoff, glyphs and temporary masks are removed and the original DOM text is revealed once. Source text nodes are never replaced.

### WebKit selection geometry

`updateWebKitGlyphSelection()` reads immutable source Range rectangles for the active format run, groups adjacent graphemes by visual line and merges them into a small number of continuous rectangles. The rectangles are children of the same scroll-projected wrapper as the source-anchored glyphs, but their selection layer is painted below the glyph layer. This avoids individual per-character highlight artifacts and makes the selection track the glyphs through document scroll. Selection rectangles are temporary tool chrome; they never replace or reflow source text.

### Task identity and self-authored style changes

The source task signature canonicalizes size/spacing metrics and uses captured author typography where the engine applies temporary masks or typing styles. CSSOM values such as `64px` and numeric `64` are treated as equivalent. A font or mask transaction authored by the engine must not create a false content mutation, rebuild the task graph, destroy the typing renderer or replay completed characters. Actual changes to source text, author attributes, child structure and meaningful layout remain observable.

### Atomic custom-font commit

The font transaction waits for `FontFaceSet` readiness, applies the complete face descriptor (family, size, weight, style, stretch, kerning, ligatures, numeric and variation features, optical sizing, synthesis, size adjustment, spacing, rendering and direction), writes the current glyph text before measurement, then refits the same glyph node to the immutable source Range width and baseline. The committed glyph is revealed only after the new metrics are measured. There is no fallback/custom crossfade, no second glyph and no frame in which the original source text and glyph overlay are both visible.

### Verification boundary

The v6.0.15 Safari fixtures select the AppleWebKit path via Safari user-agent routing inside Chromium, including production portfolio CSS. They verify source masking, selection geometry, font fit, task continuation and DOM identity. They are not a native Safari/WebKit rasterization test; acceptance on the target Safari version/device remains necessary.


## v6.0.16 — Rapid choreography and canvas tool language

The 6.0.15 DOM-native engine remains the baseline. The new preset accelerates geometry by raising the build multiplier and agent traversal pace, adds worker concurrency, and reduces key/punctuation delays. The former long post-type hold is replaced by a 130 ms settle and a 260 ms blink cycle; formatting, semantic color review and link attachment now run in compact transactions. This makes the visible result progress quickly without removing the typing caret or the selection/apply actions.

The transparent canvas now draws additional editor tool marks for active visible tasks: crop rule-of-thirds grids and handles for media, temporary transform bounds and dimensions for frames, pen anchors/tangents for lines and vector shapes, activation rings for controls, and a small text action ribbon for formatting/color/link stages. These are not content copies and never replace the original DOM renderer. No dust, satellite field, particle trails or diffuse glow are reintroduced.

The preferred integration names are `DotSwarmEngine` and `DotSwarmEngineConfig`; the former `EveristeNoirSwarm` API/config are preserved as aliases so older integrations continue to work.


## 27. v6.0.16 rapid build cadence and canvas tool choreography

The current preset uses `speed: 3.0`, `agentSpeed: 2.8`, `typingSpeed: 4.2`, 42 fps ambient motion, 8 desktop / 5 compact base workers and 10 / 6 adaptive ceilings. The faster typing path shortens key intervals, punctuation waits, caret settle/blink, formatting selection, semantic color review and hyperlink attachment. It does not remove the source-Range caret or the select/apply stages.

The canvas now adds short-lived crop thirds and corner grips for media; transform handles for real bounded surfaces; short corner ticks rather than full synthetic boxes for borderless semantic wrappers; compact dimension brackets; vector/pen anchors; control activation rings; and one focused contextual text toolbar at a time. These operations are scoped to active visible tasks. Borderless semantic wrappers do not receive a large synthetic rectangle, and all marks disappear with the task. The existing canvas continues to draw tools and agents only; it never paints page content.

The preferred integration asset is `js/dot-swarm-engine.js`, exposed as `window.DotSwarmEngine` with `window.DotSwarmEngineConfig`. The previous `js/everisteNoir-engine.js` file is a small compatibility loader, and the former global/config names remain aliases for existing integrations.


## 28. v6.1.0 — Theme-aware typography and theme-transition canvas

`buildTextColor: 'auto'` selects `#111111` for light mode and `#FFFFFF` for dark mode. The policy applies to the first build/typing color; authored color review and final source-owner styles remain governed by the existing semantic format-selection pipeline. Separate `lightBuildTextColor` and `darkBuildTextColor` config values can override the defaults. A valid explicit six-digit `buildTextColor` remains a fixed override.

Theme detection observes common root theme attributes and classes, computed `color-scheme`, system preference and background luminance. Explicit integrations can dispatch `dot-swarm:themechange` or call `DotSwarmEngine.notifyThemeChange()`. `applyThemeState()` updates text color and active canvas palette as one presentation transaction. The MutationObserver filters theme attributes and theme-toggle copy/ARIA updates as presentation-only mutations, so the task graph does not refresh because a user changed modes. ResizeObserver still measures genuine geometry changes caused by theme-dependent dimensions.

The canvas adds a short theme-change sequence with calibration rings, measurement ticks, a rotating wireframe octahedron, Tetractys points and constellation connections. Ambient geometry adds subtle compass arcs and Tetractys marks; active tools can paint text baseline guides, crop diagonals/center reticles and frame construction grids. These are editor/geometry marks only. The original source DOM remains the only page-content renderer.

## 29. v6.1.1 — Fixed ruler instrument palette and portfolio simplification

The viewport-edge ruler now reads only from the immutable `RULER_PALETTE` constant. Panel fill, edge stroke, scale numbers, major/minor tick marks, target notches and center point are independent of `activeThemeName` and the page `palette`. They retain the dark v6.0.x graphite panel (`rgba(36,33,28,.985)`) with warm ivory markings in both Mathematics and Magic modes. `metrics.rulerColorMode` reports `fixed-dark-instrument`. This policy is scoped to the ruler; normal editing tools, selected text and the theme-transition geometry may still use the active palette.

The bundled Éveriste homepage removes all `data-solid` SVGs, 3D vertex/edge arrays, rotation/projection routines, five-solid gallery markup and unused responsive/theme styles. A precise 2D Euclidean compass-and-straightedge construction replaces the hero object. It is a regular hexagon inscribed in a circle with an equilateral triangle joining alternate vertices. The Pythagorean Tetractys remains.
