import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

failures = []


def check(name, ok, detail=""):
    if not ok:
        failures.append(name)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))


MARK = "[...document.querySelectorAll('#tvPlayers li')].forEach(li => { li.dataset.kept = 'yes'; })"
KEPT = "[...document.querySelectorAll('#tvPlayers li')].every(li => li.dataset.kept === 'yes')"
LISTEN = """() => {
  window.__pops = [];
  document.getElementById('tvPlayers').addEventListener('animationstart', e => window.__pops.push(e.target.textContent));
}"""
POPS = "window.__pops.splice(0)"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    tv.wait_for_function("document.querySelectorAll('#tvPlayers li').length === 1")
    tv.evaluate(LISTEN)

    tap(asha, "Ludo")
    time.sleep(1)
    tv.evaluate(MARK)
    asha.click("[aria-label='One more CPU player']")
    time.sleep(0.8)
    asha.click("[aria-label='One more CPU player']")
    time.sleep(0.8)
    asha.click("[aria-label='One less CPU player']")
    time.sleep(0.8)
    check("changing CPU players leaves the names on the big screen alone", tv.evaluate(KEPT))
    pops = tv.evaluate(POPS)
    check("and nothing pops while the CPU count changes", pops == [], pops)

    ravi = open_phone(browser, code, "Ravi")
    tv.wait_for_function("document.querySelectorAll('#tvPlayers li').length === 2")
    time.sleep(1)
    pops = tv.evaluate(POPS)
    check("only the newcomer pops in when someone joins", len(pops) == 1 and pops[0].startswith("Ravi"), pops)

    tap(asha, "Start Ludo")
    tv.wait_for_selector("#tvGame:not([hidden])")
    time.sleep(13)
    corner = tv.evaluate("(() => { const hud = document.getElementById('tvHud'); return !hud.hidden && document.getElementById('tvMiniCode').textContent; })()")
    check("the join code stays in the corner during the game", corner == code, corner)

    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
    browser.close()

sys.exit(1 if failures else 0)
