# Dot Swarm Engine — Complete Changelog (v3.1 – v6.1.1)

---

Historical release entries from `v3.1` through `v5.9.1` are preserved. The selected v5.8 maintenance line is retained as a historical branch; the current distributable is the v6.1.1 DOM-native line.

---


## v6.1.1 — Invariant ruler palette and portfolio geometry cleanup

- Restores the viewport-edge ruler to the dark graphite palette used by v6.0.x. Its rail remains `rgba(36,33,28,.985)` with warm ivory labels/ticks and the original muted red target marker in both light and dark website modes.
- Adds `metrics.rulerColorMode: 'fixed-dark-instrument'` so integrations can verify the fixed palette policy.
- Removes the faulty 3D/Platonic-solid hero illustration, the five-solids gallery, the vertex/edge projection code and their unused responsive/theme CSS from the bundled Éveriste portfolio.
- Replaces the hero artwork with a static, mathematically exact 2D compass-and-straightedge construction of a regular hexagon and its inscribed equilateral triangle. The Pythagorean Tetractys remains as a separate historical motif.
- Simplifies page navigation and section numbering after removing the solids section. DDpdf remains the sole featured project; privacy and English-only presentation are preserved.
- Restores the complete project documentation set and appends v6.1.1 notes without removing the v3.1–v6.0.16 history.

Ruler palette correction within v6.1.1: the final release keeps the dark v6.0.x graphite instrument colors; the earlier paper/sepia attempt is superseded.

## v6.1.0 — Theme-aware typography and canvas Mathematics / Magic transition

- Adds automatic build-text color selection: `#111111` in light mode and `#FFFFFF` in dark mode, with separate `lightBuildTextColor` and `darkBuildTextColor` overrides. An explicit `buildTextColor` continues to act as a fixed compatibility override.
- Detects theme changes through common root data attributes/classes, computed `color-scheme`, system preference and background luminance; adds the `dot-swarm:themechange` event and `DotSwarmEngine.notifyThemeChange()` API.
- Adds a canvas theme-transition construction: radial calibration rings, ruler-like ticks, rotating wireframe octahedron, Pythagorean Tetractys points and short constellation connections.
- Adds subtle ambient compass arcs/Tetractys geometry and active-task baseline guides, crop diagonals/center reticles and frame construction grids.
- Treats theme presentation changes as a palette transaction, not a task-graph refresh. Theme-toggle label/ARIA mutations and root color-scheme-only changes are ignored by DOM discovery; genuine geometry changes continue to be measured normally.
- Preserves source-DOM rendering, viewport-first scheduling, rapid grapheme typing, WebKit glyph fallback, font-fit commits and exact offscreen suspend/resume.

## v6.0.16 — Dot Swarm Engine: rapid build and richer canvas tools

- Renames the public engine identity to **Dot Swarm Engine** and introduces `DotSwarmEngine` / `DotSwarmEngineConfig`; legacy `EveristeNoirSwarm` names remain as compatibility aliases.
- Increases default build and agent pace, increases the base/adaptive worker pool, and raises the idle animation cadence while retaining adaptive frame-budget control.
- Reworks the typewriter from long deliberate delays to rapid grapheme insertion with compact space/punctuation pauses. The caret settle/blink, formatting, semantic color and hyperlink actions are shortened into a tighter editing sequence.
- Adds visible canvas-only crop grids, transform handles, dimension brackets, pen/path anchors, control activation rings and a contextual text toolbar. These marks are attached to active visible tasks and never paint a second page.
- Preserves DOM-native page rendering, source-anchored WebKit glyph fallback, measured typography commits, viewport-first scheduling and exact offscreen resume. Dust, satellites and trails remain removed.

## v3.1 — reliability and extensibility update

- Fixed root resolution so `[data-site-shell]` is chosen before `main` and `body`; comma-separated selectors now behave as an ordered preference list.
- Fixed MutationObserver target configuration: observing `body` for only attributes had replaced the earlier subtree/child-list observation when `body` was also the resolved root.
- Refresh scheduling now retries rather than dropping an update when a previous blueprint refresh is still running.
- Dynamic sections and text added after the initial build can reactivate the build overlay and are discovered without manually annotating every child.
- Kept the always-moving idle geometric agents, viewport frontier, Arial-to-custom typeface transition, selection/caret script, role-based workers, adaptive scheduling, and design-studio overlay.

---

## v3.2 — typography and blueprint refinement

- Grouped nested inline emphasis (`em`, `strong`, links, code, etc.) into the containing block-text task while preserving per-run computed styles. A heading is typed/selected once instead of spawning overlapping child tasks.
- Captured independent Arial fallback and custom-font Range geometry so the transition can change both glyph shape and line layout without shifting the live DOM during the build.
- Track font readiness per text run and per exact font descriptor. A typeface transition starts only after that face is actually loaded; late-loaded faces can trigger a focused transition for visible content.
- Improved typewriter timing with grapheme-aware progression and punctuation pauses; long-form copy continues to reveal by words.
- Re-tested continuous idle movement, dynamic content insertion during the build and after completion, mobile width, full task completion and cleanup.

---

## v3.3 — natural typing, anchored typeface morph and deliberate exit

- Removed vertical glyph scaling from heading typing; text is revealed at full, natural glyph height from the first character.
- Shortened the selection sweep and starts the custom-font application immediately after it (default 210 ms).
- Fallback and custom glyphs now render into a shared interpolated rectangle and shared baseline during the cross-fade, eliminating the visible one-pixel/line-position replacement effect.
- Added a completion state machine: workers take curved exit paths, satellites detach and dissolve as motes, studio chrome fades, and the live DOM is revealed only after the field clears.
- Scrolling or inserting content during the departure sequence cancels it and resumes the build.
- Fixed idle-frame throttling so the canvas respects the configured idle frame rate instead of scheduling unpainted animation frames continuously.

---

## v3.4.1 — typography anchor and clean swarm exit

- Removed the overlapping Arial/custom glyph crossfade that could create a visible double outline. The complete text run is selected in one frame, Arial is removed immediately, and only the custom face fades in over 135 ms.
- Both font faces are painted in the same immutable DOM range slot, with the same horizontal anchor and alphabetic baseline. Text remains at natural height; no vertical scale transform is used.
- Selection is an atomic editor action with a short 105 ms highlight flash rather than a slow per-character sweep.
- A requested custom face must be genuinely loaded before it can replace Arial. Unavailable fonts keep the fallback; late font loads still trigger the apply action.
- The swarm departure duration is calculated from the last worker and detached mote lifetime. Workers leave in staggered curved paths; satellites detach and motes drift, rotate, shrink and dissolve before the live DOM is revealed.
- Added diagnostics for the computed finish duration.

---

## v3.5 — Persistent ambient swarm
- The swarm no longer destroys its overlay after the first completed build.
- Build workers regroup into a compact constellation, then transition into a persistent ambient geometric field above the live DOM.
- The ambient layer is transparent and pointer-events:none, so the real website remains visible and interactive.
- Idle particles use a continuous spring/curl field and subtle proximity links; they keep moving when the visitor stops scrolling.
- Scroll offsets are compensated so the field remains in the viewport while the document moves.
- New or changed DOM content reactivates the blueprint builder; after the new tasks finish, workers return to ambient mode.
- Completion is no longer tied to reaching the document bottom; all discovered tasks may complete and reveal the live page immediately.

---

## v3.5.1 — Ambient motion refinement
- Slowed the persistent idle agents independently from their construction movement, giving the finished swarm a calm but continuous drift.
- Moved the ambient field closer to the right margin and reduced its footprint to keep the main typography clearer.
- Cleared long construction trails and re-seeded satellites around the workers at the ambient handoff.
- Added a short finish cooldown when a user interrupts regrouping with a scroll gesture, preventing the completion animation from restarting repeatedly.

---

## v3.6 — Edge rulers and corner constellation

- Added top/left edge rulers that slide into the composition from the viewport edges, with 8 px minor ticks, 40 px intermediate ticks and 160 px numbered major ticks.
- Each assigned worker now pulls vertical and horizontal alignment guides out from the nearest rulers; guides meet at the layer edge/baseline and briefly linger after snapping.
- Completed workers converge toward a compact lower-right anchor. Detached motes follow inward-curved paths into the cluster instead of dispersing.
- Ambient motes reduced to 9–14 and confined to a tight ellipse; worker flocking uses stronger cohesion and lower separation while ambient.
- Cluster follows the viewport on scroll and uses responsive edge insets.

---

## v3.6.1 — Tighter corner constellation

- Worker convergence now follows deterministic eased Bezier paths to guarantee an actual arrival before ambient mode.
- On ambient handoff, workers are re-homed to a compact lower-right cluster; the final group no longer leaves agents stranded across the viewport.
- Ambient anchor is closer to the lower-right edge with larger footer-safe positioning on mobile.
- Ambient point count reduced to 8–10; worker glyphs become a small selection of quiet geometric sparks without wide idle ellipses or old build trails.
- Lowered ambient orbit radii and separation, increased cohesion, and reduced connection-line density.

---

## v4.1.2 — viewport stability release

- Keep initialization at the visitor's current scroll position; do not auto-scroll the page to force lazy assets to load.
- Re-anchor the persistent ambient constellation to the lower-right viewport corner after resize.
- Preserve existing task progress where geometry is unchanged; refresh visible geometry and task eligibility after resize.
- Maintain the three-stage lifecycle: `running → settling → ambient`.
- Retain edge rulers, multi-scale ticks, animated alignment guides, baseline snaps, role-based geometric workers, adaptive scheduling and DOM mutation discovery.
- Keep the canvas transparent and pointer-safe after construction so links, controls and normal page interaction continue to work.

## Earlier visual milestones

- Typography: Arial typewriter with caret, atomic whole-run selection and a 135 ms custom-font fade into the same measured glyph slots and baseline.
- Construction scripts: frame, pop, type, words, media, line and shape.
- Worker system: layout/type/media roles, flocking forces, viewport frontier, adaptive assignment and idle motion.
- Composition studio: top/left edge rulers, pull-out guides, snap diamonds and compact measurement labels.
- Ambient signature: workers regroup into a small lower-right constellation and continue moving after construction.

---

## v4.2.0 — motion accessibility and lifecycle efficiency

- Respect `prefers-reduced-motion: reduce`: the live semantic page is revealed immediately, no construction canvas or worker simulation is created, and a compatible read-only/no-op runtime API remains available.
- Add `motion: 'off'` as an explicit site-level opt-out; the operating-system reduced-motion preference always takes precedence.
- If the visitor enables reduced motion while the page is open, the engine destroys its overlay and restores the live page immediately.
- Cancel the pending animation frame while the document is hidden and resume with a reset frame clock when it becomes visible again.
- Keep the existing DOM discovery, edge rulers, alignment guides, typography and lower-right ambient constellation unchanged for visitors who allow motion.

## Compatibility

- Static HTML/CSS/JavaScript; no framework, server, npm install or build step.
- Existing `EveristeNoirSwarm` methods and `everiste:swarm:*` events remain available.
- `EveristeNoirSwarm.state` is `reduced-motion` when the engine is bypassed by accessibility preference or `motion: 'off'`.

---

## v4.3.0 — geometry, typography and scheduling

### Layout intelligence
- Capture overflow clipping bounds from ancestor containers and clip construction strokes to the measured region.
- Track nested scroll containers; remeasure descendants when an inner scroller moves.
- Expose position, display, writing mode, direction, transform, z-index and scroll ancestry in task diagnostics.
- Compute long-page bands and retain viewport/document geometry for sticky and fixed layers.
- Index each query scope once; incrementally add/remove subtree elements from the index through MutationObserver records instead of rebuilding a full `querySelectorAll('*')` list on every scroll. Insertions preserve DOM order so content added near the beginning of a long page remains discoverable in the correct scroll window.
- Keep a sliding discovery window capped by `maxDiscoveryNodes`, while a persistent task cache restores state when users revisit earlier page bands.

### Typography
- Extend text signatures with font stretch, kerning, optical sizing, variation/features, word spacing, direction, writing mode, text orientation, alignment and bidi settings.
- Apply supported Canvas font kerning, direction, letter spacing, word spacing and variant settings.
- Add RTL-aware worker entry/caret placement and a vertical-writing paint path that rotates Latin-like glyphs while preserving upright scripts.
- Keep DOM Range client rectangles as the canonical placement source.

### DOM change detection
- Ignore unrelated attribute changes and non-semantic child mutations.
- Build a task-ancestor index to avoid scanning every task for each attribute mutation.
- Coalesce meaningful updates and expose mutation and refresh-cost diagnostics.
- Preserve unaffected task states when the blueprint is refreshed.
- Track open shadow roots as independent query scopes and incrementally index newly inserted shadow hosts.

### Worker scheduling
- Combine viewport distance, semantic priority, wait age, region fairness, role affinity and estimated task duration.
- Bound per-worker candidate evaluation to 96 tasks per assignment.
- Introduce `workerBudgetMs` so frame pressure reduces the number of workers receiving new assignments.
- Expose long-page band and active worker-budget metrics.

### Motion behavior
- Remove all `prefers-reduced-motion` detection and CSS overrides. The engine intentionally runs its animation regardless of the OS preference.
- Hidden-tab animation suspension remains in place to avoid background CPU use; this is a document visibility lifecycle optimization, not a motion-preference opt-out.

## Compatibility
- Static HTML/CSS/JavaScript; no framework, server or runtime dependency.
- Existing lifecycle methods and `everiste:swarm:*` events remain available.

---

## v5.0.0 — Perceptual layout, shaped typography & hierarchical swarm

### Perceptual layout reconstruction

- Added visual-region classification from semantic landmarks and substantial Grid/Flex containers.
- Added a real hierarchical supervisor tree with parent/child relationships, depth, direct and rolled-up task counters, and worker membership.
- Added region descriptors for grid tracks, flex settings, gaps, alignment, writing direction, positioning, children and aggregate geometry.
- Preserved the existing clipping, nested scrolling, sticky/fixed tracking and incremental long-page index.

### Typography reconstruction

- Replaced independent per-grapheme painting for horizontal text with grouped shaped runs by Text node, inline style and baseline.
- Retained DOM Range placement geometry and added/recorded font stretch, ligature/numeric variants, synthesis, text rendering and text shadow metadata.
- Applied supported Canvas properties for kerning, stretch, letter/word spacing, direction and rendering.
- Preserved vertical writing placement and rotation behavior.

### Hierarchical swarm and scheduling

- Added leaf-to-root supervisor membership and status roll-ups.
- Added supervisor continuity to worker assignment scoring.
- Exposed supervisors, motes, supervisor paths and supervisor-depth metrics for inspection.
- Kept candidate evaluation bounded and frame-budget-aware.

### Smooth settlement and ambient handoff

- Replaced independent/spring-driven exit motion with cubic paths that preserve each particle's initial velocity and ease to a zero-velocity arrival.
- Added a subtle side arc without changing endpoint tangents.
- Matched worker and persistent mote endpoints to the predicted ambient orbital phase.
- Kept the same mote objects, positions and trails across the state handoff instead of spawning a new ambient cloud.
- Synchronized worker travel duration so no agent reaches the corner early and waits while the final particles are still arriving.

### Optimization and maintenance

- Kept per-scope DOM indexes and incremental child-list mutation updates.
- Bounded text-signature inspection and removed redundant text-segment traversal during discovery.
- Added Canvas font-stretch normalization to supported enum values, avoiding browser warnings for computed percentage values.
- Retained the explicit behavior of ignoring `prefers-reduced-motion`.

---

## v5.1.0 — Synchronized progressive typewriter & visual salience

### Fixed
- Replaced the type-mode averaged-alpha prefix draw with a progressive shaped-text mask.
- Text reveal and the `|` caret now share one timeline frontier and one DOM Range-derived coordinate.
- Kept the caret visible while graphemes are actively advancing; word-mode caret retains a slower blink.
- Slowed the type cadence and added deterministic weights for spaces, capitalization, punctuation and dashes.
- Recomputed text timing when a text task's content or build mode changes.

### Added
- Contrast-aware visual salience profiles for headings, interactive controls, image-backed surfaces, borders, shadows and stacking contexts.
- Visual role counts and maximum salience in supervisor diagnostics.
- `taskStates[].typingFrontier` diagnostic fields for checking text/caret synchronization.

### Preserved
- v5 hierarchical supervisors, cubic worker/mote handoff and continuous ambient constellation.
- Incremental DOM discovery and long-page worker scheduling.
- No integration with `prefers-reduced-motion`.

---

## v5.2.0 — Staged crossfade reveal & observer loop prevention

### Fixed
- Removed the abrupt blueprint-to-ambient render switch that could look like the whole website reloaded when the swarm converged.
- Added a 680 ms default crossfade from the reconstruction blueprint to the live semantic DOM, with ambient particles rendered above the blend.
- Prevented the engine's own `swarm-building` class toggle on `<html>` from scheduling a redundant task-graph refresh.
- Mounted the transparent overlay host under `document.documentElement`, outside `body`, so body/site-shell suppression rules cannot hide the renderer.

### Added
- A dedicated `revealing` runtime phase between `settling` and `ambient`.
- `EveristeNoirSwarm.revealing`, `revealProgress`, and the `everiste:swarm:pagerevealstart` event.
- Configurable `revealDurationMs` (420–1200 ms; default 680 ms).
- Runtime regression tests for unchanged DOM identity, stable scroll state, no self-triggered refresh and a monotonic reveal transition.

### Preserved
- v5.1 synchronized typewriter mask and caret frontier.
- Perceptual visual salience, hierarchical supervisors, worker scheduling and continuous cubic mote handoff.
- Incremental DOM indexing, long-page discovery, and complete disregard of `prefers-reduced-motion`.

---

## v5.4.0 — Persistent long-page bands & editor gesture choreography

### Fixed
- Added a bounded priority discovery queue for mutation-added subtrees. New nodes appended outside the current scroll window are discovered immediately rather than waiting for the visitor to scroll into their page band.
- Measure newly created task geometry before bounded working-set ranking, preventing null `docRect` reads when a long page reaches the task cap.
- Removed the repeated full task-graph rebuild on every scroll-band transition. Each band is discovered once, and revisits reuse its cached tasks.
- Changed long-page discovery from a sliding replacement set to an additive graph. Previously discovered layers keep their completion state and remain available when the visitor scrolls back.
- Separated geometry observation from content discovery. ResizeObserver now remeasures existing tasks and paint bands; MutationObserver remains responsible for genuine content/attribute changes.
- Removed the sample site's `backface-visibility: hidden` on the full `.site-shell`, avoiding an unnecessary full-page compositing hint.
- Bounded the accumulated live task graph by `maxTasks`, retaining active, visible and higher-priority work first.

### Added
- A document-space paint-band index. Scroll events now inspect only nearby paint buckets plus sticky/fixed tasks rather than filtering the entire task graph on every wheel event.
- A `discoveredBands` metric and `paintBandCount` / `visibleCandidateCount` diagnostics.
- More explicit editor-like agent choreography: stage labels (`SELECT`, `DRAG`, `TYPE`, `CROP`), pulsing transform handles, short cursor trails, live dimension/font measurements and a progress rail attached to the selection frame.
- Text-agent I-beam and media-agent crop cursor shapes, while layout agents retain pointer cursors.

### Preserved
- v5.1 synchronized shaped-text/caret frontier.
- v5.2 cached blueprint reveal and in-place dynamic edits.
- Hierarchical visual-region supervisors, salience scoring, cached glow sprites, velocity-continuous mote handoff and the complete disregard of `prefers-reduced-motion`.

### Validation
- Static syntax and all 9 invariant groups pass.
- Chromium 144 full smoke fixtures pass 39/39 checks on desktop (1440 × 900) and 39/39 on mobile (390 × 844, DPR 2), with zero page errors and zero console errors.
- A separate site-level fixture passes 9/9 regression checks per viewport.
- A dynamic node appended outside the current discovery window is prioritized, measured and completed without a full-page re-scan.
- Repeated scrolls within visited bands do not increase `refreshCount`; prior task completions, root/main identity and scroll position are preserved.

---

## v5.5.0 — Restrained particle glow & original-line font fitting

### Visual refinement
- Reduced the default particle glow from 0.34 to 0.18 and shortened the halo radius/falloff. Particle cores remain sharp; ambient motes no longer bloom into large luminous discs.
- Reduced caret and media scan-line shadow blur to keep guides and editing marks crisp.
- Added the `glowIntensity` configuration option, clamped to 0.04–0.45.

### Typography
- Captures the original Arial line map with DOM Range geometry before applying a replacement font.
- Detects single-letter orphan lines, word splitting and significant line-count drift.
- Evaluates both wider and narrower text-box candidates within parent constraints, choosing the layout that best preserves the original line count and word-break rhythm.
- Applies width corrections through a scoped stylesheet rule; preserves centered alignment, removes CSSOM rules on invalidation/destroy, and restores original author styling.
- Animates the text selection frame from the old box to the fitted box. The agent approaches the text object before beginning its resize gesture; the 560 ms clock starts only after it reaches the object, then it moves to the relevant edge handle with a horizontal-resize cursor and labels the gesture `EXPAND` or `NARROW`.
- Exposes `fontWrapFitCount` and per-task `fontWrapFit` diagnostics.

### Reliability
- Corrected centered auto-margin handling so the fitter can recognize available expansion space.
- Added per-rule accounting so removing an unselected candidate cannot decrement the active fit count for another text box.
- Preserved v5.4 long-page discovery, no-refresh-on-scroll, snapshot reveal, and stable DOM identity.

### Regression coverage
- Added `tests/font-wrap-regression.html` with both wide-face expansion and condensed-face narrowing cases.
- Chromium verifies the wide face removes a one-letter final line and restores the original line count; the condensed face narrows to restore its original line count.

---

## v5.6.0 — Post-typing text selection & contrast-aware color review

### Text editing / color decisions
- Added a post-typing text-selection and color-review phase: select text, open palette, preview multiple swatches, apply or preserve.
- Derives candidate swatches from the site’s existing text palette and theme colors; accepts up to 16 optional project colors through `textColorPalette`.
- Scores candidates using contrast against the nearest opaque surface, distance from the authored color, palette reuse and restrained heading/body affinity. The original color is always available and is retained when already close to the best candidate.
- Animates the selection highlight, swatch palette, agent cursor and APPLY COLOR / COLOR CHECKED stages on the editor overlay.
- Applies chosen colors using scoped stylesheet rules instead of overwriting author inline styles. `destroy()` removes rules and restores original colors/attributes.
- Exposes color-review task diagnostics, aggregate counts and the `everiste:swarm:textcolor` event.

### Reliability / compatibility
- Color marker attributes are excluded from content-significant mutation processing; a color commit cannot cause an unnecessary graph refresh.
- Links and interactive controls remain outside broad text recoloring to preserve their distinct appearance and interaction affordances.
- Preserves v5.5 particle glow restraint, original-line font-wrap fitting, hierarchical supervisors, incremental long-page discovery, snapshot reveal and stable worker/mote handoff.
- Continues to ignore `prefers-reduced-motion` entirely, per project direction.

### Regression coverage
- Added `tests/text-color-review.html` for select / palette / preview / contrast / commit / destroy-restore behavior.
- Expanded `tests/smoke.html` to 47 assertions, including frame-observed text-selection and palette stages.
- Added a live Chromium capture of the color-review interaction.

---

## v5.7.0 — White-first typography & exact phrase-level color emphasis

### Fixed: phrase color leaking into whole text blocks

- Removed the v5.6 task-wide parent color rule. A color chosen for one word can no longer recolor its heading or paragraph.
- Color reviews now store exact `startIndex` / `endIndex` offsets for each emphasis phrase.
- Canvas shaping is split at phrase boundaries. Unmarked text runs always use the white construction color (`#FFFFFF` by default).
- Live color commits use the CSS Custom Highlight API on an exact DOM Range; no text wrapper, parent color, or broad marker is added.
- `destroy()` removes only engine-owned highlight names and stylesheet rules.

### Semantic emphasis targets

- Existing nested inline colors that differ from the owning block are recognized as authored emphasis (for example, an accented `<em>structure</em>`).
- Explicit markers are supported: `data-swarm-emphasis`, `data-color-emphasis`, `data-text-accent`, and `data-swarm-accent`.
- Same-color `<strong>` / `<b>` and ordinary paragraphs are not color-review targets.
- Phrases spanning nested inline nodes are grouped and selected as one phrase.
- Explicitly marked phrases that start white prefer the site's accent palette if contrast permits; existing authored accents are preserved when already suitable.

### API / diagnostics

- `textColorPolicy` reports `white-base-semantic-phrases-only`.
- `taskStates[].colorReviews[]` exposes exact phrase offsets, explicit/forceAccent flags, stage, chosen color and contrast.
- Added/retained `emphasizedPhraseCount`, review/applied/preserved counters and `everiste:swarm:textcolor` events.

### Preserved from v5.6

- Low-glow geometric particles, persistent long-page task graph, supervisor scheduling, stable ambient handoff, agent-editing gestures, synchronized typing caret and font-wrap EXPAND/NARROW fitting.

---

## v5.8.0 — Viewport-first reconstruction & Word-inspired typing

### Viewport-first reconstruction

- Build eligibility is gated by the current viewport rather than a single top-to-bottom document timeline.
- The initial viewport is resolved after the browser's `pageshow`/history scroll restoration and two paint turns, so restored bottom/fragment positions can be reconstructed first.
- The first visible viewport is built before the live page is exposed. Unfinished, offscreen task layers remain masked after that handoff.
- Newly visible page bands are discovered incrementally and assigned only when they intersect the viewport. Completed tasks retain their state when revisited.
- An offscreen parent dependency no longer blocks a visible child from being built.
- Newly inserted nodes receive a one-pass discovery priority, even when inserted outside the current sampled page band.

### Typing and formatting

- Added a Word-inspired caret lead: the insertion bar glides ahead before the glyph reveal frontier begins, then keeps a short lead as characters appear.
- Typing pace varies by text-box length. Long copy is faster; short labels are more deliberate.
- Short fields can include a bounded, deterministic typo/backspace/correction sequence.
- Characters are initially rendered upright and white. Bold, italic, decoration, variants and authored accent styles are applied in later selection/formatting passes.
- Existing semantic phrase-level accent review and the font-wrap repair behavior are preserved.

### Rendering and handoff

- Keep the site DOM/CSS as the source of truth; the blueprint is a temporary reconstruction layer derived from real DOM geometry and computed style.
- Cache a static blueprint snapshot at first viewport handoff, then render only active/morphing work in live-overlay mode.
- Preserve progress for tasks that leave the viewport; do not reset or reconstruct a finished page band when scrolling back.
- Reduced-motion preferences remain intentionally ignored, per project requirements.

---

## v5.9.0 — Inline caret mirror, WAAPI layer handoff & scroll stability

### Reconstruction fidelity and Word-like typing

- The page is snapshotted from its own DOM and computed styles; the engine rebuilds those existing layers rather than inventing a replacement design.
- Full DOM indexing happens at initialization. Scrolling only advances the visible viewport frontier; it no longer rebuilds the task graph.
- The initial frontier respects the browser-restored scroll position, so a page opened at its bottom starts there.
- Unseen layers remain masked. Completed layers retain their state when the visitor scrolls away and returns.
- Exact DOM layer handoff now crossfades with the Web Animations API. The live page's inline style is not mutated during the handoff, preventing false MutationObserver refreshes.
- Text insertion uses a true inline caret in the cloned text flow: 2px wide, 1.2em high, naturally wrapping with the line.
- Active typing keeps the caret solid. After 500ms idle it blinks with `steps(1, end)`, 1060ms total (530ms on / 530ms off).
- Typing uses contextual random delays: 35–95ms per character, 80–140ms after spaces, 250–450ms after punctuation.
- A text box may make one deliberate typo, wait 180ms, Backspace, then type the correct character.
- Initial typing uses white, upright text. Bold, italic, and semantic accent styling are applied in later selection/format passes.

### Compatibility notes

- Open shadow roots are scanned; closed shadow roots and cross-origin iframe contents remain outside page-script access.
- Canvas/WebGL/video content may require a snapshot/placeholder when the browser does not expose a safe frame.
- The rebuild is a visual reconstruction, not a functional clone: original site scripts and interactive state remain in the live DOM and are revealed during per-layer morph.

---

## v5.9.1 — Real character-by-character typing, hyperlink tool & repeated-block copy/paste

### Fixed: inline caret separation

- Replaced the 2px-wide `inline-block` caret with a zero-content inline span carrying a 2px left border.
- Removed the free-running caret transform and the preflight sweep. The caret now sits at the committed text insertion boundary and follows the same line box as the text.
- Caret remains solid during key actions; the existing 500 ms idle gate and 1060 ms hard-blink cycle are preserved.

### Changed: real character-by-character typing

- Removed CSS Highlight masking as the primary text reveal mechanism.
- Each cloned Text node now contains only the source substring whose graphemes have been committed by the typing state machine.
- A grapheme appears when its key action lands; spaces, punctuation pauses, typo hold, Backspace and correction remain separate script events.
- The caret no longer races ahead of the visible characters. Unsupported-browser canvas fallback still uses progressive shaped-text clipping.

### Added: hyperlink editing action

- Text tasks inspect semantic anchors (`<a href>`), including links nested inside headings and paragraphs.
- During typing, the mirror temporarily removes the cloned anchor's `href` so the text begins as ordinary text.
- A later editor-tool sequence visibly selects the link text, opens the link tool, pastes the destination and applies the hyperlink.
- The exact DOM layer is not exposed until the link action has finished. The original live anchor remains the final interactive element.
- Unsafe or unsupported URL schemes are ignored. Plain text URLs are not auto-linked because their intended destination is ambiguous.

### Improved: repeated-frame copy / paste

- Repeated sibling frames continue to use a master plus dependent copies; the copy now explicitly reuses the master's style/background recipe while it travels to the measured target slot.
- The guide labels the action as `COPY BLOCK`, `DRAG COPY`, then `PASTE / ALIGN`.
- Descendant text/media tasks remain dependency-gated behind the copied frame, so the swarm begins typing only after the block shell lands.
- `data-no-swarm-duplicate` remains the opt-out marker.

### Diagnostics

- `taskStates` now reports `hyperlinkCount`, hyperlink progress, link-tool stage, `duplicateMaster`, `duplicateIndex`, and `parentId`.
- `metrics` reports total hyperlink count, hyperlink task count, and repeated frame count.
- Runtime typing model is reported as `sequential-dom-text-node-reveal-v5`.


---

## Release-lineage note — selected v5.8 maintenance branch

The historical v5.9.0 and v5.9.1 entries above record an exploratory branch. The selected v5.8.8–v5.8.9 maintenance line is preserved as a separate branch of work. The current distributable is v6.0.5, which replaces the earlier canvas/clone reconstruction pipeline with in-place progressive reveal of the original DOM. This is a branch-selection decision, not a renumbering of earlier experiments.

## v5.8.8 — reduced worker pressure and removal of progress chrome

- Reduced adaptive concurrency to 6 base / 10 maximum desktop and 4 base / 6 maximum compact viewport.
- Reduced scroll/queue fan-out sensitivity, tightened worker frame-time budgets and retired surplus idle workers only after a cooldown; task-owning workers are not interrupted.
- Reduced decorative satellite detail and skipped redundant neighbor scans during target-dominant approach.
- Removed the visible task progress rail and hyperlink progress bar, and disabled HUD, inspector and live-status panels.
- Preserved the immutable source blueprint, source-anchored glyph geometry, exact font-size lock, viewport-only task frontier, typing/caret timing, formatting, semantic phrase-color review, hyperlink action and the live source DOM.

## v5.8.9 — direct source-DOM handoff, on-demand rulers and throughput tuning

- Removed the initial blueprint snapshot morph and per-task fade-to-source transition. The original root DOM is revealed directly; runtime handoff reports `direct-source-dom` and `morphTransitionCount: 0`.
- Removed the final snapshot-to-live-DOM crossfade. At completion, the source DOM remains the exact same node, visible at opacity 1 with no opacity transition; the transparent ambient field is drawn above it.
- Reworked edge rulers as on-demand chrome: they slide in for active/recent measurement and alignment tasks, then retract after the short snap-history tail. The renderer reads a bounded recent-guide registry instead of sorting the full task graph every frame.
- Kept the adaptive worker ceiling below v5.8.8 (8 desktop / 5 compact). Restored base capacity to 6 / 4 after paired viewport testing showed that 5 / 3 reduced first-view throughput; no worker is added beyond the lower maximum.
- Increased non-typing build pace to 2.3 and agent movement to 2.4. Typing pace remains 2.5 and retains the original key, whitespace, punctuation, idle, caret and formatting schedule.
- Removed full-task guide scans and the per-assignment worker-array slice allocation. Preserved all DOM measurements, source anchors, task dependencies, hierarchy, exact glyph sizes, semantic emphasis and offscreen masking.
- Added direct-handoff / ruler lifecycle regression coverage.



---

## Architecture correction — what v5.8.9 did and did not solve

The v5.8.9 entry above accurately records removal of its final snapshot crossfade and the visible per-task fade. It did **not** yet establish a fully source-DOM-native reconstruction pipeline. The earlier runtime still hid the site shell during boot and used canvas/overlay representations for page content before exposing the original DOM. Therefore, a zero `morphTransitionCount` alone was not sufficient evidence that the page itself had been built in place. The v5.8.9 claim is retained as historical release information, but must not be interpreted as the architecture of the current v6 line.

## v6.0.0 — DOM-native in-place reconstruction

- Introduced `SOURCE_DOM_MODE` as the selected runtime path. The actual source elements are progressively revealed in place through element-owned clip rules; the engine no longer paints a replacement page into the canvas.
- Progressive text reveal uses `Range` objects over the original `Text` nodes and the CSS Custom Highlight API. No cloned glyph tree is used as the primary text renderer.
- Original image/media elements remain the displayed media. Source-mode initialization does not construct duplicate `Image` objects for media or background assets.
- The canvas renderer is restricted to agents, particles, guides, rulers and transient tool marks. The legacy canvas page renderer remains only as a compatibility path outside the selected DOM-native mode.
- Preserved the viewport-frontier dependency scheduler, browser-restored scroll position, measured source geometry, font-size/baseline anchors, editing gestures and ambient agents.

## v6.0.1 — Native renderer isolation and source identity checks

- Added an early DOM-native render branch. It advances source element masks and source text Ranges, paints the agent/tool layer, then returns before legacy canvas page-content painters.
- Added regression assertions for identity preservation of the original root, heading, text node and media element, plus unchanged source content and geometry.
- Added diagnostics that make the selected renderer explicit: `source-dom-in-place`, `copyRenderCount: 0`, `sourceCanvasContentPaintCount: 0`, `finishSnapshotValid: false` and `morphTransitionCount: 0`.
- Kept boot masking limited to the brief installation window while source masks are attached; the root itself is not replaced or opacity-transitioned.

## v6.0.2 — Source-style fidelity, cached caret and edge ruler redesign

- Preserve authored text color, WebKit text fill, text-decoration color and text shadow on the original DOM text Range while the reveal frontier advances. This removes a white-to-authored-color jump at task completion.
- Move the caret using grapheme rectangles captured during blueprint measurement rather than calling `Range.getBoundingClientRect()` on every render frame.
- Replace long projection guides with short top/left edge scales, bounded to 176×140 CSS pixels on desktop and smaller on compact viewports. Rulers slide out from the measured shell edges only during active/recent measuring or alignment and retract after snap.
- Keep offscreen tasks pending and masked while the ruler can retract independently of the overall document build.

## v6.0.3 — Render-loop hardening and source-style completion

- Preserve source `text-shadow` along with color, text fill and decoration in owner-scoped Highlight CSS rules. The source-DOM fixture checks computed Highlight shadow against the original text shadow.
- Cache the measured shell edge in document coordinates. The ruler uses cached geometry during render; resize/observer/refresh events invalidate it. `rulerShellMeasureCount` exposes this behavior.
- Cache task-selection and hyperlink target rectangles during scan/geometry refresh. Selection chrome and hyperlink tool rendering no longer call `getBoundingClientRect()` in their per-frame render paths.
- Reuse scratch worker and team-coordination collections instead of allocating and sorting/filtering new arrays/maps on every frame. Worker trails iterate a bounded slice without `slice()` allocation.
- Hide agent/task labels by default. Keep only small agent dots, restrained halos, local tool rings, short edge ticks and snap marks; label rendering is opt-in.
- Expand static invariants and Chromium fixtures for source Range color/shadow, ruler shell measurement count, render-loop geometry reads and reused scratch collections.
- Preserve exact source layout: no font-fit reflow in DOM-native mode, no viewport jump, no task graph reset on ordinary scroll and no canvas page-content painting.


## v6.0.4 — DOM-native surface reveal, authored clipping and viewport-edge ruler

- Compose progressive reveal for source elements with authored `clip-path` by adding a separate CSS `mask-image` when supported and when the source does not already own a mask. The authored clip remains unchanged and intersects with the engine mask throughout the reveal.
- If an element already owns `mask-image`, or safe mask composition is unavailable, preserve its visible source state instead of hiding it and revealing it in one atomic completion step. Source accuracy takes priority over forcing an animation.
- Reuse task-owned source mask rules on repeated initialization. Do not mistake an engine-created `mask-image` for an authored page mask.
- Make explicit `data-cs="shape"` authoritative so the same visual source element is not assigned a competing inferred frame task.
- Keep the original `Element`, `Text` node, `img`/media object and layout box as the actual page. Frames and surfaces reveal through a clip on the source element; media reveals through a directional clip on the same media node; text reveals through CSS Custom Highlight Ranges on the original text nodes.
- Keep the canvas effects-only: luminous agents, trails, rulers and tool marks. There is no page-content canvas painting, glyph clone, page clone, copied media layer or snapshot-to-source morph in the selected renderer.
- Replace shell-bounded ruler segments with full viewport-edge scales: the horizontal ruler spans the viewport width at the top; the vertical ruler spans the viewport height at the left. They slide in only during active measurement/alignment work and retract after 700 ms without a new request.
- Remove long worker-to-handle leaders and long page projections. Coordinate ticks and compact labels live on the edge scales; only small target notches connect the ruler reading to the source object.
- Give the scale surface and ticks a slightly clearer contrast on dark pages while retaining the restrained warm monochrome palette.
- Remove shell layout reads from the ruler (`rulerShellMeasureCount = 0`). Ruler target anchors are cached during scan/geometry refresh; rendering applies the current scroll offset without scanning text segments.
- Add a dedicated Chromium source-element fixture that captures a frame and image midway through reveal. It verifies same-node identity, zero geometry delta, one image object, and zero canvas page painting.
- Add a source-owned dual-clip fixture (`clip-path` plus `mask-image`). Both source properties and the original node remain intact under `source-visible-fallback`; the engine never hides the element for an unsupported composite reveal.
- Expand the ruler fixture to assert full viewport-edge dimensions, zero projection segments, automatic retraction while offscreen tasks remain pending, and re-entry when the visitor scrolls to more work.
- Keep release invariants: `copyRenderCount=0`, `sourceCanvasContentPaintCount=0`, `finishSnapshotValid=false` and `morphTransitionCount=0`.


---

## v6.0.5 — DOM-native repeated-frame copy tool

### Added
- Completed the missing copy gesture in the source-DOM renderer for repeated sibling frame tasks.
- Added a four-stage sequence: select master, drag an empty wireframe along a curved source-to-target route, align at the measured destination, then commit the reveal.
- Delayed the destination's native CSS-mask reveal until the wireframe reaches the target slot. The original destination element is still revealed in place with unchanged geometry and identity.
- Added diagnostics for duplicate master identity, repeated-frame index, copy stage/progress and copy-tool paint count. `copyRenderCount` remains zero.
- Added a Chromium regression fixture that checks the active duplicate-drag stage, original DOM identity, original layout geometry, unchanged source content, no duplicated media, no page nodes in the overlay and zero canvas page-content painting.

### Preserved
- Source DOM remains the sole source of page text, surfaces and media. No page snapshot, page clone, DOM clone, canvas text or copied media is created.
- Visible-viewport-only scheduling, source-text Range reveal, inline caret, authored clip/mask handling, edge rulers and ambient particle motion.
- No `prefers-reduced-motion` integration; the requested build animation remains active on each page load.


---

## v6.0.6 — Site-default typing and native format selection

### Fixed
- Replaced the forced Arial typing override with `typingFontFamily: 'site-default'`, resolved from the website's computed body font stack. Explicit font-family overrides remain supported.
- The actual source text owner is temporarily normalized to regular/upright typography during entry: `font-weight: 400`, `font-style: normal`, normal variants, with the original font size and source text nodes preserved.
- Fixed a multi-run selection bug: an unselected queued style run no longer clears the highlight created by the currently selected run in the same frame. Exactly one active authored run can remain visibly selected until its format commit.
- ResizeObserver geometry updates caused by the engine's own site-default/authored-font switch no longer reset an active text task to zero. The current source Range geometry is remeasured and retained for caret/ruler alignment.

### Added
- A real DOM-native font/style apply pass after typing. Each selected run restores its authored font family, weight, italic style and other recorded font attributes on the original owner element; font family is now a first-class `FONT` format flag.
- New metrics and task diagnostics for typing font mode, resolved site-default font, native format-selection ranges, and formatted source owners.
- `typography-native-regression.html` and a Playwright scenario that verifies the visible typing phase, body-font matching, regular/upright state, blue format selection, authored Georgia, bold 700, italic, selection cleanup, source-DOM integrity and zero page errors.

### Preserved
- Source-DOM-native text and element reveal; no cloned page, detached paragraph, cloned glyph tree or canvas-rendered content.
- Existing hyperlink, color-review, repeated-frame copy, copy-target geometry, viewport-first scheduler, on-demand rulers, clip-path/mask composition, continuous ambient agents and no `prefers-reduced-motion` integration.

### Validation
- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (12 invariant groups plus the v6.0.6 typography invariant).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- Chromium `--only typography` — PASS: site-default typing owners were Arial / weight 400 / normal; selected range `Plain text, ` remained in the body font; final heading returned to Georgia, `<strong>` to weight 700 and `<em>` to italic; 5/5 format runs applied; selection cleared; 0 console/page errors.
- Chromium `--only typing` — PASS: 5 active native text tasks, 5 inline carets, 0 cloned glyph nodes, 6/6 format runs applied, 1 hyperlink task, 0 source-canvas content paints, 0 errors.
- Visual captures are included under `previews/`.

### Known scope
- `site-default` currently resolves the computed font-family stack on `document.body`. Sites with an intentionally different base font scoped only to a nested content shell should set `typingFontFamily` explicitly to that stack.
- Applying a genuinely different authored typeface can change normal browser line wrapping. The engine accepts that as the visible format operation and updates its measured geometry; it does not fabricate a second page layout or suppress the authored font change.


---

## v6.0.7 — DOM-native geometry retention after typography commits

### Fixed
- Removed resolved element width/height and computed grid track sizes from `SOURCE_DOM_MODE` task signatures. These are browser layout outputs and can change when the site's authored font is restored; they are not proof that the section's content or identity changed.
- DOM-native geometry refreshes now remeasure source boxes, text ranges, ruler anchors and reveal targets without restarting completed layers. The actual source elements stay visible and task progress is retained.
- Kept real content invalidation separate: text/child mutations, media-source changes, relevant author style attributes and explicit build hints still flow through the indexed blueprint refresh.
- Exposed `taskStates[].sourceTypographyCommitted` and `metrics.sourceTypographyCommittedCount` for diagnosing the authored-font commit lifecycle.

### Preserved
- v6.0.6's site-default white/regular/upright typing phase, source-inline caret, visible format selection, font-family apply, bold and italic commits.
- Hyperlink action, text-color review, repeated-frame copy gesture, on-demand rulers, authored clip/mask composition, visible-viewport-only scheduling and continuous ambient particles.
- No page clone, no page screenshot, no canvas-rendered text/media, no root morph and no `prefers-reduced-motion` handling.

### Validation
- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (13 invariant checks including typography and geometry-signature retention).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- Chromium `--only typography` and `--only typing` — PASS: actual source ranges appear during white regular/upright typing in the body font; plain/bold/italic selections precede authored style application; 5/5 style runs applied in the dedicated fixture and 6/6 in the long-copy fixture; 0 cloned glyph nodes; original text nodes retained.
- Chromium `--only desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom` — PASS: 17/17, 23/23, 19/19 and 29/29 initially completed tasks retained after scrolling away and back; average sampled frame cost 1.40–1.87 ms in these local fixtures; 0 browser errors.
- Chromium `--only source-dom`, `source-elements`, `copy-paste`, `structure`, `ruler` — PASS: source identity, original image/frame reveal, repeated-frame copy stages, structure classification and on-demand viewport-edge rulers retained; 0 browser errors.

Frame costs are local Chromium fixture measurements, not performance guarantees for arbitrary sites or hardware. The live GitHub `draft` branch has not been fetched, committed or deployed.


---

## v6.0.8 — Content-root typography and hyperlink action verification

### Fixed
- Resolved `typingFontFamily: 'site-default'` from the configured content root's computed font family, rather than assuming `document.body` owns the site's base typography. A ShadowRoot uses its host; an unstyled root inherits the normal body font. Explicit font configuration remains authoritative.
- Kept the complete typing → visible format selection → authored font/bold/italic apply sequence while supporting sites whose body and content shell intentionally use different font stacks.

### Added
- Exposed `taskStates[].linkReview` with target index, stage, progress, display text and commit state so the editor-like hyperlink action can be regression-tested instead of inferred from a queued-link counter.
- Added checks for the complete select-link-text → insert/link → paste-destination → apply-hyperlink → link-attached choreography and for preservation of the original source `href`.
- Updated the dedicated typography fixture so `body` uses Arial while the content root uses Trebuchet MS; the initial typing and visible pre-format selections must follow Trebuchet MS, then the heading/bold/italic runs restore their authored Georgia styles.

### Preserved
- v6.0.7 geometry remeasurement without replaying completed tasks; original source DOM identity; original text nodes; native caret and CSS Highlight typing; copy/paste tool; clip/mask composition; on-demand viewport-edge rulers; visible-viewport-only scheduling; continuous idle swarm; no page clone, root morph or `prefers-reduced-motion` integration.

### Validation
- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (14 invariant assertions/groups).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- Chromium `--only typography` — PASS: body Arial / content root Trebuchet MS; all source text owners use Trebuchet MS, 400, normal during typing and selection; final heading Georgia, bold 700, italic; 5/5 format runs applied; source text node identity retained.
- Chromium `--only typing` — PASS: 5/5 active native text tasks have inline carets; 0 cloned glyph nodes; 6/6 format runs applied; hyperlink reaches `link-attached` with the original `href` unchanged; 0 browser errors.
- Chromium `--only source-dom`, `source-elements`, `copy-paste`, `structure`, `ruler` — PASS.
- Chromium `--only desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom` — PASS: 17/17, 23/23, 19/19 and 29/29 initial tasks retained respectively; 0 browser errors.

Frame-cost values are local fixture measurements, not guarantees for arbitrary hardware. All browser scenarios were run in isolated Chromium processes because the combined runner can occasionally hit a process-level EPIPE/timeout while reusing the browser between mobile cases.

### v6.0.8 lifecycle hardening


- Chromium `--only dynamic-lifecycle` — PASS: initial viewport build completed 11/11 tasks and entered ambient mode; particles moved without scroll; a MutationObserver insertion raised the graph to 15 tasks and all 15/15 returned to ambient; root/header/text-node identity and both original `href` values remained unchanged; copy render, page-content canvas paint and morph counters remained zero.
- Runtime API lifecycle — PASS within the same isolated fixture: `pause()` froze the frame counter (933 → 933 over 260 ms); `resume()` returned to ambient and particle movement resumed; `destroy()` removed the overlay and engine-owned building state while keeping original source nodes, visible content and links intact.

Frame-cost values are local fixture measurements, not guarantees for arbitrary hardware. The v6.0.8 Chromium matrix contained 12 isolated scenarios; the package has not been deployed to the live GitHub branch.

---

## v6.0.9 — WebKit source-anchored glyph fallback

### Fixed
- Fixed missing text in Safari/WebKit when `CSS.highlights` exists but WebKit does not paint particular ranges in nested inline, flex or anonymous text-box structures. WebKit no longer relies on CSS Custom Highlight to make masked source text visible.
- Added a source-anchored DOM-glyph rendering path. Each visible grapheme is an `aria-hidden` overlay span positioned from the immutable source `Range` rectangle and baseline; the original DOM text nodes, layout and link elements remain untouched. Glyph overlays are removed at native source handoff.
- Ensured that already-visible fallback glyphs update when their authored format run commits, restoring source font family, weight, italic, decoration and text color after the selection action.
- Expanded engine detection to all AppleWebKit clients, including iOS browsers whose product token is not Safari; Blink/Chromium clients retain the original CSS Highlight path.

### Preserved
- Site-default font typing in white / 400 / normal before visible format selection; the authored font, bold and italic are applied only after the relevant run is selected.
- Source font size, original text-node identity, measured baseline and per-grapheme geometry; no page clone, copied text tree, canvas page-text paint, final morph or automatic page reload.
- Existing copy/paste, hyperlink, ruler, visible-viewport scheduler, dynamic-DOM discovery, ambient motion and lifecycle API.

### Diagnostics
- Added/retained `metrics.typingCompatibilityMode` (`webkit-dom-glyph-fallback`, `dom-glyph-fallback` or `css-custom-highlight`).
- `taskStates[].typingModel`, `typingCaretAnchored` and `typingCaretRenderMode` distinguish the source-Range glyph path from the CSS Highlight/inline-caret path.

### Validation
- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (15 invariant groups).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- 13 isolated Chromium scenarios — PASS: `source-dom`, `source-elements`, `typing`, `typography`, `copy-paste`, `desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom`, `structure`, `ruler`, `dynamic-lifecycle` and `safari-typing`.
- Safari-UA compatibility fixture — PASS: WebKit-selected fallback produced white site-default/400/normal glyphs and anchored carets during typing; all 6/6 format runs applied; source root/text-node/hyperlink identities were preserved; glyph masks were removed at handoff; 0 page/console errors. The fixture executes the Safari user-agent path in Chromium, not a real WebKit browser.
- Actual Safari/WebKit and Firefox browser executables were unavailable in this environment; user-side Safari verification remains required. The user reports the existing Firefox experience is already close to the intended result.

The combined `--only all` runner can time out while repeatedly starting Chromium; each of the 13 scenarios passed when run in its own process. Local fixture results are not a universal performance guarantee. The package has not been committed or deployed to the live GitHub branch.


---

## v6.0.10 — WebKit format-selection visibility

### Fixed
- Added a visible selection pass to the WebKit source-glyph renderer. Previously the fallback could mark a format run as selected and apply its style, but the early source-DOM render return bypassed the legacy selection painter, leaving no visible editor selection.
- Draw temporary blue selection rectangles from the immutable source `Range` rectangles beneath the DOM glyph spans. This is selection chrome only; the canvas still never paints page text.
- Preserve clipping and viewport visibility while painting selection rectangles; reset per-frame/per-task counts so stale selection marks cannot remain after a format run commits.

### Diagnostics
- Added `metrics.sourceFormatSelectionPaintCount` and per-task `sourceFormatSelectionPaintCount`; `taskStates[].formatRuns[].selected` remains the source state for the active run.

### Validation
- Production portfolio shell fixture — PASS under Safari UA in Chromium: original site CSS and boot cloak, site-shell/root/header/hero/text-node/link identities preserved; visible glyph/caret overlay uses the configured content-root font while the source-DOM path is active; no canvas page-content paint.
- Safari-UA fallback fixture — PASS in Chromium: 7–10 visible source-anchored glyph spans across sampled timing points, white/site-default/400/normal typing, five anchored caret overlays, and no CSS Custom Highlight registration.
- Format-selection capture — PASS: selected format run produced 9 measured selection rectangles; screenshot `previews/safari-glyph-format-selection.png` visibly shows the blue selection under the source-anchored glyphs.
- Post-commit — PASS: 6/6 format runs applied; Georgia heading, italic emphasis and bold 700 restored; glyphs, caret and masks cleaned; original root, heading, text node and hyperlink destinations preserved; 0 page/console errors.
- Chromium typing, typography and source-DOM paths — PASS unchanged. Media/frame reveal, copy tool, mobile top/bottom, Structure, ruler and dynamic lifecycle — PASS.
- `node --check`, 16 invariant groups and Python runner compilation — PASS.
- Safari-UA path is executed in Chromium, not a native WebKit runtime. Actual Safari/macOS/iOS confirmation remains required.

No new Markdown file was created; this entry was appended to the existing changelog.


---

## v6.0.12 — Exact offscreen resume, stable WebKit glyph anchors and dustless agents

### Fixed
- Replaced discard/recreate behavior for an active task leaving the visible viewport with an explicit suspend/resume lifecycle. The engine snapshots the exact normalized task progress, source-visible text count, typing frontier and caret frontier; progress is frozen while offscreen and resumes from the saved state when the task re-enters the viewport.
- Preserve the existing WebKit glyph mirror, glyph DOM node identities and immutable source Range anchors across suspension. A hidden task keeps its glyph layer mounted but invisible; returning to the viewport reuses it instead of remeasuring/rebuilding glyph spans at a scrolled viewport position.
- Apply the same exact-progress preservation to non-text frame/media tasks.
- Normalize task signatures against immutable authored typography snapshots when the engine itself temporarily changes text family/weight/style/color or when those edits naturally reflow ancestor Grid tracks. Real text, child, media and author-attribute mutations remain observable.
- Stop treating the document body as a nested scroll ancestor merely because it declares `overflow-x: hidden`; only actual overflowing element scrollers are tracked as nested scrollers. Document scroll reprojects cached document-space anchors by scroll offset.
- Removed secondary dust/satellite particles, detached motes, trails, inter-particle links, ambient orbit particles and finish sparks. Primary agent dots, restrained local glow and compact active-tool reticles remain.

### Added diagnostics
- Events: `everiste:swarm:tasksuspend` and `everiste:swarm:taskresume`.
- Metrics: `suspendedTaskCount`, `taskSuspendCount`, `taskResumeCount`, `dustParticleCount` (always zero).
- Per task: `suspendedProgress`, `suspendedSourceVisibleCount`, `suspendedTypingFrontier`, `resumeFromProgress`, `resumeFromVisibleCount`, `suspendCount`, `resumeCount`, `wasSuspended` and `typingMirrorRetained`.

### Preserved
- The original website remains the source of truth. No page clone, text tree clone, canvas page-text paint, page snapshot, root morph or reload handoff.
- Site-default white/400/normal typing, measured caret, visible authored-run selection, font/bold/italic/color commit and hyperlink stages.
- WebKit DOM-glyph fallback and selection rectangles; Blink/Chromium CSS Custom Highlight path; desktop Gecko path.
- Visible-viewport-only scheduling, long-page discovery, ruler, copy tool, source clip/mask composition and dynamic DOM lifecycle.

### Validation
- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (16 invariant groups).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- 18 isolated Chromium regression scenarios — PASS: source DOM, source element/media, typing, typography, copy/paste, desktop top/bottom, mobile top/bottom, Structure, ruler, dynamic lifecycle, Safari-UA typing, Safari-UA production shell, Blink suspend/resume, Gecko-UA suspend/resume, WebKit-UA suspend/resume and frame suspend/resume.
- Two repeated offscreen cycles preserve text progress/frontier; WebKit uses the same glyph node after return with measured position drift 0 px. Frame task suspension preserves progress 0.209 and resumes from 0.209. Dynamic lifecycle confirms 8 primary agents still move (max sampled displacement 6.44 px over 700 ms) with `ambientMoteCount=0` and `motes=[]`.
- Desktop/mobile initial completed-task retention: 17/17, 23/23, 19/19 and 29/29. Fixture average frame samples were 0.97–1.20 ms across these four viewport runs; these are local measurements, not performance guarantees.
- Safari and Gecko paths are user-agent routing simulations inside Chromium, not native Safari or Firefox engine tests. Actual Safari/macOS/iOS validation remains necessary; the package is not committed/deployed to GitHub.

No new Markdown documentation file was created. The existing project documents were updated in place.


### Midpoint task continuation and crisp agent cores

- Raised text and frame suspend/resume regression checkpoints to at least 47% normalized task progress, matching the real-world case where an agent has already completed about half its work before the visitor scrolls away.
- Verify exact frozen `progress`, `sourceVisibleCount`, typing/caret frontier and saved resume values; repeat the offscreen cycle twice. WebKit must preserve the same glyph node and return it at the original source anchor with no measurable drift; Blink/Gecko retain the source Range/caret frontier and continue without replaying earlier text.
- Removed diffuse radial glow sprites and their per-color canvas cache. Agents now render as crisp point cores; compact tool reticles remain only during actual selection/measurement/alignment/copy work.
- Preserved the v6 source-DOM invariant: no page snapshot, clone tree, canvas page-content paint, root fade/morph, source text replacement or offscreen pre-build. Site-default typing and later selection/font/bold/italic/hyperlink edits remain intact.
- Updated the existing test report and existing project/engine/readme documents in place; no new Markdown document is introduced.


---

## v6.0.13 — Compositor-based WebKit scroll projection

### Fixed
- Removed per-glyph viewport-coordinate rewrites during ordinary document scrolling. The WebKit glyph mirror now keeps immutable document-space positions and projects the complete wrapper with one `translate3d()` update.
- Keep new glyphs and the caret in the same base-scroll coordinate system as already-rendered glyphs. This prevents a glyph created mid-scroll from receiving the scroll offset twice.
- Retain per-Range geometry updates only for genuinely dynamic anchors such as sticky elements or nested scrolling containers; normal window scrolling no longer forces hundreds of individual `left`/`top` writes.
- Preserve the exact suspended progress, visible grapheme count, glyph node identity and caret frontier across repeated scroll-away/return cycles.

### Performance and diagnostics
- Each typing mirror records `scrollProjectionMode`: `document-wrapper-transform` or `dynamic-range`.
- The document-scroll path updates one wrapper transform instead of repositioning every glyph. The original source Range coordinates remain the single geometry authority.
- No extra dust, particles, glow sprites or page-content canvas rendering were introduced. The crisp-dot agent policy remains unchanged.

### Preserved
- All v6 source-DOM, typography, editor, copy-tool, ruler, viewport-first, dynamic-content and exact suspend/resume invariants.
- The five existing Markdown documents are updated in place; no new documentation files are added.

### Validation
- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (18 invariant checks).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- 18 isolated Chromium scenarios — PASS: source DOM, source elements/media, typing, typography, copy/paste, desktop top/bottom, mobile top/bottom, Structure, ruler, dynamic lifecycle, Safari-UA typing, Safari-UA production shell, Blink suspend/resume, Gecko-UA suspend/resume, WebKit-UA suspend/resume and frame suspend/resume.
- The WebKit-UA fixture performs a 48 px in-view document scroll using a single `translate3d()` wrapper projection. It then suspends twice near the midpoint; the same glyph node is retained and measured drift is 0 px after both returns.
- Text tasks suspend around 47–49% with exact `progress` and `sourceVisibleCount` frozen offscreen, then resume from the saved values. The frame fixture suspends at 0.473 and resumes from 0.473 before advancing.
- Desktop/mobile completed-task retention: 17/17, 23/23, 19/19 and 29/29. Average local frame samples were 1.03/1.31 ms desktop and 1.21/1.01 ms mobile; these are fixture measurements, not cross-device guarantees.
- Agent diagnostics report `dustParticleCount=0`, `ambientMoteCount=0`, `motes=[]` and `diffuseGlowCount=0`; the 8 primary dots still move in ambient mode.
- Blink, Gecko and WebKit route tests use user-agent branches inside Chromium. Native Safari/WebKit and Firefox binaries were not available for this run; actual Safari acceptance remains a user-side check.
- The batch runner can produce environment-level EPIPE/timeouts when compositor-heavy cases share a process. All 18 scenarios passed in independent processes.

No new Markdown file was created; only the five existing project documents were updated. The package has not been committed or deployed to GitHub.


## v6.0.14 — Stable font readiness and source-range glyph fitting

- Fixed font readiness for platform/system font families by using `FontFaceSet.check()` and only requiring a loaded `FontFace` when the family is explicitly registered in the document font set.
- Applied the full authored font descriptor as one transaction before measuring a glyph.
- Refit the existing glyph node against its immutable source Range width and baseline after font/weight/style/feature changes.
- Moved text/typo replacement before geometry measurement so the renderer never positions a stale-width glyph and then reveals its corrected shape in a later frame.
- Preserved the v6 source-DOM invariants, exact offscreen resume, WebKit glyph selection layer and dustless agents.


## v6.0.15 — WebKit source-mask, selection and font-shape correction

### Fixed
- Install the shared source-text visibility stylesheet before either text-rendering path is activated. WebKit's DOM-glyph fallback previously bypassed the helper that installed this stylesheet, allowing original DOM text to remain visible underneath the temporary glyph overlay. The source is now masked for the complete typing/selection/format transaction and restored once at handoff.
- Render WebKit format selection as merged per-line rectangles based on original Range geometry. The selection layer sits beneath glyphs and follows the same compositor wrapper projection.
- Normalize engine-authored typography/mask values in task signatures, including equivalent CSSOM unit forms, so scroll-band discovery does not mistake an engine-owned style change for an author edit and reset a partially typed task.
- Apply custom fonts atomically: wait for FontFaceSet readiness, apply the full OpenType style descriptor, write current glyph content before measuring, and refit the existing glyph node to its immutable source Range width/baseline before the next visible frame.

### Preserved
- Exact offscreen suspend/resume near the 50% progress point on text and frame tasks; frozen progress/frontier; same WebKit glyph node and source position across repeated scroll-away/return cycles.
- Site-default white/regular/upright typing followed by visible selection and authored font, bold, italic, decoration and color application.
- Source-DOM identity, original text nodes and media, hyperlink editor, repeated-frame copy tool, viewport-first scheduling, rulers and dustless crisp-dot agents.
- No page clone, cloned text tree, canvas page-content paint, page snapshot, root fade/morph or additional documentation file.

### Verification
- JavaScript syntax, Python runner compile and 22 invariant checks — PASS.
- 19 isolated Chromium scenarios — PASS: source DOM, source elements/media, typing, typography, copy/paste, desktop top/bottom, mobile top/bottom, Structure, ruler, dynamic lifecycle, Safari-UA typing, Safari-UA production shell, Blink suspend/resume, Gecko-UA suspend/resume, WebKit-UA suspend/resume, frame suspend/resume and font-fit/selection/handoff.
- WebKit-UA font-fit regression: 52 selected graphemes merge into 2 line rectangles; source owner remains transparent during overlay; Noto Serif commit fits the selected source anchor with 0 px measured error and 0 s transition; final handoff leaves the original source text visible with no glyph overlay.
- WebKit-UA production portfolio: content-root Manrope, 56 visible glyphs, source Range anchor error 0 px, original shell/header/hero/heading/text-node/link identity preserved, zero canvas page paints and no JavaScript errors.
- Midpoint tests: Blink 0.471/407, Gecko 0.471/400, WebKit 0.482/411 at first suspension; exact saved progress/frontier freeze offscreen and resume without replay. WebKit retains the same glyph object with 0 px measured drift over two cycles. Frame task resumes from 0.473 and advances to 0.506.
- Desktop/mobile completed-task retention: 17/17, 23/23, 19/19, 29/29; dynamic page grows from 11 to 15 tasks and returns to ambient with original DOM identity.
- Safari/Gecko user-agent routes execute inside Chromium; native Safari/WebKit and native Firefox executables are unavailable in this environment. Real Safari acceptance is still required.
- All 19 browser scenarios were run in separate processes because the batch runner can intermittently report environment-level EPIPE/timeouts when multiple compositor-heavy cases share a process.

Only the five existing Markdown project files were updated; no new `.md` file was created. This package has not been committed or deployed to GitHub.
