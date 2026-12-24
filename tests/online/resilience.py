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
    meera.wait_for_selector("#deviceNote:has-text('watching')")
    print("PASS third phone watches a 2-player game")

    asha.locator("#deviceGame .cell[data-sq='52']").click()
    asha.locator("#deviceGame .cell[data-sq='36']").click()
    wait_game(ravi, "Ravi to move")
    print("PASS move from phone reaches the other phone")

    tv.reload()
    tv.wait_for_function("/^[A-Z]{4}$/.test(document.getElementById('tvCode').textContent)")
    time.sleep(2)
    assert tv.text_content("#tvCode") == code, "room code changed after TV reload"
    pawn = tv.evaluate("() => [...document.querySelector('.tvframe').contentWindow.document.querySelectorAll('.gamehost')].find(h => !h.hidden).shadowRoot.querySelector('#stext').textContent")
    print("PASS TV reload keeps room", code, "and game:", pawn)
    ravi.locator("#deviceGame .cell[data-sq='12']").click()
    ravi.locator("#deviceGame .cell[data-sq='28']").click()
    wait_game(asha, "Asha to move")
    print("PASS play continues after TV reload")

    ravi.context.set_offline(True)
    ravi.close()
    time.sleep(3)
    asha.locator(".gamehost.device #newBtn").click()
    asha.locator("#phoneSheet button", has_text="Let the CPU play").click()
    asha.locator("#deviceGame .cell[data-sq='62']").click()
    asha.locator("#deviceGame .cell[data-sq='45']").click()
    time.sleep(3)
    wait_game(asha, "Asha to move")
    print("PASS host hands an offline seat to the CPU and the CPU replies")

    ravi2 = open_phone(browser, code, "Ravi")
    ravi2.wait_for_selector("#deviceNote:not([hidden])")
    print("new device for Ravi sees:", ravi2.inner_text("#deviceNote"))

    asha.reload()
    wait_game(asha, "Asha to move")
    print("PASS host phone reload rejoins its seat")

    asha.locator(".gamehost.device #newBtn").click()
    asha.locator("#phoneSheet button", has_text="Back to the lobby").click()
    asha.locator("#phoneSheet button", has_text="End game").click()
    wait_text(asha, "You're the host")
    wait_text(tv, "starts the game")
    print("PASS back to lobby")
    tv.screenshot(path="/tmp/lobby_tv.png")
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e and "ERR_INTERNET_DISCONNECTED" not in e) or "no errors")
