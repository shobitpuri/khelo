"""Watches every lesson behind the ? from the first scene to the last, and measures it at many sizes.

Nothing is tapped: a lesson plays by itself. It is only paused to be measured. Pictures of what is wrong land in /tmp/lessons/.

Usage: lessons.py [game ...]   SIZES=390x844 limits the sizes
"""
import json
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
LOOK = os.environ.get("KHELO_LOOK", "")
HERE = Path(__file__).parent
OUT = Path("/tmp/lessons")
CLOCK = re.search(r'CLOCK = """(.*?)"""', (HERE / "midgame.py").read_text(encoding="utf-8"), re.S)[1]
GAMES = re.findall(r"(\w+): \{ title", (HERE / "../../web/app/registry.js").read_text(encoding="utf-8"))
ALL_SIZES = "390x844,390x664,360x640,844x390,1280x585,1536x730,1920x950,820x1180"
SIZES = [tuple(map(int, size.split("x"))) for size in os.environ.get("SIZES", ALL_SIZES).split(",")]

HELPERS = """id => {
  const game = document.getElementById('game-' + id).shadowRoot;
  const lesson = () => game.querySelector('.r-show > .lesson');
  const root = () => lesson().shadowRoot;
  const all = selector => [...root().querySelectorAll(selector)];
  const boxOf = el => el.getBoundingClientRect();
  const inside = (a, b, slack = 1) => a.left >= b.left - slack && a.top >= b.top - slack && a.right <= b.right + slack && a.bottom <= b.bottom + slack;
  window.__lesson = {
    state: () => ({ scene: Number(lesson()?.dataset.scene), done: lesson()?.dataset.done, playing: lesson()?.dataset.state, caption: root().querySelector('.l-caption').textContent, finger: !!root().querySelector('.l-finger:not(.l-gone)') }),
    count: () => all('.ldots button').length,
    pause: () => root().querySelector('.lpause').click(),
    close: () => root().querySelector('.lnext').click(),
    settled: () => Promise.all(root().querySelector('.l-stage').getAnimations({ subtree: true }).filter(({ effect }) => effect.getComputedTiming().endTime < 5000).map(({ finished }) => finished.catch(() => {}))).then(() => true),
    measure() {
      const wrong = [];
      const card = boxOf(game.querySelector('.card.rules'));
      const stage = boxOf(root().querySelector('.l-stagebox'));
      const caption = root().querySelector('.l-caption');
      const words = boxOf(caption.firstElementChild);
      if (!inside(card, { left: 0, top: 0, right: innerWidth, bottom: innerHeight })) wrong.push('the window leaves the screen');
      if (stage.width < 250) wrong.push(`the stage is only ${Math.round(stage.width)}px wide`);
      if (!inside(words, boxOf(caption)) || !inside(boxOf(caption), card)) wrong.push(`words don't fit: ${caption.textContent}`);
      if (boxOf(caption).top < stage.bottom - 1 && boxOf(caption).left < stage.right - 1) wrong.push('words lie on the stage');
      const nav = [...all('.lnav > *'), ...all('.ldots button')].filter(el => getComputedStyle(el).visibility === 'visible');
      for (const el of nav) if (!inside(boxOf(el), card)) wrong.push(`${el.className || el.ariaLabel} is out of the window`);
      const [back, next] = ['.lpause', '.lnext'].map(selector => boxOf(root().querySelector(selector)));
      const dots = boxOf(root().querySelector('.ldots'));
      if (dots.top < next.bottom && dots.bottom > next.top && (dots.left < back.right - 1 || dots.right > next.left + 1)) wrong.push('the dots touch the buttons');
      if (boxOf(caption).bottom > Math.min(next.top, dots.top) + 1) wrong.push('words lie on the buttons');
      for (const el of all('.l-here')) {
        const box = boxOf(el);
        const name = el.dataset.name;
        if (!inside(box, stage, 4)) wrong.push(`${name} is half off the stage`);
        if (Math.min(box.width, box.height) < stage.width * 0.045) wrong.push(`${name} is hard to see: ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
      for (const el of all('.lp')) {
        if (el.classList.contains('l-gone') || el.classList.contains('l-under')) continue;
        const text = [...el.querySelectorAll('*')].filter(child => !child.children.length && child.textContent.trim() && !child.closest('.crd, svg'));
        for (const child of text) {
          const size = parseFloat(getComputedStyle(child).fontSize);
          if (size < 9) wrong.push(`tiny letters (${size.toFixed(1)}px): ${child.textContent}`);
          if (child.scrollWidth > child.clientWidth + 2 && child.clientWidth > 4) wrong.push(`text is cut off: ${child.textContent}`);
        }
      }
      return wrong;
    }
  };
}"""

failures = []


def check(game, what, ok, detail=""):
    if not ok:
        failures.append(f"{game}: {what}")
        print(f"FAIL {game}: {what} {detail}")


def measure(page, game, label):
    page.evaluate("__lesson.settled()")
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(60)
        wrong = page.evaluate("__lesson.measure()")
        if not wrong:
            continue
        page.screenshot(path=str(OUT / f"{game}-{label}-{width}x{height}.png"))
        check(game, f"{label} at {width}x{height}", False, "; ".join(sorted(set(wrong))[:4]))


def look(page, game, label):
    page.evaluate("__lesson.pause()")
    measure(page, game, label)
    page.evaluate("__lesson.pause()")


def watch(page, game, scenes):
    """Only watches. Gives back how often the finger showed something, and what was seen."""
    shown, seen, fingers, last = [], set(), 0, ""
    for _ in range(4000):
        state = page.evaluate("__lesson.state()")
        k = state["scene"]
        if k not in shown:
            shown.append(k)
        if state["playing"] == "end":
            measure(page, game, f"{k}-end")
            break
        if state["finger"] and state["caption"] != last:
            last = state["caption"]
            fingers += 1
            look(page, game, f"{k}-{fingers}")
        elif state["done"] and k not in seen:
            seen.add(k)
            look(page, game, f"{k}-done")
        page.wait_for_timeout(25)
    check(game, "plays every part by itself, in order", shown == list(range(scenes)), shown)
    check(game, "stops at the end and can be seen again", state["playing"] == "end", state)
    return fingers


def holds(browser):
    """Pause holds the picture, Play goes on."""
    page = open_lesson(browser, "ludo")
    page.wait_for_timeout(600)
    page.evaluate("__lesson.pause()")
    before = page.evaluate("__lesson.state()")
    page.wait_for_timeout(9000)
    after = page.evaluate("__lesson.state()")
    check("ludo", "Pause holds the lesson", before == after and after["playing"] == "pause", [before, after])
    page.evaluate("__lesson.pause()")
    page.wait_for_function("text => __lesson.state().caption !== text", arg=before["caption"], timeout=15000)
    page.close()


def open_lesson(browser, game):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda error: check(game, "no errors", False, str(error)))
    page.add_init_script(CLOCK)
    if LOOK:
        page.add_init_script(f"localStorage.setItem('khelo-look', {json.dumps(LOOK)})")
    page.goto(f"{BASE}/?test#{game}")
    page.wait_for_function(f"document.getElementById('splash').hidden && document.querySelector('#game-{game}')?.shadowRoot?.querySelector('.s-how')")
    page.locator(f"#game-{game} .s-how").click()
    page.wait_for_function(f"!!document.querySelector('#game-{game}').shadowRoot.querySelector('.r-show > .lesson')?.dataset.scene")
    page.evaluate(HELPERS, game)
    return page


def play_lesson(browser, game):
    page = open_lesson(browser, game)
    page.evaluate("window.__rate(6)")
    scenes = page.evaluate("__lesson.count()")
    fingers = watch(page, game, scenes)
    check(game, "has 3 to 6 scenes, and shows something in each", 3 <= scenes <= 6 and fingers >= scenes, f"{scenes} scenes, {fingers} times")
    page.evaluate("__lesson.close()")
    here = page.evaluate(f"(() => {{ const root = document.querySelector('#game-{game}').shadowRoot; return [root.getElementById('rules').hidden, root.getElementById('setup').hidden]; }})()")
    check(game, "Got it goes back to the setup", here == [True, False], here)
    page.close()
    print(f"{game}: {scenes} scenes, the finger shows {fingers} things")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        for game in sys.argv[1:] or GAMES:
            play_lesson(browser, game)
        if "ludo" in (sys.argv[1:] or GAMES):
            holds(browser)
        browser.close()
    print(f"{len(failures)} problems")
    sys.exit(1 if failures else 0)
