import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("KHELO_URL", "http://127.0.0.1:8080")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"
GAMES = ["ludo", "snakes", "business", "chess", "partychess", "wordtiles", "checkers", "connect4", "clash", "bluff", "donkey", "tambola", "seep", "teendopaanch", "teenpatti", "poker"]
SIZES = {"phone": (390, 844), "laptop": (1280, 800), "tv": (1920, 1080)}
errors = []


def shadow(game):
    return f"document.getElementById('game-{game}').shadowRoot"


def snap(page, name):
    page.screenshot(path=f"{OUT}/{name}.png")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for size, (w, h) in SIZES.items():
        context = browser.new_context(viewport={"width": w, "height": h}, is_mobile=size == "phone", has_touch=size == "phone")
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "/")
        time.sleep(1)
        snap(page, f"{size}-menu")
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        time.sleep(0.3)
        snap(page, f"{size}-menu-end")
        for game in GAMES:
            page.goto(f"{BASE}/#{game}")
            page.wait_for_selector(f"#game-{game}")
            time.sleep(0.8)
            if size == "phone":
                snap(page, f"{size}-{game}-setup")
                page.evaluate(f"{shadow(game)}.getElementById('rulesBtn').click()")
                time.sleep(0.4)
                snap(page, f"{size}-{game}-rules")
                page.evaluate(f"{shadow(game)}.querySelector('#rules .primary, #closeRules').click()")
                time.sleep(0.3)
            form = page.evaluate(f"!!{shadow(game)}.querySelector('#setup form, #setupForm')")
            if form:
                page.evaluate(f"(() => {{ const f = {shadow(game)}.querySelector('#setup form, #setupForm'); f.requestSubmit ? f.requestSubmit() : f.submit(); }})()")
            time.sleep(1.5)
            snap(page, f"{size}-{game}-play")
            page.goto(BASE + "/")
        context.close()
    print("errors:", errors or "none")
