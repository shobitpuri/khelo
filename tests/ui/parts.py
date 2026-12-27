"""The parts page: every matchbox part is readable, big enough and behaves."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

GAMES = (Path(__file__).parents[2] / "web/app/registry.js").read_text(encoding="utf-8").count("title:")
BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SIZES = [(360, 640), (390, 844), (1600, 900)]
AUDIT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit.js"), encoding="utf-8").read()
failures = []

WEAK_TEXT = """() => {
  const parse = value => value.match(/[\\d.]+/g).map(Number);
  const light = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const behind = el => {
    for (let node = el; node; node = node.parentElement) {
      const colour = parse(getComputedStyle(node).backgroundColor);
      if (colour.length === 3 || colour[3] === 1) return colour;
    }
    return [255, 255, 255];
  };
  const weak = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const style = getComputedStyle(el);
    const pair = [light(parse(style.color)), light(behind(el))].sort((a, b) => b - a);
    const ratio = (pair[0] + .05) / (pair[1] + .05);
    if (ratio < (parseFloat(style.fontSize) >= 24 ? 3 : 4.5)) weak.push(`${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
  }
  return weak;
}"""

BARE_PIECES = """() => {
  const ink = getComputedStyle(document.body).getPropertyValue('--ink').trim();
  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.color = ink;
  const wanted = getComputedStyle(probe).color;
  probe.remove();
  return [...document.querySelectorAll('.m-piece')].filter(el => {
    const style = getComputedStyle(el);
    return parseFloat(style.borderTopWidth) < 2 || style.borderTopColor !== wanted || !el.closest('.m-sheet');
  }).length;
}"""

LOOSE_HOVERS = """() => {
  const sheet = [...document.styleSheets].find(s => (s.href || '').endsWith('/label.css'));
  return [...sheet.cssRules].filter(rule => rule.selectorText && rule.selectorText.includes(':hover')).map(rule => rule.selectorText);
}"""


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"), flush=True)
    if not ok:
        failures.append(name)


def open_parts(browser, width, height, **options):
    page = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 600, is_mobile=width < 600, **options).new_page()
    page.on("pageerror", lambda e: failures.append(str(e)) or print("FAIL page error", e))
    page.set_default_timeout(8000)
    response = page.goto(BASE + "/parts.html")
    if not response.ok or not page.url.endswith("/parts.html"):
        check("the parts page opens", False, response.status)
        sys.exit(1)
    page.wait_for_function("document.fonts.status === 'loaded' && document.querySelectorAll('.m-label').length > 0")
    return page


def looks_right(browser, width, height):
    page = open_parts(browser, width, height)
    size = f"at {width}x{height}"
    check(f"every game has a label {size}", page.locator("#labels .m-label").count() == GAMES)
    check(f"all text is easy to read {size}", not page.evaluate(WEAK_TEXT), page.evaluate(WEAK_TEXT))
    check(f"every piece is outlined and on paper {size}", page.locator("#pieces .m-piece").count() == 12 and page.evaluate(BARE_PIECES) == 0)
    short = page.evaluate("[...document.querySelectorAll('.m-go')].filter(b => b.offsetHeight < 56).length")
    check(f"main buttons are at least 56 px tall {size}", short == 0, short)
    issues = [f"{i['kind']} {i['el']} {i['detail']}" for i in page.evaluate(AUDIT)]
    check(f"the layout audit finds nothing {size}", not issues, issues)
    page.close()


def box_opens(browser):
    page = open_parts(browser, 390, 844)
    before = page.locator("#box .m-sleeve").bounding_box()["y"]
    page.click("#openBox")
    page.wait_for_timeout(600)
    moved = page.locator("#box .m-sleeve").bounding_box()["y"] - before
    check("opening the box slides the sleeve at least 60 px", moved >= 60, moved)
    tray, box = (page.locator(s).bounding_box()["y"] for s in ("#box .m-tray", "#box"))
    check("the tray covers nothing above the box", tray >= box, (tray, box))
    check("hover styles wait for a device that hovers", not page.evaluate(LOOSE_HOVERS), page.evaluate(LOOSE_HOVERS))
    page.close()


RUN = """async ([kind, options]) => {
  const { createMoments } = await import('/games/shared/moments.js');
  const sounds = [];
  const moments = createMoments({ play: name => sounds.push(name), silent: !!options.silent, confettiBox: document.getElementById('confetti') });
  const el = document.querySelector('#moment');
  const hits = [];
  const started = performance.now();
  const ended = moments[kind](el, { colour: '#2563e0', impact: () => hits.push(performance.now() - started) });
  const first = el.getAnimations()[0];
  const lasts = first ? first.effect.getTiming().duration : 0;
  let cut = 0;
  if (options.finishAfter) {
    await new Promise(done => setTimeout(done, options.finishAfter));
    cut = performance.now();
    moments.finish();
  }
  await ended;
  const took = performance.now() - (cut || started);
  return { took, lasts, hits, sounds, moving: el.getAnimations().filter(a => a.playState === 'running').length };
}"""


def moments_behave(browser):
    page = open_parts(browser, 390, 844)
    run = lambda kind, **options: page.evaluate(RUN, [kind, options])
    small = run("small")
    check("a small moment lasts at most 250 ms", 0 < small["lasts"] <= 250, small)
    big = run("big")
    check("a big moment hits once, after a pause of 250 to 400 ms", len(big["hits"]) == 1 and 250 <= big["lasts"] <= 400 and big["hits"][0] >= big["lasts"] - 20, big)
    cut = run("big", finishAfter=50)
    check("finishing a big moment early still hits once, at once", len(cut["hits"]) == 1 and cut["hits"][0] < cut["lasts"] and not cut["moving"], cut)
    win = run("win")
    check("a win ends by itself", win["took"] < 3000 and not win["moving"], win)
    heard = [run(kind)["sounds"] for kind in ("small", "big", "win")]
    check("small, big and win each ask for their own sound", heard == [["small"], ["big"], ["win"]], heard)
    quiet = [run(kind, silent=True)["sounds"] for kind in ("small", "big", "win")]
    check("remotes make no sound", quiet == [[], [], []], quiet)
    page.close()

    calm = open_parts(browser, 390, 844, reduced_motion="reduce")
    ends = [calm.evaluate(RUN, [kind, {}]) for kind in ("small", "big", "win")]
    check("moments are instant for people who want less motion", all(not e["lasts"] and not e["moving"] for e in ends) and len(ends[1]["hits"]) == 1, ends)
    calm.close()


IN_HIDDEN_FRAME = """async style => {
  const frame = document.createElement('iframe');
  frame.style.cssText = style;
  frame.src = '/parts.html';
  document.body.append(frame);
  await new Promise(done => { frame.onload = done; });
  const { createMoments } = await frame.contentWindow.eval("import('/games/shared/moments.js')");
  const moments = createMoments({ confettiBox: frame.contentDocument.getElementById('confetti') });
  let hits = 0;
  const ended = moments.big(frame.contentDocument.getElementById('moment'), { impact: () => hits++ }).then(() => true);
  const inTime = await Promise.race([ended, new Promise(done => setTimeout(() => done(false), 1500))]);
  frame.remove();
  return [hits, inTime];
}"""


def moments_run_unseen(browser):
    page = open_parts(browser, 390, 844)
    for name, style in (("out of sight", "position:fixed;left:-9999px;width:1600px;height:900px"), ("not displayed", "display:none"), ("invisible", "visibility:hidden;position:fixed;width:1px;height:1px")):
        result = page.evaluate(IN_HIDDEN_FRAME, style)
        check(f"a big moment still hits and ends in a frame that is {name}", result == [1, True], result)
    page.close()


INK_ON_CANVAS = """match => {
  const { width, height } = match.canvas;
  const data = match.context.getImageData(0, 0, width, height).data;
  let sum = 0;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i]) filled++;
    sum = (sum * 31 + data[i] + data[i - 1] + data[i - 2] + data[i - 3]) % 1000000007;
  }
  return [filled, sum];
}"""


def pixels(match, redraw=None):
    """Chrome changes how it draws after the first reads, so only the last counts."""
    for _ in range(4):
        if redraw:
            match.evaluate(redraw)
        drawn = match.evaluate(INK_ON_CANVAS)
        match.page.wait_for_timeout(60)
    return drawn


def match_burns(browser):
    page = open_parts(browser, 390, 844)
    match = page.locator("#timer")
    share = "m => (m.endsAt - performance.now() / 1000) / m.total"
    lasting = page.locator("khelo-match[total='800']")
    first, second = pixels(lasting), pixels(lasting)
    check("the flame is drawn and keeps moving", first[0] > 500 and first[1] != second[1], (first, second))
    match.evaluate("m => { m.setAttribute('total', 2); m.setAttribute('left', 2); }")
    page.wait_for_timeout(300)
    check("the match burns down with the time", 0.7 < match.evaluate(share) < 0.9, match.evaluate(share))
    score = page.locator("khelo-match[head='#2563e0']")
    longer = pixels(score)[0]
    score.evaluate("m => m.setAttribute('share', .3)")
    check("a score match is as long as its share, and stays still", pixels(score)[0] < longer * 0.6 and not score.evaluate("m => m.frame"), longer)
    match.evaluate("m => { window.ticks = []; m.addEventListener('tick', e => ticks.push([e.detail, performance.now()])); m.setAttribute('left', 3.2); }")
    page.wait_for_timeout(5200)
    ticks = page.evaluate("ticks")
    gaps = [round(b[1] - a[1]) for a, b in zip(ticks, ticks[1:])]
    check("the match ticks once a second until it is out", [t[0] for t in ticks] == [3, 2, 1] and all(900 < g < 1100 for g in gaps), (ticks, gaps))
    frame = match.evaluate("m => m.frame")
    page.wait_for_timeout(200)
    check("a match that is out stops drawing", match.evaluate("m => m.frame") == frame)
    match.evaluate("m => { m.setAttribute('left', 60); window.gone = m; m.remove(); }")
    frame = page.evaluate("gone.frame")
    page.wait_for_timeout(200)
    check("a match that is removed stops drawing", page.evaluate("gone.frame") == frame)
    page.close()

    calm = open_parts(browser, 390, 844, reduced_motion="reduce")
    still = calm.locator("khelo-match[total='800']")
    redraw = "m => { cancelAnimationFrame(m.frame); const now = performance.now(); m.endsAt = now / 1000 + 100; m.total = 200; m.draw(now); cancelAnimationFrame(m.frame); }"
    before, after = pixels(still, redraw), pixels(still, redraw)
    check("the flame stays still for people who want less motion", after == before, (before, after))
    calm.close()


RECORDINGS = """async () => {
  const { SOUND_URLS } = await import('/games/shared/sounds.js');
  const audio = new AudioContext();
  return Promise.all(SOUND_URLS.map(async url => {
    const samples = (await audio.decodeAudioData(await (await fetch(url)).arrayBuffer())).getChannelData(0);
    const peak = samples.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
    const start = samples.findIndex(v => Math.abs(v) > peak * 0.1) / audio.sampleRate;
    return { name: url.split('/').pop(), peak: +peak.toFixed(2), start: +start.toFixed(3), long: +(samples.length / audio.sampleRate).toFixed(2) };
  }));
}"""

PLAYED = """async on => {
  const { createSounds } = await import('/games/shared/sounds.js');
  const sounds = createSounds(() => on);
  sounds.wake();
  await new Promise(done => setTimeout(done, 700));
  return ['dice', 'piece', 'capture', 'card', 'stamp', 'open', 'tick', 'small', 'big', 'win', 'pencil', 'missing'].map(sounds.play);
}"""

MOMENTS = """async () => {
  const { createSounds } = await import('/games/shared/sounds.js');
  const sounds = createSounds(() => true);
  await new Promise(done => setTimeout(done, 700));
  const together = ['good', 'bad', 'big'].map(name => sounds.play(name));
  await new Promise(done => setTimeout(done, 700));
  return [...together, sounds.play('bad')];
}"""


def sounds_play(browser):
    page = open_parts(browser, 390, 844)
    recordings = page.evaluate(RECORDINGS)
    check("every recording opens", len(recordings) == 17, recordings)
    check("every recording starts within 60 ms", all(r["start"] <= 0.06 for r in recordings), recordings)
    check("every recording is loud enough and not clipped", all(0.5 <= r["peak"] <= 1 for r in recordings), recordings)
    check("each sound plays, and one that is missing is skipped", page.evaluate(PLAYED, True) == [True] * 11 + [False])
    check("one moment makes one sound, good or bad", page.evaluate(MOMENTS) == [True, False, False, True])
    check("nothing plays when the sound is off", page.evaluate(PLAYED, False) == [False] * 12)
    page.close()


def every_size(browser):
    for width, height in SIZES:
        looks_right(browser, width, height)


SECTIONS = {"looks": every_size, "sounds": sounds_play, "match": match_burns, "box": box_opens, "moments": moments_behave, "unseen": moments_run_unseen}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for section in sys.argv[1:] or SECTIONS:
        SECTIONS[section](browser)
    browser.close()
print("errors:", failures or "none")
sys.exit(1 if failures else 0)
