import os
import sys
import time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "online"))
from helpers import *

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/big"
WIDTH, HEIGHT = (int(v) for v in (sys.argv[2] if len(sys.argv) > 2 else "2560x1440").split("x"))
GAMES = ["Ludo", "Snakes & Ladders", "Business", "Chess", "Word Tiles", "Chinese Checkers", "Connect 4", "Colour Clash", "Bluff", "Donkey", "Tambola", "Seep", "Name Place Animal Thing", "Tic Tac Toe", "Raja Mantri Chor Sipahi", "Dots and Boxes", "Hangman", "Atlas"]
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    tv, code = open_tv(browser)
    tv.set_viewport_size({"width": WIDTH, "height": HEIGHT})
    asha = open_phone(browser, code, "Asha")
    wait_text(asha, "You're the host")
    tv.screenshot(path=f"{OUT}/00-lobby.png")
    for k, title in enumerate(GAMES, 1):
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
        tap(asha, "Start " + title)
        time.sleep(4)
        tv.screenshot(path=f"{OUT}/{slug}-tv.png")
        asha.screenshot(path=f"{OUT}/{slug}-phone.png", full_page=True)
        asha.click("text=👑 Host")
        asha.locator("#phoneSheet button", has_text="Back to the lobby").click()
        asha.locator("#phoneSheet button", has_text="End game").click()
        wait_text(asha, "You're the host")
    print("\n".join(e for e in errors if "ERR_TUNNEL" not in e) or "no page errors")
