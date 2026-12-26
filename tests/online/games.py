import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

AUTOPLAY = """() => {
  const turn = document.querySelector('.phturn');
  const ask = document.querySelector('.phask .phbtn:not([disabled])');
  if (ask) { ask.click(); return 'ask'; }
  if (!turn) return '';
  const dice = document.querySelector('.wdice.live');
  if (dice) { dice.click(); return 'dice'; }
  const b = [...document.querySelectorAll('#phoneMain .phbtns .phbtn:not([disabled]):not(.alt):not(.warn)')][0];
  if (b) { const t = b.textContent; b.click(); return t; }
  const token = document.querySelector('.wtoken.can');
  if (token) { token.click(); return 'token'; }
  const columns = [...document.querySelectorAll('.wcolumns.live .wcol:not([disabled])')];
  if (columns.length) { columns[Math.floor(Math.random() * columns.length)].click(); return 'column'; }
  return '';
}"""


def tv_status(tv):
    return tv.evaluate("() => { const h = [...document.querySelector('.tvframe').contentWindow.document.querySelectorAll('.gamehost')].find(h => !h.hidden); const s = h && h.shadowRoot.querySelector('#stext, #status, #msg, .msg'); return s ? s.textContent : ''; }")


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
        assert states > 4, "game did not progress"
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")

OPENING = [(52, 36), (62, 45), (61, 34), (57, 42), (51, 43), (58, 44)]


def chess_play(phone):
    for made, (frm, to) in enumerate(OPENING):
        wait_game(phone, "Asha to move", 30000)
        phone.locator(f"#deviceGame .cell[data-sq='{frm}']").click()
        phone.locator(f"#deviceGame .cell[data-sq='{to}']").click()
        phone.wait_for_timeout(700)
    return made + 1


def checkers_play(phones):
    made = 0
    for turn in range(6):
        phone, name = phones[turn % 2], ("Asha", "Ravi")[turn % 2]
        wait_game(phone, f"{name}, pick a marble")
        marbles = phone.locator("#star .marble[stroke-width='.17']")
        for k in range(marbles.count()):
            marbles.nth(k).dispatch_event("click")
            if phone.locator("#star .target").count():
                phone.locator("#star .target").first.dispatch_event("click")
                made += 1
                break
        phone.wait_for_timeout(1200)
    return made


if game in ("Chess", "Chinese Checkers"):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        alone = game == "Chess"
        tv, phones = setup(browser, game, 1 if alone else 0, names=("Asha",) if alone else ("Asha", "Ravi"))
        made = chess_play(phones[0]) if alone else checkers_play(phones)
        print(game, "moves made from phones:", made)
        assert made >= 6
        print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")

if game == "Word Tiles":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
        tv, phones = setup(browser, game, 1, names=("Asha",))
        asha = phones[0]
        wait_game(asha, "first word", 20000)
        asha.locator(".rtile").first.click()
        asha.locator(".sq[data-sq='112']").click()
        assert asha.locator(".tile.new").count() == 1, "a tile goes on the board"
        asha.locator("#recallBtn").click()
        asha.locator("#swapBtn").click()
        for k in range(3):
            asha.locator(".rtile").nth(k).click()
        asha.locator("#playBtn").click()
        wait_game(asha, "is thinking")
        wait_game(asha, "your turn", 60000)
        asha.locator("#passBtn").click()
        time.sleep(2)
        log = tv.evaluate("() => [...document.querySelector('.tvframe').contentWindow.document.querySelectorAll('.gamehost')].find(h => !h.hidden).shadowRoot.querySelector('#log').innerText")
        print("TV log:", log.replace("\n", " | ")[:300])
        assert "Swapped 3 tiles" in log and "Passed" in log
        print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no errors")
