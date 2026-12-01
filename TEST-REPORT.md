# Dot Swarm Engine — Consolidated Test Report (v3.4.1 – v6.1.1)

Historical verification from `v3.4.1` through `v5.9.1`, the selected v5.8 maintenance line and the current v6.1.1 DOM-native release.

> **Lineage note:** The historical v5.9.0–v5.9.1 reports describe an earlier experimental branch. The v5.8.8–v5.8.9 maintenance line is retained as an archive. The selected package is now v6.1.1; the v6.0.3 record is retained and the newest verification is appended below.

## Historical Release Verification Summary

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


---

# Historical v5.8 Maintenance Branch — Archived Package Verification

## v5.8.8 — baseline package

The v5.8.8 package passed JavaScript syntax and invariant checks, plus individually-run Chromium typing, Structure, desktop top/bottom and mobile top/bottom scenarios. Tests retained source-size locking at 104.5px, 66px, 18px, 14px and 6px; 0px maximum anchor error; no detached carets; 5/5 formatting actions; one hyperlink; and no browser errors. The viewport fixtures preserved their initial scroll position and completed-task state while keeping offscreen pending layers masked. These results are retained as the selected v5.8 maintenance baseline; the current selected package and current verification are documented in the v6.0.3 section below.

## v5.8.9 — direct handoff, on-demand ruler and performance tuning

**Environment:** system Chromium, 1280×800 desktop and 390×844 mobile viewports. Each Playwright scenario was run in its own fresh Chromium process. Node invariants and Python syntax checks were run separately. Browser page-error and console-error arrays were empty in every reported scenario.

### Static verification

- PASS — `node --check js/everisteNoir-engine.js`.
- PASS — `node tests/engine-invariants.test.cjs` (all source-of-truth, viewport, typing, caret, Structure, dots, guide-registry, scheduler-allocation, direct-handoff and compatibility invariants).
- PASS — `python -m py_compile tests/run-playwright-regressions.py`.
- PASS — `python tests/run-playwright-regressions.py --only source-elements`.
- PASS — English-only project source/documentation check.
- PASS — package ZIP integrity check after archive creation.

### Viewport-first matrix

| Scenario | Initial viewport tasks | Initially completed | Offscreen pending/masked | Initial done retained after scroll-back | Refreshes | Sampled average frame |
|---|---:|---:|---:|---:|---:|---:|
| Desktop 1280×800, top-first | 17 | 17 | 39 | 17/17 | 1 | 3.53 ms |
| Desktop 1280×800, bottom-first (Y=1734) | 21 | 22 | 34 | 22/22 | 1 | 4.42 ms |
| Mobile 390×844, top-first | 19 | 19 | 36 | 19/19 | 1 | 2.67 ms |
| Mobile 390×844, bottom-first (Y=1528) | 27 | 27 | 28 | 27/27 | 1 | 3.99 ms |

All four scenarios passed independently. Each retained the requested/restored initial scroll position before boot, built the visible frontier first, kept unfinished offscreen tasks masked, performed one incremental viewport refresh when scrolling, and retained all initially completed tasks when returning. The desktop worker pool was 6 base / 8 max; mobile was 4 / 5. No page or console errors were recorded.

### Typography, formatting and hyperlink regression

- PASS — five text tasks captured source layout anchors; maximum anchor error was 0px.
- PASS — five inline carets were detected; zero detached carets.
- PASS — the source font size was used from the first glyph: 104.5px, 66px, 18px, 14px and 6px samples matched the source exactly. The 6px micro-label remained 6px; no entry-size enlargement or post-typing zoom occurred.
- PASS — all five queued format runs were applied.
- PASS — one semantic hyperlink was detected and its link-tool task was queued.
- PASS — one typo/correction task was present in the fixture.
- PASS — all sampled typing profiles remained at `2.5`; increasing general build/agent speed did not speed up typing.
- PASS — one named Structure heading and one semantic heading were detected; ordinary prose was not misclassified as a heading.
- No page or console errors.

### Direct source-DOM handoff and ruler lifecycle

The dedicated `handoff-ruler` fixture passed:

- During construction, `rulerVisible=true`, `rulerProgress=1` and one guide task was active/recent.
- Initial viewport event reported `handoffMode='direct-source-dom'` and `morphTransitionCount=0`.
- The original root node identity remained unchanged; root opacity was `1`, visibility was `visible`, and its transition duration was `0s`.
- After the first viewport completed, the ruler retracted to `rulerVisible=false` and `rulerProgress=0` while four offscreen tasks were still pending; it did not wait for the whole document or engine destruction to disappear. The test then scrolled to the remaining frontier and verified final handoff.
- After final handoff, `finished=true`, `revealing=false`, `revealDuration=0`, `renderMode='ambient-source-dom'`, `rulerVisible=false`, and `morphTransitionCount=0`.
- No page or console errors.

### Paired build-time sample

A single paired Chromium measurement used the same 1280×800 sample page, same initial viewport and the same 17 initially visible tasks. Time was measured from immediately before engine injection until `metrics.livePageExposed` became true.

| Version | First viewport completion | Average sampled frame cost | Initial worker pool | Build speed / agent speed |
|---|---:|---:|---:|---:|
| v5.8.8 | 9.77 s | 3.92 ms | 6 base / 10 max | 1.75 / 1.88 |
| v5.8.9 | 9.19 s | 3.85 ms | 6 base / 8 max | 2.3 / 2.4 |

The observed sample was approximately 6.0% faster with average frame cost essentially unchanged. This is one paired sample, not a statistically robust benchmark or a guarantee for arbitrary pages. Run a multi-sample benchmark on the target GitHub Pages branch before making broader performance claims.

### Interpretation and limitations

The v5.8.9 fixture suite confirmed that its final handoff did not crossfade, but it did not establish that the build itself was rendered by the original DOM; the selected v5.8.9 runtime still retained a hidden-shell/canvas-copy path. The v6.0.3 source-DOM tests below supersede that architecture. This historical fixture suite does not certify behavior on the live `draft` branch: that branch could not be fetched during this session, and this package has not been committed or deployed. Third-party pages may have different DOM complexity, font-loading behavior, nested scroll containers, overlays or protected media. Validate against the actual target page before merging.



---

# v6.0.3 Release Verification — Historical Record

## Test environment and scope

- Browser: system Chromium launched through Playwright in isolated processes.
- Viewports: desktop 1280×800 and compact 390×844; ruler fixture 1100×820.
- Test surfaces: included sample site plus focused source-DOM, typing, semantic-structure and ruler fixtures.
- Each browser scenario was executed as its own process to avoid shared canvas/compositor state between runs.
- These are local fixtures, not a test of the inaccessible GitHub `draft` branch or every possible external website.

## Static verification

- PASS — `node --check js/everisteNoir-engine.js`.
- PASS — `node tests/engine-invariants.test.cjs`.
- PASS — `python -m py_compile tests/run-playwright-regressions.py`.
- PASS — `python tests/run-playwright-regressions.py --only source-elements`.
- PASS — package source and documentation English-only check.
- PASS — archive integrity and SHA-256 verification.

## Source-DOM identity and no-copy regression

The focused source-DOM fixture captures the actual root, heading, original `Text` node and source `img` object before engine injection, then compares them during construction and after reveal.

- PASS — root, heading, original text node and image object identities remain unchanged.
- PASS — source text content and image count are unchanged; no glyph clone or page-content clone appears in the shadow overlay.
- PASS — root and heading geometry deltas are `[0, 0]` CSS pixels.
- PASS — the same source text Range preserves the authored heading and paragraph colors.
- PASS — the CSS Highlight computed text shadow equals the original paragraph text shadow.
- PASS — root stays visible at opacity `1` with zero opacity transition.
- PASS — runtime is `source-dom-in-place`; `copyRenderCount=0`, `sourceCanvasContentPaintCount=0`, `finishSnapshotValid=false` and `morphTransitionCount=0`.
- PASS — no browser page errors or console errors.

The canvas remains present for agents, trails, rulers and tool marks only. The DOM-native render branch returns before the legacy page-content canvas painters.

## Native non-text element reveal

- PASS — the original frame element is clipped in place at progress `0.24`; its bounding-box delta is `[0, 0, 0, 0]` pixels.
- PASS — the original image element is clipped in place at progress `0.21`; its bounding-box delta is `[0, 0, 0, 0]` pixels and image count remains `1`.
- PASS — the authored-clipped shape is revealed in place at progress `0.09` using `mask-image`; the source `clip-path` polygon remains exact.
- PASS — all three operations report `sourceCanvasContentPaintCount=0` and `copyRenderCount=0`; no browser errors.

## Viewport-first desktop/mobile matrix

| Scenario | Restored initial scroll | Initial viewport tasks | Completed/retained | Offscreen pending and masked | Refreshes | Average sampled frame |
|---|---:|---:|---:|---:|---:|---:|
| Desktop 1280×800, top-first | 0 | 17 | 17/17 | 42 | 1 | 1.14 ms |
| Desktop 1280×800, bottom-first | 1734 | 22 | 23/23 | 36 | 1 | 1.23 ms |
| Mobile 390×844, top-first | 0 | 19 | 19/19 | 39 | 1 | 0.99 ms |
| Mobile 390×844, bottom-first | 1528 | 29 | 29/29 | 29 | 1 | 0.96 ms |

All four cases passed independently. The browser-restored scroll position was retained before boot; only the visible frontier was completed; offscreen unfinished tasks remained masked; completed task IDs persisted after scrolling away and back; one incremental viewport refresh was recorded. Desktop worker configuration was 6 base / 8 maximum; compact configuration was 4 / 5. No page or console errors were recorded.

## Typing, source typography, semantics and hyperlink regression

- PASS — 5/5 active text tasks use original DOM Range reveal; 5/5 caret markers remain connected.
- PASS — 0 cloned glyph nodes; original text node content remains unchanged.
- PASS — source font sizes at 104.5px, 66px, 18px, 14px and 6px match their measured source size from the first visible grapheme; max measured anchor error is 0px.
- PASS — 5/5 queued formatting runs apply after typing.
- PASS — one semantic hyperlink task is queued and its link-tool sequence is retained.
- PASS — typo insertion/hold/Backspace/correction fixture remains active.
- PASS — source text color, text fill, decoration color and text shadow are preserved; no parent-wide phrase recoloring is introduced.
- PASS — the semantic Structure heading is recognized; ordinary paragraph text remains non-heading.
- PASS — no page or console errors.

Typing cadence remains separately configured at `2.5`; build and agent speed multipliers do not alter character-level typing timing.

## On-demand ruler lifecycle and layout-read budget

- PASS — the ruler becomes visible for a real measuring/alignment task and aligns to the measured source shell top/left edges.
- PASS — horizontal/vertical scale segments remain bounded (up to 176px / 140px in the desktop fixture); `projectionSegments=0`; no long crosshair projections are drawn.
- PASS — after the snap history expires, the ruler retracts to `rulerVisible=false` and `rulerProgress=0` while six offscreen tasks remain pending.
- PASS — scrolling to the remaining frontier does not replace the source root or activate a page-copy renderer.
- PASS — `rulerShellMeasureCount` remains exactly `1` through the active ruler, retraction and subsequent scroll in the static fixture.
- PASS — selection, hyperlink and ruler render paths use cached geometry; no `getBoundingClientRect()` call remains in the corresponding per-frame routines.

## Render-loop optimizations

- Reuse worker/editor and team-coordination scratch collections instead of allocating new arrays/maps in the repeated paint path.
- Iterate bounded worker trails without `slice()` allocation.
- Keep recent guide state bounded (36 registry entries, maximum four rendered records).
- Cache caret, text-selection, hyperlink-target and shell-edge geometry at scan/refresh/resize/font invalidation; do not force layout during ordinary frame rendering.
- Agent/task labels are disabled by default, while their opt-in configuration remains available.

## Performance measurements

The viewport matrix above records average sampled frame costs between **0.96ms and 1.23ms** on the included test surfaces. These numbers are fixture-level observations from individual runs, not a general guarantee or a direct apples-to-apples benchmark against v5.8.9 on the target site. Real-world performance depends on the page's DOM size, CSS effects, media decoding, fonts, nested scroll containers and browser/GPU. Use the exposed `averageFrameMs` and `lastFrameCostMs` metrics on the target deployment before further concurrency tuning.

## Release acceptance and limitations

The v6.0.3 release record documents focused tests for same-node source reveal, text styling, no canvas page painting, viewport retention, task editing, ruler retraction and hot-path geometry caching. The package does **not** certify the user's current GitHub `draft` branch: that branch was not fetched or modified in this session. It has not been committed or deployed. CSS Custom Highlight support is required for the native text Range reveal; unsupported browsers must retain the original visible DOM rather than silently switch to a cloned page renderer. Closed shadow roots, cross-origin iframe internals and protected canvas/WebGL drawing commands remain outside normal page-script inspection.


---

# Current Package Verification — v6.0.4 DOM-Native In-Place Reveal and Viewport-Edge Ruler

## Test environment and scope

- Browser: system Chromium launched through isolated Playwright processes.
- Viewports: desktop 1280×800, mobile 390×844, source-element fixture 1180×820, ruler fixture 1100×820.
- Scenarios: source-DOM identity, authored clipping, direct source frame/media reveal, native typing, desktop top/bottom, mobile top/bottom, semantic Structure recognition and on-demand ruler.
- Each browser scenario was run independently. The combined multi-scenario invocation timed out after desktop-top; the remaining cases were rerun in fresh processes and passed individually.
- These deterministic fixtures do not certify the inaccessible GitHub `draft` branch or every third-party website.

## Static verification

- PASS — `node --check js/everisteNoir-engine.js`.
- PASS — `node tests/engine-invariants.test.cjs` (all source-DOM, masking, ruler, scheduler, typography and no-reduced-motion invariants).
- PASS — `python -m py_compile tests/run-playwright-regressions.py`.
- PASS — package source and documentation English-only check.

## Original DOM identity and in-place surface reveal

- PASS — original root, heading, source text node, source frame, source image and authored-clipped source element retain object identity during construction.
- PASS — root/heading/frame/image geometry remains unchanged; frame and image mid-build tests report `[0,0,0,0]` CSS-pixel box deltas.
- PASS — the active source frame is progressively revealed by `clip-path: inset(...)` on that same original frame. Captured progress: `0.24`; computed clip: `inset(37.787% round 13px)`.
- PASS — the active source image is progressively revealed by `clip-path: inset(...)` on the same original `img`. Captured progress: `0.23`; computed clip: `inset(0px 0px 77.3779% round 8px)`; `document.images` remains `1`.
- PASS — an authored polygon `clip-path` remains unchanged while an independent engine-owned `mask-image` is composed with it. The element stays visible and its mask remains viewport-gated.
- PASS — explicit `data-cs="shape"` is authoritative; the same source element is not duplicated as a competing inferred frame task.
- PASS — when a source-owned mask cannot be safely composed, the source element remains visible rather than being hidden and then appearing as a completed block. A dedicated fixture element owns both `clip-path` and `mask-image`; both computed values and the same node are preserved while its task remains pending with `source-visible-fallback`.
- PASS — root stays visible at opacity `1`, with zero opacity transition; source element boxes do not grow/reflow to fit a separate page layout.
- PASS — CSS Custom Highlight Ranges reveal the original text nodes. Source text content is unchanged; source color, text fill, decoration and text shadow are retained; caret nodes remain connected to the source task.
- PASS — no cloned glyph or page tree appears in the overlay; canvas count is one effects/tool canvas only.
- PASS — `copyRenderCount=0`, `sourceCanvasContentPaintCount=0`, `finishSnapshotValid=false`, `morphTransitionCount=0`, `handoffMode='source-dom-in-place'`.
- PASS — source images are not duplicated/re-decoded by the DOM-native path; no browser/console errors.

## Typing, typography and semantic tasks

- PASS — 5/5 active text tasks use source-DOM Range reveal and 5/5 caret markers remain connected during typing.
- PASS — zero cloned glyph nodes; original text node content stays unchanged.
- PASS — source font sizes, colors, text shadow and decorations remain anchored to the measured DOM; typing is independent from agent/build speed.
- PASS — 5/5 queued formatting runs commit after typing; one semantic hyperlink task retains its link-tool sequence.
- PASS — typo/Backspace/correction state machine remains active.
- PASS — semantic and named Structure headings are recognized; ordinary paragraph copy is not promoted to a heading.
- PASS — no browser page or console errors.

## Viewport-first desktop/mobile matrix

| Scenario | Restored initial scroll | Initial viewport tasks | Completed/retained | Offscreen pending | Refreshes | Average sampled frame |
|---|---:|---:|---:|---:|---:|---:|
| Desktop 1280×800, top-first | 0 | 17 | 17/17 | 42 | 1 | 1.83 ms |
| Desktop 1280×800, bottom-first | 1734 | 22 | 23/23 | 36 | 1 | 1.68 ms |
| Mobile 390×844, top-first | 0 | 19 | 19/19 | 39 | 1 | 1.67 ms |
| Mobile 390×844, bottom-first | 1528 | 29 | 29/29 | 29 | 1 | 1.63 ms |

All four cases passed when run independently. Restored scroll position was retained; the visible frontier completed first; offscreen unfinished tasks remained pending/masked; and completed tasks stayed complete after scroll. Worker pool: 6 base / 8 max desktop and 4 base / 5 max mobile.

## Viewport-edge ruler lifecycle

- PASS — `rulerMode='viewport-edge-scales'`; the top scale spans 1100 CSS px and is 23 px high; the left scale spans 820 CSS px and is 23 px wide.
- PASS — both scales slide inward from outside the top/left viewport edges only while active measuring/alignment work requests them.
- PASS — coordinate ticks and labels are drawn on the edge scales; `fullViewportEdges=true` and `projectionSegments=0`; no long crosshair or worker-to-handle leader crosses the page.
- PASS — after the last snap/request tail expires, `rulerVisible=false` and `rulerProgress=0` while four offscreen tasks remain pending.
- PASS — scrolling to remaining work makes the ruler visible again without changing source-root identity or invoking a page-copy renderer.
- PASS — `rulerShellMeasureCount=0`; the hot ruler path reads cached viewport/source anchors and does not measure the source shell.

## Performance interpretation

The latest v6.0.4 viewport fixture reruns measured average sampled frame costs between **1.63 ms and 1.83 ms** in these individual runs. These are fixture-level observations, not broad guarantees or a multi-sample benchmark of the user's live website. Actual frame cost depends on target DOM size, CSS filters, fonts, media decoding, nested scroll containers, browser and GPU. Do not reduce geometry accuracy, skip dependencies or reveal offscreen work early to improve benchmark numbers.

## Release acceptance and limitations

v6.0.4 passes the isolated Chromium scenarios for same-node source-element reveal, authored clip/mask composition, authored clip-plus-mask visible fallback, source text Range reveal, no canvas page painting, native typing, formatting/hyperlink, Structure recognition, desktop/mobile viewport retention and ruler retraction/re-entry. CSS Custom Highlight is required for native text Range reveal; when unavailable, source text must remain visible rather than falling back to a canvas text replica. Closed Shadow DOM, cross-origin iframe internals and protected Canvas/WebGL content remain outside ordinary page-script inspection.

The GitHub `draft` branch was not fetched or modified in this session. This archive certifies only the local package and its included fixtures; it has not been committed or deployed.


---

# Current Package Verification — v6.0.5 DOM-Native Repeated-Frame Copy Tool

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (12 invariant groups).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- The selected renderer still contains no `prefers-reduced-motion` handling, page snapshot/copy handoff or canvas page-content painter.

## New repeated-frame copy-tool regression

Chromium fixture: 960 × 900, two sibling `.copy-card` frame elements.

- The second frame was associated with `copy-master` (`duplicateIndex = 1`) and entered `duplicate-drag` at task progress 0.21.
- The target remained source-masked at `inset(50% round 10px)` until the wireframe reached its measured target slot.
- The original master and target DOM node identities remained unchanged. Both measured bounding boxes had a maximum delta of **0 px**.
- Target text and image count remained unchanged; no page-content nodes were present in the overlay shadow root.
- `copyToolPaintCount = 24` during the captured drag; it reached 113 by the native commit sample.
- `copyRenderCount = 0`, `sourceCanvasContentPaintCount = 0`, `morphTransitionCount = 0`; page and console errors: 0.
- The original target element reached `done` and became visible in its original slot.

The fixture verifies the visual copy gesture only. It does not copy a DOM node, duplicate image bytes, synthesize page text or alter source layout geometry.

## Regression matrix

| Scenario | Result | Recorded details | Browser errors |
|---|---|---|---:|
| Source DOM identity / style | PASS | Root, heading, text node, frame, image and clipped elements retained; original content/geometry unchanged | 0 |
| Source element reveal | PASS | Frame and image reveal in place; authored clip preserved with independent mask; mask-owned fallback remains visible | 0 |
| Word-like native typing | PASS | 5 active text tasks / 5 source carets; 0 cloned glyph nodes; 6/6 formatting passes; 1 hyperlink task | 0 |
| Native typography sequence | PASS | Site default → visible plain/bold/italic selection → authored Georgia / 700 bold / italic; 5/5 runs | 0 |
| Repeated-frame copy tool | PASS | Master → copy association; active drag; source target masked before commit; 0 px geometry delta; no page painting | 0 |
| Desktop top-first | PASS | 1280 × 800; 17/17 initial viewport tasks retained; average sampled frame 1.50 ms | 0 |
| Desktop bottom-first | PASS | 1280 × 800; restored `scrollY=1734`; 23/23 initial tasks retained; average sampled frame 1.51 ms | 0 |
| Mobile top-first | PASS | 390 × 844; 19/19 initial viewport tasks retained; average sampled frame 1.44 ms | 0 |
| Mobile bottom-first | PASS | 390 × 844; restored `scrollY=1528`; 29/29 initial viewport tasks retained; average sampled frame 1.32 ms | 0 |
| Structure recognition | PASS | Semantic heading, named heading and ordinary paragraph recognized | 0 |
| On-demand rulers | PASS | 1100 × 820 scale matches viewport edges; rulers retract and re-enter on scroll; shell measure count 0 | 0 |

Frame costs are local fixture measurements, not guarantees for arbitrary websites, browsers, GPUs or user devices. Tests were run in isolated Chromium scenarios; the live GitHub Pages branch was not fetched or tested.

## Release assessment

The v6.0.5 copy-tool gap is closed at the renderer and regression-fixture level. The destination remains a measured original DOM element and is revealed only after the empty transfer outline reaches it. The historical v6.0.4 source-DOM, native typing, ruler, viewport retention and clip/mask behavior remained passing in the rerun matrix above.


---

# Current Package Verification — v6.0.6 Site-Default Typing & Authored Typography

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (12 existing invariant groups plus a dedicated assertion for site-default typing and authored font/bold/italic application).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.

## Chromium typography sequence fixture

Environment: system Chromium, 1100 × 800 viewport, deterministic local fonts. The fixture contains one h1 with plain text, a `<strong>` segment and an `<em>` segment. `body` uses Arial; the h1 uses Georgia.

| Phase | Observed result |
|---|---|
| Character typing | Actual original DOM Range appears progressively; inline caret present; 1 visible glyph at first capture |
| Default face | H1, STRONG and EM owners all compute to Arial / 400 / normal while typing |
| Format selection | Visible native highlight selects `Plain text, ` while the owner remains Arial / 400 / normal |
| Typeface apply | H1 returns to Georgia |
| Bold apply | STRONG returns to weight 700 |
| Italic apply | EM returns to italic |
| Format coverage | 5/5 style runs applied |
| Cleanup | Selection highlight cleared; source DOM mode remains enabled; zero canvas text paints |
| Browser errors | 0 page errors / 0 console errors |

The scenario passed using the packaged Playwright runner: `python tests/run-playwright-regressions.py --only typography`. Selection sub-phases were observed for `Plain text, `, `bold text` and `italic text`; all three remained in the site-default font and regular/upright style until their format commit.

## Chromium word-like native typing regression

- 5 active native text tasks; 5 inline caret tasks and 5 caret DOM nodes.
- 0 cloned glyph nodes; 0 page-canvas text/content paints.
- Original source text remained unchanged.
- 6 format runs queued and 6/6 applied; 1 hyperlink task preserved.
- All text tasks reached `done`; all masks and carets were cleaned up.
- 0 page/console errors.

Command: `python tests/run-playwright-regressions.py --only typing` — PASS.

## Regression interpretation

An observed font-family/weight/style geometry change during the editor pass is expected, not a content mutation. v6.0.6 no longer restarts an active text task when its own typography transition triggers ResizeObserver. The engine still remeasures the original DOM Range rectangles so caret and ruler geometry can follow the new authored font. A genuine reflow caused by external page changes outside the temporary typography-owner set remains eligible for the normal reset/rebuild path.


---

# Current Package Verification — v6.0.7 DOM-Native Geometry Retention

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (13 assertions/groups, including source-DOM geometry-signature retention).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.

## Chromium regression matrix

All cases below were run in isolated system-Chromium sessions against the v6.0.7 package.

| Scenario | Result | Evidence | Browser errors |
|---|---|---|---:|
| Native typography | PASS | Arial site-default, weight 400, normal/upright while typing; plain/bold/italic selections visible before apply; final Georgia, 700 bold and italic restored; 5/5 format runs applied | 0 |
| Word-like native typing | PASS | 5 active source-DOM text tasks / 5 inline carets; 0 cloned glyph nodes; 6/6 format runs; 1 hyperlink task | 0 |
| Source DOM identity | PASS | Root, heading, text node, frame, image and clipped nodes retained; white typing highlight; default font/400/normal; no page canvas paint | 0 |
| Source element reveal | PASS | Frame and image reveal in place; 0 px geometry drift; authored clip preserved; source mask fallback remains visible | 0 |
| Repeated-frame copy tool | PASS | Master → duplicate drag → destination commit; 0 px geometry delta; original target and text unchanged; no page clone/render | 0 |
| Structure recognition | PASS | Semantic heading, named Structure heading and ordinary paragraph classified correctly | 0 |
| On-demand ruler | PASS | Top/left viewport-edge scales visible during measurement, retract after snap and re-enter on scroll | 0 |
| Desktop top-first | PASS | 1280 × 800; 17/17 initial completed tasks retained after scroll; average frame 1.87 ms | 0 |
| Desktop bottom-first | PASS | 1280 × 800; restored `scrollY=1734`; 23/23 retained; average frame 1.67 ms | 0 |
| Mobile top-first | PASS | 390 × 844; 19/19 retained; average frame 1.40 ms | 0 |
| Mobile bottom-first | PASS | 390 × 844; restored `scrollY=1528`; 29/29 retained; average frame 1.58 ms | 0 |

## Geometry retention fix

A regression surfaced during the editor-font change: the authored font altered a CSS Grid row's computed track size (for example, 320.672 px to 347.547 px). The old task signature included those resolved dimensions, so the section frame was incorrectly treated as a new task after scroll-triggered graph refresh.

v6.0.7 excludes resolved dimensions and computed grid tracks from source-DOM task identity. `measureTasks()` still captures new live geometry for source masks, Ranges, caret and ruler alignment, but it does not replay the already-completed source task for a pure geometry change. Genuine content/signature mutations still use the existing targeted reset path.

## Assessment

The typography sequence and the viewport lifecycle now coexist: the website's actual body font is used for the initial white/regular/upright typing pass; authored family/bold/italic styles are applied only after visible selection; and geometry changes resulting from that operation no longer cause previously completed page sections to rebuild when the visitor scrolls. All 11 isolated Chromium scenarios passed with zero page/console errors.

Frame-cost values are local fixture measurements only. The current branch of the user's live GitHub repository has not been fetched, changed, committed or deployed.


---

# Current Package Verification — v6.0.8 Root Typography & Hyperlink Lifecycle

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (14 invariant assertions/groups).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.

## Chromium regression matrix

All cases below were run in isolated Chromium processes against v6.0.8.

| Scenario | Result | Evidence | Errors |
|---|---|---|---:|
| Native typography | PASS | Body Arial / content root Trebuchet MS; H1, strong and em owners type in root font at 400/normal; visible plain/bold/italic selection; Georgia, bold 700 and italic restored after apply; 5/5 runs applied | 0 |
| Word-like native typing | PASS | 5 native text tasks / 5 inline carets; 0 cloned glyph nodes; 6/6 format runs applied; hyperlink `link-attached` confirmed; original `href` unchanged | 0 |
| Source DOM identity | PASS | Root, heading, text node, frame, image and clipped nodes retained; white typing highlight; source geometry unchanged during active sample; no canvas page-content paint | 0 |
| Source element reveal | PASS | Original frame and image revealed in place; 0 px geometry drift; authored clip preserved; image count unchanged | 0 |
| Repeated-frame copy tool | PASS | Master → duplicate drag → destination commit; original master/target nodes and geometry retained; no page clone/render | 0 |
| Structure recognition | PASS | Semantic heading, named Structure heading and ordinary paragraph classified correctly | 0 |
| On-demand ruler | PASS | Top/left viewport-edge scales visible during alignment, retract after snap, return on scroll; ruler shell measurement count 0 | 0 |
| Desktop top-first | PASS | 1280 × 800; 17/17 initial completed tasks retained after scroll; average frame 1.59 ms | 0 |
| Desktop bottom-first | PASS | 1280 × 800; restored `scrollY=1734`; 23/23 retained; average frame 1.86 ms | 0 |
| Mobile top-first | PASS | 390 × 844; 19/19 retained; average frame 1.76 ms | 0 |
| Mobile bottom-first | PASS | 390 × 844; restored `scrollY=1528`; 29/29 retained; average frame 1.71 ms | 0 |

## Root-default typography resolution

`typingFontFamily: 'site-default'` now resolves from the actual configured `root` element's computed `font-family`; a ShadowRoot uses its host. This avoids assuming `document.body` is always the page's content font owner. The typography fixture intentionally sets body to Arial and the content root to Trebuchet MS. The original H1, `<strong>` and `<em>` owners are all temporarily normalized to Trebuchet MS / 400 / normal while the source text is progressively shown white. Each authored run is visibly selected before the original Georgia, bold and italic style is committed. Original text-node identity is retained.

## Hyperlink editor lifecycle

The public task diagnostics now expose the currently active hyperlink target's stage/progress/commit state. The long-copy fixture waits for `link-attached` and verifies that the source anchor's `href` has not been changed. This confirms the visible editor choreography and protects the original destination. The engine does not invent a destination for unlinked text.

## Scope and limitations

The fixture checks are Chromium-local and do not certify identical results across all browsers, GPUs or third-party page frameworks. `CSS.highlights` support is required for the native progressive source-text highlight; the runtime exposes capability diagnostics and retains its source-DOM mode. Typography may legitimately change line wrapping after the authored font is committed; v6.0.7's geometry-retention fix remeasures those source results without replaying already completed layers.

The live GitHub `draft` branch has not been fetched, changed, committed or deployed.

## v6.0.8 — Dynamic DOM, ambient and runtime API lifecycle regression

Date: 2026-12-01

The previously missing `tests/dynamic-lifecycle-regression.html` fixture is included in this package and is executed with `python tests/run-playwright-regressions.py --only dynamic-lifecycle`.

| Stage | Result | Evidence |
|---|---|---|
| Initial visible build | PASS | 11/11 tasks; state `ambient`; overlay remains connected; `renderMode=ambient-agents-only` |
| Ambient motion | PASS | Maximum measured particle displacement 5.85 px over 700 ms without scroll; 8 agents and 10 motes |
| Dynamic insertion | PASS | MutationObserver increments `refreshCount` to 1 and task graph 11 → 15; 4 new tasks are queued; original root/header/text-node identity retained |
| Dynamic completion | PASS | 15/15 tasks; new section visible; state returns to `ambient`; original and inserted links preserve `href`; no page clone/content paint/morph |
| `pause()` | PASS | State becomes `paused`; frame counter remains 933 → 933 over 260 ms; original DOM identity retained |
| `resume()` | PASS | State returns to `ambient`; frame counter advances 933 → 941; agents move again |
| `destroy()` | PASS | Overlay removed; root/header/text-node identity preserved; root/header visible, opacity 1; building class removed; both links unchanged |
| Browser errors | PASS | 0 page errors / 0 console errors |

The fixture deliberately keeps all initial sections within the viewport so it tests dynamic mutation and the ambient lifecycle without violating the engine's `visible-viewport-only` policy. Long-page/offscreen scheduling is covered separately by the four viewport-first cases.

### Final v6.0.8 Chromium matrix

All 12 scenarios pass when run in isolated Chromium processes: `source-dom`, `source-elements`, `typing`, `typography`, `copy-paste`, `desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom`, `structure`, `ruler`, and `dynamic-lifecycle`. Desktop/mobile initial completed-task retention is 17/17, 23/23, 19/19 and 29/29, respectively. The two bottom-first cases passed when run individually; a combined shell batch had an intermittent runner timeout, so the published test procedure explicitly runs each scenario as a separate process.

Static verification: JavaScript syntax PASS; 14 invariant checks PASS; Python runner compilation PASS; zip/archive validation and SHA-256 verification are performed on the final distributable.

---

# Previous Package Verification — v6.0.9 WebKit Text Compatibility

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (15 invariant groups, including WebKit routing and source-anchored glyph fallback).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.

## Chromium regression matrix

All 13 scenarios passed when run in isolated Chromium processes against v6.0.9: `source-dom`, `source-elements`, `typing`, `typography`, `copy-paste`, `desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom`, `structure`, `ruler`, `dynamic-lifecycle` and `safari-typing`. The combined `--only all` runner timed out while starting/reusing browser processes after the first four cases; the remaining scenarios were then run separately and passed.

| Scenario | Result | Evidence | Errors |
|---|---|---|---:|
| Safari-UA WebKit typing fallback | PASS (UA-path only) | Four visible source-anchored glyph spans in active sample; white text and text-fill; Arial site default; weight 400 / normal; five caret overlays; CSS Highlight typing registry not used | 0 |
| WebKit fallback format commit | PASS (UA-path only) | 6/6 format runs applied; final Georgia heading, italic emphasis, bold 700; temporary glyph and source-mask counts return to zero; original root, heading, text node and link destinations preserved | 0 |
| Native Chromium typing | PASS | CSS Custom Highlight path still active; 6/6 format runs and hyperlink `link-attached`; 0 cloned glyphs in the Blink path | 0 |
| Native Chromium typography | PASS | Content-root font during typing and selection; authored Georgia/bold/italic after commit; source text-node identity retained | 0 |
| Repeated-frame copy tool | PASS | Master → duplicate drag → target commit; original master/target geometry and text unchanged; no copy render/page paint/morph | 0 |
| Desktop top / bottom | PASS | 1280 × 800; initial completed tasks retained 17/17 and 23/23 after scrolling; `refreshCount=1` | 0 |
| Mobile top / bottom | PASS | 390 × 844; initial completed tasks retained 19/19 and 29/29 after scrolling; `refreshCount=1` | 0 |
| Structure and ruler | PASS | Semantic/named heading classification; top/left viewport-edge ruler shows during alignment, retracts after snap and returns on scroll | 0 |
| Dynamic DOM and lifecycle | PASS | Initial 11/11 → dynamic graph 15/15 → ambient; particles move without scroll; pause freezes frames, resume restarts motion, destroy removes overlay but keeps source nodes and links | 0 |
| Source DOM / source elements | PASS | Original root/text/media/frame identity; element clip preserved; no page-content canvas paint, clone or morph | 0 |

## Safari issue and implementation

The v6.0.8 typing path masked source text owners with transparent text color and depended on CSS Custom Highlight to paint the visible prefix. A browser can expose `window.Highlight` and `CSS.highlights` while still failing to paint some ranges in nested inline/flex/anonymous structures. In that case both the original text and highlight are invisible. v6.0.9 uses an AppleWebKit-specific `webkit-dom-glyph-fallback`: it creates only the currently visible grapheme spans in the temporary overlay and positions them from the source DOM Range scan. The original source text nodes, root, anchors and media remain unchanged. After typing, each format run is visibly selected, then the source-authored family/weight/italic/decoration/color is restored; fallback glyphs update in the same commit.

The Safari regression applies a Safari 18.4 user-agent string to Chromium and verifies that the runtime selects the WebKit route. It is not a real Safari/WebKit browser test. The environment did not have an installed Playwright WebKit executable, and downloading one failed because the runtime could not resolve the external host. Firefox executable was also unavailable for a fresh in-session run; the user reports Firefox was already working well before this patch, and the Gecko path was intentionally left unchanged. Therefore the package must still be validated once on the user's actual Safari/macOS or iOS browser before treating the Safari defect as closed.

## Scope and limitations

- `typingCaretRenderMode` is `absolute-source-anchor` in the WebKit fallback; the glyph/ caret positions are source-Range anchored but the caret is not a native inline DOM insertion point. The Blink/Gecko Custom Highlight route retains its inline Range caret.
- Per-grapheme overlay spans follow the browser's measured source rectangles and baseline. Complex shaping, variable fonts, ligatures, bidirectional inline content and unusual transforms should be checked on the actual target page in Safari.
- Frame costs and assertions are local fixtures, not guarantees for all devices, fonts or browser versions.
- No new `.md` documentation file was created for this release; the existing README, CHANGELOG, ENGINE-NOTES, PROJECT and TEST-REPORT were updated in place.

The package has not been committed or deployed to the live GitHub branch.


---

# Current Package Verification — v6.0.10 WebKit Selection Visibility

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (16 invariant groups).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.

## Regression checks

All 14 scenarios passed when run in isolated Chromium processes against the v6.0.10 candidate: `source-dom`, `source-elements`, `typing`, `typography`, `copy-paste`, `desktop-top`, `desktop-bottom`, `mobile-top`, `mobile-bottom`, `structure`, `ruler`, `dynamic-lifecycle`, `safari-typing` and `safari-site`. The combined batch runner occasionally emits a process-level Playwright `EPIPE`/timeout when a browser is reused across multiple cases; running each case in its own process passes. The selection painter is guarded by `USE_WEBKIT_GLYPH_FALLBACK`, so Blink/Gecko render paths return before any WebKit selection work.

| Scenario | Result | Evidence | Errors |
|---|---|---|---:|
| Production site shell under Safari UA | PASS (UA-path only) | Original portfolio CSS and boot cloak retained; site-default Manrope font, white/400/normal glyphs, 8 visible hero-heading graphemes, anchored caret, 0 px measured anchor error; shell/heading/text-node/link identities retained; zero canvas page-content paint | 0 |
| Safari-UA WebKit typing fallback | PASS (UA-path only) | 7–10 visible source-anchored glyph spans across timing samples; white/site-default/400/normal; five anchored caret overlays; no CSS Highlight registration | 0 |
| WebKit format selection | PASS (UA-path only) | Active run selected; `sourceFormatSelectionPaintCount=9`; visible blue selection rectangles under glyph DOM in `previews/safari-glyph-format-selection.png` | 0 |
| WebKit format commit | PASS (UA-path only) | 6/6 runs applied; Georgia heading, italic emphasis, bold 700; glyph/mask/caret counts return to zero; original root, heading, text node and hyperlink destinations preserved | 0 |
| Native Chromium typing/typography/source DOM | PASS | CSS Custom Highlight route remains active; content-root font during typing; authored font/bold/italic after selection; original text-node identity | 0 |
| Copy tool and media/frame reveal | PASS | Source master/target geometry unchanged; original image/frame nodes revealed in place; no canvas page-content paint or morph | 0 |
| Desktop top/bottom and mobile top/bottom | PASS | Retained 17/17, 23/23, 19/19 and 29/29 completed tasks; `refreshCount=1` | 0 |
| Structure/ruler/dynamic lifecycle | PASS | Structure classification; edge rulers show/retract; 11/11 → 15/15 dynamic tasks; ambient motion, pause/resume/destroy preserve DOM | 0 |

## Safari/WebKit limitation

The Safari regression sets a Safari 18.4 user-agent string in Chromium to exercise WebKit-specific branch selection and rendering code, and asserts that a selected format run actually produces source-Range selection rectangles. It is not a real WebKit rendering engine test. Playwright WebKit was not installed and the browser download failed because the environment could not resolve its external host. The user must still test the package in actual Safari on macOS/iOS. iOS Chrome, Firefox and Edge are also routed through the WebKit fallback based on their AppleWebKit token; desktop Gecko Firefox and Blink Chromium retain the existing native path.

No new `.md` file was created. `README.md`, `PROJECT.md`, `CHANGELOG.md`, `ENGINE-NOTES.md` and this existing `TEST-REPORT.md` were updated in place. The package has not been committed or deployed to GitHub.


---

# Current Package Verification — v6.0.13 Compositor Scroll Projection and Exact Midpoint Resume

Date: 2026-12-01

## Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (18 invariant checks), including source-DOM identity, site-default typing and later authored formatting, WebKit glyph fallback, compositor scroll projection, exact suspend/resume, crisp-dot rendering, copy tool, rulers and dynamic DOM lifecycle.
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.
- The release archive contains only the five existing Markdown documents: `README.md`, `PROJECT.md`, `CHANGELOG.md`, `ENGINE-NOTES.md` and `TEST-REPORT.md`. No new Markdown document was created.

## Isolated Chromium regression matrix

All 18 scenarios passed when run independently against this exact v6.0.13 source. Running each case in its own Chromium process avoids an environment-level Playwright/Chromium `EPIPE`/timeout observed in some multi-case batches.

| Scenario | Result | Evidence | Errors |
|---|---|---|---:|
| Source DOM in-place | PASS | Original root, heading, text node, frame, image and clipped elements preserved; no replacement page, canvas page-text paint or root morph | 0 |
| Source frame/image reveal | PASS | Original source nodes and measured geometry retained; reveal masks applied to the real elements | 0 |
| Typing and hyperlink | PASS | Site-default font, white/400/normal typing, source-anchored caret, 6/6 authored format runs and hyperlink commit; original destination preserved | 0 |
| Typography sequence | PASS | Content-root Trebuchet MS during typing/selection; authored Georgia, bold 700 and italic restored after selection | 0 |
| Copy/paste | PASS | Master/target identities and rectangles unchanged; wireframe-only gesture; zero page clone and zero canvas page-content paint | 0 |
| Desktop top/bottom | PASS | Completed tasks retained 17/17 and 23/23 after scroll-away/return; `refreshCount=1`; average frame samples 1.03/1.31 ms | 0 |
| Mobile top/bottom | PASS | Completed tasks retained 19/19 and 29/29 after scroll-away/return; `refreshCount=1`; average frame samples 1.21/1.01 ms | 0 |
| Structure / ruler | PASS | Semantic headings classified correctly; edge ruler appears for measurement and retracts after snap | 0 |
| Dynamic DOM / ambient | PASS | 11/11 initial tasks → 15/15 after insertion → ambient; 8 primary dots continue moving without scroll; dust/motes/glow metrics are zero; pause/resume/destroy preserve the original DOM | 0 |
| Safari-UA glyph fallback | PASS (UA path only) | WebKit route renders source-anchored DOM glyphs and visible selection rectangles; 6/6 authored format runs commit; masks/glyphs cleaned | 0 |
| Safari-UA production shell | PASS (UA path only) | Production portfolio CSS and boot cloak; Manrope content-root font, white/400/normal glyphs, original shell/heading/text-node/link identity; max measured anchor error 0 px | 0 |
| Blink text suspend/resume | PASS | Two offscreen cycles; progress and source-visible frontier freeze exactly and resume from saved values | 0 |
| Gecko-UA text suspend/resume | PASS (UA path only) | Two offscreen cycles; exact progress/frontier restored before the next text progression | 0 |
| WebKit-UA text suspend/resume | PASS (UA path only) | Same glyph DOM node retained through two cycles; compositor projection restores its original rectangle with measured drift 0 px | 0 |
| Frame suspend/resume | PASS | Frame task suspends at 0.473, resumes from 0.473 and then advances to 0.506 | 0 |

## Midpoint continuation and WebKit scroll projection

Text-task checkpoints were taken around 47–49% normalized progress rather than at the first few characters. Progress, `sourceVisibleCount`, typing/caret frontier and saved resume fields remained frozen while the task was outside the visible viewport. On return, `resumeFromProgress` and `resumeFromVisibleCount` matched the captured values before the next character action advanced. A second offscreen cycle repeated the same assertions.

- **Blink:** first suspension at 0.471 / 401 visible graphemes; second at 0.474 / 404. Both values remained frozen offscreen and resumed from the exact saved frontier.
- **Gecko route:** first suspension at 0.471 / 403; second at 0.473 / 406. Both cycles resumed without replaying earlier characters.
- **WebKit route:** before scroll, 0.472 / 410 visible graphemes. A 48 px in-view document scroll moved the existing glyph through a single `translate3d()` wrapper transform; the glyph returned to its original rectangle before suspension. First suspension was 0.486 / 423 and resumed from 0.486 / 423 with the same glyph object and 0 px measured drift. The second suspension was 0.491 / 426 and resumed with the same glyph and 0 px drift, then advanced to 0.496 / 429.
- **Frame task:** suspended at 0.473; offscreen progress stayed frozen; resume began from 0.473 and advanced to 0.506.

`typingScrollProjection` reports `document-wrapper-transform` for ordinary document text and `dynamic-range` for sticky/nested-scroll content. Normal window scrolling updates the wrapper once instead of rewriting every glyph/caret `left/top`; dynamically positioned anchors keep the measured Range path.

## Agent appearance and ambient lifecycle

`metrics.dustParticleCount=0`, `ambientMoteCount=0`, `motes=[]` and `metrics.diffuseGlowCount=0`. Glow sprites, diffuse halos, secondary dust, satellites, orbit particles, detached sparks, trails and inter-particle links are absent. The 8 primary point agents continue moving in ambient mode; the dynamic fixture measured a maximum sampled agent displacement of 5.91 px over 700 ms without scroll input. Compact reticles remain only during concrete tool actions such as selection, measurement, alignment and copy/paste.

## Verification boundary

The 18 automated browser scenarios ran in Chromium. Blink and Gecko cases exercise their renderer-specific branches through user-agent routing; Safari cases select the AppleWebKit branch through a Safari user-agent and include the real portfolio CSS, but they do not certify native Safari/WebKit rasterization or compositing. Native Safari/macOS/iOS testing is still required on the target device. The source, syntax, invariants and fixtures pass locally; no GitHub commit or deployment was performed.


## Current Package Verification — v6.0.14 Font Readiness and Glyph-Fit Regression

- `FontFaceSet.check()` readiness is covered for system fonts and explicit loaded faces.
- Typing writes the glyph text before width measurement; replacement glyphs are remeasured before the next paint.
- WebKit-UA fallback tests verify visible glyphs, selection background, committed custom face, source Range fit error and unchanged source text-node identity.
- Chromium/Blink and desktop Gecko regressions are rerun against this exact package. Safari-UA tests run inside Chromium and are explicitly not reported as a native Safari pass.


## Current Package Verification — v6.0.15 WebKit Mask, Selection and Font Commit

### Static checks

- `node --check js/everisteNoir-engine.js` — PASS.
- `node tests/engine-invariants.test.cjs` — PASS (22 invariant checks).
- `python -m py_compile tests/run-playwright-regressions.py` — PASS.

### Isolated browser regression matrix

All 19 scenarios below were run separately against the exact v6.0.15 source in Chromium 144. They all PASS with zero page errors/console errors:

| Scenario | Result | Verified behavior |
|---|---|---|
| Source DOM | PASS | Original root/text nodes/media identity retained; source masking active; no text clone or canvas page paint |
| Source elements/media | PASS | Original frame/image nodes reveal in place with zero geometry delta and no duplicate media |
| Source elements/media | PASS | Original frame/image nodes reveal in place with zero geometry delta |
| Typing + hyperlink | PASS | 5/5 native text tasks, caret, 6/6 format runs and committed `link-attached`; original href unchanged |
| Typography sequence | PASS | Content-root Trebuchet MS while typing; Georgia, bold 700 and italic applied only after visible selection |
| Copy/paste | PASS | Master/target DOM identity and geometry unchanged; canvas paints tool marks only |
| Desktop top/bottom | PASS | 17/17 and 23/23 completed tasks retained after scroll |
| Mobile top/bottom | PASS | 19/19 and 29/29 completed tasks retained after scroll |
| Structure | PASS | Semantic headings, visual headings and ordinary paragraphs correctly separated |
| Ruler | PASS | Edge scales appear during measurement and retract after snap |
| Dynamic lifecycle | PASS | 11 initial tasks → 15 after DOM insertion → ambient; pause/resume/destroy retain original DOM and links |
| Safari-UA typing | PASS (UA path) | WebKit glyph fallback visible; source owner masked; format runs committed; source nodes/links unchanged |
| Safari-UA production shell | PASS (UA path) | Production CSS, Manrope content-root font, 56 glyphs, 0 px measured anchor error, original site shell identity preserved |
| Blink suspend/resume | PASS | Two midpoint cycles preserve progress and grapheme frontier; no character replay |
| Gecko-UA suspend/resume | PASS (UA path) | Two midpoint cycles preserve progress and native Range/caret frontier |
| WebKit-UA suspend/resume | PASS (UA path) | Two midpoint cycles retain the same glyph DOM node; 0 px measured glyph drift |
| Frame suspend/resume | PASS | Frame task suspends at 0.473 and resumes from 0.473 before advancing to 0.506 |
| Font-fit/selection/handoff | PASS (UA path) | 52 glyphs selected into 2 line rectangles; custom font fit error 0 px; source/overlay handoff is single-layer |

### Root causes and corrections

1. **Double-painted source text on WebKit:** the glyph fallback bypassed the shared style installer. The source text stayed visible beneath the overlay. `applySourceTextMask()` now installs the visibility stylesheet before either renderer path, so source text is hidden only while its measured overlay is present and is restored once at handoff.
2. **WebKit selection:** selected graphemes now produce continuous line-merged selection rectangles under the glyphs. The measured WebKit font-fit fixture selects 52 glyphs into 2 rectangles and follows the same wrapper scroll projection.
3. **False task reset during scroll:** task identity canonicalizes engine-owned mask/typography values (including `64px` versus numeric `64`) so a self-authored style mutation does not rebuild the graph or restart a partially typed task. Genuine author content changes remain observed.
4. **Custom-font glyph clipping/late detail growth:** the existing glyph node receives current text and the full FontFace/OpenType descriptor before measurement. It is refitted to the immutable source Range box/baseline before the next visible frame. The selected Noto Serif glyph fixture reports 0 px fit error and a 0 s transition.

### Midpoint continuation evidence

- Blink: suspend at 0.471 / 407 visible graphemes; second cycle preserves 0.473 / 410. Values freeze offscreen and resume from saved progress/frontier.
- Gecko-UA route: suspend at 0.471 / 400; second cycle 0.476 / 403. Resume fields match before progression continues.
- WebKit-UA route: first suspend at 0.482 / 411; second at 0.484 / 414. Same glyph DOM object retained; measured drift is 0 px after both returns.
- Frame: suspend at 0.473; resume from 0.473 and advance to 0.506.

### Boundaries

Safari and Gecko browser routes in this run are user-agent-selected branches inside Chromium, not native Safari/WebKit or native Firefox executables. The Safari fixtures include the portfolio's production CSS/site shell and verify source mask, glyph fallback, selection, font commit and scroll checkpoints, but real Safari rasterization/compositing still needs a final run on the target Safari version/device. The test runner can intermittently emit EPIPE/timeouts when compositor-heavy cases are batched; each of the 19 passing cases was run in an independent process. No GitHub commit or deployment was performed.


## v6.0.16 — rapid build and canvas-tool verification

### Static checks

- The source asset is `js/dot-swarm-engine.js`; the previous `js/everisteNoir-engine.js` path is retained as a loader compatibility shim.
- `DotSwarmEngine` and `DotSwarmEngineConfig` are the preferred public API names; legacy names remain available.
- The typing schedule uses a 4.2 default speed, short caret and formatting transactions, and no long idle pauses.
- Canvas tool marks are instrumented by crop-grid, dimension, pen and text-toolbar counters.
- Source-DOM rendering, no-morph/no-snapshot invariants, WebKit fallback and viewport-first suspension remain required.

Selected v6.0.16 Playwright browser runs were executed individually in this session; the release-specific results and browser-path limitations are summarized below.


## v6.0.16 — browser regressions executed in this session

The current source passed the following independent Playwright Chromium runs. These are the runs actually completed against `js/dot-swarm-engine.js` during this release preparation; they do not imply native Safari validation.

| Scenario | Result | Verified behavior |
|---|---|---|
| Desktop top-first (1280×800) | PASS | 8 base / 10 max workers; 17 initial visible tasks; average frame cost 1.11 ms; zero page errors |
| Desktop bottom-first (1280×800) | PASS | Restored scroll position; 22 initial visible tasks; completed tasks retained after scroll |
| Mobile top-first (390×844) | PASS | 5 base / 6 max workers; 19 initial visible tasks; average frame cost 1.29 ms; zero page errors |
| Mobile bottom-first (390×844) | PASS | Restored scroll position; 29 initial visible tasks; completed tasks retained after scroll |
| Native typing + hyperlink | PASS | Source caret and text remain native; 6 format runs applied; original href preserved; no canvas page paint |
| Typography sequence | PASS | Site-default font during typing; authored Georgia/bold/italic restored after selection; original text node identity retained |
| Copy/paste tool | PASS | Original master/target DOM nodes and geometry retained; canvas-only copy gesture; no clone/morph |
| Edge ruler | PASS | Viewport-edge scales appear for measurement and retract after snap |
| Structure recognition | PASS | Semantic and visual headings remain distinct from ordinary paragraph text |
| Safari-UA glyph fallback | PASS (UA path) | 17 source-anchored glyphs visible while typing; source text masked; styles and links restored at commit |
| Safari-UA production shell | PASS (UA path) | 80 glyphs visible; Manrope content-root typography; source glyph fit error 0 px; original shell identity retained |
| Font-fit and shaping | PASS (UA path) | 52 selected glyphs in 2 line rectangles; committed Noto Serif fit error 0 px; same glyph and source text nodes retained |
| Blink suspend/resume | PASS | Two offscreen cycles preserve progress and grapheme frontier; no text replay |
| Gecko-UA suspend/resume | PASS (UA path) | Two offscreen cycles preserve progress and native Range/caret frontier |
| WebKit-UA suspend/resume | PASS (UA path) | Two offscreen cycles retain the same glyph DOM node with 0 px glyph drift |
| Frame suspend/resume | PASS | Frame task suspends at 0.474 and resumes from that saved progress |
| Dynamic DOM + ambient lifecycle | PASS | 11 initial tasks → 15 after insertion; exact source nodes/links retained; pause/resume/destroy cleanly restore the page |

Safari-UA runs select the WebKit branch inside Chromium and are not native Safari rasterization tests. A native Safari pass remains necessary on the target Safari release/device.


## v6.1.1 — fixed ruler palette and portfolio geometry verification

### Static checks

- Engine source and public API report version `6.1.1`.
- `RULER_PALETTE` is immutable and defines panel, edge, label, major/minor tick, notch and marker colors.
- `drawViewportEdgeRulers()` reads only `RULER_PALETTE` for ruler color; it does not read `activeThemeName` or the page palette.
- `metrics.rulerColorMode` reports `fixed-dark-instrument`.
- Portfolio removes all Platonic-solid markup, `data-solid` hooks, vertex/edge coordinate arrays and 3D projection code; the hero construction is a 2D regular hexagon and inscribed equilateral triangle.
- The Pythagorean Tetractys, DDpdf-only selected work, English copy, anonymous presentation and GitHub-only public link remain.
- The complete v3.1–v6.0.16 documentation history is retained and v6.1.0/v6.1.1 entries are appended in all project documents.

### Executed v6.1.1 checks (Chromium)

| Scenario | Result | Evidence |
|---|---|---|
| Static engine invariants | PASS | Existing source-DOM invariant suite completed; Node syntax checks passed |
| Release-specific static invariants | PASS | Ruler renderer uses only `RULER_PALETTE`; portfolio has no polyhedron/3D-solid renderer; full document set and older changelog entries are present |
| Source DOM | PASS | Original root, heading, text node, frame and image identities retained; `copyRenderCount = 0`, `sourceCanvasContentPaintCount = 0`, `morphTransitionCount = 0`; no page errors |
| On-demand ruler | PASS | Ruler appears while measuring, retracts after snap, survives scroll; root identity retained and shell measurement count stays 0 |
| Desktop top-first (1280×800) | PASS | 33 visible tasks completed; 8 workers; average frame 1.98 ms; no page errors |
| Mobile top-first (390×844) | PASS | 25 visible tasks completed; 5 workers; average frame 1.66 ms; no page errors |
| Native typing + hyperlink | PASS | 5 native text tasks and 5 source carets; six format runs applied; original link preserved; no clone or canvas page paint |
| Typography | PASS | Five authored font/weight/style runs selected and applied; original text node identity retained |
| Copy/paste | PASS | Master/target identity and geometry preserved (0 px delta); copy tool marks 113; `copyRenderCount = 0`; no morph |
| Portfolio theme toggle | PASS | Real portfolio markup loaded with engine source inline: light ink `#111111`, dark ink `#FFFFFF`, return to light restores `#111111`; `refreshCount` remains 0 across both switches; no polyhedron elements; one DDpdf project; no page errors |

| Dynamic DOM lifecycle | PASS | Initial ambient state retained original root/header/text nodes; new section discovered (11 → 15 tasks), built in place, and pause/resume/destroy restored the original DOM; no page errors |
| Safari-UA typing | PASS (UA path) | Eight source-anchored glyphs visible while typing; six format runs applied; original node identities and links preserved |
| Font-fit/WebKit resume | PASS (UA path) | Same glyph node retained across suspension; 52 selected glyphs in two rectangles; final committed glyph fit error 0 px |

The portfolio toggle check blocks external network resources and injects the exact engine source inline so it can run without local HTTP navigation. It validates the page/engine logic, but not remote font downloading or final visual rasterization. Safari-native execution has not been performed; existing Safari-UA cases remain Chromium branch tests.


## v6.1.1 — ruler theme invariance and portfolio cleanup

### Release acceptance checks

- Engine reports version `6.1.1`; the viewport-edge ruler reads exclusively from immutable `RULER_PALETTE`.
- The ruler uses the fixed dark v6.0.x graphite palette in both themes and reports `rulerColorMode: fixed-dark-instrument`.
- Theme changes can still update typing ink, page palette and canvas transition choreography; the ruler is excluded from theme palette changes.
- Portfolio markup contains no Platonic-solid gallery, polyhedron vertex/edge arrays, 3D projection or hero polyhedron. It retains the 2D compass construction, Tetractys and DDpdf as the only featured project.
- Full project documentation is restored: README, complete historical CHANGELOG, ENGINE-NOTES, PROJECT and TEST-REPORT. Earlier release history is retained, with v6.1.0 and v6.1.1 appended.

Browser-specific results are recorded only after the corresponding v6.1.1 scenario is executed against this exact package.


## v6.1.1 ruler palette correction — dark v6.0.x instrument

- Restores the original v6.0.x dark graphite panel (`rgba(36,33,28,.985)`).
- Restores warm ivory ruler edge, numeric labels and major/minor ticks, plus the original muted-red target notch and ivory center marker.
- The palette remains fixed across Mathematics/Magic theme changes; only the website text and theme-transition effects respond to theme state.
- `metrics.rulerColorMode` reports `fixed-dark-instrument`.
- No ruler geometry, timing, task scheduling, DOM rendering, portfolio structure or other canvas effects were changed by this correction.

### Re-run of `python tests/run-playwright-regressions.py --only ruler`

- PASS — ruler becomes visible during measurement (`rulerVisible=true`, progress `0.986`) with the expected 1100×23 top scale and 23×820 left scale.
- PASS — both scales retract after the snap-history interval while five offscreen tasks remain pending.
- PASS — ruler re-enters after scrolling to remaining work; source root identity remains unchanged.
- PASS — `copyRenderCount=0`, `sourceCanvasContentPaintCount=0`, `morphTransitionCount=0`, `rulerShellMeasureCount=0`; no browser errors.
- Static palette assertions verify the exact dark v6.0.x graphite panel, ivory labels/ticks and muted-red marker values.
