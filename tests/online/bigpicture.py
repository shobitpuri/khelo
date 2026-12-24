import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))


def frame_eval(tv, script):
    return tv.evaluate(f"(() => {{ const w = document.querySelector('.tvframe').contentWindow; const host = [...w.document.querySelectorAll('.gamehost')].find(h => !h.hidden); const root = host && host.shadowRoot; {script} }})()")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    context = browser.new_context(viewport={"width": 2560, "height": 1440})
    tv = context.new_page()
    watch(tv, "tv")
    tv.goto(BASE + "/")
    tv.wait_for_selector("#together:not([hidden])")
    check("menu offers big picture mode", "Big picture mode" in tv.text_content("#box"))
    tv.click("#together")
    tv.click('text="Big picture mode"')
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    code = tv.text_content("#tvCode")
    lobby = tv.inner_text("#tvLobby")
    check("lobby does not claim a game before the host picks", tv.locator(".tvgamecard .m-label").count() == 0 and tv.locator(".tvall li").count() == 22, lobby[:200])
    tv.screenshot(path="/tmp/bp_lobby.png")
    tv.mouse.move(300, 300)
    check("the lobby has just one exit button", tv.evaluate("document.getElementById('tvExit').hidden"))

    tv.click("#tvClose")
    check("close asks for confirmation", tv.is_visible("#tvConfirm"))
    tv.click("#tvConfirmYes")
    tv.wait_for_selector("#menu:not([hidden])")
    check("closing returns to the games and forgets the room", tv.evaluate("location.hash === '' && localStorage.getItem('khelo-tv') === null"))

    tv.click("#together")
    tv.click('text="Big picture mode"')
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    code = tv.text_content("#tvCode")
    asha = open_phone(browser, code, "Asha")
    meera_context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    meera = meera_context.new_page()
    watch(meera, "Meera")
    meera.goto(f"{BASE}/?room={code}")
    meera.fill("#phName", "Meera")
    meera.click("text=Just watch")
    wait_text(asha, "You're the host")
    wait_text(meera, "Asha is the host")
    wait_text(tv, "watching")
    check("a spectator does not take the host seat", "You're the host" not in meera.inner_text("#phoneMain"))

    tap(asha, "Ludo")
    wait_text(asha, "House rules")
    check("host sees Ludo house rules", "Lucky dice" in asha.inner_text("#phoneMain"))
    check("lucky dice starts off", asha.get_attribute("button.phswitch[aria-label='Lucky dice']", "aria-pressed") == "false")
    asha.click("button.phswitch[aria-label='Lucky dice']")
    time.sleep(0.5)
    asha.click("button.phswitch[aria-label='A 1 also leaves the yard']")
    time.sleep(0.5)
    check("host can switch a rule on", asha.get_attribute("button.phswitch[aria-label='Lucky dice']", "aria-pressed") == "true")
    asha.click("button[aria-label='One more CPU player']")
    time.sleep(0.4)
    asha.locator(".phseg button", has_text="Quick").click()
    time.sleep(0.4)
    check("the host sets CPU speed for the big screen", tv.evaluate("localStorage.getItem('khelo-cpu-speed')") == "fast")
    tap(asha, "Start Ludo")
    asha.wait_for_selector(".wdice")
    rules = tv.evaluate("JSON.parse(localStorage.getItem('ludo-v1-online')).rules")
    check("the game starts with the host's rules", rules["luckyDice"] is True, rules)
    check("the phone is a remote, not a copy of the board", asha.locator("#phMirror .gamehost").count() == 0)
    check("the phone shows the dice and four numbered tokens", asha.locator(".wtokens .wtoken").count() == 4)
    size = asha.evaluate("(() => { const o = document.getElementById('online'); return [o.scrollHeight, o.clientHeight]; })()")
    check("the phone fits without scrolling", size[0] <= size[1], size)
    check("the big screen numbers the tokens of the player whose turn it is", frame_eval(tv, "return [...root.querySelectorAll('.tok.mine .tnum')].filter(b => getComputedStyle(b).display !== 'none').length") == 4)
    wait_text(meera, "You're watching")
    check("the spectator gets the story, the board stays on the big screen", meera.locator("#phMirror .gamehost").count() == 0)

    time.sleep(1)
    width = frame_eval(tv, "return root.getElementById('board').getBoundingClientRect().width * parseFloat(document.querySelector('.tvframe').style.zoom);")
    check("the board fills a 2560 x 1440 screen", width > 1100, width)
    tv.screenshot(path="/tmp/bp_game.png")
    tv.mouse.move(500, 500)
    check("during a game the exit button appears when the mouse moves", tv.is_visible("#tvExit"))

    rolled = False
    moved = False
    for _ in range(150):
        if asha.locator(".wdice.live").count():
            check("the phone offers one way to roll", asha.locator(".phbtn", has_text="Roll").count() == 0)
            asha.locator(".wdice.live").click()
            if not rolled:
                time.sleep(0.1)
                check("the die spins on the phone as soon as it is tapped", asha.locator(".wdie.spin, .wdie.tumble").count() == 1)
                asha.wait_for_selector(".wdie.tumble", timeout=3000)
                check("the die tumbles onto the rolled number", True)
            rolled = True
            time.sleep(1.5)
        if asha.locator(".wtoken.can").count():
            check("movable tokens carry a hint", asha.locator(".wtoken.can em").count() >= 1)
            asha.locator(".wtoken.can").first.click()
            moved = True
            time.sleep(1.5)
            break
        time.sleep(0.6)
    check("rolling from the phone works", rolled)
    check("tapping a glowing token on the phone moves it", moved)
    asha.screenshot(path="/tmp/bp_phone.png", full_page=True)
    meera.screenshot(path="/tmp/bp_watch.png", full_page=True)

    asha.close()
    meera.close()
    wait_text(tv, "Everyone has left", 15000)
    check("the big screen notices everyone left", True)
    tv.wait_for_selector("#menu:not([hidden])", timeout=60000)
    check("the room closes itself and returns to the games", tv.evaluate("localStorage.getItem('khelo-tv') === null"))

    tv.click("#together")
    tv.click('text="Big picture mode"')
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    ravi = open_phone(browser, tv.text_content("#tvCode"), "Ravi")
    wait_text(ravi, "You're the host")
    tv.keyboard.press("Escape")
    check("Esc opens the close dialog", tv.is_visible("#tvConfirm"))
    tv.click("#tvConfirmYes")
    wait_text(ravi, "The room was closed")
    check("phones are told when the room closes", True)

    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no page errors")
    print(f"{sum(results)}/{len(results)} passed")
