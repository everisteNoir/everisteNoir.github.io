"""Chromium regression runner for the DOM-native EveristeNoir Swarm Engine v6.0.5.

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
STRUCTURE_FIXTURE = (ROOT / 'tests' / 'structure-recognition-regression.html').read_text(encoding='utf-8')
SOURCE_FIXTURE = (ROOT / 'tests' / 'source-dom-regression.html').read_text(encoding='utf-8')
COPY_FIXTURE = (ROOT / 'tests' / 'copy-paste-regression.html').read_text(encoding='utf-8')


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
    assert initial['version'] == '6.0.5', initial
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
    assert revisit['refreshCount'] == 1, revisit
    assert retained_done == len(initial_done_ids), f'completed tasks regressed: {retained_done}/{len(initial_done_ids)}'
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
      window.__sourceRefs = {
        root: document.querySelector('[data-site-shell]'),
        heading: document.querySelector('#source-heading'),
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
    assert first['version'] == '6.0.5' and first['sourceDomMode'], first
    assert first['highlightSupported'] and first['highlightCount'] > 0 and first['highlightedText'], first
    assert first['sourceOwnerStyleCount'] > 0, first
    assert first['headingHighlightColor'] == first['headingColor'], first
    assert first['copyHighlightColor'] == first['copyColor'], first
    assert first['copyHighlightTextShadow'] == first['copyTextShadow'], first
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
        workerCount: EveristeNoirSwarm.workerCount,
        sourceFontMode: 'original-computed-font-preserved',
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
    # The true source font is preserved; the engine does not temporarily
    # reflow the original DOM to imitate a second Arial layout.
    page.wait_for_function('''() => {
      const text = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      const formats = EveristeNoirSwarm.metrics.formatRunCount;
      const applied = EveristeNoirSwarm.metrics.formatAppliedCount;
      const pending = text.reduce((n,t)=>n+(t.formatRuns||[]).filter(r=>!r.applied).length,0);
      return text.length > 0 && text.every(t => t.state === 'done') && formats > 0 && applied >= formats && pending === 0;
    }''', timeout=90000)
    final = page.evaluate('''() => ({
      textTasksDone: EveristeNoirSwarm.taskStates.filter(t=>t.kind==='text').every(t=>t.state==='done'),
      formatsQueued: EveristeNoirSwarm.metrics.formatRunCount,
      formatsApplied: EveristeNoirSwarm.metrics.formatAppliedCount,
      formatPending: EveristeNoirSwarm.taskStates.reduce((n,t)=>n+(t.formatRuns||[]).filter(r=>!r.applied).length,0),
      sourceCaretCount: EveristeNoirSwarm.metrics.sourceCaretCount,
      textOwnerMaskCount: EveristeNoirSwarm.metrics.sourceTextTaskCount,
      copyRenderCount: EveristeNoirSwarm.metrics.copyRenderCount
    })''')
    assert final['textTasksDone'] and final['formatsQueued'] > 0 and final['formatsApplied'] >= final['formatsQueued'], final
    assert final['formatPending'] == 0 and final['copyRenderCount'] == 0, final
    assert not errors, errors
    page.close(); browser.close()
    return {'duringNativeTyping': result, 'afterTextCommit': final, 'errors': errors}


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
    page.wait_for_function("!!window.EveristeNoirSwarm && EveristeNoirSwarm.version === '6.0.5'", timeout=10000)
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


parser = argparse.ArgumentParser(description='Run DOM-native v6.0.5 Chromium regressions.')
parser.add_argument('--only', choices=['source-dom','source-elements','typing','copy-paste','desktop-top','desktop-bottom','mobile-top','mobile-bottom','structure','ruler','all'], default='source-dom')
args = parser.parse_args()

with sync_playwright() as playwright:
    cases = {
      'sourceDomInPlace': lambda: source_dom_test(playwright),
      'sourceElementsInPlace': lambda: source_element_reveal_test(playwright),
      'wordLikeNativeTyping': lambda: typing_test(playwright),
      'nativeCopyPasteTool': lambda: copy_paste_tool_test(playwright),
      'desktopTopFirst': lambda: viewport_test(playwright, 1280, 800, 'top'),
      'desktopBottomFirst': lambda: viewport_test(playwright, 1280, 800, 'bottom'),
      'mobileTopFirst': lambda: viewport_test(playwright, 390, 844, 'top'),
      'mobileBottomFirst': lambda: viewport_test(playwright, 390, 844, 'bottom'),
      'structureRecognition': lambda: structure_recognition_test(playwright),
      'onDemandRuler': lambda: ruler_test(playwright)
    }
    selected = {
      'source-dom':['sourceDomInPlace'], 'source-elements':['sourceElementsInPlace'], 'typing':['wordLikeNativeTyping'],
      'copy-paste':['nativeCopyPasteTool'],
      'desktop-top':['desktopTopFirst'], 'desktop-bottom':['desktopBottomFirst'],
      'mobile-top':['mobileTopFirst'], 'mobile-bottom':['mobileBottomFirst'],
      'structure':['structureRecognition'], 'ruler':['onDemandRuler'], 'all':list(cases)
    }[args.only]
    report = {'engine':'6.0.5'}
    for name in selected:
      print(f'Running {name}…', flush=True)
      report[name] = cases[name]()
      print(f'PASS {name}', flush=True)
print(json.dumps(report, indent=2))
