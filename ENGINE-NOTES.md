# EveristeNoir Swarm Engine — ENGINE NOTES

**Selected runtime:** `v5.8.9` · **Baseline:** v5.8.8 · **Implementation:** standalone browser JavaScript

This document places the shipping v5.8.9 architecture first and retains the previous detailed engine notes in the historical appendix below. The current package does not use the v5.9.0–v5.9.1 crossfade/WAAPI handoff path described later in the archival notes.

## 1. Source-of-truth architecture

The original live website is the immutable design authority. The engine scans that DOM and creates a measurement blueprint; it does not design a replacement page, clone/reflow a second layout, or coerce a new layout to match later. The blueprint is a record of measured source geometry, not an alternative design system.

The initial scan captures:

- DOM order, semantic role, parent/frame relationships and repeated-sibling candidates.
- Computed styles relevant to text, layout, borders, backgrounds, media, clipping and stacking.
- Exact element rectangles and viewport/document coordinates, including nested scroll context.
- Per-grapheme DOM Range rectangles, computed font size, line-box and baseline anchors.
- Existing semantic links, media, controls and authored phrase-emphasis targets.

The source measurements anchor both the rendered reconstruction and the final handoff. A geometry or content mutation may trigger a focused refresh, but the engine must not silently replace the original source layout with an invented blueprint.

## 2. Viewport-frontier scheduler

The task graph is discovered and indexed once. Task availability is gated by the current visible viewport, a small configured margin and dependency readiness. At boot, the browser's restored scroll position is retained; the engine does not scroll the page to force an initial build at the top.

The scheduler favors tasks in the active viewport, then nearby tasks in the scroll direction, while respecting measured parent/master dependencies. It releases unfinished work that leaves the active viewport back into the pending queue with progress preserved. Offscreen unfinished layers stay masked until they enter their own viewport turn. Completed task state is retained when the visitor scrolls away and returns.

The initial viewport handoff waits only for tasks that belong to the restored viewport. An active worker on a distant task cannot block the first reveal. The global DOM index and task graph are not rebuilt on ordinary scrolling.

## 3. Worker pool and movement

The selected integration uses the following values:

| Setting | Desktop | Compact viewport |
|---|---:|---:|
| Base workers | 6 | 4 |
| Maximum workers | 8 | 5 |
| Detailed agent dots | 8 | 5 |
| Build speed | 2.3 | 2.3 |
| Agent speed | 2.4 | 2.4 |
| Typing speed | 2.5 | 2.5 |
| Frame budget | 8.5 ms | 7.5 ms |
| Idle cadence | 36 fps | 36 fps |

The adaptive maximum is lower than v5.8.8. The initial pool was restored to 6 / 4 because lowering it to 5 / 3 reduced first-viewport throughput. The engine still uses frame-pressure feedback to keep the active worker budget within its configured cap. The build and agent multipliers affect geometry work and movement, not the key-level typewriter cadence.

Workers are luminous dots with a colored core, white center and restrained halo. Task tools are separate semantic overlays: rings/crosshairs for boxes, a pen/anchor for lines, and selection/duplicate marks for editing. Workers approach tasks on curved eased routes, dock near the measured source layer, and use target-dominant steering during approach so local flock forces cannot keep them from arriving. Flocking and pointer avoidance remain active during normal movement; idle agents remain in continuous restrained motion.

## 4. Typography and editing fidelity

Text tasks are built from scanned DOM text segments and grapheme-level Range anchors. Each visible glyph uses the source computed font size from its first appearance, including micro-copy below 7px. The source baseline and individual glyph rectangles are retained; post-typing zoom and the synthetic 18px heading entry phase are disabled.

The caret is an inline insertion marker tied to the same text frontier. The normal text path preserves the calibrated typing profile, including character, whitespace and punctuation delays, the short typo/Backspace correction sequence where assigned, the 500ms idle gate and 1060ms hard-blink cycle. Text begins white and upright; bold/italic/decoration and semantic phrase accents are applied in later review phases. Phrase emphasis is scoped to exact DOM ranges and never recolors an entire parent paragraph. Authored semantic anchors can receive a visible link-tool gesture; the original live anchor remains the final interactive link.

Font fitting is measured against the pre-change line map. When the selected face causes a wrapping mismatch, the measured source box is fitted to preserve its original line rhythm; this correction must not reposition the original live DOM.

## 5. On-demand rulers and guide lifecycle

The top/left edge rulers are not a permanent border around the viewport. A guide is registered when a worker begins a measured geometry/alignment task. Rulers ease in over approximately 210ms while active/recent guide tasks exist; snap points and guide lines are drawn relative to those tasks. After the last guide completes, the ruler has a short 520ms history window and a 300ms retraction tail, then becomes fully inactive.

Only the bounded `recentGuideTasks` registry is visited during guide rendering. It is capped at 36 entries; active entries are not evicted. Rendering prunes expired entries, sorts only that bounded set, and draws at most four guide records. It does not scan, filter or sort all thousands of tasks every animation frame. The shared X/Y rulers are not computed from a full `visiblePaintTasks` scan.

At final handoff the guide registry is cleared and `rulerVisible` is set to false. Runtime diagnostics expose `rulerVisible` and `rulerProgress` for regression tests.

## 6. Direct source-DOM handoff (the v5.8.9 fix)

The earlier v5.8 line had an initial blueprint snapshot crossfade and a task-level fade to the source DOM. Those two transitions made the finished page appear to morph back into the original site. They are removed from v5.8.9:

- There is no initial snapshot morph duration and no per-task morph duration.
- The first viewport exposes the same source root immediately after its visible tasks are complete. The root is not replaced or opacity-animated.
- After all tasks finish, agents complete their departure phase; the engine then removes the build mask and enters the transparent ambient-source-DOM mode in one paint. It does not fade a cached screenshot over the live DOM.
- The runtime reports `handoffMode: 'direct-source-dom'`, `morphTransitionCount: 0`, and `revealDuration: 0`.
- The regression fixture checks that the original root identity is unchanged, computed opacity remains `1`, visibility is `visible`, transition duration is `0s`, and the edge ruler is no longer visible after final handoff.

The source DOM remains responsible for real links, form controls, site scripts and accessibility semantics. The overlay is visual; it does not replace the host application.

## 7. Rendering and lag controls

The v5.8.9 optimization set is intentionally conservative about measured content:

- Base/max worker pools are tuned to `6/8` desktop and `4/5` compact viewports.
- Geometry task pace and agent travel are raised; typing remains independent.
- The idle render cadence is lowered to 36fps.
- An empty neighbor radius skips the flock-neighbor loop during target-dominant approach.
- The guide renderer works on a bounded 36-task registry instead of a full task graph scan/sort on every paint.
- Worker assignment uses an indexed loop instead of creating a `workers.slice()` allocation every pass.
- Progress rails, percentage HUD, inspector and live-status chrome are disabled.

The paired single-run Chromium viewport benchmark in this package recorded 9.77s for v5.8.8 and 9.19s for v5.8.9 to complete the same 17-task initial desktop viewport. Average sampled frame cost was 3.92ms and 3.85ms respectively. This is one sample on the included fixture, not a general performance guarantee; target-site profiling is still required.

## 8. Research and reuse boundary

The supplied `swarm-site-main(1).zip` is a production bundle, not the modular source project. The inspection informed independent implementation of viewport-frontier/dependency scheduling, task-specific curved approach, queue/viewport-aware task selection, limited adaptive worker growth, and flock steering concepts. It did not provide reusable source code or assets; the minified implementation and artwork were not copied.

Other behavioral references documented in the historical source notes include `califa/swarm-site`, `DhvanilPatel/swarm-cursors`, `surfsky/swarm-cursors-js`, `gost1930/cursor-swarm-build` and `yancongya/swarm-builder`. Their code/assets should not be copied unless the relevant license explicitly permits it. The current engine is an independent implementation and preserves its source-DOM-first lifecycle.

## 9. Runtime diagnostics

Useful fields for tests and site-side profiling:

- `EveristeNoirSwarm.metrics.handoffMode`, `morphTransitionCount`, `revealDuration`, `livePageExposed`.
- `averageFrameMs`, `lastFrameCostMs`, `taskStarts`, `taskCompletions`, `activeCount`, `pendingCount`.
- `initialViewportTaskCount`, `initialViewportExposedAt`, `refreshCount`, `visibleCandidateCount`, `paintBandCount`.
- `rulerVisible`, `rulerProgress`, `indexedElements`, `indexedDiscoveryNodes`.
- `taskStates[].sourceLayoutCaptured`, `sourceAnchorCount`, `typingAnchorErrorPx`, `typingFontSizeLocked`, `typingFrontier`, `caretFrontier`, `formatRuns`, `hyperlinkCount`, `deps` and `state`.

## 10. Compatibility boundaries

The engine is plain JavaScript and can be hosted by static GitHub Pages. It does not require a server, framework, npm package or build process. Closed Shadow DOM and cross-origin iframe internals are unavailable to normal page scripts. Canvas/WebGL drawing commands and protected video frames may not be reconstructable from DOM measurements. Repeated-frame grouping is heuristic and should be opted out with `data-no-swarm-duplicate` if the site has visually similar siblings that are not copies.

---

# Historical Architecture Appendix

# EveristeNoir Swarm Engine — Historical Architecture Notes (v5.1.0–v5.9.1)

This appendix preserves the earlier architecture material supplied by the user. The v5.9.0–v5.9.1 sections describe an experimental line and are not the runtime selected for this v5.8.9 package. The current architecture and configuration are documented before the historical appendix.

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

At build completion the worker pool and selected motes each receive a cubic Bézier path. The first control point carries the particle's current velocity, preserving its initial tangent; the last control point equals the target so arrival velocity eases to zero. A small `sin²` side arc adds curl while keeping endpoint tangents continuous. Workers share a duration ending on the same predicted orbital phase used by ambient mode.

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
