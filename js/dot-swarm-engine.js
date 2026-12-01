/*
 * DOT SWARM ENGINE — DOM-native in-place builder (v6.1.1)
 *
 * Original implementation based on public descriptions and observed behavior
 * of self-building-page projects. No source code, cursor artwork, or assets are
 * copied from those projects.
 *
 * CORE DESIGN INVARIANT (non-negotiable):
 * The original website is the source design. The swarm may only reconstruct
 * what the initial scan measured; it must never invent a second layout and
 * force that layout to imitate the source.
 *
 * ACCURACY STANDARD (non-negotiable): Never trade source-site accuracy for
 * visual animation polish. Reconstruct only measured source geometry; never
 * invent a second layout and force it to imitate the original.
 *
 * Architecture:
 *   Original DOM scan -> immutable source blueprint -> source-element masks ->
 *   visible-viewport task frontier -> worker pool -> native Range typing.
 *   Source elements and text nodes are the rendered website; canvas paints tools only.
 *
 * data-swarm is an optional hint. New semantic HTML and ordinary styled
 * components are discovered automatically.
 */
(() => {
  'use strict';

  const html = document.documentElement;
  const smallViewport = !!window.matchMedia?.('(max-width: 700px)')?.matches;
  const config = Object.assign({
    root: '[data-site-shell], main, body',
    workers: smallViewport ? 5 : 8,
    maxWorkers: smallViewport ? 6 : 10,
    maxTasks: 5000,
    trigger: 0.88,
    speed: 3.0,
    idleFps: 42,
    workerBudgetMs: smallViewport ? 8 : 9.5,
    showHud: false,
    showInspector: false,
    showLiveStatus: false,
    showGuides: true,
    showAgentLabels: false,
    showTaskLabels: false,
    continuousIdle: true,
    version: '6.1.1',
    buildTextColor: 'auto',
    lightBuildTextColor: '#111111',
    darkBuildTextColor: '#FFFFFF',
    themeTransitionDuration: 1180,
    showThemeTransition: true,
    showAmbientGeometry: true,
    showCanvasTools: true,
    // Follow the configured website content root's computed face unless explicitly overridden.
    typingFontFamily: 'site-default',
    typingSpeed: 4.2,
    agentSpeed: 2.8,
    maxDpr: smallViewport ? 1.25 : 1.5,
    agentDots: smallViewport ? 6 : 10,
    agentCursors: smallViewport ? 6 : 10, // Backward-compatible alias
    typingFitPadding: 6,
    buildPolicy: 'visible-viewport-only',
    buildViewportMargin: 0.035
  }, window.DotSwarmEngineConfig || window.EveristeNoirSwarmConfig || {});

  // v6.1.1 is intentionally DOM-native: never paint a second copy of page content.
  const SOURCE_DOM_MODE = true;
  const SOURCE_TEXT_HIGHLIGHT_SUPPORTED = typeof window.Highlight === 'function'
    && !!window.CSS?.highlights && typeof window.CSS.highlights.set === 'function';
  // WebKit exposes the Custom Highlight API, but its paint path still drops
  // ranges in several real-world anonymous/flex/text-selection structures.
  // Since source text is deliberately transparent during construction, a
  // missed highlight becomes missing text. Use source-anchored DOM glyphs on
  // WebKit rather than trusting feature presence alone. This does not clone
  // the page or alter the source tree: only aria-hidden glyph spans are added
  // to the transparent renderer overlay and removed at task handoff.
  const USER_AGENT = String(navigator.userAgent || '');
  // Route every real WebKit client through the compatibility path, including
  // iOS browsers whose product token is FxiOS/EdgiOS/CriOS but whose rendering
  // engine is still WebKit. Desktop Blink clients advertise AppleWebKit for
  // legacy UA compatibility, so exclude their Chrome/Blink engine tokens.
  const IS_WEBKIT_ENGINE = /AppleWebKit\//i.test(USER_AGENT)
    && !/(Chrome|Chromium|HeadlessChrome)/i.test(USER_AGENT);
  const USE_WEBKIT_GLYPH_FALLBACK = IS_WEBKIT_ENGINE || !SOURCE_TEXT_HIGHLIGHT_SUPPORTED;
  const USE_SOURCE_RANGE_TYPING = SOURCE_TEXT_HIGHLIGHT_SUPPORTED && !USE_WEBKIT_GLYPH_FALLBACK;

  function resolveRoot(value) {
    if (value && typeof value !== 'string') return value;
    if (typeof value === 'string') {
      // A selector list passed to querySelector() is resolved by document order,
      // which can accidentally choose BODY before a preferred inner shell.
      // Treat comma-separated selectors as an explicit priority list instead.
      for (const selector of value.split(',').map((part) => part.trim()).filter(Boolean)) {
        try { const match = document.querySelector(selector); if (match) return match; } catch (_) {}
      }
    }
    return document.querySelector('[data-site-shell]') || document.querySelector('main') || document.body;
  }
  const root = resolveRoot(config.root);
  if (!root || !document.body) {
    html.classList.remove('swarm-building');
    return;
  }

  function resolveTypingFontFamily() {
    const requested = String(config.typingFontFamily || 'site-default').trim();
    if (requested && !['site-default', 'auto', 'inherit'].includes(requested.toLowerCase())) return requested;
    // The resolved page root is the closest faithful representation of the
    // website's default content typography. It may define a face that differs
    // from body (for example, a portfolio shell with its own design system).
    // A ShadowRoot resolves through its host; ordinary Element roots use their
    // computed inherited font, so an unstyled shell naturally falls back to body.
    const typographyRoot = root?.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? root.host : root;
    const rootFamily = typographyRoot?.nodeType === Node.ELEMENT_NODE
      ? getComputedStyle(typographyRoot).fontFamily : '';
    const bodyFamily = getComputedStyle(document.body).fontFamily;
    const documentFamily = getComputedStyle(document.documentElement).fontFamily;
    return rootFamily || bodyFamily || documentFamily || 'Arial, sans-serif';
  }
  const SITE_DEFAULT_FONT_FAMILY = resolveTypingFontFamily();
  function normalizeFontFamily(value) {
    return String(value || '').toLowerCase().replace(/[\"']/g, '').replace(/\s+/g, ' ').trim();
  }

  const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3.2);
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const now = () => performance.now();
  const round = Math.round;
  function phaseName() {
    if (destroyed) return 'destroyed';
    if (paused) return 'paused';
    if (finishing) return 'settling';
    if (revealing) return 'revealing';
    if (ambientMode) return 'ambient';
    return 'running';
  }
  function emitEvent(name, detail = {}) {
    const payload = Object.freeze({
      name, state: phaseName(), timestamp: now(),
      taskCount: tasks.length, completedCount: completed,
      activeCount, workerCount: workers.length, ...detail
    });
    try { window.dispatchEvent(new CustomEvent(`everiste:swarm:${name}`, { detail: payload })); } catch (_) {}
    const listeners = eventHandlers.get(name);
    if (listeners) for (const listener of [...listeners]) {
      try { listener(payload); } catch (error) { console.error('[everisteNoir] event listener failed:', error); }
    }
    return payload;
  }
  function syncPhase(reason = '') {
    const next = phaseName();
    if (next === lastReportedPhase) return;
    const previous = lastReportedPhase;
    lastReportedPhase = next;
    emitEvent('phasechange', { previous, phase: next, reason });
  }
  function ensureThemeColorStyle() {
    if (!themeColorStyleElement?.isConnected) {
      themeColorStyleElement = document.getElementById('dot-swarm-theme-colors');
      if (!themeColorStyleElement) {
        themeColorStyleElement = document.createElement('style');
        themeColorStyleElement.id = 'dot-swarm-theme-colors';
        document.head.append(themeColorStyleElement);
      }
    }
    themeColorStyleElement.textContent = `:root{--dot-swarm-build-text-color:${getBuildTextColor()};}`;
    return themeColorStyleElement;
  }

  function ensureLayerVisibilityStyle() {
    if (layerVisibilityStyle?.isConnected) return layerVisibilityStyle;
    layerVisibilityStyle = document.getElementById('noir-swarm-layer-visibility');
    if (!layerVisibilityStyle) {
      layerVisibilityStyle = document.createElement('style');
      layerVisibilityStyle.id = 'noir-swarm-layer-visibility';
      layerVisibilityStyle.textContent = `
        [data-everiste-swarm-layer-hidden="true"] { visibility: hidden !important; pointer-events: none !important; }
        [data-everiste-swarm-frame-hidden="true"] {
          background-color: transparent !important; background-image: none !important;
          box-shadow: none !important; outline-color: transparent !important;
          border-color: transparent !important;
        }
        [data-everiste-source-hidden="true"] { visibility: hidden !important; pointer-events: none !important; }
        [data-everiste-source-text-mask="true"] {
          color: transparent !important;
          -webkit-text-fill-color: transparent !important;
          text-shadow: none !important;
          text-decoration-color: transparent !important;
        }
        ::highlight(everisteNoirSourceTyping) {
          background-color: transparent !important;
          color: var(--dot-swarm-build-text-color, #111111) !important;
          -webkit-text-fill-color: var(--dot-swarm-build-text-color, #111111) !important;
          text-shadow: none !important;
        }
        ::highlight(everisteNoirSourceFormatSelection) {
          background-color: rgba(91, 132, 170, .82) !important;
          color: #fff !important;
          -webkit-text-fill-color: #fff !important;
        }
      `;
      document.head.append(layerVisibilityStyle);
    }
    return layerVisibilityStyle;
  }

  function ensureSourceTaskRule(task, mode = 'clip-path') {
    if (!task?.el?.setAttribute) return null;
    ensureLayerVisibilityStyle();
    if (sourceTaskRules.has(task)) return sourceTaskRules.get(task);
    if (!sourceDomStyleElement?.isConnected) {
      sourceDomStyleElement = document.getElementById('noir-swarm-source-dom-rules');
      if (!sourceDomStyleElement) {
        sourceDomStyleElement = document.createElement('style');
        sourceDomStyleElement.id = 'noir-swarm-source-dom-rules';
        document.head.append(sourceDomStyleElement);
      }
      sourceDomStyleSheet = sourceDomStyleElement.sheet;
    }
    if (!sourceDomStyleSheet) return null;
    const id = String(++sourceTaskRuleId);
    const selector = `[data-everiste-source-build-id="${id}"]`;
    const ruleText = mode === 'mask-image'
      ? `${selector}{mask-image:var(--everiste-source-mask,linear-gradient(transparent,transparent)) !important;-webkit-mask-image:var(--everiste-source-mask,linear-gradient(transparent,transparent)) !important;}`
      : `${selector}{clip-path:var(--everiste-source-clip,inset(0 100% 0 0)) !important;}`;
    let index = sourceDomStyleSheet.cssRules.length;
    sourceDomStyleSheet.insertRule(ruleText, index);
    const rule = sourceDomStyleSheet.cssRules[index];
    task.sourceBuildId = id;
    task.sourceBuildRule = rule;
    task.el.setAttribute('data-everiste-source-build-id', id);
    sourceTaskRules.set(task, { id, rule, mode });
    return { id, rule, mode };
  }

  function setOwnerTypographyRule(record, mode = 'typing') {
    const rule = record?.ownerRule;
    if (!rule?.style) return false;
    const style = record.originalStyle || {};
    const formatted = mode === 'formatted';
    const family = formatted ? (style.family || SITE_DEFAULT_FONT_FAMILY) : SITE_DEFAULT_FONT_FAMILY;
    const weight = formatted ? (style.weight || '400') : '400';
    const fontStyle = formatted ? (style.fontStyle || 'normal') : 'normal';
    const set = (name, value) => rule.style.setProperty(name, String(value || 'normal'), 'important');
    set('font-family', family);
    set('font-weight', weight);
    set('font-style', fontStyle);
    set('font-size-adjust', formatted ? (style.fontSizeAdjust || 'none') : 'none');
    set('font-variant', formatted ? (style.fontVariant || 'normal') : 'normal');
    set('font-variant-caps', formatted ? (style.fontVariantCaps || 'normal') : 'normal');
    set('font-variant-ligatures', formatted ? (style.fontVariantLigatures || 'normal') : 'none');
    set('font-variant-numeric', formatted ? (style.fontVariantNumeric || 'normal') : 'normal');
    set('font-stretch', formatted ? (style.fontStretch || 'normal') : 'normal');
    set('font-kerning', formatted ? (style.fontKerning || 'auto') : 'auto');
    set('font-optical-sizing', formatted ? (style.fontOpticalSizing || 'auto') : 'auto');
    set('font-variation-settings', formatted ? (style.fontVariationSettings || 'normal') : 'normal');
    set('font-feature-settings', formatted ? (style.fontFeatureSettings || 'normal') : 'normal');
    set('font-synthesis', formatted ? (style.fontSynthesis || 'weight style small-caps') : 'none');
    set('letter-spacing', formatted ? (style.letterSpacing ?? '0px') : '0px');
    set('word-spacing', formatted ? (style.wordSpacing ?? '0px') : '0px');
    set('text-transform', formatted ? (style.textTransform || 'none') : 'none');
    set('text-rendering', formatted ? (style.textRendering || 'auto') : 'auto');
    record.typographyMode = formatted ? 'formatted' : 'typing';
    return true;
  }

  function ensureSourceTextOwnerRule(owner, sourceStyle = null) {
    if (!owner?.setAttribute) return null;
    const existing = sourceTextOwnerRecords.get(owner);
    if (existing) return existing;
    if (!sourceTextStyleElement?.isConnected) {
      sourceTextStyleElement = document.getElementById('noir-swarm-source-text-rules');
      if (!sourceTextStyleElement) {
        sourceTextStyleElement = document.createElement('style');
        sourceTextStyleElement.id = 'noir-swarm-source-text-rules';
        document.head.append(sourceTextStyleElement);
      }
      sourceTextStyleSheet = sourceTextStyleElement.sheet;
    }
    if (!sourceTextStyleSheet) return null;
    const liveComputed = getComputedStyle(owner);
    const computed = sourceStyle || liveComputed;
    const color = computed.color || liveComputed.color || 'currentColor';
    const fill = computed.textFillColor || computed.webkitTextFillColor || liveComputed.webkitTextFillColor || color;
    const decoration = computed.textDecorationColor || liveComputed.textDecorationColor || color;
    const shadow = computed.textShadow || liveComputed.textShadow || 'none';
    const id = String(++sourceTextOwnerRuleId);
    const ownerSelector = `[data-everiste-source-text-owner-id="${id}"]`;
    const highlightSelector = `${ownerSelector}::highlight(everisteNoirSourceTyping)`;
    const ownerIndex = sourceTextStyleSheet.cssRules.length;
    sourceTextStyleSheet.insertRule(`${ownerSelector}{}`, ownerIndex);
    const ownerRule = sourceTextStyleSheet.cssRules[ownerIndex];
    let highlightRule = null;
    if (USE_SOURCE_RANGE_TYPING) {
      try {
        const highlightIndex = sourceTextStyleSheet.cssRules.length;
        sourceTextStyleSheet.insertRule(`${highlightSelector}{}`, highlightIndex);
        highlightRule = sourceTextStyleSheet.cssRules[highlightIndex];
      } catch (_) { highlightRule = null; }
    }
    const originalStyle = {
      family: computed.family || computed.fontFamily || liveComputed.fontFamily,
      fontSize: computed.fontSize || liveComputed.fontSize,
      fontSizeAdjust: computed.fontSizeAdjust || liveComputed.fontSizeAdjust || 'none',
      weight: computed.weight || computed.fontWeight || liveComputed.fontWeight,
      fontStyle: computed.fontStyle || liveComputed.fontStyle,
      color,
      textFillColor: fill,
      textDecoration: computed.textDecoration || computed.textDecorationLine || liveComputed.textDecorationLine,
      textDecorationColor: decoration,
      textShadow: shadow,
      lineHeight: computed.lineHeight || liveComputed.lineHeight,
      letterSpacing: computed.letterSpacing ?? liveComputed.letterSpacing,
      wordSpacing: computed.wordSpacing ?? liveComputed.wordSpacing,
      textTransform: computed.textTransform || liveComputed.textTransform,
      fontVariant: computed.fontVariant || liveComputed.fontVariant || 'normal',
      fontVariantCaps: computed.fontVariantCaps || liveComputed.fontVariantCaps || 'normal',
      fontVariantLigatures: computed.fontVariantLigatures || liveComputed.fontVariantLigatures || 'normal',
      fontVariantNumeric: computed.fontVariantNumeric || liveComputed.fontVariantNumeric || 'normal',
      fontStretch: computed.fontStretch || liveComputed.fontStretch || 'normal',
      fontKerning: computed.fontKerning || liveComputed.fontKerning || 'auto',
      fontOpticalSizing: computed.fontOpticalSizing || liveComputed.fontOpticalSizing || 'auto',
      fontVariationSettings: computed.fontVariationSettings || liveComputed.fontVariationSettings || 'normal',
      fontFeatureSettings: computed.fontFeatureSettings || liveComputed.fontFeatureSettings || 'normal',
      fontSynthesis: computed.fontSynthesis || liveComputed.fontSynthesis || 'weight style small-caps',
      textRendering: computed.textRendering || liveComputed.textRendering || 'auto',
      direction: computed.direction || liveComputed.direction || 'ltr',
      writingMode: computed.writingMode || liveComputed.writingMode || 'horizontal-tb',
      textOrientation: computed.textOrientation || liveComputed.textOrientation || 'mixed',
      textAlign: computed.textAlign || liveComputed.textAlign || 'start',
      textIndent: computed.textIndent ?? liveComputed.textIndent,
      unicodeBidi: computed.unicodeBidi || liveComputed.unicodeBidi || 'normal'
    };
    const record = { id, ownerRule, rule: highlightRule, color, fill, decoration, shadow,
      originalStyle, typographyMode: 'typing' };
    owner.setAttribute('data-everiste-source-text-owner-id', id);
    setOwnerTypographyRule(record, 'typing');
    if (highlightRule?.style) {
      highlightRule.style.setProperty('color', 'var(--dot-swarm-build-text-color, #111111)', 'important');
      highlightRule.style.setProperty('-webkit-text-fill-color', 'var(--dot-swarm-build-text-color, #111111)', 'important');
      highlightRule.style.setProperty('text-decoration-color', 'transparent', 'important');
      highlightRule.style.setProperty('text-shadow', 'none', 'important');
    }
    sourceTextOwnerRecords.set(owner, record);
    return record;
  }

  function compactSourceTextOwnerRules() {
    if (!sourceTextStyleSheet) return;
    const active = [...sourceTextOwnerRecords.entries()];
    while (sourceTextStyleSheet.cssRules.length) sourceTextStyleSheet.deleteRule(sourceTextStyleSheet.cssRules.length - 1);
    for (const [owner, record] of active) {
      const selector = `[data-everiste-source-text-owner-id="${record.id}"]`;
      let index = sourceTextStyleSheet.cssRules.length;
      sourceTextStyleSheet.insertRule(`${selector}{}`, index);
      record.ownerRule = sourceTextStyleSheet.cssRules[index];
      setOwnerTypographyRule(record, record.typographyMode || 'typing');
      record.rule = null;
      if (USE_SOURCE_RANGE_TYPING) {
        try {
          index = sourceTextStyleSheet.cssRules.length;
          sourceTextStyleSheet.insertRule(`${selector}::highlight(everisteNoirSourceTyping){}`, index);
          record.rule = sourceTextStyleSheet.cssRules[index];
          record.rule.style.setProperty('color', 'var(--dot-swarm-build-text-color, #111111)', 'important');
          record.rule.style.setProperty('-webkit-text-fill-color', 'var(--dot-swarm-build-text-color, #111111)', 'important');
          record.rule.style.setProperty('text-decoration-color', 'transparent', 'important');
          record.rule.style.setProperty('text-shadow', 'none', 'important');
        } catch (_) { record.rule = null; }
      }
    }
    sourceTextRuleRemovalCount = 0;
  }

  function ensureSourceFormatHighlight() {
    // Safari formatting selection is painted by measured per-glyph selection
    // rectangles on the engine canvas. Avoid a second unreliable WebKit range.
    if (!USE_SOURCE_RANGE_TYPING) return false;
    if (!sourceFormatHighlight) {
      try {
        sourceFormatHighlight = new window.Highlight();
        CSS.highlights.set('everisteNoirSourceFormatSelection', sourceFormatHighlight);
      } catch (_) { sourceFormatHighlight = null; return false; }
    }
    ensureLayerVisibilityStyle();
    return true;
  }

  function clearSourceFormatSelection(task) {
    if (!task?.sourceFormatSelectionRange) return;
    try { sourceFormatHighlight?.delete(task.sourceFormatSelectionRange); } catch (_) {}
    task.sourceFormatSelectionRange = null;
    task.sourceFormatSelectionKey = '';
  }

  function updateSourceFormatSelection(task, run) {
    if (!SOURCE_DOM_MODE || !USE_SOURCE_RANGE_TYPING || !ensureSourceFormatHighlight()) return false;
    if (!run?.selected) { clearSourceFormatSelection(task); return false; }
    const key = `${run.startIndex}:${run.endIndex}`;
    if (task.sourceFormatSelectionKey === key && task.sourceFormatSelectionRange) return true;
    clearSourceFormatSelection(task);
    const first = task.parts?.[run.startIndex];
    const last = task.parts?.[run.endIndex - 1];
    if (!first?.node || !last?.node || !first.node.isConnected || !last.node.isConnected) return false;
    try {
      const range = document.createRange();
      range.setStart(first.node, first.start);
      range.setEnd(last.node, last.end);
      if (range.collapsed) return false;
      sourceFormatHighlight.add(range);
      task.sourceFormatSelectionRange = range;
      task.sourceFormatSelectionKey = key;
      return true;
    } catch (_) { return false; }
  }

  function applySourceTextFormatting(task, run) {
    if (!SOURCE_DOM_MODE || !task?.parts || !run) return 0;
    const owners = new Set();
    for (let i = run.startIndex; i < run.endIndex; i++) {
      const owner = task.parts[i]?.node?.parentElement;
      if (owner) owners.add(owner);
    }
    let applied = 0;
    for (const owner of owners) {
      const record = sourceTextOwnerRecords.get(owner);
      if (record && setOwnerTypographyRule(record, 'formatted')) applied++;
    }
    task.sourceFormattedOwnerCount = (task.sourceFormattedOwnerCount || 0) + applied;
    return applied;
  }

  function sourceClipFor(task, progress) {
    const hidden = clamp(1 - progress) * 100;
    const radius = Math.max(0, Math.min(32, Number(task.style?.borderRadius) || 0));
    // Containers, controls and vector-like surfaces expand outward from their
    // measured center; they never grow or reflow as a replacement rectangle.
    if (['frame', 'shape', 'control'].includes(task.kind)) {
      const inset = hidden * .5;
      return `inset(${inset}% ${inset}% ${inset}% ${inset}% round ${radius}px)`;
    }
    const direction = task.kind === 'media' ? (task.mediaDirection || 't') : 'l';
    if (direction === 'r') return `inset(0 0 0 ${hidden}% round ${radius}px)`;
    if (direction === 'b') return `inset(${hidden}% 0 0 0 round ${radius}px)`;
    if (direction === 't') return `inset(0 0 ${hidden}% 0 round ${radius}px)`;
    if (task.kind === 'line' && (task.docRect?.h || 0) > (task.docRect?.w || 0)) {
      return `inset(0 0 ${hidden}% 0)`;
    }
    return `inset(0 ${hidden}% 0 0 round ${radius}px)`;
  }

  function sourceMaskImageFor(task, progress) {
    const p = clamp(progress);
    if (['frame', 'shape', 'control'].includes(task.kind)) {
      const edge = p * 100;
      const feather = Math.min(2.5, Math.max(.35, (1 - p) * 2.5));
      const solid = Math.max(0, edge - feather);
      return `radial-gradient(ellipse at center, #000 0%, #000 ${solid}%, transparent ${edge}%)`;
    }
    const direction = task.kind === 'media' ? (task.mediaDirection || 't') : 'l';
    const edge = p * 100;
    const feather = Math.min(2.5, Math.max(.35, (1 - p) * 2.5));
    const solid = Math.max(0, edge - feather);
    if (direction === 'r') return `linear-gradient(to left, #000 0%, #000 ${solid}%, transparent ${edge}%)`;
    if (direction === 'b') return `linear-gradient(to top, #000 0%, #000 ${solid}%, transparent ${edge}%)`;
    if (direction === 't') return `linear-gradient(to bottom, #000 0%, #000 ${solid}%, transparent ${edge}%)`;
    return `linear-gradient(to right, #000 0%, #000 ${solid}%, transparent ${edge}%)`;
  }

  function applySourceElementMask(task) {
    if (!SOURCE_DOM_MODE || !task?.el?.setAttribute || task.el === root) return false;
    const el = task.el;
    const ownedEntry = sourceTaskRules.get(task);
    if (ownedEntry) {
      task.sourceMaskMode = ownedEntry.mode;
      task.layerHiddenByEngine = true;
      return true;
    }
    const style = getComputedStyle(el);
    // A page-authored clip-path must remain intact. Compose our progressive
    // reveal as a separate CSS mask layer; clip-path and mask-image intersect,
    // so the source's clipped silhouette is preserved throughout construction.
    // If the author already owns mask-image or the browser cannot compose it,
    // prefer an always-visible source element over an atomic hide/reveal snap.
    const hasAuthoredClip = style.clipPath && style.clipPath !== 'none';
    const hasAuthoredMask = style.maskImage && style.maskImage !== 'none';
    const canComposeMask = !!(window.CSS?.supports?.('mask-image', 'linear-gradient(#000, transparent)'));
    if (hasAuthoredClip && (hasAuthoredMask || !canComposeMask)) {
      task.sourceMaskMode = 'source-visible-fallback';
      task.layerHiddenByEngine = false;
      return true;
    }
    const entry = ensureSourceTaskRule(task, hasAuthoredClip ? 'mask-image' : 'clip-path');
    if (!entry) {
      // A rule allocation failure must degrade to the visible source layer.
      task.sourceMaskMode = 'source-visible-fallback';
      task.layerHiddenByEngine = false;
      return true;
    }
    if (entry.mode === 'mask-image') entry.rule.style.setProperty('--everiste-source-mask', sourceMaskImageFor(task, 0));
    else entry.rule.style.setProperty('--everiste-source-clip', sourceClipFor(task, 0));
    task.sourceMaskMode = entry.mode;
    task.sourceLastProgress = 0;
    task.layerHiddenByEngine = true;
    return true;
  }

  function updateSourceElementReveal(task, progress) {
    if (!SOURCE_DOM_MODE || !task?.el || task.kind === 'text' || task.el === root) return;
    const p = clamp(progress);
    if (task.sourceMaskMode === 'source-visible-fallback') {
      if (p >= .999) clearSourceElementMask(task);
      return;
    }
    const entry = sourceTaskRules.get(task);
    if (!entry) return;
    if (task.sourceLastProgress != null && Math.abs(p - task.sourceLastProgress) < .004) return;
    if (entry.mode === 'mask-image') entry.rule.style.setProperty('--everiste-source-mask', sourceMaskImageFor(task, p));
    else entry.rule.style.setProperty('--everiste-source-clip', sourceClipFor(task, p));
    task.sourceLastProgress = p;
    if (p >= .999) clearSourceElementMask(task);
  }

  function clearSourceElementMask(task) {
    if (!task?.el) return;
    task.el.removeAttribute('data-everiste-source-hidden');
    task.el.removeAttribute('data-everiste-source-build-id');
    const entry = sourceTaskRules.get(task);
    if (entry && sourceDomStyleSheet) {
      // The attribute is already removed, so a stale selector is inert. Avoid
      // an O(n) cssRules search for every completion; compact in bounded batches.
      sourceRuleRemovalCount++;
      if (sourceRuleRemovalCount >= SOURCE_RULE_COMPACT_BATCH) compactSourceTaskRules();
    }
    sourceTaskRules.delete(task);
    task.sourceBuildRule = null;
    task.sourceBuildId = null;
    task.sourceMaskMode = null;
    task.sourceLastProgress = null;
    if (task.kind !== 'text') task.layerHiddenByEngine = false;
  }

  function compactSourceTaskRules() {
    if (!sourceDomStyleSheet) return;
    const active = [...sourceTaskRules.entries()];
    while (sourceDomStyleSheet.cssRules.length) sourceDomStyleSheet.deleteRule(sourceDomStyleSheet.cssRules.length - 1);
    for (const [task, entry] of active) {
      const selector = `[data-everiste-source-build-id="${entry.id}"]`;
      const index = sourceDomStyleSheet.cssRules.length;
      const ruleText = entry.mode === 'mask-image'
        ? `${selector}{mask-image:var(--everiste-source-mask,linear-gradient(transparent,transparent)) !important;-webkit-mask-image:var(--everiste-source-mask,linear-gradient(transparent,transparent)) !important;}`
        : `${selector}{clip-path:var(--everiste-source-clip,inset(0 100% 0 0)) !important;}`;
      sourceDomStyleSheet.insertRule(ruleText, index);
      entry.rule = sourceDomStyleSheet.cssRules[index];
      task.sourceBuildRule = entry.rule;
    }
    sourceRuleRemovalCount = 0;
  }

  function ensureSourceTypingHighlight() {
    if (!USE_SOURCE_RANGE_TYPING) return false;
    if (!sourceTypingHighlight) {
      try {
        sourceTypingHighlight = new window.Highlight();
        CSS.highlights.set('everisteNoirSourceTyping', sourceTypingHighlight);
      } catch (_) { sourceTypingHighlight = null; return false; }
    }
    ensureLayerVisibilityStyle();
    return true;
  }

  function applySourceTextMask(task) {
    if (!SOURCE_DOM_MODE || task?.kind !== 'text' || !task.parts?.length) return false;
    // The source text mask is required for both render paths. WebKit does not
    // use CSS Custom Highlights for typing, but its real source text must still
    // stay transparent while the measured DOM glyph overlay is active. Without
    // this shared mask the two renderers overlap and look like clipped/doubled
    // strokes during font changes and selection.
    ensureLayerVisibilityStyle();
    if (USE_SOURCE_RANGE_TYPING && !ensureSourceTypingHighlight()) return false;
    if (task.sourceTextOwners?.length) return true;
    const ownerStyles = new Map();
    for (const part of task.parts) {
      const owner = part.node?.parentElement;
      if (owner?.setAttribute && !ownerStyles.has(owner)) ownerStyles.set(owner, part.style);
    }
    const owners = [...ownerStyles.keys()];
    task.sourceTextOwners = owners;
    for (const owner of owners) {
      const ownerRule = ensureSourceTextOwnerRule(owner, ownerStyles.get(owner));
      if (!ownerRule) continue;
      setOwnerTypographyRule(ownerRule, 'typing');
      let tasksForOwner = sourceTextOwnerTasks.get(owner);
      if (!tasksForOwner) { tasksForOwner = new Set(); sourceTextOwnerTasks.set(owner, tasksForOwner); }
      tasksForOwner.add(task);
      owner.setAttribute('data-everiste-source-text-mask', 'true');
    }
    task.sourceVisibleCount = 0;
    task.sourceHighlightedRanges = task.sourceHighlightedRanges || new Set();
    task.layerHiddenByEngine = true;
    sourceTextTasks.add(task);
    return true;
  }

  function sourceCaretPoint(task, boundary) {
    const parts = task.parts || [];
    if (!parts.length) return null;
    const n = clamp(Math.round(boundary), 0, parts.length);
    const next = n < parts.length ? parts[n] : null;
    const previous = n > 0 ? parts[n - 1] : null;
    const part = next || previous;
    // setDocRect() already measured each grapheme's exact Range box. Reuse that
    // immutable blueprint during animation instead of querying live layout on
    // every frame; scroll/resize/font observers refresh the source geometry.
    const rect = next?.rect || next?.fallbackRect || previous?.rect || previous?.fallbackRect;
    if (!rect) return null;
    const rtl = part?.style?.direction === 'rtl';
    const x = next ? (rtl ? rect.x + rect.w : rect.x) : (rtl ? rect.x : rect.x + rect.w);
    return { x: x - scrollX, y: rect.y - scrollY, h: rect.h,
      fontSize: Number(part.style?.fontSize) || 16 };
  }

  function updateSourceTextReveal(task, revealCount, caretBoundary, state, renderTime) {
    if (!applySourceTextMask(task)) return false;
    const parts = task.parts || [];
    const previous = task.sourceVisibleCount || 0;
    const nextCount = clamp(Math.floor(revealCount), 0, parts.length);
    if (USE_WEBKIT_GLYPH_FALLBACK) {
      // Paint each measured source grapheme with an absolutely positioned DOM
      // glyph in the transparent renderer layer. This avoids WebKit's
      // incomplete Custom Highlight paint while leaving the source DOM tree,
      // line map and layout untouched. The same timeline drives the caret and
      // typing corrections; format/color commits restyle these glyphs live.
      const fallbackState = state && typeof state === 'object'
        ? { ...state, visibleCount: nextCount,
            caretFrontier: { ...(state.caretFrontier || {}), boundary: clamp(caretBoundary, 0, parts.length) } }
        : { visibleCount: nextCount, typingPhase: 'typing',
            caretFrontier: { boundary: clamp(caretBoundary, 0, parts.length) } };
      updateTypingMirror(task, fallbackState, renderTime);
      task.sourceVisibleCount = nextCount;
      return true;
    }
    for (let i = previous; i < nextCount; i++) {
      const range = parts[i]?.range;
      if (range) {
        try { sourceTypingHighlight.add(range); task.sourceHighlightedRanges.add(range); } catch (_) {}
      }
    }
    for (let i = nextCount; i < previous; i++) {
      const range = parts[i]?.range;
      if (range) {
        try { sourceTypingHighlight.delete(range); } catch (_) {}
        task.sourceHighlightedRanges.delete(range);
      }
    }
    task.sourceVisibleCount = nextCount;

    if (!task.sourceCaret && typingLayer && task.state !== 'done') {
      const caret = document.createElement('span');
      caret.className = 'noir-typing-caret';
      caret.setAttribute('aria-hidden', 'true');
      task.sourceCaret = caret;
      typingLayer.append(caret);
    }
    const caret = task.sourceCaret;
    const point = sourceCaretPoint(task, caretBoundary);
    if (caret && point && task.state !== 'done') {
      const h = Math.max(8, Math.min(point.h * .82, point.fontSize * .92));
      const caretLeft = `${point.x}px`;
      const caretTop = `${point.y + Math.max(0, (point.h - h) * .5)}px`;
      const caretHeight = `${h}px`;
      const caretVisibility = task.worker?.state === 'approach' ? 'hidden' : 'visible';
      const cached = task.sourceCaretLayout;
      if (!cached || cached.left !== caretLeft || cached.top !== caretTop || cached.height !== caretHeight) {
        caret.style.left = caretLeft;
        caret.style.top = caretTop;
        caret.style.height = caretHeight;
        task.sourceCaretLayout = { left: caretLeft, top: caretTop, height: caretHeight };
      }
      if (caret.style.visibility !== caretVisibility) caret.style.visibility = caretVisibility;
      const keyAction = ['insert', 'mistake', 'backspace'].includes(state?.current?.kind);
      if (keyAction || (state?.lastInputToken ?? -1) !== (task.sourceLastInputToken ?? -1)) task.sourceCaretLastInputAt = renderTime;
      task.sourceLastInputToken = state?.lastInputToken ?? -1;
      const idleFor = Math.max(0, renderTime - (task.sourceCaretLastInputAt || renderTime));
      const blinking = idleFor >= TYPE_CARET_IDLE_WAIT_MS && task.textMode !== 'words';
      caret.classList.toggle('is-blinking', blinking);
    }
    if (nextCount >= parts.length && task.state === 'done') clearSourceTextMask(task);
    return true;
  }

  function clearSourceTextMask(task) {
    if (!task) return;
    clearSourceFormatSelection(task);
    if (task.sourceHighlightedRanges && sourceTypingHighlight) {
      for (const range of task.sourceHighlightedRanges) {
        try { sourceTypingHighlight.delete(range); } catch (_) {}
      }
      task.sourceHighlightedRanges.clear();
    }
    for (const owner of task.sourceTextOwners || []) {
      const tasksForOwner = sourceTextOwnerTasks.get(owner);
      tasksForOwner?.delete(task);
      if (!tasksForOwner?.size) {
        owner.removeAttribute('data-everiste-source-text-mask');
        owner.removeAttribute('data-everiste-source-text-owner-id');
        sourceTextOwnerTasks.delete(owner);
        sourceTextOwnerRecords.delete(owner);
        sourceTextRuleRemovalCount++;
        if (sourceTextRuleRemovalCount >= SOURCE_TEXT_RULE_COMPACT_BATCH) compactSourceTextOwnerRules();
      }
    }
    task.sourceTextOwners = [];
    task.sourceVisibleCount = 0;
    task.sourceCaret?.remove();
    task.sourceCaret = null;
    task.sourceCaretLayout = null;
    sourceTextTasks.delete(task);
    task.layerHiddenByEngine = false;
  }

  function setTaskLayerHidden(task, hidden) {
    if (!task?.el?.setAttribute) return;
    if (SOURCE_DOM_MODE) {
      if (!hidden) {
        if (task.kind === 'text') clearSourceTextMask(task);
        else clearSourceElementMask(task);
        return;
      }
      if (task.kind === 'text') applySourceTextMask(task);
      else applySourceElementMask(task);
      return;
    }
    if (!livePageExposed || !incrementalBuildMode) return;
    if (task.kind === 'frame') {
      if (hidden) { ensureLayerVisibilityStyle(); task.el.setAttribute('data-everiste-swarm-frame-hidden', 'true'); }
      else task.el.removeAttribute('data-everiste-swarm-frame-hidden');
    } else {
      if (hidden) { ensureLayerVisibilityStyle(); task.el.setAttribute('data-everiste-swarm-layer-hidden', 'true'); }
      else task.el.removeAttribute('data-everiste-swarm-layer-hidden');
    }
    task.layerHiddenByEngine = !!hidden;
  }

  function clearTaskLayerHidden(task) {
    if (!task?.el?.removeAttribute) return;
    if (SOURCE_DOM_MODE) {
      if (task.kind === 'text') clearSourceTextMask(task);
      else clearSourceElementMask(task);
    }
    task.el.removeAttribute('data-everiste-swarm-layer-hidden');
    task.el.removeAttribute('data-everiste-swarm-frame-hidden');
    task.layerHiddenByEngine = false;
  }

  // Once the first viewport is exposed, every unfinished layer stays masked
  // until it enters the viewport and its own worker completes it. This prevents
  // off-screen sections from appearing fully designed before the visitor sees
  // an agent reconstruct them. The root itself is never masked.
  function hideUnfinishedTaskLayers(visibleOnly = false) {
    if (!SOURCE_DOM_MODE && (!livePageExposed || !incrementalBuildMode)) return 0;
    const source = visibleOnly ? visiblePaintTasks : tasks;
    let hidden = 0;
    for (const task of source) {
      if (!task || task.el === root || task.state === 'done') continue;
      setTaskLayerHidden(task, true);
      hidden++;
    }
    return hidden;
  }

  function taskInBuildViewport(task, margin = BUILD_VIEWPORT_MARGIN) {
    const r = task?.docRect;
    if (!r) return false;
    const mx = vw * margin;
    const my = vh * margin;
    const view = { x: scrollX - mx, y: scrollY - my, w: vw + mx * 2, h: vh + my * 2 };
    let intersects = r.x + r.w >= view.x && r.x <= view.x + view.w
      && r.y + r.h >= view.y && r.y <= view.y + view.h;
    if (!intersects) return false;
    const clip = task.clipRect;
    if (clip) {
      const cx = Math.max(view.x, clip.x), cy = Math.max(view.y, clip.y);
      const cr = Math.min(view.x + view.w, clip.x + clip.w), cb = Math.min(view.y + view.h, clip.y + clip.h);
      if (cr <= cx || cb <= cy) return false;
      intersects = r.x + r.w >= cx && r.x <= cr && r.y + r.h >= cy && r.y <= cb;
    }
    return intersects;
  }

  function exposeInitialViewport(t = now()) {
    if (initialViewportRecorded || destroyed) return false;
    // In source-DOM mode the original page is never hidden. This marker only
    // records when the initially restored viewport has finished its own tasks.
    const visible = tasks.filter((task) => taskInBuildViewport(task, .025));
    if (!visible.length || visible.some((task) => task.state !== 'done')) return false;
    releaseDistantAssignments();
    initialViewportRecorded = true;
    initialViewportExposedAt = t;
    initialViewportBuildDurationMs = Math.max(0, t - engineBootStartedAt);
    initialViewportTaskCount = visible.length;
    queueDirty = true;
    syncPhase('initial-viewport-built-in-place');
    emitEvent('viewportbuildcomplete', { taskCount: visible.length, renderMode: 'source-dom-in-place', handoffMode: 'none', morphTransitionCount: 0, scrollY });
    return true;
  }

  function setBuildingState(building) {
    // v6 never conceals the page root or a second page copy. aria-busy is the
    // only root-level state; individual source nodes are progressively clipped.
    if (SOURCE_DOM_MODE) {
      html.classList.remove('swarm-building');
      root.removeAttribute('data-everiste-swarm-hidden');
      if (building) root.setAttribute('aria-busy', 'true');
      else if (originalAriaBusy === null) root.removeAttribute('aria-busy');
      else root.setAttribute('aria-busy', originalAriaBusy);
      livePageExposed = true;
      incrementalBuildMode = true;
      return;
    }
    if (building && !livePageExposed) {
      html.classList.add('swarm-building');
      if (!rootVisibilityRule && document.head) {
        rootVisibilityRule = document.getElementById('noir-swarm-root-visibility');
        if (!rootVisibilityRule) {
          rootVisibilityRule = document.createElement('style');
          rootVisibilityRule.id = 'noir-swarm-root-visibility';
          rootVisibilityRule.textContent = '[data-everiste-swarm-hidden="true"]{visibility:hidden!important;pointer-events:none!important}';
          document.head.append(rootVisibilityRule);
        }
      }
      root.setAttribute('data-everiste-swarm-hidden', 'true');
    } else if (!building) {
      html.classList.remove('swarm-building');
      root.removeAttribute('data-everiste-swarm-hidden');
      livePageExposed = true;
    }
    if (root?.setAttribute) {
      if (building) root.setAttribute('aria-busy', 'true');
      else if (originalAriaBusy === null) root.removeAttribute('aria-busy');
      else root.setAttribute('aria-busy', originalAriaBusy);
    }
  }

  const rootStyle = getComputedStyle(document.documentElement);
  const cssVar = (name, fallback) => rootStyle.getPropertyValue(name).trim() || fallback;
  const swarmHint = (el) => el?.getAttribute?.('data-swarm') || '';
  const buildHint = (el) => el?.getAttribute?.('data-cs') || '';
  const BUILD_TEXT_COLOR_OVERRIDE = (typeof config.buildTextColor === 'string'
    && /^#[0-9a-f]{6}$/i.test(config.buildTextColor)) ? config.buildTextColor : null;
  const LIGHT_BUILD_TEXT_COLOR = /^#[0-9a-f]{6}$/i.test(String(config.lightBuildTextColor || ''))
    ? config.lightBuildTextColor : '#111111';
  const DARK_BUILD_TEXT_COLOR = /^#[0-9a-f]{6}$/i.test(String(config.darkBuildTextColor || ''))
    ? config.darkBuildTextColor : '#FFFFFF';
  function normalizeThemeName(value) {
    const name = String(value || '').trim().toLowerCase();
    if (name === 'dark' || name === 'night' || name === 'magic') return 'dark';
    if (name === 'light' || name === 'day' || name === 'mathematics') return 'light';
    return null;
  }
  function detectThemeName() {
    const sources = [html, document.body, root].filter(Boolean);
    for (const node of sources) {
      const explicit = normalizeThemeName(node.getAttribute?.('data-theme')
        || node.getAttribute?.('data-color-mode') || node.getAttribute?.('data-mode'));
      if (explicit) return explicit;
      const classes = typeof node.className === 'string' ? node.className : '';
      if (/(?:^|\s)(?:dark|dark-mode|theme-dark)(?:\s|$)/i.test(classes)) return 'dark';
      if (/(?:^|\s)(?:light|light-mode|theme-light)(?:\s|$)/i.test(classes)) return 'light';
    }
    const schemeTokens = String(getComputedStyle(html).colorScheme || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (schemeTokens.includes('dark') && schemeTokens.includes('light')) {
      return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light';
    }
    if (schemeTokens.includes('dark')) return 'dark';
    if (schemeTokens.includes('light')) return 'light';
    for (const node of [root, document.body, html].filter(Boolean)) {
      const background = parseCssColor(getComputedStyle(node).backgroundColor);
      const luminance = colorLuminance(background);
      if (background && background.a > .82 && luminance != null) return luminance < .38 ? 'dark' : 'light';
    }
    return 'light';
  }
  let activeThemeName = detectThemeName();
  let activeBuildTextColor = BUILD_TEXT_COLOR_OVERRIDE
    || (activeThemeName === 'dark' ? DARK_BUILD_TEXT_COLOR : LIGHT_BUILD_TEXT_COLOR);
  const getBuildTextColor = () => activeBuildTextColor;
  let pageTypoAssigned = false;
  const TEXT_EMPHASIS_DISTANCE = clamp(Number(config.textEmphasisColorDistance) || .075, .025, .35);
  const palette = {
    paper: cssVar('--paper', '#11110f'),
    ink: cssVar('--ink', '#e9e5dc'),
    muted: cssVar('--muted', '#928f87'),
    line: cssVar('--line', '#35342f'),
    accent: cssVar('--accent', '#b6a58a'),
    guide: '#c56f64',
    selection: '#9b91cf',
    placeholder: '#292823'
  };

  // The viewport-edge ruler is a persistent instrument, not a theme surface.
  // Keep its paper/sepia palette identical in Mathematics and Magic modes so
  // theme transitions never recolor the measurement scale or its labels.
  const RULER_PALETTE = Object.freeze({
    panel: 'rgba(236,232,221,.965)',
    edge: 'rgba(158,142,111,.68)',
    text: 'rgba(67,58,44,.92)',
    majorTick: 'rgba(124,105,75,.92)',
    minorTick: 'rgba(170,151,119,.78)',
    marker: 'rgba(139,108,61,.94)',
    markerFill: 'rgba(214,192,150,.98)'
  });

  const FONT_HINTS = {
    serif: cssVar('--serif', '"Cormorant Garamond", Georgia, serif'),
    sans: cssVar('--sans', 'Manrope, Arial, sans-serif'),
    mono: cssVar('--mono', '"IBM Plex Mono", monospace')
  };
  const TEXT_SELECTOR = [
    'h1','h2','h3','h4','h5','h6','p','a','button','label','li',
    'blockquote','figcaption','summary','dt','dd','th','td','legend',
    'caption','pre','address','small','time','mark','code','strong','em','b','i','cite','q','abbr','samp','output'
  ].join(',');
  const BLOCK_TEXT_TAGS = new Set([
    'H1','H2','H3','H4','H5','H6','P','LI','BLOCKQUOTE','FIGCAPTION',
    'SUMMARY','DT','DD','TH','TD','LEGEND','CAPTION','PRE','ADDRESS'
  ]);
  const INLINE_TEXT_TAGS = new Set(['A','SMALL','TIME','MARK','CODE','STRONG','EM','B','I','CITE','Q','ABBR','SAMP','OUTPUT']);
  const FRAME_TAGS = new Set(['HEADER','NAV','SECTION','ARTICLE','ASIDE','FOOTER','FORM','FIGURE']);
  const MEDIA_TAGS = new Set(['IMG','SVG','VIDEO','CANVAS','IFRAME']);
  const CONTROL_TAGS = new Set(['INPUT','TEXTAREA','SELECT','PROGRESS','METER']);
  const IGNORE_SELECTOR = 'script,style,noscript,template,[data-swarm-ignore],[data-cs-ignore],[data-swarm="ignore"],[data-cs="skip"],[hidden],.sr-only,.visually-hidden';
  const MAX_TASKS = clamp(Number(config.maxTasks) || 5000, 64, 8000);
  const MAX_DISCOVERY_NODES = clamp(Number(config.maxDiscoveryNodes) || 60000, 1000, 100000);
  const MAX_DOCUMENT_HEIGHT = 40000; // Used to classify long-page scheduling bands.
  const MAX_ASSIGNMENT_CANDIDATES = 128;
  const LOOKAHEAD_MIN = 120;
  const VIEWPORT_TRIGGER = clamp(Number(config.trigger) || 1.0, 0.75, 1.08);
  const BUILD_VIEWPORT_MARGIN = clamp(Number(config.buildViewportMargin) || .035, 0, .12);
  const BASE_WORKERS = clamp(Number(config.workers) || (smallViewport ? 3 : 5), 2, smallViewport ? 6 : 8);
  const MAX_WORKERS = clamp(Number(config.maxWorkers) || (smallViewport ? 6 : 10), BASE_WORKERS, smallViewport ? 8 : 12);
  const AGENT_SPEED_MULTIPLIER = clamp(Number(config.agentSpeed) || 2.8, .8, 3.2);

  let vw = innerWidth;
  let vh = innerHeight;
  let dpr = Math.min(devicePixelRatio || 1, 2);
  let canvas = null;
  let legacyCanvasContentPaintCount = 0;
  // Counts canvas-only copy-tool marks; it never counts or paints page content.
  let copyToolPaintCount = 0;
  // Counts temporary selection rectangles for source-anchored WebKit text runs.
  let sourceFormatSelectionPaintCount = 0;
  let canvasToolPaintCount = 0;
  let cropGridPaintCount = 0;
  let dimensionCalloutPaintCount = 0;
  let penToolPaintCount = 0;
  let textToolbarPaintCount = 0;
  let baselineGuidePaintCount = 0;
  let constructionArcPaintCount = 0;
  let frameGridPaintCount = 0;
  let ambientGeometryFrameCount = 0;
  let themeTransitionCount = 0;
  let themeTransitionFrameCount = 0;
  let ctx = null;
  let overlayHost = null;
  let overlayShadow = null;
  let typingLayer = null;
  let typingCss = null;
  let raf = 0;
  let lastFrame = now();
  let lastScroll = scrollY;
  let lastScrollX = scrollX;
  let lastScrollAt = now();
  let lastDiscoveryBand = Math.floor(scrollY / Math.max(900, innerHeight * .85));
  // A page band is indexed once. Repeated wheel/trackpad events inside the same
  // band must never rebuild the task graph. Previously that happened on every
  // band transition and caused completed layers to blink or re-enter the queue.
  const discoveredBands = new Set([lastDiscoveryBand]);
  let scrollVelocity = 0;
  let pointerClientX = -1;
  let pointerClientY = -1;
  let pointerLastAt = 0;
  let scrollDirection = 1;
  let frontier = scrollY + vh * VIEWPORT_TRIGGER + LOOKAHEAD_MIN;
  let tempo = 1;
  let speedMultiplier = clamp(Number(config.speed) || 1, .5, 4);
  let tasks = [];
  let paintTasks = [];
  let visiblePaintTasks = [];
  let paintBands = new Map();
  let stickyPaintTasks = [];
  let paintBandHeight = Math.max(900, innerHeight * 1.7);
  let visibleCandidateCount = 0;
  let visibleCache = { x: NaN, y: NaN, w: 0, h: 0 };
  let availableQueue = [];
  let queueDirty = true;
  let taskIndex = new Map();
  let queryRootsCache = null;
  const queryElementCache = new Map(); // scope -> { items: append-only element list, members: live membership set }
  const pendingDiscoveryElements = new Set(); // newly inserted off-window nodes get one priority discovery pass
  const indexedRootSet = new Set();
  let indexedDiscoveryNodes = 0;
  let workers = [];
  let completed = 0;
  let activeCount = 0;
  let finished = false;
  let finishing = false;
  let revealing = false;
  let revealStartedAt = 0;
  let livePageExposed = false;
  let incrementalBuildMode = false;
  let finishSnapshotValid = false;
  let finishSnapshotCanvas = null;
  let finishSnapshotCtx = null;
  let rootVisibilityRule = null;
  let layerVisibilityStyle = null;
  let themeColorStyleElement = null;
  let themeTransition = null;
  let sourceDomStyleElement = null;
  let sourceDomStyleSheet = null;
  let sourceTaskRuleId = 0;
  const sourceTaskRules = new Map();
  let sourceRuleRemovalCount = 0;
  const SOURCE_RULE_COMPACT_BATCH = 48;
  const sourceTextOwnerTasks = new WeakMap();
  const sourceTextOwnerRecords = new Map();
  let sourceTextStyleElement = null;
  let sourceTextStyleSheet = null;
  let sourceTextOwnerRuleId = 0;
  let sourceTextRuleRemovalCount = 0;
  const SOURCE_TEXT_RULE_COMPACT_BATCH = 48;
  const sourceTextTasks = new Set();
  let sourceTypingHighlight = null;
  let sourceFormatHighlight = null;
  let initialViewportRecorded = false;
  let initialViewportExposedAt = 0;
  let initialViewportBuildDurationMs = 0;
  let engineBootStartedAt = now();
  let initialViewportTaskCount = 0;
  let typoTaskCount = 0;
  // Font-fit overrides are scoped to text tasks and applied through a dedicated
  // stylesheet. This avoids mutating author inline styles or triggering the
  // content MutationObserver when a font changes its line wrapping.
  let fontWrapStyleElement = null;
  let fontWrapStyleSheet = null;
  let fontWrapRuleCounter = 0;
  let fontWrapFitCount = 0;
  const fontWrapFitEntries = new Map();
  // Text-color edits are committed through a scoped stylesheet rather than
  // inline styles. Original computed colors are retained so task signatures
  // and font metrics remain stable across incremental graph refreshes.
  let textColorStyleElement = null;
  let textColorStyleSheet = null;
  let textColorRuleCounter = 0;
  const textColorEntries = new Map();
  const textColorElementStates = new WeakMap();
  const textColorTouchedElements = new Set();
  const textColorOriginals = new WeakMap();
  let textColorAppliedCount = 0;
  let textColorPreservedCount = 0;
  let textColorReviewCount = 0;
  let sharedTextPalette = null;
  const revealDuration = 0; // v6 renders the original DOM in place; no clone handoff exists.
  let ambientMode = false;
  let ambientStartedAt = 0;
  let ambientMotes = [];
  let ambientCenter = { x: scrollX + vw - 42, y: scrollY + vh - 48 };
  let finishStartedAt = 0;
  let finishDuration = 2240;
  let finishSparks = [];
  let finishRevealTimer = 0;
  let finishCooldownUntil = 0;
  let studioStartedAt = now();
  let rulerVisible = false;
  let rulerProgress = 0;
  let rulerGeometry = null;
  let rulerLastNeedAt = 0;
  let rulerLastUpdateAt = 0;
  const rulerShellMeasureCount = 0;
  let destroyed = false;
  let mutationTimer = 0;
  let isRefreshing = false;
  let refreshCount = 0;
  let lastRefreshMs = 0;
  let ignoredMutationCount = 0;
  let coalescedMutationCount = 0;
  let nestedScrollCount = 0;
  let geometryMeasureCount = 0;
  const regionLastStarted = new Map();
  // Only tasks with an active or recently completed ruler guide enter this registry.
  // This avoids filtering and sorting the entire (potentially 5,000-node) task graph
  // on every paint frame while preserving newest-first guide selection.
  const recentGuideTasks = new Set();
  const editorActiveWorkerScratch = [];
  const teamCoordinationGroups = new Map();
  let taskAncestors = new WeakSet();
  let engineApi = null;
  let lastReportedPhase = 'booting';
  let lastIdlePaintAt = 0;
  let frameSamples = 0;
  let frameTimeTotal = 0;
  let lastFrameCost = 0;
  let taskStarts = 0;
  let taskCompletions = 0;
  let assetObserver = null;
  const observedLazyAssets = new WeakSet();
  const eventHandlers = new Map();
  const originalAriaBusy = root.getAttribute?.('aria-busy');
  let resizeObserver = null;
  let mutationObserver = null;
  let themeObserver = null;
  let systemThemeMedia = null;
  const fontPromises = new Map();
  let fontWarmupPromise = null;
  const glyphMetricCache = new Map();
  let lastPaintAt = 0;
  let paused = false;
  const normalizeFontName = (name) => String(name || '').replace(/^['"]|['"]$/g, '').trim().toLowerCase();
  const fontFaceNames = () => [...(document.fonts || [])]
    .filter((face) => face.status === 'loaded')
    .map((face) => normalizeFontName(face.family));

  const observedRoots = new WeakSet();

  function ensureCanvas() {
    if (canvas) return;
    overlayHost = document.createElement('div');
    overlayHost.className = 'noir-swarm-overlay-host';
    Object.assign(overlayHost.style, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      zIndex: '2147483000', pointerEvents: 'none', display: 'block',
      contain: 'strict', isolation: 'isolate'
    });
    overlayShadow = overlayHost.attachShadow ? overlayHost.attachShadow({ mode: 'open' }) : overlayHost;
    if (overlayShadow !== overlayHost) {
      const reset = document.createElement('style');
      reset.textContent = `
        :host { all: initial; position: fixed; inset: 0; width: 100vw; height: 100vh;
          display: block; pointer-events: none; z-index: 2147483000; contain: strict; }
        canvas { display: block; position: absolute; inset: 0; width: 100%; height: 100%;
          margin: 0; padding: 0; border: 0; max-width: none; max-height: none;
          pointer-events: none; background: transparent; }
      `;
      overlayShadow.append(reset);
    }
    canvas = document.createElement('canvas');
    canvas.className = 'noir-swarm-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%',
      zIndex: '1', pointerEvents: 'none', display: 'block', opacity: '1',
      transition: 'none', contain: 'strict'
    });
    ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) throw new Error('Canvas 2D context is unavailable');
    finishSnapshotCanvas = null;
    finishSnapshotCtx = null;
    typingLayer = document.createElement('div');
    typingLayer.className = 'noir-swarm-typing-layer';
    Object.assign(typingLayer.style, {
      position: 'absolute', inset: '0', zIndex: '2', pointerEvents: 'none',
      overflow: 'visible', contain: 'layout style'
    });
    typingCss = document.createElement('style');
    typingCss.textContent = `
      /* WebKit-only source-anchored glyph fallback; never a cloned page tree. */
      .noir-typing-selection-layer { position:absolute !important; inset:0 !important;
        overflow:visible !important; pointer-events:none !important; z-index:1 !important; }
      .noir-typing-selection-rect { position:absolute !important; display:block !important;
        box-sizing:border-box !important; margin:0 !important; padding:0 !important;
        border:0 !important; border-radius:2px !important; pointer-events:none !important;
        background:rgba(91,132,170,.82) !important; }
      .noir-typing-glyph { position:absolute !important; display:inline-block !important;
        box-sizing:content-box !important; margin:0 !important; padding:0 !important;
        border:0 !important; background-color:transparent !important; background-clip:padding-box;
        overflow:visible !important; clip-path:none !important; contain:none !important;
        pointer-events:none !important; z-index:2 !important; -webkit-font-smoothing:antialiased; }
      /* The insertion caret is shared by source-range and glyph fallback paths. */
      .noir-typing-caret { display:block !important; box-sizing:content-box !important;
        width:0 !important; min-width:0 !important; max-width:0 !important;
        height:.82em; padding:0 !important; margin:0 !important;
        border:0 !important; border-left:1.5px solid var(--dot-swarm-build-text-color, #111111) !important; border-radius:0 !important;
        background:transparent !important; color:var(--dot-swarm-build-text-color, #111111) !important; opacity:1;
        line-height:1 !important; pointer-events:none !important;
        position:absolute !important; z-index:5 !important; box-shadow:none !important; transform:none !important; }
      .noir-typing-caret.is-blinking { animation:noir-word-caret-blink 1060ms steps(1,end) infinite !important; }
      @keyframes noir-word-caret-blink { 0%,49.999%{opacity:1} 50%,100%{opacity:0} }
    `;
    overlayShadow.append(canvas, typingLayer, typingCss);
    // Keep the renderer outside BODY so a host page that temporarily suppresses
    // its content during reconstruction cannot hide the reconstruction canvas.
    // This also prevents BODY opacity from multiplying the overlay's opacity.
    document.documentElement.append(overlayHost);
    resizeCanvas();
  }

  function removeOverlay() {
    for (const task of tasks || []) { destroyTypingMirror(task); clearSourceTextMask(task); clearSourceElementMask(task); }
    sourceDomStyleElement?.remove(); sourceDomStyleElement = null; sourceDomStyleSheet = null; sourceTaskRules.clear();
    sourceTextStyleElement?.remove(); sourceTextStyleElement = null; sourceTextStyleSheet = null; sourceTextOwnerRecords.clear();
    if (sourceTypingHighlight && window.CSS?.highlights) CSS.highlights.delete('everisteNoirSourceTyping');
    if (sourceFormatHighlight && window.CSS?.highlights) CSS.highlights.delete('everisteNoirSourceFormatSelection');
    sourceTypingHighlight = null; sourceFormatHighlight = null; sourceTextTasks.clear();
    if (overlayHost) overlayHost.remove();
    else if (canvas) canvas.remove();
    overlayHost = null;
    overlayShadow = null;
    typingLayer = null;
    typingCss = null;
    canvas = null;
    ctx = null;
    finishSnapshotCanvas = null;
    finishSnapshotCtx = null;
    finishSnapshotValid = false;
  }

  function canvasFontMetrics(text, fontPx, style = {}, familyOverride = '') {
    const size = Math.max(.1, Number(fontPx) || 16);
    const family = familyOverride || style.family || 'Arial, sans-serif';
    const weight = style.weight || '400';
    const fontStyle = style.fontStyle || 'normal';
    try {
      ctx.save();
      ctx.font = `${fontStyle} ${weight} ${size}px ${family}`;
      if ('fontKerning' in ctx) ctx.fontKerning = style.fontKerning || 'auto';
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${Number(style.letterSpacing) || 0}px`;
      if ('wordSpacing' in ctx) ctx.wordSpacing = `${Number(style.wordSpacing) || 0}px`;
      if ('fontStretch' in ctx && style.fontStretch) ctx.fontStretch = canvasStretchValue(style.fontStretch);
      if ('fontVariantCaps' in ctx) ctx.fontVariantCaps = style.fontVariantCaps || 'normal';
      if ('textRendering' in ctx && style.textRendering) ctx.textRendering = style.textRendering;
      const metrics = ctx.measureText(text || 'Mg');
      ctx.restore();
      return {
        width: Math.max(0, Number(metrics.width) || 0),
        ascent: Number(metrics.fontBoundingBoxAscent) || size * .78,
        descent: Number(metrics.fontBoundingBoxDescent) || size * .22,
        actualAscent: Number(metrics.actualBoundingBoxAscent) || size * .72,
        actualDescent: Number(metrics.actualBoundingBoxDescent) || size * .18
      };
    } catch (_) {
      try { ctx.restore(); } catch (_) {}
      return { width: size * .55, ascent: size * .78, descent: size * .22, actualAscent: size * .72, actualDescent: size * .18 };
    }
  }

  function sourceBaselineY(part, anchor) {
    const sourceSize = Math.max(.1, Number(part?.style?.fontSize) || 16);
    const metrics = canvasFontMetrics('Mg', sourceSize, part?.style || {});
    const metricsHeight = metrics.ascent + metrics.descent;
    const leading = (Math.max(1, anchor?.h || sourceSize) - metricsHeight) * .5;
    return (anchor?.y || 0) + leading + metrics.ascent;
  }

  function inputBaselineOffset(fontPx, style = {}, familyOverride = '') {
    const size = Math.max(.1, Number(fontPx) || 16);
    const metrics = canvasFontMetrics('Mg', size, style, familyOverride || style.family || SITE_DEFAULT_FONT_FAMILY);
    return (size - (metrics.ascent + metrics.descent)) * .5 + metrics.ascent;
  }

  function positionTypingGlyph(task, mirror, entry) {
    if (!task || !mirror || !entry?.el?.isConnected) return;
    const anchor = sourceAnchorRect(task, mirror, entry.index);
    if (!anchor) return;
    const part = task.parts[entry.index];
    const node = entry.el;
    const fontPx = Math.max(.1, Number(entry.fontSize) || Number(part?.style?.fontSize) || 16);
    const renderStyle = entry.renderStyle || {
      family: SITE_DEFAULT_FONT_FAMILY, weight: '400', fontStyle: 'normal',
      fontKerning: 'auto', letterSpacing: 0, wordSpacing: 0
    };
    // Re-measure with the actual browser font after every face/weight/style
    // change. The old fallback-face scale was retained after font commit, which
    // made some glyphs look cut and then acquire extra strokes once WebKit/font
    // fallback settled. No transition is used: one measured geometry commit.
    node.style.transform = 'none';
    const naturalWidth = Math.max(0, node.getBoundingClientRect().width || 0);
    const fallbackWidth = measureSourceGlyphAdvance(part, renderStyle);
    const measuredWidth = naturalWidth > .05 ? naturalWidth : fallbackWidth;
    const scaleX = anchor.w > .05 && measuredWidth > .05
      ? clamp(anchor.w / measuredWidth, .05, 20) : 1;
    const baseline = sourceBaselineY(part, anchor);
    const top = baseline - inputBaselineOffset(fontPx, renderStyle, renderStyle.family);
    entry.baselineY = baseline;
    entry.currentFontPx = fontPx;
    entry.fitX = scaleX;
    entry.naturalWidth = measuredWidth;
    node.style.left = `${anchor.x}px`;
    node.style.top = `${top}px`;
    node.style.fontSize = `${fontPx}px`;
    node.style.lineHeight = `${fontPx}px`;
    node.style.height = `${fontPx}px`;
    node.style.transformOrigin = 'left center';
    node.style.transform = `scaleX(${scaleX})`;
    node.dataset.noirAnchorWidth = String(anchor.w);
    node.dataset.noirNaturalWidth = String(measuredWidth);
    node.dataset.noirFitScale = String(scaleX);
    node.dataset.noirFitFamily = String(renderStyle.family || SITE_DEFAULT_FONT_FAMILY);
    const finalWidth = node.getBoundingClientRect().width;
    entry.fitErrorPx = Math.abs(finalWidth - anchor.w);
    mirror.anchorErrorPx = Math.max(mirror.anchorErrorPx || 0,
      Math.abs(node.getBoundingClientRect().left - anchor.x));
    mirror.maxGlyphFitErrorPx = Math.max(mirror.maxGlyphFitErrorPx || 0, entry.fitErrorPx || 0);
    mirror.geometryRefitCount = (mirror.geometryRefitCount || 0) + 1;
    entry.needsGeometryFit = false;
  }

  function countSourceTextLines(anchorRects, fontSize = 16) {
    const centers = anchorRects.filter(Boolean).map((r) => r.y + r.h * .5).sort((a, b) => a - b);
    if (!centers.length) return 0;
    const tolerance = Math.max(2.5, fontSize * .22);
    const lines = [];
    for (const center of centers) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.center - center) <= tolerance) {
        last.center = (last.center * last.count + center) / (last.count + 1);
        last.count++;
      } else lines.push({ center, count: 1 });
    }
    return lines.length;
  }

  function sourceAnchorRect(task, mirror, index) {
    const part = task.parts?.[index];
    if (!part) return null;
    const dynamic = !!(task.sticky || task.scrollAncestors?.length);
    const captured = mirror?.anchorRects?.[index];
    const live = dynamic ? (part.rect || part.fallbackRect || captured) : captured;
    if (!live) return null;
    // Ordinary document scrolling is projected once by the wrapper transform.
    // Keep every glyph/caret in the same immutable document-space coordinate
    // system so WebKit never repositions hundreds of individual spans on scroll.
    const offsetX = dynamic ? scrollX : (mirror?.baseScrollX ?? scrollX);
    const offsetY = dynamic ? scrollY : (mirror?.baseScrollY ?? scrollY);
    return {
      x: live.x - offsetX,
      y: live.y - offsetY,
      w: Math.max(0, live.w || 0),
      h: Math.max(1, live.h || 1)
    };
  }

  function sourceGlyphText(part) {
    const raw = String(part?.text || '');
    const mode = part?.style?.textTransform || 'none';
    if (mode === 'uppercase') return raw.toLocaleUpperCase();
    if (mode === 'lowercase') return raw.toLocaleLowerCase();
    if (mode === 'capitalize') return raw.replace(/(^|[\s\u00a0])([\p{L}])/gu, (_, lead, letter) => lead + letter.toLocaleUpperCase());
    return raw;
  }

  function measureSourceGlyphAdvance(part, styleOverride = null) {
    const style = styleOverride || part?.style || {};
    const size = Math.max(.1, Number(part?.style?.fontSize) || 16);
    const text = sourceGlyphText(part);
    if (!text || /^\s+$/u.test(text)) return 0;
    const family = style.family || style.fontFamily || SITE_DEFAULT_FONT_FAMILY;
    const cacheKey = [family, style.weight || '400', style.fontStyle || 'normal', size,
      style.fontStretch || 'normal', style.fontKerning || 'auto', style.letterSpacing || 0,
      style.wordSpacing || 0, style.fontVariant || 'normal', style.fontVariantCaps || 'normal', text].join('|');
    const cached = glyphMetricCache.get(cacheKey);
    if (cached != null) return cached;
    const width = canvasFontMetrics(text, size, { ...style, family }).width;
    const safe = Math.max(.1, width || 0);
    if (glyphMetricCache.size > 6000) glyphMetricCache.clear();
    glyphMetricCache.set(cacheKey, safe);
    return safe;
  }

  function typingGlyphStyleForPart(task, index) {
    const part = task.parts[index];
    const authored = part?.style || {};
    const run = formatRunForPart(task, index);
    const formatted = !!run?.applied;
    const requestedFamily = authored.family || authored.fontFamily || SITE_DEFAULT_FONT_FAMILY;
    const familyNeedsLoad = normalizeFontFamily(requestedFamily) !== normalizeFontFamily(SITE_DEFAULT_FONT_FAMILY);
    // A late webfont must never replace a visible fallback mid-glyph. Hold the
    // site-default face until the coordinated FontFaceSet transaction confirms
    // the authored face; then refit the same glyph node in place.
    const family = formatted && (!familyNeedsLoad || task.fontReady)
      ? requestedFamily : SITE_DEFAULT_FONT_FAMILY;
    const colorReview = reviewForPart(task, index);
    const color = formatted
      ? (textPartRenderColor(task, index) || authored.color || getBuildTextColor())
      : (textPartRenderColor(task, index) || getBuildTextColor());
    const formatSelected = !!(run?.selected && !run?.applied);
    const colorSelected = !!(colorReview?.active && colorReview.stage === 'selecting-text');
    return {
      family,
      weight: formatted ? (authored.weight || '400') : '400',
      fontStyle: formatted ? (authored.fontStyle || 'normal') : 'normal',
      fontVariant: formatted ? (authored.fontVariant || 'normal') : 'normal',
      fontVariantCaps: formatted ? (authored.fontVariantCaps || 'normal') : 'normal',
      fontVariantLigatures: formatted ? (authored.fontVariantLigatures || 'normal') : 'none',
      fontVariantNumeric: formatted ? (authored.fontVariantNumeric || 'normal') : 'normal',
      fontStretch: formatted ? (authored.fontStretch || 'normal') : 'normal',
      fontKerning: formatted ? (authored.fontKerning || 'auto') : 'auto',
      fontOpticalSizing: formatted ? (authored.fontOpticalSizing || 'auto') : 'auto',
      fontVariationSettings: formatted ? (authored.fontVariationSettings || 'normal') : 'normal',
      fontFeatureSettings: formatted ? (authored.fontFeatureSettings || 'normal') : 'normal',
      fontSynthesis: formatted ? (authored.fontSynthesis || 'weight style small-caps') : 'none',
      fontSizeAdjust: formatted ? (authored.fontSizeAdjust || 'none') : 'none',
      fontSize: Number(authored.fontSize) || 16,
      color,
      textDecoration: formatted ? (authored.textDecoration || 'none') : 'none',
      textShadow: formatted ? (authored.textShadow || 'none') : 'none',
      letterSpacing: formatted ? (authored.letterSpacing ?? 0) : 0,
      wordSpacing: formatted ? (authored.wordSpacing ?? 0) : 0,
      textRendering: formatted ? (authored.textRendering || 'auto') : 'auto',
      textTransform: authored.textTransform || 'none',
      direction: authored.direction || 'ltr',
      writingMode: authored.writingMode || 'horizontal-tb',
      textOrientation: authored.textOrientation || 'mixed',
      unicodeBidi: authored.unicodeBidi || 'normal',
      selectionColor: colorSelected ? 'rgba(70, 112, 151, .58)'
        : formatSelected ? 'rgba(82, 128, 170, .74)' : 'transparent',
      selectionActive: colorSelected || formatSelected,
      formatted,
      formatRun: run || null
    };
  }

  function applyTypingGlyphStyle(task, index, node, entry) {
    if (!task || !node || !entry) return false;
    const style = typingGlyphStyleForPart(task, index);
    const styleKey = [style.family, style.weight, style.fontStyle, style.color,
      style.textDecoration, style.textShadow, style.letterSpacing, style.wordSpacing,
      style.fontVariant, style.fontVariantCaps, style.fontVariantLigatures,
      style.fontVariantNumeric, style.fontStretch, style.fontKerning,
      style.fontOpticalSizing, style.fontVariationSettings, style.fontFeatureSettings,
      style.fontSynthesis, style.fontSizeAdjust, style.textRendering, style.textTransform,
      style.direction, style.writingMode, style.textOrientation, style.unicodeBidi,
      style.selectionColor].join('|');
    if (entry.styleKey === styleKey) return false;
    Object.assign(node.style, {
      color: style.color,
      webkitTextFillColor: style.color,
      fontFamily: style.family,
      fontWeight: style.weight,
      fontStyle: style.fontStyle,
      fontVariant: style.fontVariant,
      fontVariantCaps: style.fontVariantCaps,
      fontVariantLigatures: style.fontVariantLigatures,
      fontVariantNumeric: style.fontVariantNumeric,
      fontStretch: style.fontStretch,
      fontKerning: style.fontKerning,
      fontOpticalSizing: style.fontOpticalSizing,
      fontVariationSettings: style.fontVariationSettings,
      fontFeatureSettings: style.fontFeatureSettings,
      fontSynthesis: style.fontSynthesis,
      fontSizeAdjust: style.fontSizeAdjust,
      letterSpacing: `${Number(style.letterSpacing) || 0}px`,
      wordSpacing: `${Number(style.wordSpacing) || 0}px`,
      textDecoration: style.textDecoration,
      textDecorationColor: style.color,
      textShadow: style.textShadow,
      textRendering: style.textRendering,
      textTransform: 'none',
      direction: style.direction,
      writingMode: style.writingMode,
      textOrientation: style.textOrientation,
      unicodeBidi: style.unicodeBidi,
      backgroundColor: USE_WEBKIT_GLYPH_FALLBACK ? 'transparent' : style.selectionColor,
      borderRadius: '0px',
      backgroundClip: 'padding-box'
    });
    entry.styleKey = styleKey;
    entry.renderStyle = style;
    entry.needsGeometryFit = true;
    entry.styleTransitionCount = (entry.styleTransitionCount || 0) + 1;
    return true;
  }

  function createTypingGlyph(task, mirror, index, text = null) {
    const part = task.parts[index];
    const anchor = sourceAnchorRect(task, mirror, index);
    if (!part || !anchor) return null;
    let node = mirror.glyphNodes[index];
    const requestedText = text == null ? sourceGlyphText(part) : String(text);
    if (!node) {
      node = document.createElement('span');
      node.className = 'noir-typing-glyph';
      node.setAttribute('aria-hidden', 'true');
      node.dataset.noirSourceIndex = String(index);
      const fontSize = Math.max(.1, Number(part.style?.fontSize) || 16);
      const entry = { el: node, fontSize, index, fitX: 1, baselineY: 0, currentFontPx: fontSize,
        renderStyle: null, styleKey: '', needsGeometryFit: true, fitErrorPx: 0, measuredText: requestedText };
      Object.assign(node.style, {
        position: 'absolute', display: 'inline-block', boxSizing: 'content-box',
        left: `${anchor.x}px`, top: `${anchor.y}px`,
        margin: '0', padding: '0', border: '0',
        fontSize: `${fontSize}px`, lineHeight: `${fontSize}px`, height: `${fontSize}px`,
        fontFamily: SITE_DEFAULT_FONT_FAMILY,
        fontWeight: '400', fontStyle: 'normal', fontVariant: 'normal',
        color: getBuildTextColor(), webkitTextFillColor: getBuildTextColor(),
        textDecoration: 'none', textShadow: 'none',
        letterSpacing: '0px', wordSpacing: '0px',
        whiteSpace: 'pre', textTransform: 'none', visibility: 'visible',
        pointerEvents: 'none', zIndex: '2', overflow: 'visible', transform: 'none', transformOrigin: 'left center'
      });
      node.dataset.sourceFontSize = String(fontSize);
      node.dataset.fontSizeLocked = 'true';
      node.dataset.sourceHeading = String(task.visual?.heading === true);
      // Set text before style and geometry measurement. WebKit can otherwise
      // measure an empty inline-block, then reveal a wider glyph after commit.
      node.textContent = requestedText;
      applyTypingGlyphStyle(task, index, node, entry);
      mirror.wrapper.append(node);
      mirror.glyphNodes[index] = node;
      mirror.glyphEntries.push(entry);
      mirror.glyphEntryByIndex.set(index, entry);
      positionTypingGlyph(task, mirror, entry);
      const renderedFontPx = parseFloat(getComputedStyle(node).fontSize) || 0;
      task.typingFontAudit?.set(String(fontSize), {
        sourceFontPx: Number(entry.fontSize) || 0,
        renderedFontPx,
        sourceIndex: index
      });
    } else {
      const entry = mirror.glyphEntryByIndex.get(index);
      if (entry) {
        if (node.textContent !== requestedText) {
          node.textContent = requestedText;
          entry.measuredText = requestedText;
          entry.needsGeometryFit = true;
        }
        const changed = applyTypingGlyphStyle(task, index, node, entry);
        if (changed || entry.needsGeometryFit) positionTypingGlyph(task, mirror, entry);
      } else {
        node.textContent = requestedText;
      }
    }
    return node;
  }

  function anchoredCaretPosition(task, mirror, boundary) {
    const count = task.parts.length;
    if (!count) return null;
    const nextIndex = Math.min(count - 1, Math.max(0, boundary));
    const previousIndex = Math.min(count - 1, Math.max(0, boundary - 1));
    const next = sourceAnchorRect(task, mirror, nextIndex);
    const previous = boundary > 0 ? sourceAnchorRect(task, mirror, previousIndex) : null;
    const nextPart = task.parts[nextIndex];
    const previousPart = task.parts[previousIndex];
    const direction = (boundary > 0 ? previousPart : nextPart)?.style?.direction || 'ltr';

    // Prefer the next grapheme's measured leading edge. It is the exact source
    // insertion point between two characters, including kerning and wrapping.
    if (boundary < count && next) {
      const rtl = direction === 'rtl';
      return {
        x: rtl ? next.x + next.w : next.x,
        y: next.y, h: next.h,
        fontSize: Number(nextPart?.style?.fontSize) || 16,
        direction
      };
    }
    if (!previous) return null;
    return {
      x: direction === 'rtl' ? previous.x : previous.x + previous.w,
      y: previous.y, h: previous.h,
      fontSize: Number(previousPart?.style?.fontSize) || 16,
      direction
    };
  }

  function createTypingMirror(task) {
    if (task.typingMirror || !typingLayer) return task.typingMirror || null;
    const rect = task.el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || !task.parts?.length) return null;

    // The source page has already been scanned by rebuildTaskGraph()/setDocRect.
    // Freeze the measured document-space Range rects now, before any typing,
    // font substitutions or worker choreography can create a second layout.
    const anchorRects = task.parts.map((part) => {
      const source = part.rect || part.fallbackRect;
      return source ? { x: source.x, y: source.y, w: source.w, h: source.h } : null;
    });
    const validAnchors = anchorRects.filter(Boolean);
    if (!validAnchors.length) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'noir-typing-wrap';
    wrapper.dataset.noirTaskId = String(task.id || '');
    wrapper.dataset.noirSourceElementId = String(task.el?.id || '');
    wrapper.setAttribute('aria-hidden', 'true');
    Object.assign(wrapper.style, {
      position: 'absolute', left: '0', top: '0', width: '100%', height: '100%',
      transform: 'translate3d(0px, 0px, 0px)', transformOrigin: '0 0'
    });
    wrapper.style.setProperty('--noir-typing-font', SITE_DEFAULT_FONT_FAMILY);
    const selectionLayer = document.createElement('div');
    selectionLayer.className = 'noir-typing-selection-layer';
    selectionLayer.setAttribute('aria-hidden', 'true');
    wrapper.append(selectionLayer);
    const maxFont = Math.max(8, ...task.parts.map((part) => Number(part.style?.fontSize) || 16));
    const hierarchy = task.visual?.headingConfidence != null
      ? { confidence: task.visual.headingConfidence, isHeading: !!task.visual.heading, signals: task.visual.headingSignals || [] }
      : textHierarchyProfile(task.el);
    const sourceLineCount = countSourceTextLines(anchorRects, maxFont);
    const left = Math.min(...validAnchors.map((r) => r.x));
    const top = Math.min(...validAnchors.map((r) => r.y));
    const right = Math.max(...validAnchors.map((r) => r.x + r.w));
    const bottom = Math.max(...validAnchors.map((r) => r.y + r.h));

    typingLayer.append(wrapper);
    task.typingUsedInlineDOM = true;
    task.typingFontAudit = new Map();
    task.typingMirror = {
      wrapper, selectionLayer, selectionRectNodes: [], selectionRectSignature: '',
      clone: null, map: new Map(), cloneNodes: [], partsByNode: new Map(), linkPairs: [],
      caret: null, glyphNodes: new Array(task.parts.length).fill(null), glyphEntries: [], glyphEntryByIndex: new Map(),
      anchorRects, sourceAnchored: true, sourceLayoutCapturedAt: now(),
      baseScrollX: scrollX, baseScrollY: scrollY,
      scrollProjectionMode: (task.sticky || task.scrollAncestors?.length)
        ? 'dynamic-range' : 'document-wrapper-transform',
      sourceLayoutBounds: { x: left, y: top, width: right - left, height: bottom - top },
      fontFit: {
        boxWidth: Number((task.docRect?.w || rect.width).toFixed(2)),
        boxHeight: Number((task.docRect?.h || rect.height).toFixed(2)),
        measuredWidth: Number((right - left).toFixed(2)),
        measuredHeight: Number((bottom - top).toFixed(2)),
        initialFontPx: Number(maxFont.toFixed(2)),
        targetFontPx: Number(maxFont.toFixed(2)),
        fitScale: 1, sourceTargetFontPx: Number(maxFont.toFixed(2)),
        fontSizeLocked: true, fontSizeMode: 'source-size-from-first-glyph',
        headingDetected: !!hierarchy.isHeading, headingConfidence: Number((hierarchy.confidence || 0).toFixed(3)),
        headingSignals: [...(hierarchy.signals || [])], sourceLineCount,
        zoomMode: 'disabled-source-size-locked',
        baselinePinned: true, baselineErrorPx: 0,
        sourceAnchored: true, anchoredGlyphCount: validAnchors.length
      },
      initialFontScale: 1, currentFontScale: 1, fontGrowProgress: 0,
      lastStepIndex: -1, lastVisibleCount: -1, lastCaretBoundary: -1, lastMistake: '',
      lastInputToken: -1, lastInputAt: now(), lastPositionAt: 0, lastScrollX: NaN, lastScrollY: NaN, lastStateKey: '',
      caretState: 'typing', ended: false,
      plainText: task.parts.map((part) => part.text).join(''),
      anchorErrorPx: 0, baselineErrorPx: 0, maxGlyphFitErrorPx: 0, geometryRefitCount: 0
    };
    return task.typingMirror;
  }

  function removeTypingHighlight(mirror) {
    if (!mirror) return;
    mirror.highlightRule?.remove();
    mirror.highlightRule = null;
  }

  function removeInlineCaret(mirror) {
    const caret = mirror?.caret;
    if (caret?.isConnected) caret.remove();
    if (!mirror) return;
    mirror.caret = null;
  }

  function updateTypingMirror(task, state, renderTime) {
    const mirror = task.typingMirror || createTypingMirror(task);
    if (!mirror) return false;
    mirror.wrapper.style.visibility = task.worker && task.worker.state === 'approach' ? 'hidden' : 'visible';

    const current = state?.current;
    const visibleCount = clamp(state?.visibleCount ?? 0, 0, task.parts.length);
    const mistake = state?.mistake || (current?.kind === 'mistake' ? current : null);
    const caretBoundary = clamp(state?.caretFrontier?.boundary ?? visibleCount, 0, task.parts.length);
    const mistakeKey = mistake ? `${mistake.charIndex}:${mistake.value}` : '';
    const nextStep = state?.step?.index ?? -1;
    const nextInputToken = state?.lastInputToken ?? -1;
    const keyActionInFlight = ['insert', 'mistake', 'backspace'].includes(current?.kind);

    if (keyActionInFlight) mirror.lastInputAt = renderTime;
    if (nextInputToken >= 0 && nextInputToken !== mirror.lastInputToken) {
      mirror.lastInputAt = renderTime;
      mirror.lastInputToken = nextInputToken;
    }

    const rebuild = mirror.lastVisibleCount !== visibleCount
      || mirror.lastCaretBoundary !== caretBoundary
      || mirror.lastMistake !== mistakeKey;

    if (rebuild) {
      removeTypingHighlight(mirror);
      removeInlineCaret(mirror);
      for (let index = 0; index < mirror.glyphNodes.length; index++) {
        const node = mirror.glyphNodes[index];
        if (index >= visibleCount) {
          if (node) node.style.visibility = 'hidden';
          continue;
        }
        const shownText = mistake && mistake.charIndex === index
          ? (mistake.value || task.parts[index].text)
          : sourceGlyphText(task.parts[index]);
        const glyph = createTypingGlyph(task, mirror, index, shownText);
        if (glyph) glyph.style.visibility = 'visible';
      }

      const caretPoint = anchoredCaretPosition(task, mirror, caretBoundary);
      if (caretPoint) {
        const caret = document.createElement('span');
        caret.className = 'noir-typing-caret';
        caret.setAttribute('aria-hidden', 'true');
        const caretHeight = Math.max(8, Math.min(caretPoint.h * .82, caretPoint.fontSize * .92));
        const caretTop = caretPoint.y + Math.max(0, (caretPoint.h - caretHeight) * .5);
        Object.assign(caret.style, {
          left: `${caretPoint.x}px`, top: `${caretTop}px`, height: `${caretHeight}px`,
          borderLeftWidth: '2px', visibility: 'visible'
        });
        mirror.wrapper.append(caret);
        mirror.caret = caret;
      }
      mirror.lastVisibleCount = visibleCount;
      mirror.lastCaretBoundary = caretBoundary;
      mirror.lastMistake = mistakeKey;
    } else if (mirror.caret) {
      // The source layout is immutable during a task; only viewport projection
      // changes on scroll. Keep the caret attached to the same source boundary.
      const caretPoint = anchoredCaretPosition(task, mirror, caretBoundary);
      if (caretPoint) {
        const caretHeight = Math.max(8, Math.min(caretPoint.h * .82, caretPoint.fontSize * .92));
        mirror.caret.style.left = `${caretPoint.x}px`;
        mirror.caret.style.top = `${caretPoint.y + Math.max(0, (caretPoint.h - caretHeight) * .5)}px`;
        mirror.caret.style.height = `${caretHeight}px`;
      }
    }

    // Keep authored formatting/color previews synchronized without waiting
    // for another character to be typed. Style writes are guarded by a stable
    // signature, so the per-frame pass does not churn CSS declarations.
    for (let index = 0; index < visibleCount; index++) {
      const node = mirror.glyphNodes[index];
      const entry = mirror.glyphEntryByIndex.get(index);
      if (node && entry && applyTypingGlyphStyle(task, index, node, entry)) {
        positionTypingGlyph(task, mirror, entry);
      }
    }

    // Keep all already-created glyphs pinned to the source scan coordinates.
    // Window and nested-scroll changes only alter their viewport projection.
    const dynamicAnchors = !!(task.sticky || task.scrollAncestors?.length);
    const scrollChanged = mirror.lastScrollX !== scrollX || mirror.lastScrollY !== scrollY;
    if (dynamicAnchors) {
      // Sticky/nested-scroll content genuinely changes source geometry in the
      // viewport, so refresh only those anchors from their measured Range rects.
      mirror.wrapper.style.transform = 'translate3d(0px, 0px, 0px)';
      if (scrollChanged || mirror.lastPositionAt === 0 || renderTime - mirror.lastPositionAt > 100) {
        for (let index = 0; index < mirror.glyphNodes.length; index++) {
          const node = mirror.glyphNodes[index];
          if (!node) continue;
          const entry = mirror.glyphEntryByIndex.get(index);
          if (entry) positionTypingGlyph(task, mirror, entry);
        }
        mirror.lastPositionAt = renderTime;
      }
    } else {
      // A normal window scroll must be a single compositor transform, not N
      // per-glyph left/top writes. This avoids Safari's one-frame text jitter
      // when a user scrolls a partially typed paragraph out of view.
      const dx = mirror.baseScrollX - scrollX;
      const dy = mirror.baseScrollY - scrollY;
      const transform = `translate3d(${dx}px, ${dy}px, 0px)`;
      if (mirror.lastWrapperTransform !== transform) {
        mirror.wrapper.style.transform = transform;
        mirror.lastWrapperTransform = transform;
      }
    }
    mirror.lastScrollX = scrollX;
    mirror.lastScrollY = scrollY;

    mirror.lastStepIndex = nextStep;
    if (mirror.caret) {
      const activeKey = ['insert', 'mistake', 'backspace'].includes(current?.kind);
      const idleFor = Math.max(0, renderTime - mirror.lastInputAt);
      const caretState = state?.typingPhase === 'caret-lead' || activeKey
        ? 'typing'
        : idleFor < TYPE_CARET_IDLE_WAIT_MS ? 'idle-wait' : 'blinking';
      mirror.caretState = caretState;
      mirror.caret.classList.toggle('is-blinking', caretState === 'blinking');
      if (caretState !== 'blinking') mirror.caret.style.opacity = '1';
    }

    // Font size remains locked to the scanned source value for the entire
    // task lifetime. Formatting may change weight/style/color, never size.
    mirror.fontGrowProgress = 0;
    return true;
  }

  function destroyTypingMirror(task) {
    const mirror = task?.typingMirror;
    if (!mirror) return;
    // Preserve scan/typing diagnostics after the temporary glyph layer is
    // removed during handoff. This keeps post-build QA independent of DOM
    // overlay lifetime without retaining the overlay itself.
    task.typingDiagnostics = {
      fontFit: mirror.fontFit ? { ...mirror.fontFit, baselineErrorPx: Number((mirror.baselineErrorPx || 0).toFixed(3)) } : null,
      sourceLayoutCaptured: !!mirror.sourceAnchored,
      sourceAnchorCount: mirror.fontFit?.anchoredGlyphCount || 0,
      anchorErrorPx: Number((mirror.anchorErrorPx || 0).toFixed(3)),
      maxGlyphFitErrorPx: Number((mirror.maxGlyphFitErrorPx || 0).toFixed(3)),
      geometryRefitCount: mirror.geometryRefitCount || 0,
      fontSizeLocked: !!mirror.fontFit?.fontSizeLocked,
      fontSizeMode: mirror.fontFit?.fontSizeMode || null,
      firstGlyphFontPx: mirror.glyphEntries?.[0]?.currentFontPx || null,
      caretWasInline: !!mirror.caret?.isConnected
    };
    removeTypingHighlight(mirror);
    mirror.wrapper?.remove();
    mirror.highlightRule?.remove();
    task.typingMirror = null;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    vw = innerWidth;
    vh = innerHeight;
    const requestedDpr = Math.min(devicePixelRatio || 1, clamp(Number(config.maxDpr) || 1.75, 1, 2));
    dpr = requestedDpr;
    canvas.width = Math.max(1, round(vw * dpr));
    canvas.height = Math.max(1, round(vh * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (finishSnapshotCanvas && finishSnapshotCtx) {
      finishSnapshotCanvas.width = canvas.width;
      finishSnapshotCanvas.height = canvas.height;
      finishSnapshotCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      finishSnapshotValid = false;
    }
    measureTasks(true);
    rebuildPaintBands();
    requestRender();
  }

  function visibleElement(el) {
    if (!(el instanceof Element) || el === canvas || el.closest(IGNORE_SELECTOR)) return false;
    if (el.closest('.noir-swarm-canvas, .noir-swarm-overlay-host')) return false;
    const cs = getComputedStyle(el);
    const nodeRoot = el.getRootNode?.();
    const withinEngineRoot = root.contains(el) || openQueryRoots().includes(nodeRoot);
    const hiddenByEngineRoot = !livePageExposed && !incrementalBuildMode && withinEngineRoot
      && (root.hasAttribute('data-everiste-swarm-hidden') || html.classList.contains('swarm-building'));
    const hiddenByEngineLayer = !!el.closest?.('[data-everiste-swarm-layer-hidden="true"]');
    const explicitlyHidden = el.style?.getPropertyValue('visibility') === 'hidden'
      || !!el.closest?.('[hidden],[aria-hidden="true"]');
    if (cs.display === 'none' || (cs.visibility === 'hidden' && !(hiddenByEngineRoot && !explicitlyHidden) && !hiddenByEngineLayer) || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  }

  function alphaOf(color) {
    if (!color || color === 'transparent') return 0;
    const value = String(color).trim().toLowerCase();
    const commaAlpha = value.match(/^(?:rgba|hsla)\([^)]*,\s*([\d.]+)(%)?\s*\)$/);
    if (commaAlpha) return clamp(Number(commaAlpha[1]) / (commaAlpha[2] ? 100 : 1));
    const slashAlpha = value.match(/^[a-z]+\([^)]*\/\s*([\d.]+)(%)?\s*\)$/);
    if (slashAlpha) return clamp(Number(slashAlpha[1]) / (slashAlpha[2] ? 100 : 1));
    return 1;
  }

  function borderVisible(cs) {
    return ['Top','Right','Bottom','Left'].some((side) => {
      const width = parseFloat(cs[`border${side}Width`]) || 0;
      const style = cs[`border${side}Style`];
      const color = cs[`border${side}Color`];
      return width > 0 && style !== 'none' && alphaOf(color) > 0;
    });
  }

  function hasPaintedBox(el, cs) {
    const bg = cs.backgroundColor;
    const image = cs.backgroundImage && cs.backgroundImage !== 'none';
    const shadow = cs.boxShadow && cs.boxShadow !== 'none';
    const border = borderVisible(cs);
    const radius = parseFloat(cs.borderTopLeftRadius) > 0 || parseFloat(cs.borderTopRightRadius) > 0;
    const forced = swarmHint(el) === 'frame' || buildHint(el) === 'frame';
    return forced || alphaOf(bg) > 0 || image || shadow || border || (radius && alphaOf(bg) > 0);
  }

  function isLineElement(el, cs, rect) {
    if (swarmHint(el) === 'line' || buildHint(el) === 'line' || el.tagName === 'HR') return true;
    if (rect.width > 18 && rect.height <= 2.6 && alphaOf(cs.backgroundColor) > 0) return true;
    if (rect.height > 18 && rect.width <= 2.6 && alphaOf(cs.backgroundColor) > 0) return true;
    // A large element with only a bottom/side border is still a frame. Its
    // individual border edge is drawn after the box is built; only thin rules
    // and HR elements are treated as free-standing pen-tool lines.
    return false;
  }

  function isFrameElement(el, cs, rect) {
    if (swarmHint(el) === 'frame' || buildHint(el) === 'frame') return true;
    if (swarmHint(el) === 'text' || swarmHint(el) === 'line' || swarmHint(el) === 'shape' || swarmHint(el) === 'ignore'
      || ['type','words','pop','media','skip','none'].includes(buildHint(el))) return false;
    if (isLineElement(el, cs, rect) || MEDIA_TAGS.has(el.tagName)) return false;
    const semantic = FRAME_TAGS.has(el.tagName);
    const painted = hasPaintedBox(el, cs);
    const structuralSize = rect.width > 90 && rect.height > 34;
    const layoutContainer = /^(flex|grid|inline-flex|inline-grid)$/.test(cs.display)
      && el.children.length > 0 && rect.width > 72 && rect.height > 30;
    const positionedLayer = ['absolute','fixed','sticky'].includes(cs.position)
      && el.children.length > 0 && rect.width > 48 && rect.height > 28;
    return (semantic && structuralSize) || (painted && rect.width > 28 && rect.height > 18)
      || layoutContainer || positionedLayer;
  }

  function registerQueryScope(scope) {
    if (!scope || indexedRootSet.has(scope)) return;
    indexedRootSet.add(scope);
    if (!queryRootsCache) queryRootsCache = [];
    queryRootsCache.push(scope);
    const items = [...scope.querySelectorAll('*')];
    const members = new Set(items);
    queryElementCache.set(scope, { items, members });
    indexedDiscoveryNodes += items.length;
    // Open shadow roots are separate query scopes. They are indexed once and
    // later additions are incorporated from MutationObserver records.
    for (const el of items) if (el.shadowRoot) registerQueryScope(el.shadowRoot);
  }

  function openQueryRoots() {
    if (!queryRootsCache) registerQueryScope(root);
    // A detached host can leave an otherwise valid ShadowRoot in the cache.
    // Keep it indexed for a possible re-attachment, but exclude it while its
    // host is detached so stale geometry cannot enter discovery.
    return queryRootsCache.filter((scope) => scope === root || !scope.host || scope.host.isConnected);
  }

  function elementsInSubtree(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return [];
    return [node, ...node.querySelectorAll('*')];
  }

  function scopeForMutationTarget(target) {
    for (const scope of openQueryRoots()) {
      if (scope === target || scope.contains?.(target)) return scope;
    }
    return null;
  }

  function insertDocumentOrdered(entry, el) {
    if (entry.members.has(el)) return;
    let low = 0;
    let high = entry.items.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const other = entry.items[mid];
      const relation = other.compareDocumentPosition(el);
      if (relation & Node.DOCUMENT_POSITION_FOLLOWING) low = mid + 1;
      else high = mid;
    }
    entry.items.splice(low, 0, el);
    entry.members.add(el);
    indexedDiscoveryNodes++;
  }

  function updateDiscoveryIndex(records) {
    if (!queryRootsCache) return;
    for (const record of records) {
      if (record.type !== 'childList') continue;
      const scope = scopeForMutationTarget(record.target);
      if (!scope) continue;
      const entry = queryElementCache.get(scope);
      if (!entry) continue;
      const removedElements = new Set();
      for (const removed of record.removedNodes) {
        for (const el of elementsInSubtree(removed)) removedElements.add(el);
      }
      if (removedElements.size) {
        for (const el of removedElements) { entry.members.delete(el); pendingDiscoveryElements.delete(el); }
        entry.items = entry.items.filter((el) => !removedElements.has(el));
      }
      // A text node can be inserted into a block far outside the current
      // scrolling window. Queue its owner as well as newly inserted elements
      // so the mutation gets a focused discovery pass without a whole-page scan.
      if (record.target?.nodeType === Node.ELEMENT_NODE) pendingDiscoveryElements.add(record.target);
      for (const added of record.addedNodes) {
        for (const el of elementsInSubtree(added)) {
          insertDocumentOrdered(entry, el);
          pendingDiscoveryElements.add(el);
          if (el.shadowRoot) registerQueryScope(el.shadowRoot);
        }
      }
      if (pendingDiscoveryElements.size > MAX_DISCOVERY_NODES * 2) {
        for (const el of pendingDiscoveryElements) {
          if (!el.isConnected || !scope.contains?.(el)) pendingDiscoveryElements.delete(el);
          if (pendingDiscoveryElements.size <= MAX_DISCOVERY_NODES) break;
        }
      }
    }
  }

  function hasBlockTextOwner(el) {
    let parent = el.parentElement;
    while (parent && parent !== root.parentElement) {
      if (BLOCK_TEXT_TAGS.has(parent.tagName)) return true;
      parent = parent.parentElement;
    }
    return false;
  }

  function textOwnerCandidates(elements) {
    const candidates = new Set();
    for (const el of elements) {
      if (el.matches?.(TEXT_SELECTOR)) {
        // Inline emphasis and links are measured as styled runs of their block
        // owner. Splitting them into independent tasks creates overlapping text.
        if (!(INLINE_TEXT_TAGS.has(el.tagName) && hasBlockTextOwner(el)
          && !el.matches('[data-swarm="text"],[data-cs="type"],[data-cs="words"]'))) candidates.add(el);
      }
      if (el.matches?.('[data-swarm="text"], [data-cs="type"], [data-cs="words"], [data-cs="pop"]')) candidates.add(el);

      // Inspect only direct text children of the sampled element window. The
      // previous whole-root TreeWalker revisited every text node on very long
      // pages even when only a small discovery window could be scheduled.
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue?.trim()) continue;
        const parent = node.parentElement;
        if (!parent || parent.closest(IGNORE_SELECTOR)) continue;
        if (parent.closest('svg') && !parent.closest('[data-swarm="text"]')) continue;
        if (parent.closest('[data-swarm="shape"]')) continue;
        const owner = parent.closest(TEXT_SELECTOR) || parent;
        candidates.add(owner);
      }
    }
    return [...candidates].filter((el) => visibleElement(el)
      && !(INLINE_TEXT_TAGS.has(el.tagName) && hasBlockTextOwner(el)
        && !el.matches('[data-swarm="text"],[data-cs="type"],[data-cs="words"]'))
      && buildHint(el) !== 'none' && swarmHint(el) !== 'none'
      && !(el.matches('button,[role=button],input,textarea,select,progress,meter') && buildHint(el) !== 'type' && buildHint(el) !== 'words'));
  }

  function graphemes(text) {
    if (window.Intl && Intl.Segmenter) {
      const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      return [...seg.segment(text)].map((x) => ({ text: x.segment, index: x.index }));
    }
    const out = [];
    let offset = 0;
    for (const part of Array.from(text)) { out.push({ text: part, index: offset }); offset += part.length; }
    return out;
  }

  function textStyle(parent) {
    const cs = getComputedStyle(parent);
    const authored = sourceTextOwnerRecords.get(parent)?.originalStyle || null;
    const read = (key, cssKey, fallback = '') => authored?.[key] ?? cs[cssKey] ?? fallback;
    const hinted = parent.closest('[data-font-edit]')?.dataset.fontEdit || '';
    let family = read('family', 'fontFamily', 'Arial, sans-serif');
    if (hinted && FONT_HINTS[hinted]) family = FONT_HINTS[hinted];
    const fontSize = parseFloat(read('fontSize', 'fontSize', '16px')) || 16;
    return {
      family, fallback: 'Arial, sans-serif', fontSize,
      fontSizeAdjust: read('fontSizeAdjust', 'fontSizeAdjust', 'none'),
      weight: read('weight', 'fontWeight', '400'),
      fontStyle: read('fontStyle', 'fontStyle', 'normal'),
      color: textColorOriginals.get(parent) || read('color', 'color', palette.ink),
      textFillColor: read('textFillColor', 'webkitTextFillColor', read('color', 'color', palette.ink)),
      textDecorationColor: read('textDecorationColor', 'textDecorationColor', read('color', 'color', palette.ink)),
      lineHeight: parseFloat(read('lineHeight', 'lineHeight', '')) || fontSize * 1.2,
      letterSpacing: parseFloat(read('letterSpacing', 'letterSpacing', '0px')) || 0,
      textTransform: read('textTransform', 'textTransform', 'none'),
      textDecoration: read('textDecoration', 'textDecorationLine', 'none'),
      fontVariant: read('fontVariant', 'fontVariant', 'normal'),
      fontVariantCaps: read('fontVariantCaps', 'fontVariantCaps', 'normal'),
      fontStretch: read('fontStretch', 'fontStretch', 'normal'),
      fontKerning: read('fontKerning', 'fontKerning', 'auto'),
      fontOpticalSizing: read('fontOpticalSizing', 'fontOpticalSizing', 'auto'),
      fontVariationSettings: read('fontVariationSettings', 'fontVariationSettings', 'normal'),
      fontFeatureSettings: read('fontFeatureSettings', 'fontFeatureSettings', 'normal'),
      fontVariantLigatures: read('fontVariantLigatures', 'fontVariantLigatures', 'normal'),
      fontVariantNumeric: read('fontVariantNumeric', 'fontVariantNumeric', 'normal'),
      fontSynthesis: read('fontSynthesis', 'fontSynthesis', 'weight style small-caps'),
      textRendering: read('textRendering', 'textRendering', 'auto'),
      textShadow: read('textShadow', 'textShadow', 'none'),
      wordSpacing: parseFloat(read('wordSpacing', 'wordSpacing', '0px')) || 0,
      direction: read('direction', 'direction', 'ltr'),
      writingMode: read('writingMode', 'writingMode', 'horizontal-tb'),
      textOrientation: read('textOrientation', 'textOrientation', 'mixed'),
      textAlign: read('textAlign', 'textAlign', 'start'),
      textIndent: parseFloat(read('textIndent', 'textIndent', '0px')) || 0,
      unicodeBidi: read('unicodeBidi', 'unicodeBidi', 'normal')
    };
  }

  function collectTextSegments(owner) {
    const parts = [];
    const walker = document.createTreeWalker(owner, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.nodeValue || '';
      if (!value.trim() && !/[\u00a0]/.test(value)) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest(IGNORE_SELECTOR)) continue;
      const nestedOwner = parent.closest(TEXT_SELECTOR);
      if (nestedOwner && nestedOwner !== owner && owner.contains(nestedOwner)) {
        const nestedIsInline = INLINE_TEXT_TAGS.has(nestedOwner.tagName)
          || getComputedStyle(nestedOwner).display.startsWith('inline');
        if (!nestedIsInline) continue;
      }
      if (parent.closest('[data-swarm="text"]') && parent.closest('[data-swarm="text"]') !== owner) continue;
      const style = textStyle(parent);
      for (const g of graphemes(value)) {
        const start = g.index;
        const end = start + g.text.length;
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        parts.push({ text: g.text, node, start, end, range, style, rect: null, fallbackRect: null, fontReady: false, fontLoadKey: '' });
      }
    }
    return parts;
  }

  function mediaSource(el) {
    if (el.tagName === 'IMG') return el.currentSrc || el.src || '';
    if (el.tagName === 'VIDEO') {
      if (el.poster) return el.poster;
      // A normal page script can capture one same-origin video frame when the
      // media is ready. Cross-origin/CORS-protected streams safely fall back.
      if (el.readyState >= 2 && el.videoWidth > 0 && el.videoHeight > 0) {
        try {
          const shot = document.createElement('canvas');
          shot.width = el.videoWidth; shot.height = el.videoHeight;
          shot.getContext('2d').drawImage(el, 0, 0, shot.width, shot.height);
          return shot.toDataURL('image/png');
        } catch (_) { return ''; }
      }
      return '';
    }
    if (el.tagName === 'CANVAS') {
      // Static same-origin 2D canvases can be snapshotted; a tainted canvas or
      // a WebGL surface that refuses export becomes a labelled placeholder.
      try { return el.toDataURL('image/png'); } catch (_) { return ''; }
    }
    if (el.tagName === 'SVG') {
      try {
        const xml = new XMLSerializer().serializeToString(el);
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      } catch (_) { return ''; }
    }
    return '';
  }

  function createBackgroundAsset(el) {
    const value = getComputedStyle(el).backgroundImage || '';
    const match = value.match(/url\((?:\"|')?(.*?)(?:\"|')?\)/i);
    if (!match || !match[1]) return null;
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => requestRender();
    image.onerror = () => requestRender();
    try { image.src = new URL(match[1], document.baseURI).href; }
    catch (_) { image.src = match[1]; }
    return image;
  }

  function createMediaObject(el) {
    const src = mediaSource(el);
    if (!src) return null;
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => requestRender();
    image.onerror = () => requestRender();
    image.src = src;
    return image;
  }

  function textBuildMode(el, parts) {
    const forced = buildHint(el) || el.getAttribute('data-swarm-text') || '';
    if (forced === 'type' || forced === 'words') return forced;
    if (textHierarchyProfile(el).isHeading) return 'type';
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize) || 16;
    const text = (el.textContent || '').trim();
    // Keep substantial copy in the Word-like character pipeline. Very long
    // article blocks (>520 chars) use word groups to bound shaping cost.
    if (size >= 22 || text.length <= 520 || /^(A|BUTTON|LABEL|SMALL|TIME|STRONG|EM|CODE|FIGCAPTION)$/.test(el.tagName)) return 'type';
    return 'words';
  }

  function makeWordGroups(parts) {
    const groups = [];
    let i = 0;
    while (i < parts.length) {
      while (i < parts.length && /^\s+$/u.test(parts[i].text)) i++;
      if (i >= parts.length) break;
      const start = i;
      while (i < parts.length && !/^\s+$/u.test(parts[i].text)) i++;
      while (i < parts.length && /^\s+$/u.test(parts[i].text)) i++;
      const end = i;
      const index = groups.length;
      for (let j = start; j < end; j++) parts[j].wordIndex = index;
      groups.push({ start, end });
    }
    return groups;
  }

  function makeTimeline(weights) {
    const cumulative = [0];
    let total = 0;
    for (const weight of weights) { total += Math.max(.05, weight); cumulative.push(total); }
    return { cumulative, total, length: weights.length };
  }

  function timelineStep(timeline, progress) {
    if (!timeline?.length || timeline.total <= 0) return { index: 0, fraction: 0, complete: true };
    const target = clamp(progress) * timeline.total;
    let lo = 0, hi = timeline.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (timeline.cumulative[mid] <= target) lo = mid;
      else hi = mid - 1;
    }
    if (lo >= timeline.length) return { index: timeline.length, fraction: 1, complete: true };
    const start = timeline.cumulative[lo];
    const span = timeline.cumulative[lo + 1] - start;
    return { index: lo, fraction: clamp((target - start) / span), complete: false };
  }

  function typoAlternative(value) {
    const map = { a:'s', s:'a', e:'r', r:'e', i:'o', o:'i', n:'m', m:'n', t:'r', c:'x', d:'s', u:'y' };
    const lower = value.toLowerCase();
    const wrong = map[lower];
    if (!wrong) return null;
    return value === value.toUpperCase() ? wrong.toUpperCase() : wrong;
  }

  function makeTypingScript(parts, el) {
    const text = parts.map((part) => part.text).join('');
    const length = parts.length;
    const rect = el?.getBoundingClientRect?.() || { width: 420, height: 80 };
    // Slightly brisker than v5.9.1: dense text stays quick, while compact
    // labels retain a deliberate cadence. All delays are scaled by typingSpeed.
    const fastBox = length >= 120 || rect.width >= 660;
    const compactBox = length <= 34 || rect.width < 360;
    // Fast, readable keystrokes: the I-beam stays attached to the same source
    // frontier, but the per-character wait no longer dominates the whole build.
    const minKey = fastBox ? 26 : compactBox ? 34 : 30;
    const maxKey = fastBox ? 42 : compactBox ? 55 : 48;
    const speed = clamp(Number(config.typingSpeed) || 4.2, .75, 5.5);
    const delay = (min, max, random) => Math.max(8, Math.round((min + random() * (max - min)) / speed));
    const seedText = `${el?.tagName || ''}|${el?.className || ''}|${text.slice(0, 80)}`;
    let seed = Math.floor(Math.random() * 0xFFFFFFFF) >>> 0;
    for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const script = [];
    const leadTarget = Math.max(1, Math.min(length, Math.round(length * TYPE_CARET_SWEEP_RATIO)));
    const explicitSelector = '[data-swarm-typo="true"]';
    const explicitMistake = !!(el?.matches?.(explicitSelector)
      || el?.closest?.(explicitSelector)
      || el?.querySelector?.(explicitSelector));
    // If the page marks a correction, reserve the single typo for that block.
    const pageHasExplicitMistake = !!(root?.matches?.(explicitSelector)
      || root?.querySelector?.(explicitSelector));
    const mistakeChance = compactBox ? .22 : length >= 28 ? .12 : .04;
    const eligible = [];
    for (let i = Math.max(2, leadTarget + 1); i < length - 2; i++) {
      if (typoAlternative(parts[i].text) && !/^\s+$/u.test(parts[i].text)) eligible.push(i);
    }
    const shouldMistake = !pageTypoAssigned && eligible.length > 0
      && (explicitMistake || (!pageHasExplicitMistake && (length >= 40 || random() < mistakeChance)));
    const mistakeIndex = shouldMistake ? eligible[Math.floor(random() * eligible.length)] : -1;
    if (mistakeIndex >= 0) pageTypoAssigned = true;

    for (let index = 0; index < length; index++) {
      const value = parts[index].text;
      const isSpace = /^\s+$/u.test(value);
      const wrong = typoAlternative(value);
      if (index === mistakeIndex && wrong) {
        script.push({ kind: 'mistake', charIndex: index, value: wrong, weight: delay(minKey, maxKey, random) });
        script.push({ kind: 'pause', charIndex: index, value: '', weight: delay(74, 92, random), reason: 'mistake-hold' });
        script.push({ kind: 'backspace', charIndex: index, value: wrong, weight: delay(18, 32, random) });
      }
      script.push({ kind: 'insert', charIndex: index, value, weight: delay(minKey, maxKey, random) });
      if (isSpace) {
        script.push({ kind: 'pause', charIndex: index, value: '', weight: delay(36, 58, random), reason: 'space-pause' });
      } else if (/[.!?…]/u.test(value)) {
        script.push({ kind: 'pause', charIndex: index, value: '', weight: delay(92, 154, random), reason: 'sentence-pause' });
      } else if (/[,;:]/u.test(value)) {
        script.push({ kind: 'pause', charIndex: index, value: '', weight: delay(62, 104, random), reason: 'punctuation-pause' });
      }
    }
    const leadMs = 0;
    const keyDelays = script.filter((event) => ['insert','mistake'].includes(event.kind)).map((event) => event.weight);
    const spaceDelays = script.filter((event) => event.kind === 'pause' && event.reason === 'space-pause').map((event) => event.weight);
    const punctuationDelays = script.filter((event) => event.kind === 'pause' && ['sentence-pause','punctuation-pause'].includes(event.reason)).map((event) => event.weight);
    return {
      script, leadMs, leadTarget, mistakeCount: mistakeIndex >= 0 ? 1 : 0,
      boxArea: Math.max(1, rect.width * rect.height),
      paceProfile: fastBox ? 'fast-block' : compactBox ? 'deliberate-label' : 'normal',
      errorIndex: mistakeIndex,
      audit: {
        typingSpeed: speed,
        keyDelayMin: keyDelays.length ? Math.min(...keyDelays) : 0,
        keyDelayMax: keyDelays.length ? Math.max(...keyDelays) : 0,
        leadTarget,
        spacePauseMin: spaceDelays.length ? Math.min(...spaceDelays) : 0,
        spacePauseMax: spaceDelays.length ? Math.max(...spaceDelays) : 0,
        punctuationPauseMin: punctuationDelays.length ? Math.min(...punctuationDelays) : 0,
        punctuationPauseMax: punctuationDelays.length ? Math.max(...punctuationDelays) : 0,
        postTypingIdleMs: TYPE_POST_TYPING_HOLD_MS,
        caretIdleWaitMs: TYPE_CARET_IDLE_WAIT_MS,
        caretBlinkCycleMs: TYPE_CARET_BLINK_CYCLE_MS,
        caretBlinkOnMs: TYPE_CARET_BLINK_CYCLE_MS / 2,
        caretBlinkOffMs: TYPE_CARET_BLINK_CYCLE_MS / 2,
        typoHoldMs: 150,
        explicitMistake,
        pageHasExplicitMistake,
        eligibleMistakeCount: eligible.length,
        typoSequence: script.filter((event) => event.kind === 'mistake' || event.kind === 'backspace'
          || (event.kind === 'pause' && event.reason === 'mistake-hold'))
          .map((event) => ({ kind: event.kind, charIndex: event.charIndex, value: event.value, weight: event.weight, reason: event.reason || '' }))
      }
    };
  }

  function characterTimeline(parts, el) {
    const profile = makeTypingScript(parts, el);
    return { ...makeTimeline(profile.script.map((event) => event.weight)), script: profile.script, profile };
  }

  function formattingFlags(style) {
    const flags = [];
    const numericWeight = Number.parseInt(style?.weight, 10) || 400;
    if (normalizeFontFamily(style?.family) !== normalizeFontFamily(SITE_DEFAULT_FONT_FAMILY)) flags.push('FONT');
    if (numericWeight >= 600 || /bold|bolder/i.test(style?.weight || '')) flags.push('BOLD');
    if (style?.fontStyle && style.fontStyle !== 'normal') flags.push('ITALIC');
    if (style?.textDecoration && style.textDecoration !== 'none') flags.push('DECORATION');
    if (style?.fontVariant && style.fontVariant !== 'normal') flags.push('VARIANT');
    if (style?.fontVariantCaps && style.fontVariantCaps !== 'normal') flags.push('CAPS');
    return flags;
  }

  function makeFormatRuns(parts, typingFraction = .62) {
    const ranges = [];
    let index = 0;
    const totalSpecial = parts.reduce((sum, part) => sum + (formattingFlags(part.style).length ? 1 : 0), 0);
    if (!totalSpecial) return ranges;
    const formatStart = typingFraction + .035;
    const formatSpan = Math.min(.17, .075 + totalSpecial / Math.max(1, parts.length) * .11);
    while (index < parts.length) {
      const flags = formattingFlags(parts[index]?.style);
      if (!flags.length) { index++; continue; }
      const startIndex = index;
      let endIndex = index + 1;
      while (endIndex < parts.length) {
        const next = formattingFlags(parts[endIndex]?.style);
        if (next.join('|') !== flags.join('|')) break;
        // Adjacent inline elements can belong to one selection, but preserve a
        // new run when ordinary unformatted text separates them.
        endIndex++;
      }
      const perRun = formatSpan / Math.max(1, Math.ceil(totalSpecial / Math.max(1, endIndex - startIndex)));
      ranges.push({ startIndex, endIndex, flags, label: flags.join(' + '),
        startProgress: formatStart + ranges.length * perRun,
        endProgress: Math.min(typingFraction + .245, formatStart + (ranges.length + 1) * perRun),
        progress: 0, selected: false, active: false, applied: false, stage: 'queued' });
      index = endIndex;
    }
    const span = Math.min(.17, .075 + ranges.length * .028);
    ranges.forEach((run, i) => {
      run.startProgress = formatStart + i * (span / Math.max(1, ranges.length));
      run.endProgress = formatStart + (i + 1) * (span / Math.max(1, ranges.length)) - .004;
    });
    return ranges;
  }

  const TYPE_REVEAL_FRACTION = .72;
  const TYPE_CARET_LEAD_FRACTION = .18;
  const TYPE_CARET_SWEEP_RATIO = .24;
  const TYPE_CARET_IDLE_WAIT_MS = 130;
  const TYPE_CARET_BLINK_CYCLE_MS = 260;
  const TYPE_POST_TYPING_HOLD_MS = TYPE_CARET_IDLE_WAIT_MS + TYPE_CARET_BLINK_CYCLE_MS;
  const TYPE_FORMAT_PER_RUN_MS = 240;
  const TYPE_COLOR_PER_PHRASE_MS = 280;
  function estimateTextTaskDuration(mode, parts, charTimeline, wordGroups) {
    if (mode === 'type') {
      const typingMs = charTimeline?.total || parts.length * 62;
      return Math.max(820, Math.round(typingMs / TYPE_REVEAL_FRACTION));
    }
    return clamp(1000 + wordGroups.length * 72, 1450, 5200);
  }
  function wordTimeline(groups, parts) {
    return makeTimeline(groups.map((group, index) => {
      const value = parts.slice(group.start, group.end).map((part) => part.text).join('');
      const pause = /[.!?…]$/.test(value) ? .9 : /[,;:]$/.test(value) ? .48 : 0;
      const jitter = .92 + (Math.sin((index + 7) * 8.237) * .5 + .5) * .16;
      return (.45 + value.length * .105 + pause) * jitter;
    }));
  }

  function controlLabel(el) {
    const type = (el.getAttribute('type') || '').toLowerCase();
    return el.getAttribute('placeholder')
      || el.getAttribute('aria-label')
      || (['button','submit','reset'].includes(type) ? (el.getAttribute('value') || '') : '')
      || (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' ? (el.textContent || '').trim() : '')
      || (el.tagName === 'SELECT' ? (el.selectedOptions?.[0]?.textContent?.trim() || '') : '');
  }

  function taskSignature(el, kind) {
    if (kind === 'text') {
      const s = el.textContent || '';
      // Computed CSSOM dimensions are strings ("64px", "-2.24px"), while
      // textStyle()/sourceTextOwnerRecords keep the same values as numbers
      // (64, -2.24). Canonicalize both representations before comparing a
      // task signature; otherwise the engine's own first typing mask causes
      // a false content mutation, destroys the glyph mirror and restarts text.
      const canonicalPx = (value) => {
        const raw = String(value ?? '').trim();
        if (!raw || raw.toLowerCase() === 'normal') return raw.toLowerCase();
        const number = Number.parseFloat(raw);
        return Number.isFinite(number) ? `${Number(number.toFixed(3))}px` : raw;
      };
      const canonicalStyleValue = (key, value) =>
        ['fontSize','letterSpacing','wordSpacing'].includes(key) ? canonicalPx(value) : String(value ?? '');
      const st = textStyle(el);
      // Inspect only text-bearing nodes, not every descendant element. This is
      // bounded so a single rich-text block cannot monopolise a refresh pass.
      const inlineStyles = [];
      const seenParents = new Set();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node, visited = 0;
      while ((node = walker.nextNode()) && visited++ < 384) {
        const parent = node.parentElement;
        if (!parent || parent === el || seenParents.has(parent)) continue;
        seenParents.add(parent);
        const c = getComputedStyle(parent);
        const authored = sourceTextOwnerRecords.get(parent)?.originalStyle || null;
        const value = (key, cssKey) => authored?.[key] ?? c[cssKey];
        const canonical = (key, cssKey) => canonicalStyleValue(key, value(key, cssKey));
        inlineStyles.push(`${canonical('family','fontFamily')}/${canonical('fontSize','fontSize')}/${canonical('weight','fontWeight')}/${textColorOriginals.get(parent) || authored?.color || c.color}/${canonical('fontStyle','fontStyle')}/${canonical('fontStretch','fontStretch')}/${canonical('fontKerning','fontKerning')}/${canonical('letterSpacing','letterSpacing')}/${canonical('wordSpacing','wordSpacing')}/${canonical('fontVariant','fontVariant')}/${canonical('fontVariantCaps','fontVariantCaps')}/${canonical('fontVariantLigatures','fontVariantLigatures')}/${canonical('fontVariantNumeric','fontVariantNumeric')}/${canonical('direction','direction')}/${canonical('writingMode','writingMode')}/${canonical('textOrientation','textOrientation')}/${canonical('textDecoration','textDecorationLine')}/${canonical('textTransform','textTransform')}`);
      }
      return `${s}|${st.family}|${canonicalPx(st.fontSize)}|${st.weight}|${textColorOriginals.get(el) || st.color}|${st.lineHeight}|${canonicalPx(st.letterSpacing)}|${canonicalPx(st.wordSpacing)}|${st.textTransform}|${st.fontStyle}|${st.textDecoration}|${st.fontVariant}|${st.fontVariantCaps}|${st.fontVariantLigatures}|${st.fontVariantNumeric}|${st.fontSynthesis}|${st.fontStretch}|${st.fontKerning}|${st.fontOpticalSizing}|${st.fontVariationSettings}|${st.fontFeatureSettings}|${st.direction}|${st.writingMode}|${st.textOrientation}|${st.textAlign}|${st.textIndent}|${st.unicodeBidi}|${inlineStyles.join(';')}|${buildHint(el)}|${el.getAttribute('data-swarm-text') || ''}`;
    }
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const authoredTextStyle = sourceTextOwnerRecords.get(el)?.originalStyle || null;
    const authoredColor = textColorOriginals.get(el) || authoredTextStyle?.color || cs.color;
    const authoredFontFamily = authoredTextStyle?.family || cs.fontFamily;
    const authoredFontSize = authoredTextStyle?.fontSize || cs.fontSize;
    if (kind === 'media') return `${mediaSource(el)}|${cs.objectFit}|${cs.objectPosition}|${cs.opacity}|${SOURCE_DOM_MODE ? '' : `${r.width.toFixed(1)}|${r.height.toFixed(1)}`}|${el.getAttribute('data-cs-dir') || ''}`;
    if (kind === 'control') return [el.tagName, el.getAttribute('type') || '', controlLabel(el),
      el.getAttribute('aria-label') || '', cs.backgroundColor, authoredColor, authoredFontFamily, authoredFontSize,
      cs.border, cs.borderRadius, SOURCE_DOM_MODE ? '' : r.width.toFixed(1), SOURCE_DOM_MODE ? '' : r.height.toFixed(1), buildHint(el),
      el.getAttribute('data-cs-label') || '', el.getAttribute('data-cs-relocate') || '',
      el.getAttribute('data-swarm-priority') || el.getAttribute('data-cs-priority') || ''].join('|');
    const borderSides = ['Top','Right','Bottom','Left'].map((side) =>
      `${cs[`border${side}Width`]}/${cs[`border${side}Style`]}/${cs[`border${side}Color`]}`
    ).join(';');
    return [cs.backgroundColor, cs.backgroundImage, cs.backgroundSize, cs.backgroundPosition,
      cs.border, borderSides, cs.borderRadius, cs.boxShadow, cs.display, cs.padding, cs.opacity,
      authoredColor, authoredFontFamily, authoredFontSize, cs.position, cs.transform, cs.zIndex, cs.direction, cs.writingMode,
      SOURCE_DOM_MODE ? '' : cs.gridTemplateColumns, SOURCE_DOM_MODE ? '' : cs.gridTemplateRows,
      cs.gridAutoFlow, cs.flexDirection, cs.flexWrap, cs.gap,
      cs.alignItems, cs.justifyContent, cs.overflowX, cs.overflowY,
      SOURCE_DOM_MODE ? '' : r.width.toFixed(1), SOURCE_DOM_MODE ? '' : r.height.toFixed(1), buildHint(el),
      el.getAttribute('data-cs-label') || '', el.getAttribute('data-cs-copy') || '',
      el.getAttribute('data-cs-relocate') || '', el.getAttribute('data-swarm-priority') || el.getAttribute('data-cs-priority') || ''].join('|');
  }

  const regionIds = new WeakMap();
  let nextRegionId = 1;
  const visualRegionIds = new WeakMap();
  let nextVisualRegionId = 1;
  let supervisors = [];
  let supervisorById = new Map();
  let visualRegionCache = new WeakMap();
  let layoutBoundaryCache = new WeakMap();
  let handoffMotes = [];
  let handoffWorkerDeltaPx = 0;
  let handoffMoteDeltaPx = 0;

  function getTaskRegion(el) {
    const region = el.closest?.('main,header,nav,section,article,aside,footer,[role="region"],[data-swarm-region]') || root;
    if (!regionIds.has(region)) regionIds.set(region, nextRegionId++);
    return { node: region, id: regionIds.get(region) };
  }

  function isLayoutBoundary(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
    if (layoutBoundaryCache.has(node)) return layoutBoundaryCache.get(node);
    let result = node.hasAttribute('data-swarm-region') || node.matches('main,header,nav,section,article,aside,footer,[role="region"]');
    if (!result) {
      const cs = getComputedStyle(node);
      const layoutDisplay = /^(grid|inline-grid|flex|inline-flex)$/.test(cs.display);
      const bounds = node.getBoundingClientRect();
      result = layoutDisplay && node.children.length >= 2 && bounds.width >= 120 && bounds.height >= 48;
    }
    layoutBoundaryCache.set(node, result);
    return result;
  }

  function getVisualRegion(el) {
    if (visualRegionCache.has(el)) return visualRegionCache.get(el);
    let node = el.parentElement;
    let chosen = root;
    while (node && node !== root.parentElement) {
      if (isLayoutBoundary(node)) { chosen = node; break; }
      node = node.parentElement;
    }
    if (!visualRegionIds.has(chosen)) visualRegionIds.set(chosen, nextVisualRegionId++);
    const value = { node: chosen, id: visualRegionIds.get(chosen) };
    visualRegionCache.set(el, value);
    return value;
  }

  function layoutDescriptor(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return {};
    const cs = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    const gridColumns = String(cs.gridTemplateColumns || '').trim();
    const gridRows = String(cs.gridTemplateRows || '').trim();
    const countTracks = (value) => value && value !== 'none'
      ? (value.match(/(?:minmax|repeat|fit-content)\([^)]*\)|[^\s]+/g) || []).length : 0;
    return {
      tag: node.tagName.toLowerCase(), display: cs.display,
      mode: /grid/.test(cs.display) ? 'grid' : /flex/.test(cs.display) ? 'flex' : 'flow',
      gridColumns, gridRows, columnCount: countTracks(gridColumns), rowCount: countTracks(gridRows),
      gridAutoFlow: cs.gridAutoFlow || 'row', flexDirection: cs.flexDirection || 'row',
      flexWrap: cs.flexWrap || 'nowrap', gap: cs.gap || 'normal', rowGap: cs.rowGap || 'normal', columnGap: cs.columnGap || 'normal',
      alignItems: cs.alignItems || 'normal', alignContent: cs.alignContent || 'normal',
      justifyContent: cs.justifyContent || 'normal', writingMode: cs.writingMode || 'horizontal-tb',
      direction: cs.direction || 'ltr', position: cs.position || 'static',
      childCount: node.children.length,
      bounds: { x: rect.left + scrollX, y: rect.top + scrollY, w: rect.width, h: rect.height }
    };
  }

  function semanticPriority(el, kind) {
    const explicit = Number(el.getAttribute('data-swarm-priority') || el.getAttribute('data-cs-priority'));
    if (Number.isFinite(explicit) && (el.hasAttribute('data-swarm-priority') || el.hasAttribute('data-cs-priority')))
      return clamp(explicit, -2, 5);
    const tag = el.tagName;
    let value = tag === 'H1' ? 3.7 : /^H[2-3]$/.test(tag) ? 2.4 : /^H[4-6]$/.test(tag) ? 1.35 : 0;
    if (kind === 'control' || el.matches?.('button,a,[role="button"],input,select,textarea')) value += 1.05;
    if (el.closest?.('header,nav,[role="banner"],[role="navigation"]')) value += .55;
    if (el.closest?.('[data-hero],.hero,#hero')) value += .4;
    if (el.hasAttribute('aria-live')) value += .35;
    return clamp(value, 0, 5);
  }

  function parseCssColor(value) {
    const raw = String(value || '').trim();
    const hex = raw.match(/^#([0-9a-f]{3,8})$/i);
    if (hex) {
      let h = hex[1];
      if (h.length === 3 || h.length === 4) h = [...h].map((v) => v + v).join('');
      if (h.length === 6 || h.length === 8) return {
        r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
      };
    }
    const match = raw.match(/rgba?\(([^)]+)\)/i);
    if (!match) return null;
    const values = match[1].replace(/\s*\/\s*/, ',').split(/[\s,]+/).filter(Boolean).map(Number.parseFloat);
    if (values.length < 3 || values.slice(0, 3).some((n) => !Number.isFinite(n))) return null;
    return { r: values[0], g: values[1], b: values[2], a: Number.isFinite(values[3]) ? values[3] : 1 };
  }

  function channelLuminance(value) {
    const channel = clamp(value / 255);
    return channel <= .04045 ? channel / 12.92 : Math.pow((channel + .055) / 1.055, 2.4);
  }

  function colorLuminance(color) {
    if (!color) return null;
    return .2126 * channelLuminance(color.r) + .7152 * channelLuminance(color.g) + .0722 * channelLuminance(color.b);
  }

  function refreshThemePalette() {
    const current = getComputedStyle(root?.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? root.host : (root || html));
    const docStyle = getComputedStyle(html);
    const read = (name, fallback) => current.getPropertyValue(name).trim()
      || docStyle.getPropertyValue(name).trim() || fallback;
    palette.paper = read('--paper', activeThemeName === 'dark' ? '#0b0c12' : '#f1efe7');
    palette.ink = read('--ink', activeThemeName === 'dark' ? '#eeeaf3' : '#24251f');
    palette.muted = read('--muted', activeThemeName === 'dark' ? '#858294' : '#85857b');
    palette.line = read('--line', activeThemeName === 'dark' ? 'rgba(218,211,239,.2)' : 'rgba(48,49,43,.2)');
    palette.accent = read('--accent', activeThemeName === 'dark' ? '#c3a8f1' : '#88734e');
    palette.guide = activeThemeName === 'dark' ? '#c2a8f3' : '#9b754d';
    palette.selection = activeThemeName === 'dark' ? '#bba5eb' : '#7b91ad';
    palette.placeholder = activeThemeName === 'dark' ? '#1a1724' : '#e8e3d7';
  }

  function themeToggleOrigin() {
    const selector = String(config.themeToggleSelector || '[data-theme-toggle], .theme-toggle, #theme-toggle');
    let button = null;
    try { button = document.querySelector(selector); } catch (_) {}
    const rect = button?.getBoundingClientRect?.();
    if (rect && rect.width && rect.height) return {
      x: clamp(rect.left + rect.width / 2, 18, vw - 18),
      y: clamp(rect.top + rect.height / 2, 24, vh - 24)
    };
    return { x: vw * .5, y: Math.min(vh * .34, 250) };
  }

  function applyThemeState(theme, metadata = {}) {
    const nextTheme = normalizeThemeName(theme) || detectThemeName();
    const nextColor = BUILD_TEXT_COLOR_OVERRIDE
      || (nextTheme === 'dark' ? DARK_BUILD_TEXT_COLOR : LIGHT_BUILD_TEXT_COLOR);
    if (nextTheme === activeThemeName && nextColor === activeBuildTextColor && !metadata.force) return false;
    const previous = activeThemeName;
    activeThemeName = nextTheme;
    activeBuildTextColor = nextColor;
    ensureThemeColorStyle();
    refreshThemePalette();

    // A theme switch is a palette transaction, not a page reconstruction.
    // Remove temporary phrase decisions made against the old surface, then let
    // unfinished text tasks prepare them again against the new computed colors.
    for (const task of tasks) {
      restoreTextColorOverride(task);
      task.textColorApplied = false;
      if (task.kind === 'text' && task.state !== 'done') {
        task.colorReviewsPrepared = false;
        task.colorReviews = [];
        task.colorReview = null;
        task.plainStyleCache = new WeakMap();
      }
    }
    for (const record of sourceTextOwnerRecords.values()) {
      if (record.rule?.style) {
        record.rule.style.setProperty('color', 'var(--dot-swarm-build-text-color, #111111)', 'important');
        record.rule.style.setProperty('-webkit-text-fill-color', 'var(--dot-swarm-build-text-color, #111111)', 'important');
      }
    }
    const workerColors = activeThemeName === 'dark'
      ? ['#c7adf4', '#9eb7ef', '#e0c8f6', '#9b91dc']
      : ['#8a704a', '#6f8278', '#a06f52', '#737e91'];
    workers.forEach((worker) => { worker.color = workerColors[worker.id % workerColors.length]; });

    if (config.showThemeTransition !== false && canvas) {
      const origin = metadata.origin && Number.isFinite(metadata.origin.x) && Number.isFinite(metadata.origin.y)
        ? { x: clamp(metadata.origin.x, 0, vw), y: clamp(metadata.origin.y, 0, vh) }
        : themeToggleOrigin();
      themeTransition = {
        from: previous, to: nextTheme, startedAt: now(),
        duration: clamp(Number(config.themeTransitionDuration) || 1180, 520, 1900),
        x: origin.x, y: origin.y, seed: (themeTransitionCount + 1) * .618
      };
      themeTransitionCount++;
    }
    requestRender();
    emitEvent('themechange', {
      previous, theme: nextTheme, buildTextColor: activeBuildTextColor,
      source: metadata.source || 'observer', transition: !!themeTransition
    });
    return true;
  }

  function handleThemeEvent(event) {
    const detail = event?.detail || {};
    const next = normalizeThemeName(detail.theme) || detectThemeName();
    const origin = detail.origin && Number.isFinite(detail.origin.x) && Number.isFinite(detail.origin.y)
      ? detail.origin : null;
    applyThemeState(next, { source: detail.source || 'custom-event', origin });
  }

  function onSystemThemeChange() {
    const detected = detectThemeName();
    if (detected !== activeThemeName) applyThemeState(detected, { source: 'system-color-scheme' });
  }

  function observeThemeChanges() {
    if (themeObserver) themeObserver.disconnect();
    themeObserver = new MutationObserver(() => {
      const detected = detectThemeName();
      if (detected !== activeThemeName) applyThemeState(detected, { source: 'theme-attribute' });
    });
    const targets = [...new Set([html, document.body, root].filter((node) => node instanceof Element))];
    for (const target of targets) {
      try {
        themeObserver.observe(target, {
          attributes: true,
          attributeFilter: ['data-theme', 'data-color-mode', 'data-mode', 'class', 'style']
        });
      } catch (_) {}
    }
    window.addEventListener('dot-swarm:themechange', handleThemeEvent);
    systemThemeMedia = window.matchMedia?.('(prefers-color-scheme: dark)') || null;
    systemThemeMedia?.addEventListener?.('change', onSystemThemeChange);
  }

  function textHierarchyProfile(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) {
      return { confidence: 0, isHeading: false, semantic: false, visualRatio: 1, lineCount: 0, signals: [] };
    }
    const cs = getComputedStyle(el);
    const tag = el.tagName;
    const text = (el.textContent || '').replace(/\s+/gu, ' ').trim();
    const textLength = text.length;
    const fontSize = Math.max(1, parseFloat(cs.fontSize) || 16);
    const fontWeight = Number.parseInt(cs.fontWeight, 10) || 400;
    const baseSize = Math.max(12, parseFloat(getComputedStyle(document.body || root).fontSize) || 16);
    const visualRatio = fontSize / baseSize;
    const semantic = /^H[1-6]$/.test(tag) || el.getAttribute('role') === 'heading' || !!el.getAttribute('aria-level');
    const identity = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('data-cs-label') || ''}`;
    const namedHeading = /(?:^|[\s_-])(?:heading|headline|title|hero|section-title|section_heading|structure)(?:$|[\s_-])/i.test(identity);
    const explicit = el.getAttribute('data-swarm-role') === 'heading'
      || el.getAttribute('data-cs-role') === 'heading'
      || el.getAttribute('data-swarm-text-role') === 'heading';
    const compactCopy = textLength > 0 && textLength <= 180;
    const bold = fontWeight >= 550;
    const display = cs.display;
    const blockLike = /^(block|flow-root|flex|grid|list-item|table-cell)$/.test(display);
    const marginTop = parseFloat(cs.marginTop) || 0;
    const marginBottom = parseFloat(cs.marginBottom) || 0;
    const breathingRoom = (marginTop + marginBottom) >= fontSize * .34;
    const uppercase = cs.textTransform === 'uppercase' || (textLength > 2 && text === text.toUpperCase() && /[A-Z]/.test(text));
    const signals = [];
    let confidence = 0;
    if (semantic) { confidence = Math.max(confidence, .99); signals.push('semantic-heading'); }
    if (explicit) { confidence = Math.max(confidence, 1); signals.push('explicit-heading-hint'); }
    if (namedHeading) { confidence = Math.max(confidence, .78); signals.push('heading-identity'); }
    if (compactCopy && visualRatio >= 2.05) { confidence = Math.max(confidence, .94); signals.push('display-scale'); }
    else if (compactCopy && visualRatio >= 1.62 && bold) { confidence = Math.max(confidence, .84); signals.push('large-bold-short-copy'); }
    else if (compactCopy && visualRatio >= 1.38 && (bold || breathingRoom)) { confidence = Math.max(confidence, .66); signals.push('hierarchy-scale'); }
    else if (compactCopy && visualRatio >= 1.24 && bold && blockLike && breathingRoom) { confidence = Math.max(confidence, .56); signals.push('section-label-hierarchy'); }
    if (uppercase && compactCopy && visualRatio >= 1.12) { confidence = Math.max(confidence, .55); signals.push('uppercase-display'); }
    if (fontWeight >= 700 && compactCopy && visualRatio >= 1.2) { confidence = Math.max(confidence, .60); signals.push('heavy-short-copy'); }
    return {
      confidence: Number(clamp(confidence, 0, 1).toFixed(3)),
      isHeading: confidence >= .54,
      semantic, visualRatio: Number(visualRatio.toFixed(3)),
      fontSize, fontWeight, textLength,
      lineCount: Math.max(1, Math.ceil((el.getBoundingClientRect().height || fontSize) / Math.max(fontSize, parseFloat(cs.lineHeight) || fontSize * 1.2))),
      signals
    };
  }

  function visualProfile(el, kind) {
    const cs = getComputedStyle(el);
    const foreground = parseCssColor(cs.color);
    let background = null;
    let backdrop = el;
    while (backdrop && backdrop !== document.documentElement) {
      const candidate = parseCssColor(getComputedStyle(backdrop).backgroundColor);
      if (candidate && candidate.a > .92) { background = candidate; break; }
      backdrop = backdrop.parentElement;
    }
    if (!background) background = parseCssColor(getComputedStyle(document.body).backgroundColor);
    const fgLum = colorLuminance(foreground);
    const bgLum = colorLuminance(background);
    const contrast = fgLum == null || bgLum == null ? 1
      : (Math.max(fgLum, bgLum) + .05) / (Math.min(fgLum, bgLum) + .05);
    const tag = el.tagName;
    const interactive = el.matches?.('a,button,input,select,textarea,[role="button"],[tabindex]:not([tabindex="-1"])') || false;
    const hierarchy = textHierarchyProfile(el);
    const heading = hierarchy.isHeading;
    const fontSize = parseFloat(cs.fontSize) || 16;
    const fontWeight = Number.parseInt(cs.fontWeight, 10) || 400;
    const backgroundAlpha = parseCssColor(cs.backgroundColor)?.a || 0;
    const imageSurface = cs.backgroundImage && cs.backgroundImage !== 'none';
    const hasBorder = ['Top','Right','Bottom','Left'].some((side) => parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== 'none');
    const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
    const zIndex = cs.zIndex === 'auto' ? 0 : (Number.parseInt(cs.zIndex, 10) || 0);
    const hasSurface = backgroundAlpha > .08 || !!imageSurface || !!hasBorder || !!hasShadow;
    let role = interactive ? 'interactive' : heading ? 'heading' : kind === 'media' ? 'media'
      : hasSurface && (parseFloat(cs.paddingTop) + parseFloat(cs.paddingLeft) > 10) ? 'surface' : 'content';
    const contrastSalience = clamp((contrast - 1) / 10, 0, 1) * .46;
    const scaleSalience = clamp((fontSize - 16) / 42, 0, .38);
    const weightSalience = clamp((fontWeight - 400) / 500, 0, .16);
    const structureSalience = (heading ? .34 : 0) + (interactive ? .44 : 0)
      + (hasShadow ? .10 : 0) + (imageSurface ? .12 : 0) + (hasBorder ? .06 : 0)
      + (Math.abs(zIndex) >= 2 ? .08 : 0) + hierarchy.confidence * .24;
    return {
      role, contrast: Number(contrast.toFixed(2)), salience: clamp(contrastSalience + scaleSalience + weightSalience + structureSalience, 0, 1.65),
      fontSize, fontWeight, headingConfidence: hierarchy.confidence, headingSignals: hierarchy.signals,
      heading: hierarchy.isHeading, zIndex, hasSurface, interactive: !!interactive,
      backgroundImage: !!imageSurface, hasShadow: !!hasShadow, hasBorder: !!hasBorder
    };
  }

  function colorToCss(color) {
    const c = typeof color === 'string' ? parseCssColor(color) : color;
    if (!c) return '';
    return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
  }

  function colorDistance(a, b) {
    const x = typeof a === 'string' ? parseCssColor(a) : a;
    const y = typeof b === 'string' ? parseCssColor(b) : b;
    if (!x || !y) return 1;
    return Math.sqrt((x.r-y.r)**2 + (x.g-y.g)**2 + (x.b-y.b)**2) / 441.673;
  }

  function contrastRatio(foreground, background) {
    const fg = colorLuminance(typeof foreground === 'string' ? parseCssColor(foreground) : foreground);
    const bg = colorLuminance(typeof background === 'string' ? parseCssColor(background) : background);
    if (fg == null || bg == null) return 1;
    return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
  }

  function textSurfaceColor(task) {
    let node = task?.el;
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      const color = parseCssColor(cs.backgroundColor);
      if (color && color.a > .92) return color;
      node = node.parentElement;
    }
    return parseCssColor(palette.paper) || { r: 17, g: 17, b: 15, a: 1 };
  }

  function getSharedTextPalette() {
    if (sharedTextPalette) return sharedTextPalette;
    const counts = new Map();
    const add = (color, label, weight = 1) => {
      const rgb = parseCssColor(color);
      if (!rgb || rgb.a < .75) return;
      const key = `${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)}`;
      const current = counts.get(key);
      if (current) current.count += weight;
      else counts.set(key, { color: colorToCss(rgb), label, count: weight, rgb });
    };
    // Reuse the page's existing text palette. Count once per task/color so a
    // long paragraph does not outweigh the rest of the design system.
    for (const task of tasks) {
      if (task.kind !== 'text') continue;
      const seen = new Set();
      for (const part of task.parts || []) {
        const color = part.style?.color;
        const rgb = parseCssColor(color);
        if (!rgb) continue;
        const key = `${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        add(color, 'SITE', 1);
      }
      if (seen.size >= 6) continue;
    }
    add(palette.ink, 'INK', .85);
    add(palette.muted, 'MUTED', .45);
    add(palette.accent, 'ACCENT', .75);
    add(palette.selection, 'SELECTION', .35);
    if (Array.isArray(config.textColorPalette)) {
      config.textColorPalette.slice(0, 16).forEach((color, index) => add(color, `CUSTOM ${index + 1}`, .7));
    }
    sharedTextPalette = [...counts.values()];
    return sharedTextPalette;
  }

  function scoreTextColor(task, candidate, baseColor, background, target = null) {
    const style = task.parts[target?.startIndex ?? 0]?.style || task.parts[0]?.style || {};
    const large = (style.fontSize || 16) >= 24 || Number.parseInt(style.weight, 10) >= 700;
    const minimum = large ? 3 : 4.5;
    const contrast = contrastRatio(candidate.rgb, background);
    const contrastPenalty = Math.max(0, minimum - contrast) * 22;
    const extremePenalty = Math.max(0, contrast - 14) * .12;
    const changePenalty = colorDistance(candidate.color, baseColor) * 1.35;
    const reuseBonus = Math.min(6, candidate.count || 0) * .22;
    const isHeading = /^H[1-6]$/.test(task.el?.tagName || '');
    const headingAccentBonus = isHeading && candidate.label === 'ACCENT' ? .55 : 0;
    // Explicitly marked white phrases are deliberate author-approved emphasis
    // targets: prefer the site's accent palette while still enforcing contrast.
    const explicitAccentBonus = target?.forceAccent && candidate.label === 'ACCENT' ? 2.6 : 0;
    return contrastPenalty + extremePenalty + changePenalty - reuseBonus - headingAccentBonus - explicitAccentBonus;
  }

  function detectTextEmphasisTargets(task) {
    if (!task?.parts?.length || !task.el) return [];
    const baseColor = task.style?.color || getComputedStyle(task.el).color || getBuildTextColor();
    const forbidden = 'a,button,[role="link"],[role="button"],code,pre,[data-swarm-ignore],[data-cs-ignore]';
    const anchors = new Array(task.parts.length).fill(null);
    const explicitMatches = new Array(task.parts.length).fill(false);
    const matches = new Array(task.parts.length).fill(false);
    for (let index = 0; index < task.parts.length; index++) {
      const part = task.parts[index];
      const parent = part.node?.parentElement;
      if (!parent || parent.closest(forbidden)) continue;
      let node = parent;
      let explicitAnchor = null;
      let colorAnchor = null;
      while (node && node !== task.el.parentElement) {
        if (node.matches?.('[data-swarm-emphasis],[data-color-emphasis],[data-text-accent],[data-swarm-accent]')) explicitAnchor = node;
        if (node !== task.el && node.matches?.('em,strong,mark,b,span')) {
          const nodeColor = getComputedStyle(node).color;
          if (colorDistance(nodeColor, baseColor) >= TEXT_EMPHASIS_DISTANCE) colorAnchor = node;
        }
        if (node === task.el) break;
        node = node.parentElement;
      }
      // Prefer the outermost explicitly marked/colored wrapper. This keeps a
      // phrase such as <em>visual <strong>structure</strong></em> as one target
      // even though it is split across multiple DOM text nodes.
      const anchor = explicitAnchor || colorAnchor;
      if (anchor) { anchors[index] = anchor; explicitMatches[index] = !!explicitAnchor; matches[index] = true; }
    }

    const targets = [];
    let i = 0;
    while (i < task.parts.length) {
      if (!matches[i]) { i++; continue; }
      const first = task.parts[i];
      const anchor = anchors[i];
      const startIndex = i;
      const sourceColor = first.style?.color || baseColor;
      const explicit = explicitMatches[startIndex];
      while (i < task.parts.length && matches[i] && anchors[i] === anchor
        && explicitMatches[i] === explicit
        && colorDistance(task.parts[i].style?.color || baseColor, sourceColor) < .012) i++;
      const endIndex = i;
      const text = task.parts.slice(startIndex, endIndex).map((part) => part.text).join('');
      const words = text.trim().split(/\s+/u).filter(Boolean);
      const maxPhraseChars = clamp(Number(config.maxAccentPhraseChars) || 72, 16, 180);
      const maxPhraseWords = clamp(Number(config.maxAccentPhraseWords) || 8, 2, 20);
      if (!/\p{L}/u.test(text) || text.trim().length < 2 || text.trim().length > maxPhraseChars || words.length > maxPhraseWords) continue;
      const rects = task.parts.slice(startIndex, endIndex).map((part) => part.rect || part.fallbackRect).filter(Boolean);
      targets.push({
        startIndex, endIndex, text: text.trim(), sourceColor, explicit,
        forceAccent: explicit && colorDistance(sourceColor, getBuildTextColor()) < .012,
        background: textSurfaceColor(task), emphasisElement: anchor,
        rect: rects.length ? {
          x: Math.min(...rects.map((rect) => rect.x)),
          y: Math.min(...rects.map((rect) => rect.y)),
          w: Math.max(...rects.map((rect) => rect.x + rect.w)) - Math.min(...rects.map((rect) => rect.x)),
          h: Math.max(...rects.map((rect) => rect.y + rect.h)) - Math.min(...rects.map((rect) => rect.y))
        } : null
      });
    }
    return targets.slice(0, clamp(Number(config.maxAccentPhrasesPerTask) || 3, 1, 6));
  }

  function makeTextColorReview(task, target, targetIndex, targetCount) {
    const baseColor = target.sourceColor || getBuildTextColor();
    const baseRgb = parseCssColor(baseColor);
    const background = target.background || textSurfaceColor(task);
    const paletteCandidates = getSharedTextPalette();
    const candidates = [];
    const seen = new Set();
    const push = (entry) => {
      const rgb = parseCssColor(entry.color);
      if (!rgb || rgb.a < .75) return;
      const key = `${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)}`;
      if (seen.has(key)) return;
      seen.add(key);
      const item = { ...entry, rgb, color: colorToCss(rgb) };
      item.contrast = contrastRatio(rgb, background);
      item.score = scoreTextColor(task, item, baseColor, background, target);
      candidates.push(item);
    };
    push({ color: baseColor, label: 'ORIGINAL', count: 2.5 });
    for (const candidate of paletteCandidates) push(candidate);
    const targetStyle = task.parts[target.startIndex]?.style || {};
    const threshold = (targetStyle.fontSize || 16) >= 24 || Number.parseInt(targetStyle.weight, 10) >= 700 ? 3 : 4.5;
    const usable = candidates.filter((candidate) => candidate.label === 'ORIGINAL' || candidate.contrast >= threshold);
    const sorted = usable.sort((a, b) => a.score - b.score || b.count - a.count);
    const original = candidates.find((candidate) => colorDistance(candidate.color, baseColor) < .012)
      || { color: colorToCss(baseRgb) || baseColor, label: 'ORIGINAL', score: 0, contrast: contrastRatio(baseColor, background) };
    const alternatives = sorted.filter((candidate) => colorDistance(candidate.color, baseColor) > .025);
    const options = [original, ...alternatives.slice(0, 3)];
    for (const fallback of [palette.accent, palette.ink, '#f0eee9', '#25231f']) {
      if (options.length >= 4) break;
      const rgb = parseCssColor(fallback);
      if (!rgb) continue;
      const item = { color: colorToCss(rgb), label: 'OPTION', count: .2, rgb, contrast: contrastRatio(rgb, background) };
      item.score = scoreTextColor(task, item, baseColor, background, target) + 3;
      if (!options.some((entry) => colorDistance(entry.color, item.color) < .025)) options.push(item);
    }
    const winner = sorted[0] || original;
    const winnerIsClose = colorDistance(winner.color, baseColor) < .025;
    const authoredAccent = colorDistance(baseColor, getBuildTextColor()) >= TEXT_EMPHASIS_DISTANCE;
    const authoredAccentReadable = authoredAccent && original.contrast >= threshold;
    // Keep an author's existing accent when it already clears the contrast
    // threshold. Only explicitly marked white phrases should proactively seek
    // a new accent; low-contrast authored accents may be improved by review.
    const preserveOriginal = winnerIsClose || (!target.forceAccent && authoredAccentReadable);
    const chosen = preserveOriginal ? original : winner;
    const formatEnd = task.formatRuns?.length ? Math.max(...task.formatRuns.map((run) => run.endProgress)) : (task.typingFraction || TYPE_REVEAL_FRACTION) + .035;
    const startBase = formatEnd + .025;
    const totalSpan = Math.min(.30, .16 + Math.max(0, targetCount - 1) * .045);
    const perTarget = totalSpan / Math.max(1, targetCount);
    const startProgress = startBase + targetIndex * perTarget;
    return {
      targetIndex, startIndex: target.startIndex, endIndex: target.endIndex,
      targetText: target.text, targetRect: target.rect, explicit: !!target.explicit, forceAccent: !!target.forceAccent,
      startProgress, endProgress: Math.min(.975, startProgress + perTarget),
      baseColor: colorToCss(baseRgb) || baseColor,
      options: options.slice(0, 4), bestColor: chosen.color, bestLabel: chosen.label,
      bestIndex: Math.max(0, options.findIndex((entry) => colorDistance(entry.color, chosen.color) < .025)),
      previewIndex: 0, previewColor: getBuildTextColor(),
      stage: 'prepared', active: false, selected: false, applied: false,
      appliedAt: 0, preserved: preserveOriginal,
      contrastBefore: Number(contrastRatio(baseColor, background).toFixed(2)),
      contrastAfter: Number(chosen.contrast.toFixed(2))
    };
  }

  function prepareTextColorReviews(task) {
    if (task.colorReviewsPrepared || task.kind !== 'text') return task.colorReviews || [];
    task.colorReviewsPrepared = true;
    const targets = detectTextEmphasisTargets(task);
    task.colorReviews = targets.map((target, index) => makeTextColorReview(task, target, index, targets.length));
    task.colorReview = task.colorReviews[0] || null;
    textColorReviewCount += task.colorReviews.length;
    return task.colorReviews;
  }

  // The task clock is a sum of distinct phases: real key/pause durations,
  // 500 ms idle + one hard blink, then formatting, accent review, and links.
  function configureTextTaskSchedule(task) {
    if (!task || task.kind !== 'text') return null;
    const typingMs = task.textMode === 'type'
      ? (task.charTimeline?.total || 1200)
      : Math.max(900, task.duration || 1200);
    const postTypingIdleMs = task.textMode === 'type' ? TYPE_POST_TYPING_HOLD_MS : 420;
    const formatCount = task.formatRuns?.length || 0;
    const colorCount = task.colorReviews?.length || 0;
    const formatMs = formatCount ? Math.max(240, formatCount * TYPE_FORMAT_PER_RUN_MS) : 0;
    const colorMs = colorCount ? Math.max(280, colorCount * TYPE_COLOR_PER_PHRASE_MS) : 0;
    const linkCount = task.hyperlinkTargets?.length || 0;
    const linkMs = linkCount ? Math.min(1200, Math.max(300, linkCount * 300)) : 0;
    const completionTailMs = 60;
    const totalMs = Math.max(1, typingMs + postTypingIdleMs + formatMs + colorMs + linkMs + completionTailMs);
    task.textTypingDurationMs = typingMs;
    task.textPostTypingIdleMs = postTypingIdleMs;
    task.textFormatDurationMs = formatMs;
    task.textColorDurationMs = colorMs;
    task.textTotalDurationMs = totalMs;
    task.duration = totalMs;
    task.typingFraction = typingMs / totalMs;
    const formatStartMs = typingMs + postTypingIdleMs;
    const colorStartMs = formatStartMs + formatMs;
    const linkStartMs = colorStartMs + colorMs;
    task.textEditStartProgress = formatStartMs / totalMs;
    task.textColorStartProgress = colorStartMs / totalMs;
    task.textLinkStartProgress = linkMs ? linkStartMs / totalMs : 1;
    task.textLinkEndProgress = linkMs ? (linkStartMs + linkMs) / totalMs : 1;
    task.textLinkDurationMs = linkMs;
    if (formatCount) {
      const perRun = formatMs / formatCount;
      task.formatRuns.forEach((run, index) => {
        const start = formatStartMs + index * perRun;
        run.startProgress = start / totalMs;
        run.endProgress = (start + perRun * .96) / totalMs;
      });
    }
    if (colorCount) {
      const perReview = colorMs / colorCount;
      task.colorReviews.forEach((review, index) => {
        const start = colorStartMs + index * perReview;
        review.startProgress = start / totalMs;
        review.endProgress = (start + perReview * .97) / totalMs;
      });
    }
    task.textPhaseSchedule = {
      typingMs, postTypingIdleMs, formatMs, colorMs, linkMs, totalMs,
      caretIdleWaitMs: task.textMode === 'type' ? TYPE_CARET_IDLE_WAIT_MS : 0,
      caretBlinkCycleMs: task.textMode === 'type' ? TYPE_CARET_BLINK_CYCLE_MS : 0
    };
    return task.textPhaseSchedule;
  }

  function ensureTextColorStylesheet() {
    if (textColorStyleSheet) return textColorStyleSheet;
    if (!document.head) return null;
    textColorStyleElement = document.createElement('style');
    textColorStyleElement.setAttribute('data-everiste-swarm-style', 'text-color-review');
    textColorStyleElement.textContent = '/* EveristeNoir text color decisions */';
    document.head.append(textColorStyleElement);
    textColorStyleSheet = textColorStyleElement.sheet;
    return textColorStyleSheet;
  }

  function restoreTextColorOverride(task) {
    const entries = textColorEntries.get(task);
    if (!entries) return;
    for (const entry of entries) {
      try { window.CSS?.highlights?.delete(entry.name); } catch (_) {}
      if (textColorStyleSheet && entry.rule) {
        for (let i = textColorStyleSheet.cssRules.length - 1; i >= 0; i--) {
          if (textColorStyleSheet.cssRules[i] === entry.rule) { textColorStyleSheet.deleteRule(i); break; }
        }
      }
    }
    textColorEntries.delete(task);
  }

  function applyTextColor(task, color, review) {
    if (!task || !review || !task.parts?.length || !color) return false;
    const normalized = colorToCss(color) || color;
    const first = task.parts[review.startIndex];
    const last = task.parts[review.endIndex - 1];
    if (!first?.node || !last?.node || !first.node.isConnected || !last.node.isConnected) return false;
    // CSS Custom Highlight styles an exact DOM Range without wrapping or
    // recoloring its parent. This is intentionally phrase-scoped: neighboring
    // words in the same heading/paragraph remain untouched.
    if (!window.CSS?.highlights || typeof window.Highlight !== 'function') return false;
    const range = document.createRange();
    try {
      range.setStart(first.node, first.start);
      range.setEnd(last.node, last.end);
    } catch (_) { return false; }
    const sheet = ensureTextColorStylesheet();
    if (!sheet) return false;
    const name = `everisteNoirAccent${++textColorRuleCounter}`;
    const highlight = new Highlight(range);
    try { window.CSS.highlights.set(name, highlight); }
    catch (_) { return false; }
    let rule = null;
    if (sheet) {
      try {
        const index = sheet.insertRule(`::highlight(${name}){color:${normalized};-webkit-text-fill-color:${normalized};}`, sheet.cssRules.length);
        rule = sheet.cssRules[index];
      } catch (_) {
        window.CSS.highlights.delete(name);
        return false;
      }
    }
    const entries = textColorEntries.get(task) || [];
    entries.push({ name, highlight, rule, review });
    textColorEntries.set(task, entries);
    review.highlightName = name;
    task.textColorApplied = true;
    textColorAppliedCount++;
    return true;
  }

  function reviewForPart(task, partIndex) {
    return (task.colorReviews || []).find((review) => partIndex >= review.startIndex && partIndex < review.endIndex) || null;
  }

  function formatRunForPart(task, partIndex) {
    return (task.formatRuns || []).find((run) => partIndex >= run.startIndex && partIndex < run.endIndex) || null;
  }

  function textPartRenderColor(task, partIndex) {
    const review = reviewForPart(task, partIndex);
    if (review?.active && review.previewColor) return review.previewColor;
    if (review?.applied) return review.bestColor;
    return getBuildTextColor();
  }

  function textPartRenderStyle(task, partIndex) {
    const part = task.parts[partIndex];
    const original = part?.style || {};
    const run = formatRunForPart(task, partIndex);
    if (run?.applied) return original;
    if (!task.plainStyleCache) task.plainStyleCache = new WeakMap();
    let plain = task.plainStyleCache.get(original);
    if (!plain) {
      plain = { ...original, weight: '400', fontStyle: 'normal', color: getBuildTextColor(),
        textDecoration: 'none', textShadow: 'none', fontVariant: 'normal',
        fontVariantCaps: 'normal', fontVariationSettings: 'normal', fontFeatureSettings: 'normal' };
      task.plainStyleCache.set(original, plain);
    } else plain.color = getBuildTextColor();
    return plain;
  }

  function updateTextFormatting(task, progress, t) {
    if (task.kind !== 'text' || !task.formatRuns?.length) return null;
    let active = null;
    for (const run of task.formatRuns) {
      const span = Math.max(.001, run.endProgress - run.startProgress);
      const q = clamp((progress - run.startProgress) / span);
      run.progress = q;
      run.active = !run.applied && progress >= run.startProgress && q < .995;
      run.selected = run.active && q >= .08 && q < .86;
      if (run.active) active = run;
      if (q < .18) run.stage = 'selecting-format';
      else if (q < .72) run.stage = 'applying-format';
      else run.stage = 'format-committed';
      if (q >= .88 && !run.applied) {
        run.applied = true;
        run.appliedAt = t;
        run.appliedOwnerCount = applySourceTextFormatting(task, run);
        clearSourceFormatSelection(task);
        task.formatAppliedCount++;
        emitEvent('textformat', { taskId: task.id, startIndex: run.startIndex, endIndex: run.endIndex,
          text: task.parts.slice(run.startIndex, run.endIndex).map((part) => part.text).join(''), flags: [...run.flags],
          appliedOwnerCount: run.appliedOwnerCount || 0 });
      }
    }
    // A task may contain several disjoint style runs. Selecting one run inside
    // the loop and clearing the highlight for the following queued run erased
    // the selection in the same frame. Resolve the active selection once after
    // all runs have been evaluated, so the editor highlight survives until the
    // apply-font / bold / italic commit frame.
    if (SOURCE_DOM_MODE) updateSourceFormatSelection(task, active?.selected ? active : null);
    task.formatReview = active || task.formatRuns.find((run) => !run.applied) || null;
    return task.formatReview;
  }

  function updateTextColorReview(task, progress, t) {
    if (task.kind !== 'text') return null;
    const start = task.textColorStartProgress ?? (task.formatRuns?.length
      ? Math.max(...task.formatRuns.map((run) => run.endProgress)) + .02
      : (task.typingFraction || TYPE_REVEAL_FRACTION) + .045);
    if (progress < start && !task.colorReviewsPrepared) return null;
    const reviews = prepareTextColorReviews(task);
    if (!reviews.length) { task.colorReview = null; return null; }
    let activeReview = null;
    for (const review of reviews) {
      const span = Math.max(.001, review.endProgress - review.startProgress);
      const q = clamp((progress - review.startProgress) / span);
      review.progress = q;
      review.active = progress >= review.startProgress && progress < review.endProgress && q < .985;
      if (review.active) activeReview = review;
      if (q < .12) {
        review.stage = 'selecting-text'; review.previewIndex = 0; review.previewColor = getBuildTextColor();
      } else if (q < .26) {
        review.stage = 'opening-palette'; review.previewIndex = 0; review.previewColor = getBuildTextColor();
      } else if (q < .78) {
        review.stage = 'previewing-color';
        const step = clamp((q - .26) / .52);
        review.previewIndex = Math.min(review.options.length - 1, 1 + Math.floor(step * Math.max(1, review.options.length - 1)));
        review.previewColor = review.options[review.previewIndex]?.color || review.baseColor;
      } else if (q < .92) {
        review.stage = 'applying-color'; review.previewIndex = review.bestIndex;
        review.previewColor = review.bestColor;
      } else {
        review.stage = 'color-committed'; review.previewIndex = review.bestIndex;
        review.previewColor = review.bestColor;
      }
      if (q >= .84 && !review.applied) {
        const changed = applyTextColor(task, review.bestColor, review);
        review.applied = true; review.appliedAt = t;
        review.changed = changed;
        if (review.preserved) textColorPreservedCount++;
        emitEvent('textcolor', {
          taskId: task.id, phrase: review.targetText, startIndex: review.startIndex,
          endIndex: review.endIndex, color: review.bestColor, changed,
          preserved: review.preserved, contrastBefore: review.contrastBefore,
          contrastAfter: review.contrastAfter, label: review.bestLabel
        });
      }
    }
    task.colorReview = activeReview || reviews.find((review) => !review.applied) || reviews[reviews.length - 1];
    return task.colorReview;
  }

  function textTargetDocumentRect(task, review = task?.colorReview) {
    if (!task?.parts?.length || !review) return task?.docRect || null;
    const rects = task.parts.slice(review.startIndex, review.endIndex)
      .map((part) => part.rect || part.fallbackRect).filter((rect) => rect && rect.w > 0 && rect.h > 0);
    if (!rects.length) return review.targetRect || task.docRect;
    const x = Math.min(...rects.map((rect) => rect.x));
    const y = Math.min(...rects.map((rect) => rect.y));
    return { x, y, w: Math.max(...rects.map((rect) => rect.x + rect.w)) - x,
      h: Math.max(...rects.map((rect) => rect.y + rect.h)) - y };
  }

  function clippedDocumentRect(el) {
    let clip = null;
    let ancestor = el.parentElement;
    while (ancestor && ancestor !== document.documentElement) {
      const cs = getComputedStyle(ancestor);
      const clipsX = !['visible','unset','initial'].includes(cs.overflowX || cs.overflow);
      const clipsY = !['visible','unset','initial'].includes(cs.overflowY || cs.overflow);
      if (clipsX || clipsY) {
        const r = ancestor.getBoundingClientRect();
        const box = {
          x: r.left + scrollX + (ancestor.clientLeft || 0),
          y: r.top + scrollY + (ancestor.clientTop || 0),
          w: Math.max(0, ancestor.clientWidth || r.width),
          h: Math.max(0, ancestor.clientHeight || r.height)
        };
        if (!clip) clip = {
          x: clipsX ? box.x : -1e7,
          y: clipsY ? box.y : -1e7,
          w: clipsX ? box.w : 2e7,
          h: clipsY ? box.h : 2e7
        };
        else {
          if (clipsX) {
            const right = Math.min(clip.x + clip.w, box.x + box.w);
            clip.x = Math.max(clip.x, box.x);
            clip.w = Math.max(0, right - clip.x);
          }
          if (clipsY) {
            const bottom = Math.min(clip.y + clip.h, box.y + box.h);
            clip.y = Math.max(clip.y, box.y);
            clip.h = Math.max(0, bottom - clip.y);
          }
        }
      }
      ancestor = ancestor.parentElement;
    }
    return clip;
  }

  function scrollAncestorsOf(el) {
    const found = [];
    let ancestor = el.parentElement;
    const documentScroller = document.scrollingElement || document.documentElement;
    while (ancestor && ancestor !== document.documentElement) {
      // Body-level overflow clipping is not a nested scroller. Treating Safari's
      // body (often overflow-x:hidden) as one made glyph anchors re-read live
      // Range boxes after each document scroll, which can jump when the masked
      // owner temporarily uses the neutral typing font. Only true, independently
      // scrollable containers use live Range projection; document scroll always
      // uses the immutable scan anchors plus the page scroll offset.
      if (ancestor !== document.body && ancestor !== documentScroller) {
        const cs = getComputedStyle(ancestor);
        const overflowX = /^(auto|scroll|overlay|hidden)$/.test(cs.overflowX);
        const overflowY = /^(auto|scroll|overlay|hidden)$/.test(cs.overflowY);
        const scrollsX = overflowX && ancestor.scrollWidth > ancestor.clientWidth + 1;
        const scrollsY = overflowY && ancestor.scrollHeight > ancestor.clientHeight + 1;
        if (scrollsX || scrollsY) found.push(ancestor);
      }
      ancestor = ancestor.parentElement;
    }
    return found;
  }

  function collectHyperlinkTargets(el, parts = []) {
    if (!el) return [];
    const anchors = [ ...(el.tagName === 'A' ? [el] : []), ...el.querySelectorAll('a[href]') ];
    const targets = [];
    for (const anchor of anchors) {
      const rawHref = anchor.getAttribute('href');
      if (!rawHref) continue;
      // Only animate an anchor whose visible text is part of this task.
      if (parts.length && !parts.some((part) => part.node?.parentElement?.closest('a[href]') === anchor)) continue;
      let href = rawHref;
      let display = rawHref;
      try {
        const parsed = new URL(rawHref, document.baseURI);
        if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol) && !rawHref.startsWith('#')) continue;
        href = parsed.href;
        display = parsed.protocol === 'http:' || parsed.protocol === 'https:'
          ? `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}${parsed.hash}`
          : rawHref;
      } catch (_) {
        if (!rawHref.startsWith('#') && !/^(mailto:|tel:)/i.test(rawHref)) continue;
      }
      const rect = anchor.getBoundingClientRect();
      targets.push({ el: anchor, rawHref, href, display, label: (anchor.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90),
        rect: { x: rect.left + scrollX, y: rect.top + scrollY, w: rect.width, h: rect.height } });
    }
    return targets;
  }
  function makeTask(el, kind, domOrder, signature = taskSignature(el, kind)) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const textParts = kind === 'text' || kind === 'shape' ? collectTextSegments(el) : [];
    const hyperlinkTargets = kind === 'text' ? collectHyperlinkTargets(el, textParts) : [];
    const controlLabelText = kind === 'control' ? controlLabel(el) : '';
    const measured = kind === 'text' && textParts.length
      ? unionRects(textParts.map((p) => p.range.getBoundingClientRect()))
      : r;
    const width = Math.max(1, measured.width || r.width);
    const height = Math.max(1, measured.height || r.height);
    const mode = kind === 'text' ? textBuildMode(el, textParts)
      : kind === 'control' ? 'pop'
      : kind === 'media' ? 'media'
      : kind === 'frame' ? 'frame'
      : kind;
    const wordGroups = kind === 'text' && mode === 'words' ? makeWordGroups(textParts) : [];
    const charTimeline = kind === 'text' && mode === 'type' ? characterTimeline(textParts, el) : null;
    const wordsTimeline = kind === 'text' && mode === 'words' ? wordTimeline(wordGroups, textParts) : null;
    const textDuration = estimateTextTaskDuration(mode, textParts, charTimeline, wordGroups);
    const typingFraction = mode === 'type' ? TYPE_REVEAL_FRACTION : .55;
    const formatRuns = kind === 'text' ? makeFormatRuns(textParts, typingFraction) : [];
    const estimate = kind === 'text' ? textDuration
      : kind === 'line' ? clamp(340 + Math.max(r.width, r.height) * .13, 420, 1050)
      : kind === 'media' ? 1250
      : kind === 'shape' ? 760
      : kind === 'control' ? 620
      : clamp(520 + Math.sqrt(r.width * r.height) * 1.05, 650, 1450);
    const region = getTaskRegion(el);
    const visualRegion = getVisualRegion(el);
    const visual = visualProfile(el, kind);
    const task = {
      el, kind, buildMode: mode, textMode: mode, domOrder,
      priority: clamp(semanticPriority(el, kind) + visual.salience, -2, 6.65), visual,
      regionNode: region.node, regionId: region.id,
      visualRegionNode: visualRegion.node, visualRegionId: visualRegion.id, supervisorId: visualRegion.id,
      pendingSince: now(), pageBand: 0, longPage: false, clipRect: null,
      scrollAncestors: [], layout: null,
      id: el.getAttribute('data-layer') || el.getAttribute('data-cs-label') || `${el.tagName.toLowerCase()} / ${domOrder + 1}`,
      label: el.getAttribute('data-cs-label') || el.getAttribute('aria-label') || '',
      parts: textParts, revealAlpha: SOURCE_DOM_MODE ? null : new Float32Array(textParts.length), wordGroups, charTimeline, wordsTimeline,
      hyperlinkTargets, linkReview: null, typingMirror: null, typingUsedInlineDOM: false,
      typingScript: charTimeline?.script || [], typoCount: charTimeline?.profile?.mistakeCount || 0, formatRuns, formatReview: null, formatAppliedCount: 0,
      typingFraction, typingFrontier: null, caretFrontier: null, typoFlash: null, plainStyleCache: new WeakMap(), layerHiddenByEngine: false, controlLabel: controlLabelText, docRect: null, style: {
        background: cs.backgroundColor,
        backgroundImage: cs.backgroundImage,
        borderColor: cs.borderTopColor,
        borderWidth: parseFloat(cs.borderTopWidth) || 0,
        borderStyle: cs.borderTopStyle,
        borders: ['Top','Right','Bottom','Left'].map((side) => ({
          width: parseFloat(cs[`border${side}Width`]) || 0,
          style: cs[`border${side}Style`],
          color: cs[`border${side}Color`]
        })),
        borderRadius: parseFloat(cs.borderTopLeftRadius) || 0,
        boxShadow: cs.boxShadow,
        backgroundSize: cs.backgroundSize,
        backgroundPosition: cs.backgroundPosition,
        objectFit: cs.objectFit,
        objectPosition: cs.objectPosition,
        opacity: Number(cs.opacity || 1),
        color: cs.color,
        controlColor: cs.color,
        controlBackground: cs.backgroundColor,
        controlBorderColor: cs.borderTopColor,
        controlBorderWidth: parseFloat(cs.borderTopWidth) || 1,
        controlRadius: parseFloat(cs.borderTopLeftRadius) || 3,
        lineColor: el.tagName === 'HR' ? cs.borderTopColor : (alphaOf(cs.backgroundColor) > 0 ? cs.backgroundColor : cs.borderTopColor),
        lineWidth: Math.max(parseFloat(cs.borderTopWidth) || 0, parseFloat(cs.borderBottomWidth) || 0, parseFloat(cs.borderLeftWidth) || 0, parseFloat(cs.borderRightWidth) || 0, 1)
      },
      bgImage: !SOURCE_DOM_MODE && kind === 'frame' ? createBackgroundAsset(el) : null,
      image: !SOURCE_DOM_MODE && kind === 'media' ? createMediaObject(el) : null,
      signature,
      duration: estimate,
      state: 'pending', progress: 0, worker: null,
      suspendedProgress: null, suspendedSourceVisibleCount: 0, suspendedTypingFrontier: null,
      resumeFromProgress: null, resumeFromVisibleCount: 0, suspendedAt: 0,
      suspendCount: 0, resumeCount: 0, lastResumeAt: 0, wasSuspended: false,
      parent: null, groupMaster: null, duplicateIndex: 0,
      sticky: cs.position === 'fixed' || cs.position === 'sticky',
      mediaDirection: el.getAttribute('data-cs-dir') || 't',
      copyEnabled: el.getAttribute('data-cs-copy') !== 'false',
      relocateEnabled: el.getAttribute('data-cs-relocate') === 'true',
      fontReady: false, fontSettled: kind !== 'text', fontApplied: false, fontAppliedAt: 0, selectionFlashUntil: 0,
      colorReview: null, colorReviews: [], colorReviewsPrepared: false, chosenTextColor: null, textColorApplied: false,
      fontWrapEvaluated: !!fontWrapFitEntries.get(el),
      fontWrapFit: fontWrapFitEntries.get(el)?.summary || null,
      fallbackWrapMetrics: null,
      lastRect: null, changedAt: 0, row: 0,
      guide: null
    };
    return task;
  }

  function unionRects(rects) {
    const valid = rects.filter((r) => r && r.width >= 0 && r.height > 0);
    if (!valid.length) return { x: 0, y: 0, width: 0, height: 0, left: 0, top: 0 };
    const left = Math.min(...valid.map((r) => r.left));
    const top = Math.min(...valid.map((r) => r.top));
    const right = Math.max(...valid.map((r) => r.right));
    const bottom = Math.max(...valid.map((r) => r.bottom));
    return { x: left, y: top, left, top, right, bottom, width: right - left, height: bottom - top };
  }

  function getElements() {
    const scopes = openQueryRoots();
    const all = [root];
    // Newly inserted elements bypass the moving page-band sampling window once.
    // This is crucial when content is appended near the end while the visitor
    // remains at the top of a long document.
    for (const el of pendingDiscoveryElements) if (el.isConnected) all.push(el);
    const pageHeight = Math.max(vh, document.documentElement.scrollHeight || vh);
    const pageProgress = clamp(scrollY / Math.max(1, pageHeight - vh));
    let remaining = MAX_DISCOVERY_NODES;
    for (let i = 0; i < scopes.length && remaining > 0; i++) {
      const scope = scopes[i];
      const cache = queryElementCache.get(scope);
      if (!cache) continue;
      const nodes = cache.items;
      const scopesLeft = scopes.length - i;
      const budget = Math.min(remaining, Math.max(160, Math.ceil(remaining / scopesLeft)));
      const count = Math.min(cache.members.size, budget);
      const start = Math.floor(pageProgress * Math.max(0, nodes.length - count));
      let accepted = 0;
      // Cache slots are append-only between occasional compactions; skip stale
      // membership entries without querying or traversing the whole subtree.
      for (let j = start; j < nodes.length && accepted < count; j++) {
        const el = nodes[j];
        if (!cache.members.has(el) || !el.isConnected) continue;
        all.push(el);
        accepted++;
      }
      remaining -= accepted;
    }
    // Fixed/sticky tasks already discovered stay attached while the moving DOM
    // scan window advances through later bands of a very long page.
    for (const [el, byKind] of taskIndex) {
      if (el.isConnected && [...byKind.values()].some((task) => task.sticky)) all.push(el);
    }
    return [...new Set(all)].filter((el) => visibleElement(el));
  }

  function discoverDescriptions() {
    const elements = getElements();
    const ownerSet = new Set(textOwnerCandidates(elements));
    const desc = [];
    let order = 0;

    for (const el of elements) {
      if (el === root) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const explicit = swarmHint(el) || buildHint(el);
      if (explicit === 'ignore' || explicit === 'skip' || explicit === 'none') continue;

      if (MEDIA_TAGS.has(el.tagName) || explicit === 'media') {
        desc.push({ el, kind: 'media', order: order++ });
        continue;
      }
      if (CONTROL_TAGS.has(el.tagName) || el.matches('button,[role=button]') || explicit === 'pop') {
        desc.push({ el, kind: 'control', order: order++ });
        continue;
      }

      // An explicit visual hint is authoritative. Do not also infer a second
      // frame task for the same shape element; duplicate layer tasks would
      // compete over one source mask and could expose it prematurely.
      if (explicit === 'shape') {
        desc.push({ el, kind: 'shape', order: order++ });
        continue;
      }
      if (explicit === 'line' || isLineElement(el, cs, r)) desc.push({ el, kind: 'line', order: order++ });
      else if (explicit === 'frame' || isFrameElement(el, cs, r)) desc.push({ el, kind: 'frame', order: order++ });
    }

    for (const el of ownerSet) {
      if (visibleElement(el)) desc.push({ el, kind: 'text', order: order++ });
    }

    // If a text node lives in an otherwise unrecognised custom element, the
    // owner candidate pass above still finds it. Sort all work in DOM order;
    // paint priority is applied separately during rendering.
    const byDocumentOrder = (a, b) => {
      if (a.el === b.el) return kindPriority(a.kind) - kindPriority(b.kind);
      const pos = a.el.compareDocumentPosition(b.el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return a.order - b.order;
    };
    desc.sort(byDocumentOrder);
    if (desc.length <= MAX_TASKS) return desc;

    // Long pages use a bounded working set around the current viewport. The
    // persistent element->task index retains completed state so visited bands
    // can be restored when the visitor scrolls back to them.
    const viewportTop = scrollY - vh * .65;
    const viewportBottom = scrollY + vh * 3.1;
    const viewportCenter = scrollY + vh * .85;
    const ranked = [...desc].sort((a, b) => {
      const ar = a.el.getBoundingClientRect();
      const br = b.el.getBoundingClientRect();
      const ay = ar.top + scrollY + ar.height * .5;
      const by = br.top + scrollY + br.height * .5;
      const aDistance = ay < viewportTop ? viewportTop - ay : ay > viewportBottom ? ay - viewportBottom : Math.abs(ay - viewportCenter) * .28;
      const bDistance = by < viewportTop ? viewportTop - by : by > viewportBottom ? by - viewportBottom : Math.abs(by - viewportCenter) * .28;
      const aMutation = pendingDiscoveryElements.has(a.el) ? -1e7 : 0;
      const bMutation = pendingDiscoveryElements.has(b.el) ? -1e7 : 0;
      return (aDistance - semanticPriority(a.el, a.kind) * 150 + aMutation)
        - (bDistance - semanticPriority(b.el, b.kind) * 150 + bMutation);
    });
    const selected = ranked.slice(0, MAX_TASKS);
    selected.sort(byDocumentOrder);
    return selected;
  }

  function kindPriority(kind) {
    return ({ frame: 0, line: 1, control: 2, media: 3, shape: 4, text: 5 })[kind] ?? 9;
  }

  // Index paintable tasks by document-space vertical bands. Scroll work now
  // checks only nearby bands instead of filtering the entire task graph (up to
  // 5000 nodes) on every wheel/trackpad event.
  function rebuildPaintBands() {
    paintBands = new Map();
    stickyPaintTasks = [];
    paintBandHeight = Math.max(900, vh * 1.7);
    for (const task of paintTasks) {
      if (!task.docRect) continue;
      if (task.sticky) { stickyPaintTasks.push(task); continue; }
      const first = Math.floor(task.docRect.y / paintBandHeight);
      const last = Math.floor((task.docRect.y + Math.max(1, task.docRect.h)) / paintBandHeight);
      for (let band = first; band <= last && band - first < 32; band++) {
        let bucket = paintBands.get(band);
        if (!bucket) paintBands.set(band, bucket = []);
        bucket.push(task);
      }
    }
  }

  // Rebuild the viewport paint list only when the viewport changes. The
  // spatial band index keeps this proportional to nearby layers, not page size.
  function refreshVisiblePaintTasks(force = false) {
    if (!paintTasks.length) { visiblePaintTasks = []; visibleCandidateCount = 0; return; }
    const x = scrollX, y = scrollY;
    if (!force && Math.abs(x - visibleCache.x) < 1 && Math.abs(y - visibleCache.y) < 1
      && visibleCache.w === vw && visibleCache.h === vh) return;
    visibleCache = { x, y, w: vw, h: vh };
    const left = x - vw * .12, right = x + vw * 1.12;
    const top = y - vh * .16, bottom = y + vh * 1.16;
    const firstBand = Math.floor(top / paintBandHeight);
    const lastBand = Math.floor(bottom / paintBandHeight);
    const candidates = new Set(stickyPaintTasks);
    for (let band = firstBand; band <= lastBand; band++) {
      const bucket = paintBands.get(band);
      if (bucket) for (const task of bucket) candidates.add(task);
    }
    visibleCandidateCount = candidates.size;
    visiblePaintTasks = [...candidates].filter((task) => {
      const r = task.docRect;
      return r && r.x + r.w >= left && r.x <= right && r.y + r.h >= top && r.y <= bottom;
    });
  }

  function updateRulerAnchor(task) {
    const part = task.kind === 'text' && task.parts?.length
      ? task.parts.find((entry) => entry.rect && entry.text.trim()) : null;
    if (part?.rect) {
      task.rulerAnchor = { x: part.rect.x, y: part.rect.y + part.rect.h * .82 };
    } else if (task.docRect) {
      task.rulerAnchor = { x: task.docRect.x + task.docRect.w * .5, y: task.docRect.y + task.docRect.h * .5 };
    } else task.rulerAnchor = null;
  }

  function setDocRect(task) {
    const r = task.el.getBoundingClientRect();
    const sy = scrollY;
    const sx = scrollX;
    const cs = getComputedStyle(task.el);
    task.docRect = { x: r.left + sx, y: r.top + sy, w: r.width, h: r.height };
    if (task.hyperlinkTargets?.length) {
      for (const target of task.hyperlinkTargets) {
        const linkRect = target.el?.getBoundingClientRect?.();
        target.rect = linkRect ? { x: linkRect.left + sx, y: linkRect.top + sy, w: linkRect.width, h: linkRect.height } : null;
      }
    }
    task.sticky = ['fixed','sticky'].includes(cs.position);
    task.scrollAncestors = scrollAncestorsOf(task.el);
    task.clipRect = clippedDocumentRect(task.el);
    task.layout = {
      position: cs.position,
      display: cs.display,
      writingMode: cs.writingMode || 'horizontal-tb',
      direction: cs.direction || 'ltr',
      textOrientation: cs.textOrientation || 'mixed',
      transform: cs.transform || 'none',
      zIndex: cs.zIndex || 'auto',
      overflowX: cs.overflowX || cs.overflow,
      overflowY: cs.overflowY || cs.overflow,
      scrollAncestorCount: task.scrollAncestors.length,
      gridColumn: cs.gridColumn || 'auto', gridRow: cs.gridRow || 'auto',
      flex: cs.flex || '0 1 auto', alignSelf: cs.alignSelf || 'auto', justifySelf: cs.justifySelf || 'auto',
      order: Number(cs.order) || 0,
      objectFit: cs.objectFit || 'fill', aspectRatio: cs.aspectRatio || 'auto',
      visualRegionId: task.visualRegionId || 0
    };
    task.pageBand = Math.floor(Math.max(0, task.docRect.y) / Math.max(900, vh * 1.7));
    task.longPage = task.docRect.y > MAX_DOCUMENT_HEIGHT || document.documentElement.scrollHeight > MAX_DOCUMENT_HEIGHT;
    if (task.kind === 'text' || task.kind === 'shape') {
      for (const part of task.parts) {
        const fragments = [...part.range.getClientRects()].filter((q) => q.width >= 0 && q.height > 0);
        const q = fragments.sort((a, b) => (b.width * b.height) - (a.width * a.height))[0]
          || part.range.getBoundingClientRect();
        part.rects = fragments.map((fragment) => ({
          x: fragment.left + sx, y: fragment.top + sy, w: fragment.width, h: fragment.height
        }));
        part.rect = q.height > 0
          ? { x: q.left + sx, y: q.top + sy, w: q.width, h: q.height }
          : null;
      }
      const liveRects = task.parts.map((part) => part.rect).filter(Boolean);
      const liveBounds = unionRects(liveRects.map((rect) => ({
        left: rect.x, top: rect.y, right: rect.x + rect.w, bottom: rect.y + rect.h, width: rect.w, height: rect.h
      })));
      if (liveBounds.width > 0 && liveBounds.height > 0) {
        task.docRect = { x: liveBounds.left, y: liveBounds.top, w: liveBounds.width, h: liveBounds.height };
      }
    }
    task.lastRect = { ...task.docRect };
    updateRulerAnchor(task);
    geometryMeasureCount++;
  }

  function captureFallbackTextRects(force = false) {
    const textTasks = tasks.filter((task) => task.kind === 'text' && task.parts.length
      && (force || task.parts.some((part) => !part.fallbackRect)));
    if (!textTasks.length || !root?.setAttribute) return;
    const marker = 'data-noir-font-probe';
    const previous = root.getAttribute(marker);
    const probeStyle = document.createElement('style');
    probeStyle.textContent = `[${marker}], [${marker}] * { font-family: Arial, sans-serif !important; }`;
    root.setAttribute(marker, '');
    document.head.append(probeStyle);
    try {
      for (const task of textTasks) for (const part of task.parts) {
        const q = part.range.getBoundingClientRect();
        const fragments = [...part.range.getClientRects()].filter((fragment) => fragment.width >= 0 && fragment.height > 0);
        part.fallbackRects = fragments.map((fragment) => ({
          x: fragment.left + scrollX, y: fragment.top + scrollY, w: fragment.width, h: fragment.height
        }));
        part.fallbackRect = q.height > 0
          ? { x: q.left + scrollX, y: q.top + scrollY, w: q.width, h: q.height }
          : null;
      }
    } finally {
      probeStyle.remove();
      if (previous === null) root.removeAttribute(marker);
      else root.setAttribute(marker, previous);
    }
    for (const task of textTasks) {
      if (!task.fontWrapEvaluated) task.fallbackWrapMetrics = textWrapMetrics(task, true);
    }
  }

  function textWrapMetrics(task, fallback = false) {
    if (!task?.parts?.length || task.parts.some((part) =>
      String(part.style?.writingMode || '').startsWith('vertical')
      || String(part.style?.writingMode || '').startsWith('sideways'))) return null;
    const prop = fallback ? 'fallbackRect' : 'rect';
    const fontSize = task.parts[0]?.style?.fontSize || 16;
    const tolerance = Math.max(2.5, fontSize * .20);
    const buckets = [];
    const lineByPart = new Int32Array(task.parts.length);
    lineByPart.fill(-1);

    for (let i = 0; i < task.parts.length; i++) {
      const part = task.parts[i];
      const rect = part?.[prop];
      if (!rect || !/\S/u.test(part.text || '') || rect.h <= 0) continue;
      const center = rect.y + rect.h * .5;
      let bucket = null;
      let nearest = tolerance + .01;
      for (const candidate of buckets) {
        const delta = Math.abs(candidate.center - center);
        if (delta < nearest) { nearest = delta; bucket = candidate; }
      }
      if (!bucket) {
        bucket = { center, indices: [], letters: 0, glyphs: 0 };
        buckets.push(bucket);
      }
      bucket.indices.push(i);
      bucket.glyphs++;
      if (/[\p{L}\p{N}]/u.test(part.text)) bucket.letters++;
      lineByPart[i] = buckets.indexOf(bucket);
      bucket.center = bucket.center * .72 + center * .28;
    }

    const sorted = [...buckets].sort((a, b) => a.center - b.center);
    const remap = new Map(sorted.map((bucket, index) => [buckets.indexOf(bucket), index]));
    for (let i = 0; i < lineByPart.length; i++) {
      if (lineByPart[i] >= 0) lineByPart[i] = remap.get(lineByPart[i]);
    }

    const orderedLines = sorted.map((bucket) => ({
      letters: bucket.letters,
      glyphs: bucket.glyphs,
      center: bucket.center
    }));
    const wordStarts = [];
    const wordEnds = [];
    let wordStart = -1;
    let wordLastLine = -1;
    let splitWords = 0;
    for (let i = 0; i < task.parts.length; i++) {
      const part = task.parts[i];
      const line = lineByPart[i];
      if (/^\s+$/u.test(part?.text || '') || line < 0) {
        if (wordStart >= 0) {
          wordStarts.push(lineByPart[wordStart]);
          wordEnds.push(wordLastLine);
          wordStart = -1;
          wordLastLine = -1;
        }
        continue;
      }
      if (wordStart < 0) wordStart = i;
      if (wordLastLine >= 0 && line !== wordLastLine) splitWords++;
      wordLastLine = line;
    }
    if (wordStart >= 0) {
      wordStarts.push(lineByPart[wordStart]);
      wordEnds.push(wordLastLine);
    }
    const wordBreaks = [];
    for (let i = 1; i < wordStarts.length; i++) {
      wordBreaks.push(wordStarts[i] !== wordEnds[i - 1]);
    }
    return {
      lineCount: sorted.length,
      singleLetterLines: orderedLines.filter((line) => line.letters === 1).length,
      splitWords,
      wordBreaks,
      wordCount: wordStarts.length,
      lineByPart: Array.from(lineByPart),
      lettersPerLine: orderedLines.map((line) => line.letters),
      glyphsPerLine: orderedLines.map((line) => line.glyphs)
    };
  }

  function wrapMismatchScore(baseline, candidate, widthDelta = 0) {
    if (!baseline || !candidate) return Infinity;
    const orphanDelta = Math.max(0, candidate.singleLetterLines - baseline.singleLetterLines);
    const splitDelta = Math.max(0, candidate.splitWords - baseline.splitWords);
    const breaks = Math.max(baseline.wordBreaks.length, candidate.wordBreaks.length);
    let breakMismatch = 0;
    for (let i = 0; i < breaks; i++) {
      if (!!baseline.wordBreaks[i] !== !!candidate.wordBreaks[i]) breakMismatch++;
    }
    const lineDelta = Math.abs(candidate.lineCount - baseline.lineCount);
    // Keep the original line structure as the strongest objective. Width change
    // is only a tie-breaker, so small aesthetic corrections beat literal width.
    return orphanDelta * 150 + splitDelta * 90 + lineDelta * 24
      + breakMismatch * 4.2 + Math.abs(widthDelta) * .30;
  }

  function ensureFontWrapRule(task) {
    if (!task?.el?.isConnected || !document.head) return null;
    let entry = fontWrapFitEntries.get(task.el);
    if (entry) return entry;
    if (!fontWrapStyleElement) {
      fontWrapStyleElement = document.createElement('style');
      fontWrapStyleElement.setAttribute('data-everiste-swarm-style', 'font-wrap-fit');
      fontWrapStyleElement.textContent = '/* EveristeNoir scoped font-wrap fitting rules */';
      document.head.append(fontWrapStyleElement);
      fontWrapStyleSheet = fontWrapStyleElement.sheet;
    }
    if (!fontWrapStyleSheet) return null;
    const attribute = 'data-everiste-font-wrap-fit';
    const originalAttribute = task.el.getAttribute(attribute);
    const token = `fit-${++fontWrapRuleCounter}`;
    task.el.setAttribute(attribute, token);
    const selector = `[${attribute}="${token}"]`;
    let rule;
    try {
      const index = fontWrapStyleSheet.insertRule(
        `${selector}{box-sizing:border-box!important;min-width:0!important;width:100px!important;max-width:100px!important;}`, 
        fontWrapStyleSheet.cssRules.length
      );
      rule = fontWrapStyleSheet.cssRules[index];
    } catch (_) {
      if (originalAttribute === null) task.el.removeAttribute(attribute);
      else task.el.setAttribute(attribute, originalAttribute);
      return null;
    }
    entry = { token, originalAttribute, rule, width: 0, summary: null, counted: false, centeredMargins: !!task.fontWrapCenteredBox };
    fontWrapFitEntries.set(task.el, entry);
    return entry;
  }

  function setFontWrapRuleWidth(entry, width) {
    if (!entry?.rule || !Number.isFinite(width)) return;
    const value = `${Math.max(60, width).toFixed(2)}px`;
    entry.rule.style.setProperty('width', value, 'important');
    entry.rule.style.setProperty('max-width', value, 'important');
    if (entry.centeredMargins) {
      entry.rule.style.setProperty('margin-left', 'auto', 'important');
      entry.rule.style.setProperty('margin-right', 'auto', 'important');
    }
  }

  function restoreFontWrapRule(el) {
    const entry = fontWrapFitEntries.get(el);
    if (!entry) return;
    if (el.getAttribute('data-everiste-font-wrap-fit') === entry.token) {
      if (entry.originalAttribute === null) el.removeAttribute('data-everiste-font-wrap-fit');
      else el.setAttribute('data-everiste-font-wrap-fit', entry.originalAttribute);
    }
    fontWrapFitEntries.delete(el);
    if (fontWrapStyleSheet && entry.rule) {
      for (let i = fontWrapStyleSheet.cssRules.length - 1; i >= 0; i--) {
        if (fontWrapStyleSheet.cssRules[i] === entry.rule) { fontWrapStyleSheet.deleteRule(i); break; }
      }
    }
    if (entry.counted) fontWrapFitCount = Math.max(0, fontWrapFitCount - 1);
  }

  function clearTextColorAdjustments() {
    for (const task of [...textColorEntries.keys()]) restoreTextColorOverride(task);
    textColorStyleElement?.remove();
    textColorStyleElement = null; textColorStyleSheet = null;
  }

  function clearFontWrapAdjustments() {
    for (const el of [...fontWrapFitEntries.keys()]) restoreFontWrapRule(el);
    fontWrapStyleElement?.remove();
    fontWrapStyleElement = null;
    fontWrapStyleSheet = null;
  }

  function wrapCandidateWidths(task) {
    const el = task.el;
    const current = el.getBoundingClientRect().width;
    if (!(current >= 96) || !el.parentElement) return [];
    const cs = getComputedStyle(el);
    if (cs.display === 'inline' || cs.display === 'contents' || cs.position === 'absolute' && !el.offsetParent) return [];
    if (cs.writingMode && !cs.writingMode.startsWith('horizontal')) return [];
    const parent = el.parentElement;
    const parentStyle = getComputedStyle(parent);
    const parentContentWidth = Math.max(0, parent.clientWidth
      - (parseFloat(parentStyle.paddingLeft) || 0) - (parseFloat(parentStyle.paddingRight) || 0));
    const marginLeft = parseFloat(cs.marginLeft) || 0;
    const marginRight = parseFloat(cs.marginRight) || 0;
    // Centered auto margins are used-value pixels in getComputedStyle(). They
    // recalculate when width changes, so treating them as fixed margin cost
    // incorrectly makes the available expansion zero.
    const centeredAutoMargins = marginLeft + marginRight > 4
      && Math.abs(marginLeft - marginRight) < 2
      && Math.abs(parentContentWidth - current - marginLeft - marginRight) < 3;
    task.fontWrapCenteredBox = centeredAutoMargins;
    const marginCost = centeredAutoMargins ? 0 : marginLeft + marginRight;
    const availableGrow = Math.max(0, parentContentWidth - current - marginCost);
    const growLimit = Math.min(current * .20, availableGrow * .92);
    const shrinkLimit = current * .22;
    const candidates = new Set([current]);
    for (const fraction of [.04, .08, .12, .16, .20, .22]) {
      const shrink = Math.max(72, current * (1 - fraction));
      if (shrink < current - 2) candidates.add(shrink);
      const grow = current + Math.min(growLimit, current * fraction);
      if (grow > current + 2) candidates.add(grow);
    }
    return [...candidates].filter((width) => width >= current - shrinkLimit - .5
      && width <= current + growLimit + .5).sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
  }

  function fitTextWrapToFallback(task, force = false) {
    if (task.kind !== 'text' || !task.fontReady || !task.parts.length) return false;
    if (task.fontWrapEvaluated && !force) return false;
    task.fontWrapEvaluated = true;
    const baseline = task.fallbackWrapMetrics || textWrapMetrics(task, true);
    if (!baseline || baseline.lineCount < 2) return false;
    const currentMetrics = textWrapMetrics(task, false);
    if (!currentMetrics || currentMetrics.lineCount < 2) return false;
    const currentScore = wrapMismatchScore(baseline, currentMetrics, 0);
    const trigger = currentMetrics.singleLetterLines > baseline.singleLetterLines
      || currentMetrics.splitWords > baseline.splitWords
      || Math.abs(currentMetrics.lineCount - baseline.lineCount) >= 2
      || currentScore >= 12;
    if (!trigger) return false;
    const widths = wrapCandidateWidths(task);
    if (widths.length <= 1) return false;
    const currentBox = task.el.getBoundingClientRect();
    const currentBoxDoc = { x: currentBox.left + scrollX, y: currentBox.top + scrollY, w: currentBox.width, h: currentBox.height };
    const currentWidth = currentBox.width;
    let best = { width: currentWidth, score: currentScore, metrics: currentMetrics };
    const entry = ensureFontWrapRule(task);
    if (!entry) return false;
    entry.centeredMargins = !!task.fontWrapCenteredBox;
    for (const width of widths) {
      if (Math.abs(width - currentWidth) < 1.5) continue;
      setFontWrapRuleWidth(entry, width);
      // Force layout once per candidate, then use each existing Range. This is
      // isolated to the affected text owner; no whole-document measurement.
      task.el.getBoundingClientRect();
      setDocRect(task);
      const metrics = textWrapMetrics(task, false);
      const delta = Math.abs(width - currentWidth) / Math.max(1, currentWidth) * 100;
      const score = wrapMismatchScore(baseline, metrics, delta);
      if (score < best.score) best = { width, score, metrics };
    }
    const gain = currentScore - best.score;
    if (best.width !== currentWidth && gain >= 3.5) {
      setFontWrapRuleWidth(entry, best.width);
      task.el.getBoundingClientRect();
      setDocRect(task);
      entry.width = best.width;
      entry.summary = {
        width: Number(best.width.toFixed(2)),
        baselineLines: baseline.lineCount,
        originalLines: currentMetrics.lineCount,
        fittedLines: best.metrics.lineCount,
        originalSingleLetterLines: currentMetrics.singleLetterLines,
        fittedSingleLetterLines: best.metrics.singleLetterLines,
        scoreGain: Number(gain.toFixed(2)),
        mode: best.width > currentWidth ? 'expanded' : 'narrowed'
      };
      task.fontWrapFit = { ...entry.summary };
      const fittedBox = task.el.getBoundingClientRect();
      task.fontWrapMotion = {
        mode: entry.summary.mode,
        startedAt: task.worker ? now() : 0,
        played: !!task.worker,
        duration: 560,
        from: currentBoxDoc,
        to: { x: fittedBox.left + scrollX, y: fittedBox.top + scrollY, w: fittedBox.width, h: fittedBox.height }
      };
      entry.counted = true;
      fontWrapFitCount++;
      return true;
    }
    restoreFontWrapRule(task.el);
    task.fontWrapFit = null;
    setDocRect(task);
    return false;
  }

  function fitLoadedTextWraps(force = false) {
    if (SOURCE_DOM_MODE) return 0; // Source layout is immutable in the native renderer.
    let fitted = 0;
    for (const task of tasks) {
      if (task.kind !== 'text' || !task.fontReady || task.fontWrapEvaluated && !force) continue;
      if (fitTextWrapToFallback(task, force)) fitted++;
    }
    return fitted;
  }

  function measureTasks(resetChanged = false) {
    const sy = scrollY;
    for (const task of tasks) {
      const old = task.lastRect;
      setDocRect(task);
      if (resetChanged && old) {
        const d = Math.max(Math.abs(old.x - task.docRect.x), Math.abs(old.y - task.docRect.y), Math.abs(old.w - task.docRect.w), Math.abs(old.h - task.docRect.h));
        // DOM-native reveal is attached to the original elements. A geometry
        // change is therefore a re-measurement, not a new build request: keep
        // the task's progress and redraw its mask against the fresh source box.
        // Content/attribute mutations are handled separately by the indexed
        // blueprint refresh and still reset genuinely changed tasks.
        if (d > 2.5 && !SOURCE_DOM_MODE
          && (task.state === 'done' || task.state === 'active') && !finished) resetTask(task);
      }
      if (task.sticky && task.parts.length) {
        // Range geometry for fixed/sticky text must be remeasured as scroll changes.
        for (const part of task.parts) {
          const q = part.range.getBoundingClientRect();
          part.rect = q.height > 0 ? { x: q.left + scrollX, y: q.top + sy, w: q.width, h: q.height } : null;
        }
        updateRulerAnchor(task);
      }
    }
  }

  function resetTask(task) {
    destroyTypingMirror(task);
    clearTaskLayerHidden(task);
    // A genuine content/layout invalidation starts a new lifecycle; the
    // previous authored-font commit guard must not suppress that refresh.
    task.sourceTypographyCommitted = false;
    restoreTextColorOverride(task);
    task.colorReview = null;
    task.colorReviews = []; task.colorReviewsPrepared = false;
    task.chosenTextColor = null;
    task.textColorApplied = false;
    task.formatReview = null;
    task.formatAppliedCount = 0;
    for (const run of task.formatRuns || []) { run.progress = 0; run.active = false; run.selected = false; run.applied = false; run.stage = 'queued'; }
    task.typingFrontier = null; task.caretFrontier = null; task.typingPhase = 'caret-lead';
    if (task.state === 'done') { completed = Math.max(0, completed - 1); adjustSupervisorTask(task, 'done', 'pending'); }
    if (task.state === 'active') { activeCount = Math.max(0, activeCount - 1); adjustSupervisorTask(task, 'active', 'pending'); }
    if (task.worker) task.worker.task = null;
    task.worker = null;
    task.state = 'pending';
    task.progress = 0;
    if (livePageExposed && incrementalBuildMode && task.el !== root) setTaskLayerHidden(task, true);
    task.fontApplied = false;
    task.fontAppliedAt = 0;
    task.selectionFlashUntil = 0;
    task.changedAt = now();
    task.pendingSince = task.changedAt;
    if (task.kind === 'text') { prepareTextColorReviews(task); configureTextTaskSchedule(task); }
    queueDirty = true;
  }

  function buildPerceptualGraph() {
    const groups = new Map();
    const ensureSupervisor = (node) => {
      if (!node) return null;
      let sup = groups.get(node);
      if (sup) return sup;
      if (!visualRegionIds.has(node)) visualRegionIds.set(node, nextVisualRegionId++);
      sup = {
        id: visualRegionIds.get(node), node, parentId: null, depth: 0,
        label: node.getAttribute?.('aria-label') || node.getAttribute?.('data-cs-label') || node.tagName?.toLowerCase() || 'root',
        layout: layoutDescriptor(node), bounds: null, center: { x: 0, y: 0 },
        tasks: [], taskCount: 0, directTaskCount: 0, pendingCount: 0, activeCount: 0, doneCount: 0,
        workerIds: new Set(), priority: 0, maxSalience: 0, visualRoles: {}, status: 'queued', lastAssignedAt: 0, childIds: []
      };
      groups.set(node, sup);
      return sup;
    };

    // Every task belongs to one leaf region, while its counters roll up to
    // semantic/layout ancestors. This creates an actual supervisor tree rather
    // than a flat list of section buckets.
    for (const task of tasks) {
      const leaf = task.visualRegionNode || task.regionNode || root;
      const path = [];
      let node = leaf;
      while (node && node !== root.parentElement) {
        if (node === leaf || node === root || isLayoutBoundary(node)) path.push(node);
        if (node === root) break;
        node = node.parentElement;
      }
      if (!path.includes(root)) path.push(root);
      const uniquePath = [...new Set(path)];
      for (let i = uniquePath.length - 1; i >= 0; i--) ensureSupervisor(uniquePath[i]);

      const leafSupervisor = ensureSupervisor(leaf) || ensureSupervisor(root);
      task.supervisorId = leafSupervisor.id;
      task.supervisorPath = uniquePath.map((entry) => visualRegionIds.get(entry));

      const r = task.docRect;
      for (const regionNode of uniquePath) {
        const sup = ensureSupervisor(regionNode);
        sup.tasks.push(task);
        sup.taskCount++;
        sup.priority = Math.max(sup.priority, task.priority || 0);
        sup.maxSalience = Math.max(sup.maxSalience, task.visual?.salience || 0);
        const visualRole = task.visual?.role || 'content';
        sup.visualRoles[visualRole] = (sup.visualRoles[visualRole] || 0) + 1;
        if (task.state === 'done') sup.doneCount++;
        else if (task.state === 'active') sup.activeCount++;
        else sup.pendingCount++;
        if (r) {
          if (!sup.bounds) sup.bounds = { x: r.x, y: r.y, w: r.w, h: r.h };
          else {
            const right = Math.max(sup.bounds.x + sup.bounds.w, r.x + r.w);
            const bottom = Math.max(sup.bounds.y + sup.bounds.h, r.y + r.h);
            sup.bounds.x = Math.min(sup.bounds.x, r.x);
            sup.bounds.y = Math.min(sup.bounds.y, r.y);
            sup.bounds.w = right - sup.bounds.x;
            sup.bounds.h = bottom - sup.bounds.y;
          }
        }
      }
      leafSupervisor.directTaskCount++;
    }

    // Link each supervisor to its nearest ancestor supervisor. The root is
    // always represented, even when the host shell is a plain div.
    ensureSupervisor(root);
    supervisors = [...groups.values()];
    supervisorById = new Map(supervisors.map((sup) => [sup.id, sup]));
    for (const sup of supervisors) {
      if (sup.bounds) sup.center = { x: sup.bounds.x + sup.bounds.w / 2, y: sup.bounds.y + sup.bounds.h / 2 };
      let parent = sup.node?.parentElement;
      while (parent && parent !== root.parentElement) {
        const parentSup = groups.get(parent);
        if (parentSup && parentSup !== sup) { sup.parentId = parentSup.id; break; }
        parent = parent.parentElement;
      }
    }
    // Parent links are acyclic DOM ancestry. Resolve depths top-down.
    const depthOf = (sup, seen = new Set()) => {
      if (!sup.parentId) return 0;
      if (seen.has(sup.id)) return 0;
      seen.add(sup.id);
      const parent = supervisorById.get(sup.parentId);
      return parent ? depthOf(parent, seen) + 1 : 0;
    };
    for (const sup of supervisors) {
      sup.depth = depthOf(sup);
      if (sup.parentId) supervisorById.get(sup.parentId)?.childIds.push(sup.id);
      sup.status = sup.activeCount ? 'active' : sup.pendingCount ? 'queued' : 'complete';
    }
    for (const task of tasks) {
      const leaf = supervisorById.get(task.supervisorId);
      if (task.layout && leaf) {
        task.layout.visualRegion = { ...leaf.layout, bounds: leaf.bounds ? { ...leaf.bounds } : leaf.layout.bounds };
        task.layout.visualRegionId = leaf.id;
        task.layout.supervisorPath = [...(task.supervisorPath || [])];
      }
    }
    for (const worker of workers) {
      if (worker.task) worker.supervisorId = worker.task.supervisorId;
      let sup = supervisorById.get(worker.supervisorId);
      while (sup) {
        sup.workerIds.add(worker.id);
        sup = sup.parentId ? supervisorById.get(sup.parentId) : null;
      }
    }
  }

  function detachWorkerFromSupervisors(worker) {
    let sup = supervisorById.get(worker.supervisorId);
    while (sup) {
      sup.workerIds.delete(worker.id);
      sup = sup.parentId ? supervisorById.get(sup.parentId) : null;
    }
    worker.supervisorId = null;
  }

  function attachWorkerToSupervisors(worker, supervisorId) {
    if (worker.supervisorId && worker.supervisorId !== supervisorId) detachWorkerFromSupervisors(worker);
    worker.supervisorId = supervisorId;
    let sup = supervisorById.get(supervisorId);
    while (sup) {
      sup.workerIds.add(worker.id);
      sup = sup.parentId ? supervisorById.get(sup.parentId) : null;
    }
  }

  function supervisorContinuityPenalty(worker, task) {
    const sup = supervisorById.get(task.supervisorId);
    if (!sup) return 0;
    const continuity = worker.supervisorId === sup.id ? -138 : 0;
    const load = Math.max(0, sup.workerIds.size - 2) * 24;
    const completionUrgency = sup.pendingCount > 0 && sup.pendingCount <= 3 ? -18 : 0;
    return continuity + load + completionUrgency;
  }

  function adjustSupervisorTask(task, from, to) {
    if (from === to) return;
    let sup = supervisorById.get(task.supervisorId);
    const key = (state) => state === 'done' ? 'doneCount' : state === 'active' ? 'activeCount' : 'pendingCount';
    while (sup) {
      sup[key(from)] = Math.max(0, sup[key(from)] - 1);
      sup[key(to)]++;
      sup.status = sup.activeCount ? 'active' : sup.pendingCount ? 'queued' : 'complete';
      sup = sup.parentId ? supervisorById.get(sup.parentId) : null;
    }
  }

  function rebuildTaskGraph(preserveExisting = false) {
    const previouslyDiscovered = preserveExisting ? tasks.slice() : [];
    visualRegionCache = new WeakMap();
    layoutBoundaryCache = new WeakMap();
    const previousGeometry = new Map(tasks.map((task) => [task, task.lastRect ? { ...task.lastRect } : null]));
    const descriptions = discoverDescriptions();
    const next = [];
    descriptions.forEach((d, i) => {
      let byKind = taskIndex.get(d.el);
      if (!byKind) { byKind = new Map(); taskIndex.set(d.el, byKind); }
      let task = byKind.get(d.kind);
      let signature = taskSignature(d.el, d.kind);
      if (task?.sourceTypographyCommitted && d.kind === 'text'
        && task.signature.startsWith(`${d.el.textContent || ''}|`)) signature = task.signature;
      if (!task) {
        task = makeTask(d.el, d.kind, i, signature);
        byKind.set(d.kind, task);
      } else {
        if (task.lastRect && !previousGeometry.has(task)) previousGeometry.set(task, { ...task.lastRect });
        task.domOrder = i;
        if (task.signature !== signature) {
          destroyTypingMirror(task);
          if (d.kind === 'text') restoreTextColorOverride(task);
          task.signature = signature;
          if (d.kind === 'text' || d.kind === 'shape') {
            task.colorReview = null; task.colorReviews = []; task.colorReviewsPrepared = false; task.chosenTextColor = null; task.textColorApplied = false;
            task.parts = collectTextSegments(d.el);
            task.hyperlinkTargets = d.kind === 'text' ? collectHyperlinkTargets(d.el, task.parts) : [];
            task.linkReview = null;
            task.revealAlpha = new Float32Array(task.parts.length);
            task.textMode = textBuildMode(d.el, task.parts);
            task.buildMode = task.textMode;
            task.wordGroups = task.textMode === 'words' ? makeWordGroups(task.parts) : [];
            task.charTimeline = task.textMode === 'type' ? characterTimeline(task.parts, d.el) : null;
            task.typingScript = task.charTimeline?.script || []; task.typoCount = task.charTimeline?.profile?.mistakeCount || 0;
            task.formatRuns = makeFormatRuns(task.parts, task.textMode === 'type' ? TYPE_REVEAL_FRACTION : .55);
            task.formatReview = null; task.formatAppliedCount = 0; task.plainStyleCache = new WeakMap();
            task.wordsTimeline = task.textMode === 'words' ? wordTimeline(task.wordGroups, task.parts) : null;
            task.typingFraction = task.textMode === 'type' ? TYPE_REVEAL_FRACTION : .55;
            task.duration = estimateTextTaskDuration(task.textMode, task.parts, task.charTimeline, task.wordGroups);
            task.typingFrontier = null;
            task.fontReady = false;
            task.fontSettled = false;
            task.fontApplied = false;
            task.fontAppliedAt = 0;
            task.selectionFlashUntil = 0;
          }
          if (d.kind === 'media') { if (!SOURCE_DOM_MODE) task.image = createMediaObject(d.el); task.mediaDirection = d.el.getAttribute('data-cs-dir') || 't'; }
          if (d.kind === 'frame' && !SOURCE_DOM_MODE) { task.bgImage = createBackgroundAsset(d.el); }
          if (d.kind === 'control') task.controlLabel = controlLabel(d.el);
          task.label = d.el.getAttribute('data-cs-label') || d.el.getAttribute('aria-label') || '';
          const cs = getComputedStyle(d.el);
          task.style = {
            background: cs.backgroundColor, backgroundImage: cs.backgroundImage,
            borderColor: cs.borderTopColor, borderWidth: parseFloat(cs.borderTopWidth) || 0,
            borderStyle: cs.borderTopStyle,
            borders: ['Top','Right','Bottom','Left'].map((side) => ({
              width: parseFloat(cs[`border${side}Width`]) || 0,
              style: cs[`border${side}Style`], color: cs[`border${side}Color`]
            })),
            borderRadius: parseFloat(cs.borderTopLeftRadius) || 0,
            boxShadow: cs.boxShadow, backgroundSize: cs.backgroundSize,
            backgroundPosition: cs.backgroundPosition, objectFit: cs.objectFit,
            objectPosition: cs.objectPosition, opacity: Number(cs.opacity || 1),
            color: textColorOriginals.get(d.el) || cs.color, controlColor: cs.color, controlBackground: cs.backgroundColor,
            controlBorderColor: cs.borderTopColor, controlBorderWidth: parseFloat(cs.borderTopWidth) || 1,
            controlRadius: parseFloat(cs.borderTopLeftRadius) || 3,
            lineColor: d.el.tagName === 'HR' ? cs.borderTopColor : (alphaOf(cs.backgroundColor) > 0 ? cs.backgroundColor : cs.borderTopColor),
            lineWidth: Math.max(parseFloat(cs.borderTopWidth) || 0, parseFloat(cs.borderBottomWidth) || 0, parseFloat(cs.borderLeftWidth) || 0, parseFloat(cs.borderRightWidth) || 0, 1)
          };
          resetTask(task);
        }
      }
      task.label = d.el.getAttribute('data-cs-label') || d.el.getAttribute('aria-label') || task.label || '';
      task.visual = visualProfile(d.el, d.kind);
      task.priority = clamp(semanticPriority(d.el, d.kind) + task.visual.salience, -2, 6.65);
      const region = getTaskRegion(d.el);
      const visualRegion = getVisualRegion(d.el);
      task.regionNode = region.node;
      task.regionId = region.id;
      task.visualRegionNode = visualRegion.node;
      task.visualRegionId = visualRegion.id;
      task.supervisorId = visualRegion.id;
      task.copyEnabled = d.el.getAttribute('data-cs-copy') !== 'false';
      task.relocateEnabled = d.el.getAttribute('data-cs-relocate') === 'true';
      if (d.kind === 'media') task.mediaDirection = d.el.getAttribute('data-cs-dir') || 't';
      next.push(task);
    });
    const liveSet = new Set(next);
    if (preserveExisting) {
      // Previously discovered task objects are retained for smooth revisits.
      const openScopes = new Set(openQueryRoots());
      for (const task of previouslyDiscovered) {
        const el = task.el;
        const hint = swarmHint(el) || buildHint(el);
        const nodeRoot = el?.getRootNode?.();
        const withinRoot = !!el && (root.contains(el) || openScopes.has(nodeRoot));
        const eligible = el?.isConnected && withinRoot && visibleElement(el)
          && !['ignore','skip','none'].includes(hint);
        if (eligible) liveSet.add(task);
      }
    }
    // New dynamic tasks may not have geometry yet. The bounded-set ranking
    // reads viewport distance and visibility, so measure only those new tasks
    // before comparing them (never let a null docRect enter the scheduler).
    for (const task of liveSet) if (!task.docRect) setDocRect(task);
    if (liveSet.size > MAX_TASKS) {
      const ranked = [...liveSet].sort((a, b) => {
        const rank = (task) => {
          const active = task.state === 'active' ? -1e9 : 0;
          const visible = taskInViewport(task) ? -1e7 : 0;
          const pending = task.state === 'pending' ? -1e5 : 0;
          const distance = distanceToViewport(task);
          return active + visible + pending + distance * .12 - (task.priority || 0) * 120;
        };
        return rank(a) - rank(b);
      });
      liveSet.clear();
      ranked.slice(0, MAX_TASKS).forEach((task) => liveSet.add(task));
    }
    // If the working-set cap evicts a task that was being edited, release its
    // worker only after the final bounded set is known.
    for (const task of tasks) if (!liveSet.has(task)) {
      if (task.worker) {
        task.worker.task = null; task.worker.state = 'idle'; task.worker.history.length = 0; task.worker = null;
        if (task.state === 'active') { task.state = 'pending'; task.pendingSince = now(); }
      }
      clearTaskLayerHidden(task);
    }
    tasks = [...liveSet];
    for (const guideTask of recentGuideTasks) {
      if (!liveSet.has(guideTask)) recentGuideTasks.delete(guideTask);
    }
    sharedTextPalette = null;
    tasks.sort((a, b) => {
      if (a.el === b.el) return kindPriority(a.kind) - kindPriority(b.kind);
      const pos = a.el.compareDocumentPosition(b.el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return a.domOrder - b.domOrder;
    });
    tasks.forEach((task, index) => { task.domOrder = index; });
    for (const task of tasks) {
      if (task.kind !== 'text') continue;
      prepareTextColorReviews(task);
      configureTextTaskSchedule(task);
    }
    for (const [el] of taskIndex) if (!el.isConnected) taskIndex.delete(el);
    for (const el of pendingDiscoveryElements) {
      if (!el.isConnected || taskIndex.has(el)) pendingDiscoveryElements.delete(el);
    }
    // Prevent the persistent revisit cache from growing without bound on a
    // continuously-mutating application. Prefer currently active DOM elements.
    if (taskIndex.size > MAX_TASKS * 4) {
      const currentElements = new Set(tasks.map((task) => task.el));
      for (const [el] of taskIndex) {
        if (!currentElements.has(el) && taskIndex.size > MAX_TASKS * 3) taskIndex.delete(el);
      }
    }
    taskAncestors = new WeakSet();
    for (const task of tasks) {
      let ancestor = task.el.parentElement;
      while (ancestor) { taskAncestors.add(ancestor); if (ancestor === root) break; ancestor = ancestor.parentElement; }
    }
    measureTasks(false);
    captureFallbackTextRects(true);
    // In the DOM-native renderer, completed layers are already the real page
    // elements. A new measurement updates their geometry without replaying
    // their construction; meaningful content mutations reset the affected
    // task earlier through its text/structure signature.
    if (!SOURCE_DOM_MODE) {
      for (const task of tasks) {
        const old = previousGeometry.get(task);
        if (!old || !['done','active'].includes(task.state)) continue;
        const delta = Math.max(Math.abs(old.x - task.docRect.x), Math.abs(old.y - task.docRect.y),
          Math.abs(old.w - task.docRect.w), Math.abs(old.h - task.docRect.h));
        if (delta > 10) resetTask(task);
      }
    }
    activeCount = tasks.filter((task) => task.state === 'active').length;
    completed = tasks.filter((task) => task.state === 'done').length;
    attachDependencies();
    buildPerceptualGraph();
    paintTasks = [...tasks].sort((a, b) => kindPriority(a.kind) - kindPriority(b.kind) || a.domOrder - b.domOrder);
    rebuildPaintBands();
    refreshVisiblePaintTasks(true);
    hideUnfinishedTaskLayers(false);
    if (resizeObserver) tasks.forEach((task) => { try { resizeObserver.observe(task.el); } catch (_) {} });
    if (tasks.some((task) => task.state === 'pending') && finished) reactivate();
    completed = tasks.filter((task) => task.state === 'done').length;
    activeCount = tasks.filter((task) => task.state === 'active').length;
    queueDirty = true;
  }

  function attachDependencies() {
    const frames = tasks.filter((t) => t.kind === 'frame');
    const childCounts = new Map();
    const frameByElement = new Map(frames.map((frame) => [frame.el, frame]));
    for (const task of tasks) {
      task.parent = null;
      task.groupMaster = null;
      task.duplicateIndex = 0;
      let parent = task.kind === 'frame' ? task.el.parentElement : task.el;
      while (parent && parent !== root.parentElement) {
        const found = frameByElement.get(parent);
        if (found && found !== task) { task.parent = found; break; }
        parent = parent.parentElement;
      }
      if (task.parent) {
        const n = childCounts.get(task.parent) || 0;
        task.siblingIndex = n;
        childCounts.set(task.parent, n + 1);
      }
    }

    // Repeated sibling frames are recognised as a master + copies. This is
    // heuristic, so authors can opt out with data-no-swarm-duplicate.
    const buckets = new Map();
    for (const task of frames) {
      const el = task.el;
      if (el.hasAttribute('data-no-swarm-duplicate') || task.copyEnabled === false) continue;
      const parent = el.parentElement;
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).sort().join('.') : '';
      if (!parent || !cls) continue;
      const key = `${el.tagName}|${cls}`;
      let byKey = buckets.get(parent);
      if (!byKey) { byKey = new Map(); buckets.set(parent, byKey); }
      const group = byKey.get(key) || [];
      group.push(task);
      byKey.set(key, group);
    }
    for (const byKey of buckets.values()) for (const group of byKey.values()) {
      if (group.length < 2 || group.length > 14) continue;
      group.sort((a, b) => a.docRect.y - b.docRect.y || a.docRect.x - b.docRect.x);
      const master = group[0];
      group.slice(1).forEach((copy, i) => { copy.groupMaster = master; copy.duplicateIndex = i + 1; });
    }

    for (const task of tasks) {
      const deps = [];
      if (task.parent) deps.push(task.parent);
      if (task.groupMaster) deps.push(task.groupMaster);
      task.dependencies = deps;
      task.row = Math.floor(task.docRect.y / 48);
    }
  }

  function isTaskAvailable(task) {
    if (task.state !== 'pending') return false;
    if (task.kind === 'text' && !task.fontSettled) return false;
    if (!taskInBuildViewport(task)) return false;
    // Ancestor dependencies are visual ordering hints, not a document-wide
    // lock. A parent outside the current viewport must never block a visible
    // child (for example, opening a long page at its footer). Only wait for a
    // parent when that parent is itself visible and being reconstructed now.
    if (SOURCE_DOM_MODE) return (task.dependencies || []).every((dep) => !taskInBuildViewport(dep) || dep.state === 'done');
    return (task.dependencies || []).every((dep) => !taskInBuildViewport(dep)
      || dep.state === 'done' || dep.state === 'active' && dep.progress > .68);
  }

  function distanceToViewport(task) {
    const y = task.docRect.y + task.docRect.h * .5;
    const top = scrollY - vh * .08;
    const bottom = scrollY + vh * 1.02;
    const center = scrollY + vh * .43;
    if (y >= top && y <= bottom) return Math.abs(y - center) * .14;
    if (scrollDirection >= 0 && y > bottom && y <= scrollY + vh * 1.75) return 230 + (y - bottom) * .16;
    if (scrollDirection < 0 && y < top && y >= scrollY - vh * .75) return 230 + (top - y) * .16;
    if (y > bottom && y <= scrollY + vh * 1.75) return 430 + (y - bottom) * .22;
    if (y < top && y >= scrollY - vh * .75) return 430 + (top - y) * .22;
    return 1700 + Math.min(Math.abs(y - top), Math.abs(y - bottom)) * .55;
  }

  function waitingBonus(task, t = now()) {
    return clamp((t - (task.pendingSince || t)) / 22, 0, 150);
  }

  function regionFairnessPenalty(task, t = now()) {
    const last = regionLastStarted.get(task.regionNode);
    if (!last) return 0;
    const elapsed = t - last;
    return elapsed < 1250 ? (1250 - elapsed) * .105 : 0;
  }

  function queueScore(task, t = now()) {
    const distance = distanceToViewport(task);
    const priority = (task.priority || 0) * 92;
    const age = waitingBonus(task, t);
    const durationCost = clamp((task.duration || 700) / 1400, .35, 1.8) * 18;
    const longPagePenalty = task.longPage && task.pageBand > 0 ? Math.min(28, task.pageBand * 2.2) : 0;
    return distance + durationCost + longPagePenalty + regionFairnessPenalty(task, t) - priority - age;
  }

  function taskStartPoint(task) {
    const r = task.docRect;
    if (task.kind === 'frame' && task.groupMaster?.docRect) {
      const master = task.groupMaster.docRect;
      return { x: master.x + master.w * .5, y: master.y + master.h * .5 };
    }
    if (task.kind === 'text') {
      const part = task.parts.find((p) => p.rect && p.text.trim());
      return part ? { x: part.rect.x + (part.style.direction === 'rtl' ? part.rect.w : 0), y: part.rect.y + part.rect.h * .7 } : { x: r.x, y: r.y };
    }
    if (task.kind === 'line') return { x: r.x, y: r.y + r.h / 2 };
    if (task.kind === 'media' || task.kind === 'control') return { x: r.x, y: r.y };
    return { x: r.x, y: r.y };
  }

  function taskTarget(task) {
    const review = task.colorReview;
    const formatReview = task.formatReview;
    if (task.kind === 'text' && formatReview?.active) {
      const part = task.parts[formatReview.startIndex];
      const rect = part?.rect || part?.fallbackRect;
      if (rect) return { x: rect.x + rect.w * .5, y: rect.y + rect.h * .55 };
    }
    if (task.kind === 'text' && review?.active && review.stage === 'selecting-text') {
      const part = task.parts[review.startIndex];
      const rect = part?.rect || part?.fallbackRect;
      if (rect) return { x: rect.x + rect.w * .5, y: rect.y + rect.h * .55 };
    }
    if (task.kind === 'text' && review?.active && ['opening-palette','previewing-color','applying-color'].includes(review.stage)) {
      const layout = colorPaletteLayout(task);
      const swatch = layout?.swatches?.[review.previewIndex] || layout?.swatches?.[0];
      if (swatch) return { x: swatch.x + scrollX, y: swatch.y + scrollY };
    }
    const wrapMotion = task.fontWrapMotion;
    if (wrapMotion?.played && now() - wrapMotion.startedAt < wrapMotion.duration) {
      return { x: wrapMotion.mode === 'expanded' ? wrapMotion.to.x + wrapMotion.to.w : wrapMotion.to.x,
        y: wrapMotion.to.y + wrapMotion.to.h * .5 };
    }
    const r = task.docRect;
    const p = task.progress;
    if (task.kind === 'frame' || task.kind === 'media' || task.kind === 'control') return { x: r.x + r.w * easeOut(p), y: r.y + r.h * easeOut(p) };
    if (task.kind === 'line') return r.w >= r.h
      ? { x: r.x + r.w * easeOut(p), y: r.y + r.h / 2 }
      : { x: r.x + r.w / 2, y: r.y + r.h * easeOut(p) };
    if (task.kind === 'text') {
      const n = Math.min(task.parts.length - 1, Math.max(0, Math.floor(task.parts.length * clamp(p / .62))));
      const part = task.parts[n];
      const rect = part?.fallbackRect || part?.rect;
      if (part && rect) return { x: rect.x + rect.w, y: rect.y + rect.h * .68 };
    }
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  function makeWorker(i) {
    const angle = i / MAX_WORKERS * Math.PI * 2;
    const x = scrollX + vw * (.5 + Math.cos(angle) * .045);
    const y = scrollY + vh * (.42 + Math.sin(angle) * .04);
    const roles = ['layout', 'type', 'media'];
    const role = roles[i % roles.length];
    const personalities = ['rush', 'tidy', 'drift', 'steady'];
    const personality = personalities[(i * 3 + Math.floor(i / 2)) % personalities.length];
    const roleColors = { layout: '#c6b18c', type: '#ece7dc', media: '#aeb9b5' };
    const profiles = {
      rush: { speed: rand(980, 1200), force: rand(2350, 2850), curl: rand(-.25, .25) },
      tidy: { speed: rand(680, 820), force: rand(1550, 1900), curl: rand(-.12, .12) },
      drift: { speed: rand(790, 970), force: rand(1850, 2300), curl: rand(.55, 1.0) },
      steady: { speed: rand(820, 1010), force: rand(1950, 2400), curl: rand(-.4, .4) }
    };
    const profile = profiles[personality];
    return {
      id: i, role, personality, x, y, vx: rand(-15,15), vy: rand(-15,15),
      speed: profile.speed * AGENT_SPEED_MULTIPLIER,
      force: profile.force * Math.sqrt(AGENT_SPEED_MULTIPLIER),
      idleSpeed: rand(46, 82), idleForce: rand(145, 225),
      curl: profile.curl, orbitPhase: rand(0, Math.PI * 2), state: 'idle',
      color: roleColors[role],
      history: [], task: null, idle: rand(0,1), supervisorId: null,
      approachCurve: null, approachStartedAt: 0, approachDuration: 0, approachProgress: 0,
      lastClickAt: 0, commitMark: null, editStage: 'idle', editStageAt: 0,
      satellites: []
    };
  }

  function rebuildAvailableQueue() {
    const t = now();
    availableQueue = tasks.filter(isTaskAvailable).sort((a, b) =>
      queueScore(a, t) - queueScore(b, t) || a.domOrder - b.domOrder);
    queueDirty = false;
  }

  function desiredWorkerCount() {
    const scrollBoost = Math.floor(scrollVelocity / 360);
    const queueBoost = Math.floor(Math.sqrt(availableQueue.length) / 3.2);
    const targetBudget = clamp(Number(config.workerBudgetMs) || (smallViewport ? 7.5 : 8.5), 5.5, 14);
    const framePressure = Math.max(0, lastFrameCost - targetBudget);
    const pressurePenalty = Math.min(BASE_WORKERS - 2, Math.floor(framePressure / 1.8));
    const pressureFloor = Math.max(2, BASE_WORKERS - Math.min(BASE_WORKERS - 2, pressurePenalty));
    return clamp(BASE_WORKERS + scrollBoost + queueBoost - pressurePenalty, pressureFloor, MAX_WORKERS);
  }

  function taskRole(task) {
    if (task.kind === 'text') return 'type';
    if (task.kind === 'media') return 'media';
    return 'layout';
  }

  function workerCanHandle(worker, task) {
    return worker.role === taskRole(task);
  }

  function assignmentScore(worker, task, t = now()) {
    const point = taskStartPoint(task);
    const travel = Math.hypot(point.x - worker.x, point.y - worker.y);
    const viewport = distanceToViewport(task);
    const rolePenalty = workerCanHandle(worker, task) ? 0 : 360;
    const continuationBonus = task.progress > .02 ? -Math.min(180, task.progress * 180) : 0;
    const semanticBonus = (task.priority || 0) * 112;
    const ageBonus = waitingBonus(task, t);
    const regionPenalty = regionFairnessPenalty(task, t);
    const supervisorPenalty = supervisorContinuityPenalty(worker, task);
    const durationPenalty = clamp((task.duration || 700) / 1400, .35, 1.8) * 22;
    return travel * .43 + viewport * .72 + rolePenalty + continuationBonus + durationPenalty
      + regionPenalty + supervisorPenalty - semanticBonus - ageBonus;
  }

  let lastWorkerTrimAt = 0;
  function ensureWorkers() {
    const desired = desiredWorkerCount();
    while (workers.length < desired) workers.push(makeWorker(workers.length));
    const last = workers[workers.length - 1];
    const t = now();
    if (workers.length > BASE_WORKERS && workers.length > desired
      && last && !last.task && t - lastWorkerTrimAt > 900) {
      workers.pop();
      lastWorkerTrimAt = t;
    }
  }

  function assignTasks(t) {
    if (queueDirty) rebuildAvailableQueue();
    ensureWorkers();
    const tNow = now();
    const activeBudget = Math.min(workers.length, desiredWorkerCount());
    for (let workerIndex = 0; workerIndex < activeBudget; workerIndex++) {
      const worker = workers[workerIndex];
      if (worker.task || !availableQueue.length) continue;
      let bestIndex = 0;
      let bestScore = Infinity;
      const candidateCount = Math.min(availableQueue.length, MAX_ASSIGNMENT_CANDIDATES);
      for (let i = 0; i < candidateCount; i++) {
        const score = assignmentScore(worker, availableQueue[i], tNow);
        if (score < bestScore) { bestScore = score; bestIndex = i; }
      }
      const task = availableQueue.splice(bestIndex, 1)[0];
      task.state = 'active';
      setTaskLayerHidden(task, true);
      adjustSupervisorTask(task, 'pending', 'active');
      const supervisor = supervisorById.get(task.supervisorId);
      attachWorkerToSupervisors(worker, task.supervisorId);
      if (supervisor) supervisor.lastAssignedAt = tNow;
      task.worker = worker;
      task.progress = clamp(task.suspendedProgress != null ? task.suspendedProgress : (task.progress || 0));
      if (task.wasSuspended) {
        // Resume from the exact normalized task frontier captured when the
        // visitor left the viewport. Text reveal, caret, formatting and media
        // masks are all deterministic projections of this same progress.
        task.resumeFromProgress = task.suspendedProgress;
        task.resumeFromVisibleCount = task.suspendedSourceVisibleCount || 0;
        task.resumeCount = (task.resumeCount || 0) + 1;
        task.lastResumeAt = t;
        task.suspendedProgress = null;
        task.suspendedAt = 0;
        task.wasSuspended = false;
        emitEvent('taskresume', { taskId: task.id, progress: task.progress,
          sourceVisibleCount: task.resumeFromVisibleCount, typingMirrorRetained: !!task.typingMirror,
          resumeCount: task.resumeCount });
      }
      task.startedAt = task.startedAt || t;
      worker.task = task;
      worker.activeRole = taskRole(task);
      worker.state = task.progress > .015 ? 'work' : 'approach';
      worker.target = task.progress > .015 ? taskTarget(task) : taskStartPoint(task);
      if (worker.state === 'approach') {
        const routeStart = { x: worker.x, y: worker.y };
        const routeTarget = taskStartPoint(task);
        const routeDistance = Math.hypot(routeTarget.x - routeStart.x, routeTarget.y - routeStart.y);
        worker.approachDuration = clamp(routeDistance / Math.max(420, worker.speed * 1.05) * 1000, 140, 520);
        const routeBend = (worker.id % 2 ? 1 : -1) * Math.min(58, routeDistance * .105);
        worker.approachCurve = cubicFromVelocity(routeStart, { x: worker.vx, y: worker.vy }, routeTarget, worker.approachDuration, routeBend);
        worker.approachStartedAt = t; worker.approachProgress = 0;
      } else { worker.approachCurve = null; worker.approachProgress = 1; }
      worker.workStarted = 0;
      worker.lastClickAt = 0;
      worker.editStage = 'selecting'; worker.editStageAt = t;
      worker.history.length = 0;
      task.guide = { startedAt: t, snappedAt: 0, origin: 'edge' };
      recentGuideTasks.delete(task);
      recentGuideTasks.add(task);
      // Bound guide history independently from the full task graph. Active
      // guides are never evicted; oldest completed guides are discarded first.
      while (recentGuideTasks.size > 36) {
        let removable = null;
        for (const candidate of recentGuideTasks) {
          if (candidate.state !== 'active') { removable = candidate; break; }
        }
        if (!removable) break;
        recentGuideTasks.delete(removable);
      }
      task.pendingSince = 0;
      regionLastStarted.set(task.regionNode, t);
      activeCount++;
      taskStarts++;
      emitEvent('taskstart', { taskId: task.id, kind: task.kind, mode: task.buildMode, workerId: worker.id });
    }
  }

  function releaseDistantAssignments() {
    // Build only what the visitor can currently see. A task leaving the visible
    // viewport returns to the queue with its progress preserved and its real DOM
    // layer remains masked; it resumes when the visitor comes back.
    let released = false;
    for (const worker of workers) {
      const task = worker.task;
      if (!task || taskInBuildViewport(task, .025)) continue;
      // A task that leaves the viewport remains masked in its unfinished
      // state; it resumes from saved progress when the visitor returns.
      task.suspendedProgress = clamp(task.progress || 0);
      task.suspendedSourceVisibleCount = task.sourceVisibleCount || 0;
      task.suspendedTypingFrontier = task.typingFrontier ? { ...task.typingFrontier } : null;
      task.suspendedCaretFrontier = task.caretFrontier ? { ...task.caretFrontier } : null;
      task.suspendedAt = now();
      task.suspendCount = (task.suspendCount || 0) + 1;
      task.wasSuspended = true;
      setTaskLayerHidden(task, true);
      if (task.typingMirror?.wrapper) task.typingMirror.wrapper.style.visibility = 'hidden';
      if (task.sourceCaret) task.sourceCaret.style.visibility = 'hidden';
      // Keep the existing DOM glyph layer and its immutable Range anchors.
      // Recreating it on return makes WebKit remeasure against a scrolled page
      // and can visibly jump text away from its original baseline.
      recentGuideTasks.delete(task);
      adjustSupervisorTask(task, 'active', 'pending');
      task.state = 'pending';
      task.worker = null;
      worker.task = null;
      worker.state = 'idle';
      worker.activeRole = worker.role;
      worker.history.length = 0;
      worker.approachCurve = null; worker.approachProgress = 0;
      activeCount = Math.max(0, activeCount - 1);
      released = true;
      emitEvent('tasksuspend', { taskId: task.id, progress: task.suspendedProgress,
        sourceVisibleCount: task.suspendedSourceVisibleCount, suspendCount: task.suspendCount,
        typingMirrorRetained: !!task.typingMirror });
    }
    if (released) queueDirty = true;
  }

  function steering(worker, target, dt, limits = null) {
    const px = target.x - worker.x;
    const py = target.y - worker.y;
    const springK = limits?.springK ?? 6.4;
    const criticalDamping = 2 * Math.sqrt(springK);
    let ax = px * springK - worker.vx * criticalDamping * .97;
    let ay = py * springK - worker.vy * criticalDamping * .97;
    // A mild tangential force bends approach paths into a loose spiral. It
    // fades near the target so the worker still lands precisely on its layer.
    const distance = Math.hypot(px, py) || 1;
    const curl = (limits?.curl ?? worker.curl) * clamp(distance / 180) * 42;
    ax += (-py / distance) * curl;
    ay += (px / distance) * curl;
    // Separation and local alignment produce a coherent team without drawing
    // pointer silhouettes. The small swarm particles are the workers' trail.
    let sx = 0, sy = 0, avx = 0, avy = 0, cx = 0, cy = 0, neighbours = 0;
    const neighbourRadius = limits?.neighbourRadius ?? 94;
    if (neighbourRadius > 0) {
      const neighbourRadius2 = neighbourRadius * neighbourRadius;
      for (const other of workers) {
        if (other === worker) continue;
        const dx = worker.x - other.x;
        const dy = worker.y - other.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < neighbourRadius2 && d2 > .01) {
          const d = Math.sqrt(d2);
          const f = (neighbourRadius - d) / neighbourRadius;
          const separation = limits?.separation ?? 610;
          sx += dx / d * f * separation;
          sy += dy / d * f * separation;
          avx += other.vx; avy += other.vy; cx += other.x; cy += other.y; neighbours++;
        }
      }
    }
    if (neighbours) {
      ax += sx + (avx / neighbours - worker.vx) * (limits?.alignment ?? .22);
      ay += sy + (avy / neighbours - worker.vy) * (limits?.alignment ?? .22);
      // Cohesion can be increased for the compact end-state without affecting build work.
      ax += (cx / neighbours - worker.x) * (limits?.cohesion ?? .026);
      ay += (cy / neighbours - worker.y) * (limits?.cohesion ?? .026);
    }
    // Mouse avoidance is a soft personal-space field: active workers yield just
    // enough to keep a moving pointer from colliding with their tool, while idle
    // workers make a wider opening and then rejoin the flock when the pointer rests.
    const pointerAge = pointerLastAt ? now() - pointerLastAt : Infinity;
    if (pointerAge < 1800 && pointerClientX >= 0 && pointerClientY >= 0) {
      const pointerX = pointerClientX + scrollX;
      const pointerY = pointerClientY + scrollY;
      const dx = worker.x - pointerX;
      const dy = worker.y - pointerY;
      const distance = Math.hypot(dx, dy) || 1;
      const radius = worker.task ? 76 : 138;
      if (distance < radius) {
        const falloff = (radius - distance) / radius;
        const strength = (worker.task ? 105 : 205) * falloff * falloff;
        ax += dx / distance * strength;
        ay += dy / distance * strength;
      }
    }
    const maxForce = limits?.force ?? worker.force;
    const mag = Math.hypot(ax, ay) || 1;
    if (mag > maxForce) { ax = ax / mag * maxForce; ay = ay / mag * maxForce; }
    worker.vx += ax * dt;
    worker.vy += ay * dt;
    const speed = Math.hypot(worker.vx, worker.vy);
    const maxSpeed = limits?.speed ?? worker.speed;
    if (speed > maxSpeed) { worker.vx *= maxSpeed / speed; worker.vy *= maxSpeed / speed; }
    worker.x += worker.vx * dt;
    worker.y += worker.vy * dt;
  }

  function completeTask(task, worker, t) {
    if (task.state === 'done') return;
    if (task.kind === 'text') { for (const run of task.formatRuns || []) { if (!run.applied) { run.applied = true; run.progress = 1; run.stage = 'format-committed'; task.formatAppliedCount++; } } }
    if (task.kind === 'text' && task.colorReviews?.length) {
      for (const review of task.colorReviews) {
        if (review.applied) continue;
        applyTextColor(task, review.bestColor, review);
        review.applied = true; review.active = false; review.stage = 'color-committed'; review.appliedAt = t;
        if (review.preserved) textColorPreservedCount++;
      }
      task.colorReview = task.colorReviews[task.colorReviews.length - 1];
    }
    task.progress = 1;
    if (task.kind === 'text') { destroyTypingMirror(task); clearSourceTextMask(task); }
    else updateSourceElementReveal(task, 1);
    setTaskLayerHidden(task, false);
    adjustSupervisorTask(task, 'active', 'done');
    task.state = 'done';
    // The text typography commit can resize ancestor layout boxes. Keep this
    // completed source task out of the rebuild queue while those measured
    // descendant font changes settle; explicit content invalidation still
    // resets it through resetTask().
    if (SOURCE_DOM_MODE && task.kind === 'text') {
      task.sourceTypographyCommitted = true;
    }
    task.doneAt = t;
    if (task.guide) task.guide.snappedAt = t;
    if (task.kind === 'text' && !task.fontApplied) {
      // Commit the selection/font action at task completion, even if the
      // visitor has already scrolled this layer outside the paint viewport.
      task.fontApplied = true;
      task.fontAppliedAt = task.fontReady ? t : 0;
      task.selectionFlashUntil = task.fontReady ? t + 105 : 0;
    }
    worker.commitMark = { x: worker.x, y: worker.y, at: t, color: worker.color, kind: task.kind };
    worker.editStage = 'committed'; worker.editStageAt = t;
    task.worker = null;
    worker.task = null;
    worker.state = 'idle';
    worker.approachCurve = null; worker.approachProgress = 0;
    worker.activeRole = worker.role;
    const completedSupervisor = supervisorById.get(task.supervisorId);
    if (completedSupervisor?.status === 'complete') detachWorkerFromSupervisors(worker);
    completed++;
    taskCompletions++;
    activeCount = Math.max(0, activeCount - 1);
    queueDirty = true;
    emitEvent('taskcomplete', { taskId: task.id, kind: task.kind, mode: task.buildMode, workerId: worker.id });
  }

  function updateWorkers(dt, t) {
    const dtSec = dt / 1000;
    for (const worker of workers) {
      if (!worker.task) {
        worker.idle += dtSec;
        // Idle agents gather into a loose constellation around the live
        // viewport, rather than disappearing or impersonating a cursor.
        const anchorX = ambientMode ? ambientCenter.x : scrollX + vw * .5;
        const anchorY = ambientMode ? ambientCenter.y : scrollY + vh * .40;
        const radiusX = ambientMode
          ? clamp(vw * .008, 5, 12) + (worker.id % 3) * .8
          : Math.min(142, vw * .19) + (worker.id % 3) * 8;
        const radiusY = ambientMode
          ? clamp(vh * .007, 4, 8) + (worker.id % 4) * .55
          : Math.min(92, vh * .14) + (worker.id % 4) * 6;
        const tx = anchorX + Math.cos(t * (ambientMode ? .00044 : .00059) + worker.orbitPhase) * radiusX;
        const ty = anchorY + Math.sin(t * (ambientMode ? .00051 : .00067) + worker.orbitPhase * 1.35) * radiusY;
        steering(worker, { x: tx, y: ty }, dtSec, ambientMode ? {
          speed: worker.idleSpeed * .34, force: worker.idleForce * .42,
          neighbourRadius: 28, separation: 20, alignment: .30, cohesion: .22
        } : null);
        continue;
      }
      const task = worker.task;
      if (worker.state === 'approach') {
        // Construction begins while the agent is arriving. This removes the
        // dead air of a long traverse: the frame/text grows with the worker's
        // movement instead of waiting for it to reach a precise starting pixel.
        const beforeProgress = task.progress;
        if (!(task.kind === 'text' && task.textMode === 'type')) {
          task.progress = clamp(task.progress + dtSec * (1000 / task.duration) * tempo * .62);
        }
        updateWorkerEditStage(worker, task, t);
        if (beforeProgress < .68 && task.progress >= .68) queueDirty = true;
        const target = taskTarget(task);
        worker.target = target;
        const routeP = worker.approachCurve
          ? clamp((t - worker.approachStartedAt) / Math.max(1, worker.approachDuration)) : 1;
        worker.approachProgress = routeP;
        let routeTarget = target;
        if (worker.approachCurve && routeP < .82) {
          const easedRoute = easeOut(routeP / .82);
          const point = cubicPoint(worker.approachCurve, easedRoute);
          const arc = worker.approachCurve.arc || { x: 0, y: 0 };
          const arcWeight = Math.sin(Math.PI * easedRoute) ** 2;
          routeTarget = { x: point.x + arc.x * arcWeight, y: point.y + arc.y * arcWeight };
        }
        // Approach is target-dominant: nearby agents must not form a flock
        // that prevents an individual worker from reaching its assigned layer.
        // Full separation/alignment/cohesion resumes after arrival.
        steering(worker, routeTarget, dtSec, {
          // The Bezier curve already supplies the coordinated approach arc.
          // Disable flock forces only during this short phase so target arrival
          // cannot be cancelled by nearby agents competing for adjacent layers.
          speed: worker.speed * 1.08, force: worker.force * 1.25, springK: 9.2,
          neighbourRadius: 0, separation: 0, alignment: 0, cohesion: 0, curl: 0
        });
        // Text is rendered at immutable source anchors, so the glowing agent
        // only needs to dock near the insertion point; it is not a pointer that
        // must sit on top of the glyph. A slightly wider text radius prevents
        // spring asymptotes from leaving workers circling just outside 22px.
        const arrivalRadius = task.kind === 'text' ? 64 : 40;
        if (routeP >= .82 && Math.hypot(target.x - worker.x, target.y - worker.y) < arrivalRadius) {
          worker.state = 'work';
          worker.approachCurve = null; worker.approachProgress = 1;
          worker.workStarted = t;
          worker.lastClickAt = t;
          updateWorkerEditStage(worker, task, t);
        }
        if (task.progress >= 1) completeTask(task, worker, t);
      } else {
        const beforeProgress = task.progress;
        task.progress = clamp(task.progress + dtSec * (1000 / task.duration)
          * ((task.kind === 'text' && task.textMode === 'type') ? 1 : tempo));
        updateWorkerEditStage(worker, task, t);
        if (beforeProgress < .68 && task.progress >= .68) queueDirty = true;
        const target = taskTarget(task);
        worker.target = target;
        steering(worker, target, dtSec);
        if (task.progress >= 1) completeTask(task, worker, t);
      }
    }
  }

  function cubicPoint(curve, p) {
    const u = 1 - p;
    return {
      x: u*u*u*curve.p0.x + 3*u*u*p*curve.p1.x + 3*u*p*p*curve.p2.x + p*p*p*curve.p3.x,
      y: u*u*u*curve.p0.y + 3*u*u*p*curve.p1.y + 3*u*p*p*curve.p2.y + p*p*p*curve.p3.y
    };
  }

  function cubicFromVelocity(start, velocity, target, durationMs, bend = 0) {
    const durationSec = Math.max(.1, durationMs / 1000);
    const p1 = {
      x: start.x + velocity.x * durationSec / 3,
      y: start.y + velocity.y * durationSec / 3
    };
    const dx = target.x - start.x, dy = target.y - start.y;
    const d = Math.hypot(dx, dy) || 1;
    const arc = { x: -dy / d * bend, y: dx / d * bend };
    // The curve's final tangent is zero; a separate sin² side arc adds curl
    // while keeping both endpoint velocities continuous.
    const p2 = { ...target };
    return { p0: { ...start }, p1, p2, p3: { ...target }, arc };
  }

  function ambientWorkerTarget(worker, center, atTime) {
    const radiusX = clamp(vw * .008, 5, 12) + (worker.id % 3) * .8;
    const radiusY = clamp(vh * .007, 4, 8) + (worker.id % 4) * .55;
    return {
      x: center.x + Math.cos(atTime * .00044 + worker.orbitPhase) * radiusX,
      y: center.y + Math.sin(atTime * .00051 + worker.orbitPhase * 1.35) * radiusY
    };
  }

  function ambientAnchor() {
    const rightInset = vw <= 480 ? 17 : 22;
    const bottomInset = vh <= 560 ? 17 : 22;
    return {
      x: scrollX + vw - rightInset,
      y: scrollY + vh - bottomInset
    };
  }

  function beginFinish(t) {
    if (finishing || finished) return;
    finishing = true;
    finishStartedAt = t;
    finishSparks = [];
    handoffMotes = [];
    handoffWorkerDeltaPx = 0;
    handoffMoteDeltaPx = 0;

    const center = ambientAnchor();
    finishDuration = 1320;
    for (const worker of workers) {
      const start = { x: worker.x, y: worker.y };
      const velocity = { x: worker.vx, y: worker.vy };
      const target = ambientWorkerTarget(worker, center, t + finishDuration);
      worker.exitStart = start;
      worker.exitTarget = target;
      worker.exitDelay = 0;
      worker.exitDuration = finishDuration;
      worker.exitCurve = cubicFromVelocity(start, velocity, target, finishDuration, 0);
      worker.state = 'regrouping';
      worker.task = null;
      worker.history.length = 0;
    }
    finishSnapshotValid = false;
    if (!SOURCE_DOM_MODE && !incrementalBuildMode) captureFinishSnapshot(t);
    syncPhase('all-layers-complete');
    emitEvent('settlingstart', { finishDuration, handoffMoteCount: 0, snapshotCaptured: finishSnapshotValid });
  }

  function updateFinishMotion(dt, t) {
    const dtSec = Math.max(.001, dt / 1000);
    for (const worker of workers) {
      if (!worker.exitCurve) continue;
      const progress = clamp((t - finishStartedAt) / Math.max(1, worker.exitDuration || finishDuration));
      const previousX = worker.x;
      const previousY = worker.y;
      const point = cubicPoint(worker.exitCurve, progress);
      worker.x = point.x;
      worker.y = point.y;
      worker.vx = (worker.x - previousX) / dtSec;
      worker.vy = (worker.y - previousY) / dtSec;
    }
    finishSparks = [];
    handoffMotes = [];
    ambientMotes = [];
  }

  function drawFinishSparks() {
    // v6.0.15 has no secondary dust/spark field and uses a shared WebKit source-text mask.
  }

  function seedAmbientField(t = now()) {
    ambientStartedAt = t;
    ambientCenter = ambientAnchor();
    ambientMotes = [];
    handoffMotes = [];
    workers.forEach((worker) => {
      worker.task = null;
      worker.exitTarget = null;
      worker.exitStart = null;
      worker.exitCurve = null;
      worker.state = 'idle';
      worker.activeRole = worker.role;
      worker.idle = 0;
      worker.history.length = 0;
      worker.vx *= .12;
      worker.vy *= .12;
    });
  }

  function updateAmbientMotes(dt, t) {
    const dtSec = Math.min(.038, dt / 1000);
    const target = ambientAnchor();
    ambientCenter.x += (target.x - ambientCenter.x) * Math.min(1, dtSec * 3.2);
    ambientCenter.y += (target.y - ambientCenter.y) * Math.min(1, dtSec * 3.2);
    ambientMotes = [];
    handoffMotes = [];
  }

  const THEME_OCTAHEDRON_VERTICES = [
    [1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]
  ];
  const THEME_OCTAHEDRON_EDGES = THEME_OCTAHEDRON_VERTICES.flatMap((a, i) =>
    THEME_OCTAHEDRON_VERTICES.slice(i + 1).map((b, offset) => ({ a: i, b: i + offset + 1 }))
      .filter(({ b }) => {
        const other = THEME_OCTAHEDRON_VERTICES[b];
        return Math.abs(a[0]*other[0] + a[1]*other[1] + a[2]*other[2]) < .001;
      }));

  function drawWireOctahedron(cx, cy, radius, rotation, stroke, alpha = 1) {
    const sy = Math.sin(rotation), cyaw = Math.cos(rotation);
    const sx = Math.sin(rotation * .71 + .4), cxp = Math.cos(rotation * .71 + .4);
    const projected = THEME_OCTAHEDRON_VERTICES.map(([x,y,z]) => {
      const rx = x * cyaw - z * sy;
      const rz = x * sy + z * cyaw;
      const ry = y * cxp - rz * sx;
      const depth = y * sx + rz * cxp;
      const perspective = 2.8 / (3.7 + depth * .45);
      return { x: cx + rx * radius * perspective, y: cy + ry * radius * perspective, depth };
    });
    ctx.save();
    const inheritedAlpha = ctx.globalAlpha;
    const solidAlpha = inheritedAlpha * alpha;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = .85;
    ctx.globalAlpha = solidAlpha;
    ctx.beginPath();
    for (const edge of THEME_OCTAHEDRON_EDGES) {
      const a = projected[edge.a], b = projected[edge.b];
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    for (const point of projected) {
      ctx.globalAlpha = solidAlpha * .92;
      ctx.beginPath(); ctx.arc(point.x, point.y, 1.5, 0, Math.PI * 2); ctx.fillStyle = stroke; ctx.fill();
    }
    ctx.restore();
  }

  function drawTetractys(cx, cy, spacing, rotation, stroke, alpha = .2, reveal = 1) {
    const points = [];
    for (let row = 1; row <= 4; row++) {
      for (let col = 0; col < row; col++) {
        const px = (col - (row - 1) / 2) * spacing;
        const py = (row - 1) * spacing * .66;
        const x = px * Math.cos(rotation) - py * Math.sin(rotation);
        const y = px * Math.sin(rotation) + py * Math.cos(rotation);
        points.push({ x: cx + x, y: cy + y, row, col });
      }
    }
    const visible = points.filter((point) => (point.row - 1) / 3 <= reveal + .001);
    ctx.save();
    ctx.strokeStyle = stroke; ctx.fillStyle = stroke; ctx.lineWidth = .7; ctx.globalAlpha *= alpha;
    ctx.beginPath();
    for (const point of visible) {
      if (point.row >= 4) continue;
      const lower = visible.filter((candidate) => candidate.row === point.row + 1
        && (candidate.col === point.col || candidate.col === point.col + 1));
      for (const candidate of lower) {
        ctx.moveTo(point.x, point.y); ctx.lineTo(candidate.x, candidate.y);
      }
    }
    ctx.stroke();
    for (const point of visible) {
      ctx.beginPath(); ctx.arc(point.x, point.y, point.row === 1 ? 1.9 : 1.25, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawAmbientGeometry(t) {
    if (config.showAmbientGeometry === false) return;
    const cx = ambientCenter.x - scrollX;
    const cy = ambientCenter.y - scrollY;
    if (cx < -70 || cx > vw + 70 || cy < -70 || cy > vh + 70) return;
    const dark = activeThemeName === 'dark';
    const stroke = dark ? 'rgba(194,168,244,.52)' : 'rgba(120,98,63,.42)';
    const alpha = .16 + Math.sin(t * .00048) * .025;
    const rotation = t * .00011;
    ctx.save(); ctx.translate(0, 0); ctx.strokeStyle = stroke; ctx.lineWidth = .7;
    ctx.globalAlpha *= alpha;
    for (let index = 0; index < 3; index++) {
      const radius = 17 + index * 8;
      ctx.beginPath(); ctx.ellipse(cx, cy, radius * (1 + index * .08), radius * .74, rotation * (index % 2 ? -1 : 1), .18, Math.PI * 1.88); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx - 35, cy); ctx.lineTo(cx + 35, cy);
    ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy + 30); ctx.stroke();
    ctx.restore();
    drawTetractys(cx, cy - 5, 7.5, -rotation * 1.7, stroke, .24, 1);
    ambientGeometryFrameCount++;
  }

  function drawThemeTransition(t) {
    const transition = themeTransition;
    if (!transition || config.showThemeTransition === false) return false;
    const raw = (t - transition.startedAt) / transition.duration;
    if (raw >= 1) { themeTransition = null; return false; }
    const progress = clamp(raw);
    const opening = smooth(clamp(progress / .16));
    const closing = 1 - smooth(clamp((progress - .72) / .28));
    const alpha = opening * closing;
    const cx = transition.x, cy = transition.y;
    const dark = transition.to === 'dark';
    const stroke = dark ? 'rgba(193,165,244,.94)' : 'rgba(126,99,58,.92)';
    const secondary = dark ? 'rgba(126,161,236,.62)' : 'rgba(154,128,88,.55)';
    const maxRadius = Math.hypot(vw, vh) * .72;
    const wave = maxRadius * easeOut(progress);

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineWidth = .9;
    ctx.strokeStyle = secondary;
    ctx.beginPath(); ctx.arc(cx, cy, wave, 0, Math.PI * 2); ctx.stroke();
    for (let index = 0; index < 3; index++) {
      const ringProgress = clamp(progress * 1.45 - index * .19);
      const radius = 12 + easeOut(ringProgress) * maxRadius * (.34 + index * .16);
      ctx.globalAlpha *= .72;
      ctx.beginPath(); ctx.arc(cx, cy, radius, -Math.PI * .18 + index * .34, Math.PI * 1.7 + index * .34); ctx.stroke();
      ctx.globalAlpha /= .72;
    }

    // A rotating octahedron turns the toggle into a short mathematical
    // transmutation rather than a generic color fade or full-page wipe.
    const solidScale = 18 + Math.sin(progress * Math.PI) * 12;
    drawWireOctahedron(cx, cy, solidScale, progress * Math.PI * 2.3, stroke, .95 * alpha);
    const tetraReveal = clamp((progress - .12) / .64);
    drawTetractys(cx, cy + 52 * (1 - easeOut(progress)), 5.8 + progress * 2.2,
      -progress * .9, stroke, .48 * alpha, tetraReveal);

    // Calibrated radial ticks and a short constellation burst.
    const tickRadius = 34 + progress * Math.min(vw, vh) * .25;
    ctx.strokeStyle = stroke; ctx.globalAlpha *= .66;
    ctx.beginPath();
    for (let index = 0; index < 24; index++) {
      const angle = index / 24 * Math.PI * 2 + progress * .35;
      const major = index % 3 === 0;
      const inner = tickRadius - (major ? 7 : 3);
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * tickRadius, cy + Math.sin(angle) * tickRadius);
    }
    ctx.stroke();
    ctx.globalAlpha /= .66;

    const nodes = [];
    for (let index = 0; index < 8; index++) {
      const angle = index / 8 * Math.PI * 2 - progress * .6;
      const radius = 10 + easeOut(progress) * (26 + (index % 3) * 13);
      nodes.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
    }
    ctx.strokeStyle = secondary; ctx.globalAlpha *= .8; ctx.beginPath();
    nodes.forEach((point, index) => {
      const next = nodes[(index + 2) % nodes.length];
      ctx.moveTo(point.x, point.y); ctx.lineTo(next.x, next.y);
    });
    ctx.stroke();
    ctx.fillStyle = stroke;
    for (const point of nodes) {
      ctx.beginPath(); ctx.arc(point.x, point.y, 1.15 + (1 - progress) * .65, 0, Math.PI * 2); ctx.fill();
    }

    const label = dark ? 'MATHEMATICS  /  MAGIC' : 'MAGIC  /  MATHEMATICS';
    ctx.globalAlpha *= .92;
    ctx.fillStyle = stroke;
    ctx.font = `500 7px ${cssVar('--mono', 'monospace')}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, clamp(cx, 116, vw - 116), clamp(cy + 82, 24, vh - 18));
    ctx.restore();
    themeTransitionFrameCount++;
    return true;
  }

  function drawAmbientField(t, clear = true) {
    if (!ambientMode) return;
    if (clear) ctx.clearRect(0, 0, vw, vh);
    drawAmbientGeometry(t);
    // Only the primary agent dots remain. No satellites, dust, inter-particle
    // links, trails, or orbit rings are painted in ambient mode.
    for (const worker of workers) {
      if (worker.id % 2 !== 0) continue;
      const x = worker.x - scrollX;
      const y = worker.y - scrollY;
      if (x < -8 || x > vw + 8 || y < -8 || y > vh + 8) continue;
      const alpha = .70 + Math.sin(t * .0011 + worker.orbitPhase) * .04;
      ctx.save();
      ctx.fillStyle = worker.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath(); ctx.arc(x, y, 1.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = activeThemeName === 'dark' ? '#fffaff' : '#30271d'; ctx.globalAlpha = alpha * .58;
      ctx.beginPath(); ctx.arc(x, y, .62, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function cancelFinish() {
    if (!finishing) return;
    finishing = false;
    finishStartedAt = 0;
    finishDuration = 2240;
    finishSparks = [];
    handoffMotes = [];
    finishSnapshotValid = false;
    for (const worker of workers) {
      worker.exitCurve = null;
      worker.exitTarget = null;
      worker.state = worker.task ? 'approach' : 'idle';
      worker.history.length = 0;
    }
    if (canvas) canvas.style.opacity = '1';
    syncPhase('settling-cancelled');
    emitEvent('settlingcancel');
  }

  function beginPageReveal(t = now()) {
    if (!finishing || finished) return;
    // Source DOM handoff is atomic: no blueprint snapshot crossfade and no
    // per-layer opacity tween. The real page is revealed as the canvas switches
    // to the already-positioned ambient swarm in this same animation frame.
    finishing = false;
    revealing = false;
    revealStartedAt = 0;
    finished = true;
    ambientMode = true;
    incrementalBuildMode = false;
    finishSnapshotValid = false;
    if (!SOURCE_DOM_MODE) setBuildingState(false);
    const workerHandoffSource = workers.map((worker) => ({ x: worker.x, y: worker.y }));
    const moteHandoffSource = handoffMotes.map((mote) => ({ x: mote.x, y: mote.y }));
    seedAmbientField(t);
    handoffWorkerDeltaPx = Math.max(0, ...workers.map((worker, index) => {
      const source = workerHandoffSource[index]; return source ? Math.hypot(worker.x - source.x, worker.y - source.y) : 0;
    }));
    handoffMoteDeltaPx = Math.max(0, ...ambientMotes.map((mote, index) => {
      const source = moteHandoffSource[index]; return source ? Math.hypot(mote.x - source.x, mote.y - source.y) : 0;
    }));
    finishSparks = [];
    recentGuideTasks.clear();
    rulerVisible = false;
    rulerProgress = 0;
    lastScroll = scrollY;
    lastScrollX = scrollX;
    lastFrame = t;
    lastIdlePaintAt = 0;
    if (ctx) drawAmbientField(t, true);
    syncPhase('direct-source-dom-handoff');
    emitEvent('pagerevealstart', { revealDuration: 0, taskCount: tasks.length, handoffMode: 'direct-source-dom', morphTransitionCount: 0 });
    emitEvent('buildcomplete', { finishDuration, revealDuration: 0, taskCount: tasks.length, handoffMode: 'direct-source-dom', morphTransitionCount: 0 });
    requestRender();
  }

  function shiftAmbientWorld(dx, dy) {
    if (!ambientMode || (!dx && !dy)) return;
    ambientCenter.x += dx; ambientCenter.y += dy;
    for (const worker of workers) { worker.x += dx; worker.y += dy; }
  }

  function worldToScreen(r) { return { x: r.x - scrollX, y: r.y - scrollY, w: r.w, h: r.h }; }
  function inside(r) { return r.x + r.w > -8 && r.x < vw + 8 && r.y + r.h > 20 && r.y < vh + 8; }

  function roundRectPath(x, y, w, h, radius) {
    const r = clamp(radius, 0, Math.min(w, h) / 2);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else {
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
  }

  function drawCorner(x, y, size = 3) {
    ctx.save(); ctx.fillStyle = palette.paper; ctx.strokeStyle = palette.accent; ctx.lineWidth = .9;
    ctx.fillRect(x - size, y - size, size * 2, size * 2); ctx.strokeRect(x - size + .5, y - size + .5, size * 2 - 1, size * 2 - 1); ctx.restore();
  }

  function paintBackgroundImage(value, x, y, w, h) {
    if (!value || value === 'none') return false;
    const linear = value.match(/linear-gradient\((.*)\)/i);
    if (linear) {
      const tokens = linear[1].split(/,(?![^()]*\))/).map((v) => v.trim());
      const colorTokens = tokens.filter((v) => /#(?:[0-9a-f]{3,8})\b|rgba?\(|hsla?\(/i.test(v));
      if (colorTokens.length >= 2) {
        const angleToken = tokens[0];
        let angle = 135;
        const angleMatch = angleToken.match(/(-?[\d.]+)deg/i);
        if (angleMatch) angle = Number(angleMatch[1]);
        const rad = (angle - 90) * Math.PI / 180;
        const dx = Math.cos(rad) * w * .5;
        const dy = Math.sin(rad) * h * .5;
        const g = ctx.createLinearGradient(x + w / 2 - dx, y + h / 2 - dy, x + w / 2 + dx, y + h / 2 + dy);
        colorTokens.forEach((token, i) => {
          const stop = token.match(/\s([\d.]+)%\s*$/);
          const color = token.replace(/\s[\d.]+%\s*$/, '').trim();
          g.addColorStop(stop ? clamp(Number(stop[1]) / 100) : i / (colorTokens.length - 1), color);
        });
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        return true;
      }
    }
    return false;
  }

  function drawBackgroundAsset(image, style, rect) {
    if (!image || !image.complete || image.naturalWidth < 1) return false;
    const size = (style.backgroundSize || 'cover').split(',')[0].trim();
    const iw = image.naturalWidth, ih = image.naturalHeight;
    let w = rect.w, h = rect.h;
    if (size === 'contain' || size === 'cover') {
      const scale = size === 'contain' ? Math.min(rect.w / iw, rect.h / ih) : Math.max(rect.w / iw, rect.h / ih);
      w = iw * scale; h = ih * scale;
    } else if (size.endsWith('%')) {
      const scale = (parseFloat(size) || 100) / 100; w = rect.w * scale; h = ih * (w / iw);
    }
    const pos = (style.backgroundPosition || 'center center').split(' ');
    const horizontal = pos[0] || 'center', vertical = pos[1] || 'center';
    const x = horizontal === 'left' ? rect.x : horizontal === 'right' ? rect.x + rect.w - w : rect.x + (rect.w - w) / 2;
    const y = vertical === 'top' ? rect.y : vertical === 'bottom' ? rect.y + rect.h - h : rect.y + (rect.h - h) / 2;
    ctx.drawImage(image, x, y, w, h);
    return true;
  }

  function hasClosedBorderFrame(sides) {
    return Array.isArray(sides) && sides.length === 4
      && sides.every((side) => side && side.width >= .5 && side.style !== 'none' && alphaOf(side.color) > .01);
  }

  function drawFrameBorders(task, rect) {
    const sides = task.style.borders || [];
    const paths = [
      [rect.x, rect.y, rect.x + rect.w, rect.y],
      [rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + rect.h],
      [rect.x + rect.w, rect.y + rect.h, rect.x, rect.y + rect.h],
      [rect.x, rect.y + rect.h, rect.x, rect.y]
    ];
    sides.forEach((side, i) => {
      if (!side || side.width <= 0 || side.style === 'none' || alphaOf(side.color) <= 0) return;
      const path = paths[i];
      ctx.save(); ctx.strokeStyle = side.color; ctx.lineWidth = Math.max(.5, side.width);
      if (side.style === 'dashed' || side.style === 'dotted') ctx.setLineDash(side.style === 'dotted' ? [1, 2] : [4, 3]);
      ctx.beginPath(); ctx.moveTo(path[0], path[1]); ctx.lineTo(path[2], path[3]); ctx.stroke(); ctx.restore();
    });
  }

  function drawFrame(task) {
    const target = worldToScreen(task.docRect);
    const sourceP = task.state === 'done' ? 1 : clamp(task.progress);
    if (SOURCE_DOM_MODE) {
      updateSourceElementReveal(task, sourceP);
      if (task.state === 'done' || !inside(target)) return;
      // The measured source element is itself being unveiled by clip-path.
      // Avoid a large dashed box around the real page: only the moving build
      // edge, two small anchor marks and occasional duplicate cue remain.
      ctx.save();
      const edgeX = target.x + target.w * easeOut(sourceP);
      ctx.strokeStyle = palette.accent; ctx.globalAlpha = .48;
      ctx.lineWidth = .65;
      ctx.beginPath(); ctx.moveTo(edgeX, target.y + 3); ctx.lineTo(edgeX, target.y + target.h - 3); ctx.stroke();
      ctx.globalAlpha = .62;
      drawCorner(target.x, target.y, 1.8);
      drawCorner(target.x + target.w, target.y + target.h, 1.8);
      if (task.groupMaster) drawDuplicateGuide(task, target, sourceP);
      ctx.restore();
      return;
    }
    if (!inside(target)) return;
    const cs = task.style;
    if (task.state === 'done') {
      const bgAlpha = alphaOf(cs.background);
      if (bgAlpha > 0 || (cs.backgroundImage && cs.backgroundImage !== 'none')) {
        ctx.save(); ctx.globalAlpha = cs.opacity;
        roundRectPath(target.x, target.y, target.w, target.h, cs.borderRadius); ctx.clip();
        if (bgAlpha > 0) { ctx.fillStyle = cs.background; ctx.fill(); }
        paintBackgroundImage(cs.backgroundImage, target.x, target.y, target.w, target.h);
        drawBackgroundAsset(task.bgImage, cs, target);
        ctx.restore();
      }
      drawFrameBorders(task, target);
      return;
    }

    const p = clamp(task.progress);
    const grow = easeOut(clamp(p / .64));
    const fillIn = smooth((p - .54) / .42);
    let r = { x: target.x, y: target.y, w: Math.max(1, target.w * grow), h: Math.max(1, target.h * grow) };
    if (task.relocateEnabled) {
      const settle = easeOut(clamp(p / .88));
      r.x += (1 - settle) * Math.min(44, target.w * .16);
      r.y += (1 - settle) * -Math.min(28, target.h * .12);
    }

    // Repeated siblings feel like a master frame being duplicated and dragged
    // into the next measured slot rather than independently popping in.
    if (task.groupMaster && task.copyEnabled && task.groupMaster.docRect) {
      const master = worldToScreen(task.groupMaster.docRect);
      const t = easeOut(clamp(p / .82));
      r = {
        x: lerp(master.x, target.x, t), y: lerp(master.y, target.y, t),
        w: lerp(master.w, target.w, t), h: lerp(master.h, target.h, t)
      };
      // The duplicate/drag target is represented by the moving frame itself.
      // Do not draw a second full rectangle around borderless sections: this
      // was the large stray square visible around headings such as Structure.
      if (hasClosedBorderFrame(cs.borders)) {
        ctx.save(); ctx.strokeStyle = 'rgba(197,111,100,.28)'; ctx.setLineDash([2, 5]);
        ctx.strokeRect(target.x, target.y, target.w, target.h); ctx.restore();
      }
    }

    ctx.save();
    ctx.globalAlpha = .95;
    if (fillIn > 0 && alphaOf(cs.background) > 0) {
      roundRectPath(r.x, r.y, r.w, r.h, cs.borderRadius);
      ctx.fillStyle = cs.background;
      ctx.globalAlpha = cs.opacity * fillIn;
      ctx.fill();
      ctx.globalAlpha = .95;
    }
    // Transparent layout wrappers are not visible surfaces. Do not invent a
    // gray placeholder fill for them: that created a giant square behind text
    // such as the Structure section even when the page has no box there.
    // The moving frame is a temporary construction guide, not an authored
    // border. Fade it before handoff so borderless sections (for example the
    // hero line containing “structure”) do not finish with a stray square.
    const constructionGuideAlpha = hasClosedBorderFrame(cs.borders)
      ? .62 * (1 - smooth(clamp((p - .34) / .60))) : 0;
    if (constructionGuideAlpha > .008) {
      ctx.save();
      ctx.globalAlpha *= constructionGuideAlpha;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = .8;
      ctx.setLineDash(p < .84 ? [5, 3] : []);
      roundRectPath(r.x, r.y, Math.max(1, r.w), Math.max(1, r.h), Math.min(cs.borderRadius, 12));
      ctx.stroke();
      ctx.restore();
    }
    // Reveal only the source element's real border near the end of the build.
    // The completed layer uses the exact captured border sides below.
    const authoredBorderProgress = smooth(clamp((p - .38) / .58));
    if (authoredBorderProgress > .008) {
      ctx.save(); ctx.globalAlpha *= authoredBorderProgress;
      drawFrameBorders(task, target);
      ctx.restore();
    }
    ctx.restore();

    if (task.bgImage && task.bgImage.complete && task.bgImage.naturalWidth > 0 && fillIn > 0) {
      ctx.save(); ctx.globalAlpha = fillIn * cs.opacity;
      roundRectPath(r.x, r.y, r.w, r.h, cs.borderRadius); ctx.clip();
      drawBackgroundAsset(task.bgImage, cs, r); ctx.restore();
    }

    // Corner anchors and dimension rails belong only to an authored, closed
    // box. Borderless section wrappers are invisible layout containers; drawing
    // their measured bounds created the unwanted giant square around Structure.
    const authoredBox = hasClosedBorderFrame(cs.borders);
    if (authoredBox) {
      const handleSize = 2.7;
      drawCorner(r.x, r.y, handleSize);
      drawCorner(r.x + r.w, r.y, handleSize);
      drawCorner(r.x + r.w, r.y + r.h, handleSize);
      drawCorner(r.x, r.y + r.h, handleSize);
    }
    if (task.groupMaster) drawDuplicateGuide(task, target, grow);
    if (p > .10 && p < .98) {
      const name = (task.label || task.id).slice(0, 15).toUpperCase();
      const bx = clamp(r.x, 26, Math.max(26, vw - 140));
      const by = clamp(r.y - 19, 31, vh - 18);
      drawLabel(`${name}  ${round(r.w)} × ${round(r.h)}`, bx, by, palette.accent, 6.1);
      if (authoredBox) {
        // Dimension rails are useful only when a real box is being measured.
        ctx.save(); ctx.strokeStyle = palette.guide; ctx.globalAlpha = .28; ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h + 5); ctx.lineTo(r.x + r.w, r.y + r.h + 5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r.x + r.w + 5, r.y); ctx.lineTo(r.x + r.w + 5, r.y + r.h); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawDuplicateGuide(task, r, p) {
    if (!task.groupMaster) return;
    const m = worldToScreen(task.groupMaster.docRect);
    if (!inside(m) && !inside(r)) return;
    ctx.save(); ctx.strokeStyle = palette.guide; ctx.lineWidth = .8; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(m.x + m.w, m.y + m.h / 2); ctx.lineTo(r.x + r.w * p, r.y + r.h / 2); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = palette.guide;
    const gap = Math.abs((r.y - (m.y + m.h)) || (r.x - (m.x + m.w)));
    drawLabel(`${round(gap)} PX`, clamp((m.x + r.x) / 2, 30, vw - 50), clamp(Math.min(m.y, r.y) + 12, 32, vh - 8), palette.guide, 6);
    ctx.restore();
  }

  function drawLine(task) {
    const r = worldToScreen(task.docRect);
    const sourceP = task.state === 'done' ? 1 : clamp(task.progress);
    if (SOURCE_DOM_MODE) {
      updateSourceElementReveal(task, sourceP);
      if (task.state === 'done' || !inside(r)) return;
      const horizontalNative = r.w >= r.h;
      const start = horizontalNative ? { x: r.x, y: r.y + r.h * .5 } : { x: r.x + r.w * .5, y: r.y };
      const tip = horizontalNative ? { x: r.x + r.w * sourceP, y: start.y } : { x: start.x, y: r.y + r.h * sourceP };
      ctx.save(); ctx.fillStyle = '#f2f0eb'; ctx.strokeStyle = palette.guide; ctx.lineWidth = .9;
      ctx.beginPath(); ctx.arc(start.x, start.y, 2.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      return;
    }
    if (!inside(r)) return;
    const horizontal = r.w >= r.h;
    const p = task.state === 'done' ? 1 : easeOut(task.progress);
    const style = task.style.lineColor || palette.line;
    ctx.save(); ctx.strokeStyle = style; ctx.lineWidth = Math.max(task.style.lineWidth || 1, horizontal ? r.h : r.w); ctx.lineCap = 'square';
    ctx.beginPath();
    if (horizontal) { ctx.moveTo(r.x, r.y + r.h / 2); ctx.lineTo(r.x + r.w * p, r.y + r.h / 2); }
    else { ctx.moveTo(r.x + r.w / 2, r.y); ctx.lineTo(r.x + r.w / 2, r.y + r.h * p); }
    ctx.stroke();
    const start = horizontal ? { x: r.x, y: r.y + r.h / 2 } : { x: r.x + r.w / 2, y: r.y };
    const tip = horizontal ? { x: r.x + r.w * p, y: r.y + r.h / 2 } : { x: r.x + r.w / 2, y: r.y + r.h * p };
    // Pen-tool anchors: the fixed first node and the moving endpoint make line
    // construction read as a traced path rather than a line simply fading in.
    ctx.fillStyle = '#f2f0eb'; ctx.strokeStyle = palette.guide; ctx.lineWidth = .9;
    ctx.beginPath(); ctx.arc(start.x, start.y, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (task.state === 'active' && p < .995) {
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 3.2, 0, Math.PI * 2); ctx.stroke();
      const worker = task.worker;
      if (worker && worker.state === 'work') {
        const wx = worker.x - scrollX, wy = worker.y - scrollY;
        if (Math.hypot(wx - tip.x, wy - tip.y) > 4) {
          ctx.setLineDash([2, 3]); ctx.globalAlpha = .48;
          ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(wx, wy); ctx.stroke();
        }
      }
    } else {
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    return tip;
  }

  function canvasStretchValue(value) {
    const normalized = String(value || 'normal').trim().toLowerCase();
    const keywords = ['ultra-condensed','extra-condensed','condensed','semi-condensed','normal','semi-expanded','expanded','extra-expanded','ultra-expanded'];
    if (keywords.includes(normalized)) return normalized;
    const percent = Number.parseFloat(normalized);
    if (!Number.isFinite(percent)) return 'normal';
    if (percent <= 50) return 'ultra-condensed';
    if (percent <= 62.5) return 'extra-condensed';
    if (percent <= 75) return 'condensed';
    if (percent < 100) return 'semi-condensed';
    if (percent === 100) return 'normal';
    if (percent <= 112.5) return 'semi-expanded';
    if (percent <= 125) return 'expanded';
    if (percent <= 150) return 'extra-expanded';
    return 'ultra-expanded';
  }

  function canvasFont(style, family, size = style.fontSize) {
    const fam = family || style.family || 'Arial, sans-serif';
    ctx.font = `${style.fontStyle || 'normal'} ${style.weight || '400'} ${size}px ${fam}`;
    ctx.textBaseline = 'alphabetic';
    if ('fontKerning' in ctx) ctx.fontKerning = style.fontKerning || 'auto';
    if ('direction' in ctx) ctx.direction = style.direction || 'ltr';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Number(style.letterSpacing) || 0}px`;
    if ('wordSpacing' in ctx) ctx.wordSpacing = `${Number(style.wordSpacing) || 0}px`;
    if ('fontStretch' in ctx && style.fontStretch) ctx.fontStretch = canvasStretchValue(style.fontStretch);
    if ('fontVariantCaps' in ctx) ctx.fontVariantCaps = style.fontVariantCaps || 'normal';
    if ('textRendering' in ctx && style.textRendering) ctx.textRendering = style.textRendering;
  }

  function glyphBaseline(r, style) {
    return r.y + (r.h - style.fontSize) * .5 + style.fontSize * .80;
  }

  function sameTextPaintStyle(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    return ['family','fallback','fontSize','weight','fontStyle','color','lineHeight','letterSpacing','wordSpacing',
      'textTransform','textDecoration','fontVariant','fontVariantCaps','fontStretch','fontKerning','fontOpticalSizing',
      'fontVariationSettings','fontFeatureSettings','fontVariantLigatures','fontVariantNumeric','fontSynthesis',
      'textRendering','textShadow','direction','writingMode','textOrientation','textAlign','textIndent','unicodeBidi']
      .every((key) => a[key] === b[key]);
  }

  function drawGlyph(part, familyMode, alpha = 1, selected = false, rectOverride = null, colorOverride = null, styleOverride = null) {
    const sourceRect = rectOverride || part.rect;
    if (!sourceRect || !part.text || /^\s+$/u.test(part.text)) return;
    const r = worldToScreen(sourceRect);
    if (!inside(r)) return;
    const st = styleOverride || part.style;
    let glyph = part.text;
    if (st.textTransform === 'uppercase') glyph = glyph.toLocaleUpperCase();
    else if (st.textTransform === 'lowercase') glyph = glyph.toLocaleLowerCase();
    const family = familyMode === 'fallback' ? st.fallback : st.family;
    canvasFont(st, family);
    const metricKey = `${family}|${st.fontStyle}|${st.weight}|${st.fontSize}|${st.letterSpacing}|${st.wordSpacing}|${st.direction}|${glyph}`;
    let measured = glyphMetricCache.get(metricKey);
    if (!measured) {
      measured = Math.max(.1, ctx.measureText(glyph).width);
      if (glyphMetricCache.size > 6000) glyphMetricCache.clear();
      glyphMetricCache.set(metricKey, measured);
    }
    const vertical = String(st.writingMode || '').startsWith('vertical') || String(st.writingMode || '').startsWith('sideways');
    const latinLike = /[\p{Script=Latin}\p{Number}]/u.test(glyph);
    const rotateGlyph = vertical && (st.textOrientation === 'sideways' || st.textOrientation === 'mixed' && latinLike);
    const target = Math.max(.45, vertical ? r.h : r.w);
    const sx = clamp(target / measured, .68, 1.35);
    const baseline = glyphBaseline(r, st);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (vertical) {
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      if (rotateGlyph) ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(r.x + r.w / 2, baseline);
    }
    ctx.scale(sx, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = selected ? '#f3f0e8' : (colorOverride || st.color);
    ctx.fillText(glyph, 0, vertical ? st.fontSize * .34 : 0);
    if (st.textDecoration.includes('underline')) {
      ctx.strokeStyle = selected ? '#f3f0e8' : (colorOverride || st.color);
      ctx.lineWidth = Math.max(.55, st.fontSize / 18);
      ctx.beginPath(); ctx.moveTo(-measured * .45, st.fontSize * .18);
      ctx.lineTo(measured * .45, st.fontSize * .18); ctx.stroke();
    }
    ctx.restore();
  }

  function drawShapedTextRuns(task, revealAlpha, revealCount, renderTime, globalAlpha = 1) {
    let index = 0;
    while (index < revealCount) {
      const first = task.parts[index];
      if (!first || revealAlpha[index] <= .004 || !first.rect) { index++; continue; }
      const runColor = textPartRenderColor(task, index);
      const style = textPartRenderStyle(task, index);
      const vertical = String(style.writingMode || '').startsWith('vertical') || String(style.writingMode || '').startsWith('sideways');
      if (vertical) {
        const face = task.fontReady && task.fontApplied && task.fontAppliedAt > 0 ? 'custom' : 'fallback';
        drawGlyph(first, face, revealAlpha[index] * globalAlpha, false, first.rect, runColor, style);
        index++;
        continue;
      }
      const node = first.node;
      const lineY = first.rect.y + first.rect.h * .5;
      const runParts = [];
      let alphaTotal = 0;
      let end = index;
      while (end < revealCount) {
        const part = task.parts[end];
        const partStyle = textPartRenderStyle(task, end);
        if (!part || revealAlpha[end] <= .004 || !part.rect || part.node !== node
          || !sameTextPaintStyle(partStyle, style) || textPartRenderColor(task, end) !== runColor) break;
        const partVertical = String(partStyle.writingMode || '').startsWith('vertical') || String(partStyle.writingMode || '').startsWith('sideways');
        if (partVertical || Math.abs((part.rect.y + part.rect.h * .5) - lineY) > Math.max(2.5, style.fontSize * .13)) break;
        runParts.push(part); alphaTotal += revealAlpha[end]; end++;
      }
      if (!runParts.length) { index++; continue; }
      const rects = runParts.map((part) => part.rect);
      const left = Math.min(...rects.map((r) => r.x));
      const right = Math.max(...rects.map((r) => r.x + r.w));
      const top = Math.min(...rects.map((r) => r.y));
      const bottom = Math.max(...rects.map((r) => r.y + r.h));
      const screen = worldToScreen({ x: left, y: top, w: Math.max(.1, right - left), h: Math.max(.1, bottom - top) });
      if (inside(screen)) {
        let value = runParts.map((part) => part.text).join('');
        if (style.textTransform === 'uppercase') value = value.toLocaleUpperCase();
        else if (style.textTransform === 'lowercase') value = value.toLocaleLowerCase();
        const custom = task.fontReady && task.fontApplied && task.fontAppliedAt > 0;
        const alpha = (alphaTotal / runParts.length) * globalAlpha;
        const family = custom ? style.family : style.fallback;
        canvasFont(style, family);
        ctx.save();
        ctx.direction = style.direction || 'ltr';
        ctx.textAlign = style.direction === 'rtl' ? 'right' : 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.globalAlpha = alpha * (custom ? smooth(clamp((renderTime - task.fontAppliedAt) / 135)) : 1);
        ctx.fillStyle = runColor;
        const baselineY = glyphBaseline(screen, style);
        const anchorX = style.direction === 'rtl' ? screen.x + screen.w : screen.x;
        ctx.fillText(value, anchorX, baselineY);
        if (String(style.textDecoration || '').includes('underline')) {
          ctx.strokeStyle = runColor;
          ctx.lineWidth = Math.max(.55, style.fontSize / 18);
          ctx.beginPath(); ctx.moveTo(screen.x, baselineY + Math.max(1, style.fontSize * .12));
          ctx.lineTo(screen.x + screen.w, baselineY + Math.max(1, style.fontSize * .12)); ctx.stroke();
        }
        ctx.restore();
      }
      index = Math.max(index + 1, end);
    }
  }

  function drawProgressiveShapedTextRuns(task, frontier, renderTime, globalAlpha = 1) {
    if (!frontier || !task.parts.length) return;
    const parts = task.parts;
    const customReady = task.fontReady && task.fontApplied && task.fontAppliedAt > 0;
    const blend = customReady ? smooth(clamp((renderTime - task.fontAppliedAt) / 135)) : 0;
    let index = 0;

    while (index < parts.length) {
      const first = parts[index];
      const firstRect = first?.rect || first?.fallbackRect;
      if (!first || !firstRect) { index++; continue; }
      const style = textPartRenderStyle(task, index);
      const runColor = textPartRenderColor(task, index);
      const vertical = String(style.writingMode || '').startsWith('vertical') || String(style.writingMode || '').startsWith('sideways');
      const lineY = firstRect.y + firstRect.h * .5;
      let end = index + 1;
      while (end < parts.length) {
        const part = parts[end];
        const rect = part?.rect || part?.fallbackRect;
        if (!part || !rect || part.node !== first.node || !sameTextPaintStyle(textPartRenderStyle(task, end), style) || textPartRenderColor(task, end) !== runColor) break;
        if (vertical !== (String(part.style.writingMode || '').startsWith('vertical') || String(part.style.writingMode || '').startsWith('sideways'))) break;
        if (!vertical && Math.abs((rect.y + rect.h * .5) - lineY) > Math.max(2.5, style.fontSize * .13)) break;
        end++;
      }

      // Runs beyond the single insertion frontier are never painted. Earlier
      // runs are complete; only the run containing the frontier is clipped.
      if (index > frontier.index) { index = end; continue; }
      const currentInRun = frontier.index >= index && frontier.index < end;
      const runParts = parts.slice(index, end);
      const rects = runParts.map((part) => part.rect || part.fallbackRect).filter(Boolean);
      if (!rects.length) { index = end; continue; }

      if (vertical) {
        const face = customReady && blend >= .999 ? 'custom' : 'fallback';
        for (let local = 0; local < runParts.length; local++) {
          const globalIndex = index + local;
          if (globalIndex > frontier.index) break;
          const part = runParts[local];
          const rect = part.rect || part.fallbackRect;
          if (globalIndex === frontier.index && currentInRun) {
            const screen = worldToScreen(rect);
            const reveal = smooth(clamp(frontier.fraction));
            const caretY = screen.y + screen.h * reveal;
            ctx.save(); ctx.beginPath(); ctx.rect(screen.x - 1, screen.y, screen.w + 2, Math.max(0, caretY - screen.y)); ctx.clip();
            if (customReady && blend > 0) {
              if (blend < 1) drawGlyph(part, 'fallback', 1 - blend, false, rect, textPartRenderColor(task, globalIndex), textPartRenderStyle(task, globalIndex));
              drawGlyph(part, 'custom', blend, false, rect, textPartRenderColor(task, globalIndex), textPartRenderStyle(task, globalIndex));
            } else drawGlyph(part, 'fallback', 1, false, rect, textPartRenderColor(task, globalIndex), textPartRenderStyle(task, globalIndex));
            ctx.restore();
          } else {
            if (customReady && blend > 0) {
              if (blend < 1) drawGlyph(part, 'fallback', 1 - blend, false, rect, textPartRenderColor(task, globalIndex), textPartRenderStyle(task, globalIndex));
              drawGlyph(part, 'custom', blend, false, rect, textPartRenderColor(task, globalIndex), textPartRenderStyle(task, globalIndex));
            } else drawGlyph(part, face, 1, false, rect, textPartRenderColor(task, globalIndex), textPartRenderStyle(task, globalIndex));
          }
        }
        index = end;
        continue;
      }

      const left = Math.min(...rects.map((r) => r.x));
      const right = Math.max(...rects.map((r) => r.x + r.w));
      const top = Math.min(...rects.map((r) => r.y));
      const bottom = Math.max(...rects.map((r) => r.y + r.h));
      const screen = worldToScreen({ x: left, y: top, w: Math.max(.1, right - left), h: Math.max(.1, bottom - top) });
      if (!inside(screen)) { index = end; continue; }
      let clipLeft = screen.x;
      let clipRight = screen.x + screen.w;
      if (currentInRun) {
        const part = parts[frontier.index];
        const rect = part?.rect || part?.fallbackRect;
        if (rect) {
          const r = worldToScreen(rect);
          const fraction = smooth(clamp(frontier.fraction));
          const caretX = style.direction === 'rtl' ? r.x + r.w * (1 - fraction) : r.x + r.w * fraction;
          if (style.direction === 'rtl') clipLeft = clamp(caretX, screen.x, screen.x + screen.w);
          else clipRight = clamp(caretX, screen.x, screen.x + screen.w);
        }
      }
      const valueRaw = runParts.map((part) => part.text).join('');
      let value = valueRaw;
      if (style.textTransform === 'uppercase') value = value.toLocaleUpperCase();
      else if (style.textTransform === 'lowercase') value = value.toLocaleLowerCase();
      const baselineY = glyphBaseline(screen, style);

      const drawFace = (family, alpha) => {
        if (alpha <= .001 || clipRight <= clipLeft) return;
        canvasFont(style, family);
        const measured = Math.max(.1, ctx.measureText(value).width);
        const scaleX = clamp(screen.w / measured, .65, 1.45);
        ctx.save();
        ctx.beginPath(); ctx.rect(clipLeft, screen.y - 1, Math.max(0, clipRight - clipLeft), screen.h + 2); ctx.clip();
        ctx.globalAlpha = alpha * globalAlpha;
        ctx.fillStyle = runColor;
        const rtl = style.direction === 'rtl';
        const anchorX = rtl ? screen.x + screen.w : screen.x;
        ctx.translate(anchorX, baselineY);
        ctx.scale(scaleX, 1);
        ctx.textAlign = rtl ? 'right' : 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(value, 0, 0);
        if (String(style.textDecoration || '').includes('underline')) {
          ctx.strokeStyle = runColor; ctx.lineWidth = Math.max(.55, style.fontSize / 18);
          ctx.beginPath(); ctx.moveTo(rtl ? -measured : 0, Math.max(1, style.fontSize * .12));
          ctx.lineTo(rtl ? 0 : measured, Math.max(1, style.fontSize * .12)); ctx.stroke();
        }
        ctx.restore();
      };

      if (customReady && blend > 0) {
        if (blend < 1) drawFace(style.fallback, 1 - blend);
        drawFace(style.family, blend);
      } else drawFace(style.fallback, 1);
      index = end;
    }
  }

  function caretPosition(part, fraction) {
    const rect = part?.rect || part?.fallbackRect;
    if (!part || !rect) return null;
    const screen = worldToScreen(rect);
    const vertical = String(part.style.writingMode || '').startsWith('vertical') || String(part.style.writingMode || '').startsWith('sideways');
    const progress = smooth(clamp(fraction));
    if (vertical) return {
      vertical: true, x: screen.x + screen.w * .5, y: screen.y + screen.h * progress,
      top: screen.y, height: screen.h, rect: screen
    };
    const x = part.style.direction === 'rtl'
      ? screen.x + screen.w * (1 - progress)
      : screen.x + screen.w * progress;
    return { vertical: false, x, y: glyphBaseline(screen, part.style) - part.style.fontSize * .80,
      top: glyphBaseline(screen, part.style) - part.style.fontSize * .80,
      height: Math.max(12, part.style.fontSize), rect: screen };
  }

  function typingState(task, typingP) {
    const parts = task.parts || [];
    const script = task.typingScript || [];
    const length = parts.length;
    const leadMs = 0;
    const scriptMs = task.charTimeline?.total || 1;
    const leadPhase = 0;
    let step = { index: 0, fraction: 0, complete: false };
    let scriptProgress = 0;
    let committed = 0;
    let mistake = null;
    let visibleCount = 0;
    let current = null;
    let typingPhase = 'typing';
    let caretFrontier = null;
    let lastInputToken = -1;

    if (typingP < leadPhase && length) {
      // A quick inline caret preflight: sweep a short distance through the real
      // text flow first, then let discrete key events reveal characters behind
      // it. Boundary is the number of graphemes before the caret (0 = start).
      typingPhase = 'caret-lead';
      const sweepTarget = Math.max(1, Math.min(length, Math.round(length * TYPE_CARET_SWEEP_RATIO)));
      const pos = smooth(clamp(typingP / Math.max(.001, leadPhase))) * sweepTarget;
      const boundary = Math.min(length, Math.floor(pos));
      const fraction = boundary >= length ? 0 : pos - Math.floor(pos);
      caretFrontier = { index: boundary, fraction, boundary };
      return { step, scriptProgress, committed, mistake, current, visibleCount,
        caretFrontier, typingPhase, lastInputToken };
    }

    scriptProgress = clamp((typingP - leadPhase) / Math.max(.001, 1 - leadPhase));
    step = timelineStep(task.charTimeline, scriptProgress);
    const upto = Math.min(step.index, script.length);
    for (let i = 0; i < upto; i++) {
      const event = script[i];
      if (event.kind === 'insert') {
        committed = Math.max(committed, event.charIndex + 1);
        mistake = null;
        lastInputToken = i;
      } else if (event.kind === 'mistake') {
        committed = Math.max(committed, event.charIndex);
        mistake = event;
        lastInputToken = i;
      } else if (event.kind === 'backspace') {
        committed = Math.min(committed, event.charIndex);
        mistake = null;
        lastInputToken = i;
      }
    }
    current = script[step.index] || null;
    visibleCount = committed;
    let caretBoundary = committed;

    let caretFraction = 0;
    const leadTarget = task.charTimeline?.profile?.leadTarget || Math.max(1, Math.round(length * TYPE_CARET_SWEEP_RATIO));
    if (current?.kind === 'insert') {
      const inserted = step.fraction >= .985;
      visibleCount = Math.max(committed, current.charIndex + (inserted ? 1 : 0));
      caretBoundary = inserted ? current.charIndex + 1 : current.charIndex;
      caretFraction = inserted ? 0 : smooth(clamp(step.fraction / .985));
      if (inserted) lastInputToken = step.index;
    } else if (current?.kind === 'mistake') {
      const inserted = step.fraction >= .985;
      if (inserted) {
        visibleCount = Math.max(committed, current.charIndex + 1);
        mistake = current;
        caretBoundary = current.charIndex + 1;
        lastInputToken = step.index;
      } else {
        caretBoundary = current.charIndex;
        caretFraction = smooth(clamp(step.fraction / .985));
      }
    } else if (current?.kind === 'backspace') {
      // Keep the wrong glyph visible throughout the 180 ms hold and while the
      // Backspace key is travelling; remove it only when the key action lands.
      if (step.fraction < .985) {
        const previous = script.slice(0, step.index).reverse()
          .find((event) => event.kind === 'mistake' && event.charIndex === current.charIndex);
        mistake = previous || mistake;
        visibleCount = current.charIndex + 1;
        caretBoundary = current.charIndex + 1;
      } else {
        mistake = null;
        visibleCount = current.charIndex;
        caretBoundary = current.charIndex;
        lastInputToken = step.index;
      }
    } else {
      // During the deliberate post-mistake pause, keep the wrong character on
      // screen. Other pauses leave the last committed insertion untouched.
      if (current?.kind === 'pause' && current.reason === 'mistake-hold' && mistake) {
        visibleCount = mistake.charIndex + 1;
        caretBoundary = mistake.charIndex + 1;
      } else {
        caretBoundary = committed;
      }
    }

    // v5.9.1 deliberately disables the detached lead sweep. The caret and
    // visible text share one insertion boundary for every key action.

    if (step.complete || typingP >= 1) {
      visibleCount = length;
      committed = length;
      mistake = null;
      caretBoundary = length;
      typingPhase = 'complete';
    }
    if (length) {
      caretFrontier = {
        index: Math.max(0, Math.min(length - 1, caretBoundary)),
        fraction: clamp(caretFraction),
        boundary: clamp(caretBoundary, 0, length)
      };
    }
    return { step, scriptProgress, committed, mistake, current, visibleCount,
      caretFrontier, typingPhase, lastInputToken };
  }
  function drawTypingMistake(task, state) {
    const event = state?.current;
    if (!event || !['mistake','backspace'].includes(event.kind)) return;
    const part = task.parts[event.charIndex];
    const rect = part?.rect || part?.fallbackRect;
    if (!part || !rect) return;
    const alpha = event.kind === 'mistake' ? smooth(clamp(state.step.fraction / .78)) : 1 - smooth(clamp(state.step.fraction));
    if (alpha <= .015) return;
    const plain = textPartRenderStyle(task, event.charIndex);
    const ghost = { ...part, text: event.value || part.text, style: plain };
    drawGlyph(ghost, task.fontReady && task.fontApplied ? 'custom' : 'fallback', alpha, false, rect, getBuildTextColor(), plain);
    const screen = worldToScreen(rect);
    if (inside(screen)) {
      ctx.save(); ctx.globalAlpha = alpha * .82; ctx.strokeStyle = '#c56f64'; ctx.lineWidth = .85;
      ctx.beginPath(); ctx.moveTo(screen.x + 1, screen.y + screen.h * .78);
      ctx.lineTo(screen.x + Math.max(4, screen.w - 1), screen.y + screen.h * .72); ctx.stroke(); ctx.restore();
    }
  }

  function drawText(task, t, sourceOnly = false) {
    const p = task.state === 'done' ? 1 : clamp(task.progress);
    updateTextFormatting(task, p, t);
    updateTextColorReview(task, p, t);
    const typingFraction = task.typingFraction || (task.textMode === 'type' ? TYPE_REVEAL_FRACTION : .55);
    const typingP = clamp(p / typingFraction);
    let revealCount = 0;
    let typeFrontier = null;
    let caretFrontier = null;
    let typingInfo = null;
    let revealAlpha = null;
    if (!SOURCE_DOM_MODE) {
      if (!task.revealAlpha || task.revealAlpha.length !== task.parts.length) task.revealAlpha = new Float32Array(task.parts.length);
      revealAlpha = task.revealAlpha;
      revealAlpha.fill(0);
    }

    if (task.textMode === 'words' && task.wordGroups?.length) {
      const step = timelineStep(task.wordsTimeline, typingP);
      const current = task.wordGroups[step.index];
      if (step.index > 0) {
        const previousGroup = task.wordGroups[step.index - 1];
        revealCount = previousGroup?.end || 0;
        if (!SOURCE_DOM_MODE && previousGroup) {
          for (let j = previousGroup.start; j < previousGroup.end; j++) revealAlpha[j] = 1;
        }
      }
      if (current && !step.complete) {
        const wordAlpha = smooth(clamp(step.fraction / .16));
        if (!SOURCE_DOM_MODE) for (let j = current.start; j < current.end; j++) revealAlpha[j] = wordAlpha;
        revealCount = Math.max(revealCount, current.end);
      }
      if (step.complete || task.state === 'done') {
        if (!SOURCE_DOM_MODE) revealAlpha.fill(1);
        revealCount = task.parts.length;
      }
      if (current) caretFrontier = { index: Math.min(task.parts.length - 1, Math.max(current.start, current.end - 1)), fraction: 1 };
    } else {
      typingInfo = typingState(task, typingP);
      task.typingPhase = task.state === 'done' ? 'complete' : typingInfo.typingPhase;
      task.typingAction = typingInfo.current ? {
        kind: typingInfo.current.kind, reason: typingInfo.current.reason || '',
        charIndex: Number.isInteger(typingInfo.current.charIndex) ? typingInfo.current.charIndex : -1,
        value: typingInfo.current.value || '', weight: typingInfo.current.weight || 0,
        fraction: Number((typingInfo.step?.fraction || 0).toFixed(3)),
        visibleCount: typingInfo.visibleCount, caretBoundary: typingInfo.caretFrontier?.boundary ?? typingInfo.visibleCount,
        lastInputToken: typingInfo.lastInputToken ?? -1, mistakeVisible: !!typingInfo.mistake
      } : { kind: typingInfo.typingPhase, reason: '', charIndex: -1, value: '', weight: 0,
        fraction: 1, visibleCount: typingInfo.visibleCount, caretBoundary: typingInfo.caretFrontier?.boundary ?? typingInfo.visibleCount,
        lastInputToken: typingInfo.lastInputToken ?? -1, mistakeVisible: false };
      typeFrontier = task.state === 'done' ? { index: task.parts.length, fraction: 1, complete: true } : { index: typingInfo.visibleCount, fraction: 1, complete: typingInfo.visibleCount >= task.parts.length };
      caretFrontier = typingInfo.caretFrontier;
      task.typingFrontier = typeFrontier;
      task.caretFrontier = caretFrontier;
      revealCount = task.state === 'done' ? task.parts.length : typingInfo.visibleCount;
      if (!SOURCE_DOM_MODE) {
        const editingStarted = p >= (task.textEditStartProgress ?? (task.typingFraction || TYPE_REVEAL_FRACTION) + .045);
        const keepMirror = task.state !== 'done' && !editingStarted;
        if (keepMirror) updateTypingMirror(task, typingInfo, t);
        else destroyTypingMirror(task);
        if (!task.typingMirror) drawTypingMistake(task, typingInfo);
      }
    }

    if (SOURCE_DOM_MODE) {
      // Reveal real Range objects in the original text nodes for both typing
      // and word-led tasks. The caret follows the live source insertion point.
      const sourceCaretBoundary = caretFrontier?.boundary
        ?? (caretFrontier ? Math.min(task.parts.length, caretFrontier.index + 1) : revealCount);
      updateSourceTextReveal(task, revealCount, sourceCaretBoundary, typingInfo, t);
      if (sourceOnly) return;
    }

    const typingComplete = typingP >= 1 || task.state === 'done';
    const postTypingReviewStarted = p >= (task.textEditStartProgress ?? (task.typingFraction || TYPE_REVEAL_FRACTION) + .045);
    if (typingComplete && postTypingReviewStarted && !task.fontApplied) {
      task.fontApplied = true;
      task.fontAppliedAt = task.fontReady ? t : 0;
      task.selectionFlashUntil = task.fontReady ? t + 105 : 0;
    }
    const formatReview = task.formatReview;
    const colorReview = task.colorReview;
    const formatSelectionActive = !!formatReview?.selected;
    const colorSelectionActive = !!colorReview?.selected;
    const fontSelectionActive = !!task.selectionFlashUntil && t <= task.selectionFlashUntil;
    const selected = fontSelectionActive || formatSelectionActive || colorSelectionActive;
    let firstSelected = null, lastSelected = null;

    if (selected) for (let i = 0; i < revealCount; i++) {
      const part = task.parts[i];
      const glyphRect = part?.rect || part?.fallbackRect;
      if (!glyphRect) continue;
      const phraseSelected = colorSelectionActive && colorReview && i >= colorReview.startIndex && i < colorReview.endIndex;
      const formatSelected = formatSelectionActive && formatReview && i >= formatReview.startIndex && i < formatReview.endIndex;
      const selectedThisGlyph = fontSelectionActive || phraseSelected || formatSelected;
      if (!selectedThisGlyph) continue;
      const glyphScreen = worldToScreen(glyphRect);
      if (glyphScreen.w > 0 && glyphScreen.h > 0 && inside(glyphScreen)) {
        ctx.save(); ctx.fillStyle = phraseSelected ? 'rgba(70, 112, 151, .42)' : 'rgba(91, 132, 170, .78)';
        ctx.fillRect(glyphScreen.x, glyphScreen.y + glyphScreen.h * .08,
          Math.max(.65, glyphScreen.w), glyphScreen.h * .84);
        ctx.restore();
        if (!firstSelected) firstSelected = glyphScreen;
        lastSelected = glyphScreen;
      }
    }

    if (!SOURCE_DOM_MODE) {
      if (task.textMode === 'type' && !task.typingMirror) {
        drawProgressiveShapedTextRuns(task, typeFrontier, t, 1);
      } else {
        drawShapedTextRuns(task, revealAlpha, revealCount, t, 1);
      }
    }

    // Canvas selection rectangles are intentionally disabled in source-DOM
    // mode; native browser highlights and the source caret keep the text flow.

    if (!SOURCE_DOM_MODE && !typingComplete && task.parts.length && !task.typingUsedInlineDOM && !task.typingMirror) {
      let caret = null;
      if (caretFrontier) {
        const part = task.parts[Math.min(task.parts.length - 1, caretFrontier.index)];
        caret = caretPosition(part, caretFrontier.fraction);
      }
      if (caret && inside(caret.rect)) {
        const visible = task.textMode === 'type' || Math.floor(t / 530) % 2 === 0;
        if (visible) {
          ctx.save(); ctx.fillStyle = palette.accent;
          ctx.shadowColor = 'rgba(182,165,138,.22)'; ctx.shadowBlur = 1.15;
          if (caret.vertical) ctx.fillRect(caret.x - 6, caret.y - .75, 12, 1.5);
          else ctx.fillRect(caret.x - .65, caret.top, 1.3, caret.height);
          ctx.restore();
        }
      }
    }

    if (task.fontLabelEligible == null) task.fontLabelEligible = task.parts.some((part) => part.style.fontSize >= 18) || task.parts.length >= 28;
    const fontLabelEligible = task.fontLabelEligible;
    if (config.showTaskLabels === true && fontLabelEligible && task.state !== 'done' && p >= typingFraction && p < Math.min(.99, typingFraction + .32)) {
      const bounds = worldToScreen(task.docRect);
      if (inside(bounds)) {
        const label = colorSelectionActive ? `HIGHLIGHT / ${String(colorReview.targetText || '').slice(0, 22).toUpperCase()}`
          : formatSelectionActive ? `FORMAT / ${formatReview.label}`
          : selected ? `FONT / ${firstFontFamily(task.parts[0]?.style.family || '')}` : 'TYPE / INSERTION';
        // Keep the editor label, but avoid a second rectangle around the whole
        // heading/paragraph while a word-level format pass is active.
        drawLabel(label, clamp(bounds.x, 26, vw - 190), clamp(bounds.y - 18, 56, vh - 10), palette.guide, 6.1);
      }
    }
  }
  function drawControl(task) {
    const r = worldToScreen(task.docRect);
    const sourceP = task.state === 'done' ? 1 : clamp(task.progress);
    if (SOURCE_DOM_MODE) {
      updateSourceElementReveal(task, sourceP);
      if (task.state === 'done' || !inside(r)) return;
      // The native control is already visible underneath its own reveal clip.
      // Keep only two tiny registration marks; never paint a duplicate box.
      ctx.save(); ctx.globalAlpha = .58; ctx.strokeStyle = 'rgba(182,165,138,.72)'; ctx.lineWidth = .75;
      drawCorner(r.x, r.y, 1.7); drawCorner(r.x + r.w, r.y + r.h, 1.7);
      ctx.restore();
      return;
    }
    if (!inside(r)) return;
    const el = task.el;
    const style = task.style;
    const p = task.state === 'done' ? 1 : clamp(task.progress);
    const pop = easeOut(clamp(p / .78));
    const bounce = p < .9 ? Math.sin(p * Math.PI) * .035 : 0;
    const scale = .82 + .18 * pop + bounce;
    const w = Math.max(1, r.w * scale), h = Math.max(1, r.h * scale);
    const x = r.x + (r.w - w) / 2, y = r.y + (r.h - h) / 2;
    ctx.save();
    ctx.globalAlpha = pop;
    roundRectPath(x, y, w, h, style.controlRadius || 3);
    ctx.fillStyle = style.controlBackground && style.controlBackground !== 'rgba(0, 0, 0, 0)' ? style.controlBackground : 'rgba(255,255,255,.025)';
    ctx.fill();
    ctx.strokeStyle = style.controlBorderColor || palette.line;
    ctx.lineWidth = Math.max(.75, style.controlBorderWidth || 1);
    ctx.stroke();
    if (el.tagName === 'INPUT' && ['checkbox','radio'].includes((el.getAttribute('type') || '').toLowerCase())) {
      if (el.checked && pop > .6) {
        ctx.strokeStyle = palette.accent; ctx.lineWidth = 1.6; ctx.beginPath();
        ctx.moveTo(x + w * .22, y + h * .52); ctx.lineTo(x + w * .42, y + h * .72); ctx.lineTo(x + w * .78, y + h * .27); ctx.stroke();
      }
    } else if (task.controlLabel && pop > .15) {
      const st = textStyle(el);
      const label = { text: task.controlLabel, style: { ...st, color: style.controlColor || palette.muted }, rect: { x: r.x + 9, y: r.y + (r.h - st.fontSize) / 2, w: Math.max(8, r.w - 18), h: Math.min(r.h, st.fontSize * 1.35) } };
      ctx.save(); ctx.beginPath(); ctx.rect(r.x + 5, r.y, Math.max(0, r.w - 10), r.h); ctx.clip();
      drawGlyph(label, pop > .72 ? 'custom' : 'fallback', pop, false); ctx.restore();
    }
    if (task.state !== 'done') {
      ctx.strokeStyle = palette.accent; ctx.setLineDash([3, 2]); ctx.strokeRect(x, y, w, h);
      drawCorner(x, y); drawCorner(x + w, y + h);
      if (p < .55) {
        ctx.strokeStyle = 'rgba(182,165,138,.36)'; ctx.lineWidth = .7;
        ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h / 2, (1 - p / .55) * Math.min(13, r.w * .35), 0, Math.PI * 2); ctx.stroke();
      }
      drawLabel(`POP  ${round(r.w)} × ${round(r.h)}`, clamp(x, 24, vw - 90), clamp(y - 7, 30, vh - 8), palette.accent, 6);
    }
    ctx.restore();
  }

  function drawMedia(task) {
    const r = worldToScreen(task.docRect);
    const sourceP = task.state === 'done' ? 1 : clamp(task.progress);
    if (SOURCE_DOM_MODE) {
      updateSourceElementReveal(task, sourceP);
      if (task.state === 'done' || !inside(r)) return;
      const direction = task.mediaDirection || 't';
      const edgeX = direction === 'l' ? r.x + r.w * sourceP : direction === 'r' ? r.x + r.w * (1 - sourceP) : r.x + r.w * .5;
      const edgeY = direction === 't' ? r.y + r.h * sourceP : direction === 'b' ? r.y + r.h * (1 - sourceP) : r.y + r.h * .5;
      // A single moving reveal edge is enough to expose the source media.
      // Do not draw an enclosing rectangle around the original media node.
      ctx.save(); ctx.strokeStyle = palette.accent; ctx.lineWidth = .8; ctx.globalAlpha = .78;
      if (direction === 'l' || direction === 'r') {
        ctx.beginPath(); ctx.moveTo(edgeX, r.y + 2); ctx.lineTo(edgeX, r.y + r.h - 2); ctx.stroke();
        drawCorner(edgeX, r.y + r.h * .5, 1.8);
      } else {
        ctx.beginPath(); ctx.moveTo(r.x + 2, edgeY); ctx.lineTo(r.x + r.w - 2, edgeY); ctx.stroke();
        drawCorner(r.x + r.w * .5, edgeY, 1.8);
      }
      ctx.restore();
      return;
    }
    if (!inside(r)) return;
    const p = sourceP;
    const direction = task.mediaDirection || 't';
    let clip = { x: r.x, y: r.y, w: r.w, h: r.h };
    if (task.relocateEnabled && task.state !== 'done') {
      const settle = easeOut(clamp(p / .9));
      r.x += (1 - settle) * Math.min(36, r.w * .12);
      r.y += (1 - settle) * -Math.min(24, r.h * .10);
      clip = { x: r.x, y: r.y, w: r.w, h: r.h };
    }
    if (direction === 'l') clip.w = r.w * p;
    else if (direction === 'r') { clip.w = r.w * p; clip.x = r.x + r.w - clip.w; }
    else if (direction === 'b') { clip.h = r.h * p; clip.y = r.y + r.h - clip.h; }
    else clip.h = r.h * p;

    ctx.save();
    roundRectPath(r.x, r.y, r.w, r.h, Math.min(8, task.style.borderRadius || 0)); ctx.clip();
    ctx.fillStyle = palette.placeholder; ctx.fillRect(r.x, r.y, r.w, r.h);
    if (task.image && task.image.complete && task.image.naturalWidth > 0) {
      const fit = task.style.objectFit || 'fill';
      const iw = task.image.naturalWidth, ih = task.image.naturalHeight;
      let w = r.w, hh = r.h;
      if (fit !== 'fill') {
        let scale = 1;
        if (fit === 'contain' || fit === 'cover' || fit === 'scale-down') {
          const contain = Math.min(r.w / iw, r.h / ih);
          const cover = Math.max(r.w / iw, r.h / ih);
          scale = fit === 'cover' ? cover : fit === 'scale-down' ? Math.min(1, contain) : contain;
        }
        if (fit === 'none') scale = 1;
        w = iw * scale; hh = ih * scale;
      }
      const pos = (task.style.objectPosition || '50% 50%').split(' ');
      const parsePosition = (token, axisSize) => {
        if (token === 'left' || token === 'top') return 0;
        if (token === 'right' || token === 'bottom') return 1;
        if (token === 'center' || !token) return .5;
        const n = parseFloat(token);
        if (!Number.isFinite(n)) return .5;
        return clamp(token.includes('%') ? n / 100 : n / Math.max(1, axisSize), 0, 1);
      };
      const ox = parsePosition(pos[0], r.w), oy = parsePosition(pos[1], r.h);
      ctx.save(); ctx.beginPath(); ctx.rect(clip.x, clip.y, clip.w, clip.h); ctx.clip();
      ctx.globalAlpha = task.state === 'done' ? 1 : smooth(clamp(p / .84));
      ctx.drawImage(task.image, r.x + (r.w - w) * ox, r.y + (r.h - hh) * oy, w, hh);
      ctx.restore();
    } else {
      ctx.strokeStyle = 'rgba(182,165,138,.45)'; ctx.setLineDash([4, 4]); ctx.strokeRect(r.x + 4, r.y + 4, Math.max(1, r.w - 8), Math.max(1, r.h - 8));
      drawLabel(task.el.tagName === 'IFRAME' ? 'EMBED / FRAME' : 'MEDIA', r.x + 9, r.y + 15, palette.accent, 6.5);
    }
    ctx.restore();

    if (task.state !== 'done') {
      const edgeX = direction === 'l' ? clip.x + clip.w : direction === 'r' ? clip.x : r.x + r.w / 2;
      const edgeY = direction === 't' ? clip.y + clip.h : direction === 'b' ? clip.y : r.y + r.h / 2;
      ctx.save(); ctx.strokeStyle = palette.accent; ctx.globalAlpha = .8; ctx.lineWidth = 1;
      ctx.shadowColor = 'rgba(182,165,138,.28)'; ctx.shadowBlur = 2.5;
      if (direction === 'l' || direction === 'r') { ctx.beginPath(); ctx.moveTo(edgeX, r.y); ctx.lineTo(edgeX, r.y + r.h); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(r.x, edgeY); ctx.lineTo(r.x + r.w, edgeY); ctx.stroke(); }
      ctx.restore();
      ctx.save(); ctx.strokeStyle = palette.accent; ctx.lineWidth = .8; ctx.setLineDash([4, 3]); ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore();
    }
  }

  function drawShape(task) {
    const r = worldToScreen(task.docRect);
    const sourceP = task.state === 'done' ? 1 : clamp(task.progress);
    if (SOURCE_DOM_MODE) {
      updateSourceElementReveal(task, sourceP);
      if (task.state === 'done' || !inside(r)) return;
      const edgeX = r.x + r.w * easeOut(sourceP);
      ctx.save(); ctx.strokeStyle = palette.accent; ctx.globalAlpha = .48; ctx.lineWidth = .65;
      ctx.beginPath(); ctx.moveTo(edgeX, r.y + 3); ctx.lineTo(edgeX, r.y + r.h - 3); ctx.stroke();
      drawCorner(r.x, r.y, 1.7); drawCorner(r.x + r.w, r.y + r.h, 1.7);
      ctx.restore();
      return;
    }
    if (!inside(r)) return;
    const p = easeOut(task.progress);
    const size = Math.max(2, Math.min(r.w, r.h) * p);
    ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = palette.accent; ctx.globalAlpha = .75; ctx.strokeRect(-size / 2, -size / 2, size, size); ctx.restore();
    for (const part of task.parts) if (part.rect) drawGlyph(part, 'custom', p, false);
  }

  function drawLabel(text, x, y, color = palette.accent, size = 7) {
    ctx.save(); ctx.font = `500 ${size}px ${cssVar('--mono', 'monospace')}`;
    ctx.fillStyle = 'rgba(17,17,15,.94)';
    const w = ctx.measureText(text).width + 10;
    ctx.fillRect(x - 4, y - 8, w, 13);
    ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x + 1, y + 1); ctx.restore();
  }

  function drawWorker(worker, t) {
    const departure = finishing ? clamp((t - finishStartedAt - (worker.exitDelay || 0)) / 1120) : 0;
    const departureEase = easeOut(departure);
    const visibility = finishing ? 1 - departureEase * .16 : 1;
    if (visibility <= .008) return;
    const sx = worker.x - scrollX;
    const sy = worker.y - scrollY;
    if (sx < -80 || sx > vw + 80 || sy < -80 || sy > vh + 80) return;
    // Agents are crisp luminous points, not diffuse glow clouds or pointer silhouettes.
    const activePulse = worker.task ? (.78 + Math.sin(t * .012 + worker.orbitPhase) * .10) : (.55 + Math.sin(t * .006 + worker.orbitPhase) * .08);
    ctx.save();
    ctx.globalAlpha = (.72 + activePulse * .22) * visibility;
    ctx.fillStyle = worker.color;
    ctx.beginPath(); ctx.arc(sx, sy, worker.task ? 2.05 : 1.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8ea'; ctx.globalAlpha = (.54 + activePulse * .30) * visibility;
    ctx.beginPath(); ctx.arc(sx, sy, worker.task ? .82 : .62, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (worker.task) {
      const pulse = (t - (worker.workStarted || t)) % 620 / 620;
      ctx.save(); ctx.strokeStyle = worker.color; ctx.globalAlpha = (1 - pulse) * .38;
      ctx.lineWidth = .9; ctx.beginPath(); ctx.arc(sx, sy, 5 + pulse * 13, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      if (config.showAgentLabels === true) {
        const tag = `${(worker.activeRole || worker.role).toUpperCase()} / ${String(worker.id + 1).padStart(2, '0')}`;
        drawLabel(tag, clamp(sx + 9, 24, vw - 110), clamp(sy - 10, 35, vh - 12), worker.color, 5.7);
      }
    }
  }

  function drawGuides(t = now()) {
    let activeTask = null, activeWorker = null, activeStartedAt = Infinity;
    let snappedTask = null, latestSnapAt = 0;
    for (const task of recentGuideTasks) {
      const worker = task.worker;
      const measuring = task.state === 'active' && worker
        && ['measuring', 'aligning', 'resizing', 'aligning-duplicate', 'committing-copy'].includes(worker.editStage);
      if (measuring && task.docRect) {
        const startedAt = task.guide?.startedAt || worker.editStageAt || t;
        if (startedAt < activeStartedAt) {
          activeTask = task;
          activeWorker = worker;
          activeStartedAt = startedAt;
        }
        continue;
      }
      const snapAt = task.state === 'done' ? (task.guide?.snappedAt || 0) : 0;
      if (snapAt > latestSnapAt && t - snapAt >= 0 && t - snapAt < 700 && task.docRect) {
        snappedTask = task;
        latestSnapAt = snapAt;
      } else if (task.state !== 'active' && task.state !== 'done') {
        recentGuideTasks.delete(task);
      } else if (task.state === 'done' && (!snapAt || t - snapAt >= 700)) {
        recentGuideTasks.delete(task);
      }
    }

    const measuring = !!activeTask;
    const task = activeTask || snappedTask;
    if (activeTask) rulerLastNeedAt = t;
    else if (snappedTask) rulerLastNeedAt = Math.max(rulerLastNeedAt, latestSnapAt);
    const wantsRulers = !!activeTask || (rulerLastNeedAt > 0 && t - rulerLastNeedAt < 700);
    const delta = rulerLastUpdateAt ? clamp(t - rulerLastUpdateAt, 0, 64) : 16.67;
    rulerLastUpdateAt = t;
    const target = wantsRulers ? 1 : 0;
    const smoothing = 1 - Math.exp(-delta / (target ? 78 : 112));
    rulerProgress += (target - rulerProgress) * smoothing;
    if (Math.abs(target - rulerProgress) < .002) rulerProgress = target;
    rulerVisible = rulerProgress > .015;
    rulerGeometry = null;
    if (!rulerVisible) {
      rulerProgress = 0;
      return;
    }

    const p = easeOut(rulerProgress);
    const horizontalHeight = smallViewport ? 20 : 23;
    const verticalWidth = smallViewport ? 20 : 23;
    // Both scales slide out from beyond the viewport edge and slide fully back
    // beyond it after the 700 ms no-demand interval. They never cross the page.
    const horizontalY = -horizontalHeight * (1 - p);
    const verticalX = -verticalWidth * (1 - p);
    const horizontal = { x: 0, y: horizontalY, width: vw, height: horizontalHeight };
    const vertical = { x: verticalX, y: 0, width: verticalWidth, height: vh };
    const anchor = task?.rulerAnchor;
    const targetPoint = anchor ? {
      x: clamp(anchor.x - scrollX, 0, vw),
      y: clamp(anchor.y - scrollY, 0, vh)
    } : null;

    rulerGeometry = {
      horizontal: { ...horizontal },
      vertical: { ...vertical },
      target: targetPoint || { x: vw * .5, y: vh * .5 },
      anchor: { x: 0, y: 0 },
      projectionSegments: 0,
      fullViewportEdges: true
    };

    ctx.save();
    ctx.globalAlpha = .97 * p;
    ctx.fillStyle = RULER_PALETTE.panel;
    ctx.fillRect(horizontal.x, horizontal.y, horizontal.width, horizontal.height);
    ctx.fillRect(vertical.x, vertical.y, vertical.width, vertical.height);
    ctx.fillRect(vertical.x, horizontal.y, verticalWidth, horizontalHeight);
    ctx.strokeStyle = RULER_PALETTE.edge;
    ctx.lineWidth = .75;
    ctx.beginPath();
    ctx.moveTo(0, horizontal.y + horizontalHeight - .5);
    ctx.lineTo(vw, horizontal.y + horizontalHeight - .5);
    ctx.moveTo(vertical.x + verticalWidth - .5, 0);
    ctx.lineTo(vertical.x + verticalWidth - .5, vh);
    ctx.stroke();

    const majorStep = vw < 520 ? 50 : vw < 1000 ? 100 : 200;
    const minorStep = majorStep / 5;
    const firstX = Math.floor(scrollX / minorStep) * minorStep;
    ctx.font = `500 ${smallViewport ? 6 : 6.4}px ${cssVar('--mono', 'monospace')}`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = RULER_PALETTE.text;
    for (let worldX = firstX; worldX <= scrollX + vw; worldX += minorStep) {
      const x = worldX - scrollX;
      if (x < 0 || x > vw) continue;
      const major = Math.round(worldX / majorStep) * majorStep === worldX;
      const medium = !major && Math.round(worldX / (minorStep * 2)) * (minorStep * 2) === worldX;
      const tick = major ? 7 : medium ? 4.5 : 2.5;
      ctx.strokeStyle = major ? RULER_PALETTE.majorTick : RULER_PALETTE.minorTick;
      ctx.beginPath(); ctx.moveTo(x, horizontal.y + horizontalHeight);
      ctx.lineTo(x, horizontal.y + horizontalHeight - tick * p); ctx.stroke();
      if (major && x > verticalWidth + 3 && x < vw - 24) ctx.fillText(String(worldX), x + 2, horizontal.y + 2);
    }

    const firstY = Math.floor(scrollY / minorStep) * minorStep;
    for (let worldY = firstY; worldY <= scrollY + vh; worldY += minorStep) {
      const y = worldY - scrollY;
      if (y < 0 || y > vh) continue;
      const major = Math.round(worldY / majorStep) * majorStep === worldY;
      const medium = !major && Math.round(worldY / (minorStep * 2)) * (minorStep * 2) === worldY;
      const tick = major ? 7 : medium ? 4.5 : 2.5;
      ctx.strokeStyle = major ? RULER_PALETTE.majorTick : RULER_PALETTE.minorTick;
      ctx.beginPath(); ctx.moveTo(vertical.x + verticalWidth, y);
      ctx.lineTo(vertical.x + verticalWidth - tick * p, y); ctx.stroke();
      if (major && y > horizontalHeight + 8 && y < vh - 18) {
        ctx.save();
        ctx.translate(vertical.x + 5, y + 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(String(worldY), 0, 0);
        ctx.restore();
      }
    }

    // Compact index notches touch only the edge scales; the page itself is not
    // cut by long projection lines. The actual source element remains the target.
    if (targetPoint) {
      const notchX = clamp(targetPoint.x, 0, vw);
      const notchY = clamp(targetPoint.y, 0, vh);
      ctx.strokeStyle = RULER_PALETTE.marker;
      ctx.lineWidth = 1;
      ctx.globalAlpha = .94 * p;
      ctx.beginPath();
      ctx.moveTo(notchX, horizontal.y + horizontalHeight);
      ctx.lineTo(notchX, horizontal.y + horizontalHeight - 6 * p);
      ctx.moveTo(vertical.x + verticalWidth, notchY);
      ctx.lineTo(vertical.x + verticalWidth - 6 * p, notchY);
      ctx.stroke();
      ctx.strokeStyle = RULER_PALETTE.marker;
      ctx.beginPath();
      ctx.moveTo(notchX - 4, notchY); ctx.lineTo(notchX + 4, notchY);
      ctx.moveTo(notchX, notchY - 4); ctx.lineTo(notchX, notchY + 4);
      ctx.stroke();
      ctx.fillStyle = RULER_PALETTE.markerFill;
      ctx.beginPath(); ctx.arc(notchX, notchY, 1.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawHud() {
    if (config.showHud === false) return;
    ctx.save();
    ctx.fillStyle = 'rgba(17,17,15,.97)'; ctx.fillRect(0, 0, vw, 30);
    ctx.strokeStyle = 'rgba(182,165,138,.42)'; ctx.beginPath(); ctx.moveTo(0, 29.5); ctx.lineTo(vw, 29.5); ctx.stroke();
    // Tiny tool glyphs: select, frame, type, pen, media. Decorative only.
    const icons = ['select','frame','type','pen','media'];
    let ix = 208;
    for (const name of icons) {
      ctx.save(); ctx.strokeStyle = name === 'type' ? palette.accent : 'rgba(182,165,138,.48)';
      ctx.lineWidth = .8;
      if (name === 'frame') ctx.strokeRect(ix, 10, 10, 8);
      else if (name === 'type') { ctx.beginPath(); ctx.moveTo(ix, 10); ctx.lineTo(ix + 10, 10); ctx.moveTo(ix + 5, 10); ctx.lineTo(ix + 5, 20); ctx.stroke(); }
      else if (name === 'pen') { ctx.beginPath(); ctx.moveTo(ix, 18); ctx.lineTo(ix + 5, 10); ctx.lineTo(ix + 10, 18); ctx.stroke(); }
      else if (name === 'media') ctx.strokeRect(ix + 1, 10, 8, 9);
      else { ctx.beginPath(); ctx.moveTo(ix + 1, 10); ctx.lineTo(ix + 8, 10); ctx.lineTo(ix + 8, 17); ctx.stroke(); }
      ctx.restore(); ix += 18;
    }
    ctx.restore();
    drawLabel('EVERISTENOIR  /  COMPOSITION STUDIO', 9, 17, palette.ink, 6.4);
    const total = tasks.length || 1;
    const pct = round(completed / total * 100);
    const status = activeCount ? `${activeCount} WORKING` : availableQueue.length ? 'TASK QUEUE' : 'IDLE / FIELD ACTIVE';
    drawLabel(`${status}  ·  ${pct}%  ·  ${workers.length} AGENTS`, Math.max(28, vw - 200), 17, palette.accent, 6.1);
  }

  function drawInspector(t) {
    if (config.showInspector === false) return;
    const active = workers.find((worker) => worker.task)?.task || null;
    const candidate = active || visiblePaintTasks.find((task) => task.state === 'pending') || null;
    const width = Math.min(192, Math.max(152, vw * .34));
    const height = 88;
    const x = vw - width - 14;
    const y = vh - height - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(17,17,15,.88)'; ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = 'rgba(182,165,138,.42)'; ctx.lineWidth = .7; ctx.strokeRect(x + .5, y + .5, width - 1, height - 1);
    ctx.fillStyle = palette.accent; ctx.font = `500 6px ${cssVar('--mono','monospace')}`; ctx.textBaseline = 'top';
    ctx.fillText('INSPECTOR  /  COMPOSITION', x + 9, y + 8);
    ctx.strokeStyle = 'rgba(182,165,138,.2)'; ctx.beginPath(); ctx.moveTo(x + 8, y + 20); ctx.lineTo(x + width - 8, y + 20); ctx.stroke();
    const kind = candidate ? ({ frame: 'FRAME TOOL', line: 'PEN TOOL', control: 'POP TOOL', media: 'MEDIA TOOL', shape: 'VECTOR TOOL', text: candidate.textMode === 'words' ? 'TEXT / WORDS' : 'TEXT / TYPE' }[candidate.kind] || 'ALIGN TOOL') : 'ALIGNMENT / IDLE';
    ctx.fillStyle = palette.ink; ctx.font = `500 7px ${cssVar('--mono','monospace')}`; ctx.fillText(kind, x + 9, y + 29);
    if (candidate?.docRect) {
      const r = candidate.docRect;
      ctx.fillStyle = palette.muted; ctx.font = `400 6px ${cssVar('--mono','monospace')}`;
      ctx.fillText(`X ${round(r.x)}  Y ${round(r.y)}`, x + 9, y + 43);
      ctx.fillText(`W ${round(r.w)}  H ${round(r.h)}`, x + 9, y + 56);
      if (candidate.kind === 'text' && candidate.parts[0]) {
        ctx.textAlign = 'right'; ctx.fillStyle = palette.accent;
        ctx.fillText(candidate.parts[0].style.family.split(',')[0].replace(/['"]/g,''), x + width - 9, y + 56);
      }
    } else {
      ctx.fillStyle = palette.muted; ctx.font = `400 6px ${cssVar('--mono','monospace')}`;
      ctx.fillText(`${workers.length} AGENTS  /  ${tasks.length} LAYERS`, x + 9, y + 45);
      ctx.fillText('VECTOR FIELD ACTIVE  /  IDLE MOTION', x + 9, y + 58);
      ctx.fillText('SNAP 8 PX  ·  GRID 12 COL', x + 9, y + 70);
    }
    ctx.restore();
  }

  function updateWebKitGlyphSelection(task, mirror, renderTime = now()) {
    if (!USE_WEBKIT_GLYPH_FALLBACK || !task || !mirror?.selectionLayer) return 0;
    const visibleCount = clamp(task.sourceVisibleCount || 0, 0, task.parts?.length || 0);
    const selections = [];
    if (task.selectionFlashUntil && renderTime <= task.selectionFlashUntil) {
      selections.push({ start: 0, end: visibleCount, color: 'rgba(91,132,170,.82)' });
    }
    const formatRun = (task.formatRuns || []).find((run) => run.selected && !run.applied);
    if (formatRun) selections.push({ start: formatRun.startIndex, end: formatRun.endIndex, color: 'rgba(91,132,170,.82)' });
    const colorReview = task.colorReview;
    if (colorReview?.active && colorReview.stage === 'selecting-text') {
      selections.push({ start: colorReview.startIndex, end: colorReview.endIndex, color: 'rgba(70,112,151,.72)' });
    }
    const items = [];
    for (const selection of selections) {
      const start = clamp(Math.floor(selection.start), 0, visibleCount);
      const end = clamp(Math.ceil(selection.end), start, visibleCount);
      for (let index = start; index < end; index++) {
        const entry = mirror.glyphEntryByIndex.get(index);
        if (!entry?.el?.isConnected || entry.el.style.visibility === 'hidden') continue;
        const anchor = sourceAnchorRect(task, mirror, index);
        if (!anchor || anchor.w <= .05 || anchor.h <= .05) continue;
        items.push({ index, x: anchor.x, y: anchor.y, w: anchor.w, h: anchor.h, color: selection.color });
      }
    }
    // Convert the source glyph Range boxes into a small number of continuous
    // line rectangles. Painting one block per character creates seams and
    // uneven highlight heights in WebKit, especially around ligatures/spaces.
    items.sort((a, b) => a.y - b.y || a.x - b.x || a.index - b.index);
    const rows = [];
    for (const item of items) {
      const center = item.y + item.h * .5;
      const tolerance = Math.max(2, item.h * .24);
      let row = rows.find((candidate) => Math.abs(candidate.center - center) <= Math.max(tolerance, candidate.tolerance));
      if (!row) {
        row = { center, tolerance, boxes: [] };
        rows.push(row);
      }
      row.boxes.push(item);
      row.center = (row.center * (row.boxes.length - 1) + center) / row.boxes.length;
      row.tolerance = Math.max(row.tolerance, tolerance);
    }
    const rects = [];
    for (const row of rows) {
      row.boxes.sort((a, b) => a.x - b.x || a.index - b.index);
      let merged = null;
      for (const box of row.boxes) {
        const top = box.y + box.h * .07;
        const bottom = box.y + box.h * .93;
        const gap = Math.max(2.5, box.h * .28);
        if (merged && box.x <= merged.right + gap && box.color === merged.color) {
          merged.right = Math.max(merged.right, box.x + box.w);
          merged.top = Math.min(merged.top, top);
          merged.bottom = Math.max(merged.bottom, bottom);
        } else {
          if (merged) rects.push(merged);
          merged = { left: box.x, right: box.x + box.w, top, bottom, color: box.color };
        }
      }
      if (merged) rects.push(merged);
    }
    const signature = rects.map((r) => [r.left,r.top,r.right,r.bottom,r.color].map((v) =>
      typeof v === 'number' ? v.toFixed(2) : v).join(',')).join('|');
    if (signature !== mirror.selectionRectSignature) {
      mirror.selectionRectSignature = signature;
      for (let i = 0; i < rects.length; i++) {
        let node = mirror.selectionRectNodes[i];
        if (!node) {
          node = document.createElement('span');
          node.className = 'noir-typing-selection-rect';
          node.setAttribute('aria-hidden', 'true');
          mirror.selectionLayer.append(node);
          mirror.selectionRectNodes[i] = node;
        }
        const rect = rects[i];
        Object.assign(node.style, {
          left: `${rect.left}px`, top: `${rect.top}px`,
          width: `${Math.max(0, rect.right - rect.left)}px`,
          height: `${Math.max(1, rect.bottom - rect.top)}px`,
          backgroundColor: rect.color, visibility: 'visible'
        });
      }
      for (let i = rects.length; i < mirror.selectionRectNodes.length; i++) {
        mirror.selectionRectNodes[i].style.visibility = 'hidden';
      }
    }
    task.sourceFormatSelectionPaintCount = rects.length;
    return rects.length;
  }

  function drawSourceDomTextSelection(task) {
    if (!USE_WEBKIT_GLYPH_FALLBACK || !task || task.kind !== 'text') return 0;
    const mirror = task.typingMirror;
    if (!mirror) { task.sourceFormatSelectionPaintCount = 0; return 0; }
    // Selection is an independent, merged DOM layer under the source-anchored
    // glyphs. It follows exactly the same wrapper transform, unlike canvas
    // rectangles which can lag a scroll/compositor frame in Safari.
    const count = updateWebKitGlyphSelection(task, mirror, now());
    sourceFormatSelectionPaintCount += count;
    return count;
  }

  function drawSourceDomTaskMark(task) {
    if (!task || task.state !== 'active' || task.kind === 'text') return;
    const r = worldToScreen(task.docRect);
    if (!inside(r)) return;
    const p = easeOut(clamp(task.progress));
    const color = palette.accent;
    ctx.save();
    ctx.strokeStyle = color; ctx.fillStyle = '#fffaf0'; ctx.lineWidth = .72;
    ctx.globalAlpha = .58;
    if (task.kind === 'line') {
      const horizontal = r.w >= r.h;
      const start = horizontal ? { x:r.x, y:r.y+r.h*.5 } : { x:r.x+r.w*.5, y:r.y };
      const tip = horizontal ? { x:r.x+r.w*p, y:start.y } : { x:start.x, y:r.y+r.h*p };
      ctx.beginPath(); ctx.arc(start.x,start.y,1.9,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(tip.x,tip.y,2.6,0,Math.PI*2); ctx.stroke();
    } else {
      const vertical = task.kind === 'media' && ['t','b'].includes(task.mediaDirection || 't');
      const reverse = task.kind === 'media' && ['r','b'].includes(task.mediaDirection || 't');
      if (vertical) {
        const edge = reverse ? r.y + r.h * (1-p) : r.y + r.h * p;
        ctx.beginPath(); ctx.moveTo(r.x+3,edge); ctx.lineTo(r.x+r.w-3,edge); ctx.stroke();
        drawCorner(r.x+r.w*.5,edge,1.8);
      } else {
        const edge = reverse ? r.x + r.w * (1-p) : r.x + r.w*p;
        ctx.beginPath(); ctx.moveTo(edge,r.y+3); ctx.lineTo(edge,r.y+r.h-3); ctx.stroke();
        drawCorner(edge,r.y+r.h*.5,1.8);
      }
      if (task.kind === 'frame' || task.kind === 'shape') {
        drawCorner(r.x,r.y,1.6); drawCorner(r.x+r.w,r.y+r.h,1.6);
      }
      if (task.kind === 'control') {
        ctx.beginPath(); ctx.arc(r.x+r.w*.5,r.y+r.h*.5,3.2,0,Math.PI*2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSourceDomDuplicateTransfer(task, t) {
    const master = task?.groupMaster;
    if (!task || task.kind !== 'frame' || !master?.docRect || !task.docRect || task.copyEnabled === false) return false;
    const p = clamp(task.progress || 0);
    const source = worldToScreen(master.docRect);
    const target = worldToScreen(task.docRect);
    if (!inside(source) && !inside(target)) return false;

    const stage = task.worker?.editStage || (p < .16 ? 'selecting-master'
      : p < .82 ? 'duplicate-drag' : p < .965 ? 'aligning-duplicate' : 'committing-copy');
    task.copyToolStage = stage;
    task.copyToolProgress = Number(p.toFixed(3));

    const dragProgress = easeOut(clamp((p - .16) / .66));
    const ghost = {
      x: lerp(source.x, target.x, dragProgress),
      y: lerp(source.y, target.y, dragProgress),
      w: lerp(source.w, target.w, dragProgress),
      h: lerp(source.h, target.h, dragProgress)
    };
    const sx = source.x + source.w * .5;
    const sy = source.y + source.h * .5;
    const tx = target.x + target.w * .5;
    const ty = target.y + target.h * .5;
    const bend = Math.max(-74, Math.min(74, (tx - sx) * .12));
    const control = { x: (sx + tx) * .5 + bend, y: Math.min(sy, ty) - Math.min(54, Math.abs(ty - sy) * .10 + 18) };
    const routePoint = (u) => {
      const v = 1 - u;
      return { x: v*v*sx + 2*v*u*control.x + u*u*tx, y: v*v*sy + 2*v*u*control.y + u*u*ty };
    };

    ctx.save();
    ctx.lineWidth = .85;
    ctx.strokeStyle = palette.selection || '#a9c3d1';
    ctx.fillStyle = '#f4f0e7';

    if (stage === 'selecting-master') {
      if (inside(source)) {
        ctx.globalAlpha = .84;
        ctx.setLineDash([3, 2]);
        roundRectPath(source.x - 3, source.y - 3, source.w + 6, source.h + 6, 3);
        ctx.stroke();
        ctx.setLineDash([]);
        [[source.x,source.y],[source.x+source.w,source.y],[source.x+source.w,source.y+source.h],[source.x,source.y+source.h]].forEach(([x,y]) => drawCorner(x,y,2.1));
        drawLabel('SELECT MASTER', clamp(source.x + 5, 12, vw - 112), clamp(source.y - 10, 30, vh - 12), '#b9d2de', 6);
      }
    } else if (stage === 'duplicate-drag') {
      // The path and empty wireframe are editor tool marks only. No text,
      // backgrounds, media or other page pixels are copied into the canvas.
      ctx.globalAlpha = .28;
      ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(control.x, control.y, tx, ty); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = .78;
      roundRectPath(ghost.x, ghost.y, Math.max(2,ghost.w), Math.max(2,ghost.h), 3); ctx.stroke();
      const point = routePoint(dragProgress);
      ctx.beginPath(); ctx.arc(point.x, point.y, 3.1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(point.x - 5, point.y); ctx.lineTo(point.x + 5, point.y);
      ctx.moveTo(point.x, point.y - 5); ctx.lineTo(point.x, point.y + 5); ctx.stroke();
      drawLabel('COPY  /  DRAG', clamp(point.x + 8, 12, vw - 104), clamp(point.y - 10, 30, vh - 12), '#b9d2de', 6);
    } else if (stage === 'aligning-duplicate') {
      const alpha = .72 + Math.sin(t * .018) * .08;
      ctx.globalAlpha = alpha;
      ctx.setLineDash([4, 3]);
      roundRectPath(target.x - 2, target.y - 2, target.w + 4, target.h + 4, 3); ctx.stroke();
      ctx.setLineDash([]);
      const cx = target.x + target.w * .5, cy = target.y + target.h * .5;
      ctx.beginPath(); ctx.moveTo(cx - 9, cy); ctx.lineTo(cx + 9, cy); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy + 9); ctx.stroke();
      drawCorner(target.x,target.y,1.8); drawCorner(target.x+target.w,target.y+target.h,1.8);
      drawLabel('ALIGN COPY', clamp(target.x + 5, 12, vw - 90), clamp(target.y - 10, 30, vh - 12), '#b9d2de', 6);
    } else if (stage === 'committing-copy') {
      const local = clamp((p - .965) / .035);
      const radius = 4 + easeOut(local) * 9;
      ctx.globalAlpha = 1 - smooth(local);
      ctx.beginPath(); ctx.arc(tx, ty, radius, 0, Math.PI * 2); ctx.stroke();
      drawLabel('PASTE  /  COMMIT', clamp(target.x + 5, 12, vw - 112), clamp(target.y - 10, 30, vh - 12), '#b9d2de', 5.8);
    }
    ctx.restore();
    copyToolPaintCount++;
    return true;
  }

  function renderBlueprint(t, options = {}) {
    if (SOURCE_DOM_MODE) {
      ctx.clearRect(0, 0, vw, vh);
      sourceFormatSelectionPaintCount = 0;
      if (options.guides !== false && config.showGuides !== false) drawGuides(t);
      else { rulerVisible = false; rulerProgress = 0; rulerGeometry = null; }

      // The canvas does not paint a single page-content primitive in this
      // mode. It advances the original elements' clip paths and source Text
      // Ranges, then paints only the swarm, rulers and temporary tool marks.
      for (const task of visiblePaintTasks) {
        if (task.state !== 'active') continue;
        if (task.kind === 'text') {
          drawText(task, t, true);
          drawSourceDomTextSelection(task);
        }
        else if (task.kind === 'frame' && task.groupMaster && task.copyEnabled !== false) {
          // Keep the original target masked while the empty copy-tool frame is
          // transferred. Once it reaches the measured slot, reveal that same
          // original element in place; no DOM clone or content snapshot exists.
          const nativeReveal = clamp((task.progress - .82) / .18);
          updateSourceElementReveal(task, nativeReveal);
          drawSourceDomDuplicateTransfer(task, t);
        } else {
          updateSourceElementReveal(task, task.progress);
          drawSourceDomTaskMark(task);
        }
      }
      if (options.drawSparks !== false) drawFinishSparks(t);
      if (options.drawWorkers !== false) {
        for (const worker of workers) drawWorker(worker, t);
        if (!options.staticOnly) drawEditorActions(t);
      }
      return;
    }

    const liveOverlay = incrementalBuildMode && livePageExposed;
    if (options.background !== false && !liveOverlay) {
      ctx.fillStyle = palette.paper;
      ctx.fillRect(0, 0, vw, vh);
    } else if (options.clear || liveOverlay) ctx.clearRect(0, 0, vw, vh);

    const finishProgress = finishing ? clamp((t - finishStartedAt) / finishDuration) : 0;
    const studioAlpha = finishing ? 1 - smooth(finishProgress / .64) : 1;
    if (options.guides !== false && config.showGuides !== false) {
      ctx.save(); ctx.globalAlpha *= studioAlpha; drawGuides(t); ctx.restore();
    } else { rulerVisible = false; rulerProgress = 0; rulerGeometry = null; }
    for (const task of visiblePaintTasks) {
      if (liveOverlay ? task.state !== 'active' : (task.state !== 'done' && task.state !== 'active')) continue;
      ctx.save();
      if (task.clipRect) {
        const clip = worldToScreen(task.clipRect);
        ctx.beginPath(); ctx.rect(clip.x, clip.y, clip.w, clip.h); ctx.clip();
      }
      legacyCanvasContentPaintCount++;
      if (task.kind === 'frame') drawFrame(task);
      else if (task.kind === 'line') drawLine(task);
      else if (task.kind === 'control') drawControl(task);
      else if (task.kind === 'media') drawMedia(task);
      else if (task.kind === 'shape') drawShape(task);
      else if (task.kind === 'text') drawText(task, t);
      ctx.restore();
    }
    if (options.drawSparks !== false) drawFinishSparks(t);
    if (options.drawWorkers !== false) {
      for (const worker of workers) drawWorker(worker, t);
      if (!options.staticOnly) drawEditorActions(t);
    }
    if (options.chrome !== false && !liveOverlay) {
      ctx.save(); ctx.globalAlpha *= studioAlpha;
      drawHud();
      drawInspector(t);
      ctx.restore();
    }
    if (liveOverlay && options.chrome !== false) drawLiveEditStatus();
  }

  function captureFinishSnapshot(t) {
    if (SOURCE_DOM_MODE || incrementalBuildMode || !finishSnapshotCanvas || !finishSnapshotCtx || !canvas) return false;
    finishSnapshotCanvas.width = canvas.width;
    finishSnapshotCanvas.height = canvas.height;
    finishSnapshotCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    finishSnapshotCtx.clearRect(0, 0, vw, vh);
    const liveContext = ctx;
    ctx = finishSnapshotCtx;
    try {
      // Completed geometry, rulers and inspector are rasterized once. The
      // settling loop then composites this immutable frame and only animates
      // workers, cursors and sparks, instead of rebuilding thousands of paths.
      renderBlueprint(t, { drawWorkers: false, drawSparks: false, drawActions: false, staticOnly: true });
      finishSnapshotValid = true;
      return true;
    } catch (error) {
      finishSnapshotValid = false;
      console.warn('[everisteNoir] finish snapshot skipped:', error);
      return false;
    } finally {
      ctx = liveContext;
    }
  }

  function drawLiveEditStatus() {
    if (config.showLiveStatus === false) return;
    ctx.save();
    const label = `${activeCount} AGENT${activeCount === 1 ? '' : 'S'}  /  LIVE EDIT`;
    const width = Math.max(108, label.length * 4.15 + 16);
    const x = vw - width - 14, y = 14;
    ctx.fillStyle = 'rgba(17,17,15,.82)';
    roundRectPath(x, y, width, 22, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(155,145,207,.55)'; ctx.lineWidth = .7;
    roundRectPath(x + .5, y + .5, width - 1, 21, 4); ctx.stroke();
    ctx.fillStyle = palette.selection;
    ctx.font = `500 6px ${cssVar('--mono', 'monospace')}`;
    ctx.textBaseline = 'middle'; ctx.fillText(label, x + 8, y + 11);
    ctx.restore();
  }

  function drawTeamCoordination(activeWorkers, t) {
    const groups = teamCoordinationGroups;
    for (const members of groups.values()) members.length = 0;
    for (const worker of activeWorkers) {
      const id = worker.task?.supervisorId;
      if (id == null) continue;
      let members = groups.get(id);
      if (!members) { members = []; groups.set(id, members); }
      members.push(worker);
    }
    for (const [supervisorId, members] of groups) {
      if (members.length < 2) continue;
      members.sort((a, b) => a.id - b.id);
      const leader = members[0];
      const leaderTask = leader.task;
      const leaderRect = worldToScreen(leaderTask.docRect);
      const a = { x: leaderRect.x + leaderRect.w * .5, y: leaderRect.y + leaderRect.h * .5 };
      for (let i = 1; i < Math.min(members.length, 3); i++) {
        const partner = members[i];
        const partnerRect = worldToScreen(partner.task.docRect);
        const b = { x: partnerRect.x + partnerRect.w * .5, y: partnerRect.y + partnerRect.h * .5 };
        if (!inside({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) || 1, h: Math.abs(a.y - b.y) || 1 })) continue;
        const mx = (a.x + b.x) * .5, my = (a.y + b.y) * .5;
        const bend = Math.min(22, Math.hypot(a.x - b.x, a.y - b.y) * .08);
        ctx.save();
        ctx.strokeStyle = palette.guide; ctx.globalAlpha = .14; ctx.lineWidth = .75;
        ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my - bend, b.x, b.y); ctx.stroke();
        ctx.setLineDash([]);
        const phase = (t * .00022 + leader.id * .17 + partner.id * .11) % 1;
        const u = 1 - phase;
        const px = u * u * a.x + 2 * u * phase * mx + phase * phase * b.x;
        const py = u * u * a.y + 2 * u * phase * (my - bend) + phase * phase * b.y;
        ctx.fillStyle = palette.guide; ctx.globalAlpha = .48;
        ctx.beginPath(); ctx.arc(px, py, 1.45, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (config.showTaskLabels === true && i === 1 && Math.hypot(a.x - b.x, a.y - b.y) > 70) {
          drawLabel(`CO-EDIT  /  R${supervisorId}`, clamp(mx - 35, 24, vw - 120), clamp(my - bend - 7, 34, vh - 12), palette.guide, 5.1);
        }
      }
    }
  }

  function editorSelectionRect(task) {
    if (task.kind === 'text' && task.colorReview?.active && task.colorReview.selected) {
      return worldToScreen(textTargetDocumentRect(task, task.colorReview));
    }
    // Text selection chrome uses the measured source box. Reading a live DOMRect
    // here ran in every animation frame and forced synchronous layout.
    return worldToScreen(task.docRect);
  }

  function colorPaletteLayout(task) {
    const review = task?.colorReview;
    if (!review?.options?.length) return null;
    const width = 156, height = 48;
    const rect = worldToScreen(textTargetDocumentRect(task, review));
    let x = clamp(rect.x + rect.w * .5 - width * .5, 22, Math.max(22, vw - width - 22));
    let y = rect.y > 72 ? rect.y - height - 12 : rect.y + rect.h + 12;
    y = clamp(y, 60, Math.max(60, vh - height - 22));
    const swatches = review.options.map((option, index) => ({
      x: x + 19 + index * 29,
      y: y + 34,
      color: option.color,
      index
    }));
    return { x, y, width, height, swatches };
  }

  function drawTextColorPalette(task, worker, t) {
    const review = task.colorReview;
    if (!review?.active || !review.options?.length) return;
    const layout = colorPaletteLayout(task);
    if (!layout) return;
    const { x, y, width, height, swatches } = layout;
    const q = review.progress || 0;
    const appear = easeOut(clamp(q / .18));
    const pulse = .5 + .5 * Math.sin(t * .006);
    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.fillStyle = 'rgba(19,18,16,.96)';
    ctx.strokeStyle = 'rgba(190,179,156,.52)'; ctx.lineWidth = .75;
    roundRectPath(x, y, width, height, 5); ctx.fill(); ctx.stroke();
    ctx.font = `500 5.8px ${cssVar('--mono', 'monospace')}`;
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#bcb6aa';
    const targetName = String(review.targetText || '').trim().slice(0, 18).toUpperCase();
    const title = review.stage === 'selecting-text' ? `SELECT  /  ${targetName}`
      : review.stage === 'opening-palette' ? `PALETTE  /  ${targetName}`
      : review.stage === 'previewing-color' ? 'TRYING COLORS'
      : review.stage === 'applying-color' ? 'APPLY COLOR'
      : 'COLOR CHECKED';
    ctx.fillText(title, x + 9, y + 12);
    swatches.forEach((swatch, index) => {
      ctx.save();
      const active = index === review.previewIndex;
      const chosen = index === review.bestIndex;
      ctx.globalAlpha = active ? 1 : .86;
      ctx.beginPath(); ctx.arc(swatch.x, swatch.y, active ? 7.2 + pulse * .7 : 6.1, 0, Math.PI * 2);
      ctx.fillStyle = swatch.color; ctx.fill();
      ctx.lineWidth = active ? 1.35 : .65;
      ctx.strokeStyle = active ? '#f4f1e9' : 'rgba(238,234,225,.48)'; ctx.stroke();
      if (chosen && review.stage === 'applying-color' || chosen && review.stage === 'color-committed') {
        ctx.beginPath(); ctx.arc(swatch.x, swatch.y, 9.2, 0, Math.PI * 2);
        ctx.strokeStyle = '#c7b68e'; ctx.lineWidth = .85; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(swatch.x - 2, swatch.y); ctx.lineTo(swatch.x - .4, swatch.y + 1.7);
        ctx.lineTo(swatch.x + 2.8, swatch.y - 2.1); ctx.stroke();
      }
      ctx.restore();
    });
    if (worker) {
      const swatch = swatches[review.previewIndex] || swatches[0];
      const cursorX = worker.x - scrollX + 5, cursorY = worker.y - scrollY + 5;
      ctx.save(); ctx.strokeStyle = 'rgba(198,182,142,.55)'; ctx.lineWidth = .65; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(cursorX, cursorY); ctx.lineTo(swatch.x, swatch.y); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }

  function drawHyperlinkAction(task, worker, t) {
    const targets = task?.hyperlinkTargets || [];
    const start = task?.textLinkStartProgress ?? 1;
    const end = task?.textLinkEndProgress ?? 1;
    if (!targets.length || task.progress < start || task.progress >= end || end <= start) return;
    const overall = clamp((task.progress - start) / (end - start));
    const scaled = overall * targets.length;
    const index = Math.min(targets.length - 1, Math.floor(scaled));
    const local = clamp(scaled - index);
    const target = targets[index];
    const rect = target.rect;
    if (!rect || rect.w <= 0 || rect.h <= 0) return;
    const linkRect = worldToScreen(rect);
    if (!inside(linkRect)) return;

    const select = easeOut(clamp(local / .22));
    ctx.save();
    ctx.globalAlpha = .22 + .78 * easeOut(clamp(local / .12));
    ctx.fillStyle = 'rgba(101,139,166,.24)';
    ctx.fillRect(linkRect.x - 2, linkRect.y - 1, linkRect.w * select + 4, linkRect.h + 2);
    ctx.strokeStyle = 'rgba(141,178,201,.88)'; ctx.lineWidth = .8; ctx.setLineDash([3, 2]);
    ctx.strokeRect(linkRect.x - 2, linkRect.y - 1, linkRect.w + 4, linkRect.h + 2);
    ctx.setLineDash([]);

    const width = Math.min(238, Math.max(160, Math.min(238, target.display.length * 4.1 + 52)));
    const height = 47;
    const x = clamp(linkRect.x + linkRect.w * .5 - width * .5, 16, Math.max(16, vw - width - 16));
    const y = clamp(linkRect.y > 82 ? linkRect.y - height - 12 : linkRect.y + linkRect.h + 12, 42, Math.max(42, vh - height - 16));
    ctx.fillStyle = 'rgba(18,20,21,.97)';
    ctx.strokeStyle = 'rgba(141,178,201,.72)'; ctx.lineWidth = .8;
    roundRectPath(x, y, width, height, 5); ctx.fill(); ctx.stroke();

    const stage = local < .20 ? 'SELECT LINK TEXT'
      : local < .42 ? 'INSERT  /  LINK'
      : local < .76 ? 'PASTE DESTINATION'
      : local < .92 ? 'APPLY HYPERLINK'
      : 'LINK ATTACHED';
    task.linkReview = { targetIndex: index, stage: stage.toLowerCase().replace(/\s+/g, '-'), progress: local, display: target.display, committed: local >= .92 };
    ctx.fillStyle = '#b6d2e2'; ctx.font = `500 6px ${cssVar('--mono','monospace')}`;
    ctx.textBaseline = 'alphabetic'; ctx.fillText(stage, x + 9, y + 12);
    ctx.fillStyle = '#e8e5de'; ctx.font = `400 6.1px ${cssVar('--mono','monospace')}`;
    const address = target.display.length > 34 ? `${target.display.slice(0, 31)}…` : target.display;
    ctx.fillText(address, x + 9, y + 25);
    // Link-action state is communicated by the label and link glyph, not a progress bar.
    // Link glyph: two joined rounded strokes, then an outbound arrow on commit.
    ctx.strokeStyle = '#b6d2e2'; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.arc(x + width - 16, y + 13, 3.3, -.8, 2.35); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + width - 11, y + 13, 3.3, 2.3, 5.45); ctx.stroke();
    if (local > .90) {
      ctx.beginPath(); ctx.moveTo(x + width - 18, y + 21); ctx.lineTo(x + width - 10, y + 21); ctx.lineTo(x + width - 10, y + 17); ctx.stroke();
    }
    if (worker) {
      ctx.strokeStyle = 'rgba(141,178,201,.54)'; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(worker.x - scrollX + 5, worker.y - scrollY + 5);
      ctx.lineTo(x + width - 14, y + height * .5); ctx.stroke();
    }
    ctx.restore();
  }
  function drawTextBaselineGuides(task, bounds, t) {
    if (!task?.parts?.length || bounds.w < 50 || bounds.h < 10) return;
    const lines = [];
    const tolerance = 3.2;
    for (const part of task.parts) {
      const rect = part.rect || part.fallbackRect;
      if (!rect || rect.w <= 0 || rect.h <= 0) continue;
      const centerY = rect.y + rect.h * .78;
      let line = lines.find((item) => Math.abs(item.y - centerY) <= tolerance);
      if (!line) { line = { y: centerY, left: rect.x, right: rect.x + rect.w, height: rect.h }; lines.push(line); }
      else { line.left = Math.min(line.left, rect.x); line.right = Math.max(line.right, rect.x + rect.w); line.height = Math.max(line.height, rect.h); }
    }
    if (!lines.length) return;
    lines.sort((a, b) => a.y - b.y);
    ctx.save(); ctx.globalAlpha *= .28; ctx.strokeStyle = activeThemeName === 'dark' ? '#bba6e7' : '#8c7653';
    ctx.lineWidth = .55; ctx.setLineDash([1.5, 3]); ctx.beginPath();
    for (const line of lines.slice(0, 10)) {
      const left = clamp(line.left - scrollX, 0, vw), right = clamp(line.right - scrollX, 0, vw);
      const y = clamp(line.y - scrollY, 0, vh);
      if (right <= left || y < 0 || y > vh) continue;
      ctx.moveTo(left, y); ctx.lineTo(right, y);
      ctx.moveTo(left, y - 2.5); ctx.lineTo(left, y + 2.5);
      ctx.moveTo(right, y - 2.5); ctx.lineTo(right, y + 2.5);
    }
    ctx.stroke(); ctx.setLineDash([]);
    if (lines.length > 1) {
      const first = clamp(lines[0].y - scrollY, 0, vh);
      const last = clamp(lines[Math.min(lines.length - 1, 9)].y - scrollY, 0, vh);
      const x = clamp(bounds.x - 6, 5, vw - 5);
      ctx.globalAlpha *= .8; ctx.beginPath(); ctx.moveTo(x, first); ctx.lineTo(x, last); ctx.stroke();
    }
    ctx.restore(); baselineGuidePaintCount++;
  }

  function drawCanvasTaskTools(task, worker, t, allowTextToolbar = true) {
    if (config.showCanvasTools === false || !task || !worker) return;
    const r = worldToScreen(task.docRect);
    if (!inside(r) || r.w < 3 || r.h < 3) return;
    const p = clamp(task.progress || 0);
    const phase = worker.editStage || 'working';
    const age = Math.max(0, t - (worker.workStarted || task.startedAt || t));
    const fade = clamp((1 - p) * 1.5 + .16) * easeOut(clamp(age / 110));
    if (fade <= .025) return;

    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.lineWidth = .75;
    ctx.strokeStyle = palette.selection || '#9b91cf';
    ctx.fillStyle = '#fffaf0';

    if (task.kind === 'media') {
      // Crop/fit tool: rule-of-thirds grid, corner grips and an animated crop edge.
      const inset = Math.min(3, Math.max(1, Math.min(r.w, r.h) * .035));
      const left = r.x + inset, top = r.y + inset;
      const width = Math.max(1, r.w - inset * 2), height = Math.max(1, r.h - inset * 2);
      ctx.setLineDash([2, 3]);
      ctx.strokeRect(left, top, width, height);
      ctx.setLineDash([]);
      ctx.globalAlpha *= .62;
      ctx.beginPath();
      ctx.moveTo(left, top); ctx.lineTo(left + width, top + height);
      ctx.moveTo(left + width, top); ctx.lineTo(left, top + height);
      ctx.moveTo(left + width / 3, top); ctx.lineTo(left + width / 3, top + height);
      ctx.moveTo(left + width * 2 / 3, top); ctx.lineTo(left + width * 2 / 3, top + height);
      ctx.moveTo(left, top + height / 3); ctx.lineTo(left + width, top + height / 3);
      ctx.moveTo(left, top + height * 2 / 3); ctx.lineTo(left + width, top + height * 2 / 3);
      ctx.stroke();
      ctx.globalAlpha /= .62;
      const centerX = left + width / 2, centerY = top + height / 2;
      ctx.beginPath(); ctx.arc(centerX, centerY, Math.max(3, Math.min(width, height) * .08), 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(centerX - 5, centerY); ctx.lineTo(centerX + 5, centerY);
      ctx.moveTo(centerX, centerY - 5); ctx.lineTo(centerX, centerY + 5); ctx.stroke();
      const grip = 4.2;
      for (const [x, y] of [[left,top],[left+width,top],[left+width,top+height],[left,top+height]]) {
        ctx.fillRect(x - grip/2, y - grip/2, grip, grip); ctx.strokeRect(x - grip/2, y - grip/2, grip, grip);
      }
      if (r.w > 92) drawLabel(`CROP  /  ${round(r.w)} × ${round(r.h)}`,
        clamp(r.x + 4, 12, vw - 118), clamp(r.y - 10, 32, vh - 12), '#b9d2de', 5.6);
      cropGridPaintCount++;
    } else if (task.kind === 'frame' || task.kind === 'shape' || task.kind === 'control') {
      // Tool chrome follows measured source geometry. Borderless semantic
      // wrappers do not receive a giant invented rectangle: only a few short
      // corner ticks appear unless the source has a real four-sided border.
      const inset = task.kind === 'frame' ? 2.5 : 1.5;
      const x = r.x - inset, y = r.y - inset;
      const w = r.w + inset * 2, h = r.h + inset * 2;
      const hasFrame = task.kind !== 'frame' || hasClosedBorderFrame(task.style?.borders);
      if (hasFrame) {
        ctx.setLineDash([3, 3]); ctx.lineDashOffset = -t * .014;
        roundRectPath(x, y, w, h, 2); ctx.stroke(); ctx.setLineDash([]);
        if (w > 150 && h > 90) {
          ctx.save(); ctx.globalAlpha *= .34; ctx.setLineDash([1.5, 3]); ctx.beginPath();
          for (let grid = 1; grid <= 3; grid++) {
            const gx = x + w * grid / 4, gy = y + h * grid / 4;
            ctx.moveTo(gx, y + 3); ctx.lineTo(gx, y + h - 3);
            ctx.moveTo(x + 3, gy); ctx.lineTo(x + w - 3, gy);
          }
          ctx.stroke(); ctx.setLineDash([]); ctx.restore(); frameGridPaintCount++;
        }
      }
      const handles = hasFrame ? [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
        : [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
      for (let i = 0; i < handles.length; i++) {
        const [hx,hy] = handles[i];
        const pulse = i === Math.floor((t / 175 + worker.id) % 4) ? 1.2 : 1;
        const size = task.kind === 'control' ? 3 : 3.8 * pulse;
        if (hasFrame) {
          ctx.fillRect(hx-size/2, hy-size/2, size, size);
          ctx.strokeRect(hx-size/2, hy-size/2, size, size);
        } else {
          const tick = 4.5;
          ctx.beginPath();
          ctx.moveTo(hx + (i === 0 || i === 3 ? 0 : -tick), hy);
          ctx.lineTo(hx + (i === 0 || i === 3 ? tick : 0), hy);
          ctx.moveTo(hx, hy + (i < 2 ? 0 : -tick));
          ctx.lineTo(hx, hy + (i < 2 ? tick : 0));
          ctx.stroke();
        }
      }
      if (task.kind === 'control') {
        const radius = 5 + (1 - p) * 10;
        ctx.beginPath(); ctx.arc(r.x + r.w/2, r.y + r.h/2, radius, 0, Math.PI*2); ctx.stroke();
        drawLabel(phase === 'committed' ? 'INSERTED' : 'ACTIVATE',
          clamp(r.x + r.w/2 - 24, 12, vw - 66), clamp(r.y - 10, 32, vh - 12), '#b9d2de', 5.4);
      } else if (task.kind === 'shape') {
        // Vector nodes and a central anchor read like a compact pen/path edit.
        const cx = r.x + r.w/2, cy = r.y + r.h/2;
        ctx.globalAlpha *= .8;
        ctx.beginPath(); ctx.moveTo(r.x, cy); ctx.lineTo(cx, r.y); ctx.lineTo(r.x+r.w, cy);
        ctx.lineTo(cx, r.y+r.h); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, 2.1, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        const compassRadius = Math.max(5, Math.min(r.w, r.h) * .43);
        ctx.save(); ctx.globalAlpha *= .42; ctx.setLineDash([1.5, 3]);
        ctx.beginPath(); ctx.arc(cx, cy, compassRadius, -.18, Math.PI * 1.65); ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x + r.w * .25, r.y + r.h * .5, compassRadius * .48, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x + r.w * .75, r.y + r.h * .5, compassRadius * .48, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]); ctx.restore(); constructionArcPaintCount++;
        penToolPaintCount++;
      }
      if (r.w > 120 && r.h > 28 && task.kind !== 'control'
        && (task.kind !== 'frame' || hasClosedBorderFrame(task.style?.borders))) {
        // Dimension brackets stay close to the object rather than projecting
        // full-width lines over unrelated page content.
        const yDim = Math.min(vh - 10, r.y + r.h + 7);
        ctx.globalAlpha *= .62;
        ctx.beginPath(); ctx.moveTo(r.x, yDim); ctx.lineTo(r.x + r.w, yDim);
        ctx.moveTo(r.x, yDim - 3); ctx.lineTo(r.x, yDim + 3);
        ctx.moveTo(r.x + r.w, yDim - 3); ctx.lineTo(r.x + r.w, yDim + 3);
        ctx.stroke();
        drawLabel(`${round(r.w)} × ${round(r.h)} PX`,
          clamp(r.x + r.w/2 - 30, 12, vw - 88), clamp(yDim - 10, 32, vh - 12), palette.guide, 5.4);
        dimensionCalloutPaintCount++;
      }
    } else if (task.kind === 'line') {
      // Pen tool: path, two anchor nodes and short tangent handles.
      const horizontal = r.w >= r.h;
      const start = horizontal ? {x:r.x, y:r.y+r.h*.5} : {x:r.x+r.w*.5, y:r.y};
      const end = horizontal ? {x:r.x+r.w*p, y:start.y} : {x:start.x, y:r.y+r.h*p};
      const bend = Math.min(10, Math.max(3, Math.min(r.w,r.h)*.3));
      const c1 = horizontal ? {x:start.x+r.w*.28, y:start.y-bend} : {x:start.x+bend, y:start.y+r.h*.28};
      const c2 = horizontal ? {x:start.x+r.w*.72, y:end.y+bend} : {x:end.x-bend, y:start.y+r.h*.72};
      ctx.setLineDash([2,3]); ctx.beginPath(); ctx.moveTo(start.x,start.y); ctx.bezierCurveTo(c1.x,c1.y,c2.x,c2.y,end.x,end.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(start.x,start.y); ctx.lineTo(c1.x,c1.y); ctx.moveTo(end.x,end.y); ctx.lineTo(c2.x,c2.y); ctx.stroke();
      for (const point of [start,end]) { ctx.beginPath(); ctx.arc(point.x,point.y,2.5,0,Math.PI*2); ctx.fill(); ctx.stroke(); }
      for (const point of [c1,c2]) { ctx.beginPath(); ctx.arc(point.x,point.y,1.7,0,Math.PI*2); ctx.stroke(); }
      penToolPaintCount++;
    } else if (task.kind === 'text' && allowTextToolbar) {
      // Compact contextual toolbar: the text itself and its caret still come
      // from the source DOM/Range renderer; only tool chrome is drawn here.
      const review = task.linkReview?.stage ? 'LINK / ATTACH'
        : task.colorReview?.active ? 'COLOR / APPLY'
        : task.formatReview?.active ? 'FONT / FORMAT'
        : phase === 'typing' ? 'TEXT / INSERT' : 'TEXT / SELECT';
      const label = 'Aa   B   I   LINK';
      const width = 104, height = 18;
      const x = clamp(r.x, 10, Math.max(10, vw - width - 10));
      const y = clamp(r.y - 24, 34, Math.max(34, vh - height - 8));
      ctx.globalAlpha *= .94;
      ctx.fillStyle = 'rgba(18,20,21,.94)';
      ctx.strokeStyle = 'rgba(155,145,207,.68)';
      roundRectPath(x, y, width, height, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d8d0ee'; ctx.font = `500 5.5px ${cssVar('--mono','monospace')}`;
      ctx.textBaseline = 'middle'; ctx.fillText(review, x + 6, y + 5.5);
      ctx.fillStyle = '#f1eee8'; ctx.font = `500 6.5px ${cssVar('--mono','monospace')}`;
      ctx.fillText(label, x + 6, y + 12.8);
      drawTextBaselineGuides(task, r, t);
      textToolbarPaintCount++;
    }
    ctx.restore();
    canvasToolPaintCount++;
  }

  function drawEditorActions(t) {
    const limit = clamp(Number(config.agentDots ?? config.agentCursors) || 8, 1, MAX_WORKERS);
    const active = editorActiveWorkerScratch;
    active.length = 0;
    for (const worker of workers) {
      if (worker.task && worker.task.state === 'active' && taskInViewport(worker.task)) active.push(worker);
    }
    active.sort((a, b) => (b.task.priority || 0) - (a.task.priority || 0) || a.id - b.id);
    if (active.length > limit) active.length = limit;
    drawTeamCoordination(active, t);
    let textToolbarPainted = false;
    for (const worker of active) {
      const task = worker.task;
      const allowTextToolbar = task.kind !== 'text' || !textToolbarPainted;
      drawCanvasTaskTools(task, worker, t, allowTextToolbar);
      if (task.kind === 'text') textToolbarPainted = true;
      if (task.kind === 'text' && task.hyperlinkTargets?.length) drawHyperlinkAction(task, worker, t);
      const r = editorSelectionRect(task);
      if (inside(r)) drawSelectionChrome(task, worker, r, t);
      if (task.kind === 'text' && task.colorReview?.active) drawTextColorPalette(task, worker, t);
      drawAgentCursor(worker, t);
    }
    for (const worker of workers) {
      const mark = worker.commitMark;
      if (!mark) continue;
      const age = t - mark.at;
      if (age > 520) { worker.commitMark = null; continue; }
      const p = clamp(age / 520), x = mark.x - scrollX, y = mark.y - scrollY;
      if (x < -16 || x > vw + 16 || y < -16 || y > vh + 16) continue;
      ctx.save(); ctx.globalAlpha = 1 - smooth(p); ctx.strokeStyle = mark.color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, 4 + 11 * easeOut(p), 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.lineTo(x, y + 2); ctx.lineTo(x + 4, y - 3); ctx.stroke();
      ctx.restore();
    }
    active.length = 0;
  }

  function drawSelectionChrome(task, worker, r, t) {
    const age = Math.max(0, t - (worker.workStarted || task.startedAt || t));
    const wrapMotion = task.fontWrapMotion;
    const wrapProgress = wrapMotion ? clamp((t - wrapMotion.startedAt) / wrapMotion.duration) : 1;
    if (wrapMotion?.played && wrapProgress >= 1) task.fontWrapMotion = null;
    const motionActive = !!wrapMotion?.played && wrapProgress < 1;
    let frameRect = r;
    if (motionActive) {
      const q = smooth(wrapProgress);
      frameRect = {
        x: lerp(wrapMotion.from.x - scrollX, wrapMotion.to.x - scrollX, q),
        y: lerp(wrapMotion.from.y - scrollY, wrapMotion.to.y - scrollY, q),
        w: lerp(wrapMotion.from.w, wrapMotion.to.w, q),
        h: lerp(wrapMotion.from.h, wrapMotion.to.h, q)
      };
    }
    const approachDistance = worker.target ? Math.hypot(worker.target.x - worker.x, worker.target.y - worker.y) : 0;
    const proximity = worker.state === 'approach' ? 1 - smooth(clamp((approachDistance - 12) / 110)) : 1;
    const appear = easeOut(clamp(age / 190)) * Math.max(.12, proximity);
    const inset = 2 + (1 - appear) * 5;
    const x = frameRect.x - inset, y = frameRect.y - inset, w = frameRect.w + inset * 2, h = frameRect.h + inset * 2;
    const phase = worker.editStage || (task.kind === 'text' ? 'typing' : 'dragging');
    ctx.save();
    ctx.globalAlpha = (.62 + appear * .34) * Math.max(.18, proximity);
    const handles = [
      [x, y], [x + w / 2, y], [x + w, y], [x + w, y + h / 2],
      [x + w, y + h], [x + w / 2, y + h], [x, y + h], [x, y + h / 2]
    ];
    const activeHandle = motionActive ? (wrapMotion.mode === 'expanded' ? 3 : 7) : Math.floor((t / 210 + worker.id * 1.7) % handles.length);
    // Layout/media workers still show transform bounds and handles. Text tasks
    // use glyph-level selection and the DOM caret; a box around the text would
    // look like an accidental square around short words or a single line.
    const showTransformFrame = !SOURCE_DOM_MODE && task.kind !== 'text'
      && (task.kind !== 'frame' || hasClosedBorderFrame(task.style?.borders));
    if (showTransformFrame) {
      ctx.strokeStyle = palette.selection; ctx.lineWidth = .9;
      ctx.setLineDash([4, 3]); ctx.lineDashOffset = -t * .018;
      roundRectPath(x, y, w, h, 2.5); ctx.stroke(); ctx.setLineDash([]);
      handles.forEach(([hx, hy], index) => {
        const pulse = index === activeHandle && (motionActive || task.kind === 'frame' || task.kind === 'media')
          ? 1 + (Math.sin(t * .012) + 1) * .17 : 1;
        const size = 4.6 * pulse;
        ctx.fillStyle = index === activeHandle ? '#fffdf7' : '#f0eee9';
        ctx.strokeStyle = palette.selection; ctx.lineWidth = .8;
        ctx.fillRect(hx - size / 2, hy - size / 2, size, size);
        ctx.strokeRect(hx - size / 2, hy - size / 2, size, size);
      });
    }
    if (showTransformFrame && (task.kind === 'frame' || task.kind === 'media')) {
      ctx.strokeStyle = palette.selection; ctx.lineWidth = .8;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y - 12 * appear); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + w / 2, y - 15 * appear, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f0eee9'; ctx.fill(); ctx.stroke();
    }
    if (showTransformFrame && (task.kind === 'frame' || task.kind === 'media' || motionActive)) {
      // The nearest corner/edge feels like the active transform handle.
      const [hx, hy] = handles[activeHandle];
      ctx.save(); ctx.globalAlpha *= .34; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(worker.x - scrollX, worker.y - scrollY); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.restore();
    }
    if (SOURCE_DOM_MODE && task.kind !== 'text') {
      // Native DOM mode never surrounds the source element with a duplicate
      // transform rectangle or draws long projection lines over the page.
      // The edge ruler provides alignment context; this is only a small anchor.
      const [hx, hy] = handles[activeHandle];
      ctx.save(); ctx.globalAlpha = .58 * Math.max(.22, proximity);
      ctx.strokeStyle = palette.selection; ctx.lineWidth = .85;
      ctx.beginPath();
      ctx.arc(hx, hy, 2.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fffdf7'; ctx.strokeStyle = palette.selection;
      ctx.beginPath(); ctx.arc(hx, hy, 2.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // Text agents expose a small insertion caret inside the selection frame.
    if (!SOURCE_DOM_MODE && task.kind === 'text' && !task.typingUsedInlineDOM && task.caretFrontier && task.parts[task.caretFrontier.index]) {
      const part = task.parts[task.caretFrontier.index];
      const point = caretPosition(part, task.caretFrontier.fraction);
      if (point && inside({ x: point.x, y: point.y, w: 1, h: point.height })) {
        ctx.strokeStyle = '#f0eee9'; ctx.lineWidth = 1.1; ctx.globalAlpha *= .8;
        ctx.beginPath(); ctx.moveTo(point.x, point.top); ctx.lineTo(point.x, point.top + point.height); ctx.stroke();
      }
    }
    ctx.restore();
    const tool = task.kind === 'text' ? 'TEXT' : task.kind === 'media' ? 'CROP' : task.kind === 'line' ? 'PEN' : 'LAYOUT';
    const stageNames = { selecting: 'SELECT', measuring: 'MEASURE', typing: 'TYPE', cropping: 'CROP', dragging: 'MOVE', resizing: motionActive ? (wrapMotion.mode === 'expanded' ? 'EXPAND' : 'NARROW') : 'RESIZE', 'selecting-text': 'HIGHLIGHT', 'selecting-format': 'SELECT FORMAT', 'applying-format': 'APPLY FORMAT', 'opening-palette': 'PALETTE', 'previewing-color': 'TRY COLOR', 'applying-color': 'APPLY COLOR', 'color-committed': 'COLOR OK', 'selecting-master': 'SELECT MASTER', 'duplicate-drag': 'OPTION-DRAG COPY', 'aligning-duplicate': 'ALIGN COPY', 'committing-copy': 'COMMIT COPY', aligning: 'ALIGN', committing: 'COMMIT', committed: 'DONE' };
    const stage = stageNames[phase] || 'EDIT';
    if (config.showTaskLabels === true) {
      drawLabel(`${tool}  /  ${stage}  ·  ${String(worker.id + 1).padStart(2, '0')}`,
        clamp(x, 25, vw - 134), clamp(y - 19, 36, vh - 12), palette.selection, 5.8);
      if (w > 44 && h > 22) {
        const measure = task.kind === 'text' && task.parts[0]
          ? `${round(task.parts[0].style.fontSize)} PX  ·  ${round(task.parts[0].style.lineHeight)} LH`
          : `${round(r.w)} × ${round(r.h)}`;
        drawLabel(measure, clamp(x + w - 90, 25, vw - 94), clamp(y + h + 8, 35, vh - 10), palette.selection, 5.4);
      }
    }
    // Task progress stays internal; no progress rail is drawn over the source page.
  }

  function drawAgentCursor(worker, t) {
    const task = worker.task;
    const x = worker.x - scrollX, y = worker.y - scrollY;
    if (x < -24 || x > vw + 24 || y < -24 || y > vh + 24) return;
    const clickAge = t - (worker.lastClickAt || 0);
    if (clickAge >= 0 && clickAge < 420) {
      const pulse = clickAge / 420;
      ctx.save(); ctx.globalAlpha = (1 - pulse) * .45; ctx.strokeStyle = worker.color; ctx.lineWidth = .85;
      ctx.beginPath(); ctx.arc(x, y, 3 + pulse * 11, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    const busy = !!task;
    const pulse = .68 + Math.sin(t * .014 + worker.orbitPhase) * .12;
    ctx.save(); ctx.fillStyle = worker.color; ctx.globalAlpha = .95;
    ctx.beginPath(); ctx.arc(x, y, busy ? 2.25 : 1.75, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fffaf0'; ctx.globalAlpha = .86;
    ctx.beginPath(); ctx.arc(x, y, busy ? .92 : .72, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Tool semantics are shown as small halos around the dot, never as a second
    // pointer silhouette: frame/media use a reticle, lines use a pen-anchor ring.
    if (task && ['frame','media','control'].includes(task.kind)) {
      ctx.save(); ctx.strokeStyle = worker.color; ctx.globalAlpha = .55; ctx.lineWidth = .65;
      ctx.beginPath(); ctx.arc(x, y, 5.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x - 5.5, y); ctx.moveTo(x + 5.5, y); ctx.lineTo(x + 8, y);
      ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 5.5); ctx.moveTo(x, y + 5.5); ctx.lineTo(x, y + 8); ctx.stroke(); ctx.restore();
    } else if (task?.kind === 'line') {
      ctx.save(); ctx.strokeStyle = worker.color; ctx.globalAlpha = .72; ctx.lineWidth = .8;
      ctx.beginPath(); ctx.arc(x, y, 4.1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 1.2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (task?.kind === 'text' && (task.colorReview?.active || task.formatReview?.active)) {
      ctx.save(); ctx.strokeStyle = worker.color; ctx.globalAlpha = .72; ctx.lineWidth = .75;
      ctx.beginPath(); ctx.arc(x, y, 4.3, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (task?.groupMaster && worker.editStage === 'duplicate-drag') {
      ctx.save(); ctx.translate(x + 8, y - 7); ctx.fillStyle = '#c56f64'; ctx.strokeStyle = '#211e1c'; ctx.lineWidth = .7;
      ctx.beginPath(); ctx.arc(0, 0, 5.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '600 7px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', 0, .3); ctx.restore();
      if (config.showAgentLabels === true) drawLabel('ALT + DRAG', clamp(x + 16, 24, vw - 86), clamp(y - 18, 34, vh - 10), '#c56f64', 5.2);
    }
    if (config.showAgentLabels === true) {
      const role = (worker.activeRole || worker.role).toUpperCase();
      drawLabel(`${role}  /  ${String(worker.id + 1).padStart(2, '0')}`,
        clamp(x + 10, 24, vw - 88), clamp(y - 10, 34, vh - 10), worker.color, 5.5);
    }
  }

  function requestRender() {
    if (destroyed || paused || raf || !canvas || document.visibilityState === 'hidden') return;
    raf = requestAnimationFrame(render);
  }

  function startFrontier() {
    const next = scrollY + vh * VIEWPORT_TRIGGER;
    if (Math.abs(next - frontier) > 1) { frontier = next; queueDirty = true; }
  }

  function taskInViewport(task) {
    const r = task.docRect;
    return !!r && r.y + r.h >= scrollY - 8 && r.y <= scrollY + vh + 8;
  }

  function allDone() {
    if (!tasks.length || completed < tasks.length) return false;
    return tasks.every((task) => task.kind !== 'text' || task.fontApplied || task.state !== 'done');
  }

  function finalise(t) {
    if (finished || finishing || !allDone() || now() < finishCooldownUntil) return;
    // Every discovered layer is complete. Lazy-loaded or newly inserted content
    // will produce new tasks and reactivate the build when its DOM mutation lands.
    beginFinish(t);
  }

  function updateWorkerEditStage(worker, task, t) {
    const p = clamp(task.progress || 0);
    const action = task.kind === 'text' ? 'typing' : task.kind === 'media' ? 'cropping' : 'dragging';
    if (task.fontWrapMotion && !task.fontWrapMotion.played && worker.state === 'work') {
      task.fontWrapMotion.played = true;
      task.fontWrapMotion.startedAt = t;
    }
    const wrapMotionActive = task.fontWrapMotion?.played && t - task.fontWrapMotion.startedAt < task.fontWrapMotion.duration;
    const formatReview = task.kind === 'text' ? updateTextFormatting(task, p, t) : null;
    const colorReview = task.kind === 'text' ? updateTextColorReview(task, p, t) : null;
    const specialStage = colorReview?.active ? colorReview.stage : formatReview?.active ? formatReview.stage : null;
    const duplicateStage = task.groupMaster
      ? (p < .16 ? 'selecting-master' : p < .82 ? 'duplicate-drag' : p < .965 ? 'aligning-duplicate' : 'committing-copy')
      : null;
    const stage = wrapMotionActive ? 'resizing' : specialStage || duplicateStage || (p < .12 ? 'selecting'
      : p < .29 ? 'measuring'
      : p < .82 ? action
      : p < .965 ? 'aligning' : 'committing');
    if (worker.editStage !== stage) {
      worker.editStage = stage;
      worker.editStageAt = t;
      if (['selecting','aligning','selecting-text','opening-palette','applying-color','selecting-format','applying-format'].includes(stage)) worker.lastClickAt = t;
    }
  }

  function stepSimulation(dtMs, t, includeAmbientMotes = false) {
    // A dropped frame must not turn into one large physics impulse. Integrate
    // flock steering in bounded <= 60 Hz slices while keeping task clocks tied
    // to the same monotonic RAF timeline.
    let remaining = clamp(dtMs, 1, 38);
    let cursor = t - remaining;
    const maxStep = 1000 / 60;
    while (remaining > .01) {
      const step = Math.min(maxStep, remaining);
      cursor += step;
      updateWorkers(step, cursor);
      if (includeAmbientMotes) updateAmbientMotes(step, cursor);
      remaining -= step;
    }
  }

  function render(t) {
    raf = 0;
    if (destroyed || paused || !canvas) return;
    const idleInterval = 1000 / clamp(Number(config.idleFps) || 48, 24, 60);
    if ((ambientMode || (activeCount === 0 && scrollVelocity < 5 && !queueDirty && availableQueue.length === 0))
      && !themeTransition && lastIdlePaintAt && t - lastIdlePaintAt < idleInterval) {
      requestRender();
      return;
    }
    const frameStarted = now();
    const dt = clamp(t - lastFrame, 1, 38);
    lastFrame = t;
    scrollVelocity *= Math.pow(.84, dt / 16.67);
    if (scrollVelocity < 5) scrollVelocity = 0;

    if (finishing) {
      lastPaintAt = t;
      updateFinishMotion(dt, t);
      // The legacy renderer may composite a cached page snapshot here.
      // The selected source-DOM renderer never captures or composites page
      // content; this phase animates only departing agents and their sparks.
      ctx.clearRect(0, 0, vw, vh);
      if (!SOURCE_DOM_MODE && finishSnapshotValid && !incrementalBuildMode) ctx.drawImage(finishSnapshotCanvas, 0, 0, vw, vh);
      drawFinishSparks(t);
      for (const worker of workers) drawWorker(worker, t);
      drawEditorActions(t);
      drawThemeTransition(t);
      if (t - finishStartedAt >= finishDuration) beginPageReveal(t);
      if (finishing || revealing) requestRender();
      lastFrameCost = now() - frameStarted; frameSamples++; frameTimeTotal += lastFrameCost;
      return;
    }

    if (ambientMode) {
      lastPaintAt = t;
      stepSimulation(dt, t, true);
      drawAmbientField(t);
      drawThemeTransition(t);
      // Ambient motion is intentionally perpetual; scrolling is not required
      // to keep the living geometric field moving above the real DOM.
      lastIdlePaintAt = t;
      requestRender();
      lastFrameCost = now() - frameStarted; frameSamples++; frameTimeTotal += lastFrameCost;
      return;
    }

    const idleFrame = activeCount === 0 && scrollVelocity < 5 && !queueDirty && availableQueue.length === 0;
    lastPaintAt = t;
    const velocityBoost = clamp(scrollVelocity / 2100, 0, 1.35);
    const backlogBoost = clamp(Math.sqrt(availableQueue.length) / 10, 0, 1.15);
    tempo = clamp((1 + velocityBoost + backlogBoost) * speedMultiplier, .5, 4.5);
    startFrontier();
    assignTasks(t);
    stepSimulation(dt, t, false);
    renderBlueprint(t);
    drawThemeTransition(t);
    if (!initialViewportRecorded) exposeInitialViewport(t);
    if (allDone()) finalise(t);
    if (idleFrame) lastIdlePaintAt = t;
    if (!finished && config.continuousIdle !== false) requestRender();
    else if (!finished && (activeCount > 0 || availableQueue.length > 0 || queueDirty)) requestRender();
    if (themeTransition) requestRender();
    lastFrameCost = now() - frameStarted; frameSamples++; frameTimeTotal += lastFrameCost;
  }

  function firstFontFamily(stack) {
    const match = String(stack || '').match(/^\s*(?:"([^"]+)"|'([^']+)'|([^,]+))/);
    return normalizeFontName(match?.[1] || match?.[2] || match?.[3] || '');
  }

  function fontDescriptor(style) {
    return `${style.fontStyle || 'normal'} ${style.weight || '400'} ${Math.max(10, style.fontSize || 16)}px ${style.family}`;
  }

  function fontFacesForFamily(family) {
    const target = normalizeFontName(family);
    return [...(document.fonts || [])].filter((face) => normalizeFontName(face.family) === target);
  }

  function fontDescriptorIsReady(descriptor, family, sample = 'BESbswy AaBbCc', loadedFaces = null) {
    if (!document.fonts?.check) return false;
    let checked = false;
    try { checked = document.fonts.check(descriptor, sample || 'BESbswy'); } catch (_) { return false; }
    if (!checked) return false;

    const declaredFaces = fontFacesForFamily(family);
    // FontFaceSet.check() is the authoritative readiness test for platform
    // fonts and system families that do not have an explicit @font-face entry.
    // Requiring a FontFace object for those families incorrectly held the
    // fallback face forever and caused a late, visibly clipped font swap.
    if (!declaredFaces.length) return true;

    const returned = Array.isArray(loadedFaces) ? loadedFaces : [];
    const loadedCandidates = (returned.length ? returned : declaredFaces)
      .filter((face) => normalizeFontName(face.family) === normalizeFontName(family)
        && face.status === 'loaded');
    return loadedCandidates.length > 0;
  }

  function hasLoadedFontFace(family) {
    return fontFacesForFamily(family).some((face) => face.status === 'loaded');
  }

  function settleTaskFont(task, ready) {
    task.fontReady = !!ready;
    task.fontSettled = true;
    for (const part of task.parts) part.fontReady = !!ready;
  }

  function remeasureAfterFontSettlement() {
    // Capture the pre-switch Arial line map, measure the loaded face, and make
    // a small, reversible box-width correction if the new face creates a lone
    // one-letter line or badly diverges from the original word wrapping.
    captureFallbackTextRects(true);
    measureTasks(false);
    const fitted = fitLoadedTextWraps(false);
    if (fitted) {
      measureTasks(false);
      // Keep fallback glyph anchors aligned with the chosen text-box geometry,
      // while retaining the original line signature for diagnostics.
      captureFallbackTextRects(true);
      measureTasks(false);
    }
    refreshVisiblePaintTasks(true);
    queueDirty = true;
    requestRender();
  }

  function warmCustomFonts() {
    const candidates = tasks.filter((task) => task.kind === 'text' && task.parts.length && !task.fontSettled);
    if (!candidates.length || fontWarmupPromise) return;
    if (!document.fonts?.load) {
      candidates.forEach((task) => settleTaskFont(task, false));
      remeasureAfterFontSettlement();
      return;
    }

    // One coordinated font transaction replaces dozens of per-element timers.
    // Tasks added while this transaction is pending are picked up immediately
    // after it settles, so late content cannot be left waiting indefinitely.
    const taskDescriptors = new Map();
    const groups = new Map();
    for (const task of candidates) {
      const descriptors = new Set();
      for (const part of task.parts) {
        const descriptor = fontDescriptor(part.style);
        const family = firstFontFamily(part.style.family);
        part.fontLoadKey = descriptor;
        descriptors.add(descriptor);
        let group = groups.get(descriptor);
        if (!group) { group = { family, text: '' }; groups.set(descriptor, group); }
        group.text += part.text;
      }
      taskDescriptors.set(task, descriptors);
    }

    const requests = [...groups.entries()].map(([descriptor, group]) => {
      const sample = `${group.text.slice(0, 120) || 'BESbswy'} AaBbCcDdEeFfGgWwYy`;
      if (fontDescriptorIsReady(descriptor, group.family, sample)) {
        return Promise.resolve([descriptor, true]);
      }
      let promise = fontPromises.get(descriptor);
      if (!promise) {
        promise = document.fonts.load(descriptor, sample)
          .then((faces) => fontDescriptorIsReady(descriptor, group.family, sample, faces))
          .catch(() => false);
        fontPromises.set(descriptor, promise);
      }
      return promise.then((ready) => [descriptor, !!ready && fontDescriptorIsReady(descriptor, group.family, sample)]);
    });

    let timeoutId = 0;
    const timeout = new Promise((resolve) => {
      timeoutId = window.setTimeout(() => resolve(null), 2600);
    });
    fontWarmupPromise = Promise.race([Promise.all(requests), timeout])
      .then((results) => {
        if (destroyed) return;
        const readyByDescriptor = new Map(Array.isArray(results) ? results : []);
        let changed = false;
        for (const task of candidates) {
          if (task.fontSettled) continue;
          const descriptors = taskDescriptors.get(task) || new Set();
          const ready = Array.isArray(results) && descriptors.size > 0
            && [...descriptors].every((descriptor) => readyByDescriptor.get(descriptor) === true);
          settleTaskFont(task, ready);
          changed = true;
        }
        if (changed) remeasureAfterFontSettlement();
      })
      .catch((error) => {
        if (destroyed) return;
        let changed = false;
        for (const task of candidates) if (!task.fontSettled) {
          settleTaskFont(task, false);
          changed = true;
        }
        if (changed) remeasureAfterFontSettlement();
        emitEvent('error', { stage: 'font-warmup', message: String(error?.message || error) });
      })
      .finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
        fontWarmupPromise = null;
        if (!destroyed && tasks.some((task) => task.kind === 'text' && task.parts.length && !task.fontSettled)) {
          window.setTimeout(warmCustomFonts, 0);
        }
      });
  }

  function watchFontStylesheets() {
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .filter((link) => /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(link.href));
    for (const link of links) link.addEventListener('load', () => {
      fontPromises.clear();
      for (const task of tasks) {
        if (task.kind === 'text' && task.parts.some((part) => !hasLoadedFontFace(firstFontFamily(part.style.family)))) {
          task.fontSettled = false;
        }
      }
      warmCustomFonts();
    }, { once: true });
  }

  function onFontsLoaded() {
    fontPromises.clear(); glyphMetricCache.clear();
    let appliedLateFace = false;
    for (const task of tasks) {
      if (task.kind !== 'text' || !task.parts.length) continue;
      const ready = task.parts.every((part) => {
        const descriptor = part.fontLoadKey || fontDescriptor(part.style);
        return fontDescriptorIsReady(descriptor, firstFontFamily(part.style.family), task.el.textContent || 'BESbswy');
      });
      if (!ready) continue;
      const wasReady = task.fontReady;
      settleTaskFont(task, true);
      if (!wasReady) {
        appliedLateFace = true;
        if (task.state === 'done' || task.progress >= .55) {
          task.fontApplied = true;
          task.fontAppliedAt = now();
          task.selectionFlashUntil = task.fontAppliedAt + 105;
        }
      }
    }
    remeasureAfterFontSettlement();
    if (appliedLateFace && finished) reactivate();
  }

  function onPointerMove(event) {
    if (!event || event.pointerType === 'touch') return;
    pointerClientX = clamp(Number(event.clientX) || 0, 0, vw);
    pointerClientY = clamp(Number(event.clientY) || 0, 0, vh);
    pointerLastAt = now();
  }

  function onScroll() {
    const t = now();
    if (finishing) cancelFinish();
    // Shell document geometry is invariant during ordinary window scrolling.
    // Ruler screen coordinates are derived from this cache without layout reads.
    // Keep postponing the final regroup while the visitor is actively scrolling.
    // Once the gesture settles, the workers can finish their hand-off to ambient.
    if (tasks.length && completed >= tasks.length) finishCooldownUntil = t + 520;
    const y = scrollY;
    const x = scrollX;
    const dt = Math.max(8, t - lastScrollAt);
    const delta = y - lastScroll;
    const deltaX = x - lastScrollX;
    shiftAmbientWorld(deltaX, delta);
    const velocity = Math.abs(delta / dt * 1000);
    if (Math.abs(delta) > 1) scrollDirection = Math.sign(delta);
    scrollVelocity = Math.max(scrollVelocity, Math.min(3200, velocity));
    lastScroll = y;
    lastScrollX = x;
    lastScrollAt = t;
    const discoveryBand = Math.floor(y / Math.max(900, vh * .85));
    if (discoveryBand !== lastDiscoveryBand) {
      lastDiscoveryBand = discoveryBand;
      if (!discoveredBands.has(discoveryBand)) {
        discoveredBands.add(discoveryBand);
        scheduleRefresh(true);
      }
    }
    queueDirty = true;
    startFrontier();
    releaseDistantAssignments();
    // Update sticky/fixed targets but leave normal document geometry untouched.
    for (const task of tasks) if (task.sticky) setDocRect(task);
    refreshVisiblePaintTasks(true);
    hideUnfinishedTaskLayers(true);
    requestRender();
  }

  function onNestedScroll(event) {
    const scroller = event.target;
    if (!scroller || scroller === document || scroller === document.documentElement || scroller === document.body) return;
    let touched = false;
    for (const task of tasks) {
      if (task.scrollAncestors?.includes(scroller)) {
        setDocRect(task);
        touched = true;
      }
    }
    if (!touched) return;
    nestedScrollCount++;
    queueDirty = true;
    refreshVisiblePaintTasks(true);
    hideUnfinishedTaskLayers(true);
    requestRender();
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      // Do not keep simulating workers in a background tab. Reset the frame
      // clock so returning to the tab cannot produce a large integration step.
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastFrame = now();
      lastIdlePaintAt = 0;
      return;
    }
    lastFrame = now();
    lastIdlePaintAt = 0;
    requestRender();
  }


  function onResize() {
    if (finishing) cancelFinish();
    
    // Text wrap corrections are viewport-specific. Release them before the
    // responsive layout settles, then recapture the original-font line map.
    for (const task of tasks) {
      if (task.kind !== 'text') continue;
      if (task.fontWrapFit) restoreFontWrapRule(task.el);
      task.fontWrapFit = null;
      task.fontWrapEvaluated = false;
      task.fallbackWrapMetrics = null;
    }
    // resizeCanvas() remeasures every layer and resets completed layers whose
    // geometry actually changed. Keep the ambient signature attached to the
    // new viewport corner when the page is resized after construction.
    resizeCanvas();
    if (ambientMode) {
      const anchor = ambientAnchor();
      shiftAmbientWorld(anchor.x - ambientCenter.x, anchor.y - ambientCenter.y);
    }
    refreshVisiblePaintTasks(true);
    hideUnfinishedTaskLayers(true);
    queueDirty = true;
    startFrontier();
    requestRender();
  }

  function reactivate() {
    if (finishing) cancelFinish();
    if (!finished && !ambientMode) return;
    finished = false;
    ambientMode = false;
    ambientMotes = [];
    incrementalBuildMode = livePageExposed;
    finishSnapshotValid = false;
    setBuildingState(true);
    ensureCanvas();
    canvas.style.transition = 'none';
    canvas.style.opacity = '1';
    frontier = scrollY + vh * VIEWPORT_TRIGGER;
    lastFrame = now();
    syncPhase('new-content-discovered');
    emitEvent('buildreactivated', { pendingCount: tasks.filter((task) => task.state === 'pending').length });
    requestRender();
  }

  function observeOpenRoots() {
    if (!mutationObserver) return;
    const filter = ['class','style','src','srcset','href','alt','title','poster','srcdoc','width','height',
      'hidden','open','role','dir','lang','name','type','checked','selected','disabled','loading',
      'aria-label','aria-hidden','placeholder','value','colspan','rowspan','data-swarm','data-cs',
      'data-cs-dir','data-cs-label','data-cs-copy','data-cs-relocate','data-swarm-text','data-swarm-ignore',
      'data-layer','data-font-edit','data-no-swarm-duplicate','data-swarm-priority','data-cs-priority'];
    for (const scope of openQueryRoots()) {
      if (observedRoots.has(scope)) continue;
      try {
        mutationObserver.observe(scope, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: filter });
        observedRoots.add(scope);
      } catch (_) {}
    }
  }

  function textTaskOwner(el) {
    let node = el;
    while (node && node !== root.parentElement) {
      if (taskIndex.get(node)?.has('text')) return node;
      node = node.parentElement;
    }
    return null;
  }

  function mutationTouchesBlueprint(record) {
    const target = record.target;
    if (!target) return false;
    const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    if (!element || element.closest?.('.noir-swarm-overlay-host,[data-noir-font-probe]')) return false;
    const insideRoot = root.contains(element) || element === root;
    const ancestorOfRoot = !!element.contains?.(root);
    if (!insideRoot && !ancestorOfRoot) {
      const rootNode = element.getRootNode?.();
      if (!rootNode || !openQueryRoots().includes(rootNode)) return false;
    }
    if (record.type === 'characterData') {
      if (!target.nodeValue?.trim()) return false;
      const owner = textTaskOwner(element);
      return !!owner || !!element.closest?.('[data-swarm-text],[data-cs="type"],[data-cs="words"]');
    }
    if (record.type === 'childList') {
      const changed = [...record.addedNodes, ...record.removedNodes];
      const themeToggleSelector = String(config.themeToggleSelector || '[data-theme-toggle], .theme-toggle, #theme-toggle');
      const isThemeToggle = !!element.closest?.(themeToggleSelector);
      if (isThemeToggle && changed.length && changed.every((node) => node.nodeType === Node.TEXT_NODE)) return false;
      return changed.some((node) => {
        if (node.nodeType === Node.TEXT_NODE) return !!node.nodeValue?.trim();
        if (node.nodeType !== Node.ELEMENT_NODE) return false;
        return !node.matches?.('script,style,noscript,template,.noir-swarm-overlay-host,[data-noir-font-probe]');
      });
    }
    if (record.type === 'attributes') {
      const name = record.attributeName;
      if (name && (name.startsWith('data-everiste-source-') || name.startsWith('data-everiste-swarm-'))) return false;
      // Theme attributes are presentation state, not new page content. The
      // dedicated theme observer updates build colors and canvas effects;
      // ResizeObserver still handles any real geometry change caused by CSS.
      if (['data-theme', 'data-color-mode', 'data-mode'].includes(name)) return false;
      if (element === html && name === 'data-theme-switching') return false;
      const themeToggleSelector = String(config.themeToggleSelector || '[data-theme-toggle], .theme-toggle, #theme-toggle');
      if (element.closest?.(themeToggleSelector) && ['aria-label', 'aria-pressed', 'title'].includes(name)) return false;
      if (name === 'style' && (element === html || element === document.body)) {
        const withoutColorScheme = (value) => String(value || '')
          .replace(/(?:^|;)\s*color-scheme\s*:[^;]*(?=;|$)/gi, '')
          .replace(/^\s*;|;\s*$/g, '').replace(/\s+/g, '').toLowerCase();
        if (withoutColorScheme(record.oldValue) === withoutColorScheme(element.getAttribute('style'))) return false;
      }
      // The engine toggles only this marker on <html> to coordinate optional
      // host-page hiding. That marker is not a content mutation and must not
      // trigger a full blueprint rebuild when the page is revealed.
      if (element === html && name === 'class') {
        const withoutBuildMarker = (value) => String(value || '').split(/\s+/).filter(Boolean)
          .filter((token) => token !== 'swarm-building' && token !== 'swarm-dom-boot').sort().join(' ');
        if (withoutBuildMarker(record.oldValue) === withoutBuildMarker(html.getAttribute('class'))) return false;
      }
      const candidate = taskIndex.has(element) || !!textTaskOwner(element) || !!element.matches?.(`${TEXT_SELECTOR},${IGNORE_SELECTOR},[data-swarm],[data-cs],[data-swarm-priority],[data-cs-priority]`);
      const containsTask = taskAncestors.has(element);
      if (name === 'class' || name === 'style' || name === 'dir' || name === 'lang') return candidate || containsTask || element === root || ancestorOfRoot;
      return candidate || (containsTask && ['hidden','open','role','aria-hidden','data-swarm','data-cs','data-swarm-priority','data-cs-priority'].includes(name));
    }
    return false;
  }

  function scheduleRefresh(preserveExisting = true) {
    if (mutationTimer) { clearTimeout(mutationTimer); coalescedMutationCount++; }
    const run = () => {
      mutationTimer = 0;
      if (destroyed) return;
      // Do not drop a DOM update that lands during a refresh. Coalesce it and
      // retry once the current blueprint transaction has finished.
      if (isRefreshing) { mutationTimer = setTimeout(run, 48); return; }
      isRefreshing = true;
      const refreshStartedAt = now();
      const previousCount = tasks.length;
      try {
        rebuildTaskGraph(preserveExisting);
        refreshCount++;
        lastRefreshMs = now() - refreshStartedAt;
        observeOpenRoots();
        observeLazyAssets();
        warmCustomFonts();
        emitEvent('taskgraphchange', { previousCount, nextCount: tasks.length, delta: tasks.length - previousCount });
      } catch (error) {
        console.error('[everisteNoir] blueprint refresh failed:', error);
        emitEvent('error', { stage: 'blueprint-refresh', message: String(error?.message || error) });
      } finally { isRefreshing = false; }
      if (tasks.some((task) => task.state === 'pending') && finishing) cancelFinish();
      if (tasks.some((task) => task.state === 'pending') && finished) reactivate();
      startFrontier();
      refreshVisiblePaintTasks(true);
      hideUnfinishedTaskLayers(false);
      requestRender();
    };
    mutationTimer = setTimeout(run, 110);
  }

  function observeLazyAssets() {
    if (!('IntersectionObserver' in window)) return;
    if (!assetObserver) {
      assetObserver = new IntersectionObserver((entries) => {
        let touched = false;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          const byKind = taskIndex.get(el);
          const task = byKind?.get('media');
          if (task) {
            const nextSource = mediaSource(el);
            if (nextSource && nextSource !== task.mediaSource) {
              task.mediaSource = nextSource;
              if (!SOURCE_DOM_MODE) task.image = createMediaObject(el);
              task.signature = taskSignature(el, 'media');
              if (task.state === 'done') task.progress = 1;
              touched = true;
            }
          }
          assetObserver.unobserve(el);
        }
        if (touched) requestRender();
      }, { rootMargin: '180px 0px' });
    }
    for (const el of root.querySelectorAll('img[loading="lazy"],video[preload="none"]')) {
      if (observedLazyAssets.has(el)) continue;
      observedLazyAssets.add(el);
      try { assetObserver.observe(el); } catch (_) {}
    }
  }

  function onResourceLoad(event) {
    const el = event.target;
    if (!(el instanceof Element)) return;
    const byKind = taskIndex.get(el);
    const task = byKind?.get('media');
    if (task) {
      const nextSource = mediaSource(el);
      if (nextSource) {
        task.mediaSource = nextSource;
        if (!SOURCE_DOM_MODE) task.image = createMediaObject(el);
        task.mediaFailed = false;
        task.signature = taskSignature(el, 'media');
        requestRender();
        emitEvent('assetload', { taskId: task.id, source: nextSource.slice(0, 160) });
      }
    }
  }

  function onResourceError(event) {
    const el = event.target;
    if (!(el instanceof Element)) return;
    const task = taskIndex.get(el)?.get('media');
    if (!task) return;
    task.mediaFailed = true;
    task.image = null;
    requestRender();
    emitEvent('asseterror', { taskId: task.id, tag: el.tagName, source: mediaSource(el).slice(0, 160) });
  }

  async function initialise() {
    try {
      engineBootStartedAt = now();
      if (window.__EveristeNoirBootWatchdog) {
        clearTimeout(window.__EveristeNoirBootWatchdog);
        window.__EveristeNoirBootWatchdog = 0;
      }
      // Snapshot the live layout without moving the visitor's viewport. Lazy
      // media is refreshed when the browser actually loads it or it approaches
      // the viewport; initialization never scrolls the page programmatically.
      ensureThemeColorStyle();
      refreshThemePalette();
      ensureCanvas();
      watchFontStylesheets();
      setBuildingState(true);
      rebuildTaskGraph();
      if (SOURCE_DOM_MODE) {
        // Source nodes are masked in place by rebuildTaskGraph(). Keep the
        // original page and its layout live from the first reconstructed frame.
        hideUnfinishedTaskLayers(false);
        html.classList.remove('swarm-dom-boot');
        setBuildingState(false);
      }
      if (!tasks.length) {
        setBuildingState(false);
        removeOverlay();
        return;
      }
      workers = Array.from({ length: BASE_WORKERS }, (_, i) => makeWorker(i));
      warmCustomFonts();
      // Read the final restored scroll position immediately before the first
      // discovery pass. Browsers may restore history/fragment scroll after a
      // deferred script has been evaluated; sampling too early would make the
      // engine reconstruct the top before the visitor's requested bottom.
      lastScroll = scrollY;
      lastScrollX = scrollX;
      lastScrollAt = now();
      lastDiscoveryBand = Math.floor(scrollY / Math.max(900, vh * .85));
      discoveredBands.clear();
      discoveredBands.add(lastDiscoveryBand);
      frontier = scrollY + vh * VIEWPORT_TRIGGER;
      completed = tasks.filter((task) => task.state === 'done').length;
      lastFrame = now();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('scroll', onNestedScroll, { passive: true, capture: true });
      window.addEventListener('resize', onResize, { passive: true });
      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('load', onResourceLoad, true);
      document.addEventListener('error', onResourceError, true);
      observeLazyAssets();
      document.fonts?.addEventListener?.('loadingdone', onFontsLoaded);
      if ('ResizeObserver' in window) {
        resizeObserver = new ResizeObserver(() => {
          
          // ResizeObserver reports geometry changes, not new content. Rebuilds
          // belong to MutationObserver; doing a full discovery pass here caused
          // a second reconstruction when the page settled or its fonts loaded.
          captureFallbackTextRects(true);
          measureTasks(!finished);
          const fittedFonts = fitLoadedTextWraps(false);
          if (fittedFonts) {
            measureTasks(false);
            captureFallbackTextRects(true);
            measureTasks(false);
          }
          rebuildPaintBands();
          refreshVisiblePaintTasks(true);
          queueDirty = true;
          requestRender();
        });
        resizeObserver.observe(root);
        tasks.forEach((task) => { try { resizeObserver.observe(task.el); } catch (_) {} });
      }
      mutationObserver = new MutationObserver((records) => {
        const relevantRecords = [];
        for (const record of records) {
          if (mutationTouchesBlueprint(record)) relevantRecords.push(record);
          else ignoredMutationCount++;
        }
        if (relevantRecords.length) {
          
          updateDiscoveryIndex(relevantRecords);
          scheduleRefresh();
        }
      });
      observeThemeChanges();
      observeOpenRoots();
      // Observe global theme classes too, but never re-observe a target that is
      // already watched with subtree/childList options: MutationObserver.observe()
      // replaces that target's options rather than merging them.
      for (const globalTarget of [document.documentElement, document.body]) {
        if (!globalTarget || observedRoots.has(globalTarget)) continue;
        try {
          mutationObserver.observe(globalTarget, { attributes: true, attributeOldValue: true, attributeFilter: ['class','style'] });
          observedRoots.add(globalTarget);
        } catch (_) {}
      }
      engineApi = {
        get version() { return '6.1.1'; },
        get state() { return phaseName(); },
        get progress() { return tasks.length ? completed / tasks.length : 1; },
        get taskCount() { return tasks.length; },
        get completedCount() { return completed; },
        get workerCount() { return workers.length; },
        get activeCount() { return activeCount; },
        get pendingCount() { return tasks.filter((task) => task.state === 'pending').length; },
        get frontier() { return frontier; },
        get finished() { return finished; },
        get finishing() { return finishing; },
        get revealing() { return revealing; },
        get revealProgress() { return revealing ? clamp((now() - revealStartedAt) / revealDuration) : (finished ? 1 : 0); },
        get ambientMode() { return ambientMode; },
        get ambientMoteCount() { return ambientMotes.length; },
        get ambientCenter() { return { x: Math.round(ambientCenter.x - scrollX), y: Math.round(ambientCenter.y - scrollY) }; },
        get rulerGuideCount() { return recentGuideTasks.size; },
        get rulerVisible() { return rulerVisible; },
        get rulerProgress() { return Number(rulerProgress.toFixed(3)); },
        get ambientBounds() { if (!ambientMotes.length) return null; const xs = ambientMotes.map((m) => m.x - scrollX), ys = ambientMotes.map((m) => m.y - scrollY); return { width: Math.round(Math.max(...xs) - Math.min(...xs)), height: Math.round(Math.max(...ys) - Math.min(...ys)) }; },
        get overlayConnected() { return !!overlayHost?.isConnected; },
        get layerKinds() { return tasks.reduce((out, task) => (out[task.kind] = (out[task.kind] || 0) + 1, out), {}); },
        get buildModes() { return tasks.reduce((out, task) => (out[task.buildMode] = (out[task.buildMode] || 0) + 1, out), {}); },
        get taskStates() { return tasks.map((task) => ({ id: task.id, elementId: task.el?.id || null, kind: task.kind, mode: task.buildMode, y: Math.round(task.docRect.y), state: task.state, progress: Number(task.progress.toFixed(3)), suspendedProgress: task.suspendedProgress == null ? null : Number(task.suspendedProgress.toFixed(3)), suspendedSourceVisibleCount: task.suspendedSourceVisibleCount || 0, suspendedTypingFrontier: task.suspendedTypingFrontier ? { ...task.suspendedTypingFrontier } : null, resumeFromProgress: task.resumeFromProgress == null ? null : Number(task.resumeFromProgress.toFixed(3)), resumeFromVisibleCount: task.resumeFromVisibleCount || 0, wasSuspended: !!task.wasSuspended, suspendCount: task.suspendCount || 0, resumeCount: task.resumeCount || 0, typingMirrorRetained: !!task.typingMirror, typingScrollProjection: task.typingMirror?.scrollProjectionMode || null, hiddenByEngine: !!task.layerHiddenByEngine, sourceMaskMode: task.sourceMaskMode || (task.sourceTextOwners?.length ? 'source-range' : null), sourceVisibleCount: task.sourceVisibleCount || 0, sourceOwnerTypography: task.sourceTextOwners?.map(owner => sourceTextOwnerRecords.get(owner)?.typographyMode || null) || [], sourceFormattedOwnerCount: task.sourceFormattedOwnerCount || 0, sourceTypographyCommitted: !!task.sourceTypographyCommitted, sourceFormatSelected: USE_WEBKIT_GLYPH_FALLBACK ? !!task.formatRuns?.some(run => run.selected && !run.applied) : !!task.sourceFormatSelectionRange, sourceFormatSelectionPaintCount: task.sourceFormatSelectionPaintCount || 0, duration: task.duration, typingFraction: task.typingFraction || null, typingPhase: task.typingPhase || null, typingModel: SOURCE_DOM_MODE ? (USE_WEBKIT_GLYPH_FALLBACK ? 'webkit-source-anchored-glyph-fallback' : 'source-dom-range') : (task.typingUsedInlineDOM ? 'source-anchored-dom-glyphs' : 'canvas-fallback'), typingCaretInline: SOURCE_DOM_MODE ? (!USE_WEBKIT_GLYPH_FALLBACK && !!task.sourceCaret?.isConnected) : !!task.typingMirror?.caret?.isConnected, typingCaretAnchored: !!(task.sourceCaret?.isConnected || task.typingMirror?.caret?.isConnected), typingCaretRenderMode: SOURCE_DOM_MODE && USE_WEBKIT_GLYPH_FALLBACK ? 'absolute-source-anchor' : 'inline-range', typingFontFit: task.typingMirror?.fontFit ? { ...task.typingMirror.fontFit, baselineErrorPx: Number((task.typingMirror?.baselineErrorPx || 0).toFixed(3)) } : (task.typingDiagnostics?.fontFit || null), sourceLayoutCaptured: !!(task.typingMirror?.sourceAnchored || task.typingDiagnostics?.sourceLayoutCaptured), sourceAnchorCount: task.typingMirror?.fontFit?.anchoredGlyphCount || task.typingDiagnostics?.sourceAnchorCount || 0, typingAnchorErrorPx: Number((task.typingMirror?.anchorErrorPx ?? task.typingDiagnostics?.anchorErrorPx ?? 0).toFixed(3)), typingGlyphFitErrorPx: Number((task.typingMirror?.maxGlyphFitErrorPx ?? task.typingDiagnostics?.maxGlyphFitErrorPx ?? 0).toFixed(3)), typingGlyphGeometryRefits: task.typingMirror?.geometryRefitCount || task.typingDiagnostics?.geometryRefitCount || 0, typingSelectedGlyphCount: task.typingMirror?.glyphEntries?.filter(entry => entry.el?.isConnected && entry.renderStyle?.selectionActive).length || 0, typingSelectionRectCount: task.typingMirror?.selectionRectNodes?.filter(node => node.isConnected && node.style.visibility !== 'hidden').length || 0, typingFontGrowProgress: 0, typingFontScale: task.typingMirror ? 1 : (task.typingDiagnostics ? 1 : null), typingFontSizeLocked: !!(task.typingMirror?.fontFit?.fontSizeLocked || task.typingDiagnostics?.fontSizeLocked), typingFontSizeMode: task.typingMirror?.fontFit?.fontSizeMode || task.typingDiagnostics?.fontSizeMode || null, typingFirstGlyphFontPx: task.typingMirror?.glyphEntries?.[0]?.currentFontPx || task.typingDiagnostics?.firstGlyphFontPx || null, typingCaretWasInline: !!(task.sourceCaret?.isConnected || task.typingMirror?.caret?.isConnected || task.typingDiagnostics?.caretWasInline), typingFontAudit: task.typingFontAudit ? [...task.typingFontAudit.values()].map((sample) => ({ ...sample })) : [], typingCaretBlinking: !!(task.sourceCaret?.classList?.contains('is-blinking') || task.typingMirror?.caret?.classList?.contains('is-blinking')), typingCaretState: task.sourceCaret ? (task.sourceCaret.classList.contains('is-blinking') ? 'blinking' : 'active') : (task.typingMirror?.caretState || null), typingCaretIdleMs: task.sourceCaret ? Math.max(0, Math.round(now() - (task.sourceCaretLastInputAt || now()))) : (task.typingMirror ? Math.max(0, Math.round(now() - task.typingMirror.lastInputAt)) : 0), typingProfile: task.charTimeline?.profile ? { paceProfile: task.charTimeline.profile.paceProfile, scriptMs: task.charTimeline.total, typoCount: task.charTimeline.profile.mistakeCount, schedule: task.textPhaseSchedule ? { ...task.textPhaseSchedule } : null, audit: { ...(task.charTimeline.profile.audit || {}) } } : null, typingAction: task.typingAction ? { ...task.typingAction } : null, typingFrontier: task.typingFrontier ? { index: task.typingFrontier.index, fraction: Number(task.typingFrontier.fraction.toFixed(3)), complete: task.typingFrontier.complete } : null, caretFrontier: task.caretFrontier ? { index: task.caretFrontier.index, fraction: Number(task.caretFrontier.fraction.toFixed(3)) } : null, typoCount: task.typoCount || 0, formatRuns: (task.formatRuns || []).map((run) => ({ startIndex: run.startIndex, endIndex: run.endIndex, flags: [...run.flags], stage: run.stage, active: !!run.active, selected: !!run.selected, applied: !!run.applied })), linkReview: task.linkReview ? { targetIndex: task.linkReview.targetIndex, stage: task.linkReview.stage, progress: Number((task.linkReview.progress || 0).toFixed(3)), display: task.linkReview.display, committed: !!task.linkReview.committed } : null, formatAppliedCount: task.formatAppliedCount || 0, deps: task.dependencies?.length || 0, duplicateMasterElementId: task.groupMaster?.el?.id || null, duplicateIndex: task.duplicateIndex || 0, copyToolStage: task.copyToolStage || null, copyToolProgress: task.copyToolProgress ?? null, priority: task.priority, visual: task.visual ? { ...task.visual } : null, regionId: task.regionId, supervisorId: task.supervisorId, pageBand: task.pageBand, longPage: task.longPage, clipRect: task.clipRect ? { ...task.clipRect } : null, layout: task.layout ? { ...task.layout } : null, fontReady: !!task.fontReady, fontSettled: !!task.fontSettled, fontApplied: !!task.fontApplied, fontAppliedAt: task.fontAppliedAt || 0, fontWrapFit: task.fontWrapFit ? { ...task.fontWrapFit } : null, fontWrapMotion: task.fontWrapMotion ? { mode: task.fontWrapMotion.mode, played: !!task.fontWrapMotion.played, progress: task.fontWrapMotion.played ? Number(clamp((now() - task.fontWrapMotion.startedAt) / task.fontWrapMotion.duration).toFixed(3)) : 0 } : null, colorReview: task.colorReview ? { targetText: task.colorReview.targetText, startIndex: task.colorReview.startIndex, endIndex: task.colorReview.endIndex, stage: task.colorReview.stage, active: !!task.colorReview.active, selected: !!task.colorReview.selected, progress: Number((task.colorReview.progress || 0).toFixed(3)), previewColor: task.colorReview.previewColor, chosenColor: task.colorReview.bestColor, applied: !!task.colorReview.applied, preserved: !!task.colorReview.preserved, contrastBefore: task.colorReview.contrastBefore, contrastAfter: task.colorReview.contrastAfter, options: task.colorReview.options.map((entry) => ({ color: entry.color, label: entry.label, contrast: Number(entry.contrast.toFixed(2)) })) } : null, colorReviews: (task.colorReviews || []).map((review) => ({ targetText: review.targetText, startIndex: review.startIndex, endIndex: review.endIndex, explicit: !!review.explicit, forceAccent: !!review.forceAccent, baseColor: review.baseColor, stage: review.stage, active: !!review.active, selected: !!review.selected, applied: !!review.applied, bestColor: review.bestColor, preserved: !!review.preserved, contrastBefore: review.contrastBefore, contrastAfter: review.contrastAfter })) })); },
        get agents() { return workers.map((worker) => ({ id: worker.id, role: worker.role, activeRole: worker.activeRole || worker.role, personality: worker.personality, state: worker.state, editStage: worker.editStage || null, supervisorId: worker.supervisorId, x: Number(worker.x.toFixed(2)), y: Number(worker.y.toFixed(2)), targetX: worker.target ? Number(worker.target.x.toFixed(2)) : null, targetY: worker.target ? Number(worker.target.y.toFixed(2)) : null, approachProgress: Number((worker.approachProgress || 0).toFixed(3)), approachDuration: worker.approachDuration || 0, task: worker.task?.id || null, speed: Number(Math.hypot(worker.vx, worker.vy).toFixed(2)) })); },
        get motes() { const source = handoffMotes.length ? handoffMotes : ambientMotes; return source.map((mote, id) => ({ id, x: Number(mote.x.toFixed(2)), y: Number(mote.y.toFixed(2)), color: mote.color })); },
        get supervisors() { return supervisors.map((sup) => ({ id: sup.id, parentId: sup.parentId, childIds: [...sup.childIds], depth: sup.depth, label: sup.label, status: sup.status, taskCount: sup.taskCount, directTaskCount: sup.directTaskCount, pendingCount: sup.pendingCount, activeCount: sup.activeCount, doneCount: sup.doneCount, workerIds: [...sup.workerIds], priority: sup.priority, maxSalience: Number((sup.maxSalience || 0).toFixed(2)), visualRoles: { ...(sup.visualRoles || {}) }, layout: { ...sup.layout }, bounds: sup.bounds ? { ...sup.bounds } : null })); },
        get scrollVelocity() { return Math.round(scrollVelocity); },
        get tempo() { return Number(tempo.toFixed(2)); },
        get fontReadyCount() { return tasks.filter((task) => task.kind === 'text' && task.fontReady).length; },
        get fontPendingCount() { return tasks.filter((task) => task.kind === 'text' && !task.fontSettled).length; },
        get fontAppliedCount() { return tasks.filter((task) => task.kind === 'text' && task.fontApplied).length; },
        get fontWrapFitCount() { return fontWrapFitCount; },
        get textColorReviewCount() { return textColorReviewCount; },
        get textColorPolicy() { return 'theme-adaptive-base-semantic-phrases-only'; },
        get theme() { return activeThemeName; },
        get buildTextColor() { return getBuildTextColor(); },
        get themeTransitionActive() { return !!themeTransition; },
        get emphasizedPhraseCount() { return tasks.reduce((sum, task) => sum + (task.colorReviews?.length || 0), 0); },
        get textColorAppliedCount() { return textColorAppliedCount; },
        get textColorPreservedCount() { return textColorPreservedCount; },
        get failedAssetCount() { return tasks.filter((task) => task.kind === 'media' && task.mediaFailed).length; },
        get finishDuration() { return finishDuration; },
        get metrics() { return Object.freeze({ frames: frameSamples, revealDuration, revealing, revealProgress: revealing ? clamp((now() - revealStartedAt) / revealDuration) : (finished ? 1 : 0), averageFrameMs: frameSamples ? Number((frameTimeTotal / frameSamples).toFixed(2)) : 0, lastFrameCostMs: Number(lastFrameCost.toFixed(2)), taskStarts, taskCompletions, taskCount: tasks.length, completed, activeCount, pendingCount: tasks.filter((task) => task.state === 'pending').length, suspendedTaskCount: tasks.filter((task) => task.suspendedProgress != null).length, taskSuspendCount: tasks.reduce((sum, task) => sum + (task.suspendCount || 0), 0), taskResumeCount: tasks.reduce((sum, task) => sum + (task.resumeCount || 0), 0), dustParticleCount: 0, diffuseGlowCount: 0, refreshCount, discoveredBands: discoveredBands.size, lastRefreshMs: Number(lastRefreshMs.toFixed(2)), ignoredMutationCount, coalescedMutationCount, nestedScrollCount, geometryMeasureCount, textColorReviewCount, textColorAppliedCount, textColorPreservedCount, typoTaskCount: tasks.filter((task) => (task.typoCount || 0) > 0).length, typingMirrorCount: tasks.filter((task) => !!task.typingMirror).length, sourceDomTypingCount: tasks.filter((task) => task.kind === 'text' && SOURCE_DOM_MODE && (task.sourceVisibleCount || 0) > 0).length, hyperlinkTaskCount: tasks.filter((task) => task.hyperlinkTargets?.length).length, hyperlinkCount: tasks.reduce((sum, task) => sum + (task.hyperlinkTargets?.length || 0), 0), pageTypoAssigned, formatRunCount: tasks.reduce((sum, task) => sum + (task.formatRuns?.length || 0), 0), formatAppliedCount: tasks.reduce((sum, task) => sum + (task.formatAppliedCount || 0), 0), initialViewportExposedAt, initialViewportTaskCount, initialViewportBuildDurationMs: Number(initialViewportBuildDurationMs.toFixed(1)), handoffWorkerDeltaPx: Number(handoffWorkerDeltaPx.toFixed(4)), handoffMoteDeltaPx: Number(handoffMoteDeltaPx.toFixed(4)), activeWorkerBudget: desiredWorkerCount(), pageHeight: document.documentElement.scrollHeight, pageBands: tasks.reduce((bands, task) => (bands.add(task.pageBand), bands), new Set()).size, sourceCanvasContentPaintCount: legacyCanvasContentPaintCount, renderMode: SOURCE_DOM_MODE ? (ambientMode ? 'ambient-agents-only' : 'source-dom-in-place') : (ambientMode ? 'ambient-source-dom' : (incrementalBuildMode ? 'live-overlay' : (finishing ? 'snapshot-settle' : 'blueprint'))), sourceDomMode: SOURCE_DOM_MODE, typingFontMode: String(config.typingFontFamily || 'site-default'), typingDefaultFontFamily: SITE_DEFAULT_FONT_FAMILY, sourceFormatSelectionCount: sourceFormatHighlight?.size || 0, sourceFormattedOwnerCount: tasks.reduce((sum, task) => sum + (task.sourceFormattedOwnerCount || 0), 0), sourceTypographyCommittedCount: tasks.filter(task => task.sourceTypographyCommitted).length, sourceTextHighlightSupported: SOURCE_TEXT_HIGHLIGHT_SUPPORTED, sourceTextTaskCount: sourceTextTasks.size, sourceTextOwnerStyleCount: sourceTextOwnerRecords.size, sourceElementMaskCount: sourceTaskRules.size, sourceStaleRuleCount: Math.max(0, (sourceDomStyleSheet?.cssRules?.length || 0) - sourceTaskRules.size), sourceCaretCount: sourceTextTasks.size ? [...sourceTextTasks].filter((task) => (USE_WEBKIT_GLYPH_FALLBACK ? task.typingMirror?.caret?.isConnected : task.sourceCaret?.isConnected)).length : 0, typingCompatibilityMode: USE_WEBKIT_GLYPH_FALLBACK ? (IS_WEBKIT_ENGINE ? 'webkit-dom-glyph-fallback' : 'dom-glyph-fallback') : 'css-custom-highlight', sourceRuleCount: sourceDomStyleSheet?.cssRules?.length || 0, finishSnapshotValid: SOURCE_DOM_MODE ? false : finishSnapshotValid, livePageExposed, handoffMode: SOURCE_DOM_MODE ? 'source-dom-in-place' : 'direct-source-dom', morphTransitionCount: 0, copyRenderCount: 0, copyToolPaintCount, sourceFormatSelectionPaintCount, canvasToolPaintCount, cropGridPaintCount, dimensionCalloutPaintCount, penToolPaintCount, textToolbarPaintCount, baselineGuidePaintCount, constructionArcPaintCount, frameGridPaintCount, ambientGeometryFrameCount, themeTransitionCount, themeTransitionFrameCount, themeTransitionActive: !!themeTransition, theme: activeThemeName, buildTextColor: getBuildTextColor(), duplicateFrameCount: tasks.filter((task) => !!task.groupMaster && task.kind === 'frame').length, rulerVisible, rulerProgress: Number(rulerProgress.toFixed(3)), rulerGeometry: rulerGeometry ? { horizontal: { ...rulerGeometry.horizontal }, vertical: { ...rulerGeometry.vertical }, target: { ...rulerGeometry.target }, anchor: { ...rulerGeometry.anchor }, projectionSegments: 0, fullViewportEdges: !!rulerGeometry.fullViewportEdges } : null, rulerShellMeasureCount, rulerMode: 'viewport-edge-scales', rulerColorMode: 'fixed-paper-sepia', indexedElements: taskIndex.size, indexedDiscoveryNodes, visibleCandidateCount, paintBandCount: paintBands.size, supervisorCount: supervisors.length, activeSupervisorCount: supervisors.filter((sup) => sup.activeCount > 0).length, supervisorDepth: supervisors.reduce((depth, sup) => Math.max(depth, sup.depth), 0), maxTasks: MAX_TASKS }); },
        get config() { return Object.freeze({ ...config, maxTasks: MAX_TASKS, maxDiscoveryNodes: MAX_DISCOVERY_NODES, speed: speedMultiplier, agentSpeed: AGENT_SPEED_MULTIPLIER, agentVisual: 'crisp-dots', buildTextColor: getBuildTextColor(), textColorPolicy: 'theme-adaptive-base-semantic-phrases-only', theme: activeThemeName, agentCount: workers.length, buildPolicy: 'visible-viewport-only', initialViewportExposedAt, initialViewportTaskCount }); },
        on(name, listener) { if (typeof listener !== 'function') return engineApi; const set = eventHandlers.get(name) || new Set(); set.add(listener); eventHandlers.set(name, set); return engineApi; },
        off(name, listener) { const set = eventHandlers.get(name); if (set) { set.delete(listener); if (!set.size) eventHandlers.delete(name); } return engineApi; },
        pause() { if (destroyed || paused) return engineApi; paused = true; if (raf) cancelAnimationFrame(raf); raf = 0; syncPhase('api-pause'); return engineApi; },
        resume() { if (!destroyed && paused) { paused = false; lastFrame = now(); syncPhase('api-resume'); requestRender(); } return engineApi; },
        refresh() { scheduleRefresh(); return engineApi; },
        notifyThemeChange(theme, metadata = {}) { applyThemeState(theme, { ...metadata, source: metadata.source || 'api' }); return engineApi; },
        add(element, mode) {
          const nodes = typeof element === 'string' ? document.querySelectorAll(element) : [element];
          for (const node of nodes) if (node instanceof Element && mode) node.setAttribute('data-cs', mode);
          scheduleRefresh(); return engineApi;
        },
        setSpeed(value) { speedMultiplier = clamp(Number(value) || 1, .5, 4); requestRender(); return engineApi; },
        destroy() {
          if (destroyed) return;
          destroyed = true;
          if (raf) cancelAnimationFrame(raf);
          if (mutationTimer) clearTimeout(mutationTimer);
          if (finishRevealTimer) clearTimeout(finishRevealTimer);
          mutationObserver?.disconnect(); themeObserver?.disconnect(); resizeObserver?.disconnect(); assetObserver?.disconnect();
          window.removeEventListener('dot-swarm:themechange', handleThemeEvent);
          systemThemeMedia?.removeEventListener?.('change', onSystemThemeChange);
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('pointermove', onPointerMove);
          document.removeEventListener('scroll', onNestedScroll, true);
          window.removeEventListener('resize', onResize);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          document.removeEventListener('load', onResourceLoad, true);
          document.removeEventListener('error', onResourceError, true);
          document.fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
          setBuildingState(false);
          for (const task of tasks) clearTaskLayerHidden(task);
          document.querySelectorAll('[data-everiste-swarm-layer-hidden],[data-everiste-swarm-frame-hidden]').forEach((el) => { el.removeAttribute('data-everiste-swarm-layer-hidden'); el.removeAttribute('data-everiste-swarm-frame-hidden'); });
          layerVisibilityStyle?.remove(); layerVisibilityStyle = null;
          themeColorStyleElement?.remove(); themeColorStyleElement = null;
          sourceDomStyleElement?.remove(); sourceDomStyleElement = null; sourceDomStyleSheet = null; sourceTaskRules.clear();
          sourceTextStyleElement?.remove(); sourceTextStyleElement = null; sourceTextStyleSheet = null; sourceTextOwnerRecords.clear();
          if (sourceTypingHighlight && window.CSS?.highlights) CSS.highlights.delete('everisteNoirSourceTyping');
          if (sourceFormatHighlight && window.CSS?.highlights) CSS.highlights.delete('everisteNoirSourceFormatSelection');
          sourceTypingHighlight = null; sourceFormatHighlight = null; sourceTextTasks.clear();
          rootVisibilityRule?.remove(); rootVisibilityRule = null;
          clearFontWrapAdjustments();
          clearTextColorAdjustments();
          emitEvent('destroy');
          eventHandlers.clear();
          removeOverlay();
        }
      };
      window.DotSwarmEngine = engineApi;
      window.EveristeNoirSwarm = engineApi; // Backward-compatible API alias
      window.__everisteNoirSwarm = engineApi;
      syncPhase('initialised');
      emitEvent('ready', { taskCount: tasks.length, workerCount: workers.length });
      requestRender();
    } catch (error) {
      console.error('[everisteNoir] swarm initialisation failed:', error);
      setBuildingState(false);
      emitEvent('error', { stage: 'initialisation', message: String(error?.message || error) });
      removeOverlay();
    }
  }

  // Wait until the browser has completed history/fragment scroll restoration.
  // Two paint turns also let responsive layout settle before document-space
  // geometry is captured, without moving the user's viewport ourselves.
  function bootAfterScrollRestore() {
    const boot = () => {
      requestAnimationFrame(() => requestAnimationFrame(() => initialise()));
    };
    if (document.readyState === 'complete') boot();
    else window.addEventListener('pageshow', boot, { once: true });
  }
  bootAfterScrollRestore();
})();
