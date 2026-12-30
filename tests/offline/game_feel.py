"""On a touch phone, games behave like a game: the screen stays put, nothing zooms or selects, and the whole game is visible."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
GAMES = ["ludo", "snakes", "business", "chess", "partychess", "wordtiles", "checkers", "connect4", "clash", "bluff",
         "donkey", "tambola", "seep", "teendopaanch", "teenpatti", "poker", "tictactoe", "dots", "hangman", "atlas", "rmcs", "npat", "mahjong", "solitaire", "marbles", "sudoku", "queens", "crossword", "tippy", "zindagi", "imposter"]
PHONES = [(411, 760), (390, 664), (360, 640)]
SMALLEST = 0.78

failures = []
errors = []


def check(name, ok, detail=""):
    if not ok:
        failures.append(name)
        print(f"FAIL {name}  {detail}")


def root_eval(page, game, body):
    return page.evaluate(f"(() => {{ const root = document.getElementById('game-{game}').shadowRoot; {body} }})()")


def start(page, game):
    page.goto(f"{BASE}/#{game}")
    page.wait_for_function(f"document.getElementById('game-{game}')?.shadowRoot?.getElementById('setup')?.hidden === false")
    root_eval(page, game, "root.querySelector('#setup form').requestSubmit();")
    page.wait_for_timeout(1500)


def play_screen(page, game, size):
    start(page, game)
    page.evaluate("window.scrollTo(0, 500)")
    check(f"{game} {size}: the page doesn't scroll", page.evaluate("scrollY") == 0)
    bottom, scale = root_eval(page, game, """
      const main = root.querySelector('.gamebody > main');
      const m = main.style.transform.match(/scale\\(([\\d.]+)\\)/);
      return [main.getBoundingClientRect().bottom, m ? +m[1] : 1];""")
    check(f"{game} {size}: the whole game is on screen", bottom <= page.evaluate("innerHeight") + 1, bottom)
    check(f"{game} {size}: the game isn't shrunk too far", scale >= SMALLEST, scale)
    gestures = page.evaluate("""(() => {
      const host = document.querySelector('.gamehost:not([hidden])');
      const style = getComputedStyle(host);
      return [getComputedStyle(document.documentElement).overscrollBehaviorY, style.touchAction, style.userSelect || style.webkitUserSelect];
    })()""")
    check(f"{game} {size}: no pull-to-refresh, zoom or text selection", gestures == ["none", "pan-x pan-y", "none"], gestures)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for width, height in PHONES:
        size = f"{width}x{height}"
        page = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        for game in GAMES:
            play_screen(page, game, size)
        page.close()

    page = browser.new_context(viewport={"width": 390, "height": 664}, is_mobile=True, has_touch=True).new_page()
    page.goto(BASE + "/")
    page.wait_for_timeout(800)
    page.evaluate("window.scrollTo(0, 500)")
    check("Home stays put", page.evaluate("scrollY") == 0)
    page.evaluate("document.getElementById('strip').scrollLeft = 300")
    check("the row of small labels still scrolls", page.evaluate("document.getElementById('strip').scrollLeft") > 0)
    page.goto(f"{BASE}/#clash")
    page.wait_for_function("document.getElementById('game-clash')?.shadowRoot?.getElementById('setup')?.hidden === false")
    scrolled = root_eval(page, "clash", "[...root.querySelectorAll('#countSeg [data-n]')].pop().click(); const list = root.querySelector('#setup .s-body'); list.scrollTop = 300; return list.scrollTop;")
    check("a long setup form still scrolls", scrolled > 0, scrolled)
    page.close()

    page = browser.new_page(viewport={"width": 1280, "height": 800})
    start(page, "ludo")
    check("a laptop with a mouse is left as it was", not page.evaluate("document.getElementById('game-ludo').classList.contains('fit')"))
    page.close()
    browser.close()

total = len(GAMES) * len(PHONES) * 4 + 3
print(f"{total - len(failures)}/{total} passed; page errors: {errors or 'none'}")
sys.exit(1 if failures or errors else 0)
