import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

AUTOPLAY = """() => {
  const turn = document.querySelector('.phturn');
  const ask = document.querySelector('.phask .phbtn:not([disabled])');
  if (ask) { ask.click(); return 'ask'; }
  if (!turn) return '';
  const b = [...document.querySelectorAll('#phoneMain .phbtns .phbtn:not([disabled]):not(.alt):not(.warn)')][0];
  if (b) { const t = b.textContent; b.click(); return t; }
  return '';
}"""


def tv_status(tv):
    return tv.evaluate("() => { const h = [...document.querySelectorAll('#tvGame .gamehost')].find(h => !h.hidden); const s = h && h.shadowRoot.querySelector('#stext, #status, #msg, .msg'); return s ? s.textContent : ''; }")


def autoplay(phones, seconds, tv):
    clicks = {}
    seen = set()
    end = time.time() + seconds
    while time.time() < end:
        for phone in phones:
            r = phone.evaluate(AUTOPLAY)
            if r:
                clicks[r] = clicks.get(r, 0) + 1
        seen.add(tv_status(tv))
        time.sleep(0.4)
    return clicks, len(seen)


def setup(browser, game, cpus, names=("Asha", "Ravi")):
    tv, code = open_tv(browser)
    phones = [open_phone(browser, code, n) for n in names]
    wait_text(phones[0], "You're the host")
    tap(phones[0], game)
    time.sleep(0.5)
    while int(phones[0].text_content(".phstep output")) < cpus:
        phones[0].click("button[aria-label='One more CPU player']")
        time.sleep(0.4)
    tap(phones[0], "Start " + game)
    time.sleep(1.5)
    return tv, phones


game = sys.argv[1]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    if game in ("Ludo", "Snakes & Ladders", "Business"):
        tv, phones = setup(browser, game, 1)
        clicks, states = autoplay(phones, 45, tv)
        print(game, "clicks", clicks, "distinct TV statuses", states)
        tv.screenshot(path=f"/tmp/on_{game[:4]}_tv.png")
        phones[0].screenshot(path=f"/tmp/on_{game[:4]}_phone.png", full_page=True)
        assert states > 8, "game did not progress"
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")

BOARD_STEP = {
    "Chess": ("#phoneMain .chessb button.can", "#phoneMain .chessb button.to"),
    "Chinese Checkers": ("#phoneMain g[data-h]:has(circle[stroke='#2b1d12'])", "#phoneMain g[data-h]:has(circle[stroke='#1e9e57'])"),
}


def board_play(phone, game, moves):
    pick, dest = BOARD_STEP[game]
    made = 0
    deadline = time.time() + 90
    while made < moves and time.time() < deadline:
        if not phone.locator(".phturn").count():
            time.sleep(0.3)
            continue
        pieces = phone.locator(pick)
        pieces.nth(made % pieces.count()).click()
        if phone.locator(dest).count():
            phone.locator(dest).first.click()
            made += 1
            time.sleep(0.8)
    return made


if game in ("Chess", "Chinese Checkers"):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        tv, phones = setup(browser, game, 1 if game == "Chess" else 0, names=("Asha",) if game == "Chess" else ("Asha", "Ravi"))
        if game == "Chess":
            made = board_play(phones[0], game, 6)
        else:
            made = 0
            for _ in range(4):
                for ph in phones:
                    made += board_play(ph, game, 1)
        print(game, "moves made from phones:", made)
        time.sleep(1)
        tv.screenshot(path=f"/tmp/on_{game[:4]}_tv.png")
        phones[0].screenshot(path=f"/tmp/on_{game[:4]}_phone.png", full_page=True)
        assert made >= 6
        print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")

if game == "Word Tiles":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        tv, phones = setup(browser, game, 1, names=("Asha",))
        asha = phones[0]
        asha.wait_for_selector(".phturn", timeout=20000)
        asha.locator(".rack button").first.click()
        asha.locator(".wordb button").nth(112).click()
        asha.wait_for_selector(".preview", timeout=5000)
        print("preview:", asha.text_content(".preview"))
        tv_board = tv.evaluate("() => [...document.querySelectorAll('#tvGame .gamehost')].find(h => !h.hidden).shadowRoot.querySelector('#status').textContent")
        print("TV status while placing:", tv_board)
        asha.screenshot(path="/tmp/on_word_phone.png", full_page=True)
        tap(asha, "Recall")
        tap(asha, "More")
        asha.locator("#phoneSheet button", has_text="Swap tiles").click()
        for k in range(3):
            asha.locator(".rack button").nth(k).click()
        tap(asha, "Swap 3")
        time.sleep(2)
        print("after swap phone status:", asha.text_content(".phstatus"))
        asha.wait_for_selector(".phturn", timeout=60000)
        tap(asha, "More")
        asha.locator("#phoneSheet button", has_text="Pass this turn").click()
        time.sleep(2)
        log = tv.evaluate("() => [...document.querySelectorAll('#tvGame .gamehost')].find(h => !h.hidden).shadowRoot.querySelector('#log').innerText")
        print("TV log:", log.replace("\n", " | ")[:300])
        tv.screenshot(path="/tmp/on_word_tv.png")
        print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
