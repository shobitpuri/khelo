"""Plays a game on one screen, in a room without a big screen, and on a big screen.
Records every sound and animation, then lists what one of them is missing.

python3 tools/same_feel.py clash bluff ...   (SECONDS=40 to watch longer)
"""
import json
import os
import re
import sys
from collections import Counter
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SECONDS = int(os.environ.get("SECONDS", "40"))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TITLES = dict(re.findall(r"(\w+): \{ title: '([^']+)'", open(f"{ROOT}/web/app/registry.js", encoding="utf-8").read()))
WATCH = """
window.heard = []; window.moved = []; window.covered = 0; window.spoken = 0; window.bands = 0; window.toasts = [];
const seen = new WeakSet();
if (window.speechSynthesis) speechSynthesis.speak = () => { window.spoken++; };
const nameOf = el => el.id || (typeof el.className === 'string' && el.className.split(' ')[0]) || el.tagName;
setInterval(() => {
  for (const h of document.querySelectorAll('.gamehost')) {
    const root = h.shadowRoot;
    if (!root) continue;
    const band = root.querySelector('.bigmoment'), toast = root.querySelector('.toast.show');
    if (band) { if (!band.hidden && !band.counted) window.bands++; band.counted = !band.hidden; }
    if (toast && window.toasts.at(-1) !== toast.textContent) window.toasts.push(toast.textContent);
  }
  const roots = [document, ...[...document.querySelectorAll('.gamehost')].map(h => h.shadowRoot).filter(Boolean)];
  for (const a of roots.flatMap(root => root.getAnimations())) {
    if (seen.has(a) || !a.effect || !a.effect.target) continue;
    seen.add(a);
    const what = a.animationName || a.transitionProperty && 'to ' + a.transitionProperty || 'move ' + a.effect.getKeyframes().flatMap(k => Object.keys(k)).filter((k, i, all) => !['offset','computedOffset','easing','composite'].includes(k) && all.indexOf(k) === i).join('+');
    window.moved.push(nameOf(a.effect.target) + ': ' + what);
  }
}, 30);
"""
SPY = "function play(asked, volume = 1) {\n    window.heard.push([asked, !!(!isMuted() && isOn() && audio && audio.state === 'running' && recordings[TAKES[asked] ? asked : STAND_INS[asked]])]);"


def new_page(browser, width=1280, height=800):
    context = browser.new_context(viewport={"width": width, "height": height})
    context.add_init_script(WATCH + "localStorage.setItem('khelo-cpu-speed', 'fast');")

    def spy(route):
        text = open(f"{ROOT}/web/games/shared/sounds.js", encoding="utf-8").read()
        assert "function play(asked, volume = 1) {" in text
        route.fulfill(content_type="text/javascript", body=text.replace("function play(asked, volume = 1) {", SPY))
    context.route("**/sounds.js", spy)
    return context.new_page()


def result(frame):
    heard, moved, spoken, bands, toasts = frame.evaluate("[window.heard, window.moved, window.spoken, window.bands, window.toasts]")
    return {"heard": Counter(name for name, ok in heard if ok), "silent": Counter(name for name, ok in heard if not ok), "moved": Counter(moved), "spoken": spoken, "bands": bands, "toasts": toasts}


def all_cpu(frame):
    frame.evaluate("""async () => {
      const { tv, setCpuFor } = await import('/online/tv.js');
      tv.seats.filter(s => !s.cpu).forEach(s => setCpuFor(s.id, true));
    }""")


def alone(browser, game):
    page = new_page(browser)
    page.goto(BASE + "/?test")
    page.wait_for_function("!document.documentElement.classList.contains('booting')")
    page.mouse.click(5, 5)
    page.evaluate("id => { location.hash = id; }", game)
    page.wait_for_function("id => document.getElementById('game-' + id)?.shadowRoot?.querySelector('.primary')", arg=game)
    page.wait_for_timeout(600)
    page.evaluate("""id => {
      const root = document.getElementById('game-' + id).shadowRoot;
      for (let i = 0; i < 12; i++) {
        const row = [...root.querySelectorAll('.kind button')].filter(b => b.textContent.trim() === 'CPU' && b.getAttribute('aria-pressed') === 'false' && !b.disabled)[0];
        if (!row) break;
        row.click();
      }
      root.querySelector('.primary').click();
      const test = window.__khelo.ctx(id).inspect;
      if (!test) return;
      const { S, render } = test();
      S.game.players.forEach(p => { p.cpu = true; });
      render();
    }""", game)
    return page


def join(browser, code, name):
    page = new_page(browser)
    page.goto(f"{BASE}/?room={code}")
    page.fill("#phName", name)
    page.click("text=Join and play")
    return page


def start(host, title):
    host.locator(".phgame", has_text=title).first.click()
    host.wait_for_timeout(500)
    more = host.locator("button[aria-label='One more CPU player']:not([disabled])")
    while host.locator(".pherr").count() and more.count():
        more.click()
        host.wait_for_timeout(200)
    host.get_by_text("Start " + title, exact=True).click()


def together(browser, game):
    host = new_page(browser)
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    host.wait_for_selector(".phinvite b")
    guest = join(browser, host.text_content(".phinvite b"), "Ravi")
    guest.wait_for_selector("text=You're in")
    start(host, TITLES[game])
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
    all_cpu(next(f for f in host.frames if "table" in f.url and f != host.main_frame))
    return host, guest, next(f for f in host.frames if f.url.endswith('?frame') or 'frame' in f.url)


def big(browser, game):
    tv = new_page(browser, 1600, 900)
    tv.goto(BASE)
    tv.wait_for_function("!document.documentElement.classList.contains('booting')")
    tv.mouse.click(5, 5)
    tv.evaluate("location.hash = 'big'")
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    code = tv.text_content("#tvCode")
    host = join(browser, code, "Asha")
    host.wait_for_selector(".phgame")
    guest = join(browser, code, "Ravi")
    guest.wait_for_selector("text=You're in")
    start(host, TITLES[game])
    tv.wait_for_selector("#tvHud:not([hidden])")
    all_cpu(tv.main_frame)
    frame = next(f for f in tv.frames if "frame" in f.url)
    return tv, frame


def show(found):
    return " ".join(f"{k}:{v}" for k, v in sorted(found.items())) or "nothing"


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for game in sys.argv[1:]:
        pages = {"one screen": alone(browser, game)}
        pages["host"], pages["guest"], pages["source"] = together(browser, game)
        tv, pages["big screen"] = big(browser, game)
        tv.wait_for_timeout(SECONDS * 1000)
        modes = {mode: result(page) for mode, page in pages.items()}
        modes["big screen"]["spoken"] += tv.evaluate("window.spoken")
        print(f"\n== {game}")
        for mode, found in modes.items():
            print(f"  {mode:11} heard {show(found['heard'])} | silent {show(found['silent'])} | spoken {found['spoken']} | banners {found['bands']} | toasts {len(found['toasts'])} | {sum(found['moved'].values())} animations")
        every = Counter()
        for found in modes.values():
            every |= found["moved"]
        for effect, most in every.most_common():
            missing = [mode for mode, found in modes.items() if not found["moved"][effect]]
            if missing and most >= 2:
                print(f"  {effect} ({most}) never in: {', '.join(missing)}")
        for context in browser.contexts:
            context.close()
