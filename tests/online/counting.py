"""What devices tell the back room: one screen and rooms, once per game, never a name, and nothing when it is switched off."""
import json
import os
import sys
from playwright.sync_api import sync_playwright
from helpers import tap

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
PASSWORD = os.environ.get("BACK_ROOM_PASSWORD", "" if "KHELO_URL" in os.environ else "only for testing")
problems = 0
SPY = "window.told = []; const send = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (url, body) => { told.push(JSON.parse(body)); return send(url, body); };"


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else str(detail)[:600])


def device(browser, counting=True, **options):
    page = browser.new_context(service_workers="block", viewport={"width": 390, "height": 844}, **options).new_page()
    page.on("pageerror", lambda e: check("no page errors", False, e))
    page.add_init_script(SPY)
    page.counting = "count&" if counting else ""
    return page


def visit(page, path):
    page.goto(f"{BASE}/?{page.counting}test{path}")
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")


def told(page):
    return page.evaluate("told")


def start(page, game):
    page.wait_for_selector(f"#game-{game} #setup:not([hidden])", state="attached")
    page.evaluate(f"document.querySelector('#game-{game}').shadowRoot.querySelector('#setup form').requestSubmit()")


def one_screen(browser):
    page = device(browser)
    visit(page, "#connect4")
    page.wait_for_timeout(1500)
    check("choosing a game counts nothing", told(page) == [], told(page))
    start(page, "connect4")
    page.wait_for_function("told.length === 1")
    first = told(page)[0]
    check("a new game is told, with who plays", (first["game"], first["how"], first["started"], first["visit"], first["people"], first["cpus"], first["device"]) == ("connect4", "one", True, True, 1, 1, "laptop"), first)
    check("the device is a random number, and there is no name anywhere", len(first["id"]) == 24 and not any(name in json.dumps(first) for name in ("You", "Chachu", "Player")), first)
    page.wait_for_timeout(3200)
    page.reload()
    page.wait_for_function("document.getElementById('splash').hidden && window.__khelo")
    page.wait_for_timeout(3500)
    check("the same game after a reload isn't a new one", not any(report.get("started") for report in told(page)), told(page))
    page.evaluate("""() => { const { table } = __khelo.ctx('connect4'); const seat = table.game.players.findIndex(p => !p.cpu);
      table.edit((G, tools) => { G.moves = []; G.result = { winner: seat, line: [[0, 0], [0, 1], [0, 2], [0, 3]] }; }); }""")
    page.wait_for_function("told.some(report => report.ended)")
    last = told(page)[-1]
    check("the end is told once, with who won and the time before the reload", last["won"] is True and last["since"] >= 4 and last["id"] == first["id"], last)
    page.wait_for_timeout(1500)
    check("and nothing after it", sum(bool(report.get("ended")) for report in told(page)) == 1 and told(page)[-1] == last, told(page))
    page.close()


def leaving(browser):
    page = device(browser)
    visit(page, "#sudoku")
    start(page, "sudoku")
    page.wait_for_function("told.length === 1")
    page.wait_for_timeout(3200)
    page.evaluate("location.hash = ''")
    page.wait_for_function("told.length === 2")
    check("leaving a game tells the last seconds", 2 <= told(page)[1]["seconds"] <= 5 and not told(page)[1].get("started"), told(page))
    page.wait_for_timeout(1500)
    check("Home counts nothing", len(told(page)) == 2, told(page))
    page.close()


def switched_off(browser):
    page = device(browser)
    visit(page, "#settings")
    page.click("[data-count=false]")
    check("Settings shows that counting is off", page.get_attribute("[data-count=false]", "aria-pressed") == "true")
    page.goto(f"{BASE}/?count&test#ludo")
    page.reload()
    start(page, "ludo")
    page.wait_for_timeout(2500)
    check("switched off, nothing is told", told(page) == [], told(page))
    page.close()
    tester = device(browser, counting=False)
    visit(tester, "#ludo")
    start(tester, "ludo")
    tester.wait_for_timeout(2500)
    check("test browsers don't count", told(tester) == [], told(tester))
    tester.close()


def rooms(browser):
    host, guest = device(browser, is_mobile=True, has_touch=True), device(browser)
    host.goto(f"{BASE}/?count#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    code = host.wait_for_selector(".phinvite b").text_content()
    guest.goto(f"{BASE}/?count&room={code}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    host.wait_for_selector("text=Ravi")
    tap(host, "Connect 4")
    tap(host, "Start Connect 4")
    for page in (host, guest):
        page.wait_for_function("told.length === 1", timeout=15000)
    here, there = told(host)[0], told(guest)[0]
    check("in a room everyone tells about the same game", here["how"] == there["how"] == "own" and here["room"] == there["room"] == code and here["people"] == 2 and here["device"] == "phone", [here, there])
    check("only the host counts the game", here["counts"] and not there["counts"], [here, there])
    check("nobody's name leaves the room", not any(name in json.dumps([here, there]) for name in ("Asha", "Ravi")))
    if PASSWORD:
        owner = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
        owner.on("pageerror", lambda e: check("no page errors in the back room", False, e))
        owner.goto(f"{BASE}/back-room")
        owner.fill("[name=password]", PASSWORD)
        owner.click("text=Come in")
        owner.wait_for_selector(".table")
        tables = owner.locator(".table").all_inner_texts()
        check("the owner sees the room, live", any("Connect 4" in table and "2 players" in table and "Own devices" in table for table in tables), tables)
        page_text = owner.inner_text("body")
        check("without its code or anyone's name", not any(word in page_text for word in (code, "Asha", "Ravi")), page_text)
        owner.click("text=Sign out")
        owner.wait_for_selector("[name=password]")
        check("signing out closes the door", owner.locator(".table").count() == 0)
    for page in (host, guest):
        page.close()


SECTIONS = {"one_screen": one_screen, "leaving": leaving, "switched_off": switched_off, "rooms": rooms}

with sync_playwright() as p:
    chrome = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for name in sys.argv[1:] or SECTIONS:
        SECTIONS[name](chrome)
    chrome.close()
sys.exit(1 if problems else 0)
