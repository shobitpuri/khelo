"""Home: one screen, choosing a box, the player filter, Continue and playing together."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
SIZES = [(360, 640), (390, 844), (844, 390), (768, 1024), (1024, 768), (1440, 900), (2000, 1020), (2560, 1440)]
REGISTRY = (Path(__file__).parents[2] / "web/app/registry.js").read_text(encoding="utf-8")
TOTAL = REGISTRY.count("title:")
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
  return { text: ratio(getComputedStyle(document.getElementById('kindsTitle')).color, page), button: ratio(play.backgroundColor, page), label: ratio(play.color, play.backgroundColor) };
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
            check(f"all {TOTAL} labels show at {width}x{height}", layout["labels"] == TOTAL, layout)
        page.close()


def tabs_fit(browser):
    for width, height in ((360, 640), (375, 667), (400, 850), (412, 915), (430, 932), (599, 900), (1024, 768)):
        page = open_home(browser, width, height)
        for font in ("painted", "round", "clean", "arial", "segoe", "easy"):
            page.evaluate("font => { document.documentElement.dataset.font = font; return document.fonts.ready; }", font)
            page.wait_for_timeout(120)
            seen = page.evaluate("(() => { const all = [...document.querySelectorAll('#kinds button')].filter(b => b.checkVisibility()).map(b => { const r = b.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b); const w = t.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, wide: r.width, cut: w.left < r.left - 1 || w.right > r.right + 1 }; }); const list = document.getElementById('layout'); const gap = list.checkVisibility() ? all[1].left - all[0].right : 99; return { gap, over: all.some((b, k) => k && b.left < all[k - 1].right - 1), out: all.at(-1).right > innerWidth, cut: all.some(b => b.cut), rows: new Set(all.map(b => Math.round(b.top))).size, thin: Math.min(...all.map(b => b.wide)) }; })()")
            check(f"the tabs fit at {width}, {font}", seen["gap"] >= 9 and not seen["over"] and not seen["out"] and not seen["cut"] and seen["rows"] == 1 and seen["thin"] >= 40, seen)
        page.close()


def top_buttons_match(browser):
    for width, height in ((360, 640), (390, 844), (844, 390), (768, 1024), (1024, 768), (1366, 768), (1920, 1080), (2560, 1440)):
        page = open_home(browser, width, height)
        page.wait_for_selector(".home-join")
        boxes = page.evaluate("[...document.querySelectorAll('.home-top :is(.soundbtn, .home-join)')].filter(el => !el.hidden).map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), getComputedStyle(el).borderTopWidth, getComputedStyle(el).borderRadius].join(); })")
        check(f"the buttons at the top are equally tall at {width}x{height}", len(boxes) in (3, 4) and len(set(boxes)) == 1, boxes)
        page.close()


def three_buttons_fit(browser):
    cut = "[...document.querySelectorAll('.home-go button')].filter(b => b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight).map(b => b.textContent)"
    for width, height in SIZES:
        page = open_home(browser, width, height, saved="localStorage.setItem('ludo-v1', JSON.stringify({ game: { over: false } }))")
        buttons = page.evaluate("[...document.querySelectorAll('.home-go button')].filter(b => b.offsetParent).map(b => b.textContent)")
        check(f"Continue, New game and Play together fit at {width}x{height}", len(buttons) == 3 and not page.evaluate(cut), page.evaluate(cut))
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
    groups = page.evaluate("import('/app/registry.js').then(({ GAMES }) => Object.entries(GAMES).map(([id, { kinds }]) => [id, kinds]))")
    for kind in ("cards", "board", "paper", "puzzles"):
        page.click(f"[data-kind={kind}]")
        wanted = {id for id, kinds in groups if kind in kinds}
        check(f"{kind}: shows its games, and one of them is on the box", set(shown(page)) == wanted and len(wanted) >= 6 and chosen(page)[1] in wanted, [shown(page), chosen(page)])
    page.click("[data-kind='']")
    check("every game has a kind, and All shows them all", all(kinds for _, kinds in groups) and len(shown(page)) == TOTAL)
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
    check("in its usual place in the row", shown(page)[:3] == ["ludo", "snakes", "business"], shown(page)[:3])
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden")
    check("it is still there after a reload", chosen(page) == ["Connect 4", "connect4", "Continue"], chosen(page))
    page.close()

    old = open_home(browser, saved="localStorage.setItem('snakes-v1', JSON.stringify({ game: { over: false } }))")
    check("a game saved before the redesign is on the box", chosen(old) == ["Snakes & Ladders", "snakes", "Continue"], chosen(old))
    old.close()

    broken = open_home(browser, saved="localStorage.setItem('khelo-recent', '{oops'); localStorage.setItem('ludo-v1', 'null')")
    check("damaged storage doesn't stop Home", chosen(broken)[1] == "ludo", chosen(broken))
    broken.close()


GAME = "(id, part) => document.getElementById('game-' + id)?.shadowRoot?.getElementById(part)"
OPEN = f"id => ({GAME})(id, 'setup')?.hidden === false"
CLOSED = f"id => ({GAME})(id, 'setup')?.hidden === true"


FINISH = """async () => {
  const { engine } = await import('/games/tictactoe/engine.js');
  const { createTools } = await import('/engine/tools.js');
  const saved = JSON.parse(localStorage.getItem('tictactoe-v1'));
  const tools = createTools();
  const players = saved.game.players.map(player => ({ ...player, cpu: true }));
  const G = engine.setup({ players, level: 1, rules: { endless: false, target: 1 } }, tools);
  for (let due = engine.next(G); due; due = engine.next(G)) {
    if (due.kind === 'cpu') engine.act(G, due.seat, engine.think(G, due.seat), tools);
    else engine.advance(G, due, tools);
  }
  localStorage.setItem('tictactoe-v1', JSON.stringify({ ...saved, game: { ...G, at: 1 } }));
  return G.over;
}"""


def to_home(page):
    page.go_back()
    page.wait_for_selector("#menu:not([hidden])")


def fixed_places(browser):
    """Playing a game never moves it: hands remember where things are."""
    for width, height in ((390, 844), (1366, 768)):
        page = open_home(browser, width, height)
        places = lambda: page.evaluate("[...document.querySelectorAll('#strip [data-game]')].map(el => el.dataset.game).join()")
        before = places()
        for game in ("connect4", "poker"):
            page.evaluate("game => { location.hash = game; }", game)
            page.wait_for_selector(f"#game-{game} #setup .primary")
            page.locator(f"#game-{game} #setup .primary").click()
            page.wait_for_timeout(400)
            page.evaluate("location.hash = ''")
            page.wait_for_selector("#menu", state="visible")
        page.reload()
        page.wait_for_function("document.getElementById('splash').hidden")
        page.wait_for_timeout(400)
        check(f"at {width} wide every game stays in its place after playing", places() == before and before.startswith("ludo,snakes,business"), places()[:80])
        seen = page.evaluate("(() => { const r = document.getElementById('card-poker').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; })()")
        check(f"at {width} wide the label opens on the game played last, in view", chosen(page)[1] == "poker" and seen, [chosen(page), seen])
        page.close()


def saved_players(page, game):
    return page.evaluate("id => import('/app/registry.js').then(({ GAMES }) => JSON.stringify(JSON.parse(localStorage.getItem(GAMES[id].key))?.game?.players))", game)


def start_and_leave(page, game):
    page.click(f"#card-{game}")
    offered = page.is_visible("#fresh")
    page.click("#play")
    page.wait_for_function(OPEN, arg=game)
    page.evaluate("id => document.getElementById('game-' + id).shadowRoot.querySelector('form').requestSubmit()", game)
    page.wait_for_function(CLOSED, arg=game)
    page.wait_for_timeout(100)
    to_home(page)
    return offered


def new_game_then_continue(page, game):
    page.click(f"#card-{game}")
    before = saved_players(page, game)
    page.click("#fresh")
    page.wait_for_function(OPEN, arg=game)
    kept = before and saved_players(page, game) == before
    to_home(page)
    page.click("#play")
    page.wait_for_selector("#menu", state="hidden")
    went_on = page.evaluate(CLOSED, game)
    to_home(page)
    return kept and went_on


def starting_over(browser):
    """With a game in progress, Home offers it and a new one."""
    page = open_home(browser)
    page.emulate_media(reduced_motion="reduce")
    games = shown(page)
    early = [game for game in games if start_and_leave(page, game)]
    check("New game only shows for a game in progress", len(games) == TOTAL and not early, early)
    wrong = [game for game in games if not new_game_then_continue(page, game)]
    check("New game opens the setup, and Continue still goes on, in every game", not wrong, wrong)
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden")
    wrong = [game for game in games if not new_game_then_continue(page, game)]
    check("the same after opening Khelo again", not wrong, wrong)
    page.evaluate(FINISH)
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden")
    page.click("#card-tictactoe")
    offered = page.is_visible("#fresh")
    page.click("#play")
    page.wait_for_selector("#menu", state="hidden")
    page.wait_for_timeout(700)
    check("after a finished game, Play opens the setup, not the old results", not offered and page.evaluate(OPEN, "tictactoe"))
    page.close()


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


SECTIONS = {"fits": fits, "three_buttons_fit": three_buttons_fit, "top_buttons_match": top_buttons_match, "tabs_fit": tabs_fit, "fixed_places": fixed_places, "choosing": choosing, "colours": colours, "playing": playing, "starting_over": starting_over, "together": together}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for section in sys.argv[1:] or SECTIONS:
        SECTIONS[section](browser)
    browser.close()
sys.exit(1 if failures else 0)
