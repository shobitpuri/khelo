import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    ravi = open_phone(browser, code, "Ravi")
    wait_text(asha, "You're the host")
    wait_text(ravi, "Asha is the host")
    wait_text(tv, "Ravi")
    tap(asha, "Connect 4")
    tap(asha, "Start Connect 4")
    wait_text(asha, "Pick a column")
    tv.screenshot(path="/tmp/c4_tv.png")
    asha.screenshot(path="/tmp/c4_phone.png")
    for col in ["1", "2", "1", "2", "1", "2"]:
        who = asha if col == "1" else ravi
        who.wait_for_selector(".phturn")
        who.locator(f".wcol[data-c='{int(col) - 1}']:not([disabled])").click()
        time.sleep(0.5)
    asha.wait_for_selector(".phturn")
    asha.locator(".wcol[data-c='0']:not([disabled])").click()
    game = next(f for f in tv.frames if "frame" in f.url)
    game.wait_for_function("""() => {
      const root = [...document.querySelectorAll('.gamehost')].find(host => !host.hidden).shadowRoot;
      return !root.getElementById('over').hidden && root.querySelector('.s-winner').checkVisibility() && root.getElementById('over').textContent.includes('Asha');
    }""", timeout=6000)
    print("PASS the big screen shows the winner")
    tv.screenshot(path="/tmp/c4_winner.png")
    wait_text(asha, "Play again", 10000)
    print("PASS connect4 win + play again offered")
    print("\n".join(errors) or "no errors")
