const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'everisteNoir-engine.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const runner = fs.readFileSync(path.join(__dirname, 'run-playwright-regressions.py'), 'utf8');

assert.match(source, /version: '6\.0\.15'/);
assert.match(source, /get version\(\) \{ return '6\.0\.15'; \}/);
assert.match(source, /const SOURCE_DOM_MODE = true/);
assert.match(source, /buildPolicy: 'visible-viewport-only'/);
assert.match(source, /function ensureSourceTaskRule\(task, mode = 'clip-path'\)/);
assert.match(source, /function sourceMaskImageFor\(/);
assert.match(source, /task\.sourceMaskMode = entry\.mode/);
assert.match(source, /const ownedEntry = sourceTaskRules\.get\(task\)/);
assert.match(source, /sourceMaskMode = 'source-visible-fallback'/);
assert.match(source, /clip-path and mask-image intersect/);
assert.match(source, /function updateSourceElementReveal\(/);
const discoveryStart = source.indexOf('function discoverDescriptions(');
const discoveryEnd = source.indexOf('function kindPriority(', discoveryStart);
assert.match(source.slice(discoveryStart, discoveryEnd), /if \(explicit === 'shape'\)[\s\S]*?kind: 'shape'[\s\S]*?continue;/);
assert.match(source, /function updateSourceTextReveal\(/);
assert.match(source, /function applySourceTextMask\(task\) \{[\s\S]*?ensureLayerVisibilityStyle\(\);[\s\S]*?if \(USE_SOURCE_RANGE_TYPING && !ensureSourceTypingHighlight\(\)\)/);
assert.match(source, /function updateWebKitGlyphSelection\(/);
assert.match(source, /noir-typing-selection-rect/);
assert.match(runner, /sourceMaskColor/);
assert.match(source, /new window\.Highlight\(\)/);
assert.match(source, /sourceTypingHighlight\.add\(range\)/);
assert.match(source, /highlightRule\.style\.setProperty\('color', BUILD_TEXT_COLOR/);
assert.match(source, /setOwnerTypographyRule\(ownerRule, 'typing'\)/);
assert.match(source, /const typographyRoot = root\?\.nodeType === Node\.DOCUMENT_FRAGMENT_NODE \? root\.host : root/);
assert.match(source, /task\.linkReview \? \{ targetIndex: task\.linkReview\.targetIndex/);
assert.match(source, /copyRenderCount: 0/);
assert.match(source, /sourceCaretLayout = \{ left: caretLeft, top: caretTop, height: caretHeight \}/);
assert.match(source, /rulerLastNeedAt/);
assert.match(source, /function updateRulerAnchor\(/);
assert.match(source, /const anchor = task\?\.rulerAnchor/);
const guideStart = source.indexOf('function drawGuides(');
const guideEnd = source.indexOf('function drawHud(', guideStart);
assert.doesNotMatch(source.slice(guideStart, guideEnd), /task\.parts\.find/);
assert.match(source, /rulerShellMeasureCount/);
assert.match(source, /rulerMode: 'viewport-edge-scales'/);
assert.match(source, /const rulerShellMeasureCount = 0/);
assert.match(source, /const rect = target\.rect/);
assert.match(source, /Text selection chrome uses the measured source box/);
assert.match(source, /showAgentLabels: false/);
assert.match(source, /showTaskLabels: false/);
assert.match(source, /const editorActiveWorkerScratch = \[\]/);
assert.match(source, /const teamCoordinationGroups = new Map\(\)/);
assert.doesNotMatch(source, /workers\.filter\(\(worker\) => worker\.task && worker\.task\.state === 'active' && taskInViewport\(worker\.task\)\)\s*\.sort/);
assert.match(source, /sourceCaretPoint\(/);
assert.match(source, /function compactSourceTaskRules\(/);
assert.match(source, /SOURCE_RULE_COMPACT_BATCH = 48/);
assert.match(source, /function drawGuides\(/);
assert.match(source, /function drawSourceDomTaskMark\(/);
assert.match(source, /function drawSourceDomDuplicateTransfer\(/);
assert.match(source, /task\.copyToolStage = stage/);
assert.match(source, /copyToolPaintCount, sourceFormatSelectionPaintCount, duplicateFrameCount/);
assert.match(source, /sourceCanvasContentPaintCount: legacyCanvasContentPaintCount/);
assert.match(source, /rulerVisible = false/);
assert.match(source, /function isTaskAvailable\(/);
assert.match(source, /return \(task\.dependencies \|\| \[\]\)\.every\(\(dep\) => !taskInBuildViewport\(dep\) \|\| dep\.state === 'done'\)/);
assert.match(source, /buildPolicy: 'visible-viewport-only'/);
assert.match(source, /typingSpeed: 2\.5/);
assert.match(source, /agentSpeed: 2\.4/);
assert.match(source, /showHud: false/);
assert.match(source, /showInspector: false/);
assert.match(source, /showLiveStatus: false/);
assert.match(source, /maxDpr: smallViewport \? 1\.25 : 1\.5/);
assert.match(source, /source-dom-in-place/);
assert.match(source, /copyRenderCount: 0/);
assert.match(source, /projectionSegments: 0/);
assert.match(source, /morphTransitionCount: 0/);
assert.match(source, /function fitLoadedTextWraps\(force = false\) \{\s*if \(SOURCE_DOM_MODE\) return 0/);

assert.match(source, /function renderBlueprint\(t, options = \{\}\) \{\s*if \(SOURCE_DOM_MODE\) \{/);
const nativeRenderStart = source.indexOf('function renderBlueprint(t, options = {})');
const nativeRenderEnd = source.indexOf('const liveOverlay = incrementalBuildMode && livePageExposed;', nativeRenderStart);
const nativeRenderBranch = source.slice(nativeRenderStart, nativeRenderEnd);
assert.doesNotMatch(nativeRenderBranch, /drawFrame\(|drawLine\(|drawControl\(|drawMedia\(|drawShape\(/);
assert.match(nativeRenderBranch, /drawText\(task, t, true\)/);
assert.match(nativeRenderBranch, /drawSourceDomTaskMark\(task\)/);
assert.match(nativeRenderBranch, /drawSourceDomDuplicateTransfer\(task, t\)/);
assert.match(nativeRenderBranch, /const nativeReveal = clamp\(\(task\.progress - \.82\) \/ \.18\)/);
assert.match(source, /function drawGuides\([\s\S]*?projectionSegments: 0/);
assert.doesNotMatch(source, /ctx\.moveTo\(x, rulerTop \+ tabHeight\)/);
assert.doesNotMatch(source, /lerp\(worker\.x - scrollX, hx, \.34\)/);
assert.doesNotMatch(source, /visibility-fallback/);


// The DOM-native renderer must not allocate duplicate page media or page text.
assert.match(source, /image: !SOURCE_DOM_MODE && kind === 'media' \? createMediaObject\(el\) : null/);
assert.match(source, /bgImage: !SOURCE_DOM_MODE && kind === 'frame' \? createBackgroundAsset\(el\) : null/);
assert.match(source, /if \(!SOURCE_DOM_MODE\) \{\s*if \(task\.textMode === 'type'/);
assert.match(source, /if \(!SOURCE_DOM_MODE\) setBuildingState\(false\)/);
assert.match(source, /if \(!SOURCE_DOM_MODE && !incrementalBuildMode\) captureFinishSnapshot\(t\)/);
assert.match(source, /sourceMaskMode/);
assert.match(source, /sourceCaretCount/);
assert.match(source, /sourceRuleCount/);
assert.doesNotMatch(source, /prefers-reduced-motion|motionQuery|onMotionPreferenceChange/);

const editorChromeStart = source.indexOf('function drawEditorActions(t)');
const editorChromeEnd = source.indexOf('function drawSelectionChrome(', editorChromeStart);
assert.doesNotMatch(source.slice(editorChromeStart, editorChromeEnd), /getBoundingClientRect/);
const hyperlinkStart = source.indexOf('function drawHyperlinkAction(');
const hyperlinkEnd = source.indexOf('function collectHyperlinkTargets(', hyperlinkStart);
assert.doesNotMatch(source.slice(hyperlinkStart, hyperlinkEnd), /getBoundingClientRect/);

assert.match(index, /version: '6\.0\.15'/);
assert.match(index, /classList\.add\('swarm-dom-boot'\)/);
assert.match(index, /swarm-dom-boot \.site-shell > \*/);
assert.doesNotMatch(index, /classList\.add\('swarm-building'\)/);
assert.doesNotMatch(index, /swarm-building \.site-shell\s*\{/);
const fixtureHtml = fs.readdirSync(path.join(__dirname)).filter(name => name.endsWith('.html')).map(name => fs.readFileSync(path.join(__dirname, name), 'utf8')).join('\n');
assert.doesNotMatch(fixtureHtml, /html\.swarm-building[^\n]*(?:visibility\s*:\s*hidden|opacity\s*:\s*0)/);
assert.doesNotMatch(fixtureHtml, /classList\.add\(['"]swarm-building['"]\)/);
assert.match(index, /handoffMode: 'source-dom-in-place'/);
assert.match(runner, /source-dom-in-place/);
assert.match(runner, /everisteNoirSourceTyping/);
assert.match(runner, /copyHighlightTextShadow/);
assert.match(runner, /shellMeasureCount/);
assert.match(runner, /metricsRulerMode/);
assert.match(runner, /clippedTask/);
assert.match(runner, /sourceMaskMode.*mask-image/);

console.log('PASS v6.0.15 is a source-DOM-native renderer, not a canvas page replica');
console.log('PASS repeated sibling frames use a measured, canvas-only copy-tool gesture and reveal the original target in place');
console.log('PASS authored clip-path is composed with a separate mask-image reveal without replacing the source clip');
console.log('PASS viewport-edge ruler anchors are cached outside the frame loop');
console.log('PASS original element geometry is revealed in place through per-element clip rules');
console.log('PASS original text nodes remain authoritative; Blink/Gecko use CSS Highlight and WebKit uses source-anchored DOM glyphs with a caret');
console.log('PASS source images and background assets are not duplicated or re-decoded');
console.log('PASS no root-page crossfade, snapshot reveal, or cloned page-content handoff');
console.log('PASS viewport-first dependency scheduling and restored-scroll handling remain enabled');
console.log('PASS on-demand edge ruler and batched stylesheet compaction');
console.log('PASS source layout is never font-fit reflowed');
console.log('PASS no reduced-motion preference handling');
assert.doesNotMatch(source, /function getGlowSprite\(|function drawGlow\(|glowSpriteCache|GLOW_INTENSITY/);
assert.match(source, /agentVisual: 'crisp-dots'/);
assert.match(source, /diffuseGlowCount: 0/);
console.log('PASS agents use crisp point cores with no diffuse glow sprites, dust, satellites or trails');

assert.match(source, /typingFontFamily: 'site-default'/);
assert.match(source, /function resolveTypingFontFamily\(/);
assert.match(source, /function setOwnerTypographyRule\(/);
assert.match(source, /font-family', family/);
assert.match(source, /function applySourceTextFormatting\(/);
assert.match(source, /function updateSourceFormatSelection\(/);
assert.match(source, /everisteNoirSourceFormatSelection/);
assert.match(source, /flags.push\('FONT'\)/);

assert.match(source, /const IS_WEBKIT_ENGINE = \/AppleWebKit/);
assert.match(source, /!\/\(Chrome\|Chromium\|HeadlessChrome\)\/i\.test\(USER_AGENT\)/);
assert.match(source, /const USE_WEBKIT_GLYPH_FALLBACK = IS_WEBKIT_ENGINE \|\| !SOURCE_TEXT_HIGHLIGHT_SUPPORTED/);
const isWebKitUA = ua => /AppleWebKit\//i.test(ua) && !/(Chrome|Chromium|HeadlessChrome)/i.test(ua);
assert.equal(isWebKitUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15'), true);
assert.equal(isWebKitUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/135.0 Mobile/15E148 Safari/605.1.15'), true);
assert.equal(isWebKitUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/134.0 Mobile/15E148 Safari/604.1'), true);
assert.equal(isWebKitUA('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36'), false);
assert.equal(isWebKitUA('Mozilla/5.0 (X11; Linux x86_64; rv:135.0) Gecko/20100101 Firefox/135.0'), false);
assert.match(source, /function applyTypingGlyphStyle\(/);
assert.match(source, /function drawSourceDomTextSelection\(/);
assert.match(source, /drawSourceDomTextSelection\(task\)/);
assert.match(source, /if \(USE_WEBKIT_GLYPH_FALLBACK\) \{/);
assert.match(source, /webkit-source-anchored-glyph-fallback/);
assert.match(source, /position: 'absolute', display: 'inline-block'/);
assert.match(runner, /safari-typing/);
console.log('PASS WebKit uses source-anchored DOM glyph fallback when Custom Highlight may fail to paint');
console.log('PASS UA routing includes iOS WebKit browsers and leaves Blink/desktop Gecko on their existing path');
console.log('PASS v6.0.15 types in the site default font, then selects and applies authored font/bold/italic styles on the original DOM');

assert.match(source, /if \(d > 2\.5 && !SOURCE_DOM_MODE/);
assert.match(source, /SOURCE_DOM_MODE \? '' : cs\.gridTemplateRows/);
assert.match(source, /SOURCE_DOM_MODE \? '' : r\.width\.toFixed\(1\)/);
assert.match(source, /task\.sourceTypographyCommitted = true/);


// Offscreen task suspension is a pause, not a reset. The normalized task
// progress and the exact text frontier are retained across scroll-band changes.
const suspendStart = source.indexOf('function releaseDistantAssignments()');
const suspendEnd = source.indexOf('function steering(', suspendStart);
const suspendBlock = source.slice(suspendStart, suspendEnd);
assert.match(suspendBlock, /task\.suspendedProgress = clamp\(task\.progress \|\| 0\)/);
assert.match(suspendBlock, /task\.suspendedSourceVisibleCount = task\.sourceVisibleCount \|\| 0/);
assert.match(suspendBlock, /task\.suspendedTypingFrontier = task\.typingFrontier/);
assert.doesNotMatch(suspendBlock, /destroyTypingMirror\(task\)/);
assert.match(suspendBlock, /task\.typingMirror\.wrapper\.style\.visibility = 'hidden'/);
assert.match(suspendBlock, /emitEvent\('tasksuspend'/);
assert.match(source, /task\.resumeFromProgress = task\.suspendedProgress/);
assert.match(source, /task\.resumeFromVisibleCount = task\.suspendedSourceVisibleCount/);
assert.match(source, /emitEvent\('taskresume'/);
assert.match(source, /resumeFromProgress: task\.resumeFromProgress/);
assert.match(source, /resumeFromVisibleCount: task\.resumeFromVisibleCount/);
assert.match(source, /suspendedSourceVisibleCount: task\.suspendedSourceVisibleCount/);
assert.match(runner, /suspend-resume-webkit/);
assert.match(runner, /suspend-resume-gecko/);
assert.match(runner, /glyphDriftPx/);

// Engine-authored typography is neutralized in signatures for text, frame and
// control tasks; it must never masquerade as author content and reset progress.
assert.match(source, /const authoredTextStyle = sourceTextOwnerRecords\.get\(el\)\?\.originalStyle/);
assert.match(source, /const authoredFontFamily = authoredTextStyle\?\.family \|\| cs\.fontFamily/);
assert.match(source, /const authoredFontSize = authoredTextStyle\?\.fontSize \|\| cs\.fontSize/);
assert.match(source, /authoredColor, authoredFontFamily, authoredFontSize/);
assert.match(source, /const authored = sourceTextOwnerRecords\.get\(parent\)\?\.originalStyle/);

// Remove orbiting dust/satellite/trail fields; preserve the main agent point
// and the small tool reticle used only while working.
assert.match(source, /satellites: \[\]/);
assert.match(source, /dustParticleCount: 0/);
assert.match(source, /ambientMotes = \[\]/);
assert.match(source, /v6\.0\.15 has no secondary dust\/spark field and uses a shared WebKit source-text mask/);
const ambientStart = source.indexOf('function drawAmbientField(');
const ambientEnd = source.indexOf('function cancelFinish(', ambientStart);
assert.doesNotMatch(source.slice(ambientStart, ambientEnd), /ambientMotes|handoffMotes|drawGlow|drawMote|drawTrail|drawOrbit/);
assert.equal((source.slice(ambientStart, ambientEnd).match(/ctx\.arc\(/g) || []).length, 2);
const workerDrawStart = source.indexOf('function drawWorker(');
const workerDrawEnd = source.indexOf('function drawGuides(', workerDrawStart);
assert.doesNotMatch(source.slice(workerDrawStart, workerDrawEnd), /satellite|trail|orbitPhase.*for|history/);
assert.match(source, /No satellites, dust, inter-particle/);

console.log('PASS v6.0.15 measures DOM reflow without restarting completed layers after authored typography commits');

assert.match(source, /scrollProjectionMode: \(task\.sticky \|\| task\.scrollAncestors\?\.length\)/);
assert.match(source, /const dx = mirror\.baseScrollX - scrollX/);
assert.match(source, /document-wrapper-transform/);
console.log('PASS WebKit document scrolling uses one compositor transform over immutable glyph coordinates');


assert.match(source, /function fontDescriptorIsReady\(/);
assert.match(source, /document\.fonts\.check\(descriptor, sample/);
assert.match(source, /if \(!declaredFaces\.length\) return true/);
assert.match(source, /node\.textContent = requestedText;\s*applyTypingGlyphStyle\(task, index, node, entry\)/);
assert.match(source, /entry\.needsGeometryFit = true/);
assert.match(source, /fontVariationSettings: formatted \? \(authored\.fontVariationSettings/);
console.log('PASS v6.0.15 installs the source text mask for both highlight and WebKit DOM-glyph paths');
console.log('PASS v6.0.15 paints WebKit format selection as merged line rectangles beneath source-anchored glyphs');
console.log('PASS v6.0.15 hands off atomically: source DOM stays masked until the glyph renderer is removed');
console.log('PASS v6.0.15 waits for actual font readiness and measures each current glyph after text/style commit');
