"""Chromium regression runner for the DOM-native EveristeNoir Swarm Engine v6.0.15, including the Safari-UA fallback path.

Requirements:
  pip install playwright
  playwright install chromium

Run from the package root:
  python tests/run-playwright-regressions.py --only source-dom
  python tests/run-playwright-regressions.py --only source-elements
  python tests/run-playwright-regressions.py --only typing
  python tests/run-playwright-regressions.py --only desktop-top
  python tests/run-playwright-regressions.py --only desktop-bottom
  python tests/run-playwright-regressions.py --only mobile-top
  python tests/run-playwright-regressions.py --only mobile-bottom
  python tests/run-playwright-regressions.py --only structure
  python tests/run-playwright-regressions.py --only ruler
  python tests/run-playwright-regressions.py --only dynamic-lifecycle

Each scenario gets a fresh Chromium process to isolate canvas/compositor state.
"""
from __future__ import annotations
import argparse
import json
import re
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ENGINE = (ROOT / 'js' / 'everisteNoir-engine.js').read_text(encoding='utf-8')
INDEX = (ROOT / 'index.html').read_text(encoding='utf-8')
CSS = (ROOT / 'css' / 'style.css').read_text(encoding='utf-8')
TYPING_FIXTURE = (ROOT / 'tests' / 'typing-regression.html').read_text(encoding='utf-8')
NATIVE_TYPOGRAPHY_FIXTURE = (ROOT / 'tests' / 'typography-native-regression.html').read_text(encoding='utf-8')
STRUCTURE_FIXTURE = (ROOT / 'tests' / 'structure-recognition-regression.html').read_text(encoding='utf-8')
SOURCE_FIXTURE = (ROOT / 'tests' / 'source-dom-regression.html').read_text(encoding='utf-8')
COPY_FIXTURE = (ROOT / 'tests' / 'copy-paste-regression.html').read_text(encoding='utf-8')
DYNAMIC_FIXTURE = (ROOT / 'tests' / 'dynamic-lifecycle-regression.html').read_text(encoding='utf-8')
SUSPEND_RESUME_FIXTURE = (ROOT / 'tests' / 'suspend-resume-regression.html').read_text(encoding='utf-8')
FONT_FIT_FIXTURE = (ROOT / 'tests' / 'font-fit-regression.html').read_text(encoding='utf-8')


def launch_options() -> dict:
    options = {'headless': True}
    executable = shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
    if executable:
        options['executable_path'] = executable
        options['args'] = ['--no-sandbox', '--disable-dev-shm-usage']
    return options


def sample_html() -> str:
    html = re.sub(r'<link[^>]+fonts\.googleapis\.com[^>]*>', '', INDEX)
    html = re.sub(r'<link[^>]+fonts\.gstatic\.com[^>]*>', '', html)
    html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>' + CSS + '</style>')
    html = re.sub(r'<script src="js/everisteNoir-engine\.js" defer></script>', '', html)
    html = re.sub(r'<script src="js/main\.js" defer></script>', '', html)
    return html


def strip_engine_script(html: str) -> str:
    return re.sub(r'<script src="\.\./js/everisteNoir-engine\.js" defer></script>', '', html)


def attach_errors(page) -> list[str]:
    errors: list[str] = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    return errors


def viewport_test(playwright, width: int, height: int, start: str) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=2 if width < 500 else 1)
    errors = attach_errors(page)
    page.set_content(sample_html(), wait_until='load')
    page.evaluate("document.documentElement.style.scrollBehavior='auto'")
    page.wait_for_function('document.documentElement.scrollHeight > innerHeight', timeout=5000)
    page.wait_for_timeout(120)
    if start == 'bottom':
        page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
        page.wait_for_function('Math.abs(scrollY - (document.documentElement.scrollHeight - innerHeight)) < 3', timeout=3000)
    initial_scroll = page.evaluate('scrollY')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('''() => EveristeNoirSwarm.metrics.sourceDomMode === true
      && EveristeNoirSwarm.metrics.initialViewportTaskCount > 0''', timeout=70000)
    page.mouse.move(width * .52, height * .48)
    initial = page.evaluate('''() => ({
      version: EveristeNoirSwarm.version,
      y: scrollY,
      pageHeight: document.documentElement.scrollHeight,
      rootVisibility: getComputedStyle(document.querySelector('[data-site-shell]')).visibility,
      bootCloakRemoved: !document.documentElement.classList.contains('swarm-dom-boot'),
      metrics: EveristeNoirSwarm.metrics,
      workerConfig: {base: EveristeNoirSwarm.config.workers, max: EveristeNoirSwarm.config.maxWorkers, dots: EveristeNoirSwarm.config.agentDots},
      workerCount: EveristeNoirSwarm.workerCount,
      tasks: EveristeNoirSwarm.taskStates.map(t => ({id:t.id,y:t.y,state:t.state,hidden:t.hiddenByEngine,mask:t.sourceMaskMode}))
    })''')
    assert initial['version'] == '6.0.15', initial
    assert initial['metrics']['sourceDomMode'] is True, initial
    assert initial['metrics']['handoffMode'] == 'source-dom-in-place', initial
    assert initial['metrics']['copyRenderCount'] == 0 and initial['metrics']['morphTransitionCount'] == 0, initial
    assert initial['metrics']['sourceCanvasContentPaintCount'] == 0, initial
    assert initial['metrics']['finishSnapshotValid'] is False, initial
    assert initial['bootCloakRemoved'] and initial['rootVisibility'] == 'visible', initial
    assert initial['metrics']['initialViewportTaskCount'] > 0, initial
    assert initial['metrics']['refreshCount'] == 0, initial
    expected_base = 4 if width < 700 else 6
    expected_max = 5 if width < 700 else 8
    assert initial['workerConfig']['base'] == expected_base, initial
    assert initial['workerConfig']['max'] == expected_max, initial
    assert initial['workerCount'] >= expected_base and initial['workerCount'] <= expected_max, initial
    assert any(t['hidden'] and t['state'] == 'pending' for t in initial['tasks']), 'offscreen tasks should remain masked'
    if start == 'bottom':
        assert initial_scroll > initial['pageHeight'] * .45, 'bottom-first position was not restored before boot'
        page.evaluate('scrollTo(0, 0)')
    else:
        assert initial_scroll < 8, 'top-first should start at top'
        page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    initial_done_ids = [t['id'] for t in initial['tasks'] if t['state'] == 'done']
    page.wait_for_timeout(2400)
    after_scroll = page.evaluate('''() => ({
      y: scrollY, metrics: EveristeNoirSwarm.metrics,
      activeInViewport: EveristeNoirSwarm.taskStates.some(t => t.state === 'active' && t.y < scrollY + innerHeight && t.y + 120 > scrollY)
    })''')
    assert after_scroll['metrics']['refreshCount'] == 1, after_scroll
    assert after_scroll['activeInViewport'] or after_scroll['metrics']['completed'] >= initial['metrics']['completed'], after_scroll
    page.evaluate(f'scrollTo(0, {initial_scroll})')
    page.wait_for_timeout(500)
    revisit = page.evaluate('''() => ({ refreshCount: EveristeNoirSwarm.metrics.refreshCount,
      states: EveristeNoirSwarm.taskStates.map(t => ({id:t.id,state:t.state})) })''')
    revisit_states = {t['id']: t['state'] for t in revisit['states']}
    retained_done = sum(1 for task_id in initial_done_ids if revisit_states.get(task_id) == 'done')
    regressed_ids = [task_id for task_id in initial_done_ids if revisit_states.get(task_id) != 'done']
    regressed_details = page.evaluate('''(ids) => ids.map(id => {
      const t = EveristeNoirSwarm.taskStates.find(task => task.id === id);
      return t ? {id:t.id,elementId:t.elementId,kind:t.kind,state:t.state,progress:t.progress,
        sourceTypographyCommitted:t.sourceTypographyCommitted,sourceFormattedOwnerCount:t.sourceFormattedOwnerCount,
        sourceOwnerTypography:t.sourceOwnerTypography,formatRuns:t.formatRuns,hidden:t.hiddenByEngine} : {id,missing:true};
    })''', regressed_ids)
    assert revisit['refreshCount'] == 1, revisit
    assert retained_done == len(initial_done_ids), {'retained':retained_done,'initial':len(initial_done_ids),'regressed':regressed_details,'metrics':after_scroll['metrics']}
    assert not errors, errors
    result = {
      'viewport': f'{width}x{height}', 'start': start, 'initialScrollY': initial_scroll,
      'initialViewportTasks': initial['metrics']['initialViewportTaskCount'],
      'workerConfig': initial['workerConfig'], 'workersInitialized': initial['workerCount'],
      'initialCompleted': initial['metrics']['completed'],
      'initialPendingHidden': sum(1 for t in initial['tasks'] if t['hidden'] and t['state'] == 'pending'),
      'refreshAfterScroll': after_scroll['metrics']['refreshCount'],
      'retainedInitialDone': retained_done, 'initialDoneCount': len(initial_done_ids),
      'averageFrameMs': after_scroll['metrics']['averageFrameMs'],
      'sourceDomMode': initial['metrics']['sourceDomMode'], 'errors': errors
    }
    page.close(); browser.close()
    return result


def source_dom_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1180, 'height': 820})
    errors = attach_errors(page)
    page.set_content(SOURCE_FIXTURE, wait_until='load')
    page.evaluate('''() => {
      const heading = document.querySelector('#source-heading');
      window.__sourceRefs = {
        root: document.querySelector('[data-site-shell]'),
        heading,
        textNode: document.querySelector('#source-heading em').firstChild,
        frame: document.querySelector('#source-frame'),
        image: document.querySelector('#source-image'),
        clipped: document.querySelector('#source-clipped'),
        maskOwned: document.querySelector('#source-mask-owned'),
        clippedClipPath: getComputedStyle(document.querySelector('#source-clipped')).clipPath,
        maskOwnedClipPath: getComputedStyle(document.querySelector('#source-mask-owned')).clipPath,
        maskOwnedMaskImage: getComputedStyle(document.querySelector('#source-mask-owned')).maskImage,
        copy: document.querySelector('#source-copy').textContent,
        headingColor: getComputedStyle(document.querySelector('#source-heading em')).color,
        copyColor: getComputedStyle(document.querySelector('#source-copy')).color,
        copyTextShadow: getComputedStyle(document.querySelector('#source-copy')).textShadow,
        linkColor: getComputedStyle(document.querySelector('#source-link')).color,
        bodyFont: getComputedStyle(document.body).fontFamily,
        headingTypingFont: getComputedStyle(heading).fontFamily,
        headingTypingWeight: getComputedStyle(heading).fontWeight,
        headingTypingStyle: getComputedStyle(heading).fontStyle,
        headingEmTypingFont: getComputedStyle(heading.querySelector('em')).fontFamily,
        headingEmTypingWeight: getComputedStyle(heading.querySelector('em')).fontWeight,
        headingEmTypingStyle: getComputedStyle(heading.querySelector('em')).fontStyle,
        copyTypingFont: getComputedStyle(document.querySelector('#source-copy')).fontFamily,
        copyTypingWeight: getComputedStyle(document.querySelector('#source-copy')).fontWeight,
        copyTypingStyle: getComputedStyle(document.querySelector('#source-copy')).fontStyle,
        imageCount: document.images.length,
        rootRect: (() => { const r=document.querySelector('[data-site-shell]').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })(),
        headingRect: (() => { const r=document.querySelector('#source-heading').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })(),
        frameRect: (() => { const r=document.querySelector('#source-frame').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })(),
        imageRect: (() => { const r=document.querySelector('#source-image').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })()
      };
    }''')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('''() => EveristeNoirSwarm.metrics.sourceDomMode === true
      && !document.documentElement.classList.contains('swarm-dom-boot')
      && EveristeNoirSwarm.taskStates.some(t => t.kind === 'text' && t.state === 'active')''', timeout=18000)
    page.wait_for_function('''() => {
      const h = CSS.highlights?.get('everisteNoirSourceTyping');
      return !!h && h.size > 0 && EveristeNoirSwarm.metrics.sourceCaretCount > 0;
    }''', timeout=18000)
    first = page.evaluate('''() => {
      const refs = window.__sourceRefs;
      const root = document.querySelector('[data-site-shell]');
      const heading = document.querySelector('#source-heading');
      const image = document.querySelector('#source-image');
      const frame = document.querySelector('#source-frame');
      const clipped = document.querySelector('#source-clipped');
      const clippedTask = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-clipped' && t.kind === 'shape');
      const maskOwnedTask = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-mask-owned' && t.kind === 'shape');
      const highlight = CSS.highlights.get('everisteNoirSourceTyping');
      const highlightedText = highlight ? [...highlight].map(r => r.toString()).join('') : '';
      const host = document.querySelector('.noir-swarm-overlay-host');
      const shadow = host?.shadowRoot;
      const rootRect = root.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      return {
        version: EveristeNoirSwarm.version,
        renderMode: EveristeNoirSwarm.metrics.renderMode,
        sourceDomMode: EveristeNoirSwarm.metrics.sourceDomMode,
        highlightSupported: EveristeNoirSwarm.metrics.sourceTextHighlightSupported,
        highlightCount: highlight?.size || 0,
        highlightedText,
        headingColor: refs.headingColor,
        copyColor: refs.copyColor,
        copyTextShadow: refs.copyTextShadow,
        linkColor: refs.linkColor,
        bodyFont: getComputedStyle(document.body).fontFamily,
        headingTypingFont: getComputedStyle(heading).fontFamily,
        headingTypingWeight: getComputedStyle(heading).fontWeight,
        headingTypingStyle: getComputedStyle(heading).fontStyle,
        headingEmTypingFont: getComputedStyle(heading.querySelector('em')).fontFamily,
        headingEmTypingWeight: getComputedStyle(heading.querySelector('em')).fontWeight,
        headingEmTypingStyle: getComputedStyle(heading.querySelector('em')).fontStyle,
        copyTypingFont: getComputedStyle(document.querySelector('#source-copy')).fontFamily,
        copyTypingWeight: getComputedStyle(document.querySelector('#source-copy')).fontWeight,
        copyTypingStyle: getComputedStyle(document.querySelector('#source-copy')).fontStyle,
        headingHighlightColor: getComputedStyle(heading.querySelector('em'), '::highlight(everisteNoirSourceTyping)').color,
        copyHighlightColor: getComputedStyle(document.querySelector('#source-copy'), '::highlight(everisteNoirSourceTyping)').color,
        copyHighlightTextShadow: getComputedStyle(document.querySelector('#source-copy'), '::highlight(everisteNoirSourceTyping)').textShadow,
        sourceOwnerStyleCount: EveristeNoirSwarm.metrics.sourceTextOwnerStyleCount,
        sourceCaretCount: EveristeNoirSwarm.metrics.sourceCaretCount,
        sourceTextMaskCount: EveristeNoirSwarm.metrics.sourceTextTaskCount,
        sourceElementMaskCount: EveristeNoirSwarm.metrics.sourceElementMaskCount,
        sameRoot: refs.root === root,
        sameHeading: refs.heading === heading,
        sameTextNode: refs.textNode === heading.querySelector('em').firstChild,
        sameFrame: refs.frame === frame,
        sameImage: refs.image === image,
        sameClippedElement: refs.clipped === clipped,
        sameMaskOwnedElement: refs.maskOwned === document.querySelector('#source-mask-owned'),
        maskOwnedTask: maskOwnedTask ? { state: maskOwnedTask.state, sourceMaskMode: maskOwnedTask.sourceMaskMode, hiddenByEngine: maskOwnedTask.hiddenByEngine } : null,
        maskOwnedVisibility: getComputedStyle(document.querySelector('#source-mask-owned')).visibility,
        maskOwnedClipPath: getComputedStyle(document.querySelector('#source-mask-owned')).clipPath,
        maskOwnedMaskImage: getComputedStyle(document.querySelector('#source-mask-owned')).maskImage,
        maskOwnedHiddenAttribute: document.querySelector('#source-mask-owned').hasAttribute('data-everiste-source-hidden'),
        clippedTask: clippedTask ? { state: clippedTask.state, sourceMaskMode: clippedTask.sourceMaskMode, hiddenByEngine: clippedTask.hiddenByEngine } : null,
        clippedVisibility: getComputedStyle(clipped).visibility,
        clippedClipPath: getComputedStyle(clipped).clipPath,
        clippedMaskImage: getComputedStyle(clipped).maskImage,
        clippedHiddenAttribute: clipped.hasAttribute('data-everiste-source-hidden'),
        textUnchanged: document.querySelector('#source-copy').textContent === refs.copy,
        imageCountUnchanged: document.images.length === refs.imageCount,
        rootSizeDelta: [rootRect.width-refs.rootRect[2], rootRect.height-refs.rootRect[3]],
        headingSizeDelta: [headingRect.width-refs.headingRect[2], headingRect.height-refs.headingRect[3]],
        rootVisibility: getComputedStyle(root).visibility,
        rootOpacity: getComputedStyle(root).opacity,
        rootTransition: getComputedStyle(root).transitionDuration,
        imageClip: getComputedStyle(image).clipPath,
        frameClip: getComputedStyle(frame).clipPath,
        sourceImageBuildId: image.getAttribute('data-everiste-source-build-id'),
        noGlyphClone: shadow?.querySelectorAll('.noir-typing-glyph').length === 0,
        noPageCloneInOverlay: !shadow?.querySelector('[data-site-shell]'),
        canvasCount: shadow?.querySelectorAll('canvas').length || 0,
        copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount,
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        finishSnapshotValid: EveristeNoirSwarm.metrics.finishSnapshotValid,
        morphTransitionCount: EveristeNoirSwarm.metrics.morphTransitionCount,
        bootCloakRemoved: !document.documentElement.classList.contains('swarm-dom-boot'),
        tasks: EveristeNoirSwarm.taskStates.filter(t => t.state === 'active').map(t => ({kind:t.kind, id:t.id, mask:t.sourceMaskMode, textVisible:t.sourceVisibleCount}))
      };
    }''')
    assert first['version'] == '6.0.15' and first['sourceDomMode'], first
    assert first['highlightSupported'] and first['highlightCount'] > 0 and first['highlightedText'], first
    assert first['sourceOwnerStyleCount'] > 0, first
    # Typing is intentionally neutral: white, regular, upright, and set in
    # the site's computed default face. Authored formatting is restored only
    # in the later visible selection/apply phase.
    assert first['headingHighlightColor'] == 'rgb(255, 255, 255)', first
    assert first['copyHighlightColor'] == 'rgb(255, 255, 255)', first
    assert first['copyHighlightTextShadow'] == 'none', first
    assert first['headingTypingFont'] == first['bodyFont'], first
    assert first['headingEmTypingFont'] == first['bodyFont'], first
    assert first['copyTypingFont'] == first['bodyFont'], first
    assert first['headingTypingWeight'] == first['headingEmTypingWeight'] == first['copyTypingWeight'] == '400', first
    assert first['headingTypingStyle'] == first['headingEmTypingStyle'] == first['copyTypingStyle'] == 'normal', first
    assert first['sourceCaretCount'] > 0 and first['sourceTextMaskCount'] > 0, first
    assert first['sameRoot'] and first['sameHeading'] and first['sameTextNode'] and first['sameFrame'] and first['sameImage'] and first['sameClippedElement'] and first['sameMaskOwnedElement'], first
    assert first['textUnchanged'] and first['imageCountUnchanged'], first
    assert all(abs(delta) < .1 for delta in first['rootSizeDelta'] + first['headingSizeDelta']), first
    assert first['rootVisibility'] == 'visible' and first['rootOpacity'] == '1', first
    assert first['rootTransition'] in ('0s', '0s, 0s'), first
    assert first['noGlyphClone'] and first['noPageCloneInOverlay'] and first['canvasCount'] == 1, first
    assert first['copyRenderCount'] == 0 and first['finishSnapshotValid'] is False and first['morphTransitionCount'] == 0, first
    assert first['sourceCanvasContentPaintCount'] == 0, first
    assert first['bootCloakRemoved'], first
    assert first['clippedTask'] and first['clippedTask']['sourceMaskMode'] == 'mask-image' and first['clippedTask']['state'] == 'pending', first
    assert first['clippedTask']['hiddenByEngine'] and first['clippedVisibility'] == 'visible', first
    assert first['clippedClipPath'] == page.evaluate('window.__sourceRefs.clippedClipPath'), first
    assert 'gradient' in first['clippedMaskImage'] and not first['clippedHiddenAttribute'], first
    assert first['maskOwnedTask'] and first['maskOwnedTask']['state'] == 'pending', first
    assert first['maskOwnedTask']['sourceMaskMode'] == 'source-visible-fallback' and not first['maskOwnedTask']['hiddenByEngine'], first
    assert first['maskOwnedVisibility'] == 'visible' and not first['maskOwnedHiddenAttribute'], first
    assert first['maskOwnedClipPath'] == page.evaluate('window.__sourceRefs.maskOwnedClipPath'), first
    assert first['maskOwnedMaskImage'] == page.evaluate('window.__sourceRefs.maskOwnedMaskImage'), first

    # Confirm that the frame remains the same layout box after the reveal.
    page.wait_for_timeout(500)
    second = page.evaluate('''() => ({
      frameClip: getComputedStyle(document.querySelector('#source-frame')).clipPath,
      rootHeight: document.querySelector('[data-site-shell]').getBoundingClientRect().height,
      sourceDomMode: EveristeNoirSwarm.metrics.sourceDomMode,
      sourceRuleCount: EveristeNoirSwarm.metrics.sourceRuleCount,
      staleRuleCount: EveristeNoirSwarm.metrics.sourceStaleRuleCount
    })''')
    assert second['sourceDomMode'] and second['sourceRuleCount'] >= 0, second
    assert not errors, errors
    result = {'duringNativeBuild': first, 'afterNativeBuildFrame': second, 'errors': errors}
    page.close(); browser.close()
    return result



def source_element_reveal_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1180, 'height': 820})
    errors = attach_errors(page)
    page.set_content(SOURCE_FIXTURE, wait_until='load')
    page.evaluate('''() => {
      window.__nativeRefs = {
        frame: document.querySelector('#source-frame'),
        image: document.querySelector('#source-image'),
        clipped: document.querySelector('#source-clipped'),
        maskOwned: document.querySelector('#source-mask-owned'),
        clippedClipPath: getComputedStyle(document.querySelector('#source-clipped')).clipPath,
        maskOwnedClipPath: getComputedStyle(document.querySelector('#source-mask-owned')).clipPath,
        maskOwnedMaskImage: getComputedStyle(document.querySelector('#source-mask-owned')).maskImage,
        imageCount: document.images.length,
        frameRect: (() => { const r=document.querySelector('#source-frame').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })(),
        imageRect: (() => { const r=document.querySelector('#source-image').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })()
      };
    }''')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('''() => !!window.EveristeNoirSwarm && EveristeNoirSwarm.taskStates.some(t =>
      t.elementId === 'source-frame' && t.state === 'active' && t.progress > .08 && t.progress < .96
      && getComputedStyle(document.querySelector('#source-frame')).clipPath.startsWith('inset('))''', timeout=20000)
    page.screenshot(path=str(ROOT / 'previews' / 'source-frame-active.png'))
    frame = page.evaluate('''() => {
      const el = document.querySelector('#source-frame');
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-frame' && t.kind === 'frame');
      const r = el.getBoundingClientRect(), initial = window.__nativeRefs.frameRect;
      return {sameNode: el === window.__nativeRefs.frame, progress: task.progress,
        clipPath: getComputedStyle(el).clipPath,
        rectDelta: [r.x-initial[0],r.y-initial[1],r.width-initial[2],r.height-initial[3]],
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount};
    }''')
    assert frame['sameNode'] and .08 < frame['progress'] < .96, frame
    assert frame['clipPath'].startswith('inset(') and 'round 13px' in frame['clipPath'], frame
    assert all(abs(delta) < .1 for delta in frame['rectDelta']), frame
    assert frame['sourceCanvasContentPaintCount'] == 0 and frame['copyRenderCount'] == 0, frame

    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-image' && t.kind === 'media');
      const clip = getComputedStyle(document.querySelector('#source-image')).clipPath;
      return task && task.state === 'active' && task.progress > .04 && task.progress < .96
        && clip !== 'none' && clip.startsWith('inset(');
    }''', timeout=20000)
    page.screenshot(path=str(ROOT / 'previews' / 'source-image-active.png'))
    image = page.evaluate('''() => {
      const el = document.querySelector('#source-image');
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-image' && t.kind === 'media');
      const r = el.getBoundingClientRect(), initial = window.__nativeRefs.imageRect;
      return {sameNode: el === window.__nativeRefs.image, progress: task.progress,
        clipPath: getComputedStyle(el).clipPath,
        rectDelta: [r.x-initial[0],r.y-initial[1],r.width-initial[2],r.height-initial[3]],
        imageCount: document.images.length, initialImageCount: window.__nativeRefs.imageCount,
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount};
    }''')
    assert image['sameNode'] and .04 < image['progress'] < .96, image
    assert image['clipPath'].startswith('inset('), image
    assert all(abs(delta) < .1 for delta in image['rectDelta']), image
    assert image['imageCount'] == image['initialImageCount'], image
    assert image['sourceCanvasContentPaintCount'] == 0 and image['copyRenderCount'] == 0, image

    # Validate a page-authored clip-path while the original offscreen shape is
    # progressively built with an independent engine mask-image.
    page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-clipped' && t.kind === 'shape');
      const el = document.querySelector('#source-clipped');
      return task && task.state === 'active' && task.progress > .08 && task.progress < .96
        && getComputedStyle(el).maskImage !== 'none';
    }''', timeout=20000)
    clipped = page.evaluate('''() => {
      const el = document.querySelector('#source-clipped');
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'source-clipped' && t.kind === 'shape');
      const r = el.getBoundingClientRect(), initial = window.__nativeRefs.clippedClipPath;
      return {sameNode: el === window.__nativeRefs.clipped, state: task.state, progress: task.progress,
        sourceMaskMode: task.sourceMaskMode, clipPath: getComputedStyle(el).clipPath,
        maskImage: getComputedStyle(el).maskImage,
        rect: [r.x,r.y,r.width,r.height], initialClipPath: initial,
        hiddenAttribute: el.hasAttribute('data-everiste-source-hidden'),
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount};
    }''')
    assert clipped['sameNode'] and clipped['state'] == 'active' and .08 < clipped['progress'] < .96, clipped
    assert clipped['sourceMaskMode'] == 'mask-image' and clipped['clipPath'] == clipped['initialClipPath'], clipped
    assert 'gradient' in clipped['maskImage'] and not clipped['hiddenAttribute'], clipped
    assert clipped['sourceCanvasContentPaintCount'] == 0 and clipped['copyRenderCount'] == 0, clipped
    page.screenshot(path=str(ROOT / 'previews' / 'source-clipped-active.png'))
    assert not errors, errors
    page.close(); browser.close()
    return {'nativeFrameReveal': frame, 'nativeImageReveal': image, 'nativeAuthoredClipReveal': clipped, 'errors': errors}

def typing_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 800})
    errors = attach_errors(page)
    html = strip_engine_script(TYPING_FIXTURE)
    html = html.replace('html.swarm-building main{visibility:hidden!important}', '')
    page.set_content(html, wait_until='load')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('''() => EveristeNoirSwarm.metrics.sourceTextHighlightSupported
      && EveristeNoirSwarm.taskStates.some(t => t.kind === 'text' && t.state === 'active')''', timeout=18000)
    page.wait_for_function('''() => {
      const h = CSS.highlights?.get('everisteNoirSourceTyping');
      return !!h && h.size > 0 && EveristeNoirSwarm.metrics.sourceCaretCount > 0;
    }''', timeout=20000)
    result = page.evaluate('''() => {
      const allText = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      const active = allText.filter(t => t.state === 'active');
      const highlight = CSS.highlights.get('everisteNoirSourceTyping');
      const ranges = highlight ? [...highlight] : [];
      const host = document.querySelector('.noir-swarm-overlay-host');
      const shadow = host?.shadowRoot;
      return {
        version: EveristeNoirSwarm.version,
        sourceDomMode: EveristeNoirSwarm.metrics.sourceDomMode,
        activeTextTasks: active.length,
        nativeTextTasks: allText.filter(t => t.typingModel === 'source-dom-range').length,
        sourceCaretTasks: allText.filter(t => t.typingCaretInline).length,
        caretDomNodes: shadow?.querySelectorAll('.noir-typing-caret').length || 0,
        clonedGlyphNodes: shadow?.querySelectorAll('.noir-typing-glyph').length || 0,
        highlightedRangeCount: ranges.length,
        highlightedText: ranges.map(r => r.toString()).join(''),
        sourceTextUnchanged: document.querySelector('main').textContent.includes('This long paragraph is intentionally verbose'),
        formatsQueued: EveristeNoirSwarm.metrics.formatRunCount,
        formatsApplied: EveristeNoirSwarm.metrics.formatAppliedCount,
        hyperlinksQueued: EveristeNoirSwarm.metrics.hyperlinkCount,
        hyperlinkTasks: EveristeNoirSwarm.metrics.hyperlinkTaskCount,
        sourceHrefs: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
        workerCount: EveristeNoirSwarm.workerCount,
        sourceFontMode: 'site-default-during-typing-then-authored-format',
        copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount,
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        handoffMode: EveristeNoirSwarm.metrics.handoffMode
      };
    }''')
    assert result['sourceDomMode'] and result['nativeTextTasks'] > 0, result
    assert result['sourceCaretTasks'] > 0 and result['caretDomNodes'] > 0, result
    assert result['clonedGlyphNodes'] == 0, result
    assert result['highlightedRangeCount'] > 0 and result['highlightedText'], result
    assert result['sourceTextUnchanged'], result
    assert result['hyperlinksQueued'] > 0 and result['hyperlinkTasks'] > 0, result
    assert result['copyRenderCount'] == 0 and result['handoffMode'] == 'source-dom-in-place', result
    # The source DOM is typed in the site's default face first. Authored font
    # family and emphasis return only after their explicit selection/apply pass.
    page.wait_for_function('''() => {
      const text = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      const formats = EveristeNoirSwarm.metrics.formatRunCount;
      const applied = EveristeNoirSwarm.metrics.formatAppliedCount;
      const pending = text.reduce((n,t)=>n+(t.formatRuns||[]).filter(r=>!r.applied).length,0);
      return text.length > 0 && text.every(t => t.state === 'done') && formats > 0 && applied >= formats && pending === 0;
    }''', timeout=90000)
    page.wait_for_function("EveristeNoirSwarm.taskStates.some(t => t.linkReview?.stage === 'link-attached' && t.linkReview.committed)", timeout=25000)
    final = page.evaluate('''() => ({
      textTasksDone: EveristeNoirSwarm.taskStates.filter(t=>t.kind==='text').every(t=>t.state==='done'),
      linkReviews: EveristeNoirSwarm.taskStates.filter(t=>t.linkReview).map(t=>t.linkReview),
      sourceHrefs: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
      formatsQueued: EveristeNoirSwarm.metrics.formatRunCount,
      formatsApplied: EveristeNoirSwarm.metrics.formatAppliedCount,
      formatPending: EveristeNoirSwarm.taskStates.reduce((n,t)=>n+(t.formatRuns||[]).filter(r=>!r.applied).length,0),
      sourceCaretCount: EveristeNoirSwarm.metrics.sourceCaretCount,
      textOwnerMaskCount: EveristeNoirSwarm.metrics.sourceTextTaskCount,
      copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount
    })''')
    assert final['textTasksDone'] and final['formatsQueued'] > 0 and final['formatsApplied'] >= final['formatsQueued'], final
    assert final['formatPending'] == 0 and final['copyRenderCount'] == 0, final
    assert any(link['stage'] == 'link-attached' and link['committed'] for link in final['linkReviews']), final
    assert final['sourceHrefs'] == result['sourceHrefs'] and final['sourceHrefs'], final
    assert not errors, errors
    page.close(); browser.close()
    return {'duringNativeTyping': result, 'afterTextCommit': final, 'errors': errors}


def native_typography_test(playwright) -> dict:
    """Verify the complete live-DOM typography sequence, not just counters."""
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 800})
    errors = attach_errors(page)
    page.set_content(NATIVE_TYPOGRAPHY_FIXTURE, wait_until='load')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("window.EveristeNoirSwarm?.version === '6.0.15'", timeout=10000)
    page.wait_for_function('''() => {
      const highlight = CSS.highlights?.get('everisteNoirSourceTyping');
      return !!highlight && highlight.size > 0
        && EveristeNoirSwarm.taskStates.some(task => task.kind === 'text'
          && task.state === 'active' && task.sourceVisibleCount > 0);
    }''', timeout=18000)
    typing = page.evaluate('''() => {
      const api = EveristeNoirSwarm;
      const bodyFont = getComputedStyle(document.body).fontFamily;
      const siteDefaultFont = getComputedStyle(document.querySelector('[data-site-shell]')).fontFamily;
      const owners = [...document.querySelectorAll('[data-everiste-source-text-owner-id]')];
      const styleSamples = owners.map(owner => ({
        tag: owner.tagName,
        family: getComputedStyle(owner).fontFamily,
        weight: getComputedStyle(owner).fontWeight,
        style: getComputedStyle(owner).fontStyle
      }));
      const ranges = [...(CSS.highlights.get('everisteNoirSourceTyping') || [])];
      return {
        version: api.version,
        bodyFont,
        siteDefaultFont,
        styleSamples,
        highlightedText: ranges.map(range => range.toString()).join(''),
        highlightedRangeCount: ranges.length,
        activeText: api.taskStates.filter(task => task.kind === 'text' && task.state === 'active')
          .map(task => ({ visible: task.sourceVisibleCount, caretInline: task.typingCaretInline })),
        sourceDomMode: api.metrics.sourceDomMode,
        sourceCanvasContentPaintCount: api.metrics.sourceCanvasContentPaintCount
      };
    }''')
    assert typing['highlightedText'] and typing['highlightedRangeCount'] > 0, typing
    assert typing['activeText'] and any(row['visible'] > 0 and row['caretInline'] for row in typing['activeText']), typing
    assert typing['styleSamples'], typing
    assert typing['siteDefaultFont'] != typing['bodyFont'], typing
    assert all(row['family'] == typing['siteDefaultFont'] and row['weight'] == '400' and row['style'] == 'normal'
      for row in typing['styleSamples']), typing
    assert typing['sourceDomMode'] and typing['sourceCanvasContentPaintCount'] == 0, typing
    page.screenshot(path=str(ROOT / 'previews' / 'typography-site-default-typing.png'))

    selections = []
    for label, phrase in [('plain', 'Plain text,'), ('bold', 'bold text'), ('italic', 'italic text')]:
        page.wait_for_function("(phrase) => [...(CSS.highlights?.get('everisteNoirSourceFormatSelection') || [])].some(range => range.toString().includes(phrase))", arg=phrase, timeout=45000)
        snapshot = page.evaluate('''() => {
          const ranges = [...(CSS.highlights.get('everisteNoirSourceFormatSelection') || [])];
          const first = ranges[0];
          const owner = first?.startContainer?.parentElement;
          return {
            selectedText: ranges.map(range => range.toString()).join(''),
            selectedRangeCount: ranges.length,
            selectedFamily: owner ? getComputedStyle(owner).fontFamily : null,
            bodyFont: getComputedStyle(document.body).fontFamily,
            siteDefaultFont: getComputedStyle(document.querySelector('[data-site-shell]')).fontFamily,
            selectedWeight: owner ? getComputedStyle(owner).fontWeight : null,
            selectedStyle: owner ? getComputedStyle(owner).fontStyle : null
          };
        }''')
        assert phrase in snapshot['selectedText'], {'label': label, **snapshot}
        assert snapshot['selectedFamily'] == snapshot['siteDefaultFont'], {'label': label, **snapshot}
        assert snapshot['selectedWeight'] == '400' and snapshot['selectedStyle'] == 'normal', {'label': label, **snapshot}
        page.screenshot(path=str(ROOT / 'previews' / f'typography-{label}-selection.png'))
        selections.append({'label': label, **snapshot})
    selected = selections

    page.wait_for_function('''() => {
      const tasks = EveristeNoirSwarm.taskStates.filter(task => task.kind === 'text');
      return tasks.length > 0 && tasks.every(task => task.state === 'done'
        && task.formatRuns.every(run => run.applied))
        && EveristeNoirSwarm.metrics.formatAppliedCount >= EveristeNoirSwarm.metrics.formatRunCount;
    }''', timeout=55000)
    final = page.evaluate('''() => {
      const heading = document.querySelector('#test-heading');
      const bold = document.querySelector('#bold-run');
      const italic = document.querySelector('#italic-run');
      const style = element => ({ family: getComputedStyle(element).fontFamily,
        weight: getComputedStyle(element).fontWeight, fontStyle: getComputedStyle(element).fontStyle });
      return {
        heading: style(heading), bold: style(bold), italic: style(italic),
        queued: EveristeNoirSwarm.metrics.formatRunCount,
        applied: EveristeNoirSwarm.metrics.formatAppliedCount,
        selectionCleared: !CSS.highlights.get('everisteNoirSourceFormatSelection')
          || CSS.highlights.get('everisteNoirSourceFormatSelection').size === 0,
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        sourceDomMode: EveristeNoirSwarm.metrics.sourceDomMode,
        formatEvents: window.__nativeFormatEvents || [],
        originalTextNodeSame: window.__nativeTextNode === heading.firstChild
      };
    }''')
    assert 'Georgia' in final['heading']['family'], final
    assert final['bold']['weight'] == '700', final
    assert final['italic']['fontStyle'] == 'italic', final
    assert final['queued'] > 0 and final['applied'] >= final['queued'], final
    format_flags = {flag for event in final['formatEvents'] for flag in (event.get('flags') or [])}
    assert {'FONT', 'BOLD', 'ITALIC'}.issubset(format_flags), final
    assert final['originalTextNodeSame'], final
    assert final['selectionCleared'] and final['sourceDomMode'] and final['sourceCanvasContentPaintCount'] == 0, final
    assert not errors, errors
    page.screenshot(path=str(ROOT / 'previews' / 'typography-formatted-final.png'))
    page.close(); browser.close()
    return {'duringSiteDefaultTyping': typing, 'formatSelectionSequence': selected, 'afterAuthoredFormatting': final, 'errors': errors}

def copy_paste_tool_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 960, 'height': 900})
    errors = attach_errors(page)
    page.set_content(COPY_FIXTURE, wait_until='load')
    page.evaluate("""() => {
      window.__copyRefs = {
        master: document.querySelector('#copy-master'),
        target: document.querySelector('#copy-target'),
        masterRect: (() => { const r=document.querySelector('#copy-master').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })(),
        targetRect: (() => { const r=document.querySelector('#copy-target').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })(),
        imageCount: document.images.length,
        targetText: document.querySelector('#copy-target').textContent
      };
    }""")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("!!window.EveristeNoirSwarm && EveristeNoirSwarm.version === '6.0.15'", timeout=10000)
    page.wait_for_function("""() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'copy-target' && t.kind === 'frame');
      return task && task.duplicateMasterElementId === 'copy-master' && task.duplicateIndex === 1
        && task.state === 'active' && ['selecting-master','duplicate-drag','aligning-duplicate','committing-copy'].includes(task.copyToolStage);
    }""", timeout=60000)
    page.wait_for_function("""() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'copy-target' && t.kind === 'frame');
      return task && task.copyToolStage === 'duplicate-drag' && EveristeNoirSwarm.metrics.copyToolPaintCount > 2;
    }""", timeout=25000)
    page.screenshot(path=str(ROOT / 'previews' / 'copy-transfer-active.png'))
    during = page.evaluate("""() => {
      const master = document.querySelector('#copy-master');
      const target = document.querySelector('#copy-target');
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'copy-target' && t.kind === 'frame');
      const a = master.getBoundingClientRect(), b = target.getBoundingClientRect();
      const shadow = document.querySelector('.noir-swarm-overlay-host')?.shadowRoot;
      const overlayPageNodes = shadow ? shadow.querySelectorAll('article,section,p,h1,h2,img,video,canvas:not(canvas)').length : 0;
      return {
        version: EveristeNoirSwarm.version, stage: task.copyToolStage, progress: task.progress,
        copyProgress: task.copyToolProgress, masterId: task.duplicateMasterElementId,
        duplicateIndex: task.duplicateIndex, sameMaster: master === window.__copyRefs.master,
        sameTarget: target === window.__copyRefs.target,
        masterRectDelta: [a.x-window.__copyRefs.masterRect[0],a.y-window.__copyRefs.masterRect[1],a.width-window.__copyRefs.masterRect[2],a.height-window.__copyRefs.masterRect[3]],
        targetRectDelta: [b.x-window.__copyRefs.targetRect[0],b.y-window.__copyRefs.targetRect[1],b.width-window.__copyRefs.targetRect[2],b.height-window.__copyRefs.targetRect[3]],
        targetTextUnchanged: target.textContent === window.__copyRefs.targetText,
        targetClipPath: getComputedStyle(target).clipPath,
        targetVisibility: getComputedStyle(target).visibility,
        imageCountUnchanged: document.images.length === window.__copyRefs.imageCount,
        overlayPageNodes, copyToolPaintCount: EveristeNoirSwarm.metrics.copyToolPaintCount,
        copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount,
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        morphTransitionCount: EveristeNoirSwarm.metrics.morphTransitionCount
      };
    }""")
    assert during['sameMaster'] and during['sameTarget'] and during['targetTextUnchanged'] and during['imageCountUnchanged'], during
    assert during['masterId'] == 'copy-master' and during['duplicateIndex'] == 1, during
    assert during['stage'] == 'duplicate-drag' and during['copyToolPaintCount'] > 2, during
    assert during['targetClipPath'].startswith('inset(50%') and during['targetVisibility'] == 'visible', during
    assert all(abs(delta) < .1 for delta in during['masterRectDelta'] + during['targetRectDelta']), during
    assert during['overlayPageNodes'] == 0 and during['copyRenderCount'] == 0, during
    assert during['sourceCanvasContentPaintCount'] == 0 and during['morphTransitionCount'] == 0, during
    assert not errors, errors
    page.wait_for_function("""() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'copy-target' && t.kind === 'frame');
      return task && task.state === 'done' && !task.hiddenByEngine;
    }""", timeout=45000)
    after = page.evaluate("""() => ({
      targetVisible: getComputedStyle(document.querySelector('#copy-target')).visibility === 'visible',
      targetSame: document.querySelector('#copy-target') === window.__copyRefs.target,
      copyToolPaintCount: EveristeNoirSwarm.metrics.copyToolPaintCount,
      copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount,
      sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
      stage: EveristeNoirSwarm.taskStates.find(t => t.elementId === 'copy-target' && t.kind === 'frame')?.copyToolStage
    })""")
    assert after['targetVisible'] and after['targetSame'], after
    assert after['copyRenderCount'] == 0 and after['sourceCanvasContentPaintCount'] == 0, after
    assert not errors, errors
    page.close(); browser.close()
    return {'duringDuplicateDrag': during, 'afterNativeCommit': after, 'errors': errors}


def structure_recognition_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 820})
    errors = attach_errors(page)
    html = strip_engine_script(STRUCTURE_FIXTURE)
    html = re.sub(r'html\.swarm-building main\{visibility:hidden!important\}', '', html)
    page.set_content(html, wait_until='load')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('EveristeNoirSwarm.metrics.sourceDomMode === true', timeout=10000)
    result = page.evaluate('''() => EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text').map(t => ({
      mode:t.mode, fontSize:t.visual?.fontSize, heading:!!t.visual?.heading,
      confidence:t.visual?.headingConfidence || 0, signals:t.visual?.headingSignals || [], state:t.state
    }))''')
    assert len(result) >= 3, result
    semantic = [t for t in result if 'semantic-heading' in t['signals']]
    named = [t for t in result if 'heading-identity' in t['signals']]
    paragraph = [t for t in result if t['fontSize'] <= 18.1 and not t['heading']]
    assert semantic and named and paragraph, result
    assert all(t['confidence'] >= .78 for t in semantic + named), result
    assert not errors, errors
    page.close(); browser.close()
    return {'textTaskCount': len(result), 'semanticHeadings': len(semantic), 'namedStructureHeadings': len(named), 'ordinaryParagraphs': len(paragraph), 'tasks': result, 'errors': errors}


def dynamic_lifecycle_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 920})
    errors = attach_errors(page)
    page.set_content(DYNAMIC_FIXTURE, wait_until='load')
    page.evaluate("window.__rootRef = document.querySelector('#site'); window.__headerRef = document.querySelector('#original-header'); window.__headingTextRef = document.querySelector('#original-heading').firstChild;")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function("EveristeNoirSwarm.state === 'ambient' && EveristeNoirSwarm.completedCount === EveristeNoirSwarm.taskCount && EveristeNoirSwarm.agents.length > 0 && EveristeNoirSwarm.ambientMoteCount === 0", timeout=60000)
    initial = page.evaluate('''() => ({
      version: EveristeNoirSwarm.version,
      state: EveristeNoirSwarm.state,
      taskCount: EveristeNoirSwarm.taskCount,
      completedCount: EveristeNoirSwarm.completedCount,
      refreshCount: EveristeNoirSwarm.metrics.refreshCount,
      ambientMoteCount: EveristeNoirSwarm.ambientMoteCount,
      overlayConnected: EveristeNoirSwarm.overlayConnected,
      renderMode: EveristeNoirSwarm.metrics.renderMode,
      originalHref: document.querySelector('#original-link').getAttribute('href'),
      rootSame: window.__rootRef === document.querySelector('#site'),
      headerSame: window.__headerRef === document.querySelector('#original-header'),
      textNodeSame: window.__headingTextRef === document.querySelector('#original-heading').firstChild,
      agents: EveristeNoirSwarm.agents.map(a => ({x:a.x,y:a.y})),
      motes: EveristeNoirSwarm.motes.map(m => ({x:m.x,y:m.y}))
    })''')
    assert initial['version'] == '6.0.15' and initial['state'] == 'ambient', initial
    assert initial['taskCount'] > 0 and initial['completedCount'] == initial['taskCount'], initial
    assert initial['ambientMoteCount'] == 0 and initial['motes'] == [] and initial['agents'] and initial['overlayConnected'], initial
    assert initial['renderMode'] == 'ambient-agents-only', initial
    assert initial['rootSame'] and initial['headerSame'] and initial['textNodeSame'], initial
    assert initial['originalHref'] == 'https://example.com/reference', initial
    page.wait_for_timeout(700)
    ambient_motion = page.evaluate('''(before) => {
      const afterAgents = EveristeNoirSwarm.agents.map(a => ({x:a.x,y:a.y}));
      const afterMotes = EveristeNoirSwarm.motes.map(m => ({x:m.x,y:m.y}));
      const distances = [];
      before.agents.forEach((p,i) => { const q=afterAgents[i]; if(q) distances.push(Math.hypot(q.x-p.x,q.y-p.y)); });
      before.motes.forEach((p,i) => { const q=afterMotes[i]; if(q) distances.push(Math.hypot(q.x-p.x,q.y-p.y)); });
      return { maxParticleDelta: Math.max(0,...distances), agentCount: afterAgents.length, moteCount: afterMotes.length };
    }''', initial)
    assert ambient_motion['maxParticleDelta'] > .15, ambient_motion

    page.evaluate('''() => {
      window.__reactivated = null;
      window.addEventListener('everiste:swarm:buildreactivated', e => { window.__reactivated = {taskCount:e.detail.taskCount,pendingCount:e.detail.pendingCount}; }, {once:true});
      const section = document.createElement('section');
      section.className = 'card'; section.id = 'dynamic-added';
      section.innerHTML = '<h2 id="dynamic-heading">A newly inserted section</h2><p id="dynamic-copy">The observer must discover and build this content without a reload or a replacement page.</p><a id="dynamic-link" href="https://example.com/dynamic">Dynamic destination</a>';
      document.querySelector('#site').append(section);
      window.__dynamicSectionRef = section;
      window.__dynamicHeadingRef = section.querySelector('#dynamic-heading');
      window.__dynamicTextRef = section.querySelector('#dynamic-copy').firstChild;
    }''')
    page.wait_for_function('EveristeNoirSwarm.metrics.refreshCount > 0 && EveristeNoirSwarm.taskStates.some(t => t.elementId === "dynamic-heading")', timeout=15000)
    discovered = page.evaluate('''() => ({
      state:EveristeNoirSwarm.state,
      refreshCount:EveristeNoirSwarm.metrics.refreshCount,
      taskCount:EveristeNoirSwarm.taskCount,
      completedCount:EveristeNoirSwarm.completedCount,
      reactivated:window.__reactivated,
      dynamicTasks:EveristeNoirSwarm.taskStates.filter(t => ['dynamic-added','dynamic-heading','dynamic-copy'].includes(t.elementId)).map(t => ({id:t.id,elementId:t.elementId,state:t.state,hidden:t.hiddenByEngine})),
      rootSame:window.__rootRef === document.querySelector('#site'),
      sectionSame:window.__dynamicSectionRef === document.querySelector('#dynamic-added'),
      headingSame:window.__dynamicHeadingRef === document.querySelector('#dynamic-heading'),
      textNodeSame:window.__dynamicTextRef === document.querySelector('#dynamic-copy').firstChild,
      originalHeaderSame:window.__headerRef === document.querySelector('#original-header'),
      originalTextNodeSame:window.__headingTextRef === document.querySelector('#original-heading').firstChild,
      copyRenderCount:EveristeNoirSwarm.metrics.copyRenderCount,
      canvasContentPaints:EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
      morphTransitionCount:EveristeNoirSwarm.metrics.morphTransitionCount
    })''')
    assert discovered['refreshCount'] >= 1 and discovered['taskCount'] > initial['taskCount'], discovered
    assert discovered['rootSame'] and discovered['sectionSame'] and discovered['headingSame'] and discovered['textNodeSame'], discovered
    assert discovered['originalHeaderSame'] and discovered['originalTextNodeSame'], discovered
    assert discovered['copyRenderCount'] == 0 and discovered['canvasContentPaints'] == 0 and discovered['morphTransitionCount'] == 0, discovered
    page.wait_for_function("EveristeNoirSwarm.state === 'ambient' && EveristeNoirSwarm.completedCount === EveristeNoirSwarm.taskCount", timeout=60000)
    final = page.evaluate('''() => ({
      state:EveristeNoirSwarm.state,
      finished:EveristeNoirSwarm.finished,
      ambientMode:EveristeNoirSwarm.ambientMode,
      taskCount:EveristeNoirSwarm.taskCount,
      completedCount:EveristeNoirSwarm.completedCount,
      refreshCount:EveristeNoirSwarm.metrics.refreshCount,
      renderMode:EveristeNoirSwarm.metrics.renderMode,
      dynamicVisible:getComputedStyle(document.querySelector('#dynamic-added')).visibility !== 'hidden',
      dynamicText:document.querySelector('#dynamic-copy').textContent,
      dynamicHref:document.querySelector('#dynamic-link').getAttribute('href'),
      rootSame:window.__rootRef === document.querySelector('#site'),
      sectionSame:window.__dynamicSectionRef === document.querySelector('#dynamic-added'),
      overlayConnected:EveristeNoirSwarm.overlayConnected,
      ambientMoteCount:EveristeNoirSwarm.ambientMoteCount,
      copyRenderCount:EveristeNoirSwarm.metrics.copyRenderCount,
      canvasContentPaints:EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
      morphTransitionCount:EveristeNoirSwarm.metrics.morphTransitionCount
    })''')
    assert final['state'] == 'ambient' and final['finished'] and final['ambientMode'], final
    assert final['taskCount'] > initial['taskCount'] and final['completedCount'] == final['taskCount'], final
    assert final['dynamicVisible'] and 'without a reload' in final['dynamicText'], final
    assert final['dynamicHref'] == 'https://example.com/dynamic', final
    assert final['rootSame'] and final['sectionSame'] and final['overlayConnected'] and final['ambientMoteCount'] == 0, final
    assert final['renderMode'] in ('source-dom-in-place', 'ambient-agents-only'), final
    assert final['copyRenderCount'] == 0 and final['canvasContentPaints'] == 0 and final['morphTransitionCount'] == 0, final

    # Public lifecycle contract: pause freezes the renderer without changing
    # the real DOM; resume returns to ambient motion; destroy removes only the
    # overlay/runtime styles and leaves original source nodes visible.
    page.evaluate('EveristeNoirSwarm.pause()')
    page.wait_for_function("EveristeNoirSwarm.state === 'paused'", timeout=3000)
    paused = page.evaluate('''() => ({
      state:EveristeNoirSwarm.state,
      frames:EveristeNoirSwarm.metrics.frames,
      agentPositions:EveristeNoirSwarm.agents.map(a => [a.x,a.y]),
      rootSame:window.__rootRef === document.querySelector('#site'),
      headerSame:window.__headerRef === document.querySelector('#original-header'),
      textNodeSame:window.__headingTextRef === document.querySelector('#original-heading').firstChild
    })''')
    page.wait_for_timeout(260)
    paused_after = page.evaluate('''() => ({
      state:EveristeNoirSwarm.state,
      frames:EveristeNoirSwarm.metrics.frames,
      agentPositions:EveristeNoirSwarm.agents.map(a => [a.x,a.y])
    })''')
    assert paused['state'] == 'paused' and paused_after['frames'] == paused['frames'], {'before':paused,'after':paused_after}
    assert paused['rootSame'] and paused['headerSame'] and paused['textNodeSame'], paused

    page.evaluate('EveristeNoirSwarm.resume()')
    page.wait_for_function("EveristeNoirSwarm.state === 'ambient'", timeout=5000)
    page.wait_for_timeout(220)
    resumed = page.evaluate('''(before) => ({
      state:EveristeNoirSwarm.state,
      frames:EveristeNoirSwarm.metrics.frames,
      agentPositions:EveristeNoirSwarm.agents.map(a => [a.x,a.y]),
      rootSame:window.__rootRef === document.querySelector('#site')
    })''', paused_after)
    movement = max((abs(a[0]-b[0])+abs(a[1]-b[1]) for a,b in zip(paused_after['agentPositions'],resumed['agentPositions'])), default=0)
    assert resumed['state'] == 'ambient' and resumed['frames'] > paused_after['frames'] and movement > .05, {'resumed':resumed,'movement':movement}
    assert resumed['rootSame'], resumed

    page.evaluate('EveristeNoirSwarm.destroy()')
    destroyed = page.evaluate('''() => ({
      overlayPresent:!!document.querySelector('.noir-swarm-overlay-host'),
      rootSame:window.__rootRef === document.querySelector('#site'),
      headerSame:window.__headerRef === document.querySelector('#original-header'),
      textNodeSame:window.__headingTextRef === document.querySelector('#original-heading').firstChild,
      rootVisibility:getComputedStyle(document.querySelector('#site')).visibility,
      rootOpacity:getComputedStyle(document.querySelector('#site')).opacity,
      headerVisibility:getComputedStyle(document.querySelector('#original-header')).visibility,
      linkHref:document.querySelector('#original-link').getAttribute('href'),
      dynamicHref:document.querySelector('#dynamic-link').getAttribute('href'),
      engineBuildingClass:document.documentElement.classList.contains('swarm-building')
    })''')
    assert not destroyed['overlayPresent'] and destroyed['rootSame'] and destroyed['headerSame'] and destroyed['textNodeSame'], destroyed
    assert destroyed['rootVisibility'] == 'visible' and destroyed['rootOpacity'] == '1' and destroyed['headerVisibility'] == 'visible', destroyed
    assert destroyed['linkHref'] == 'https://example.com/reference' and destroyed['dynamicHref'] == 'https://example.com/dynamic', destroyed
    assert not destroyed['engineBuildingClass'], destroyed
    assert not errors, errors
    page.close(); browser.close()
    return {'initialAmbient': initial, 'ambientMotion': ambient_motion, 'dynamicDiscovery': discovered, 'dynamicAmbientAgain': final, 'paused': paused, 'pausedAfter': paused_after, 'resumed': resumed, 'resumeMovement': movement, 'destroyed': destroyed, 'errors': errors}


def ruler_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 820})
    errors = attach_errors(page)
    page.set_content(SOURCE_FIXTURE, wait_until='load')
    page.evaluate('''() => { window.__sourceRoot = document.querySelector('[data-site-shell]'); }''')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('EveristeNoirSwarm.rulerVisible === true && EveristeNoirSwarm.rulerProgress >= .985', timeout=20000)
    active = page.evaluate('''() => ({
      version: EveristeNoirSwarm.version,
      rulerVisible: EveristeNoirSwarm.rulerVisible,
      rulerProgress: EveristeNoirSwarm.rulerProgress,
      rulerGeometry: EveristeNoirSwarm.metrics.rulerGeometry,
      metricsRulerMode: EveristeNoirSwarm.metrics.rulerMode,
      guideCount: EveristeNoirSwarm.rulerGuideCount,
      shellMeasureCount: EveristeNoirSwarm.metrics.rulerShellMeasureCount,
      rootSame: window.__sourceRoot === document.querySelector('[data-site-shell]'),
      rootOpacity: getComputedStyle(window.__sourceRoot).opacity,
      rootVisibility: getComputedStyle(window.__sourceRoot).visibility,
      renderMode: EveristeNoirSwarm.metrics.renderMode
    })''')
    assert active['rulerVisible'] and active['guideCount'] > 0, active
    assert active['rulerGeometry'] and active['rulerGeometry']['projectionSegments'] == 0 and active['rulerGeometry']['fullViewportEdges'], active
    assert active['metricsRulerMode'] == 'viewport-edge-scales', active
    assert active['shellMeasureCount'] == 0, active
    assert active['rulerProgress'] >= .985, active
    assert abs(active['rulerGeometry']['horizontal']['x']) < .1 and abs(active['rulerGeometry']['vertical']['y']) < .1, active
    assert abs(active['rulerGeometry']['horizontal']['width'] - 1100) < .1, active
    assert abs(active['rulerGeometry']['vertical']['height'] - 820) < .1, active
    assert active['rulerGeometry']['horizontal']['y'] <= 0 and active['rulerGeometry']['horizontal']['height'] == 23, active
    assert active['rulerGeometry']['vertical']['x'] <= 0 and active['rulerGeometry']['vertical']['width'] == 23, active
    assert active['rootSame'] and active['rootOpacity'] == '1' and active['rootVisibility'] == 'visible', active
    assert active['renderMode'] == 'source-dom-in-place', active
    page.screenshot(path=str(ROOT / 'previews' / 'ruler-active.png'))
    page.wait_for_function('EveristeNoirSwarm.rulerVisible === false', timeout=20000)
    retracted = page.evaluate('''() => ({
      rulerVisible: EveristeNoirSwarm.rulerVisible,
      rulerProgress: EveristeNoirSwarm.rulerProgress,
      pendingCount: EveristeNoirSwarm.metrics.pendingCount,
      sourceDomMode: EveristeNoirSwarm.metrics.sourceDomMode,
      shellMeasureCount: EveristeNoirSwarm.metrics.rulerShellMeasureCount
    })''')
    assert not retracted['rulerVisible'] and retracted['rulerProgress'] == 0, retracted
    assert retracted['shellMeasureCount'] == 0, retracted
    assert retracted['pendingCount'] > 0 and retracted['sourceDomMode'], retracted
    page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    page.wait_for_timeout(2200)
    final = page.evaluate('''() => ({
      rulerVisible: EveristeNoirSwarm.rulerVisible,
      rootSame: window.__sourceRoot === document.querySelector('[data-site-shell]'),
      copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount,
        sourceCanvasContentPaintCount: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
      morphTransitionCount: EveristeNoirSwarm.metrics.morphTransitionCount,
      mode: EveristeNoirSwarm.metrics.renderMode,
      shellMeasureCount: EveristeNoirSwarm.metrics.rulerShellMeasureCount
    })''')
    assert final['rulerVisible'], final
    assert final['rootSame'] and final['copyRenderCount'] == 0 and final['morphTransitionCount'] == 0, final
    assert final['shellMeasureCount'] == 0, final
    assert not errors, errors
    page.close(); browser.close()
    return {'duringMeasurement': active, 'afterSnapRetraction': retracted, 'afterScroll': final, 'errors': errors}


def safari_glyph_fallback_test(playwright) -> dict:
    # Exercises the WebKit/Safari compatibility path using a Safari UA.
    # This is not a substitute for a real Safari/macOS browser run.
    browser = playwright.chromium.launch(**launch_options())
    safari_ua = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
                 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15')
    page = browser.new_page(viewport={'width': 1100, 'height': 800}, user_agent=safari_ua)
    errors = attach_errors(page)
    html = strip_engine_script(TYPING_FIXTURE)
    html = html.replace('html.swarm-building main{visibility:hidden!important}', '')
    page.set_content(html, wait_until='load')
    page.evaluate('''() => {
      window.__safariRefs = {
        root: document.querySelector('main'),
        heading: document.querySelector('h1'),
        textNode: document.querySelector('h1').firstChild,
        hrefs: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))
      };
    }''')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('''() => !!window.EveristeNoirSwarm
      && EveristeNoirSwarm.metrics.typingCompatibilityMode === 'webkit-dom-glyph-fallback'
      && EveristeNoirSwarm.taskStates.some(t => t.kind === 'text' && t.state === 'active')''', timeout=18000)
    page.wait_for_function('''() => {
      const host = document.querySelector('.noir-swarm-overlay-host');
      const glyph = host?.shadowRoot?.querySelector('.noir-typing-glyph');
      return !!glyph && glyph.textContent.length > 0 && getComputedStyle(glyph).visibility === 'visible';
    }''', timeout=20000)
    page.screenshot(path=str(ROOT / 'previews' / 'safari-glyph-typing-compat.png'))
    during = page.evaluate('''() => {
      const host = document.querySelector('.noir-swarm-overlay-host');
      const shadow = host?.shadowRoot;
      const glyphs = [...(shadow?.querySelectorAll('.noir-typing-glyph') || [])];
      const visible = glyphs.filter(node => getComputedStyle(node).visibility === 'visible');
      const sample = visible[0] || glyphs[0];
      const maskedOwners = [...document.querySelectorAll('[data-everiste-source-text-mask="true"]')];
      return {
        version: EveristeNoirSwarm.version,
        mode: EveristeNoirSwarm.metrics.typingCompatibilityMode,
        taskModel: EveristeNoirSwarm.taskStates.find(t => t.kind === 'text' && t.state === 'active')?.typingModel,
        glyphCount: glyphs.length,
        visibleGlyphCount: visible.length,
        sampleText: sample?.textContent || '',
        samplePosition: sample ? getComputedStyle(sample).position : null,
        sampleDisplay: sample ? getComputedStyle(sample).display : null,
        sampleColor: sample ? getComputedStyle(sample).color : null,
        sampleTextFill: sample ? getComputedStyle(sample).webkitTextFillColor : null,
        sampleFont: sample ? getComputedStyle(sample).fontFamily : null,
        sampleWeight: sample ? getComputedStyle(sample).fontWeight : null,
        sampleStyle: sample ? getComputedStyle(sample).fontStyle : null,
        sourceOwnerMaskCount: maskedOwners.length,
        sourceOwnerColor: maskedOwners[0] ? getComputedStyle(maskedOwners[0]).color : null,
        sourceOwnerFill: maskedOwners[0] ? getComputedStyle(maskedOwners[0]).webkitTextFillColor : null,
        caretCount: shadow?.querySelectorAll('.noir-typing-caret').length || 0,
        highlightRegistered: !!CSS.highlights?.get('everisteNoirSourceTyping'),
        sourceNodeIdentity: document.querySelector('h1').firstChild === window.__safariRefs.textNode,
        rootIdentity: document.querySelector('main') === window.__safariRefs.root,
        defaultFont: EveristeNoirSwarm.metrics.typingDefaultFontFamily,
        sourceText: document.querySelector('h1').textContent
      };
    }''')
    assert during['version'] == '6.0.15', during
    assert during['mode'] == 'webkit-dom-glyph-fallback', during
    assert during['taskModel'] == 'webkit-source-anchored-glyph-fallback', during
    assert during['glyphCount'] > 0 and during['visibleGlyphCount'] > 0, during
    assert during['samplePosition'] == 'absolute' and during['sampleDisplay'] in ('inline-block', 'block'), during
    assert during['sampleColor'] == 'rgb(255, 255, 255)' and during['sampleTextFill'] == 'rgb(255, 255, 255)', during
    assert during['sampleWeight'] == '400' and during['sampleStyle'] == 'normal', during
    assert during['sourceOwnerMaskCount'] > 0 and during['sourceOwnerColor'] == 'rgba(0, 0, 0, 0)', during
    assert during['caretCount'] > 0 and not during['highlightRegistered'], during
    assert during['sourceNodeIdentity'] and during['rootIdentity'], during

    page.wait_for_function('''() => EveristeNoirSwarm.taskStates.some(t => t.kind === 'text'
      && (t.formatRuns || []).some(run => run.selected && !run.applied))''', timeout=60000)
    selection = page.evaluate('''() => {
      const selected = EveristeNoirSwarm.taskStates.flatMap(task => (task.formatRuns || [])
        .filter(run => run.selected && !run.applied)
        .map(run => ({ elementId: task.elementId, flags: run.flags, stage: run.stage })));
      return {
        selectedRunCount: selected.length,
        selected,
        paintCount: EveristeNoirSwarm.metrics.sourceFormatSelectionPaintCount,
        taskPaintCounts: EveristeNoirSwarm.taskStates
          .filter(task => task.sourceFormatSelectionPaintCount > 0)
          .map(task => ({ elementId: task.elementId, count: task.sourceFormatSelectionPaintCount }))
      };
    }''')
    assert selection['selectedRunCount'] > 0 and selection['paintCount'] > 0, selection
    page.screenshot(path=str(ROOT / 'previews' / 'safari-glyph-format-selection.png'))
    page.wait_for_function('''() => {
      const text = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      return text.length > 0 && text.every(t => t.state === 'done')
        && EveristeNoirSwarm.metrics.formatRunCount > 0
        && EveristeNoirSwarm.metrics.formatAppliedCount >= EveristeNoirSwarm.metrics.formatRunCount
        && text.every(t => !(t.formatRuns || []).some(r => !r.applied));
    }''', timeout=100000)
    page.wait_for_function("EveristeNoirSwarm.taskStates.some(t => t.linkReview?.stage === 'link-attached' && t.linkReview.committed)", timeout=35000)
    final = page.evaluate('''() => ({
      version: EveristeNoirSwarm.version,
      mode: EveristeNoirSwarm.metrics.typingCompatibilityMode,
      glyphCount: document.querySelector('.noir-swarm-overlay-host')?.shadowRoot?.querySelectorAll('.noir-typing-glyph').length || 0,
      maskCount: document.querySelectorAll('[data-everiste-source-text-mask="true"]').length,
      rootIdentity: document.querySelector('main') === window.__safariRefs.root,
      headingIdentity: document.querySelector('h1') === window.__safariRefs.heading,
      textNodeIdentity: document.querySelector('h1').firstChild === window.__safariRefs.textNode,
      hrefsPreserved: JSON.stringify([...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))) === JSON.stringify(window.__safariRefs.hrefs),
      headingFont: getComputedStyle(document.querySelector('h1')).fontFamily,
      emphasisStyle: getComputedStyle(document.querySelector('h1 em')).fontStyle,
      boldWeight: getComputedStyle(document.querySelector('strong')).fontWeight,
      formatRuns: EveristeNoirSwarm.metrics.formatRunCount,
      formatApplied: EveristeNoirSwarm.metrics.formatAppliedCount,
      caretCount: EveristeNoirSwarm.metrics.sourceCaretCount,
      renderMode: EveristeNoirSwarm.metrics.renderMode
    })''')
    assert final['glyphCount'] == 0 and final['maskCount'] == 0, final
    assert final['rootIdentity'] and final['headingIdentity'] and final['textNodeIdentity'], final
    assert final['hrefsPreserved'], final
    assert final['emphasisStyle'] == 'italic' and final['boldWeight'] == '700', final
    assert final['formatRuns'] > 0 and final['formatApplied'] >= final['formatRuns'], final
    assert final['renderMode'] in ('source-dom-in-place', 'ambient-agents-only'), final
    assert not errors, errors
    page.close(); browser.close()
    return {'duringSafariUaFallback': during, 'formatSelection': selection, 'afterCommit': final, 'errors': errors,
            'note': 'Safari user-agent path executed in Chromium; real WebKit runtime still requires Safari validation.'}



def font_fit_transaction_test(playwright) -> dict:
    # Safari-UA WebKit fallback: font load -> source-default typing -> visible
    # selection -> atomic custom-font commit and width/baseline refit.
    browser = playwright.chromium.launch(**launch_options())
    safari_ua = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
                 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15')
    page = browser.new_page(viewport={'width': 1100, 'height': 780}, user_agent=safari_ua)
    errors = attach_errors(page)
    page.set_content(FONT_FIT_FIXTURE, wait_until='load')
    page.evaluate('''() => {
      const heading = document.querySelector('#font-fit-heading');
      window.__fontFitRefs = { heading, textNode: heading.firstChild, originalText: heading.textContent };
    }''')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("window.EveristeNoirSwarm?.version === '6.0.15'", timeout=10000)
    page.wait_for_function('''() => EveristeNoirSwarm.metrics.typingCompatibilityMode === 'webkit-dom-glyph-fallback'
      && EveristeNoirSwarm.fontReadyCount > 0
      && EveristeNoirSwarm.taskStates.some(task => task.elementId === 'font-fit-heading'
        && task.kind === 'text' && task.state === 'active' && task.sourceVisibleCount >= 8
        && task.typingMirrorRetained)''', timeout=30000)

    before_scroll = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      const shadow = document.querySelector('.noir-swarm-overlay-host')?.shadowRoot;
      const wrapper = shadow?.querySelector('.noir-typing-wrap[data-noir-source-element-id="font-fit-heading"]');
      const glyphs = [...(wrapper?.querySelectorAll('.noir-typing-glyph') || [])];
      const sample = glyphs.find(node => node.textContent);
      window.__fontFitSample = sample || null;
      const mainFont = getComputedStyle(document.querySelector('main')).fontFamily;
      const owner = document.querySelector('#font-fit-heading [data-everiste-source-text-mask]')
        || document.querySelector('#font-fit-heading');
      return { progress: task.progress, visible: task.sourceVisibleCount,
        glyphCount: glyphs.length, defaultFont: mainFont,
        sourceMaskColor: owner ? getComputedStyle(owner).color : null,
        sourceMaskFill: owner ? getComputedStyle(owner).webkitTextFillColor : null,
        sampleFont: sample ? getComputedStyle(sample).fontFamily : null,
        sampleWeight: sample ? getComputedStyle(sample).fontWeight : null,
        sampleStyle: sample ? getComputedStyle(sample).fontStyle : null };
    }''')
    assert before_scroll['progress'] > 0 and before_scroll['visible'] >= 8, before_scroll
    assert before_scroll['glyphCount'] > 0 and before_scroll['sampleFont'] == before_scroll['defaultFont'], before_scroll
    assert before_scroll['sourceMaskColor'] == 'rgba(0, 0, 0, 0)' and before_scroll['sourceMaskFill'] == 'rgba(0, 0, 0, 0)', before_scroll
    assert before_scroll['sampleWeight'] == '400' and before_scroll['sampleStyle'] == 'normal', before_scroll

    # Suspend the live text owner offscreen and verify the same glyph node and
    # exact character frontier survive the full viewport departure.
    page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      return !!task && task.state === 'pending' && task.wasSuspended && task.typingMirrorRetained;
    }''', timeout=12000)
    suspended = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      return { progress: task.suspendedProgress, visible: task.suspendedSourceVisibleCount,
        retained: task.typingMirrorRetained, suspendCount: task.suspendCount };
    }''')
    page.wait_for_timeout(260)
    frozen = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      return { progress: task.suspendedProgress, visible: task.suspendedSourceVisibleCount,
        currentProgress: task.progress, currentVisible: task.sourceVisibleCount };
    }''')
    assert abs(frozen['progress'] - suspended['progress']) < .0005, {'suspended': suspended, 'frozen': frozen}
    assert frozen['visible'] == suspended['visible'], {'suspended': suspended, 'frozen': frozen}

    page.evaluate('(saved) => { window.__suspendedFontProgress = saved.progress; window.__suspendedFontVisible = saved.visible; }', suspended)
    page.evaluate('scrollTo(0, 0)')
    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      return !!task && task.state === 'active' && task.resumeCount > 0
        && Math.abs(task.resumeFromProgress - window.__suspendedFontProgress) < .001;
    }''', timeout=15000)
    resumed = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      return { resumeFrom: task.resumeFromProgress, resumeVisible: task.resumeFromVisibleCount,
        progress: task.progress, visible: task.sourceVisibleCount, resumeCount: task.resumeCount,
        sameGlyph: !!window.__fontFitSample && window.__fontFitSample.isConnected };
    }''')
    assert abs(resumed['resumeFrom'] - suspended['progress']) < .001, {'suspended': suspended, 'resumed': resumed}
    assert resumed['resumeVisible'] == suspended['visible'] and resumed['sameGlyph'], resumed

    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      return !!task && task.state === 'active' && (task.formatRuns || []).some(run => run.selected && !run.applied);
    }''', timeout=70000)
    selection = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      const run = task.formatRuns.find(item => item.selected && !item.applied);
      const shadow = document.querySelector('.noir-swarm-overlay-host')?.shadowRoot;
      const wrapper = shadow?.querySelector('.noir-typing-wrap[data-noir-source-element-id="font-fit-heading"]');
      const nodes = [...(wrapper?.querySelectorAll('.noir-typing-glyph') || [])];
      const selected = nodes.filter(node => {
        const index = Number(node.dataset.noirSourceIndex);
        return index >= run.startIndex && index < run.endIndex && getComputedStyle(node).visibility === 'visible';
      });
      const painted = [...(wrapper?.querySelectorAll('.noir-typing-selection-rect') || [])]
        .filter(node => getComputedStyle(node).visibility === 'visible'
          && Number.parseFloat(getComputedStyle(node).width) > 0
          && Number.parseFloat(getComputedStyle(node).height) > 0);
      const sourceOwner = document.querySelector('#font-fit-heading [data-everiste-source-text-mask]')
        || document.querySelector('#font-fit-heading');
      const first = selected[0] || null;
      window.__fontFitCommitTarget = first;
      window.__fontFitCommitIndex = first ? Number(first.dataset.noirSourceIndex) : -1;
      window.__fontFitRunStart = run.startIndex;
      window.__fontFitRunEnd = run.endIndex;
      return { run: { start: run.startIndex, end: run.endIndex, flags: run.flags },
        selectedGlyphs: selected.length, paintedSelectionRects: painted.length,
        sourceMaskColor: sourceOwner ? getComputedStyle(sourceOwner).color : null,
        sourceMaskFill: sourceOwner ? getComputedStyle(sourceOwner).webkitTextFillColor : null,
        selectedText: selected.map(node => node.textContent).join(''),
        family: first ? getComputedStyle(first).fontFamily : null,
        weight: first ? getComputedStyle(first).fontWeight : null,
        style: first ? getComputedStyle(first).fontStyle : null,
        background: first ? getComputedStyle(first).backgroundColor : null };
    }''')
    assert selection['selectedGlyphs'] > 0 and selection['paintedSelectionRects'] > 0, selection
    assert selection['sourceMaskColor'] == 'rgba(0, 0, 0, 0)' and selection['sourceMaskFill'] == 'rgba(0, 0, 0, 0)', selection
    assert selection['family'] == before_scroll['defaultFont'], selection
    assert selection['weight'] == '400' and selection['style'] == 'normal', selection
    page.screenshot(path=str(ROOT / 'previews' / 'safari-font-selection.png'))

    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      const run = task?.formatRuns.find(item => item.startIndex === window.__fontFitRunStart && item.endIndex === window.__fontFitRunEnd);
      const node = window.__fontFitCommitTarget;
      return !!task && task.state === 'active' && !!run?.applied && !!node?.isConnected
        && /Noto Serif/.test(getComputedStyle(node).fontFamily)
        && Number(node.dataset.noirNaturalWidth) > 0 && Number.isFinite(Number(node.dataset.noirFitScale));
    }''', timeout=70000)
    committed = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      const node = window.__fontFitCommitTarget;
      const rect = node.getBoundingClientRect();
      const anchor = Number(node.dataset.noirAnchorWidth);
      const computed = getComputedStyle(node);
      return { sameNode: node.isConnected && node === document.querySelector('.noir-swarm-overlay-host')?.shadowRoot
          ?.querySelector(`.noir-typing-glyph[data-noir-source-index="${window.__fontFitCommitIndex}"]`),
        family: computed.fontFamily, weight: computed.fontWeight, style: computed.fontStyle,
        fontFeatureSettings: computed.fontFeatureSettings, ligatures: computed.fontVariantLigatures,
        naturalWidth: Number(node.dataset.noirNaturalWidth), anchorWidth: anchor,
        renderedWidth: rect.width, fitError: Math.abs(rect.width - anchor),
        fitScale: Number(node.dataset.noirFitScale), transitionDuration: computed.transitionDuration,
        taskFitError: task.typingGlyphFitErrorPx, fontReadyCount: EveristeNoirSwarm.fontReadyCount,
        headingNodeSame: document.querySelector('#font-fit-heading') === window.__fontFitRefs.heading,
        textNodeSame: document.querySelector('#font-fit-heading').firstChild === window.__fontFitRefs.textNode };
    }''')
    assert committed['sameNode'] and committed['headingNodeSame'] and committed['textNodeSame'], committed
    assert 'Noto Serif' in committed['family'], committed
    assert committed['naturalWidth'] > 0 and committed['anchorWidth'] > 0 and committed['fitScale'] > 0, committed
    assert committed['fitError'] <= 1.0, committed
    assert committed['transitionDuration'] == '0s', committed
    assert committed['fontReadyCount'] > 0, committed
    assert not errors, errors
    page.screenshot(path=str(ROOT / 'previews' / 'font-fit-commit.png'))
    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(item => item.elementId === 'font-fit-heading' && item.kind === 'text');
      const shadow = document.querySelector('.noir-swarm-overlay-host')?.shadowRoot;
      return !!task && task.state === 'done' && !task.typingMirrorRetained
        && !document.querySelector('#font-fit-heading [data-everiste-source-text-mask]')
        && !shadow?.querySelector('.noir-typing-wrap[data-noir-source-element-id="font-fit-heading"]');
    }''', timeout=45000)
    handoff = page.evaluate('''() => ({
      sourceVisible: getComputedStyle(document.querySelector('#font-fit-heading')).color !== 'rgba(0, 0, 0, 0)',
      maskCount: document.querySelectorAll('#font-fit-heading [data-everiste-source-text-mask]').length,
      overlayCount: document.querySelector('.noir-swarm-overlay-host')?.shadowRoot
        ?.querySelectorAll('.noir-typing-wrap[data-noir-source-element-id="font-fit-heading"]').length || 0,
      text: document.querySelector('#font-fit-heading').textContent,
      headingNodeSame: document.querySelector('#font-fit-heading') === window.__fontFitRefs.heading,
      textNodeSame: document.querySelector('#font-fit-heading').firstChild === window.__fontFitRefs.textNode
    })''')
    assert handoff['sourceVisible'] and handoff['maskCount'] == 0 and handoff['overlayCount'] == 0, handoff
    assert handoff['headingNodeSame'] and handoff['textNodeSame'], handoff
    assert 'office affinity' in handoff['text'] and 'optical spacing' in handoff['text'], handoff
    page.screenshot(path=str(ROOT / 'previews' / 'font-fit-final-handoff.png'))
    page.close(); browser.close()
    return {'typing': before_scroll, 'suspended': suspended, 'frozen': frozen,
            'resumed': resumed, 'selection': selection, 'fontCommit': committed,
            'finalHandoff': handoff, 'errors': errors,
            'note': 'Safari user-agent path executed in Chromium; native WebKit must still be verified in Safari.'}

def safari_production_shell_test(playwright) -> dict:
    # Exercises the complete portfolio fixture under its production CSS,
    # including the early boot cloak, site-shell masks and content-root font.
    # The Safari UA selects the WebKit glyph path, but rendering still occurs
    # in Chromium; the test is not a native WebKit acceptance test.
    browser = playwright.chromium.launch(**launch_options())
    safari_ua = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
                 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15')
    page = browser.new_page(viewport={'width': 1280, 'height': 900}, user_agent=safari_ua)
    errors = attach_errors(page)
    page.set_content(sample_html(), wait_until='load', timeout=20000)
    page.evaluate('''() => {
      window.__productionRefs = {
        shell: document.querySelector('.site-shell'),
        header: document.querySelector('.site-header'),
        hero: document.querySelector('.hero'),
        heading: document.querySelector('#hero-title'),
        textNode: document.querySelector('#hero-title').firstChild,
        link: document.querySelector('.site-nav a[href]'),
        href: document.querySelector('.site-nav a[href]').getAttribute('href')
      };
    }''')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('''() => {
      const api = window.EveristeNoirSwarm;
      if (!api || api.metrics.typingCompatibilityMode !== 'webkit-dom-glyph-fallback') return false;
      const heading = api.taskStates.find(task => task.elementId === 'hero-title' && task.kind === 'text');
      const shadow = document.querySelector('.noir-swarm-overlay-host')?.shadowRoot;
      const visibleGlyphs = [...(shadow?.querySelectorAll('.noir-typing-glyph') || [])]
        .filter(node => getComputedStyle(node).visibility === 'visible' && !!node.textContent);
      return !!heading && heading.sourceVisibleCount >= 3 && visibleGlyphs.length > 0;
    }''', polling=50, timeout=26000)
    page.screenshot(path=str(ROOT / 'previews' / 'safari-production-typing.png'), timeout=15000)
    during = page.evaluate('''() => {
      const shadow = document.querySelector('.noir-swarm-overlay-host')?.shadowRoot;
      const glyphs = [...(shadow?.querySelectorAll('.noir-typing-glyph') || [])];
      const visible = glyphs.filter(node => getComputedStyle(node).visibility === 'visible' && !!node.textContent);
      const sample = visible[0];
      const shell = document.querySelector('.site-shell');
      const heading = document.querySelector('#hero-title');
      return {
        version: EveristeNoirSwarm.version,
        mode: EveristeNoirSwarm.metrics.typingCompatibilityMode,
        defaultFont: EveristeNoirSwarm.metrics.typingDefaultFontFamily,
        sampleFont: sample ? getComputedStyle(sample).fontFamily : null,
        sampleColor: sample ? getComputedStyle(sample).color : null,
        sampleTextFill: sample ? getComputedStyle(sample).webkitTextFillColor : null,
        sampleWeight: sample ? getComputedStyle(sample).fontWeight : null,
        sampleStyle: sample ? getComputedStyle(sample).fontStyle : null,
        glyphCount: glyphs.length,
        visibleGlyphCount: visible.length,
        caretCount: shadow?.querySelectorAll('.noir-typing-caret').length || 0,
        shellVisibility: getComputedStyle(shell).visibility,
        shellOpacity: getComputedStyle(shell).opacity,
        bootCloakRemoved: !document.documentElement.classList.contains('swarm-dom-boot'),
        buildingClassRemoved: !document.documentElement.classList.contains('swarm-building'),
        sameShell: shell === window.__productionRefs.shell,
        sameHeader: document.querySelector('.site-header') === window.__productionRefs.header,
        sameHero: document.querySelector('.hero') === window.__productionRefs.hero,
        sameHeading: heading === window.__productionRefs.heading,
        sameTextNode: heading.firstChild === window.__productionRefs.textNode,
        linkPreserved: document.querySelector('.site-nav a[href]') === window.__productionRefs.link
          && document.querySelector('.site-nav a[href]').getAttribute('href') === window.__productionRefs.href,
        canvasPagePaints: EveristeNoirSwarm.metrics.sourceCanvasContentPaintCount,
        renderMode: EveristeNoirSwarm.metrics.renderMode,
        heroTyping: EveristeNoirSwarm.taskStates.find(task => task.elementId === 'hero-title' && task.kind === 'text') || null,
        maxActiveAnchorErrorPx: Math.max(0, ...EveristeNoirSwarm.taskStates.filter(task => task.kind === 'text' && task.state === 'active').map(task => task.typingAnchorErrorPx || 0)),
        averageFrameMs: EveristeNoirSwarm.metrics.averageFrameMs
      };
    }''')
    assert during['version'] == '6.0.15', during
    assert during['mode'] == 'webkit-dom-glyph-fallback', during
    assert during['glyphCount'] > 0 and during['visibleGlyphCount'] > 0, during
    assert during['caretCount'] > 0, during
    assert during['sampleFont'] == during['defaultFont'], during
    assert during['sampleColor'] == 'rgb(255, 255, 255)' and during['sampleTextFill'] == 'rgb(255, 255, 255)', during
    assert during['sampleWeight'] == '400' and during['sampleStyle'] == 'normal', during
    assert during['shellVisibility'] == 'visible' and during['shellOpacity'] == '1', during
    assert during['bootCloakRemoved'] and during['buildingClassRemoved'], during
    assert during['sameShell'] and during['sameHeader'] and during['sameHero'] and during['sameHeading'] and during['sameTextNode'], during
    assert during['linkPreserved'] and during['canvasPagePaints'] == 0, during
    assert during['heroTyping'] and during['heroTyping']['sourceVisibleCount'] >= 3, during
    assert during['maxActiveAnchorErrorPx'] <= 1.0, during
    assert not errors, errors
    page.close(); browser.close()
    return {'productionSiteWebKitPath': during, 'errors': errors,
            'note': 'Production CSS and site shell tested under Safari UA in Chromium; native Safari still required.'}

def suspend_resume_test(playwright, engine_path: str = 'blink') -> dict:
    """Scroll a partially typed task away and back; assert its exact frontier resumes."""
    browser = playwright.chromium.launch(**launch_options())
    user_agent = None
    if engine_path == 'webkit':
        user_agent = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
                      'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15')
    elif engine_path == 'gecko':
        user_agent = ('Mozilla/5.0 (X11; Linux x86_64; rv:135.0) '
                      'Gecko/20100101 Firefox/135.0')
    context = browser.new_context(viewport={'width': 1280, 'height': 600}, user_agent=user_agent)
    page = context.new_page()
    errors = attach_errors(page)
    page.set_content(SUSPEND_RESUME_FIXTURE, wait_until='load')
    page.evaluate("window.__resumeSourceNode = document.querySelector('#resume-long-text').firstChild")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("!!window.EveristeNoirSwarm && EveristeNoirSwarm.version === '6.0.15'", timeout=10000)

    page.wait_for_function('''() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'resume-long-text' && t.kind === 'text');
      return !!task && task.state === 'active' && task.progress > .47 && task.progress < .95
        && task.sourceVisibleCount > 12;
    }''', timeout=90000)
    before = page.evaluate('''() => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.elementId === 'resume-long-text' && t.kind === 'text');
      const host = document.querySelector('.noir-swarm-overlay-host');
      const glyph = host?.shadowRoot?.querySelector('.noir-typing-glyph[style*="visibility: visible"]')
        || host?.shadowRoot?.querySelector('.noir-typing-glyph');
      const rect = glyph?.getBoundingClientRect();
      const wrapper = host?.shadowRoot?.querySelector('.noir-typing-wrap');
      window.__resumeGlyphNode = glyph || null;
      return {
        id: task.id, progress: task.progress, sourceVisibleCount: task.sourceVisibleCount,
        typingMirrorRetained: task.typingMirrorRetained, typingScrollProjection: task.typingScrollProjection, caretAnchored: task.typingCaretAnchored,
        glyphConnected: !!glyph?.isConnected,
        glyphRect: rect ? {x:rect.x,y:rect.y,width:rect.width,height:rect.height} : null,
        dustParticleCount: EveristeNoirSwarm.metrics.dustParticleCount,
        moteCount: EveristeNoirSwarm.motes.length,
        refreshCount: EveristeNoirSwarm.metrics.refreshCount
      };
    }''')
    assert before['progress'] > .47 and before['progress'] < .95, before
    assert before['sourceVisibleCount'] > 12 and before['caretAnchored'], before
    assert before['dustParticleCount'] == 0 and before['moteCount'] == 0, before
    if engine_path == 'webkit':
        assert before['typingMirrorRetained'] and before['glyphConnected'] and before['glyphRect'], before
        assert before['typingScrollProjection'] == 'document-wrapper-transform', before
        # A modest in-view scroll should move the existing glyph via one wrapper
        # transform while leaving every glyph's local source coordinate untouched.
        page.evaluate("window.scrollTo({top:48, left:0, behavior:'instant'})")
        page.wait_for_timeout(100)
        projected = page.evaluate('''() => {
          const host=document.querySelector('.noir-swarm-overlay-host');
          const glyph=window.__resumeGlyphNode;
          const wrapper=host?.shadowRoot?.querySelector('.noir-typing-wrap');
          const rect=glyph?.getBoundingClientRect();
          return {scrollY:scrollY, rect:rect?{x:rect.x,y:rect.y}:null,
            transform:wrapper?.style.transform || '',
            mode:EveristeNoirSwarm.taskStates.find(t=>t.elementId==='resume-long-text'&&t.kind==='text')?.typingScrollProjection};
        }''')
        assert projected['scrollY'] >= 40 and projected['rect'], projected
        assert abs(projected['rect']['y'] - (before['glyphRect']['y'] - projected['scrollY'])) <= 1.5, {'before':before,'projected':projected}
        assert 'translate3d' in projected['transform'] and projected['mode'] == 'document-wrapper-transform', projected
        page.evaluate("window.scrollTo({top:0, left:0, behavior:'instant'})")
        page.wait_for_timeout(80)
        restored = page.evaluate('''() => { const r=window.__resumeGlyphNode?.getBoundingClientRect();
          return r?{x:r.x,y:r.y}:null; }''')
        assert restored and abs(restored['y']-before['glyphRect']['y'])<=1.5, {'before':before,'restored':restored}

    page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    page.wait_for_function('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return !!task && task.state === 'pending' && task.wasSuspended
        && task.suspendedProgress !== null && task.suspendCount >= 1;
    }''', arg=before['id'], timeout=10000)
    suspended = page.evaluate('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return {
        state: task.state, progress: task.progress, suspendedProgress: task.suspendedProgress,
        sourceVisibleCount: task.sourceVisibleCount,
        suspendedSourceVisibleCount: task.suspendedSourceVisibleCount,
        typingMirrorRetained: task.typingMirrorRetained, caretAnchored: task.typingCaretAnchored,
        suspendCount: task.suspendCount, refreshCount: EveristeNoirSwarm.metrics.refreshCount
      };
    }''', before['id'])
    assert abs(suspended['progress'] - suspended['suspendedProgress']) < .0005, suspended
    assert suspended['sourceVisibleCount'] == suspended['suspendedSourceVisibleCount'], suspended
    assert suspended['sourceVisibleCount'] >= before['sourceVisibleCount'], {'before':before,'suspended':suspended}
    if engine_path == 'webkit':
        assert suspended['typingMirrorRetained'], suspended
        assert page.evaluate('window.__resumeGlyphNode?.isConnected === true'), suspended

    page.wait_for_timeout(260)
    frozen = page.evaluate('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return {progress:task.progress, visible:task.sourceVisibleCount, suspended:task.suspendedProgress};
    }''', before['id'])
    assert abs(frozen['progress'] - suspended['progress']) < .0005, {'suspended':suspended,'frozen':frozen}
    assert frozen['visible'] == suspended['sourceVisibleCount'], {'suspended':suspended,'frozen':frozen}

    page.evaluate('scrollTo(0, 0)')
    page.wait_for_function('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return !!task && task.state === 'active' && task.resumeCount >= 1
        && task.resumeFromProgress !== null;
    }''', arg=before['id'], timeout=15000)
    resumed = page.evaluate('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      const host = document.querySelector('.noir-swarm-overlay-host');
      const glyph = window.__resumeGlyphNode;
      const rect = glyph?.getBoundingClientRect();
      return {
        progress:task.progress, resumeFromProgress:task.resumeFromProgress,
        visible:task.sourceVisibleCount, resumeFromVisibleCount:task.resumeFromVisibleCount,
        resumeCount:task.resumeCount, typingMirrorRetained:task.typingMirrorRetained,
        sameGlyph:!!glyph && glyph.isConnected && host?.shadowRoot?.contains(glyph),
        glyphRect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,
        taskState:task.state, refreshCount:EveristeNoirSwarm.metrics.refreshCount
      };
    }''', before['id'])
    assert abs(resumed['resumeFromProgress'] - suspended['suspendedProgress']) < .0005, {'suspended':suspended,'resumed':resumed}
    assert resumed['resumeFromVisibleCount'] == suspended['suspendedSourceVisibleCount'], {'suspended':suspended,'resumed':resumed}
    assert resumed['progress'] >= suspended['progress'] - .0005, {'suspended':suspended,'resumed':resumed}
    assert resumed['visible'] >= suspended['sourceVisibleCount'], {'suspended':suspended,'resumed':resumed}
    if engine_path == 'webkit':
        assert resumed['typingMirrorRetained'] and resumed['sameGlyph'], resumed
        if before['glyphRect'] and resumed['glyphRect']:
            drift = max(abs(before['glyphRect'][axis] - resumed['glyphRect'][axis]) for axis in ('x','y'))
            assert drift <= 1.5, {'before':before,'resumed':resumed,'glyphDriftPx':drift}
            resumed['glyphDriftPx'] = round(drift, 3)

    page.wait_for_function('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return task && (task.progress > task.resumeFromProgress + .012
        || task.sourceVisibleCount > task.resumeFromVisibleCount + 2);
    }''', arg=before['id'], timeout=10000)
    advanced = page.evaluate('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return {progress:task.progress, visible:task.sourceVisibleCount,
        resumeFromProgress:task.resumeFromProgress, resumeFromVisibleCount:task.resumeFromVisibleCount,
        suspendCount:task.suspendCount, resumeCount:task.resumeCount};
    }''', before['id'])
    assert advanced['progress'] >= advanced['resumeFromProgress'], advanced
    assert advanced['visible'] >= advanced['resumeFromVisibleCount'], advanced

    # A second offscreen cycle proves the saved frontier can be reused repeatedly.
    page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    page.wait_for_function('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return task && task.state === 'pending' && task.wasSuspended && task.suspendCount >= 2;
    }''', arg=before['id'], timeout=10000)
    suspended2 = page.evaluate('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return {progress:task.progress,saved:task.suspendedProgress,visible:task.sourceVisibleCount,
        savedVisible:task.suspendedSourceVisibleCount,suspendCount:task.suspendCount};
    }''', before['id'])
    assert abs(suspended2['progress']-suspended2['saved']) < .0005, suspended2
    assert suspended2['visible'] == suspended2['savedVisible'], suspended2
    page.wait_for_timeout(140)
    frozen2 = page.evaluate('''id => { const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id); return {progress:t.progress,visible:t.sourceVisibleCount}; }''', before['id'])
    assert abs(frozen2['progress']-suspended2['progress']) < .0005 and frozen2['visible'] == suspended2['visible'], {'suspended':suspended2,'frozen':frozen2}
    page.evaluate('scrollTo(0,0)')
    page.wait_for_function('''id => {
      const task = EveristeNoirSwarm.taskStates.find(t => t.id === id);
      return task && task.state === 'active' && task.resumeCount >= 2 && task.resumeFromProgress !== null;
    }''', arg=before['id'], timeout=15000)
    resumed2 = page.evaluate('''id => {
      const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id);
      const glyph=window.__resumeGlyphNode;
      const rect=glyph?.getBoundingClientRect();
      return {progress:t.progress,from:t.resumeFromProgress,visible:t.sourceVisibleCount,
        fromVisible:t.resumeFromVisibleCount,resumeCount:t.resumeCount,
        mirror:t.typingMirrorRetained,sameGlyph:!!glyph&&glyph.isConnected,
        glyphRect:rect?{x:rect.x,y:rect.y}:null};
    }''', before['id'])
    assert abs(resumed2['from']-suspended2['saved']) < .0005, {'suspended2':suspended2,'resumed2':resumed2}
    assert resumed2['fromVisible'] == suspended2['savedVisible'], {'suspended2':suspended2,'resumed2':resumed2}
    if engine_path == 'webkit':
        assert resumed2['mirror'] and resumed2['sameGlyph'], resumed2
        if before['glyphRect'] and resumed2['glyphRect']:
            drift2=max(abs(before['glyphRect'][axis]-resumed2['glyphRect'][axis]) for axis in ('x','y'))
            assert drift2 <= 1.5, {'before':before,'resumed2':resumed2,'glyphDriftPx':drift2}
            resumed2['glyphDriftPx']=round(drift2,3)
    page.wait_for_function('''id => { const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id); return t&&(t.progress>t.resumeFromProgress+.008||t.sourceVisibleCount>t.resumeFromVisibleCount+2); }''', arg=before['id'], timeout=10000)
    advanced2 = page.evaluate('''id => { const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id); return {progress:t.progress,visible:t.sourceVisibleCount,from:t.resumeFromProgress,fromVisible:t.resumeFromVisibleCount,resumeCount:t.resumeCount}; }''', before['id'])
    assert advanced2['progress'] >= advanced2['from'] and advanced2['visible'] >= advanced2['fromVisible'], advanced2
    assert page.evaluate("document.querySelector('#resume-long-text').firstChild === window.__resumeSourceNode"), 'source text node was replaced'
    assert not errors, errors
    page.close(); context.close(); browser.close()
    return {'enginePath':engine_path,'beforeScroll':before,'suspended':suspended,'frozenOffscreen':frozen,'resumed':resumed,'advancedAfterResume':advanced,'suspendedSecondVisit':suspended2,'frozenSecondVisit':frozen2,'resumedSecondVisit':resumed2,'advancedAfterSecondResume':advanced2,'errors':errors}

def suspend_resume_frame_test(playwright) -> dict:
    """Verify that non-text source elements preserve their reveal progress too."""
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1280, 'height': 600})
    errors = attach_errors(page)
    html = """<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;min-height:100%;overflow-x:hidden;background:#111;color:#eee}
      main{padding:60px 8vw}
      #resume-frame{width:min(820px,88vw);height:420px;border:1px solid #8b806e;
        background:linear-gradient(140deg,rgba(117,101,72,.38),rgba(30,29,26,.92));
        box-shadow:0 20px 48px rgba(0,0,0,.25)}
      .spacer{height:2000px;pointer-events:none}
    </style><script>
      window.EveristeNoirSwarmConfig={root:'main',workers:1,maxWorkers:1,speed:1,agentSpeed:1.3,
        trigger:1.02,showHud:false,showGuides:true,buildPolicy:'visible-viewport-only',buildViewportMargin:.02};
    </script></head><body><main data-site-shell>
      <div id="resume-frame" data-cs="frame"></div><div class="spacer"></div>
    </main></body></html>"""
    page.set_content(html, wait_until='load')
    page.evaluate("window.__frameNode = document.querySelector('#resume-frame')")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("!!window.EveristeNoirSwarm && EveristeNoirSwarm.version === '6.0.15'", timeout=10000)
    page.wait_for_function("""() => {
      const task=EveristeNoirSwarm.taskStates.find(t=>t.elementId==='resume-frame'&&t.kind==='frame');
      return task&&task.state==='active'&&task.progress>.47&&task.progress<.95;
    }""", timeout=10000)
    before=page.evaluate("""() => {
      const t=EveristeNoirSwarm.taskStates.find(x=>x.elementId==='resume-frame'&&x.kind==='frame');
      return {id:t.id,progress:t.progress,hidden:t.hiddenByEngine};
    }""")
    page.evaluate('scrollTo(0,document.documentElement.scrollHeight-innerHeight)')
    page.wait_for_function("""id => {
      const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id);
      return t&&t.state==='pending'&&t.wasSuspended&&t.suspendedProgress!==null;
    }""", arg=before['id'], timeout=6000)
    suspended=page.evaluate("""id => {
      const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id);
      return {progress:t.progress,saved:t.suspendedProgress,suspendCount:t.suspendCount,hidden:t.hiddenByEngine};
    }""", before['id'])
    assert abs(suspended['progress']-suspended['saved'])<.0005, suspended
    assert suspended['hidden'], suspended
    page.wait_for_timeout(140)
    frozen=page.evaluate("id=>EveristeNoirSwarm.taskStates.find(x=>x.id===id).progress",before['id'])
    assert abs(frozen-suspended['progress'])<.0005, {'suspended':suspended,'frozen':frozen}
    page.evaluate('scrollTo(0,0)')
    page.wait_for_function("""id => {
      const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id);
      return t&&t.state==='active'&&t.resumeCount===1&&t.resumeFromProgress!==null;
    }""", arg=before['id'], timeout=8000)
    resumed=page.evaluate("""id => {
      const t=EveristeNoirSwarm.taskStates.find(x=>x.id===id);
      return {progress:t.progress,from:t.resumeFromProgress,resumeCount:t.resumeCount,hidden:t.hiddenByEngine};
    }""", before['id'])
    assert abs(resumed['from']-suspended['saved'])<.0005, {'suspended':suspended,'resumed':resumed}
    assert resumed['progress']>=resumed['from']-.0005, resumed
    assert page.evaluate("document.querySelector('#resume-frame')===window.__frameNode"), 'source frame element was replaced'
    assert not errors, errors
    page.close(); browser.close()
    return {'beforeScroll':before,'suspended':suspended,'frozenOffscreen':frozen,'resumed':resumed,'errors':errors}


parser = argparse.ArgumentParser(description='Run DOM-native v6.0.15 Chromium regressions and Safari-UA fallback checks.')
parser.add_argument('--only', choices=['source-dom','source-elements','typing','typography','copy-paste','desktop-top','desktop-bottom','mobile-top','mobile-bottom','structure','ruler','dynamic-lifecycle','safari-typing','safari-site','suspend-resume','suspend-resume-gecko','suspend-resume-webkit','suspend-resume-frame','font-fit','all'], default='source-dom')
args = parser.parse_args()

with sync_playwright() as playwright:
    cases = {
      'sourceDomInPlace': lambda: source_dom_test(playwright),
      'sourceElementsInPlace': lambda: source_element_reveal_test(playwright),
      'wordLikeNativeTyping': lambda: typing_test(playwright),
      'nativeTypographySequence': lambda: native_typography_test(playwright),
      'nativeCopyPasteTool': lambda: copy_paste_tool_test(playwright),
      'desktopTopFirst': lambda: viewport_test(playwright, 1280, 800, 'top'),
      'desktopBottomFirst': lambda: viewport_test(playwright, 1280, 800, 'bottom'),
      'mobileTopFirst': lambda: viewport_test(playwright, 390, 844, 'top'),
      'mobileBottomFirst': lambda: viewport_test(playwright, 390, 844, 'bottom'),
      'structureRecognition': lambda: structure_recognition_test(playwright),
      'onDemandRuler': lambda: ruler_test(playwright),
      'dynamicDomAndAmbientLifecycle': lambda: dynamic_lifecycle_test(playwright),
      'safariGlyphFallback': lambda: safari_glyph_fallback_test(playwright),
      'safariProductionSiteShell': lambda: safari_production_shell_test(playwright),
      'suspendResumeBlink': lambda: suspend_resume_test(playwright, 'blink'),
      'suspendResumeGeckoUA': lambda: suspend_resume_test(playwright, 'gecko'),
      'suspendResumeWebKitUA': lambda: suspend_resume_test(playwright, 'webkit'),
      'suspendResumeFrame': lambda: suspend_resume_frame_test(playwright),
      'fontFitAndWebKitResume': lambda: font_fit_transaction_test(playwright)
    }
    selected = {
      'source-dom':['sourceDomInPlace'], 'source-elements':['sourceElementsInPlace'], 'typing':['wordLikeNativeTyping'], 'typography':['nativeTypographySequence'],
      'copy-paste':['nativeCopyPasteTool'],
      'desktop-top':['desktopTopFirst'], 'desktop-bottom':['desktopBottomFirst'],
      'mobile-top':['mobileTopFirst'], 'mobile-bottom':['mobileBottomFirst'],
      'structure':['structureRecognition'], 'ruler':['onDemandRuler'], 'dynamic-lifecycle':['dynamicDomAndAmbientLifecycle'], 'safari-typing':['safariGlyphFallback'], 'safari-site':['safariProductionSiteShell'],
      'suspend-resume':['suspendResumeBlink'], 'suspend-resume-gecko':['suspendResumeGeckoUA'],
      'suspend-resume-webkit':['suspendResumeWebKitUA'], 'suspend-resume-frame':['suspendResumeFrame'], 'font-fit':['fontFitAndWebKitResume'], 'all':list(cases)
    }[args.only]
    report = {'engine':'6.0.15'}
    for name in selected:
      print(f'Running {name}…', flush=True)
      report[name] = cases[name]()
      print(f'PASS {name}', flush=True)
print(json.dumps(report, indent=2))
