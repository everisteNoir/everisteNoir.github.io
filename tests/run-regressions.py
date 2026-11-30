#!/usr/bin/env python3
"""EveristeNoir v5.9.1 Chromium regression runner.

Requires: pip install playwright && playwright install chromium
A system Chromium is used automatically if found. Each case gets a fresh
browser process to isolate GPU/canvas state.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
import json
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
TESTS = ROOT / "tests"
ENGINE = (ROOT / "js" / "swarm-rebuild.js").read_text()
HTML = (ROOT / "index.html").read_text()
CSS = (ROOT / "css" / "style.css").read_text()


def chromium_path():
    return shutil.which("chromium") or shutil.which("chromium-browser") or shutil.which("google-chrome")


def build_test_page():
    page = HTML
    page = re.sub(r'<link[^>]+fonts\.googleapis\.com[^>]*>', "", page)
    page = re.sub(r'<link[^>]+fonts\.gstatic\.com[^>]*>', "", page)
    page = page.replace('<link rel="stylesheet" href="css/style.css">', "<style>" + CSS + "</style>")
    page = re.sub(r'<script src="js/swarm-rebuild\.js" defer></script>', "", page)
    page = re.sub(r'<script src="js/main\.js" defer></script>', "", page)
    return page


def launch_browser(playwright):
    opts = {"headless": True, "args": ["--no-sandbox", "--disable-dev-shm-usage"]}
    executable = chromium_path()
    if executable:
        opts["executable_path"] = executable
    return playwright.chromium.launch(**opts)


def run_viewport(playwright, width, height, start):
    errors = []
    browser = launch_browser(playwright)
    page = browser.new_page(
        viewport={"width": width, "height": height},
        device_scale_factor=2 if width < 500 else 1,
    )
    page.on("pageerror", lambda err: errors.append("pageerror: " + str(err)))
    page.on("console", lambda msg: errors.append("console: " + msg.text) if msg.type == "error" else None)
    page.set_content(build_test_page(), wait_until="load")
    page.evaluate("document.documentElement.style.scrollBehavior='auto'; window.__rootIdentity=document.body")
    page.wait_for_function("document.documentElement.scrollHeight > innerHeight", timeout=10000)
    if start == "bottom":
        page.evaluate("scrollTo(0, document.documentElement.scrollHeight - innerHeight)")
        page.wait_for_function("Math.abs(scrollY-(document.documentElement.scrollHeight-innerHeight))<4", timeout=3000)
    initial_y = page.evaluate("scrollY")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("typeof window.EveristeNoirSwarm !== 'undefined'", timeout=10000)
    page.wait_for_function("EveristeNoirSwarm.metrics.livePageExposed === true", timeout=45000)
    initial = page.evaluate("""() => ({
      version: EveristeNoirSwarm.version,
      scrollY,
      metrics: EveristeNoirSwarm.metrics,
      tasks: EveristeNoirSwarm.taskStates.map(t => ({id:t.id, y:t.y, state:t.state, hidden:t.hiddenByEngine}))
    })""")
    assert initial["version"] == "5.9.1", initial["version"]
    assert initial["metrics"]["initialViewportTaskCount"] > 0, initial["metrics"]
    assert initial["metrics"]["refreshCount"] == 0, initial["metrics"]
    assert any(t["state"] == "pending" and t["hidden"] for t in initial["tasks"]), "offscreen tasks must remain masked"
    if start == "bottom":
        assert initial_y > initial["metrics"]["pageHeight"] * 0.5
    else:
        assert initial_y < 8

    initially_done = [t["id"] for t in initial["tasks"] if t["state"] == "done"]
    page.evaluate("scrollTo(0, 0)" if start == "bottom" else "scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(2600)
    after = page.evaluate("""() => ({
      scrollY,
      metrics: EveristeNoirSwarm.metrics,
      rootSame: window.__rootIdentity === document.body,
      tasks: EveristeNoirSwarm.taskStates.map(t => ({id:t.id, state:t.state, hidden:t.hiddenByEngine}))
    })""")
    assert after["rootSame"], "DOM root identity changed"
    assert after["metrics"]["refreshCount"] == 0, after["metrics"]
    assert after["metrics"]["completed"] >= initial["metrics"]["completed"], after["metrics"]

    page.evaluate(f"scrollTo(0, {initial_y})")
    page.wait_for_timeout(500)
    back = page.evaluate("""() => ({
      metrics: EveristeNoirSwarm.metrics,
      states: EveristeNoirSwarm.taskStates.map(t => ({id:t.id, state:t.state}))
    })""")
    state_map = {t["id"]: t["state"] for t in back["states"]}
    retained = sum(state_map.get(task_id) == "done" for task_id in initially_done)
    assert retained == len(initially_done), {"retained": retained, "initialDone": len(initially_done)}
    assert back["metrics"]["refreshCount"] == 0
    assert not errors, errors

    result = {
        "case": f"{width}x{height}-{start}",
        "initialScrollY": initial_y,
        "initialViewportTasks": initial["metrics"]["initialViewportTaskCount"],
        "initialDone": len(initially_done),
        "offscreenMasked": sum(t["state"] == "pending" and t["hidden"] for t in initial["tasks"]),
        "afterScrollCompleted": after["metrics"]["completed"],
        "refreshCountAfterScroll": after["metrics"]["refreshCount"],
        "retainedDone": retained,
        "rootIdentityStable": after["rootSame"],
        "errors": errors,
    }
    page.evaluate("EveristeNoirSwarm.destroy()")
    browser.close()
    return result


def run_typing(playwright):
    fixture = (TESTS / "typing-regression.html").read_text()
    errors = []
    browser = launch_browser(playwright)
    page = browser.new_page(viewport={"width": 1100, "height": 850})
    page.on("pageerror", lambda err: errors.append("pageerror: " + str(err)))
    page.on("console", lambda msg: errors.append("console: " + msg.text) if msg.type == "error" else None)
    page.set_content(fixture, wait_until="load")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("typeof window.EveristeNoirSwarm !== 'undefined'", timeout=10000)
    page.wait_for_function("EveristeNoirSwarm.taskStates.some(t => t.id === 'typing-target' && t.state === 'active')", timeout=20000)
    page.wait_for_function("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      return t && ['insert','mistake','backspace'].includes(t.typingAction?.kind) && t.typingCaretInline;
    }""", timeout=20000)
    active = page.evaluate("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      const host = [...document.querySelectorAll('*')].find(x => x.shadowRoot?.querySelector('.noir-typing-caret'));
      const caret = host?.shadowRoot?.querySelector('.noir-typing-caret');
      const css = caret && getComputedStyle(caret);
      return {inline:t.typingCaretInline, opacity:css?.opacity, display:css?.display, borderLeftWidth:css?.borderLeftWidth,
        height:caret?.getBoundingClientRect().height, fontSize:css?.fontSize, blinking:!!caret?.classList.contains('is-blinking')};
    }""")
    assert active["inline"] and active["opacity"] == "1" and active["display"] == "inline" and active["borderLeftWidth"] == "2px" and not active["blinking"], active
    ratio = float(active["height"]) / float(active["fontSize"].replace("px", ""))
    assert 0.9 <= ratio <= 1.8, active

    # The text node itself must grow from left to right, not appear as a full
    # paragraph whose later glyphs are merely hidden by a paint mask.
    page.wait_for_function("""() => {
      const host=[...document.querySelectorAll('*')].find(x=>x.shadowRoot?.querySelector('.noir-typing-mirror'));
      return (host?.shadowRoot?.querySelector('.noir-typing-mirror')?.textContent?.length || 0) > 0;
    }""", timeout=15000)
    before_chars = page.evaluate("""() => {
      const host=[...document.querySelectorAll('*')].find(x=>x.shadowRoot?.querySelector('.noir-typing-mirror'));
      return host?.shadowRoot?.querySelector('.noir-typing-mirror')?.textContent?.length || 0;
    }""")
    page.wait_for_timeout(320)
    after_chars = page.evaluate("""() => {
      const host=[...document.querySelectorAll('*')].find(x=>x.shadowRoot?.querySelector('.noir-typing-mirror'));
      const clone=host?.shadowRoot?.querySelector('.noir-typing-mirror');
      const caret=host?.shadowRoot?.querySelector('.noir-typing-caret');
      const previous=caret?.previousSibling; let delta=null;
      if(previous?.nodeType===Node.TEXT_NODE && previous.length) {
        const range=document.createRange(); range.setStart(previous,previous.length-1); range.setEnd(previous,previous.length);
        delta=Math.abs(caret.getBoundingClientRect().left-range.getBoundingClientRect().right);
      }
      return {count:clone?.textContent?.length||0,total:document.querySelector('[data-layer="typing-target"]')?.textContent?.length||0,delta};
    }""")
    assert 0 < before_chars < after_chars["count"] < after_chars["total"], {"before":before_chars,"after":after_chars}
    if after_chars["delta"] is not None:
        assert after_chars["delta"] <= 2.5, after_chars

    page.wait_for_function("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      return t && t.typingCaretState === 'idle-wait' && t.typingCaretIdleMs >= 450 && t.typingCaretIdleMs < 500;
    }""", timeout=30000)
    pre = page.evaluate("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      const caret = [...document.querySelectorAll('*')].map(x => x.shadowRoot?.querySelector('.noir-typing-caret')).find(Boolean);
      return {idleMs:t.typingCaretIdleMs, opacity:caret ? getComputedStyle(caret).opacity : null,
        blinking:!!caret?.classList.contains('is-blinking')};
    }""")
    assert pre["opacity"] == "1" and not pre["blinking"], pre

    page.wait_for_function("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      return t && t.typingCaretState === 'blinking' && t.typingCaretIdleMs >= 500;
    }""", timeout=4000)
    blink_on = page.evaluate("""() => {
      const caret = [...document.querySelectorAll('*')].map(x => x.shadowRoot?.querySelector('.noir-typing-caret')).find(Boolean);
      return {opacity:caret ? getComputedStyle(caret).opacity : null,
        timing:caret ? getComputedStyle(caret).animationTimingFunction : null};
    }""")
    page.wait_for_timeout(560)
    blink_off = page.evaluate("""() => {
      const caret = [...document.querySelectorAll('*')].map(x => x.shadowRoot?.querySelector('.noir-typing-caret')).find(Boolean);
      return caret ? getComputedStyle(caret).opacity : null;
    }""")
    page.wait_for_timeout(540)
    blink_on_next = page.evaluate("""() => {
      const caret = [...document.querySelectorAll('*')].map(x => x.shadowRoot?.querySelector('.noir-typing-caret')).find(Boolean);
      return caret ? getComputedStyle(caret).opacity : null;
    }""")
    assert blink_on["opacity"] == "1" and str(blink_on["timing"]).startswith("steps"), blink_on
    assert blink_off == "0" and blink_on_next == "1", {"off": blink_off, "nextOn": blink_on_next}

    profile = page.evaluate("EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target').typingProfile")
    audit = profile["audit"]
    assert 35 <= audit["keyDelayMin"] <= audit["keyDelayMax"] <= 95, audit
    assert 80 <= audit["spacePauseMin"] <= audit["spacePauseMax"] <= 140, audit
    assert 250 <= audit["punctuationPauseMin"] <= audit["punctuationPauseMax"] <= 450, audit
    assert audit["typoHoldMs"] == 180 and profile["typoCount"] == 1, audit
    assert [x["kind"] for x in audit["typoSequence"]] == ["mistake", "pause", "backspace"], audit
    assert audit["typoSequence"][1]["weight"] == 180, audit

    page.wait_for_function("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      return t && t.state === 'done' && t.formatAppliedCount === t.formatRuns.length;
    }""", timeout=30000)
    formatting = page.evaluate("""() => {
      const t = EveristeNoirSwarm.taskStates.find(t => t.id === 'typing-target');
      return {formatRuns:t.formatRuns.length, formatAppliedCount:t.formatAppliedCount,
        refreshCount:EveristeNoirSwarm.metrics.refreshCount};
    }""")
    assert formatting["formatRuns"] >= 2 and formatting["formatRuns"] == formatting["formatAppliedCount"], formatting
    assert not errors, errors
    page.evaluate("EveristeNoirSwarm.destroy()")
    browser.close()
    return {
        "case": "word-like-typing", "activeCaret": active, "before500ms": pre,
        "blinkOn": blink_on, "blinkOffAfter530ms": blink_off,
        "blinkOnAfterNext530ms": blink_on_next, "typingProfile": profile,
        "formatting": formatting, "errors": errors,
    }


def run_features(playwright):
    fixture = (TESTS / "hyperlink-duplicate-regression-v5.9.1.html").read_text()
    errors = []
    browser = launch_browser(playwright)
    page = browser.new_page(viewport={"width": 1100, "height": 900})
    page.on("pageerror", lambda err: errors.append("pageerror: " + str(err)))
    page.on("console", lambda msg: errors.append("console: " + msg.text) if msg.type == "error" else None)
    page.set_content(fixture, wait_until="load")
    page.add_script_tag(content=ENGINE)
    page.wait_for_function("window.EveristeNoirSwarm && EveristeNoirSwarm.metrics.hyperlinkCount === 2", timeout=10000)
    page.wait_for_function("EveristeNoirSwarm.metrics.duplicateFrameCount >= 2", timeout=10000)
    initial = page.evaluate("""() => ({version:EveristeNoirSwarm.version,metrics:EveristeNoirSwarm.metrics,
      tasks:EveristeNoirSwarm.taskStates.map(t=>({id:t.id,kind:t.kind,state:t.state,links:t.hyperlinkCount,
        linkStart:t.hyperlinkStartProgress,linkEnd:t.hyperlinkEndProgress,duplicateMaster:t.duplicateMaster,
        duplicateIndex:t.duplicateIndex,parentId:t.parentId}))})""")
    assert initial["version"] == "5.9.1", initial["version"]
    assert initial["metrics"]["hyperlinkCount"] == 2, initial["metrics"]
    assert initial["metrics"]["duplicateFrameCount"] >= 2, initial["metrics"]
    linked = [task for task in initial["tasks"] if task["links"] > 0]
    assert len(linked) == 2 and all(task["linkEnd"] > task["linkStart"] for task in linked), linked
    copies = [task for task in initial["tasks"] if task["kind"] == "frame" and task["duplicateMaster"]]
    assert len(copies) >= 2 and sorted(task["duplicateIndex"] for task in copies) == [1, 2], copies

    page.wait_for_function("EveristeNoirSwarm.taskStates.some(t => t.hyperlinkCount > 0 && t.linkReview && t.linkReview.stage)", timeout=35000)
    stage = page.evaluate("""() => {const task=EveristeNoirSwarm.taskStates.find(t=>t.hyperlinkCount>0 && t.linkReview);
      return task ? {stage:task.linkReview.stage,display:task.linkReview.display,progress:task.linkReview.progress} : null;}""")
    assert stage and stage["stage"] in {"select-link-text","insert-/-link","paste-destination","apply-hyperlink","link-attached"}, stage
    assert not errors, errors
    page.evaluate("EveristeNoirSwarm.destroy()")
    browser.close()
    return {"case":"hyperlink-and-repeat-copy-paste","linksDetected":len(linked),
      "duplicateFrames":len(copies),"linkToolStage":stage,"errors":errors}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", choices=["all", "typing", "viewport", "features"], default="all")
    parser.add_argument("--case", choices=["desktop-top", "desktop-bottom", "mobile-top", "mobile-bottom"], default=None,
                        help="Run exactly one viewport case in its own Chromium process.")
    parser.add_argument("--output", default=str(TESTS / "runtime-results-v5.9.0.json"))
    args = parser.parse_args()
    results = []
    viewport_cases = {
        "desktop-top": (1280, 800, "top"),
        "desktop-bottom": (1280, 800, "bottom"),
        "mobile-top": (390, 844, "top"),
        "mobile-bottom": (390, 844, "bottom"),
    }
    with sync_playwright() as playwright:
        if args.case:
            results.append(run_viewport(playwright, *viewport_cases[args.case]))
        else:
            if args.suite in ("all", "viewport"):
                for case in viewport_cases.values():
                    results.append(run_viewport(playwright, *case))
            if args.suite in ("all", "typing"):
                results.append(run_typing(playwright))
            if args.suite in ("all", "features"):
                results.append(run_features(playwright))
    report = {"engineVersion": "5.9.1", "browser": "Chromium", "cases": results, "passed": len(results), "errors": []}
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
