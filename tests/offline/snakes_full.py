import os
import sys
import json
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from setup_help import everyone_plays, open_options
FAST = """
const realTimeout = window.setTimeout;
window.setTimeout = (fn, ms, ...args) => realTimeout(fn, Math.min(ms || 0, 40) / 10, ...args);
"""
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    for bounce in (False, True):
        page = browser.new_page(viewport={"width": 1280, "height": 860})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAST)
        page.goto("http://127.0.0.1:8080/index.html#snakes")
        page.evaluate("() => localStorage.removeItem('snakes-v1')")
        page.reload()
        page.wait_for_timeout(200)
        everyone_plays(page, 4)
        open_options(page)
        if bounce:
            page.click("label:has(#rBounce)")
            page.click("label:has(#rStart)")
        page.click("text=Start game")
        rolls = 0
        while not page.is_visible("#over") and rolls < 3000:
            if page.evaluate("() => !document.querySelector('.gamehost:not([hidden])').shadowRoot.getElementById('die').disabled"):
                page.click("#die", force=True)
                rolls += 1
            else:
                page.wait_for_timeout(5)
        state = json.loads(page.evaluate("() => localStorage.getItem('snakes-v1')"))["game"]
        print("bounce, no 6 needed" if bounce else "default rules", "| rolls:", rolls, "| over:", state["over"], "| positions:", state["pos"], "| title:", page.text_content("#overTitle"))
        if not bounce:
            page.screenshot(path="/tmp/s-over.png")
        page.close()
    browser.close()
print("errors:", errors or "none")
