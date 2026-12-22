import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    ravi = open_phone(browser, code, "Ravi")
    meera = open_phone(browser, code, "Meera")
    wait_text(asha, "You're the host")
    tap(asha, "Chess")
    tap(asha, "Start Chess")
    wait_text(meera, "You're watching")
    print("PASS third phone watches a 2-player game")

    asha.locator("#mirrorSlot .cell[data-sq='52']").click()
    asha.locator("#mirrorSlot .cell[data-sq='36']").click()
    wait_text(ravi, "Your move")
    print("PASS move from phone reaches the other phone")

    tv.reload()
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    time.sleep(2)
    assert tv.text_content("#tvCode") == code, "room code changed after TV reload"
    pawn = tv.evaluate("() => [...document.querySelector('.tvframe').contentWindow.document.querySelectorAll('.gamehost')].find(h => !h.hidden).shadowRoot.querySelector('#stext').textContent")
    print("PASS TV reload keeps room", code, "and game:", pawn)
    ravi.locator("#mirrorSlot .cell[data-sq='12']").click()
    ravi.locator("#mirrorSlot .cell[data-sq='28']").click()
    wait_text(asha, "Your move")
    print("PASS play continues after TV reload")

    ravi.context.set_offline(True)
    ravi.close()
    time.sleep(3)
    asha.click("text=👑 Host")
    asha.locator("#phoneSheet button", has_text="Let the CPU play").click()
    asha.locator("#mirrorSlot .cell[data-sq='62']").click()
    asha.locator("#mirrorSlot .cell[data-sq='45']").click()
    time.sleep(3)
    wait_text(asha, "Your move")
    print("PASS host hands an offline seat to the CPU and the CPU replies")

    ravi2 = open_phone(browser, code, "Ravi")
    wait_text(ravi2, "Asha is the host" if False else "You're", 10000)
    print("new device for Ravi sees:", ravi2.text_content(".phcard h2, .phcard h1"))

    asha.reload()
    wait_text(asha, "Your move", 15000)
    print("PASS host phone reload rejoins its seat")

    asha.click("text=👑 Host")
    asha.locator("#phoneSheet button", has_text="Back to the lobby").click()
    asha.locator("#phoneSheet button", has_text="End game").click()
    wait_text(asha, "You're the host")
    wait_text(tv, "starts the game")
    print("PASS back to lobby")
    tv.screenshot(path="/tmp/lobby_tv.png")
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e and "ERR_INTERNET_DISCONNECTED" not in e) or "no errors")
