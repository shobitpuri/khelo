"""CPU speed: Normal, Quick and Turbo, changed during a game by whoever leads it, and only there while a CPU plays."""
import sys
from helpers import *

problems = 0
SPEED = "document.getElementById('game-{0}').shadowRoot.getElementById('speedBtn')"
DEVICE = "document.querySelector('.gamehost.device').shadowRoot.getElementById('speedBtn')"


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:500])


def open_game(browser, game, width=390, height=844):
    page = browser.new_context(viewport={"width": width, "height": height}, service_workers="block").new_page()
    page.on("pageerror", lambda e: check("no page errors", False, e))
    page.goto(f"{BASE}/?test#{game}")
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")
    page.wait_for_selector(f"#game-{game} #setup:not([hidden])", state="attached")
    return page


def begin(page, game):
    page.evaluate(f"document.getElementById('game-{game}').shadowRoot.querySelector('#setup form').requestSubmit()")
    page.wait_for_timeout(400)


def everyone(page, game, cpu):
    page.evaluate("([game, cpu]) => __khelo.ctx(game).table.edit(G => { G.players.forEach((player, k) => { if (k) player.cpu = cpu; }); })", [game, cpu])
    page.wait_for_timeout(300)


def alone(browser):
    page = open_game(browser, "ludo")
    button = SPEED.format("ludo")
    begin(page, "ludo")
    shown = lambda: page.evaluate(f"!{button}.hidden && {button}.checkVisibility()")
    check("with CPU players there is a speed button in the game", shown())
    check("it starts on Normal", page.evaluate(f"{button}.title") == "CPU speed: Normal", page.evaluate(f"{button}.title"))
    names = []
    for _ in range(3):
        page.locator("#game-ludo #speedBtn").click()
        page.wait_for_timeout(120)
        names.append(page.evaluate(f"{button}.title").split(": ")[1])
        check(f"{names[-1]} is said on screen", f"CPU speed: {names[-1]}" in page.locator("#game-ludo #toast").inner_text())
    check("every tap is one faster, then Normal again", names == ["Quick", "Turbo", "Normal"], names)
    everyone(page, "ludo", False)
    check("without CPU players the button is gone", not shown())
    everyone(page, "ludo", True)
    check("and comes back with one", shown())
    page.locator("#game-ludo #speedBtn").click()
    page.locator("#game-ludo #newBtn").click()
    page.locator("#game-ludo .overlay:not([hidden]) button", has_text="New game").first.click()
    page.wait_for_selector("#game-ludo #setup:not([hidden])")
    check("the setup knows what was chosen during the game", page.get_attribute("#game-ludo #paceField [aria-pressed=true]", "data-pace") == "fast")
    page.close()
    quiet = open_game(browser, "sudoku")
    begin(quiet, "sudoku")
    check("a puzzle has no speed button", quiet.evaluate(SPEED.format("sudoku") + ".hidden"))
    quiet.close()


def faster(browser):
    """The same time for three games, one at each speed: how often is it somebody's move?"""
    pages = []
    for speed in ("slow", "fast", "turbo"):
        page = open_game(browser, "ludo", 700, 700)
        page.evaluate("speed => localStorage.setItem('khelo-cpu-speed', speed)", speed)
        begin(page, "ludo")
        page.evaluate("__khelo.ctx('ludo').table.edit(G => { G.players.forEach(player => { player.cpu = true; }); })")
        pages.append(page)
    moves = "__khelo.ctx('ludo').table.whole.at"
    pages[0].wait_for_timeout(3000)
    before = [page.evaluate(moves) for page in pages]
    pages[0].wait_for_timeout(24000)
    counts = [page.evaluate(moves) - start for page, start in zip(pages, before)]
    print("moves in 24 seconds:", counts)
    check("Quick is faster than Normal, and Turbo a lot faster than Quick", counts[1] >= counts[0] * 1.15 and counts[2] >= counts[1] * 1.5, counts)
    turbo = pages[-1]
    turbo.evaluate("localStorage.setItem('khelo-cpu-speed', 'slow')")
    turbo.wait_for_timeout(2500)
    check("moves are back to normal afterwards", turbo.evaluate("import('/games/shared/tempo.js').then(({ currentTempo }) => currentTempo())") == 1)


def room(browser):
    host = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    watch(host, "host")
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    code = host.text_content(".phinvite b")
    guest = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
    watch(guest, "guest")
    guest.goto(f"{BASE}/?room={code}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    wait_text(guest, "You're in")
    tap(host, "Ludo")
    host.wait_for_timeout(300)
    check("no CPU players in the lobby: no speed", host.locator("[data-speed]").count() == 0)
    host.locator("button[aria-label='One more CPU player']").click()
    host.wait_for_selector("[data-speed=turbo]")
    check("with one, there are three speeds", host.locator("[data-speed]").all_inner_texts() == ["Normal", "Quick", "Turbo"])
    tap(host, "Start Ludo")
    for page in (host, guest):
        page.wait_for_selector(".gamehost.device #newBtn", state="attached", timeout=20000)
    host.wait_for_function(f"!{DEVICE}.hidden")
    check("in a room the host has the button, the others don't", host.evaluate(f"{DEVICE}.checkVisibility()") and not guest.evaluate(f"{DEVICE}.checkVisibility()"))
    host.locator(".gamehost.device #speedBtn").click()
    host.wait_for_function(f"{DEVICE}.title === 'CPU speed: Quick'")
    host.locator(".gamehost.device #speedBtn").click()
    host.wait_for_function(f"{DEVICE}.title === 'CPU speed: Turbo'")
    speeds = [page.evaluate("import('/online/phone.js').then(({ phone }) => phone.state.settings.speed)") for page in (host, guest)]
    check("the room plays at the host's speed", speeds == ["turbo", "turbo"], speeds)
    guest.evaluate("import('/online/phone.js').then(({ command }) => command('speed', { speed: 'slow' }))")
    host.wait_for_timeout(500)
    check("a guest can't change it", host.evaluate(f"{DEVICE}.title") == "CPU speed: Turbo")
    host.evaluate("import('/online/phone.js').then(({ command }) => ['warp', null, '__proto__'].forEach(speed => command('speed', { speed })))")
    host.wait_for_timeout(500)
    check("nor can a strange speed", host.evaluate(f"{DEVICE}.title") == "CPU speed: Turbo")
    check("no page errors", not errors, errors)


def big(browser):
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    tap(asha, "Connect 4")
    tap(asha, "Start Connect 4")
    asha.wait_for_selector(".phmain.inplay")
    asha.locator(".phicon", has_text="Host").click()
    asha.locator("#phoneSheet [data-speed=turbo]").click()
    tv.wait_for_function("import('/online/tv.js').then(({ tv }) => tv.state.settings.speed === 'turbo')")
    check("with a big screen the speed is in the host's controls", asha.get_attribute("#phoneSheet [data-speed=turbo]", "aria-pressed") == "true")
    frame = next(f for f in tv.frames if "frame" in f.url)
    check("the big screen itself has no button", not frame.evaluate("[...document.querySelectorAll('.gamehost')].find(host => !host.hidden).shadowRoot.getElementById('speedBtn').checkVisibility()"))
    asha.locator("#phoneSheet button", has_text="Close").click()
    check("no page errors", not errors, errors)


SECTIONS = {"alone": alone, "faster": faster, "room": room, "big": big}

with sync_playwright() as p:
    chrome = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for name in sys.argv[1:] or SECTIONS:
        SECTIONS[name](chrome)
    chrome.close()
sys.exit(1 if problems else 0)
