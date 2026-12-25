"""One sound switch: Home, every game, a guest's device and the big screen."""
import sys
from pathlib import Path
from helpers import *

SOUNDS = (Path(__file__).parents[2] / "web/games/shared/sounds.js").read_text(encoding="utf-8")
STARTS = "    source.start();"
problems = 0


def check(name, ok, detail=""):
    global problems
    problems += not ok
    print("PASS" if ok else "FAIL", name, "" if ok else detail)


def a_page(browser, touch=False):
    size = {"width": 390, "height": 844} if touch else {"width": 1280, "height": 800}
    context = browser.new_context(viewport=size, has_touch=touch, is_mobile=touch, service_workers="block")
    context.add_init_script("window.heard = []; localStorage.setItem('khelo-cpu-speed', 'fast');")
    assert STARTS in SOUNDS
    context.route("**/sounds.js", lambda route: route.fulfill(content_type="text/javascript", body=SOUNDS.replace(STARTS, "    window.heard.push(asked);" + STARTS)))
    page = context.new_page()
    watch(page, "page")
    return page


def ready(page):
    page.wait_for_function("document.getElementById('splash').hidden")


def pressed(page, selector):
    return page.locator(selector).get_attribute("aria-pressed") == "true"


def one_switch(browser):
    page = a_page(browser)
    page.goto(BASE)
    ready(page)
    check("sound starts on", pressed(page, "#homeSound"))
    page.click("#homeSound")
    page.wait_for_timeout(500)
    page.evaluate("heard = []; location.hash = 'atlas'")
    page.wait_for_selector("#game-atlas #setup .primary")
    check("muting on Home mutes the games too", not pressed(page, "#game-atlas #soundBtn"))
    page.locator("#game-atlas #setup .primary").click()
    page.wait_for_timeout(2500)
    check("and nothing is heard", not page.evaluate("heard.length"), page.evaluate("heard"))
    page.reload()
    ready(page)
    page.wait_for_selector("#game-atlas #soundBtn")
    check("it is remembered", not pressed(page, "#game-atlas #soundBtn"))
    page.locator("#game-atlas #soundBtn").click()
    page.wait_for_timeout(2500)
    check("the button in a game brings sound back", page.evaluate("heard.length") > 0)
    page.locator("#game-atlas input").first.press("m")
    check("typing an m never mutes", pressed(page, "#game-atlas #soundBtn"))
    page.evaluate("location.hash = ''")
    page.wait_for_timeout(300)
    page.mouse.click(640, 5)
    page.keyboard.press("m")
    check("M is a shortcut", not pressed(page, "#homeSound"))
    page.context.close()


def swipe(cdp, start, end, y):
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": start, "y": y}]})
    for k in range(1, 9):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": start + (end - start) * k / 8, "y": y}]})
        time.sleep(0.03)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})


def swiping_is_heard(browser):
    page = a_page(browser, touch=True)
    page.goto(BASE)
    ready(page)
    page.touchscreen.tap(60, 40)
    page.wait_for_timeout(700)
    cdp = page.context.new_cdp_session(page)
    middle = lambda selector: (lambda box: box["y"] + box["height"] / 2)(page.locator(selector).bounding_box())
    page.evaluate("heard = []")
    swipe(cdp, 350, 60, middle("#strip"))
    page.wait_for_timeout(700)
    ticks = page.evaluate("heard.filter(name => name === 'tick').length")
    check("labels tick past as you swipe the row", ticks >= 2, page.evaluate("heard"))
    page.evaluate("heard = []")
    before = page.inner_text("#box .m-name")
    swipe(cdp, 320, 90, middle("#box"))
    page.wait_for_timeout(600)
    check("swiping the big box changes the game", page.inner_text("#box .m-name") != before)
    check("with one flick of sound", page.evaluate("heard.join()") == "card", page.evaluate("heard"))
    page.context.close()


def in_sheet(host, text):
    host.locator("#phoneSheet button", has_text=text).click()


def begin(host, title):
    tap(host, title)
    host.wait_for_timeout(500)
    tap(host, "Start " + title)


def guests_choose(browser):
    host = a_page(browser)
    host.goto(BASE + "/#table")
    host.fill("#phName", "Asha")
    host.click('button.phbtn:text-is("Host")')
    wait_text(host, "You're the host", timeout=20000)
    guest = a_page(browser)
    guest.goto(f"{BASE}/?room={host.text_content('.phinvite b')}")
    guest.fill("#phName", "Ravi")
    guest.click("text=Join and play")
    wait_text(guest, "You're in")
    begin(host, "Tic Tac Toe")
    sound = ".gamehost.device #soundBtn"
    for page in (host, guest):
        page.wait_for_selector(sound, timeout=20000)
    check("the host hears the game and a guest starts quiet", pressed(host, sound) and not pressed(guest, sound))
    guest.locator(sound).click()
    host.click(".gamehost.device #newBtn")
    in_sheet(host, "Back to the lobby")
    in_sheet(host, "End game")
    wait_text(guest, "You're in")
    begin(host, "Tic Tac Toe")
    guest.wait_for_selector(sound, timeout=20000)
    check("a guest who turned sound on keeps it for the next game", pressed(guest, sound))
    host.context.close()
    guest.context.close()


def big_screen(browser):
    tv = a_page(browser)
    tv.goto(BASE + "/#big")
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    host = open_phone(browser, tv.text_content("#tvCode"), "Asha")
    wait_text(host, "You're the host")
    tv.click("#tvMute")
    check("the big screen has its own button", not pressed(tv, "#tvMute"))
    tv.click("#tvMute")
    begin(host, "Snakes & Ladders")
    tv.wait_for_selector("#tvHud:not([hidden])")
    frame = next(f for f in tv.frames if "frame" in f.url)
    host.wait_for_timeout(700)
    host.click("#phoneMain .phicon:has-text('Host')")
    in_sheet(host, "Mute the big screen")
    tv.wait_for_function("document.getElementById('tvMute').getAttribute('aria-pressed') === 'false'", timeout=4000)
    frame.evaluate("heard = []")
    host.locator(".wdice.live").click(force=True)
    host.wait_for_timeout(2500)
    check("the host can mute it from their own device", not frame.evaluate("heard.length"), frame.evaluate("heard"))
    host.click("#phoneMain .phicon:has-text('Host')")
    check("and is offered to unmute it", host.locator("#phoneSheet button", has_text="Unmute the big screen").count() == 1)
    tv.context.close()
    host.context.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for job in (one_switch, swiping_is_heard, guests_choose, big_screen):
        job(browser)

sys.exit(1 if problems else 0)
