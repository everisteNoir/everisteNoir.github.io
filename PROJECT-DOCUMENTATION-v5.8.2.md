# EveristeNoir Swarm Engine — Project Manual & Release Record v5.8.2

> **This is the only Markdown document in the release package.** It combines the current release notes, integration instructions, current test report, and all four documentation files from the user-provided `everisteNoir.zip` as historical appendices.

## 1. Current release: v5.8.2

### Scope

v5.8.2 continues from the stable v5.8.1 package that was already present in this conversation. The newly uploaded `everisteNoir.zip` was inspected and contained four documentation files (`CHANGELOG.md`, `ENGINE-NOTES.md`, `README-INTEGRATION.md`, `TEST-REPORT.md`) but no JavaScript engine. Those four documents are retained verbatim in the historical appendices below; they are not treated as a replacement for the executable source.

The runtime keeps the v5.8 visible-viewport scheduler and layout/particle behavior. This release concentrates on the three reported issues: the unwanted Structure section box, the detached/faint extra caret, and slow typing/agent movement.

### Visual corrections

- Transparent layout wrappers no longer receive an invented gray canvas fill. Only an authored background/image is painted; a borderless `section` or wrapper does not become a large gray rectangle.
- Corner handles and dimension rails are rendered only when an element has a real, closed four-sided border.
- Repeated-sibling copy/drag target outlines are suppressed for borderless wrappers, preventing a second dashed rectangle around Structure-like sections.
- Text phrase formatting no longer creates a rectangular selection frame or square handles.
- When a text task is active, the worker pointer is a small geometric marker rather than a second I-beam. The text insertion caret remains attached to the DOM mirror (or the canvas fallback where applicable), avoiding a pale detached `|`.
- The inline DOM caret uses `0.82em` height so large headings do not get an excessively tall line marker. It keeps the solid high-contrast border and the 1060 ms blink cycle after the idle wait.

### Speed profile

| Setting | v5.8.1 profile | v5.8.2 profile | Effect |
|---|---:|---:|---|
| `typingSpeed` | 1.85× | **2.35×** | Shorter key intervals; punctuation/space pauses remain distinct |
| `agentSpeed` | 1.28× | **1.58×** | Faster worker travel |
| `speed` | 1.32× | **1.45×** | Faster build-task progression |

The speed values are configurable. The default typing multiplier is clamped to 0.75–3.0; the agent multiplier is clamped to 0.8–2.2. Typing keeps the post-entry idle/blink phase and staged formatting/hyperlink actions, rather than collapsing the whole sequence into an instant reveal.

### Preserved behavior

- Build only the visible viewport and its small look-ahead frontier; unseen page sections remain masked until they enter view.
- Preserve the visitor's current scroll position when booting, including bottom-first visits.
- Keep already completed tasks completed when the visitor scrolls away and returns.
- Keep the v5.8 worker pool, task discovery, particle field, background handoff, hyperlink action sequence and semantic phrase formatting.
- No `prefers-reduced-motion` detection was added; the current runtime continues to follow the project's explicit motion behavior.

## 2. Integration

### Package layout

```text
index.html
css/style.css
js/swarm-rebuild.js
js/main.js
tests/
PROJECT-DOCUMENTATION-v5.8.2.md
```

### Quick start

1. Extract the ZIP while preserving the `css/`, `js/` and `tests/` folders.
2. Open `index.html` from a local static server or use the contents as the reference integration for your GitHub Pages repository.
3. Keep the `EveristeNoirSwarmConfig` block before the deferred engine script.
4. The engine is loaded by `js/swarm-rebuild.js`; ordinary page behavior is loaded by `js/main.js`.
5. Test on the `Draft` branch before replacing the live GitHub Pages build.

No backend service or database is required for this static package. Google Fonts are external and fall back to the CSS font stack when unavailable.

### Current configuration

The packaged `index.html` already uses:

```js
window.EveristeNoirSwarmConfig = {
  root: '[data-site-shell], main, body',
  buildTextColor: '#FFFFFF',
  speed: 1.45,
  agentSpeed: 1.58,
  typingSpeed: 2.35,
  typingFontFamily: 'Arial, sans-serif',
  buildPolicy: 'visible-viewport-only',
  buildViewportMargin: 0.035,
  maxTasks: 5000,
  maxDiscoveryNodes: 60000,
  workerBudgetMs: 9.5,
  initialViewportMorphMs: 360,
  taskMorphMs: 190,
  maxAccentPhrasesPerTask: 3,
  glowIntensity: 0.18,
  showHud: true,
  showGuides: true,
  continuousIdle: true
};
```

For a different host page, change only `root` to the intended content wrapper and keep the engine script after the configuration. Avoid changing scheduler internals as a substitute for tuning these supported values.

### Updating an existing site

Replace the engine asset referenced by the site with `js/swarm-rebuild.js`, copy the matching configuration values, and keep `css/style.css` / `js/main.js` only if they are part of the same page design. Do not copy the test fixtures into production. Commit to `Draft`, test desktop and mobile from both the top and the bottom of the page, then deploy when the live page has been manually checked.

This package has **not** been pushed to GitHub and has **not** been deployed to GitHub Pages from this session.

## 3. Current verification report

### Static checks

- `node --check js/swarm-rebuild.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS.
- The invariant suite checks the v5.8 visible-viewport policy, bottom-first scroll restoration, hidden off-screen tasks, inline typing/caret rules, no duplicate I-beam, no invented square fill for transparent wrappers, closed-border-only frame handles, and the v5.8.2 speed profile.

### Chromium checks

Tests were run separately in headless Chromium using the included Playwright runner. Each viewport case passed with zero page/console errors.

| Scenario | Viewport | Initial scroll | Tasks initially completed | Retained on revisit | Average frame cost |
|---|---:|---:|---:|---:|---:|
| Desktop top-first | 1280×800 | 0 | 17 | 17/17 | 2.31 ms |
| Desktop bottom-first | 1280×800 | 1734 | 22 | 22/22 | 2.73 ms |
| Mobile top-first | 390×844 | 0 | 19 | 19/19 | 2.08 ms |
| Mobile bottom-first | 390×844 | 1528 | 27 | 27/27 | 2.30 ms |

The viewport checks verified that the initial scroll position was not changed, off-screen tasks remained pending/hidden, one viewport refresh occurred after scrolling, and previously completed tasks did not regress.

### Typing, formatting and links

| Metric | Result |
|---|---:|
| Active text tasks in fixture | 4 |
| Inline DOM typing tasks | 4/4 |
| Inline DOM caret tasks | 4/4 |
| Detached caret tasks | 0 |
| Inline caret nodes | 4 |
| Typing speed profile | 2.35× on all four tasks |
| Typo/backspace correction task | 1 |
| Formatting runs applied | 5/5 |
| Hyperlink actions queued | 1 |
| Build speed / agent speed | 1.45× / 1.58× |
| Browser errors | 0 |

The tests establish behavior in the packaged Chromium fixtures. They do not certify the actual public GitHub Pages site on every browser/device, nor do they guarantee identical layout on arbitrary third-party pages. The live page still needs a manual acceptance pass after the package is integrated.

### Commands

Run from the package root:

```bash
node --check js/swarm-rebuild.js
node tests/engine-invariants.test.cjs
python tests/run-playwright-regressions.py --only desktop-top
python tests/run-playwright-regressions.py --only desktop-bottom
python tests/run-playwright-regressions.py --only mobile-top
python tests/run-playwright-regressions.py --only mobile-bottom
python tests/run-playwright-regressions.py --only typing
```

The Python browser runner requires Playwright and Chromium. The fixture runner's output and this section reflect the exact release package generated in this session.

## 4. Known limitations and acceptance checklist

- The current visual/viewport suite is Chromium-based; Firefox, Safari and physical mobile devices were not separately tested.
- External fonts depend on network delivery. If the custom font does not load, the page keeps its fallback stack.
- Closed shadow roots and cross-origin iframe internals are outside DOM discovery.
- Complex script shaping and exact native text rendering can differ from the real browser for unusual font features, vertical writing and rare ligatures.
- Run the public GitHub Pages build after integrating this package; the local fixture test is not a substitute for checking the live site.

Before merging `Draft`, verify: (1) no invented rectangle around Structure, (2) one caret at the committed text boundary with no ghost I-beam, (3) agent movement and typing are fast but still legible, (4) desktop/mobile top/bottom boot, (5) links, controls and page scrolling remain interactive after handoff.

---

# Historical documentation supplied in `everisteNoir.zip`

The following four appendices are reproduced verbatim from the ZIP uploaded for this request. Their claims are historical source records and may describe behavior or architecture of releases before v5.8.2; the current release section above takes precedence for the executable code in this package.


---

## Historical Appendix: Changelog (`CHANGELOG.md`)

# EveristeNoir Swarm Engine — Consolidated Changelog (v3.1 – v5.9.1)

---

Complete release history consolidated from `v3.1` through `v5.9.1`.

---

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

## Historical Appendix: Engine notes (`ENGINE-NOTES.md`)

# EveristeNoir Swarm Engine — Consolidated Architecture & Engine Notes (through v5.9.1)

This document consolidates all architecture notes across `v5.5.0` through `v5.9.1`. **Part I** documents the current runtime architecture (`v5.9.0`–`v5.9.1`), and **Part II** preserves the detailed subsystem specifications introduced across `v5.1.0`–`v5.8.0` (viewport-first scheduling, white-first semantic phrase color review, font-wrap fitting, perceptual layout, hierarchical supervisors, and settlement handoff).

---

# Part I — Current Runtime Architecture (v5.9.0 – v5.9.1)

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

# Part II — Core Subsystem Specifications & Evolution (v5.1.0 – v5.8.0)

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

---

## Historical Appendix: Integration guide (`README-INTEGRATION.md`)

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

---

## Historical Appendix: Test report (`TEST-REPORT.md`)

# EveristeNoir Swarm Engine — Consolidated Test Report (v3.4.1 – v5.9.1)

Complete verification and regression history consolidated across all releases from `v3.4.1` through `v5.9.1`.

## Release Verification Summary

| Version | Runtime / Environment | Key Suites & Results | Errors |
|---|---|---|---|
| v3.4.1 | Desktop 1440×900, Mobile 390×844 | 59/59 desktop (65/65 dynamic), 58/58 mobile, font transition & offline fallback | 0 |
| v3.5 / v3.5.1 | Desktop 1440×900, Mobile 390×844 | 59/59 desktop (67/67 dynamic), 58/58 mobile, continuous ambient motion, pointer pass-through | 0 |
| v3.6.1 | Headless Chromium (1440×900, 390×844) | 59/59 desktop (65/65 dynamic), 58/58 mobile, 23 ruler/guide states, lower-right constellation | 0 |
| v4.1.2 | Playwright Chromium (1440×900, 390×844, 1280×800) | 59/59 desktop (68/68 dynamic), 58/58 mobile, resize re-anchoring & lifecycle API | 0 |
| v4.3.0 | Node static checks | `node --check` & `engine-invariants.test.cjs` PASS (browser blocked by container policy) | 0 |
| v5.0.0 | Headless Chromium 144 (1440×900, 390×844) | 27/27 desktop, 27/27 mobile; max handoff snap 0.03 px worker / 0.02 px mote | 0 |
| v5.1.0 | Chromium 144 (1440×900, 390×844) | 31/31 desktop (1.71 ms avg), 31/31 mobile (1.53 ms avg); monotonic caret frontier | 0 |
| v5.2.0 | Chromium 144 (1440×900, 390×844) | 37/37 desktop (1.56 ms avg), 37/37 mobile (1.78 ms avg); 680 ms crossfade, `refreshCount` 1→1 | 0 |
| v5.4.0 | Headless Chromium 144 (1440×900, 390×844) | 39/39 desktop, 39/39 mobile + 18/18 site regression; off-window priority discovery | 0 |
| v5.5.0 | Chromium 144 (1440×900, 390×844) | 39/39 desktop (1.13–1.15 ms avg), 39/39 mobile (1.16 ms avg); wide/narrow font-wrap fit | 0 |
| v5.6.0 | Headless Chromium 144 (1440×900, 390×844) | 47/47 smoke + 15/15 color-review per viewport (124/124 total) | 0 |
| v5.7.0 | Headless Chromium 144 (1440×900, 390×844) | 23/23 semantic phrase-color assertions per viewport (46/46 total) + homepage probe | 0 |
| v5.8.0 | Playwright Chromium 144 (1280×800, 390×844) | 5/5 suites PASS (`desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom`, `typing`) | 0 |
| v5.9.0 | Headless Chromium 144 (1280×800, 390×844) | 4/4 viewport cases (`refreshCount=0` on scroll) + inline caret & WAAPI handoff suite PASS | 0 |
| v5.9.1 | System Chromium (1280×800, 390×844) | Sequential DOM typing, hyperlink tool, repeated-frame copy/paste & top-first viewports PASS | 0 |

---

## v3.4.1 — Typography Anchor & Clean Swarm Exit

Date: 2026-11-29

### Verified

- JavaScript syntax: `js/swarm-rebuild.js` and `js/main.js` pass `node --check`.
- Desktop Chromium (1440 × 900): 59/59 initially discovered tasks complete; the completion sequence removes the overlay only after the worker/mote departure; live DOM opacity returns to 1 and the build class is removed.
- Dynamic content after completion: adding a section with a heading, paragraph and button raises the discovered task count from 59 to 65; all 65/65 tasks complete and the overlay is cleaned up.
- Mobile Chromium (390 × 844): 58/58 tasks complete; the engine reaches its finished state without JavaScript errors or horizontal overflow.
- Font transition: a local test font face was used to verify the custom-font path. The Arial and custom-font glyphs share the same x/y origin and baseline; vertical scale is 1 for both. The custom glyph fades in over 135 ms after the Arial glyph is removed, avoiding a doubled outline.
- Offline font fallback: with custom font faces unavailable, the page still completes all 59 tasks and does not wait indefinitely for fonts.
- Browser errors: no page-level JavaScript errors in the desktop, mobile, dynamic-content, font-transition or fallback checks.

### Test scope and limitation

The font rendering path was tested with locally installed DejaVu faces substituted for the web fonts so the test did not depend on an external font provider. This verifies the engine's font-load detection and rendering transition, but does not prove that Google Fonts will be reachable from every deployed visitor's network. The published site still needs a network connection to fetch the Google Fonts declared by the sample stylesheet; otherwise the Arial/system fallback is retained.

The package has not been pushed to the user's GitHub repository. It is a source bundle for manual integration.

---

## v3.5 — Persistent Ambient Swarm Matrix

### Changes verified in the implementation
- Canvas 2D context is created with alpha enabled.
- Build mode still paints an opaque paper canvas.
- Ambient mode clears the canvas each frame and paints only particles/workers, revealing the live DOM.
- Completion transitions `running -> settling -> ambient`; the overlay is not removed at completion.
- The ambient render loop continues without scroll input.
- Scroll offsets are applied to worker/mote world coordinates to keep them viewport-relative.
- Mutation and resize observers can reactivate the builder when new content appears after completion.
- Completion now occurs when every discovered task is complete, not only at the document bottom.

### Browser test matrix
A deterministic Chromium run is required before publishing. The test should verify:
1. `state === 'ambient'` after all tasks finish.
2. `overlayConnected === true` and `ambientMoteCount > 0` in ambient mode.
3. Particle coordinates change after 1 second with no scrolling.
4. `document.elementFromPoint()` returns the underlying page element, confirming pointer transparency.
5. Appending a semantic section adds tasks and changes state to `running`.
6. After the appended tasks complete, state returns to `ambient` without reloading.
7. `destroy()` removes the overlay and leaves the DOM visible.

---

## v3.5.1 — Chromium Ambient Motion & Pointer Transparency

### Desktop (1440 × 900)
- Initial blueprint: 59 tasks discovered.
- Completion: state became `ambient`; `finished === true`, `ambientMode === true`, 38 ambient motes, overlay still connected.
- No-scroll animation: worker coordinates changed by a combined 909 CSS pixels across the worker pool over 1.2 seconds, confirming continuous movement without scrolling.
- Pointer transparency: `document.elementFromPoint(100, 120)` returned the underlying `MAIN`, not the overlay.
- Dynamic content: appending a new semantic section increased the graph to 67 tasks and returned the engine to `running`; after building, all 67/67 tasks completed and state returned to `ambient` without a reload.
- Scroll interruption: scrolling during `settling` cancelled the regroup; after the scroll gesture stopped, the engine settled into `ambient` without repeating the departure loop.
- Browser page errors: 0.

### Mobile (390 × 844)
- Completion: 58/58 tasks completed; state `ambient`; 18 ambient motes; overlay remained connected.
- `document.documentElement.scrollWidth === clientWidth === 390`; no horizontal overflow.
- After the reveal transition, the `swarm-building` class was absent and the live site opacity was 1.
- Browser page errors: 0.

### Implementation checks
- Canvas context uses alpha; build mode paints an opaque blueprint, ambient mode clears the canvas and paints only motes/workers.
- The ambient animation loop continues while the tab is visible, without requiring scroll input.
- The canvas is pointer-transparent; live links and controls remain available.
- Scrolling shifts ambient world coordinates with the viewport.
- `MutationObserver` and ambient `ResizeObserver` re-open the builder for added or reflowed content.
- `destroy()` removes the overlay when called by the site owner.

### Notes
Font delivery from Google Fonts depends on network availability. The engine keeps the CSS fallback if a requested face is unavailable. These tests verify behavior in local Chromium with locally available test font faces.

---

## v3.6.1 — Edge Rulers & Tighter Corner Constellation

Test environment: Chromium headless, desktop viewport 1440×900 and mobile viewport 390×844. CSS and custom font faces were embedded locally for deterministic layout.

### Desktop acceptance

- Initial blueprint: 59 discovered tasks.
- Scrolled through the supplied portfolio and reached the lower edge; all 59 tasks completed and the engine entered `ambient`.
- After inserting a new section while ambient, MutationObserver expanded the task graph to 65 tasks. All 65 completed without a reload, then the engine returned to `ambient`.
- Ambient worker positions remained in a compact group; measured mote bounds were 18×10 px at handoff and 24×12 px after 1 second. The cluster center was 22 px from the right and bottom viewport edges.
- During construction, 23 alignment-guide states were present in the ruler test; no page errors.
- `scrollWidth === clientWidth === 1440`.

### Mobile acceptance

- Viewport: 390×844.
- 58 tasks discovered and completed.
- Engine entered `ambient`; 8 motes remained active.
- The cluster center was 17 px from the right and bottom viewport edges; measured mote bounds were 10×9 px.
- `scrollWidth === clientWidth === 390`; no horizontal overflow.
- No uncaught page errors.

### Visual checks

- Top and left rulers render with 8 px minor, 40 px intermediate and 160 px numbered major ticks.
- Active task guides pull from the rulers to the layer edge or text baseline and briefly linger after snapping.
- Worker exit targets use eased curved paths and converge before ambient handoff.
- At ambient handoff, workers are re-homed in the lower-right constellation; only a small subset of worker glyphs is drawn, together with 8–10 motes.
- Ambient positions continue changing after scrolling stops.

These tests cover the supplied portfolio structure and a dynamically inserted section; they do not imply that arbitrary third-party sites or every possible DOM widget are fully supported.

---

## v4.1.2 — Viewport Stability, Resize & Lifecycle

### Test environment

- Browser: headless Chromium via Playwright.
- Test target: the included portfolio HTML/CSS/JS fixture.
- Viewports: desktop 1440×900; mobile 390×844; resize target 1280×800.
- Google Fonts are substituted with installed local font faces in the deterministic typography fixture, so these tests verify the font-loading and rendering path without depending on an external font CDN. They do not verify Google Fonts network availability.

### Desktop build and dynamic content

- Initial discovery: 59 tasks at `scrollY = 0`; initialization did not move the page.
- Scroll/build completion: 59/59 tasks, `active = 0`, `pending = 0`, phase `ambient`.
- Idle movement: worker coordinates changed during a 650 ms no-scroll interval.
- Dynamic insertion: an ordinary semantic section containing a heading, paragraph and card was appended without swarm attributes. Discovery increased the task count from 59 to 68; the engine completed 68/68 and returned to `ambient`.
- Browser page errors: none. Console errors: none.
- Recorded mean frame cost in this fixture: approximately 2.65 ms across the measured sample. This is a local test observation, not a performance guarantee.

### Mobile and lifecycle

- Viewport: 390×844.
- Discovery/build: 58/58 tasks; phase `ambient`; no pending or active tasks.
- `scrollWidth` equaled `clientWidth` (390 px); no horizontal overflow.
- API lifecycle: `pause()` reported `paused`; `resume()` returned to `ambient`; `destroy()` removed the overlay, cleared the building class and restored the original `aria-busy` state.
- Browser page errors: none.

### Resize and ambient anchor

- Initial desktop build: 59/59 in `ambient`.
- After resize from 1440×900 to 1280×800: engine returned to `ambient`, 59/59, `active = 0`, `pending = 0`.
- `scrollWidth` equaled `clientWidth` (1280 px).
- The ambient center was re-anchored to approximately 22 px from the viewport's right and bottom edges.
- Browser page errors: none.

### Scope and limitations

These tests cover the provided portfolio fixture in Chromium. They do not establish identical behavior across all browsers, GPU configurations, very long documents, cross-origin iframes, closed shadow roots, CORS-restricted media, or all third-party CSS frameworks. External Google Fonts delivery depends on the visitor's network; the engine retains Arial if a requested custom face is unavailable.

---

## v4.3.0 — Geometry, Typography & Scheduling Invariants

### Automated checks executed

The following checks completed successfully in the project runtime:

- `node --check js/swarm-rebuild.js`
- `node --check js/main.js`
- `node tests/engine-invariants.test.cjs`

The invariant suite verifies the v4.3.0 version, absence of OS motion-preference handling in runtime JavaScript and CSS, clipping and nested-scroll hooks, semantic scheduling, typography metadata, and incremental DOM indexing.

### Browser fixture included, not executed in this environment

`tests/smoke.html` is included for interactive verification. It covers:

- Desktop and mobile viewport layouts.
- Flex/grid regions, overflow clipping, nested scrolling and a fixed layer.
- RTL text and vertical writing-mode text.
- Long-page progressive discovery and the `maxTasks` working-set cap.
- Dynamically inserted content and filtering of unrelated mutations.
- Worker-budget metrics and `pause()`, `resume()` and `destroy()` lifecycle methods.

A live Chromium run could not be completed in this environment: the bundled browser rejected local-file, localhost and data navigations with `ERR_BLOCKED_BY_ADMINISTRATOR`. This is an execution-environment restriction, not a passing browser test. Open `tests/smoke.html` in a normal local Chromium browser to run the interactive checks. Desktop/mobile runtime behavior is therefore not certified by this report.

### Known limitations

Rectangular overflow clipping is implemented; arbitrary `clip-path`, masks, rounded clipping and perspective geometry are not reconstructed exactly. Canvas text rendering applies available font settings and handles basic RTL/vertical placement, but it is not a complete browser shaping engine for cursive joining or complex ligatures. Closed shadow roots, cross-origin iframe contents and CORS-protected media remain outside the inspection boundary. The DOM discovery index avoids repeated full-tree enumeration during scroll, but the initial per-scope index still has a one-time cost proportional to the DOM size.

---

## v5.0.0 — Perceptual Layout & Handoff Continuity

Date: 2026-11-30

### Static verification

- `node --check js/swarm-rebuild.js`: PASS.
- `node --check js/main.js`: PASS.
- `node tests/engine-invariants.test.cjs`: PASS (version, no OS motion preference integration, hierarchical supervisors, shaped text runs, continuous settlement, incremental discovery and worker-budget invariants).
- Browser console / runtime exception capture during the two smoke runs: no errors or warnings recorded.

### Chromium runtime smoke

Executed the same 27-assertion `tests/smoke.html` fixture in headless Chromium 144 at these viewports:

- Desktop: 1440 × 900, device scale factor 1 — 27/27 PASS.
- Mobile: 390 × 844, device scale factor 2 — 27/27 PASS.

The fixture covered:

- runtime API/version and intentional lack of `prefers-reduced-motion` integration;
- discovery limits, Grid/Flex region metadata, RTL and vertical writing;
- creation of a supervisor tree, valid parent relationships and direct-task count reconciliation;
- initial long-page build and transition to ambient mode;
- insertion of new DOM content after completion and a second successful build/settlement;
- nested scroller event handling, no horizontal overflow, pause/resume/destroy and restoration of the original `aria-busy` value;
- continuity of worker and mote coordinates across the settling-to-ambient transition.

#### Handoff continuity measurement

The test samples public particle coordinates at two decimal places and compares the last settling sample with the first ambient sample:

| Viewport | Maximum worker displacement | Maximum mote displacement |
|---|---:|---:|
| 1440 × 900 | 0.03 px | 0.02 px |
| 390 × 844 | 0.02 px | 0.02 px |

These values are a controlled Chromium fixture measurement, not a universal guarantee on every refresh rate or device. They do establish that the previous handoff repositioning no longer occurs in the tested runtime.

### Test limitations

- Chromium 144 was used; Firefox, Safari, real mobile hardware and GPU diversity were not separately tested.
- Canvas text-run shaping keeps ordinary kerning/contextual shaping better than painting one grapheme at a time, but it is not pixel-identical to native DOM rendering for all complex scripts, font feature settings or variable-font axes.
- Arbitrary clip paths, masks, perspective, closed shadow roots and cross-origin iframe contents remain outside the engine's reconstruction scope.

---

## v5.1.0 — Typewriter Synchronization & Settlement Continuity

Date: 2026-11-30

### Static checks

- `node --check js/swarm-rebuild.js` — PASS.
- `node --check js/main.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS.
- The invariant suite verifies version metadata, the absence of OS motion preference integration, a shared progressive text/caret frontier, visual salience metadata, supervisor hierarchy, cubic handoff and incremental discovery.

### Chromium runtime checks

Executed against Chromium 144 in isolated browser tabs. The same smoke fixture was run at both viewport sizes:

| Viewport | Result | Average engine frame cost | Last measured frame cost |
|---|---:|---:|---:|
| Desktop 1440 × 900 | 31/31 PASS | 1.71 ms | 0.40 ms |
| Mobile 390 × 844 | 31/31 PASS | 1.53 ms | 0.30 ms |

Both runs verified: API/version, no OS motion preference handling, type cadence, monotonic caret frontier, contrast-aware visual profile, hierarchical supervisors, Grid/Flex, RTL, vertical writing, long-page bands, dynamic DOM insertion, ambient settlement, compact motes, nested scrolling, pause/resume/destroy and DOM restoration. Neither run recorded browser runtime errors.

### Typewriter synchronization

The type-mode text and caret now use one timeline frontier. The renderer paints each shaped text run as a whole and clips it at the same DOM Range-derived coordinate used by the caret. A captured mid-typing frame showed the caret at the revealed text edge. In the smoke fixture, the frontier advanced monotonically through 4 desktop samples and 5 mobile samples without moving backwards.

The type pass reserves 72% of task progress. Its weighted cadence uses a short initial delay, shorter whitespace intervals and longer punctuation intervals. Canvas text rasterization is still not pixel-identical to native DOM text for every font or complex script; the live DOM remains authoritative after construction.

### Settlement continuity

Maximum sampled position delta at the settling-to-ambient handoff:

| Viewport | Worker | Mote |
|---|---:|---:|
| Desktop | 0.04 px | 0.03 px |
| Mobile | 0.02 px | 0.02 px |

These values are fixture measurements, not guarantees for every device or arbitrary host page.

---

## v5.2.0 — Staged Crossfade Reveal & Observer Loop Prevention

Date: 2026-11-30

### Static checks

- `node --check js/swarm-rebuild.js` — PASS.
- `node --check js/main.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS.
- ZIP integrity (`unzip -t`) — PASS.

### Chromium runtime checks

Executed against Chromium 144 using an isolated fixture with the site shell intentionally hidden by `html.swarm-building .site-shell { opacity: 0 !important; }` during construction. The smoke fixture also exercises long-page scheduling and a dynamically inserted section.

| Viewport | Result | Average engine frame cost | Last measured frame cost |
|---|---:|---:|---:|
| Desktop 1440 × 900 | 37/37 PASS | 1.56 ms | 0.30 ms |
| Mobile 390 × 844 | 37/37 PASS | 1.78 ms | 0.20 ms |

Both runs verified: the `revealing` phase is entered; reveal progress advances monotonically; the DOM root and sentinel node retain object identity; the overlay remains connected outside `body`; the engine's own marker removal does not increment `refreshCount`; the build-complete event fires once with no automatic reconstruction restart; long-page indexing, dynamic insertion, settling continuity, worker/mote handoff, nested scrolling and pause/resume/destroy continue to pass. No page errors or console errors were recorded.

### Root cause and repair

Two behaviours combined to create the perceived reload:

1. The last settling frame used an opaque reconstruction canvas. The next frame switched to the transparent ambient-only renderer immediately, revealing the live DOM in one visual step.
2. The MutationObserver watched the `<html>` class as an ancestor of the site root. Removing the engine-owned `swarm-building` marker could be interpreted as a site-layout mutation and schedule a redundant task-graph refresh.

v5.2 inserts a dedicated 680 ms crossfade phase. The live DOM is unhidden under the reconstruction canvas, which fades from opaque to transparent while the same ambient particles are painted above it. Mutation records now include `oldValue`; the observer ignores a `<html>` class change only when the token difference is exactly the engine-owned `swarm-building` marker. The overlay host is mounted outside `body` so a hidden body/site shell cannot hide the reconstruction layer.

### Regression-specific observations

- The refresh counter remained unchanged from `pagerevealstart` through completion of the crossfade: 1 → 1 on both viewports.
- The `data-site-shell` node and a child sentinel node were the same DOM objects before and after reveal.
- No automatic return to `running` occurred after the initial `buildcomplete` event.
- The fixture preserved the original scroll position and page geometry during the reveal.

Frame timings are measurements from this fixture on the current runtime, not guarantees for arbitrary pages, devices or GPUs.

---

## v5.4.0 — Long-Page Discovery & Paint-Band Stability

Date: 2026-11-30

### Static validation

- `node --check js/swarm-rebuild.js` — PASS
- `node --check js/main.js` — PASS
- `node tests/engine-invariants.test.cjs` — PASS (all 9 invariant groups)
- No `prefers-reduced-motion` integration in JavaScript or CSS.

### Chromium runtime validation

Browser: Chromium 144, headless, isolated HTML fixtures. No external font or network dependency was required.

| Full smoke fixture | Desktop 1440 × 900 | Mobile 390 × 844, DPR 2 |
|---|---:|---:|
| Assertions passed | 39/39 | 39/39 |
| Page-level JavaScript errors | 0 | 0 |
| Console errors | 0 | 0 |
| Dynamic node appended beyond current discovery window | PASS | PASS |
| New task geometry measured before bounded-set ranking | PASS | PASS |
| Existing page bands retained on revisit | PASS | PASS |
| Reveal preserves DOM identity and scroll position | PASS | PASS |
| Incremental dynamic build returns to ambient | PASS | PASS |
| Worker/mote handoff positional snap | 0.13 px max | 0.15 px max |

A second site-level regression fixture also passed 9/9 checks on each viewport (18/18): initial completion, page-band revisit, task-graph retention, root/main identity, live-page visibility, dynamic content, and clean runtime/console state.

### Recorded frame-cost sample

| Measurement | Desktop | Mobile |
|---|---:|---:|
| Average frame cost after initial build | 2.22 ms | 2.68 ms |
| Average frame cost after dynamic build | 1.87 ms | 2.14 ms |
| Last measured frame cost after dynamic build | 0.40 ms | 0.50 ms |
| Completed tasks after dynamic insertion | 65/65 | 64/64 |
| Refresh count after dynamic insertion | 3 | 3 |

Frame costs are diagnostic samples from this fixture and local Chromium environment, not a performance guarantee for arbitrary sites, devices or GPUs.

### Long-page discovery regression fixed

A full smoke run exposed a boundary condition: an element appended near the end of a long document could be added to the incremental DOM index while the visitor remained near the top, but the moving discovery window did not select it for that refresh. The bounded-set ranker could also receive a new task before its `docRect` had been measured.

v5.4.0 now keeps a bounded `pendingDiscoveryElements` set. Mutation-added subtrees and their insertion owner receive one priority discovery pass regardless of current scroll position. Their geometry is measured before task-window ranking; once a task is indexed, its pending entry is removed. This does not trigger a full-page re-scan and does not rebuild previously visited bands.

### Long-page stability

Each page band is discovered once and merged into the bounded persistent task graph. Revisiting a band does not increase `refreshCount` or discard completed tasks. ResizeObserver updates geometry and spatial paint buckets without content discovery. Scroll-time paint selection queries nearby bands plus sticky/fixed tasks rather than scanning every task.

### Scope and limitations

The fixtures verify the included sample site, long-page band revisits, off-window dynamic insertion, node identity, visibility, scroll position, reveal continuity and lifecycle methods. They do not cover every third-party site, browser engine, GPU, cross-origin iframe, closed shadow root, arbitrary clip path, protected media type or every font shaping edge case. Frame-time measurements are fixture-specific.

---

## v5.5.0 — Restrained Glow & Font-Wrap Regression

Date: 2026-11-30

### Static checks
- `node --check js/swarm-rebuild.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (11 invariant groups).
- No `prefers-reduced-motion` integration was reintroduced.

### Chromium 144 smoke tests
| Viewport | Assertions | Page errors | Console errors |
|---|---:|---:|---:|
| Desktop 1440 × 900 | 39/39 | 0 | 0 |
| Mobile 390 × 844 (DPR 2) | 39/39 | 0 | 0 |

The smoke suite verifies reveal without a second graph refresh, DOM identity and scroll preservation, visited-band reuse, off-window dynamic content, no horizontal overflow, pause/resume/destroy, and continuous worker/mote handoff. The final recorded average frame cost was approximately 1.13–1.15 ms desktop and 1.16 ms mobile across fixture runs.

### Dedicated font-wrap regression
Executed in Chromium 144 with local installed replacement fonts; results were recorded after both text tasks reported `fontApplied=true`.

| Case | Original Arial line count | Replacement before fit | Result |
|---|---:|---:|---|
| DejaVu Sans Mono, starting width 292 px | 8 | 10, including a line containing only “I” | Expanded to 338.72 px; 8 lines; 0 single-letter lines |
| Noto Sans Display ExtraCondensed, starting width 520 px | 4 | 3 | Narrowed to 416 px; 4 lines; 0 single-letter lines |

Both adjustments were reported (`fontWrapFitCount = 2`). A frame-by-frame probe embedded in the regression fixture observed both `expanded` and `narrowed` tasks entering the live `resizing` agent stage. The gesture clock starts only after the assigned worker reaches the text object; the selection frame, side-handle target and horizontal resize cursor then animate over 560 ms. After `destroy()`, `fontWrapFitCount` returned to zero, temporary CSSOM rules and marker attributes were removed, and the authored inline styles remained unchanged. No page or console errors occurred.

Fixture and captures: `tests/font-wrap-regression.html`, `tests/font-wrap-regression.png` (completed fit) and `tests/agent-editing-preview-v5.5.0.png` (live EXPAND gesture), plus `tests/smoke-desktop-preview.png` and `tests/smoke-mobile-preview.png`. The exact local-font metrics require DejaVu Sans Mono and Noto Sans Display ExtraCondensed to be installed.

### Visual refinement
- Default particle `glowIntensity`: 0.18 (configurable 0.04–0.45).
- Halo radius/falloff and caret/media scan-line shadow blur reduced for crisp particle cores and quieter alignment chrome.

### Scope and limitations
- Width fitting applies to horizontal text blocks with at least two lines. Vertical/sideways writing modes are left untouched.
- Width candidates stay within the parent content width, with up to 20% expansion and 22% contraction. If no candidate improves the original line layout enough, the authored width is preserved.
- Browser coverage in this report is Chromium 144; other browser engines have not been exhaustively tested.
- Frame-cost values are fixture-specific observations, not guarantees for arbitrary sites/devices.

---

## v5.6.0 — Text-Color Review & Long-Page Smoke

Date: 2026-11-30
Browser: Chromium 144, headless, `about:blank` fixture injection (the environment blocks direct file/localhost navigation).

### Static validation
- `node --check js/swarm-rebuild.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (12 invariant groups).
- Source contains no `prefers-reduced-motion` integration.

### Runtime regression matrix
| Viewport | Long-page smoke | Text-color fixture | Page errors | Console errors |
|---|---:|---:|---:|---:|
| Desktop 1440 × 900 | 47/47 | 15/15 | 0 | 0 |
| Mobile 390 × 844 | 47/47 | 15/15 | 0 | 0 |

The long-page smoke verifies perceptual task metadata, hierarchical supervisors, progressive typing frontier, visible text selection and palette stages, initial reveal without a second refresh, DOM identity and scroll preservation, long-page band reuse, off-window dynamic DOM, exact worker/mote coordinate transfer at the ambient handoff, nested scrolling, pause/resume/destroy and temporary color-rule cleanup.

The dedicated color fixture verifies the API/version, agent selection and preview stages, palette options, completion decisions for all 7 text tasks, contrast metrics, an actual improvement on the low-contrast headline, emitted decision events, no MutationObserver-triggered refresh, removal of the temporary color stylesheet/marker and exact restoration of the authored color on `destroy()`. In the fixture, the headline changed from `rgb(200, 193, 182)` to the existing site accent `rgb(155, 61, 50)`; the selected color was scored against the page surface.

A frame-observed interaction capture shows the selected text highlight, candidate swatches, active agent cursor and APPLY COLOR stage. Each viewport therefore passes 62 assertions (47 long-page + 15 color-review), for 124 runtime assertions across desktop and mobile. Separate font-wrap and particle handoff regression fixtures remain in the package from v5.5/v5.4. This report does not claim exhaustive cross-browser coverage.

### Scope / limitations
- Color choice is a deterministic heuristic, not machine-learned brand judgment. It uses the current text surface, page palette reuse, contrast and semantic role; the original color remains an option and may be preserved.
- The preview is rendered on the reconstruction canvas; the committed color is a scoped stylesheet override on the live DOM. It is reversible via `destroy()`.
- Links and interactive controls are not broadly recolored.
- Chromium fixture results are not a guarantee for every site, browser engine, GPU or device.

---

## v5.7.0 — White-First Semantic Phrase-Color Regression

### Browser environment

- Chromium 144, headless.
- Desktop: 1440 × 900, device scale factor 1.
- Mobile: 390 × 844, device scale factor 2.
- Fixture executed through an isolated document with the packaged engine source inlined. This avoids local-file/localhost navigation restrictions in the test container.

### Semantic phrase-color regression

| Assertion | Desktop | Mobile |
|---|---:|---:|
| Runtime API exists | PASS | PASS |
| Engine version is 5.7.0 | PASS | PASS |
| White-first semantic-only policy | PASS | PASS |
| Authored `structure` phrase discovered | PASS | PASS |
| Only `structure` selected in the hero heading | PASS | PASS |
| Readable authored accent is preserved | PASS | PASS |
| Plain paragraph receives no color review | PASS | PASS |
| Same-color bold `clarity` is not selected | PASS | PASS |
| Two separate emphasis phrases are reviewed independently | PASS | PASS |
| Low-contrast authored accents are improved | PASS | PASS |
| Phrase spanning nested text nodes is grouped once | PASS | PASS |
| Explicit white phrase is selected | PASS | PASS |
| Explicit-marker metadata is exposed | PASS | PASS |
| Explicit white phrase chooses a non-white accent | PASS | PASS |
| Engine completes all discovered tasks | PASS | PASS |
| Exactly five phrase-level highlights are committed | PASS | PASS |
| Highlight ranges contain only intended phrases | PASS | PASS |
| Explicit phrase parent remains white | PASS | PASS |
| No broad parent color marker is added | PASS | PASS |
| Default text parent remains white | PASS | PASS |
| Original author accent remains intact | PASS | PASS |
| `destroy()` clears engine highlights | PASS | PASS |
| `destroy()` removes review stylesheet | PASS | PASS |

**Result: 23/23 assertions per viewport; 46/46 total.** No page errors or console errors were recorded.

The fixture checks five exact phrase ranges: `structure`, `precision`, `care`, `deliberate contrast`, and `important phrase`. The surrounding text and the plain paragraph remain white. `clarity` is bold but same-colored and is correctly excluded. It also verifies that a readable authored accent is preserved, a low-contrast accent is improved, and an explicitly marked white phrase prefers the site accent.

### Sample homepage integration probe

The packaged sample homepage was loaded with its stylesheet and engine in Chromium 144. The engine indexed 56 tasks and discovered exactly one phrase-color target in the hero heading: `structure.`. Body copy and same-colored text remained outside the color-review queue. The authored warm accent was preserved at 7.87:1 contrast. Remote Google Fonts were omitted from this isolated probe, so font-network delivery was not part of this result. `tests/homepage-agent-preview.png` captures the editor overlay while that phrase is selected.

### Node source invariants

`node tests/engine-invariants.test.cjs` checks the version, white-first default, phrase target detection, explicit accent preference, exact-range CSS Custom Highlight use, no broad parent recolor marker, reversibility and absence of `prefers-reduced-motion` integration.

### Visual references

- `tests/semantic-color-review-preview.png` — active phrase selection and palette preview.
- `tests/homepage-agent-preview.png` — sample homepage, with `structure` as the only hero accent target.
- `tests/desktop-white-first-regression.png` / `tests/mobile-white-first-regression.png` — final author DOM after engine cleanup.

### Scope and limitations

These results cover the supplied fixtures on Chromium 144. They are not a cross-browser certification or a guarantee for arbitrary websites. Live phrase-color commits require CSS Custom Highlight API support. Canvas typography is not pixel-identical to native DOM painting for every complex script or font feature. The separate font-wrap fixture is included for manual/target-environment verification; the v5.7-specific runtime pass counts above apply to the semantic phrase-color fixture.

---

## v5.8.0 — Viewport-First Top/Bottom Startup & Word-Like Typing

Date: 2026-11-30  
Runtime: Chromium 144, Playwright-controlled; each viewport scenario run in a fresh browser process.

### Desktop — 1280 × 800, initial top

- Browser scroll position before engine boot: Y=0.
- Initial viewport target count: 17 tasks.
- At first-view handoff: 17 completed, 39 pending and masked.
- `livePageExposed=true`; the top region was reconstructed before the rest of the page was exposed.
- `refreshCount=0` during initial build.
- After scrolling to the bottom: `refreshCount=1`; bottom-band tasks were assigned while top tasks retained their state.
- All 17 initially completed tasks remained done when revisited.
- Average frame cost in the sampled run: 1.87 ms initial.
- No page errors or console errors.

### Desktop — 1280 × 800, initial bottom

- Browser scroll position before engine boot: Y=1734 (maximum scroll).
- Initial viewport target count: 21 tasks.
- At the first-view handoff sample: 22 completed, 34 pending and masked, 0 active.
- `livePageExposed=true`; the visible bottom region was reconstructed before the rest of the page was exposed.
- `refreshCount=0` during initial build.
- After scrolling to the top: `refreshCount=1`; top-band tasks were assigned while bottom tasks retained their state.
- After returning to the bottom: `refreshCount` remained 1; all 22 initially completed tasks remained done.
- Average frame cost in the sampled run: 3.48 ms at initial bottom, 2.12 ms after scrolling to top, 2.04 ms after returning to bottom.
- No page errors or console errors.

### Mobile — 390 × 844, DPR 2, initial top

- Initial viewport target count: 19 tasks.
- At the first-view handoff sample: 19 completed, 36 pending and masked.
- `refreshCount=0` during initial build.
- After scrolling to the bottom: `refreshCount=1`; bottom-band tasks were assigned while previous task states were preserved.
- All 19 initially completed tasks remained done when revisited.
- Average frame cost in the sampled run: 2.14 ms initial, 1.64 ms after scrolling to bottom.
- No page errors or console errors.

### Mobile — 390 × 844, DPR 2, initial bottom

- Browser scroll position before engine boot: Y=1528 (maximum scroll).
- Initial viewport target count: 26 tasks.
- At the first-view handoff sample: 27 completed, 28 pending and masked.
- `refreshCount=0` during initial build.
- After scrolling to the top: `refreshCount=1`; top-band tasks were assigned while bottom tasks retained their state.
- Returning to the bottom retained all initially completed tasks.
- Average frame cost in the sampled run: 1.73 ms initial, 2.81 ms after scrolling to top, 2.72 ms after returning to bottom.
- No page errors or console errors.

### Word-like typing and delayed formatting

- At the early sample, 4 active text tasks were observed; all 4 had the caret frontier ahead of the visible glyph frontier.
- Example long paragraph: caret advanced to index 68 while visible glyph frontier remained at index 5, demonstrating the initial lead phase.
- Two short text tasks carried bounded typo/backspace/correction scripts in the sampled fixture.
- After the delayed formatting pass: 4 formatting runs queued, 4 applied, 0 pending. Bold/italic/decoration are not applied during the initial white/upright typing pass.
- No page or console errors.

### Static checks

- `node --check js/swarm-rebuild.js`: pass.
- `node tests/engine-invariants.test.cjs`: pass.
- `python -m py_compile tests/run-playwright-regressions.py`: pass.
- All five Playwright scenarios passed individually: `desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom`, `typing`.

### Interpretation and limits

Frame costs are measured within the included fixture and are not a performance guarantee for arbitrary third-party pages. Tests use the included static site with remote web fonts removed where the Playwright harness injects CSS inline. Validate on the target GitHub Pages site and browsers before treating the release as production-certified. Closed shadow roots, cross-origin iframe content and internal canvas/WebGL drawing commands remain outside the engine's inspectable DOM surface.

---

## v5.9.0 — Viewport Frontier, Inline Caret & WAAPI Handoff

Browser: Chromium 144 (headless). Test scope: the release package itself, a dedicated typing fixture, and four viewport restoration/scroll cases. The four viewport cases were run independently from the packaged Playwright runner.

### Viewport-first reconstruction

| Case | Initial viewport tasks | Initially completed | Offscreen tasks masked | Done tasks retained after scroll-back | Graph refreshes while scrolling |
|---|---:|---:|---:|---:|---:|
| Desktop top-first | 17 | 17 | 39 | 17/17 | 0 |
| Desktop bottom-first | 21 | 22 | 34 | 22/22 | 0 |
| Mobile top-first | 19 | 19 | 36 | 19/19 | 0 |
| Mobile bottom-first | 26 | 27 | 28 | 27/27 | 0 |

The packaged runner was executed separately for all four cases (`--case desktop-top`, `desktop-bottom`, `mobile-top`, and `mobile-bottom`) and each returned `passed: 1`, `errors: []`. The packaged typing suite also returned `passed: 1`, `errors: []`.

Assertions verified in each case:

- Correct top/bottom restored scroll position before the engine snapshots the page.
- The first worker assignments belong to the currently visible region.
- Offscreen tasks remain pending and masked.
- Scrolling to the other end assigns new visible tasks without rebuilding the task graph.
- Returning to the first region preserves all initially completed tasks.
- The original DOM root identity remains stable; no page/DOM replacement occurs.
- No page errors or console errors.

### Word-like inline typing

- Caret is inline, 2px wide, and 1.2em high.
- During typing it remains at opacity 1 and does not blink.
- At 462ms idle it remains solid; after the 500ms idle gate it enters the hard blink state.
- Blink cycle: 1060ms; opacity is 0 after the 530ms off half and returns to 1 on the next 530ms half; CSS uses `steps(1, end)`.
- Key delays are within 35–95ms; space pauses within 80–140ms; punctuation pauses within 250–450ms.
- One typo is inserted, held for 180ms, removed with Backspace, and corrected.
- Formatting runs commit after typing and the idle blink hold.
- No page errors or console errors.

### Handoff / stutter regression

- Per-layer handoff uses Web Animations API; no inline opacity/transition styles are written to the live page.
- Engine-owned `data-everiste-swarm-*` markers are filtered from content mutation observation.
- `refreshCount` remains zero during ordinary scrolling in all four viewport cases.

### Limitations

This report validates the bundled page and regression fixtures in Chromium 144. It does not claim pixel-perfect reconstruction for every third-party site or browser. Closed shadow roots, cross-origin iframe internals, and protected canvas/video frames have the browser-access limitations listed in ENGINE NOTES.

---

## v5.9.1 — Sequential DOM Typing, Hyperlink Action & Repeated Frames

Browser: system Chromium. No page errors or console errors were observed in the cases below.

### Typing and caret

- PASS — caret renders as `display:inline` with a 2px left border; it remains solid during key actions.
- PASS — text node content grows after each committed typing interval; it does not begin as a complete line hidden by a CSS paint mask.
- PASS — measured caret edge remains within 2.5px of the preceding visible glyph in the typing fixture.
- PASS — the 500ms idle gate and 1060ms blink cycle (530ms on / 530ms off) remain intact.
- PASS — key, space and punctuation timing bounds remain inside their configured ranges.
- PASS — typo insertion, 180ms hold, Backspace and correction remain intact.
- PASS — formatting review completes after typing.

### Hyperlink and repeated-frame fixture

- PASS — two semantic hyperlinks nested in paragraph text are detected.
- PASS — the link-tool stage is exposed through diagnostics and rendered through select / insert / paste / apply phases.
- PASS — three repeated sibling panels create one master and two copies.
- PASS — no browser page errors or console errors.

### Viewport-first reconstruction

| Case | Initial viewport tasks | Initially completed | Offscreen masked | Retained after scroll-back | Graph refreshes |
|---|---:|---:|---:|---:|---:|
| Desktop 1280×800, top-first | 17 | 17 | 39 | 17/17 | 0 |
| Mobile 390×844, top-first | 19 | 19 | 36 | 19/19 | 0 |

Both cases retained the original DOM root identity and reported no browser errors. Desktop-bottom and mobile-bottom were not rerun for v5.9.1; those cases passed in the v5.9.0 baseline.

### Artifacts

- `tests/runtime-results-v5.9.1-typing.json`
- `tests/runtime-results-v5.9.1-features.json`
- `tests/runtime-results-v5.9.1-desktop-top.json`
- `tests/runtime-results-v5.9.1-mobile-top.json`

### Scope note

These are regression checks against the bundled demo and fixtures using Chromium, not a guarantee of pixel-perfect behavior on every third-party site or browser. See `ENGINE-NOTES-v5.9.1.md` for the implementation boundaries.
