import os
import sys
import time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "online"))
from helpers import *

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/big"
WIDTH, HEIGHT = (int(v) for v in (sys.argv[2] if len(sys.argv) > 2 else "2560x1440").split("x"))
GAMES = ["Ludo", "Snakes & Ladders", "Business", "Chess", "Party Chess", "Word Tiles", "Chinese Checkers", "Connect 4", "Colour Clash", "Bluff", "Bhabhi", "Tambola", "Seep", "Teen Do Paanch", "Teen Patti", "Poker", "Name Place Animal Thing", "Tic Tac Toe", "Raja Mantri Chor Sipahi", "Dots and Boxes", "Hangman", "Atlas", "Mahjong Tiles", "Solitaire", "Marble Solitaire", "Sudoku", "Queens", "Crossword", "Zindagi"]  # Imposter needs three people: online/imposter.py
PART, PARTS = (int(v) for v in (sys.argv[3] if len(sys.argv) > 3 else "0/1").split("/"))
os.makedirs(OUT, exist_ok=True)
AUDIT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit.js")).read()
problems = []


SCROLL_END = """() => {
  for (const el of [document.scrollingElement, ...document.querySelectorAll('*')]) {
    if (el.scrollHeight > el.clientHeight + 4) el.scrollTop = el.scrollHeight;
  }
}"""


def audit(target, label):
    target.evaluate(SCROLL_END)
    time.sleep(0.2)
    for issue in target.evaluate(AUDIT):
        other = f" vs {issue['other']}" if issue["other"] else ""
        problems.append(f"{label}: {issue['kind']} {issue['el']}{other} — {issue['detail']}")


def game_frame(tv):
    return next((f for f in tv.frames if "frame" in f.url), None)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    tv.set_viewport_size({"width": WIDTH, "height": HEIGHT})
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    tv.screenshot(path=f"{OUT}/00-lobby.png")
    audit(tv, "tv lobby")
    audit(asha, "phone lobby")
    for k, title in enumerate(GAMES[PART::PARTS], 1):
        slug = f"{k:02d}-{title.split()[0].lower()}"
        tap(asha, title)
        time.sleep(0.6)
        for _ in range(8):
            problem = asha.locator(".pherr").count() and asha.text_content(".pherr")
            more = asha.locator("button[aria-label='One more CPU player']:not([disabled])")
            if not problem or not more.count():
                break
            more.click()
            time.sleep(0.4)
        asha.screenshot(path=f"{OUT}/{slug}-host.png", full_page=True)
        audit(asha, f"{title} host lobby")
        tap(asha, "Start " + title)
        time.sleep(4)
        tv.screenshot(path=f"{OUT}/{slug}-tv.png")
        asha.screenshot(path=f"{OUT}/{slug}-phone.png", full_page=True)
        height, screen = asha.evaluate("(() => { const o = document.getElementById('phScroll'); return [o.scrollHeight, o.clientHeight]; })()")
        if height > screen:
            problems.append(f"{title} phone: needs scrolling, {height}px of content on a {screen}px screen")
        audit(asha, f"{title} phone")
        audit(tv, f"{title} tv page")
        if game_frame(tv):
            audit(game_frame(tv), f"{title} tv game")
        asha.locator(".gamehost.device #newBtn:visible, #phoneMain .phicon:has-text('Host'):visible").first.click()
        asha.locator("#phoneSheet button", has_text="Back to the lobby").click()
        asha.locator("#phoneSheet button", has_text="End game").click()
        wait_text(asha, "You're the host")
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no page errors")
    print("\n".join(problems) or "layout audit: no problems")
    sys.exit(1 if problems else 0)
