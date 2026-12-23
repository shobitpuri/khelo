import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    tap(asha, "Chess")
    time.sleep(0.6)
    tap(asha, "Start Chess")
    asha.wait_for_selector("#phMirror .gamehost")
    asha.wait_for_selector(".phturn")
    asha.locator("#phMirror .cell[data-sq='52']").click()
    asha.locator("#phMirror .cell[data-sq='36']").click()
    asha.evaluate("document.getElementById('online').scrollTop = 300")
    time.sleep(0.3)
    board_top = "document.getElementById('phMirror').getBoundingClientRect().top"
    before = asha.evaluate(board_top)
    jumps = []
    for _ in range(30):
        time.sleep(0.2)
        jumps.append(asha.evaluate(board_top))
    moved = max(abs(y - before) for y in jumps)
    scrolled = asha.evaluate("document.getElementById('online').scrollTop")
    print(("PASS" if scrolled > 50 and moved < 5 else "FAIL") + f" the board stays put on a scrolled phone while the game updates (scrolled {scrolled}, worst drift {moved:.0f}px)")
