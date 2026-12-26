"""Home: one screen, choosing a box, the player filter, Continue and playing together."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SIZES = [(360, 640), (390, 844), (844, 390), (768, 1024), (1024, 768), (1440, 900), (2000, 1020), (2560, 1440)]
failures = []

LAYOUT = """() => {
  const inside = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; };
  const page = document.scrollingElement;
  const clipped = [...document.querySelectorAll('#strip button span')].filter(s => s.offsetParent && (s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().bottom > s.closest('button').getBoundingClientRect().bottom)).length;
  return {
    scrolls: page.scrollHeight > innerHeight || page.scrollWidth > innerWidth,
    play: inside(document.getElementById('play')),
    name: inside(document.querySelector('#box .m-name')),
    art: Math.round(document.querySelector('#box .m-pic').getBoundingClientRect().height),
    labels: [...document.querySelectorAll('#strip button')].filter(inside).length,
    clipped,
    small: Math.round(Math.min(...[...document.querySelectorAll('#strip svg')].filter(s => s.checkVisibility()).map(s => Math.min(s.getBoundingClientRect().width, s.getBoundingClientRect().height))))
  };
}"""


CONTRAST = """() => {
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const light = colour => {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = colour;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map(v => v / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
    return r * .2126 + g * .7152 + b * .0722;
  };
  const ratio = (a, b) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return +((hi + .05) / (lo + .05)).toFixed(2); };
  const page = getComputedStyle(document.getElementById('menu')).backgroundColor;
  const play = getComputedStyle(document.getElementById('play'));
  return { text: ratio(getComputedStyle(document.getElementById('playersTitle')).color, page), button: ratio(play.backgroundColor, page), label: ratio(play.color, play.backgroundColor) };
}"""


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"), flush=True)
    if not ok:
        failures.append(name)


def open_home(browser, width=390, height=844, saved=None, server=True):
    phone = min(width, height) < 600
    page = browser.new_context(viewport={"width": width, "height": height}, is_mobile=phone, has_touch=phone).new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: check("no page errors", False, e))
    if not server:
        page.route("**/healthz", lambda route: route.abort())
    if saved is not None:
        page.add_init_script(f"if (!sessionStorage.seeded) {{ sessionStorage.seeded = 1; {saved} }}")
    page.goto(BASE + "/")
    page.wait_for_function("document.getElementById('splash').hidden && document.querySelectorAll('#strip button').length > 0")
    return page


def chosen(page):
    return page.evaluate("[document.querySelector('#box .m-name').textContent, document.querySelector('#strip [aria-pressed=true]').dataset.game, document.getElementById('play').textContent]")


def shown(page):
    return page.evaluate("[...document.querySelectorAll('#strip button')].filter(b => b.offsetParent).map(b => b.dataset.game)")


def fits(browser):
    for width, height in SIZES:
        page = open_home(browser, width, height)
        layout = page.evaluate(LAYOUT)
        ok = not layout["scrolls"] and layout["play"] and layout["name"] and layout["art"] >= 90 and layout["small"] >= 44 and not layout["clipped"]
        check(f"Home fits one screen at {width}x{height}", ok, layout)
        if width >= 1024:
            check(f"all 22 labels show at {width}x{height}", layout["labels"] == 22, layout)
        page.close()


def choosing(browser):
    page = open_home(browser)
    check("Ludo is first for a new visitor", chosen(page) == ["Ludo", "ludo", "Play"], chosen(page))
    page.click("#card-chess")
    check("tapping a small label puts it on the box", chosen(page)[:2] == ["Chess", "chess"], chosen(page))
    check("Home takes the game's colour", "on-navy" in page.get_attribute("#menu", "class"))
    page.keyboard.press("ArrowRight")
    check("the arrow keys move along", chosen(page)[1] == "partychess", chosen(page))
    box = page.locator("#box").bounding_box()
    middle = box["y"] + box["height"] / 2
    page.mouse.move(box["x"] + 80, middle)
    page.mouse.down()
    page.mouse.move(box["x"] + 260, middle, steps=5)
    page.mouse.up()
    check("swiping right goes back one", chosen(page)[1] == "chess", chosen(page))
    counts = {}
    for seats in ("5", "3", "1"):
        page.click(f"[data-seats='{seats}']")
        counts[seats] = len(shown(page))
        if seats == "5":
            check("a game that can't seat everyone gives way to one that can", chosen(page)[1] in shown(page), chosen(page))
    check("the player filter shows 22, 19 and 10 games", counts == {"1": 22, "3": 19, "5": 10}, counts)
    page.close()


def colours(browser):
    page = open_home(browser)
    for game in ("ludo", "business", "wordtiles", "chess", "npat", "atlas"):
        page.click(f"#card-{game}")
        page.wait_for_timeout(300)
        seen = page.evaluate(CONTRAST)
        check(f"Home is easy to read on {game}'s colour", seen["text"] >= 4.5 and seen["label"] >= 4.5 and seen["button"] >= 3, seen)
    page.close()


def playing(browser):
    page = open_home(browser)
    page.click("#card-connect4")
    page.dblclick("#play")
    page.wait_for_function("document.getElementById('game-connect4')?.shadowRoot?.getElementById('setup')?.hidden === false")
    check("Play opens the chosen game", page.evaluate("location.hash") == "#connect4" and not page.is_visible("#menu"))
    page.go_back()
    page.wait_for_selector("#menu:not([hidden])")
    blocker = page.evaluate("(() => { const r = document.getElementById('play').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).id; })()")
    check("the game that was left doesn't cover Home", blocker == "play", blocker)
    page.click("#play")
    page.wait_for_selector("#menu", state="hidden")
    page.evaluate("document.getElementById('game-connect4').shadowRoot.querySelector('form').requestSubmit()")
    page.wait_for_timeout(300)
    page.go_back()
    page.wait_for_selector("#menu:not([hidden])")
    check("back Home, the unfinished game is on the box with Continue", chosen(page) == ["Connect 4", "connect4", "Continue"], chosen(page))
    check("and first in the row", shown(page)[0] == "connect4", shown(page)[:3])
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden")
    check("it is still there after a reload", chosen(page) == ["Connect 4", "connect4", "Continue"], chosen(page))
    page.close()

    old = open_home(browser, saved="localStorage.setItem('snakes-v1', JSON.stringify({ game: { over: false } }))")
    check("a game saved before the redesign comes first", chosen(old) == ["Snakes & Ladders", "snakes", "Continue"], chosen(old))
    old.close()

    broken = open_home(browser, saved="localStorage.setItem('khelo-recent', '{oops'); localStorage.setItem('ludo-v1', 'null')")
    check("damaged storage doesn't stop Home", chosen(broken)[1] == "ludo", chosen(broken))
    broken.close()


def together(browser):
    page = open_home(browser)
    reachable = lambda: page.locator("#box a[href='#big']").evaluate("a => !a.closest('[inert]')")
    check("the choices wait inside the closed box", not reachable())
    page.click("#card-clash")
    page.click("#together")
    page.wait_for_timeout(600)
    top = page.evaluate("(() => { const r = document.querySelector(\"#box a[href='#table']\").getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('a').textContent.trim(); })()")
    check("Play together opens the box on two choices", reachable() and top.startswith("Host a game"), top)
    page.keyboard.press("Escape")
    check("Escape closes it", not reachable())
    page.click("#together")
    page.wait_for_timeout(500)
    page.click("#box a[href='#table']")
    page.fill("#phName", "Asha")
    page.click("#phTable button[type=submit]")
    page.locator("#phoneMain button", has_text="Start Colour Clash").wait_for(timeout=15000)
    check("Host a game starts with the chosen game", True)
    page.close()

    alone = open_home(browser, server=False)
    check("without the server, playing together is hidden", not alone.is_visible("#together") and not alone.is_visible("#menu a[href='#join']"))
    check("and Play still works", alone.is_visible("#play"))
    alone.close()


SECTIONS = {"fits": fits, "choosing": choosing, "colours": colours, "playing": playing, "together": together}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for section in sys.argv[1:] or SECTIONS:
        SECTIONS[section](browser)
    browser.close()
sys.exit(1 if failures else 0)
