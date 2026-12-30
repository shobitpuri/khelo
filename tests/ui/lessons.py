"""Goes through every film behind the ? and measures it at many sizes, then tries the player.

It seeks from moment to moment, and measures each new picture. Pictures of what is wrong land in /tmp/lessons/.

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
GAMES = re.findall(r"(\w+): \{ title", (HERE / "../../web/app/registry.js").read_text(encoding="utf-8"))
ALL_SIZES = "390x844,390x664,360x640,844x390,1280x585,1536x730,1920x950,820x1180"
LOOK_EVERY_MS = 400
LONGEST_MS = 75000
SIZES = [tuple(map(int, size.split("x"))) for size in os.environ.get("SIZES", ALL_SIZES).split(",")]

HELPERS = """id => {
  const game = document.getElementById('game-' + id).shadowRoot;
  const lesson = () => game.querySelector('.r-show > .lesson');
  const root = () => lesson().shadowRoot;
  const all = selector => [...root().querySelectorAll(selector)];
  const boxOf = el => el.getBoundingClientRect();
  const inside = (a, b, slack = 1) => a.left >= b.left - slack && a.top >= b.top - slack && a.right <= b.right + slack && a.bottom <= b.bottom + slack;
  window.__lesson = {
    state: () => ({ scene: Number(lesson().dataset.scene), playing: lesson().dataset.state, caption: root().querySelector('.l-caption').textContent, finger: !!root().querySelector('.l-finger:not(.l-gone)'), time: root().querySelector('.ltime').textContent }),
    count: () => all('.lparts i').length,
    length: () => lesson().film.length(),
    seek: async time => { await lesson().film.seek(time); return window.__lesson.state(); },
    where: () => Number(root().querySelector('.lbar input').value),
    spots: () => JSON.stringify(all('.lp:not(.l-gone):not(.l-finger)').map(el => [el.dataset.name, el.style.transform]).sort()),
halfway: () => root().querySelector('.l-stage').getAnimations({ subtree: true }).filter(({ effect }) => effect.getComputedTiming().progress < 1 && effect.getComputedTiming().endTime < Infinity).length,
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
      const [bar, buttons] = ['.lbar', '.lnav'].map(selector => boxOf(root().querySelector(selector)));
      const controls = all('.lnav > *');
      for (const el of [...controls, ...all('.lparts i')]) if (!inside(boxOf(el), card)) wrong.push(`${el.className || 'a part'} is out of the window`);
      controls.slice(1).forEach((el, k) => { if (boxOf(el).left < boxOf(controls[k]).right - 1) wrong.push(`${el.className} lies on ${controls[k].className}`); });
      for (const el of all('.lnav button')) if (Math.min(boxOf(el).width, boxOf(el).height) < 43) wrong.push(`${el.className} is hard to tap`);
      const time = root().querySelector('.ltime');
      if (time.scrollWidth > time.clientWidth + 1) wrong.push('the time is cut off');
      if (boxOf(caption).bottom > bar.top + 1) wrong.push('words lie on the bar');
      if (bar.bottom > buttons.top + 1) wrong.push('the bar lies on the buttons');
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
    for width, height in SIZES:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(60)
        wrong = page.evaluate("__lesson.measure()")
        if not wrong:
            continue
        page.screenshot(path=str(OUT / f"{game}-{label}-{width}x{height}.png"))
        check(game, f"{label} at {width}x{height}", False, "; ".join(sorted(set(wrong))[:4]))


def go_through(page, game):
    """Every new picture is measured once. Gives back the scenes and how often the finger shows something."""
    scenes, fingers, last = [], 0, None
    length = page.evaluate("__lesson.length()")
    for time in range(0, int(length), LOOK_EVERY_MS):
        state = page.evaluate("time => __lesson.seek(time)", time)
        check(game, f"{time}ms: nothing is caught halfway", page.evaluate("__lesson.halfway()") == 0)
        new = (state["scene"], state["caption"], state["finger"])
        if state["scene"] not in scenes:
            scenes.append(state["scene"])
        if new == last:
            continue
        last = new
        fingers += state["finger"]
        measure(page, game, f"{time // 1000}s")
    page.evaluate("time => __lesson.seek(time)", length)
    measure(page, game, "end")
    return scenes, fingers


def the_player(browser):
    """What people do with a film: watch, pause, drag, hop, hurry, see it again."""
    page = open_lesson(browser, "ludo")
    lesson = "#game-ludo .r-show"
    state = lambda: page.evaluate("__lesson.state()")
    where = lambda: page.evaluate("__lesson.where()")
    length = page.evaluate("__lesson.length()")

    page.wait_for_timeout(1500)
    check("ludo", "it plays by itself", state()["playing"] == "play" and where() > 0, state())
    page.locator(f"{lesson} .lscreen").click()
    before = (state(), page.evaluate("__lesson.spots()"))
    page.wait_for_timeout(1500)
    check("ludo", "a tap on the picture holds it", before == (state(), page.evaluate("__lesson.spots()")) and before[0]["playing"] == "pause", before[0])

    bar = page.locator(f"{lesson} .lbar").bounding_box()
    middle = bar["y"] + bar["height"] / 2
    page.mouse.move(bar["x"] + 5, middle)
    page.mouse.down()
    for part in (0.3, 0.9, 0.5):
        page.mouse.move(bar["x"] + bar["width"] * part, middle, steps=4)
    page.mouse.up()
    page.wait_for_timeout(400)
    dragged = page.evaluate("__lesson.spots()")
    check("ludo", "dragging goes there", abs(where() - length / 2) < 1100 and state()["playing"] == "pause", [where(), length])
    page.evaluate("async () => { await __lesson.seek(0); await __lesson.seek(__lesson.length() / 2); }")
    check("ludo", "a moment looks the same from both sides", dragged == page.evaluate("__lesson.spots()"))

    was = where()
    page.locator(f"{lesson} .lhop").nth(1).click()
    page.wait_for_timeout(300)
    check("ludo", "5 seconds on", 3900 < where() - was < 6100, [was, where()])
    page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(300)
    check("ludo", "the left arrow goes 5 seconds back", abs(where() - was) < 1100, [was, where()])

    speed = page.locator(f"{lesson} .lspeed")
    speed.click()
    speed.click()
    check("ludo", "the speed is remembered", speed.inner_text() == "2\u00d7" and page.evaluate("localStorage.getItem('khelo-lesson-speed')") == "2", speed.inner_text())
    page.evaluate("__lesson.seek(0)")
    page.locator(f"{lesson} .lplay").click()
    page.wait_for_timeout(4000)
    check("ludo", "twice as fast is twice as fast", 6400 < where() < 9000, where())

    page.evaluate("__lesson.seek(__lesson.length() - 1500)")
    page.wait_for_function("__lesson.state().playing === 'end'", timeout=5000)
    page.locator(f"{lesson} .lagain").click()
    page.wait_for_timeout(700)
    check("ludo", "Watch again starts from the beginning", state()["playing"] == "play" and state()["scene"] == 0 and where() < 4000, [state(), where()])
    page.close()


def plays_through(browser):
    """Once at full length, without a hand on it."""
    page = open_lesson(browser, "sudoku")
    scenes = []
    while page.evaluate("__lesson.state().playing") == "play":
        scene = page.evaluate("__lesson.state().scene")
        if scene not in scenes:
            scenes.append(scene)
        page.wait_for_timeout(200)
    check("sudoku", "plays every part by itself, in order", scenes == list(range(page.evaluate("__lesson.count()"))) and page.evaluate("__lesson.state().playing") == "end", scenes)
    page.close()


def open_lesson(browser, game):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda error: check(game, "no errors", False, str(error)))
    if LOOK:
        page.add_init_script(f"localStorage.setItem('khelo-look', {json.dumps(LOOK)})")
    page.goto(f"{BASE}/?test#{game}")
    page.wait_for_function(f"document.getElementById('splash').hidden && document.querySelector('#game-{game}')?.shadowRoot?.querySelector('.s-how')")
    page.locator(f"#game-{game} .s-how").click()
    page.wait_for_function(f"!!document.querySelector('#game-{game}').shadowRoot.querySelector('.r-show > .lesson')?.dataset.scene")
    page.evaluate(HELPERS, game)
    return page


def see_lesson(browser, game):
    page = open_lesson(browser, game)
    page.locator(f"#game-{game} .r-show .lplay").click()
    count, length = page.evaluate("[__lesson.count(), __lesson.length()]")
    scenes, fingers = go_through(page, game)
    check(game, "has 3 to 6 scenes, and shows something in each", 3 <= count <= 6 and scenes == list(range(count)) and fingers >= count, f"{scenes} of {count}, {fingers} times")
    check(game, "is short", length < LONGEST_MS, length)
    page.evaluate("time => __lesson.seek(time)", length)
    page.locator(f"#game-{game} .r-show .lplay").click()
    page.wait_for_function("__lesson.state().playing === 'end'", timeout=5000)
    page.locator(f"#game-{game} .r-show .ldone").click()
    here = page.evaluate(f"(() => {{ const root = document.querySelector('#game-{game}').shadowRoot; return [root.getElementById('rules').hidden, root.getElementById('setup').hidden]; }})()")
    check(game, "Got it goes back to the setup", here == [True, False], here)
    page.close()
    print(f"{game}: {count} scenes, {length / 1000:.0f} seconds, the finger shows {fingers} things", flush=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        for game in sys.argv[1:] or GAMES:
            see_lesson(browser, game)
        if "ludo" in (sys.argv[1:] or GAMES):
            the_player(browser)
        if "sudoku" in (sys.argv[1:] or GAMES):
            plays_through(browser)
        browser.close()
    print(f"{len(failures)} problems")
    sys.exit(1 if failures else 0)
