"""Portable Chromium regression runner for EveristeNoir Swarm Engine v5.8.9.

Requirements:
  pip install playwright
  playwright install chromium

Run from the package root:
  python tests/run-playwright-regressions.py --only desktop-top
  python tests/run-playwright-regressions.py --only desktop-bottom
  python tests/run-playwright-regressions.py --only mobile-top
  python tests/run-playwright-regressions.py --only mobile-bottom
  python tests/run-playwright-regressions.py --only typing
  python tests/run-playwright-regressions.py --only structure
  python tests/run-playwright-regressions.py --only handoff-ruler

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


def viewport_test(playwright, width: int, height: int, start: str) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=2 if width < 500 else 1)
    errors: list[str] = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    page.set_content(sample_html(), wait_until='load')
    page.evaluate("document.documentElement.style.scrollBehavior='auto'")
    page.wait_for_function('document.documentElement.scrollHeight > innerHeight', timeout=5000)
    page.wait_for_timeout(240)
    if start == 'bottom':
        page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
        page.wait_for_function('Math.abs(scrollY - (document.documentElement.scrollHeight - innerHeight)) < 3', timeout=3000)
    initial_scroll = page.evaluate('scrollY')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('window.EveristeNoirSwarm.metrics.livePageExposed === true', timeout=28000)
    # Exercise the pointer-avoidance field while workers are active.
    page.mouse.move(width * 0.52, height * 0.48)
    page.wait_for_timeout(120)
    initial = page.evaluate('''() => ({
      version: EveristeNoirSwarm.version,
      y: scrollY,
      pageHeight: document.documentElement.scrollHeight,
      metrics: EveristeNoirSwarm.metrics,
      workerConfig: {base: EveristeNoirSwarm.config.workers, max: EveristeNoirSwarm.config.maxWorkers, dots: EveristeNoirSwarm.config.agentDots},
      workerCount: EveristeNoirSwarm.workerCount,
      tasks: EveristeNoirSwarm.taskStates.map(t => ({id:t.id,y:t.y,state:t.state,hidden:t.hiddenByEngine}))
    })''')
    assert initial['version'] == '5.8.9'
    assert initial['metrics']['initialViewportTaskCount'] > 0
    assert initial['metrics']['refreshCount'] == 0
    assert initial['metrics']['handoffMode'] == 'direct-source-dom', initial['metrics']
    assert initial['metrics']['morphTransitionCount'] == 0, initial['metrics']
    assert initial['metrics']['revealDuration'] == 0, initial['metrics']
    expected_base = 4 if width < 700 else 6
    expected_max = 5 if width < 700 else 8
    assert initial['workerConfig']['base'] == expected_base, initial
    assert initial['workerConfig']['max'] == expected_max, initial
    assert initial['workerCount'] >= expected_base, initial
    assert initial['workerCount'] <= expected_max, initial
    assert any(t['hidden'] and t['state'] == 'pending' for t in initial['tasks']), 'offscreen tasks should remain masked'
    if start == 'bottom':
        assert initial_scroll > initial['pageHeight'] * .45, 'bottom-first position was not restored before boot'
        page.evaluate('scrollTo(0, 0)')
    else:
        assert initial_scroll < 8, 'top-first should start at top'
        page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    initial_done_ids = [t['id'] for t in initial['tasks'] if t['state'] == 'done']
    page.wait_for_timeout(3000)
    after_scroll = page.evaluate('''() => ({
      y: scrollY, metrics: EveristeNoirSwarm.metrics,
      activeInViewport: EveristeNoirSwarm.taskStates.some(t => t.state === 'active' && t.y < scrollY + innerHeight && t.y + 120 > scrollY)
    })''')
    assert after_scroll['metrics']['refreshCount'] == 1
    assert after_scroll['activeInViewport'] or after_scroll['metrics']['completed'] >= initial['metrics']['completed']
    page.evaluate(f'scrollTo(0, {initial_scroll})')
    page.wait_for_timeout(750)
    revisit = page.evaluate('''() => ({
      refreshCount: EveristeNoirSwarm.metrics.refreshCount,
      states: EveristeNoirSwarm.taskStates.map(t => ({id:t.id,state:t.state}))
    })''')
    revisit_states = {t['id']: t['state'] for t in revisit['states']}
    retained_done = sum(1 for task_id in initial_done_ids if revisit_states.get(task_id) == 'done')
    assert revisit['refreshCount'] == 1
    assert retained_done == len(initial_done_ids), f'completed tasks regressed: {retained_done}/{len(initial_done_ids)}'
    assert not errors, errors
    result = {
      'viewport': f'{width}x{height}', 'start': start,
      'initialScrollY': initial_scroll,
      'initialViewportTasks': initial['metrics']['initialViewportTaskCount'],
      'workerConfig': initial['workerConfig'],
      'workersInitialized': initial['workerCount'],
      'initialCompleted': initial['metrics']['completed'],
      'initialPendingHidden': sum(1 for t in initial['tasks'] if t['hidden'] and t['state'] == 'pending'),
      'refreshAfterScroll': after_scroll['metrics']['refreshCount'],
      'retainedInitialDone': retained_done,
      'initialDoneCount': len(initial_done_ids),
      'averageFrameMs': after_scroll['metrics']['averageFrameMs'],
      'errors': errors
    }
    page.close()
    browser.close()
    return result


def typing_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    html = strip_engine_script(TYPING_FIXTURE)
    page = browser.new_page(viewport={'width': 1100, 'height': 800})
    errors: list[str] = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    page.set_content(html, wait_until='load')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_timeout(2300)
    page.wait_for_function('''() => {
      const host = document.querySelector('.noir-swarm-overlay-host');
      const glyph = host?.shadowRoot?.querySelector('.noir-typing-glyph[data-font-size-locked="true"]');
      return !!glyph && glyph.textContent.length > 0; // The first typed glyph must exist before measuring it.
    }''', timeout=15000)
    page.wait_for_function('''() => {
      // The heading overlay may already have been handed back to the source
      // page by the time the 6px micro-label is typed. Use persistent audit
      // samples rather than requiring both temporary glyph nodes to coexist.
      const audit = EveristeNoirSwarm.taskStates.flatMap(task => task.typingFontAudit || []);
      return audit.some(sample => sample.sourceFontPx >= 40)
        && audit.some(sample => Math.abs(sample.sourceFontPx - 6) < .01);
    }''', timeout=30000)
    result = page.evaluate('''() => {
      const allText = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      const active = allText.filter(t => t.state === 'active');
      const fontAudit = allText.flatMap(t => t.typingFontAudit || []);
      const host = document.querySelector('.noir-swarm-overlay-host');
      const caretNodes = host?.shadowRoot?.querySelectorAll('.noir-typing-caret') || [];
      const profiles = active.map(t => t.typingProfile).filter(Boolean);
      return {
        activeTextTasks: active.length,
        inlineTypingTasks: active.filter(t => t.typingModel === 'source-anchored-dom-glyphs').length,
        sourceAnchoredTasks: allText.filter(t => t.sourceLayoutCaptured && t.sourceAnchorCount > 0).length,
        maxAnchorErrorPx: Math.max(0, ...allText.map(t => t.typingAnchorErrorPx || 0)),
        inlineCaretTasks: allText.filter(t => t.typingCaretInline || t.typingCaretWasInline).length,
        detachedCaretTasks: active.filter(t => t.typingCaretInline && t.caretFrontier && t.typingFrontier &&
          Math.abs(t.caretFrontier.index - t.typingFrontier.index) > 1).length,
        typoTasks: EveristeNoirSwarm.metrics.typoTaskCount,
        formatsQueued: EveristeNoirSwarm.metrics.formatRunCount,
        formatsApplied: EveristeNoirSwarm.metrics.formatAppliedCount,
        hyperlinkCount: EveristeNoirSwarm.metrics.hyperlinkCount,
        hyperlinkTasks: EveristeNoirSwarm.metrics.hyperlinkTaskCount,
        inlineCaretDomNodes: caretNodes.length,
        typingSpeedProfiles: profiles.map(p => p.audit?.typingSpeed || null),
      configuredWorkers: EveristeNoirSwarm.config.workers,
      configuredMaxWorkers: EveristeNoirSwarm.config.maxWorkers,
      configuredAgentDots: EveristeNoirSwarm.config.agentDots,
      sourceSizeLockedTasks: allText.filter(t => t.typingFontSizeLocked && t.typingFontSizeMode === 'source-size-from-first-glyph').length,
      firstGlyphFontSizes: fontAudit.slice(0, 32).map(n => ({actual: n.renderedFontPx, source: n.sourceFontPx})),
      headingGlyphFontSizes: fontAudit.filter(n => n.sourceFontPx >= 40).map(n => ({actual: n.renderedFontPx, source: n.sourceFontPx})),
      microGlyphFontSizes: fontAudit.filter(n => Math.abs(n.sourceFontPx - 6) < .01).map(n => ({actual: n.renderedFontPx, source: n.sourceFontPx})),
        headingFontFit: allText.filter(t => t.typingFontFit).map(t => t.typingFontFit),
        headingConfidenceSignals: allText.filter(t => t.typingFontFit?.headingDetected).flatMap(t => t.typingFontFit.headingSignals || []),
        structureHeadingDetected: EveristeNoirSwarm.taskStates.find(t => t.id === 'structure-test-heading')?.visual?.heading === true,
        normalProseDetectedAsHeading: EveristeNoirSwarm.taskStates.find(t => t.id === 'normal-prose')?.visual?.heading === true,
        configuredAgentSpeed: EveristeNoirSwarm.config.agentSpeed,
        configuredBuildSpeed: EveristeNoirSwarm.config.speed,
        progressChromeDisabled: EveristeNoirSwarm.config.showHud === false
          && EveristeNoirSwarm.config.showInspector === false
          && EveristeNoirSwarm.config.showLiveStatus === false
      };
    }''')
    assert result['inlineTypingTasks'] > 0, result
    assert result['sourceAnchoredTasks'] > 0, result
    assert result['maxAnchorErrorPx'] < 1, result
    assert result['inlineCaretTasks'] > 0, result
    assert result['detachedCaretTasks'] == 0, result
    assert result['inlineCaretDomNodes'] > 0, result
    assert result['sourceSizeLockedTasks'] > 0, result
    assert result['firstGlyphFontSizes'] and all(abs(g['actual'] - g['source']) < .01 for g in result['firstGlyphFontSizes']), result
    assert result['headingGlyphFontSizes'] and all(abs(g['actual'] - g['source']) < .01 for g in result['headingGlyphFontSizes']), result
    assert result['microGlyphFontSizes'] and all(abs(g['actual'] - 6) < .01 and abs(g['source'] - 6) < .01 for g in result['microGlyphFontSizes']), result
    assert result['headingFontFit'], result
    assert sum(1 for fit in result['headingFontFit'] if fit['headingDetected']) >= 1, result
    assert 'semantic-heading' in result['headingConfidenceSignals'], result
    assert all(fit['headingSignals'] for fit in result['headingFontFit'] if fit['headingDetected']), result
    assert all(abs(fit['initialFontPx'] - fit['targetFontPx']) < .01 and fit['fontSizeLocked']
               and fit['fontSizeMode'] == 'source-size-from-first-glyph'
               and fit['zoomMode'] == 'disabled-source-size-locked' for fit in result['headingFontFit']), result
    assert all(speed and speed >= 2.3 for speed in result['typingSpeedProfiles']), result
    assert result['progressChromeDisabled'], result
    assert result['configuredWorkers'] == (4 if page.viewport_size['width'] < 700 else 6), result
    assert result['configuredMaxWorkers'] == (5 if page.viewport_size['width'] < 700 else 8), result
    assert result['configuredAgentDots'] == (5 if page.viewport_size['width'] < 700 else 8), result
    assert result['configuredAgentSpeed'] >= 1.85, result
    assert result['configuredBuildSpeed'] >= 1.7, result
    assert result['typoTasks'] > 0, result
    assert result['hyperlinkCount'] > 0 and result['hyperlinkTasks'] > 0, result
    # Wait for the complete text-task schedule (including typing, idle/blink,
    # selection/formatting, colour review, and hyperlink pass). This is
    # intentionally state-driven rather than a brittle fixed sleep.
    page.wait_for_function('''() => {
      const textTasks = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      const formatsQueued = EveristeNoirSwarm.metrics.formatRunCount;
      const formatsApplied = EveristeNoirSwarm.metrics.formatAppliedCount;
      const formatsPending = textTasks.reduce((n,t)=>n+(t.formatRuns||[]).filter(r=>!r.applied).length,0);
      return textTasks.length > 0 && textTasks.every(t => t.state === 'done')
        && formatsQueued > 0 && formatsApplied >= formatsQueued && formatsPending === 0;
    }''', timeout=45000)
    formatted = page.evaluate('''() => ({
      formatsQueued: EveristeNoirSwarm.metrics.formatRunCount,
      formatsApplied: EveristeNoirSwarm.metrics.formatAppliedCount,
      formatsPending: EveristeNoirSwarm.taskStates.reduce((n,t)=>n+(t.formatRuns||[]).filter(r=>!r.applied).length,0),
      textTasksDone: EveristeNoirSwarm.taskStates.filter(t=>t.kind === 'text').every(t=>t.state === 'done'),
      hyperlinksQueued: EveristeNoirSwarm.metrics.hyperlinkCount,
      hyperlinkTasks: EveristeNoirSwarm.metrics.hyperlinkTaskCount
    })''')
    assert formatted['formatsQueued'] > 0, formatted
    assert formatted['formatsApplied'] > 0, formatted
    assert formatted['formatsPending'] == 0, formatted
    assert formatted['hyperlinksQueued'] > 0 and formatted['hyperlinkTasks'] > 0, formatted
    assert not errors, errors
    page.close()
    browser.close()
    return {**result, **formatted, 'errors': errors}


def structure_recognition_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 820})
    errors: list[str] = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    html = strip_engine_script(STRUCTURE_FIXTURE)
    page.set_content(html, wait_until='load')
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('EveristeNoirSwarm.metrics.livePageExposed === true', timeout=20000)
    result = page.evaluate('''() => {
      const tasks = EveristeNoirSwarm.taskStates.filter(t => t.kind === 'text');
      return tasks.map(t => ({
        mode: t.mode,
        fontSize: t.visual?.fontSize,
        heading: !!t.visual?.heading,
        confidence: t.visual?.headingConfidence || 0,
        signals: t.visual?.headingSignals || [],
        state: t.state,
      }));
    }''')
    assert len(result) >= 3, result
    semantic = [t for t in result if 'semantic-heading' in t['signals']]
    named = [t for t in result if 'heading-identity' in t['signals']]
    paragraph = [t for t in result if t['fontSize'] <= 18.1 and not t['heading']]
    assert semantic, result
    assert named, result
    assert paragraph, result
    assert all(t['confidence'] >= .78 for t in semantic + named), result
    assert not errors, errors
    page.close()
    browser.close()
    return {'textTaskCount': len(result), 'semanticHeadings': len(semantic), 'namedStructureHeadings': len(named), 'ordinaryParagraphs': len(paragraph), 'tasks': result, 'errors': errors}


def handoff_ruler_test(playwright) -> dict:
    browser = playwright.chromium.launch(**launch_options())
    page = browser.new_page(viewport={'width': 1100, 'height': 820})
    errors: list[str] = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    fixture = (ROOT / 'tests' / 'handoff-ruler-regression.html').read_text(encoding='utf-8')
    page.set_content(strip_engine_script(fixture), wait_until='load')
    page.evaluate("""() => {
      window.__sourceRoot = document.querySelector('[data-site-shell]');
      window.__revealEvent = null;
      window.addEventListener('everiste:swarm:viewportreveal', event => window.__revealEvent = event.detail);
    }""")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function('!!window.EveristeNoirSwarm', timeout=10000)
    page.wait_for_function('EveristeNoirSwarm.rulerVisible === true && window.__revealEvent !== null', timeout=16000)
    active = page.evaluate("""() => ({
      version: EveristeNoirSwarm.version,
      rulerVisible: EveristeNoirSwarm.rulerVisible,
      rulerProgress: EveristeNoirSwarm.rulerProgress,
      guideCount: EveristeNoirSwarm.rulerGuideCount,
      reveal: window.__revealEvent,
      rootSame: window.__sourceRoot === document.querySelector('[data-site-shell]'),
      rootOpacity: getComputedStyle(window.__sourceRoot).opacity,
      rootVisibility: getComputedStyle(window.__sourceRoot).visibility,
      rootTransition: getComputedStyle(window.__sourceRoot).transitionDuration
    })""")
    assert active['rulerVisible'] and active['guideCount'] > 0, active
    assert active['reveal']['handoffMode'] == 'direct-source-dom', active
    assert active['reveal']['morphTransitionCount'] == 0, active
    assert active['rootSame'], active
    assert active['rootOpacity'] == '1' and active['rootVisibility'] == 'visible', active
    assert active['rootTransition'] in ('0s', '0s, 0s'), active

    # The guide tail must retract while the page is still in its finish phase;
    # this distinguishes on-demand rulers from a permanent edge frame or a
    # ruler that disappears only because the engine was destroyed.
    page.wait_for_function('EveristeNoirSwarm.rulerVisible === false', timeout=5000)
    retracted = page.evaluate("""() => ({
      rulerVisible: EveristeNoirSwarm.rulerVisible,
      rulerProgress: EveristeNoirSwarm.rulerProgress,
      finished: EveristeNoirSwarm.finished,
      livePageExposed: EveristeNoirSwarm.metrics.livePageExposed,
      handoffMode: EveristeNoirSwarm.metrics.handoffMode,
      pendingCount: EveristeNoirSwarm.metrics.pendingCount
    })""")
    assert not retracted['rulerVisible'] and retracted['rulerProgress'] == 0, retracted
    assert retracted['livePageExposed'] and not retracted['finished'], retracted
    assert page.evaluate('EveristeNoirSwarm.metrics.pendingCount > 0'), 'offscreen tasks should still be queued during ruler retraction'

    # Scroll to the remaining viewport frontier and let the entire document
    # finish only after the first ruler has already retracted.
    page.evaluate('scrollTo(0, document.documentElement.scrollHeight - innerHeight)')
    page.wait_for_function('EveristeNoirSwarm.finished === true', timeout=40000)
    page.wait_for_function('EveristeNoirSwarm.rulerVisible === false', timeout=3000)
    final = page.evaluate("""() => ({
      finished: EveristeNoirSwarm.finished,
      revealing: EveristeNoirSwarm.revealing,
      revealDuration: EveristeNoirSwarm.metrics.revealDuration,
      handoffMode: EveristeNoirSwarm.metrics.handoffMode,
      morphTransitionCount: EveristeNoirSwarm.metrics.morphTransitionCount,
      renderMode: EveristeNoirSwarm.metrics.renderMode,
      rulerVisible: EveristeNoirSwarm.rulerVisible,
      rootSame: window.__sourceRoot === document.querySelector('[data-site-shell]'),
      rootOpacity: getComputedStyle(window.__sourceRoot).opacity,
      rootVisibility: getComputedStyle(window.__sourceRoot).visibility
    })""")
    assert final['finished'] and not final['revealing'], final
    assert final['revealDuration'] == 0, final
    assert final['handoffMode'] == 'direct-source-dom' and final['morphTransitionCount'] == 0, final
    assert final['renderMode'] == 'ambient-source-dom', final
    assert not final['rulerVisible'], final
    assert final['rootSame'] and final['rootOpacity'] == '1' and final['rootVisibility'] == 'visible', final
    assert not errors, errors
    page.close()
    browser.close()
    return {'duringBuild': active, 'afterRulerRetraction': retracted, 'afterHandoff': final, 'errors': errors}


parser = argparse.ArgumentParser(description='Run one or all v5.8.9 Chromium regressions.')
parser.add_argument('--only', choices=['desktop-top', 'desktop-bottom', 'mobile-top', 'mobile-bottom', 'typing', 'structure', 'handoff-ruler', 'all'], default='desktop-bottom')
args = parser.parse_args()

with sync_playwright() as playwright:
    cases = {
      'desktopTopFirst': lambda: viewport_test(playwright, 1280, 800, 'top'),
      'desktopBottomFirst': lambda: viewport_test(playwright, 1280, 800, 'bottom'),
      'mobileTopFirst': lambda: viewport_test(playwright, 390, 844, 'top'),
      'mobileBottomFirst': lambda: viewport_test(playwright, 390, 844, 'bottom'),
      'wordLikeTyping': lambda: typing_test(playwright),
      'structureRecognition': lambda: structure_recognition_test(playwright),
      'handoffAndRuler': lambda: handoff_ruler_test(playwright)
    }
    selected = {
      'desktop-top': ['desktopTopFirst'],
      'desktop-bottom': ['desktopBottomFirst'],
      'mobile-top': ['mobileTopFirst'],
      'mobile-bottom': ['mobileBottomFirst'],
      'typing': ['wordLikeTyping'],
      'structure': ['structureRecognition'],
      'handoff-ruler': ['handoffAndRuler'],
      'all': list(cases)
    }[args.only]
    report = {'engine': '5.8.9'}
    for name in selected:
      print(f'Running {name}…', flush=True)
      report[name] = cases[name]()
      print(f'PASS {name}', flush=True)
print(json.dumps(report, indent=2))
